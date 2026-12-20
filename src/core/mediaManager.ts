import type { EnrichedGame, GameMediaItem, SoundtrackEntry } from './types.ts';

/**
 * Validates external URLs to block javascript:/data: injection vectors.
 */
export function isSafeHttpUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getSafeMediaByType(
  game: EnrichedGame,
  types: GameMediaItem['type'][]
): GameMediaItem[] {
  const allowed = new Set(types);
  return (game.media ?? []).filter(m => allowed.has(m.type) && isSafeHttpUrl(m.url));
}

export function getPlayableTrailerUrl(game: EnrichedGame): string | null {
  if (isSafeHttpUrl(game.clip)) return game.clip!;
  const trailer = getSafeMediaByType(game, ['trailer', 'gameplay_video']).find(m =>
    /\.(mp4|webm|ogg)(\?|$)/i.test(m.url)
  );
  return trailer ? trailer.url : null;
}

export function getExternalTrailerLink(game: EnrichedGame): string | null {
  const trailer = getSafeMediaByType(game, ['trailer', 'gameplay_video'])[0];
  if (trailer) return trailer.url;
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(`${game.name} official trailer`)}`;
}

export function getSoundtrackLinks(game: EnrichedGame): Array<SoundtrackEntry & { isSearchFallback?: boolean }> {
  const real = (game.soundtracks ?? []).filter(s => isSafeHttpUrl(s.url));
  if (real.length > 0) return real;
  // Clearly labeled external search links when no verified soundtrack entry exists in DB
  return [
    {
      title: `${game.name} OST (поиск)`,
      platform: 'YouTube',
      url: `https://www.youtube.com/results?search_query=${encodeURIComponent(`${game.name} soundtrack OST`)}`,
      source: 'search_link',
      isSearchFallback: true,
    },
  ];
}
