import type { EnrichedGame } from '../../src/core/types.ts';
import { computeDataCompleteness } from '../../src/core/semanticEnrichment.ts';

/**
 * Normalizes a game title for conservative cross-source matching
 * (removes trademark symbols, punctuation, extra whitespace).
 */
export function normalizeGameKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[™®©]/g, '')
    .replace(/[^a-z0-9а-яёіїєґ]+/gi, ' ')
    .trim();
}

/**
 * Deduplicates and merges partial game records from multiple sources
 * honoring source priority (higher priority wins for conflicting scalar fields).
 */
export function mergeGameRecords(
  existing: EnrichedGame,
  incoming: Partial<EnrichedGame>,
  incomingPriority: number,
  existingPriority: number
): EnrichedGame {
  const preferIncoming = incomingPriority >= existingPriority;

  const mergeArray = <T>(a: T[], b?: T[]): T[] => {
    if (!b || b.length === 0) return a;
    return [...new Set([...a, ...b])];
  };

  const merged: EnrichedGame = {
    ...existing,
    description: preferIncoming
      ? incoming.description ?? existing.description
      : existing.description ?? incoming.description,
    releaseDate: preferIncoming
      ? incoming.releaseDate ?? existing.releaseDate
      : existing.releaseDate ?? incoming.releaseDate,
    series: incoming.series ?? existing.series,
    ageRating: incoming.ageRating ?? existing.ageRating,
    rating: preferIncoming ? incoming.rating ?? existing.rating : existing.rating ?? incoming.rating,
    ratingsCount:
      typeof incoming.ratingsCount === 'number'
        ? Math.max(existing.ratingsCount ?? 0, incoming.ratingsCount)
        : existing.ratingsCount,
    metacritic: incoming.metacritic ?? existing.metacritic,
    background_image: existing.background_image || incoming.background_image || '',
    clip: existing.clip ?? incoming.clip ?? null,
    genres: mergeArray(existing.genres, incoming.genres),
    tags: mergeArray(existing.tags, incoming.tags),
    developers: mergeArray(existing.developers, incoming.developers),
    publishers: mergeArray(existing.publishers, incoming.publishers),
    mechanics: mergeArray(existing.mechanics, incoming.mechanics),
    settings: mergeArray(existing.settings, incoming.settings),
    themes: mergeArray(existing.themes, incoming.themes),
    languages: mergeArray(existing.languages, incoming.languages),
    platforms: mergeArray(existing.platforms, incoming.platforms),
    systemRequirements:
      incoming.systemRequirements && incoming.systemRequirements.length > 0
        ? incoming.systemRequirements
        : existing.systemRequirements,
    prices: incoming.prices && incoming.prices.length > 0 ? incoming.prices : existing.prices,
    media: incoming.media ? [...existing.media, ...incoming.media] : existing.media,
    soundtracks: incoming.soundtracks ? [...existing.soundtracks, ...incoming.soundtracks] : existing.soundtracks,
    reviewSummary: incoming.reviewSummary ?? existing.reviewSummary,
    updatedAt: new Date().toISOString(),
  };

  merged.dataCompleteness = computeDataCompleteness(merged);
  return merged;
}
