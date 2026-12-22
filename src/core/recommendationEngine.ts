import type {
  Atmosphere,
  CriterionContribution,
  CriterionGroup,
  EnrichedGame,
  GroupScores,
  HardConstraints,
  LegacyGame,
  Locale,
  RecommendationPipelineOutput,
  RecommendationRequest,
  RecommendationResult,
  UserMetrics,
} from './types.ts';
import { clamp01, getEmotionalTraitDefinition, getEmotionalTraitLabel } from './emotionalProfile.ts';
import { buildTargetEmotionalProfile } from './userContext.ts';
import { evaluateHardwareCompatibility } from './hardwareMatcher.ts';
import { buildRecommendationExplanation } from './explanationEngine.ts';

export const ALGORITHM_VERSION = 'oasis-rec-2.0.0';

/**
 * Default group weights matching the 6 semantic groups (Section 10).
 * Users can override any group weight or set it to 0 to exclude it.
 */
export const DEFAULT_GROUP_WEIGHTS: Record<CriterionGroup, number> = {
  emotional: 1.6,
  gameplayPreferences: 1.2,
  sessionContext: 1.1,
  technical: 0.9,
  commercial: 0.8,
  social: 1.0,
};

export const DEFAULT_HARD_CONSTRAINTS: HardConstraints = {
  requirePausable: false,
  excludeDislikedGenres: true,
  enforcePlatformCompatibility: false,
  enforceBudget: true,
  enforceHardwareMinimum: false,
  enforceLanguage: false,
  requireFreeOnly: false,
  minRelevanceScore: 35,
};

/** Bounded atmospheric boosts (max 0.06 distance reduction) */
const ATMOSPHERE_TAGS: Record<Atmosphere, string[]> = {
  morning: ['relaxing', 'casual', 'puzzle', 'exploration', 'cozy', 'family', 'cute', 'colorful'],
  day: ['atmospheric', 'story rich', 'mystery', 'adventure', 'strategy', 'sci-fi', 'fantasy'],
  night: ['dark fantasy', 'survival', 'rpg', 'horror', 'dark', 'noir', 'cyberpunk', 'stealth'],
};

export const MAX_ATMOSPHERE_ADJUSTMENT = 0.03;

/**
 * Normalized Jaccard similarity in [0, 1] between two string sets.
 * Returns null if user preference set is empty (criterion not active).
 */
export function jaccardSimilarity(userSet: Set<string>, gameSet: Set<string>): number | null {
  if (userSet.size === 0) return null;
  if (gameSet.size === 0) return 0;
  let intersection = 0;
  for (const item of userSet) {
    if (gameSet.has(item)) intersection++;
  }
  const union = userSet.size + gameSet.size - intersection;
  return union === 0 ? null : intersection / union;
}

/**
 * Overlap coefficient (|A ∩ B| / |A|) used when user lists a small set
 * of preferred tags/genres/mechanics and games have larger catalogs.
 */
export function recallOverlap(userSet: Set<string>, gameSet: Set<string>): number | null {
  if (userSet.size === 0) return null;
  if (gameSet.size === 0) return 0;
  let intersection = 0;
  for (const item of userSet) {
    if (gameSet.has(item)) intersection++;
  }
  return intersection / userSet.size;
}

/**
 * Evaluates a single criterion: numeric absolute distance normalized to [0, 1].
 */
function normalizedAbsDistance(a: number, b: number, maxRange: number): number {
  if (maxRange <= 0) return 0;
  return clamp01(Math.abs(a - b) / maxRange);
}

function classifyStatus(mismatch: number | null): CriterionContribution['status'] {
  if (mismatch === null) return 'unknown';
  if (mismatch <= 0.25) return 'matched';
  if (mismatch <= 0.55) return 'partial';
  return 'mismatched';
}

function getGameBestPrice(game: EnrichedGame, currency: string): { amount: number | null; isFree: boolean } | null {
  if (!game.prices || game.prices.length === 0) return null;
  const free = game.prices.find(p => p.isFree || p.amount === 0);
  if (free) return { amount: 0, isFree: true };
  const exactCurrency = game.prices.filter(p => p.currency.toUpperCase() === currency.toUpperCase() && typeof p.amount === 'number');
  const pool = exactCurrency.length > 0 ? exactCurrency : game.prices.filter(p => typeof p.amount === 'number');
  if (pool.length === 0) return null;
  const minAmount = Math.min(...pool.map(p => p.amount!));
  return { amount: minAmount, isFree: minAmount === 0 };
}

