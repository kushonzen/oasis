import type {
  Atmosphere,
  DesiredEmotionPreset,
  EmotionalTraitVector,
  Locale,
  MoodPreset,
  SessionContext,
  UserPreferences,
} from './types.ts';
import { clamp01 } from './emotionalProfile.ts';

export interface MoodOption {
  key: MoodPreset;
  label: Record<Locale, string>;
}

export interface DesiredEmotionOption {
  key: DesiredEmotionPreset;
  label: Record<Locale, string>;
  traits: EmotionalTraitVector;
}

export const MOOD_OPTIONS: MoodOption[] = [
  { key: 'stressed', label: { ru: 'В стрессе', uk: 'У стресі', en: 'Stressed' } },
  { key: 'tired', label: { ru: 'Устал(а)', uk: 'Втомлений(а)', en: 'Tired' } },
  { key: 'bored', label: { ru: 'Скучно', uk: 'Нудно', en: 'Bored' } },
  { key: 'calm', label: { ru: 'Спокоен(на)', uk: 'Спокійний(а)', en: 'Calm' } },
  { key: 'energetic', label: { ru: 'Бодрый(ая)', uk: 'Бадьорий(а)', en: 'Energetic' } },
  { key: 'sad', label: { ru: 'Грустно', uk: 'Сумно', en: 'Down / Sad' } },
  { key: 'focused', label: { ru: 'Собран(а)', uk: 'Зібраний(а)', en: 'Focused' } },
  { key: 'social', label: { ru: 'Хочется компании', uk: 'Хочеться компанії', en: 'Social' } },
  { key: 'nostalgic', label: { ru: 'Ностальгия', uk: 'Ностальгія', en: 'Nostalgic' } },
  { key: 'curious', label: { ru: 'Любопытство', uk: 'Цікавість', en: 'Curious' } },
  { key: 'neutral', label: { ru: 'Нейтрально', uk: 'Нейтрально', en: 'Neutral' } },
];

/**
 * Desired emotions directly express the gameplay experience the user WANTS NOW.
 * They intentionally override assumptions inferred from currentMood (e.g. a tired
 * user who chooses "adrenaline" gets high dynamism, NOT forced cozy games).
 */
export const DESIRED_EMOTION_OPTIONS: DesiredEmotionOption[] = [
  {
    key: 'relax',
    label: { ru: 'Расслабиться', uk: 'Розслабитися', en: 'Relax' },
    traits: { relaxing: 0.9, coziness: 0.75, tension: 0.1, frustration: 0.1, competitiveStress: 0.05, dynamism: 0.25 },
  },
  {
    key: 'adrenaline',
    label: { ru: 'Адреналин и драйв', uk: 'Адреналін і драйв', en: 'Adrenaline' },
    traits: { dynamism: 0.92, tension: 0.75, relaxing: 0.12, concentrationRequired: 0.75, senseOfAchievement: 0.75 },
  },
  {
    key: 'escape',
    label: { ru: 'Отвлечься / погрузиться', uk: 'Відволіктися / зануритися', en: 'Escape & Immerse' },
    traits: { immersion: 0.92, atmospheric: 0.88, senseOfAdventure: 0.78, explorationFreedom: 0.72 },
  },
  {
    key: 'cozy',
    label: { ru: 'Уют и тепло', uk: 'Затишок і тепло', en: 'Cozy' },
    traits: { coziness: 0.95, relaxing: 0.85, darkness: 0.08, emotionalWeight: 0.2, frustration: 0.12 },
  },
  {
    key: 'laugh',
    label: { ru: 'Посмеяться', uk: 'Посміятися', en: 'Laugh' },
    traits: { humor: 0.92, darkness: 0.15, emotionalWeight: 0.18, relaxing: 0.65 },
  },
  {
    key: 'wonder',
    label: { ru: 'Восторг и открытие', uk: 'Захоплення і відкриття', en: 'Wonder' },
    traits: { senseOfAdventure: 0.9, explorationFreedom: 0.88, atmospheric: 0.85, immersion: 0.82 },
  },
  {
    key: 'challenge',
    label: { ru: 'Испытание и мастерство', uk: 'Випробування і майстерність', en: 'Challenge' },
    traits: { senseOfAchievement: 0.92, concentrationRequired: 0.85, intellectualLoad: 0.72 },
  },
  {
    key: 'thrill',
    label: { ru: 'Острота и напряжение', uk: 'Гострота і напруга', en: 'Thrill' },
    traits: { tension: 0.92, darkness: 0.75, emotionalIntensity: 0.8, atmospheric: 0.8 },
  },
  {
    key: 'catharsis',
    label: { ru: 'Глубокая драма', uk: 'Глибока драма', en: 'Emotional Depth' },
    traits: { emotionalIntensity: 0.92, emotionalWeight: 0.82, immersion: 0.88, atmospheric: 0.8 },
  },
  {
    key: 'create',
    label: { ru: 'Творить и строить', uk: 'Творити і будувати', en: 'Create' },
    traits: { creativeFreedom: 0.95, explorationFreedom: 0.7, frustration: 0.2, relaxing: 0.7 },
  },
  {
    key: 'connect',
    label: { ru: 'Поиграть с людьми', uk: 'Пограти з людьми', en: 'Connect' },
    traits: { socialEngagement: 0.92, humor: 0.55 },
  },
  {
    key: 'nostalgia',
    label: { ru: 'Ностальгия', uk: 'Ностальгія', en: 'Nostalgia' },
    traits: { nostalgia: 0.92, atmospheric: 0.65, senseOfAdventure: 0.6 },
  },
  {
    key: 'think',
    label: { ru: 'Подумать / стратегия', uk: 'Подумати / стратегія', en: 'Think' },
    traits: { intellectualLoad: 0.92, concentrationRequired: 0.75, dynamism: 0.28 },
  },
];

