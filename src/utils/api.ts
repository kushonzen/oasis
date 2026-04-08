import type { Game } from '../types';
import localGames from '../data/games.json';

export async function fetchGames(): Promise<Game[]> {
  try {
    // Return statically generated local database mapped from RAWG
    console.log(`Loaded ${localGames.length} games from local cache.`);
    return localGames as Game[];
  } catch (error) {
    console.error('Failed to load local games:', error);
    return [];
  }
}