function evaluateSocialModeMismatch(game: EnrichedGame, desired: 'solo' | 'coop' | 'multiplayer' | 'hybrid'): { mismatch: number | null; detail: string } {
  const sp = game.metrics.singleplayer;
  const coop = game.metrics.coop;
  const mp = game.metrics.multiplayer;

  if (sp === null && coop === null && mp === null) {
    return { mismatch: null, detail: 'Режим игры не указан' };
  }

  if (desired === 'solo') {
    if (sp) return { mismatch: 0, detail: 'Есть одиночный режим' };
    if (coop || mp) return { mismatch: 0.9, detail: 'Требует других игроков' };
  }
  if (desired === 'coop') {
    if (coop) return { mismatch: 0, detail: 'Есть кооператив' };
    if (mp) return { mismatch: 0.45, detail: 'Есть мультиплеер, но кооператив не подтверждён' };
    if (sp) return { mismatch: 0.95, detail: 'Только одиночная игра' };
  }
  if (desired === 'multiplayer') {
    if (mp) return { mismatch: 0, detail: 'Есть мультиплеер' };
    if (coop) return { mismatch: 0.35, detail: 'Кооперативный режим вместо массового мультиплеера' };
    if (sp) return { mismatch: 1, detail: 'Только одиночная игра' };
  }
  if (desired === 'hybrid') {
    if (sp && (coop || mp)) return { mismatch: 0, detail: 'Сочетает соло и онлайн' };
    if (sp || coop || mp) return { mismatch: 0.4, detail: 'Частично подходит' };
  }
  return { mismatch: 0.5, detail: 'Неоднозначный режим' };
}

/**
 * Full 14-stage recommendation pipeline (Sections 10, 11, 12).
 * Does NOT mutate input game objects or array order.
 */