/**
 * Soft baseline hints from current mood ONLY used when the user has NOT
 * specified explicit desired emotions or conflicting desires.
 */
const MOOD_FALLBACK_HINTS: Record<MoodPreset, EmotionalTraitVector> = {
  stressed: { relaxing: 0.75, frustration: 0.15, competitiveStress: 0.1 },
  tired: { concentrationRequired: 0.25, frustration: 0.2, intellectualLoad: 0.3 },
  bored: { dynamism: 0.72, senseOfAdventure: 0.75, senseOfAchievement: 0.65 },
  calm: { atmospheric: 0.75, immersion: 0.7, relaxing: 0.65 },
  energetic: { dynamism: 0.8, senseOfAdventure: 0.72, tension: 0.55 },
  sad: { coziness: 0.68, atmospheric: 0.75, emotionalIntensity: 0.65 },
  focused: { intellectualLoad: 0.75, concentrationRequired: 0.75, senseOfAchievement: 0.7 },
  social: { socialEngagement: 0.82, humor: 0.55 },
  nostalgic: { nostalgia: 0.85, atmospheric: 0.65 },
  curious: { explorationFreedom: 0.82, senseOfAdventure: 0.78, intellectualLoad: 0.6 },
  neutral: {},
};

const DESIRED_MAP = new Map(DESIRED_EMOTION_OPTIONS.map(o => [o.key, o.traits]));

export function createDefaultPreferences(): UserPreferences {
  return {
    favoriteGameIds: [],
    favoriteGenres: [],
    dislikedGenres: [],
    preferredMechanics: [],
    favoriteSettings: [],
    platforms: [],
    pcSpecs: null,
    preferredLanguages: [],
    preferredDifficulty: null,
  };
}

export function createDefaultSessionContext(atmosphere: Atmosphere = 'night'): SessionContext {
  return {
    currentMood: null,
    desiredEmotions: [],
    energyLevel: 3,
    fatigueLevel: null,
    desireToRelax: null,
    desireForAdrenaline: null,
    desireToEscape: null,
    availableMinutes: null,
    budgetMax: null,
    budgetCurrency: 'USD',
    socialMode: null,
    readyForComplexity: null,
    pausabilityRequired: false,
    narrativeFocus: null,
    physicalControl: null,
    atmosphere,
  };
}

/**
 * Separates current mood from desired experience cleanly:
 * 1. Start from soft mood hints ONLY if no desired emotions were chosen.
 * 2. Average all explicitly chosen desired emotions (strong priority).
 * 3. Apply explicit desire sliders (relax / adrenaline / escape / complexity / energy).
 * 4. Apply explicit manual trait overrides last.
 */
