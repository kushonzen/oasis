import type { IngestionBatchResult, IngestionProvider, ProviderMetadata } from './types.ts';
import type { EnrichedGame, GameMediaItem, PlatformName, SystemRequirements } from '../../src/core/types.ts';
import {
  buildDeterministicEmotionalProfile,
  computeDataCompleteness,
} from '../../src/core/semanticEnrichment.ts';

interface RawgListGame {
  id: number;
  slug: string;
  name: string;
  released?: string | null;
  background_image?: string | null;
  rating?: number | null;
  ratings_count?: number | null;
  metacritic?: number | null;
  genres?: Array<{ name: string }>;
  tags?: Array<{ name: string }>;
  platforms?: Array<{
    platform: { slug: string; name: string };
    requirements_en?: { minimum?: string; recommended?: string } | null;
  }>;
  short_screenshots?: Array<{ image: string }>;
  clip?: { clip?: string } | null;
}

function mapRawgPlatform(slug: string): PlatformName | null {
  const s = slug.toLowerCase();
  if (s === 'pc') return 'pc';
  if (s.includes('playstation') || s.startsWith('ps')) return 'playstation';
  if (s.includes('xbox')) return 'xbox';
  if (s.includes('nintendo') || s.includes('switch')) return 'nintendo';
  if (s.includes('mac')) return 'macos';
  if (s.includes('linux')) return 'linux';
  if (s.includes('ios') || s.includes('android')) return 'mobile';
  if (s.includes('web')) return 'web';
  return null;
}

function parseRamAndStorage(text?: string | null): { ramGb: number | null; storageGb: number | null; gpu: string | null } {
  if (!text) return { ramGb: null, storageGb: null, gpu: null };
  const ramMatch = text.match(/memory\s*:?\s*(\d{1,3})\s*gb/i) ?? text.match(/(\d{1,3})\s*gb\s*ram/i);
  const storageMatch = text.match(/(?:storage|hard\s*drive|disk)\s*:?\s*(\d{1,4})\s*gb/i);
  const gpuMatch = text.match(/graphics\s*:?\s*([^\n\r]+)/i);
  return {
    ramGb: ramMatch ? Number(ramMatch[1]) : null,
    storageGb: storageMatch ? Number(storageMatch[1]) : null,
    gpu: gpuMatch ? gpuMatch[1].trim().slice(0, 140) : null,
  };
}

async function fetchWithRetry(url: string, retries: number = 3, baseDelayMs: number = 400): Promise<Response> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
      if (res.status === 429 || res.status >= 500) {
        if (attempt < retries) {
          await new Promise(r => setTimeout(r, baseDelayMs * 2 ** attempt));
          continue;
        }
      }
      return res;
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        await new Promise(r => setTimeout(r, baseDelayMs * 2 ** attempt));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('RAWG request failed');
}

interface RawgDetailGame extends RawgListGame {
  description_raw?: string | null;
  developers?: Array<{ name: string }>;
  publishers?: Array<{ name: string }>;
  esrb_rating?: { name: string } | null;
}

interface RawgMoviesResponse {
  results?: Array<{
    name?: string;
    preview?: string;
    data?: { max?: string; '480'?: string };
  }>;
}

export class RawgProvider implements IngestionProvider {
  private readonly apiKey: string;
  readonly meta: ProviderMetadata;

  constructor(apiKey: string) {
    this.apiKey = apiKey.trim();
    this.meta = {
      code: 'rawg',
      name: 'RAWG Video Games Database API',
      baseUrl: 'https://api.rawg.io/api',
      priority: 10,
      requiresAuth: true,
      rateLimitRpm: 60,
      termsNotes: 'Requires RAWG API key and attribution; free tier has monthly request quota.',
      status: this.apiKey ? 'configured' : 'unconfigured',
      availableFields: [
        'name', 'slug', 'releaseDate', 'genres', 'tags', 'platforms',
        'rating', 'ratingsCount', 'metacritic', 'background_image',
        'screenshots', 'systemRequirements (PC)',
      ],
    };
  }