export function recommendGames(
  catalog: EnrichedGame[],
  request: RecommendationRequest,
  locale: Locale = 'ru'
): RecommendationPipelineOutput {
  const stagesExecuted: string[] = [
    '1.receive_preferences',
    '2.build_emotional_target',
    '3.build_session_context',
  ];

  const { preferences, context } = request;
  const groupWeights: Record<CriterionGroup, number> = {
    ...DEFAULT_GROUP_WEIGHTS,
    ...(request.weights?.groups ?? {}),
  };
  const criteriaOverrides = request.weights?.criteria ?? {};
  const constraints: HardConstraints = {
    ...DEFAULT_HARD_CONSTRAINTS,
    ...(request.hardConstraints ?? {}),
    requirePausable: Boolean(request.hardConstraints?.requirePausable ?? context.pausabilityRequired),
    requireFreeOnly: Boolean(request.hardConstraints?.requireFreeOnly ?? context.budgetMax === 0),
  };

  // Stage 2: Build target emotional profile (separating current mood vs desired experience)
  const { target: targetEmotionalProfile, moodVsDesiredConflict } = buildTargetEmotionalProfile(context);

  // Precompute favorite-games tag/genre signature for gameplay preference matching
  const favoriteSet = new Set(preferences.favoriteGameIds);
  const favGenres = new Set(preferences.favoriteGenres.map(g => g.toLowerCase()));
  const favMechanics = new Set(preferences.preferredMechanics.map(m => m.toLowerCase()));
  const favSettings = new Set(preferences.favoriteSettings.map(s => s.toLowerCase()));
  const dislikedGenres = new Set(preferences.dislikedGenres.map(g => g.toLowerCase()));
  const favTagSignature = new Set<string>();
  for (const g of catalog) {
    if (favoriteSet.has(g.id)) {
      g.genres.forEach(x => favTagSignature.add(x.toLowerCase()));
      g.tags.slice(0, 10).forEach(x => favTagSignature.add(x.toLowerCase()));
    }
  }

  const exclusionReasonsSummary: Record<string, number> = {};
  const bumpExclusion = (reason: string) => {
    exclusionReasonsSummary[reason] = (exclusionReasonsSummary[reason] ?? 0) + 1;
  };

  // Stages 4, 5, 6: Hard constraints, technical & budget checks
  stagesExecuted.push(
    '4.hard_constraint_filter',
    '5.technical_compatibility_check',
    '6.budget_check'
  );

  const passedCandidates: EnrichedGame[] = [];
  for (const game of catalog) {
    // Exclude already-favorited games only? No — keep them discoverable unless user filters.
    const gameGenres = new Set(game.genres.map(g => g.toLowerCase()));

    if (constraints.excludeDislikedGenres && dislikedGenres.size > 0) {
      let hasDisliked = false;
      for (const dg of dislikedGenres) {
        if (gameGenres.has(dg)) {
          hasDisliked = true;
          break;
        }
      }
      if (hasDisliked) {
        bumpExclusion('disliked_genre');
        continue;
      }
    }

    if (constraints.requirePausable) {
      if (game.metrics.isPausable === false) {
        bumpExclusion('not_pausable');
        continue;
      }
      if (game.metrics.isPausable === null) {
        bumpExclusion('pausability_unknown');
        continue;
      }
    }

    if (constraints.allowedSocialModes && constraints.allowedSocialModes.length > 0) {
      const ok = constraints.allowedSocialModes.some(m => evaluateSocialModeMismatch(game, m).mismatch === 0);
      if (!ok) {
        bumpExclusion('social_mode_mismatch');
        continue;
      }
    }

    if (constraints.enforcePlatformCompatibility && preferences.platforms.length > 0) {
      if (game.platforms.length === 0) {
        bumpExclusion('platform_unknown');
        continue;
      }
      const platformOk = preferences.platforms.some(p => game.platforms.includes(p));
      if (!platformOk) {
        bumpExclusion('platform_incompatible');
        continue;
      }
    }

    if (constraints.enforceHardwareMinimum && preferences.pcSpecs) {
      const hw = evaluateHardwareCompatibility(preferences.pcSpecs, game.systemRequirements);
      if (hw.compatible === false) {
        bumpExclusion('hardware_below_minimum');
        continue;
      }
    }

    if (constraints.enforceLanguage && preferences.preferredLanguages.length > 0) {
      if (game.languages.length === 0) {
        bumpExclusion('language_unknown');
        continue;
      }
      const langSet = new Set(game.languages.map(l => l.toLowerCase()));
      const langOk = preferences.preferredLanguages.some(l => langSet.has(l.toLowerCase()));
      if (!langOk) {
        bumpExclusion('language_unavailable');
        continue;
      }
    }

    if (constraints.enforceBudget && (constraints.requireFreeOnly || context.budgetMax !== null)) {
      const priceInfo = getGameBestPrice(game, context.budgetCurrency);
      if (constraints.requireFreeOnly) {
        if (!priceInfo || !priceInfo.isFree) {
          bumpExclusion(priceInfo ? 'above_budget' : 'price_unknown');
          continue;
        }
      } else if (context.budgetMax !== null && priceInfo && priceInfo.amount !== null && priceInfo.amount > context.budgetMax) {
        bumpExclusion('above_budget');
        continue;
      }
    }

    passedCandidates.push(game);
  }

  stagesExecuted.push(
    '7.gameplay_preferences_scoring',
    '8.emotional_matching',
    '9.weighted_distance_calculation',
    '10.uncertainty_adjustment',
    '11.context_correction',
    '12.ranking',
    '13.explanation_generation',
    '14.return_recommendations'
  );

  // Precompute correlation cluster counts in active emotional traits to prevent double-counting
  const activeEmotionalKeys = Object.entries(targetEmotionalProfile)
    .filter(([, v]) => typeof v === 'number')
    .map(([k]) => k);
  const clusterSizes = new Map<string, number>();
  for (const key of activeEmotionalKeys) {
    const cluster = getEmotionalTraitDefinition(key)?.correlationCluster;
    if (cluster) {
      clusterSizes.set(cluster, (clusterSizes.get(cluster) ?? 0) + 1);
    }
  }

  const atmosphereTags = new Set(ATMOSPHERE_TAGS[context.atmosphere] ?? []);
  const scoredResults: RecommendationResult[] = [];
  let belowThresholdCount = 0;
  let lastActiveWeightSum = 0;

  for (const game of passedCandidates) {
    const contributions: CriterionContribution[] = [];

    const pushCriterion = (
      key: string,
      group: CriterionGroup,
      label: string,
      baseWeight: number,
      mismatch: number | null,
      detail?: string,
      clusterDivisor: number = 1
    ) => {
      const groupW = Math.max(0, groupWeights[group] ?? 0);
      const overrideW = criteriaOverrides[key];
      const rawWeight = overrideW !== undefined ? Math.max(0, overrideW) : baseWeight;
      const weight = rawWeight * groupW;
      const effectiveWeight = weight / Math.max(1, clusterDivisor);

      if (effectiveWeight === 0) {
        contributions.push({
          key,
          group,
          label,
          weight: 0,
          effectiveWeight: 0,
          mismatch,
          matchScore: mismatch !== null ? Math.round((1 - mismatch) * 1000) / 10 : null,
          weightedMismatch: 0,
          status: 'excluded',
          detail,
        });
        return;
      }

      const normMismatch = mismatch !== null ? clamp01(mismatch) : null;
      contributions.push({
        key,
        group,
        label,
        weight: Math.round(weight * 1000) / 1000,
        effectiveWeight: Math.round(effectiveWeight * 1000) / 1000,
        mismatch: normMismatch !== null ? Math.round(normMismatch * 1000) / 1000 : null,
        matchScore: normMismatch !== null ? Math.round((1 - normMismatch) * 1000) / 10 : null,
        weightedMismatch: normMismatch !== null ? Math.round(effectiveWeight * normMismatch * 10000) / 10000 : 0,
        status: classifyStatus(normMismatch),
        detail,
      });
    };

    // --- Group 1: Emotional Match (cluster-deduplicated) ---
    for (const traitKey of activeEmotionalKeys) {
      const targetVal = targetEmotionalProfile[traitKey]!;
      const gameVal = game.emotionalProfile.traits[traitKey];
      const cluster = getEmotionalTraitDefinition(traitKey)?.correlationCluster;
      // Scale cluster members softly: 1/sqrt(n) preserves signal while preventing double counting
      const clusterDivisor = cluster ? Math.sqrt(clusterSizes.get(cluster) ?? 1) : 1;
      const mismatch = typeof gameVal === 'number' ? normalizedAbsDistance(gameVal, targetVal, 1) : null;

      pushCriterion(
        `emotion:${traitKey}`,
        'emotional',
        getEmotionalTraitLabel(traitKey, locale),
        1.0,
        mismatch,
        typeof gameVal === 'number'
          ? locale === 'uk'
            ? `Гра: ${Math.round(gameVal * 100)}% vs ціль: ${Math.round(targetVal * 100)}%`
            : locale === 'en'
            ? `Game: ${Math.round(gameVal * 100)}% vs target: ${Math.round(targetVal * 100)}%`
            : `Игра: ${Math.round(gameVal * 100)}% vs цель: ${Math.round(targetVal * 100)}%`
          : locale === 'uk'
          ? 'Не оцінено'
          : locale === 'en'
          ? 'Not rated'
          : 'Не оценено',
        clusterDivisor
      );
    }

    // --- Group 2: Gameplay Preferences ---
    const gameGenresSet = new Set(game.genres.map(g => g.toLowerCase()));
    const gameMechanicsSet = new Set(game.mechanics.map(m => m.toLowerCase()));
    const gameSettingsSet = new Set(game.settings.map(s => s.toLowerCase()));
    const gameTagGenreSet = new Set([...gameGenresSet, ...game.tags.map(t => t.toLowerCase())]);

    if (favGenres.size > 0) {
      const sim = recallOverlap(favGenres, gameGenresSet);
      pushCriterion(
        'genres',
        'gameplayPreferences',
        locale === 'uk' ? 'Улюблені жанри' : locale === 'en' ? 'Favorite Genres' : 'Любимые жанры',
        1.3,
        sim !== null ? 1 - sim : null,
        sim !== null ? `Совпадение жанров: ${Math.round(sim * 100)}%` : undefined
      );
    }

    if (favMechanics.size > 0) {
      const sim = jaccardSimilarity(favMechanics, gameMechanicsSet);
      pushCriterion(
        'mechanics',
        'gameplayPreferences',
        locale === 'uk' ? 'Механіки' : locale === 'en' ? 'Mechanics' : 'Игровые механики',
        1.0,
        sim !== null ? 1 - sim : null,
        sim !== null
          ? locale === 'en'
            ? `Mechanics match: ${Math.round(sim * 100)}%`
            : `Збіг механік: ${Math.round(sim * 100)}%`
          : undefined
      );
    }

    if (favSettings.size > 0) {
      const sim = recallOverlap(favSettings, gameSettingsSet);
      pushCriterion(
        'settings',
        'gameplayPreferences',
        locale === 'uk' ? 'Сеттинг' : locale === 'en' ? 'Setting' : 'Сеттинг',
        0.9,
        sim !== null ? 1 - sim : null,
        sim !== null ? `Совпадение сеттингов: ${Math.round(sim * 100)}%` : undefined
      );
    }

    if (favTagSignature.size > 0) {
      const sim = jaccardSimilarity(favTagSignature, gameTagGenreSet);
      pushCriterion(
        'favoriteGamesSimilarity',
        'gameplayPreferences',
        locale === 'uk' ? 'Схожість з улюбленими іграми' : locale === 'en' ? 'Similarity to Favorites' : 'Похожесть на любимые игры',
        1.1,
        sim !== null ? 1 - sim : null,
        sim !== null
          ? locale === 'en'
            ? `Tag similarity: ${Math.round(sim * 100)}%`
            : `Схожість за тегами: ${Math.round(sim * 100)}%`
          : undefined
      );
    }

    if (preferences.preferredDifficulty !== null) {
      const diffMismatch =
        game.metrics.difficulty !== null
          ? normalizedAbsDistance(game.metrics.difficulty, preferences.preferredDifficulty, 1)
          : null;
      pushCriterion(
        'difficulty',
        'gameplayPreferences',
        locale === 'uk' ? 'Складність' : locale === 'en' ? 'Difficulty' : 'Сложность',
        0.9,
        diffMismatch,
        game.metrics.difficulty !== null
          ? `Сложность: ${Math.round(game.metrics.difficulty * 100)}%`
          : 'Сложность неизвестна'
      );
    }

    if (context.narrativeFocus !== null) {
      const userNarr = context.narrativeFocus === 'narrative' ? 1 : 0;
      const gameNarr =
        game.metrics.narrativeDepth !== null
          ? game.metrics.narrativeDepth
          : game.narrativeFocus === 'narrative'
          ? 0.78
          : 0.25;
      pushCriterion(
        'narrativeFocus',
        'gameplayPreferences',
        locale === 'uk' ? 'Фокус (сюжет / геймплей)' : locale === 'en' ? 'Story vs Gameplay' : 'Фокус (сюжет / геймплей)',
        1.0,
        normalizedAbsDistance(gameNarr, userNarr, 1),
        game.narrativeFocus === 'narrative' ? 'Сильный акцент на сюжете' : 'Акцент на геймплее'
      );
    }

    // --- Group 3: Session Context ---
    if (context.availableMinutes !== null) {
      const est = game.metrics.sessionLengthMinutes;
      let mismatch: number | null = null;
      let detail = 'Длительность сессии неизвестна';
      if (est !== null) {
        if (est <= context.availableMinutes) {
          mismatch = 0;
          detail = `~${est} мин (укладывается в ${context.availableMinutes} мин)`;
        } else {
          mismatch = clamp01((est - context.availableMinutes) / Math.max(60, context.availableMinutes));
          detail = `~${est} мин (дольше доступных ${context.availableMinutes} мин)`;
        }
      }
      pushCriterion(
        'sessionLength',
        'sessionContext',
        locale === 'uk' ? 'Доступний час' : locale === 'en' ? 'Available Time' : 'Доступное время',
        1.25,
        mismatch,
        detail
      );
    }

    if (context.pausabilityRequired) {
      const mismatch = game.metrics.isPausable === true ? 0 : game.metrics.isPausable === false ? 1 : null;
      pushCriterion(
        'pausability',
        'sessionContext',
        locale === 'uk' ? 'Пауза' : locale === 'en' ? 'Pausable' : 'Возможность паузы',
        1.2,
        mismatch,
        game.metrics.isPausable === true ? 'Можно поставить на паузу' : 'Статус паузы неизвестен'
      );
    }

    if (context.physicalControl !== null) {
      pushCriterion(
        'physicalControl',
        'sessionContext',
        locale === 'uk' ? 'Тип керування' : locale === 'en' ? 'Control Type' : 'Тип управления',
        0.85,
        normalizedAbsDistance(game.physicalControl, context.physicalControl, 2),
        game.physicalControl === 1 ? 'Мышь / простое управление' : game.physicalControl === 2 ? 'Геймпад поддерживается' : 'Клавиатура и мышь'
      );
    }

    // --- Group 4: Technical Compatibility ---
    if (preferences.platforms.length > 0) {
      const platMismatch =
        game.platforms.length === 0
          ? null
          : preferences.platforms.some(p => game.platforms.includes(p))
          ? 0
          : 1;
      pushCriterion(
        'platform',
        'technical',
        locale === 'uk' ? 'Платформа' : locale === 'en' ? 'Platform' : 'Платформа',
        1.0,
        platMismatch,
        game.platforms.length > 0 ? game.platforms.join(', ') : 'Платформы не подтверждены'
      );
    }

    if (preferences.pcSpecs) {
      const hw = evaluateHardwareCompatibility(preferences.pcSpecs, game.systemRequirements);
      pushCriterion(
        'hardware',
        'technical',
        locale === 'uk' ? 'Сумісність з ПК' : locale === 'en' ? 'PC Compatibility' : 'Совместимость с ПК',
        1.1,
        hw.mismatch,
        hw.reason
      );
    }

    if (preferences.preferredLanguages.length > 0) {
      const langSet = new Set(game.languages.map(l => l.toLowerCase()));
      const langMismatch =
        game.languages.length === 0
          ? null
          : preferences.preferredLanguages.some(l => langSet.has(l.toLowerCase()))
          ? 0
          : 1;
      pushCriterion(
        'language',
        'technical',
        locale === 'uk' ? 'Мова' : locale === 'en' ? 'Language' : 'Язык',
        0.7,
        langMismatch,
        game.languages.length > 0 ? game.languages.slice(0, 4).join(', ') : 'Список языков отсутствует'
      );
    }

    // --- Group 5: Commercial Constraints ---
    if (context.budgetMax !== null) {
      const priceInfo = getGameBestPrice(game, context.budgetCurrency);
      let mismatch: number | null = null;
      let detail = 'Цена неизвестна';
      if (priceInfo) {
        if (priceInfo.isFree || (priceInfo.amount !== null && priceInfo.amount <= context.budgetMax)) {
          mismatch = 0;
          detail = priceInfo.isFree ? 'Бесплатная игра' : `${priceInfo.amount} ${context.budgetCurrency} (в бюджете)`;
        } else if (priceInfo.amount !== null) {
          const denom = Math.max(15, context.budgetMax);
          mismatch = clamp01((priceInfo.amount - context.budgetMax) / denom);
          detail = `${priceInfo.amount} ${context.budgetCurrency} (выше бюджета ${context.budgetMax})`;
        }
      }
      pushCriterion(
        'budget',
        'commercial',
        locale === 'uk' ? 'Бюджет' : locale === 'en' ? 'Budget' : 'Бюджет',
        1.2,
        mismatch,
        detail
      );
    }

    // --- Group 6: Social Preferences ---
    if (context.socialMode !== null) {
      const socialEval = evaluateSocialModeMismatch(game, context.socialMode);
      pushCriterion(
        'socialMode',
        'social',
        locale === 'uk' ? 'Соціальний режим' : locale === 'en' ? 'Social Mode' : 'Социальный режим',
        1.15,
        socialEval.mismatch,
        socialEval.detail
      );
    }

    // Compute normalized weighted distance D = Σ(w_i * d_i) / Σw_i over KNOWN active criteria
    const activeKnown = contributions.filter(c => c.status !== 'excluded' && c.status !== 'unknown' && c.effectiveWeight > 0);
    const activeAll = contributions.filter(c => c.status !== 'excluded' && c.effectiveWeight > 0);

    const knownWeightSum = activeKnown.reduce((s, c) => s + c.effectiveWeight, 0);
    const totalActiveWeightSum = activeAll.reduce((s, c) => s + c.effectiveWeight, 0);
    lastActiveWeightSum = totalActiveWeightSum;

    // Safe handling when sum of active weights is 0 (Section 10)
    const rawDistance =
      knownWeightSum > 0
        ? activeKnown.reduce((s, c) => s + c.weightedMismatch, 0) / knownWeightSum
        : totalActiveWeightSum === 0
        ? 0.5
        : 0.65;

    // Uncertainty penalty: unknown criteria NEVER count as matches!
    const unknownWeightRatio =
      totalActiveWeightSum > 0 ? Math.max(0, 1 - knownWeightSum / totalActiveWeightSum) : 0;
    const confidenceGap = clamp01(1 - game.dataConfidence);
    const uncertaintyPenalty = Math.round(clamp01(unknownWeightRatio * 0.14 + confidenceGap * 0.06) * 10000) / 10000;

    // Bounded atmospheric context correction (cannot overpower user preferences!)
    let atmMatches = 0;
    for (const tag of atmosphereTags) {
      if (gameTagGenreSet.has(tag)) atmMatches++;
    }
    const contextAdjustment = Math.round(Math.min(MAX_ATMOSPHERE_ADJUSTMENT, atmMatches * 0.008) * 10000) / 10000;

    const finalDistance = clamp01(rawDistance + uncertaintyPenalty - contextAdjustment);
    // Match score in [0, 100] (NOT a statistical probability)
    const matchScore = Math.round((1 - finalDistance) * 1000) / 10;

    if (matchScore < constraints.minRelevanceScore) {
      belowThresholdCount++;
      continue;
    }

    // Per-group scores (0..100, null if group has no known active criteria)
    const computeGroupScore = (group: CriterionGroup): number | null => {
      const items = activeKnown.filter(c => c.group === group);
      const wSum = items.reduce((s, c) => s + c.effectiveWeight, 0);
      if (wSum === 0) return null;
      const d = items.reduce((s, c) => s + c.weightedMismatch, 0) / wSum;
      return Math.round((1 - clamp01(d)) * 1000) / 10;
    };

    const groupScores: GroupScores = {
      emotional: computeGroupScore('emotional'),
      gameplayPreferences: computeGroupScore('gameplayPreferences'),
      sessionContext: computeGroupScore('sessionContext'),
      technical: computeGroupScore('technical'),
      commercial: computeGroupScore('commercial'),
      social: computeGroupScore('social'),
    };

    const explanation = buildRecommendationExplanation({
      game,
      contributions,
      groupScores,
      matchScore,
      context,
      moodVsDesiredConflict,
      locale,
    });

    scoredResults.push({
      game,
      matchScore,
      rawDistance: Math.round(rawDistance * 10000) / 10000,
      finalDistance: Math.round(finalDistance * 10000) / 10000,
      uncertaintyPenalty,
      contextAdjustment,
      dataCompleteness: game.dataCompleteness,
      dataConfidence: game.dataConfidence,
      groupScores,
      contributions,
      explanation,
    });
  }

  // Deterministic ranking (Section 10)
  scoredResults.sort((a, b) => {
    if (b.matchScore !== a.matchScore) return b.matchScore - a.matchScore;
    if (a.uncertaintyPenalty !== b.uncertaintyPenalty) return a.uncertaintyPenalty - b.uncertaintyPenalty;
    const nameCmp = a.game.name.localeCompare(b.game.name);
    if (nameCmp !== 0) return nameCmp;
    return a.game.id - b.game.id;
  });

  // Optional mild diversity pass to avoid showing 6 identical primary-genre clones
  const limit = Math.max(1, Math.min(30, request.limit ?? 6));
  const diversityFactor = clamp01(request.diversityFactor ?? 0);
  let finalResults: RecommendationResult[];
  if (diversityFactor > 0 && scoredResults.length > limit) {
    const selected: RecommendationResult[] = [];
    const remaining = [...scoredResults];
    const genreCounts = new Map<string, number>();

    while (selected.length < limit && remaining.length > 0) {
      let bestIdx = 0;
      let bestAdj = -Infinity;
      for (let i = 0; i < remaining.length; i++) {
        const primaryGenre = remaining[i].game.genres[0]?.toLowerCase() ?? '';
        const count = genreCounts.get(primaryGenre) ?? 0;
        const adj = remaining[i].matchScore - count * diversityFactor * 8;
        if (adj > bestAdj) {
          bestAdj = adj;
          bestIdx = i;
        }
      }
      const [picked] = remaining.splice(bestIdx, 1);
      selected.push(picked);
      const pg = picked.game.genres[0]?.toLowerCase() ?? '';
      genreCounts.set(pg, (genreCounts.get(pg) ?? 0) + 1);
    }
    finalResults = selected;
  } else {
    finalResults = scoredResults.slice(0, limit);
  }

  const excludedCount = catalog.length - passedCandidates.length;
  let message: string | undefined;
  if (finalResults.length === 0) {
    message =
      locale === 'en'
        ? 'No games matched all your current constraints and minimum relevance threshold. Try relaxing filters or lowering the minimum score.'
        : locale === 'uk'
        ? 'Жодна гра не відповідає всім жорстким обмеженням і мінімальному порогу релевантності. Спробуйте послабити фільтри або знизити поріг.'
        : 'Ни одна игра не прошла все обязательные ограничения и минимальный порог релевантности. Попробуйте ослабить фильтры или снизить порог.';
  } else if (lastActiveWeightSum === 0) {
    message =
      locale === 'en'
        ? 'All active criterion weights are zero — showing neutral deterministic ordering.'
        : locale === 'uk'
        ? 'Усі активні ваги критеріїв дорівнюють нулю — показано нейтральне детерміноване сортування.'
        : 'Сумма активных весов равна нулю — показана нейтральная детерминированная сортировка.';
  }

  return {
    results: finalResults,
    excludedCount,
    belowThresholdCount,
    exclusionReasonsSummary,
    totalCandidates: catalog.length,
    activeWeightSum: Math.round(lastActiveWeightSum * 1000) / 1000,
    targetEmotionalProfile,
    stagesExecuted,
    message,
    computedAt: new Date().toISOString(),
    algorithmVersion: ALGORITHM_VERSION,
  };
}

