import type {
  Atmosphere,
  CriterionGroup,
  Locale,
  RecommendationRequest,
  SocialMode,
  UserFeedbackType,
  UserPreferences,
} from '../src/core/types.ts';
import {
  createDefaultPreferences,
  createDefaultSessionContext,
} from '../src/core/userContext.ts';

const VALID_ATMOSPHERES = new Set<Atmosphere>(['morning', 'day', 'night']);
const VALID_SOCIAL_MODES = new Set<SocialMode>(['solo', 'coop', 'multiplayer', 'hybrid']);
const VALID_FEEDBACK = new Set<UserFeedbackType>([
  'liked',
  'disliked',
  'already_played',
  'want_to_play',
  'mood_mismatch',
  'preference_mismatch',
]);
const VALID_LOCALES = new Set<Locale>(['ru', 'uk', 'en']);
const VALID_GROUPS = new Set<CriterionGroup>([
  'emotional',
  'gameplayPreferences',
  'sessionContext',
  'technical',
  'commercial',
  'social',
]);

function asStringArray(val: unknown, maxLen: number = 40): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    .map(x => x.trim().slice(0, 80))
    .slice(0, maxLen);
}

function asNullableNumber(val: unknown, min: number, max: number): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  if (!Number.isFinite(n)) return null;
  return Math.max(min, Math.min(max, n));
}

export function validateUserId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!/^[a-zA-Z0-9_-]{3,80}$/.test(trimmed)) return null;
  return trimmed;
}

export function validateLocale(raw: unknown): Locale {
  if (typeof raw === 'string' && VALID_LOCALES.has(raw as Locale)) return raw as Locale;
  return 'ru';
}

export function validatePreferences(raw: unknown): UserPreferences {
  const defaults = createDefaultPreferences();
  if (!raw || typeof raw !== 'object') return defaults;
  const obj = raw as Record<string, unknown>;
  const pcRaw = obj.pcSpecs && typeof obj.pcSpecs === 'object' ? (obj.pcSpecs as Record<string, unknown>) : null;

  return {
    favoriteGameIds: Array.isArray(obj.favoriteGameIds)
      ? obj.favoriteGameIds.filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n > 0).slice(0, 50)
      : [],
    favoriteGenres: asStringArray(obj.favoriteGenres, 20),
    dislikedGenres: asStringArray(obj.dislikedGenres, 20),
    preferredMechanics: asStringArray(obj.preferredMechanics, 30),
    favoriteSettings: asStringArray(obj.favoriteSettings, 20),
    platforms: asStringArray(obj.platforms, 10) as UserPreferences['platforms'],
    preferredLanguages: asStringArray(obj.preferredLanguages, 15),
    preferredDifficulty: asNullableNumber(obj.preferredDifficulty, 0, 1),
    pcSpecs: pcRaw
      ? {
          os: typeof pcRaw.os === 'string' ? pcRaw.os.slice(0, 60) : null,
          cpuName: typeof pcRaw.cpuName === 'string' ? pcRaw.cpuName.slice(0, 80) : null,
          gpuName: typeof pcRaw.gpuName === 'string' ? pcRaw.gpuName.slice(0, 80) : null,
          gpuTier: asNullableNumber(pcRaw.gpuTier, 1, 5),
          ramGb: asNullableNumber(pcRaw.ramGb, 1, 512),
          storageGb: asNullableNumber(pcRaw.storageGb, 1, 20000),
        }
      : null,
  };
}

