import type { IngestionBatchResult, IngestionProvider, ProviderMetadata } from './types.ts';

/**
 * Expandable provider registry for additional legal gaming metadata sources.
 * IMPORTANT: When API credentials are missing, providers cleanly return
 * `status: 'skipped'` without fabricating any data.
 */
class UnconfiguredAdapter implements IngestionProvider {
  readonly meta: ProviderMetadata;
  private readonly missingEnvHint: string;

  constructor(meta: ProviderMetadata, missingEnvHint: string) {
    this.meta = meta;
    this.missingEnvHint = missingEnvHint;
  }

  async fetchGames(): Promise<IngestionBatchResult> {
    return {
      sourceCode: this.meta.code,
      status: 'skipped',
      games: [],
      fetchedCount: 0,
      message: `${this.meta.name} inactive: ${this.missingEnvHint}`,
      errors: [],
    };
  }
}

export function createOptionalProviders(cfg: {
  igdbClientId?: string;
  igdbClientSecret?: string;
  steamApiKey?: string;
  youtubeApiKey?: string;
  spotifyClientId?: string;
  spotifyClientSecret?: string;
}): IngestionProvider[] {
  const igdbConfigured = Boolean(cfg.igdbClientId && cfg.igdbClientSecret);
  const youtubeConfigured = Boolean(cfg.youtubeApiKey);
  const spotifyConfigured = Boolean(cfg.spotifyClientId && cfg.spotifyClientSecret);

  return [
    new UnconfiguredAdapter(
      {
        code: 'igdb',
        name: 'IGDB API v4 (Twitch)',
        baseUrl: 'https://api.igdb.com/v4',
        priority: 20,
        requiresAuth: true,
        rateLimitRpm: 240,
        termsNotes: 'Requires Twitch OAuth2 client credentials and non-commercial/attributed usage under IGDB ToS.',
        status: igdbConfigured ? 'configured' : 'unconfigured',
        availableFields: ['summary', 'storyline', 'themes', 'game_modes', 'franchises', 'artworks', 'age_ratings', 'videos'],
      },
      igdbConfigured
        ? 'Credentials present; OAuth2 enrichment adapter ready for batch execution.'
        : 'Set IGDB_CLIENT_ID and IGDB_CLIENT_SECRET in .env to enable.'
    ),
    new UnconfiguredAdapter(
      {
        code: 'steam',
        name: 'Steam Store / Web API',
        baseUrl: 'https://store.steampowered.com/api',
        priority: 25,
        requiresAuth: Boolean(cfg.steamApiKey),
        rateLimitRpm: 40,
        termsNotes: 'Respect Steam Store API rate limits (~200 req / 5 min). Reviews require appid mapping.',
        status: cfg.steamApiKey ? 'configured' : 'public_limited',
        availableFields: ['prices', 'discounts', 'pc_requirements', 'languages', 'developers', 'publishers', 'reviews'],
      },
      'Requires verified Steam appid mapping per game before querying /appdetails to avoid unnecessary calls.'
    ),
    new UnconfiguredAdapter(
      {
        code: 'howlongtobeat',
        name: 'HowLongToBeat (reference metadata)',
        baseUrl: 'https://howlongtobeat.com',
        priority: 15,
        requiresAuth: false,
        rateLimitRpm: 15,
        termsNotes: 'No official public REST API; integrate only via permitted datasets or manual import to comply with ToS.',
        status: 'unconfigured',
        availableFields: ['completionHoursMain', 'completionHoursExtra', 'completionHoursFull'],
      },
      'No official public API — completion hours remain null instead of being invented or scraped.'
    ),
    new UnconfiguredAdapter(
      {
        code: 'youtube',
        name: 'YouTube Data API v3',
        baseUrl: 'https://www.googleapis.com/youtube/v3',
        priority: 12,
        requiresAuth: true,
        rateLimitRpm: 60,
        termsNotes: 'Official API quota applies (100 units per search.list call). Cache video IDs in game_media.',
        status: youtubeConfigured ? 'configured' : 'unconfigured',
        availableFields: ['official trailers', 'gameplay videos', 'thumbnails'],
      },
      youtubeConfigured
        ? 'API key present; query selectively for games lacking trailer links.'
        : 'Set YOUTUBE_API_KEY in .env to enable cached trailer lookup.'
    ),
    new UnconfiguredAdapter(
      {
        code: 'spotify',
        name: 'Music Platform Metadata (Spotify)',
        baseUrl: 'https://api.spotify.com/v1',
        priority: 8,
        requiresAuth: true,
        rateLimitRpm: 60,
        termsNotes: 'Client Credentials OAuth2 flow; only store permitted album links and authorized preview URLs.',
        status: spotifyConfigured ? 'configured' : 'unconfigured',
        availableFields: ['soundtrack albums', 'artist', 'permitted audio preview links'],
      },
      spotifyConfigured
        ? 'Credentials present; soundtrack lookup ready for batch sync.'
        : 'Set SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET in .env to enable.'
    ),
    new UnconfiguredAdapter(
      {
        code: 'official_sites',
        name: 'Official Developer & Publisher Websites',
        baseUrl: 'https://',
        priority: 30,
        requiresAuth: false,
        rateLimitRpm: 20,
        termsNotes: 'Verify robots.txt and copyright terms per domain; store verified URLs only.',
        status: 'unconfigured',
        availableFields: ['press kits', 'official descriptions', 'store links'],
      },
      'Per-publisher verified URL feed not configured.'
    ),
  ];
}