  async fetchGames(options?: { page?: number; pageSize?: number; updatedSince?: string }): Promise<IngestionBatchResult> {
    if (!this.apiKey) {
      return {
        sourceCode: this.meta.code,
        status: 'skipped',
        games: [],
        fetchedCount: 0,
        message: 'RAWG_API_KEY is not configured; using existing local catalog.',
        errors: [],
      };
    }

    const page = Math.max(1, options?.page ?? 1);
    const pageSize = Math.max(1, Math.min(40, options?.pageSize ?? 20));
    const params = new URLSearchParams({
      key: this.apiKey,
      page: String(page),
      page_size: String(pageSize),
    });
    if (options?.updatedSince) {
      params.set('updated', `${options.updatedSince.slice(0, 10)},${new Date().toISOString().slice(0, 10)}`);
    }

    try {
      const res = await fetchWithRetry(`${this.meta.baseUrl}/games?${params.toString()}`);
      if (!res.ok) {
        return {
          sourceCode: this.meta.code,
          status: 'error',
          games: [],
          fetchedCount: 0,
          errors: [`RAWG HTTP ${res.status}`],
        };
      }

      const data = (await res.json()) as { results?: RawgListGame[] };
      const results = Array.isArray(data.results) ? data.results : [];
      const nowIso = new Date().toISOString();

      const games: Partial<EnrichedGame>[] = results.map(raw => {
        const genres = (raw.genres ?? []).map(g => g.name.toLowerCase());
        const tags = (raw.tags ?? []).map(t => t.name.toLowerCase());
        const platforms = [
          ...new Set(
            (raw.platforms ?? [])
              .map(p => mapRawgPlatform(p.platform.slug))
              .filter((p): p is PlatformName => p !== null)
          ),
        ];

        const systemRequirements: SystemRequirements[] = [];
        const pcEntry = (raw.platforms ?? []).find(p => p.platform.slug === 'pc');
        if (pcEntry?.requirements_en?.minimum) {
          const parsed = parseRamAndStorage(pcEntry.requirements_en.minimum);
          systemRequirements.push({
            platform: 'pc',
            tier: 'minimum',
            ramGb: parsed.ramGb,
            storageGb: parsed.storageGb,
            gpu: parsed.gpu,
            rawText: pcEntry.requirements_en.minimum,
          });
        }
        if (pcEntry?.requirements_en?.recommended) {
          const parsed = parseRamAndStorage(pcEntry.requirements_en.recommended);
          systemRequirements.push({
            platform: 'pc',
            tier: 'recommended',
            ramGb: parsed.ramGb,
            storageGb: parsed.storageGb,
            gpu: parsed.gpu,
            rawText: pcEntry.requirements_en.recommended,
          });
        }

        const media: GameMediaItem[] = (raw.short_screenshots ?? [])
          .slice(0, 6)
          .map(s => ({
            type: 'screenshot',
            url: s.image,
            source: 'rawg',
          }));
        if (raw.background_image) {
          media.unshift({ type: 'background', url: raw.background_image, source: 'rawg' });
        }

        const emotionalProfile = buildDeterministicEmotionalProfile(
          { id: raw.id, name: raw.name, slug: raw.slug, genres, tags },
          nowIso
        );

        const partial: Partial<EnrichedGame> = {
          id: raw.id,
          slug: raw.slug,
          name: raw.name,
          releaseDate: raw.released ?? null,
          background_image: raw.background_image ?? '',
          clip: raw.clip?.clip ?? null,
          rating: raw.rating ?? null,
          ratingsCount: raw.ratings_count ?? null,
          metacritic: raw.metacritic ?? null,
          genres,
          tags,
          platforms,
          systemRequirements,
          media,
          emotionalProfile,
          updatedAt: nowIso,
        };
        partial.dataCompleteness = computeDataCompleteness(partial);
        return partial;
      });

      return {
        sourceCode: this.meta.code,
        status: 'ok',
        games,
        fetchedCount: results.length,
        errors: [],
      };
    } catch (err) {
      return {
        sourceCode: this.meta.code,
        status: 'error',
        games: [],
        fetchedCount: 0,
        errors: [err instanceof Error ? err.message : String(err)],
      };
    }
  }