export function validateRecommendationRequest(raw: unknown): {
  request: RecommendationRequest;
  locale: Locale;
  userId: string | null;
} {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Request body must be a JSON object.');
  }
  const obj = raw as Record<string, unknown>;
  const ctxRaw = (obj.context && typeof obj.context === 'object' ? obj.context : {}) as Record<string, unknown>;

  const atmosphere: Atmosphere =
    typeof ctxRaw.atmosphere === 'string' && VALID_ATMOSPHERES.has(ctxRaw.atmosphere as Atmosphere)
      ? (ctxRaw.atmosphere as Atmosphere)
      : 'night';

  const defaults = createDefaultSessionContext(atmosphere);
  const socialMode: SocialMode | null =
    typeof ctxRaw.socialMode === 'string' && VALID_SOCIAL_MODES.has(ctxRaw.socialMode as SocialMode)
      ? (ctxRaw.socialMode as SocialMode)
      : null;

  const weightsRaw = (obj.weights && typeof obj.weights === 'object' ? obj.weights : {}) as Record<string, unknown>;
  const groupWeights: Partial<Record<CriterionGroup, number>> = {};
  if (weightsRaw.groups && typeof weightsRaw.groups === 'object') {
    for (const [k, v] of Object.entries(weightsRaw.groups as Record<string, unknown>)) {
      if (VALID_GROUPS.has(k as CriterionGroup) && typeof v === 'number' && Number.isFinite(v)) {
        groupWeights[k as CriterionGroup] = Math.max(0, Math.min(10, v));
      }
    }
  }

  const criteriaWeights: Partial<Record<string, number>> = {};
  if (weightsRaw.criteria && typeof weightsRaw.criteria === 'object') {
    for (const [k, v] of Object.entries(weightsRaw.criteria as Record<string, unknown>)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        criteriaWeights[k] = Math.max(0, Math.min(10, v));
      }
    }
  }

  const hcRaw = (obj.hardConstraints && typeof obj.hardConstraints === 'object'
    ? obj.hardConstraints
    : {}) as Record<string, unknown>;

  const request: RecommendationRequest = {
    preferences: validatePreferences(obj.preferences),
    context: {
      ...defaults,
      currentMood: typeof ctxRaw.currentMood === 'string' ? (ctxRaw.currentMood as typeof defaults.currentMood) : null,
      desiredEmotions: asStringArray(ctxRaw.desiredEmotions, 10) as typeof defaults.desiredEmotions,
      energyLevel: asNullableNumber(ctxRaw.energyLevel, 1, 5),
      fatigueLevel: asNullableNumber(ctxRaw.fatigueLevel, 1, 5),
      desireToRelax: asNullableNumber(ctxRaw.desireToRelax, 0, 1),
      desireForAdrenaline: asNullableNumber(ctxRaw.desireForAdrenaline, 0, 1),
      desireToEscape: asNullableNumber(ctxRaw.desireToEscape, 0, 1),
      availableMinutes: asNullableNumber(ctxRaw.availableMinutes, 5, 1440),
      budgetMax: asNullableNumber(ctxRaw.budgetMax, 0, 10000),
      budgetCurrency: typeof ctxRaw.budgetCurrency === 'string' ? ctxRaw.budgetCurrency.slice(0, 8).toUpperCase() : 'USD',
      socialMode,
      readyForComplexity: asNullableNumber(ctxRaw.readyForComplexity, 0, 1),
      pausabilityRequired: Boolean(ctxRaw.pausabilityRequired),
      narrativeFocus:
        ctxRaw.narrativeFocus === 'narrative' || ctxRaw.narrativeFocus === 'gameplay'
          ? ctxRaw.narrativeFocus
          : null,
      physicalControl: asNullableNumber(ctxRaw.physicalControl, 1, 3),
      atmosphere,
    },
    weights: {
      groups: groupWeights,
      criteria: criteriaWeights,
    },
    hardConstraints: {
      requirePausable: typeof hcRaw.requirePausable === 'boolean' ? hcRaw.requirePausable : undefined,
      excludeDislikedGenres: typeof hcRaw.excludeDislikedGenres === 'boolean' ? hcRaw.excludeDislikedGenres : undefined,
      enforcePlatformCompatibility:
        typeof hcRaw.enforcePlatformCompatibility === 'boolean' ? hcRaw.enforcePlatformCompatibility : undefined,
      enforceBudget: typeof hcRaw.enforceBudget === 'boolean' ? hcRaw.enforceBudget : undefined,
      enforceHardwareMinimum:
        typeof hcRaw.enforceHardwareMinimum === 'boolean' ? hcRaw.enforceHardwareMinimum : undefined,
      enforceLanguage: typeof hcRaw.enforceLanguage === 'boolean' ? hcRaw.enforceLanguage : undefined,
      requireFreeOnly: typeof hcRaw.requireFreeOnly === 'boolean' ? hcRaw.requireFreeOnly : undefined,
      minRelevanceScore:
        typeof hcRaw.minRelevanceScore === 'number' && Number.isFinite(hcRaw.minRelevanceScore)
          ? Math.max(0, Math.min(100, hcRaw.minRelevanceScore))
          : undefined,
    },
    limit: typeof obj.limit === 'number' && Number.isFinite(obj.limit) ? Math.max(1, Math.min(30, Math.floor(obj.limit))) : 6,
    diversityFactor:
      typeof obj.diversityFactor === 'number' && Number.isFinite(obj.diversityFactor)
        ? Math.max(0, Math.min(1, obj.diversityFactor))
        : 0.25,
  };

  return {
    request,
    locale: validateLocale(obj.locale),
    userId: validateUserId(obj.userId),
  };
}

export function validateFeedbackPayload(raw: unknown): {
  gameId: number;
  feedbackType: UserFeedbackType;
  userId: string | null;
  sessionId: string | null;
  note: string | null;
} {
  if (!raw || typeof raw !== 'object') throw new Error('Feedback payload must be an object.');
  const obj = raw as Record<string, unknown>;
  const gameId = Number(obj.gameId);
  if (!Number.isInteger(gameId) || gameId <= 0) throw new Error('Valid positive integer gameId is required.');
  if (typeof obj.feedbackType !== 'string' || !VALID_FEEDBACK.has(obj.feedbackType as UserFeedbackType)) {
    throw new Error('Invalid feedbackType.');
  }
  return {
    gameId,
    feedbackType: obj.feedbackType as UserFeedbackType,
    userId: validateUserId(obj.userId),
    sessionId: typeof obj.sessionId === 'string' && obj.sessionId.length <= 100 ? obj.sessionId : null,
    note: typeof obj.note === 'string' ? obj.note.slice(0, 500) : null,
  };
}