export function buildTargetEmotionalProfile(context: SessionContext): {
  target: EmotionalTraitVector;
  moodVsDesiredConflict: boolean;
} {
  const accum: Record<string, { sum: number; weight: number }> = {};

  const add = (key: string, value: number, weight: number) => {
    if (!Number.isFinite(value) || weight <= 0) return;
    if (!accum[key]) accum[key] = { sum: 0, weight: 0 };
    accum[key].sum += clamp01(value) * weight;
    accum[key].weight += weight;
  };

  const hasDesired = context.desiredEmotions.length > 0;

  // 1. Current mood provides soft priors only when user hasn't picked desired emotions
  if (context.currentMood && context.currentMood !== 'neutral') {
    const moodHints = MOOD_FALLBACK_HINTS[context.currentMood] ?? {};
    const moodWeight = hasDesired ? 0.15 : 0.7;
    for (const [k, v] of Object.entries(moodHints)) {
      if (typeof v === 'number') add(k, v, moodWeight);
    }
  }

  // 2. Desired emotions strongly drive the target profile
  for (const desiredKey of context.desiredEmotions) {
    const vec = DESIRED_MAP.get(desiredKey);
    if (!vec) continue;
    for (const [k, v] of Object.entries(vec)) {
      if (typeof v === 'number') add(k, v, 1.0);
    }
  }

  // Detect intentional distinction between current state and desired experience
  const isLowState =
    context.currentMood === 'tired' ||
    context.currentMood === 'stressed' ||
    (context.fatigueLevel !== null && context.fatigueLevel >= 4) ||
    (context.energyLevel !== null && context.energyLevel <= 2);

  const wantsHighIntensity =
    context.desiredEmotions.includes('adrenaline') ||
    context.desiredEmotions.includes('challenge') ||
    context.desiredEmotions.includes('thrill') ||
    (context.desireForAdrenaline !== null && context.desireForAdrenaline >= 0.7);

  const moodVsDesiredConflict = Boolean(isLowState && wantsHighIntensity);

  // 3. Explicit sliders refine or override mood defaults
  if (context.energyLevel !== null && !moodVsDesiredConflict) {
    const energyNorm = clamp01((context.energyLevel - 1) / 4);
    add('dynamism', energyNorm, hasDesired ? 0.35 : 0.8);
    add('relaxing', 1 - energyNorm * 0.75, hasDesired ? 0.2 : 0.45);
  }

  if (context.fatigueLevel !== null && !wantsHighIntensity) {
    const fatigueNorm = clamp01((context.fatigueLevel - 1) / 4);
    // Higher fatigue slightly lowers desired frustration/concentration unless user wants challenge
    add('frustration', Math.max(0.08, 0.55 - fatigueNorm * 0.45), 0.35);
    add('concentrationRequired', Math.max(0.18, 0.7 - fatigueNorm * 0.45), 0.3);
  }

  if (context.desireToRelax !== null) {
    add('relaxing', context.desireToRelax, 0.9);
    add('coziness', 0.2 + context.desireToRelax * 0.65, 0.45);
    add('tension', 1 - context.desireToRelax * 0.85, 0.45);
  }

  if (context.desireForAdrenaline !== null) {
    add('dynamism', context.desireForAdrenaline, 1.0);
    add('tension', 0.2 + context.desireForAdrenaline * 0.7, 0.6);
    add('relaxing', 1 - context.desireForAdrenaline * 0.85, 0.45);
  }

  if (context.desireToEscape !== null) {
    add('immersion', context.desireToEscape, 0.9);
    add('atmospheric', 0.25 + context.desireToEscape * 0.65, 0.5);
    add('senseOfAdventure', 0.2 + context.desireToEscape * 0.6, 0.4);
  }

  if (context.readyForComplexity !== null) {
    add('intellectualLoad', context.readyForComplexity, 0.85);
    add('concentrationRequired', 0.2 + context.readyForComplexity * 0.65, 0.5);
  }

  if (context.socialMode === 'solo') {
    add('socialEngagement', 0.1, 0.65);
  } else if (context.socialMode === 'coop') {
    add('socialEngagement', 0.75, 0.7);
  } else if (context.socialMode === 'multiplayer') {
    add('socialEngagement', 0.92, 0.75);
    add('competitiveStress', 0.68, 0.35);
  }

  if (context.narrativeFocus === 'narrative') {
    add('immersion', 0.85, 0.45);
    add('emotionalIntensity', 0.75, 0.4);
  } else if (context.narrativeFocus === 'gameplay') {
    add('senseOfAchievement', 0.72, 0.35);
  }

  const target: EmotionalTraitVector = {};
  for (const [k, { sum, weight }] of Object.entries(accum)) {
    target[k] = Math.round(clamp01(sum / weight) * 1000) / 1000;
  }

  // 4. Explicit manual trait overrides take absolute precedence
  if (context.targetTraits) {
    for (const [k, v] of Object.entries(context.targetTraits)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        target[k] = Math.round(clamp01(v) * 1000) / 1000;
      }
    }
  }

  return { target, moodVsDesiredConflict };
}