  async fetchGameDetails(gameId: number): Promise<Partial<EnrichedGame> | null> {
    if (!this.apiKey) return null;
    const keyParam = `key=${encodeURIComponent(this.apiKey)}`;
    const res = await fetchWithRetry(`${this.meta.baseUrl}/games/${gameId}?${keyParam}`);
    if (!res.ok) return null;
    const raw = (await res.json()) as RawgDetailGame;

    let clipUrl: string | null = raw.clip?.clip ?? null;
    const media: GameMediaItem[] = [];
    if (raw.background_image) {
      media.push({ type: 'background', url: raw.background_image, source: 'rawg' });
    }

    // Best-effort trailer lookup via /movies
    try {
      const movRes = await fetchWithRetry(`${this.meta.baseUrl}/games/${gameId}/movies?${keyParam}`, 1, 250);
      if (movRes.ok) {
        const movData = (await movRes.json()) as RawgMoviesResponse;
        const first = movData.results?.[0];
        const videoUrl = first?.data?.max ?? first?.data?.['480'] ?? null;
        if (videoUrl) {
          clipUrl = videoUrl;
          media.push({
            type: 'trailer',
            url: videoUrl,
            thumbnailUrl: first?.preview ?? null,
            caption: first?.name ?? null,
            source: 'rawg',
          });
        }
      }
    } catch {
      // Optional movies endpoint failure must not block game enrichment
    }

    const genres = (raw.genres ?? []).map(g => g.name.toLowerCase());
    const tags = (raw.tags ?? []).map(t => t.name.toLowerCase());
    const platforms = [
      ...new Set(
        (raw.platforms ?? [])
          .map(p => mapRawgPlatform(p.platform.slug))
          .filter((p): p is PlatformName => p !== null)
      ),
    ];

    const systemRequirements: SystemRequirements[] = [];
    const pcEntry = (raw.platforms ?? []).find(p => p.platform.slug === 'pc');
    if (pcEntry?.requirements_en?.minimum) {
      const parsed = parseRamAndStorage(pcEntry.requirements_en.minimum);
      systemRequirements.push({
        platform: 'pc',
        tier: 'minimum',
        ramGb: parsed.ramGb,
        storageGb: parsed.storageGb,
        gpu: parsed.gpu,
        rawText: pcEntry.requirements_en.minimum,
      });
    }
    if (pcEntry?.requirements_en?.recommended) {
      const parsed = parseRamAndStorage(pcEntry.requirements_en.recommended);
      systemRequirements.push({
        platform: 'pc',
        tier: 'recommended',
        ramGb: parsed.ramGb,
        storageGb: parsed.storageGb,
        gpu: parsed.gpu,
        rawText: pcEntry.requirements_en.recommended,
      });
    }

    const nowIso = new Date().toISOString();
    const description = raw.description_raw?.trim() || null;
    const emotionalProfile = buildDeterministicEmotionalProfile(
      { id: raw.id, name: raw.name, slug: raw.slug, description, genres, tags },
      nowIso
    );

    return {
      id: raw.id,
      slug: raw.slug,
      name: raw.name,
      description,
      releaseDate: raw.released ?? null,
      developers: (raw.developers ?? []).map(d => d.name),
      publishers: (raw.publishers ?? []).map(p => p.name),
      ageRating: raw.esrb_rating?.name ?? null,
      rating: raw.rating ?? null,
      ratingsCount: raw.ratings_count ?? null,
      metacritic: raw.metacritic ?? null,
      background_image: raw.background_image ?? '',
      clip: clipUrl,
      genres,
      tags,
      platforms,
      systemRequirements,
      media,
      emotionalProfile,
      updatedAt: nowIso,
    };
  }
}
