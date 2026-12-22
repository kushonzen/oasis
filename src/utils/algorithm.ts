import type { Atmosphere, EnrichedGame, LegacyGame, UserMetrics } from '../core/types.ts';
import {
  recommendGames,
  scoreGamesLegacy,
  ALGORITHM_VERSION,
  DEFAULT_GROUP_WEIGHTS,
  DEFAULT_HARD_CONSTRAINTS,
  jaccardSimilarity,
  recallOverlap,
} from '../core/recommendationEngine.ts';
import { enrichLegacyGame } from '../core/semanticEnrichment.ts';

export {
  recommendGames,
  scoreGamesLegacy,
  ALGORITHM_VERSION,
  DEFAULT_GROUP_WEIGHTS,
  DEFAULT_HARD_CONSTRAINTS,
  jaccardSimilarity,
  recallOverlap,
};

/**
 * Backward-compatible non-mutating wrapper preserving the original signature.
 * Internally converts legacy inputs to the modernized recommendation engine.
 */
export function scoreGames(games: LegacyGame[], user: UserMetrics, atmosphere: Atmosphere): EnrichedGame[] {
  const enriched: EnrichedGame[] = games.map(g => enrichLegacyGame(g));
  const minutesMap = [25, 45, 70, 95, 130];
  const output = recommendGames(enriched, {
    preferences: {
      favoriteGameIds: [],
      favoriteGenres: [],
      dislikedGenres: [],
      preferredMechanics: [],
      favoriteSettings: [],
      platforms: [],
      pcSpecs: null,
      preferredLanguages: [],
      preferredDifficulty: null,
    },
    context: {
      currentMood: null,
      desiredEmotions: [],
      energyLevel: user.energyLevel,
      fatigueLevel: null,
      desireToRelax: user.energyLevel <= 2 ? 0.75 : null,
      desireForAdrenaline: user.energyLevel >= 4 ? 0.75 : null,
      desireToEscape: null,
      availableMinutes: minutesMap[Math.max(0, Math.min(4, user.sessionDuration - 1))],
      budgetMax: null,
      budgetCurrency: 'USD',
      socialMode: user.socialInteraction === 1 ? 'solo' : user.socialInteraction === 2 ? 'coop' : 'multiplayer',
      readyForComplexity: null,
      pausabilityRequired: user.pausabilityRequired,
      narrativeFocus: user.narrativeFocus,
      physicalControl: user.physicalControl,
      atmosphere,
    },
    hardConstraints: {
      requirePausable: user.pausabilityRequired,
      minRelevanceScore: 0,
    },
    limit: 3,
  });

  return output.results.map(r => r.game);
}