/**
 * Non-mutating replica of the ORIGINAL legacy algorithm, preserved strictly for
 * academic comparison tests (old vs new) and backward compatibility.
 */
export function scoreGamesLegacy(
  games: LegacyGame[],
  user: UserMetrics,
  atmosphere: Atmosphere
): LegacyGame[] {
  const boosts: Record<Atmosphere, string[]> = {
    morning: ['relaxing', 'casual', 'puzzle', 'exploration', 'indie', 'family'],
    day: ['atmospheric', 'story rich', 'mystery', 'adventure', 'strategy'],
    night: ['dark fantasy', 'survival', 'rpg', 'horror', 'action', 'shooter'],
  };

  let candidates = games.map(g => ({ ...g }));
  if (user.pausabilityRequired) {
    candidates = candidates.filter(g => g.isPausable);
  }

  const wEnergy = 2.0;
  const wNarrative = 1.8;
  const wDuration = 1.0;
  const wSocial = 1.5;
  const wControl = 1.2;

  for (const g of candidates) {
    let penalty = 0;
    penalty += wEnergy * Math.abs(g.energyLevel - user.energyLevel);
    const userNarrativeScore = user.narrativeFocus === 'narrative' ? 1 : 0;
    const gameNarrativeScore = g.narrativeFocus === 'narrative' ? 1 : 0;
    penalty += wNarrative * Math.abs(gameNarrativeScore - userNarrativeScore);
    penalty += wDuration * Math.abs(g.sessionDuration - user.sessionDuration);
    penalty += wSocial * Math.abs(g.socialInteraction - user.socialInteraction);
    penalty += wControl * Math.abs(g.physicalControl - user.physicalControl);

    let atmosphereBonus = 0;
    for (const tag of boosts[atmosphere]) {
      if (g.tags.includes(tag) || g.genres.includes(tag)) {
        atmosphereBonus += 0.5;
      }
    }
    g.penaltyScore = Math.max(0, penalty - atmosphereBonus);
  }

  return candidates.sort((a, b) => (a.penaltyScore ?? 0) - (b.penaltyScore ?? 0)).slice(0, 3);
}
