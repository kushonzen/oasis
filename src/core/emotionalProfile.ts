import type { EmotionalTraitDefinition, Locale } from './types.ts';

/**
 * Extensible registry of expected emotional-experience traits for games.
 * New traits can be registered at runtime via `registerEmotionalTrait()`
 * without modifying the recommendation algorithm.
 */
const CORE_TRAITS: EmotionalTraitDefinition[] = [
  {
    key: 'relaxing',
    group: 'pace',
    correlationCluster: 'calm_vs_adrenaline',
    label: { ru: 'Расслабляющий характер', uk: 'Розслаблюючий характер', en: 'Relaxing' },
    description: {
      ru: 'Спокойный ритм и низкое давление со стороны игровых механик.',
      uk: 'Спокійний ритм і низький тиск з боку ігрових механік.',
      en: 'Calm pace with low mechanical pressure.',
    },
  },
  {
    key: 'dynamism',
    group: 'pace',
    correlationCluster: 'calm_vs_adrenaline',
    label: { ru: 'Динамичность', uk: 'Динамічність', en: 'Dynamism' },
    description: {
      ru: 'Скорость событий, темп боя или передвижения.',
      uk: 'Швидкість подій, темп бою або пересування.',
      en: 'Speed of events, combat, or movement.',
    },
  },
  {
    key: 'tension',
    group: 'pace',
    correlationCluster: 'stress_tension',
    label: { ru: 'Напряжённость', uk: 'Напруженість', en: 'Tension' },
    description: {
      ru: 'Ощущение риска, опасности и ожидания неожиданного.',
      uk: 'Відчуття ризику, небезпеки та очікування несподіваного.',
      en: 'Sense of risk, danger, and suspense.',
    },
  },
  {
    key: 'emotionalIntensity',
    group: 'tone',
    label: { ru: 'Эмоциональная интенсивность', uk: 'Емоційна інтенсивність', en: 'Emotional Intensity' },
    description: {
      ru: 'Сила ожидаемых сюжетных или игровых эмоциональных пиков.',
      uk: 'Сила очікуваних сюжетних або ігрових емоційних піків.',
      en: 'Strength of expected narrative or gameplay emotional peaks.',
    },
  },
  {
    key: 'atmospheric',
    group: 'tone',
    correlationCluster: 'immersion_atmos',
    label: { ru: 'Атмосферность', uk: 'Атмосферність', en: 'Atmospheric' },
    description: {
      ru: 'Выразительность мира, аудиовизуального стиля и настроения.',
      uk: 'Виразність світу, аудіовізуального стилю та настрою.',
      en: 'Richness of world, audiovisual style, and mood.',
    },
  },
  {
    key: 'coziness',
    group: 'tone',
    correlationCluster: 'calm_vs_adrenaline',
    label: { ru: 'Уютность', uk: 'Затишність', en: 'Coziness' },
    description: {
      ru: 'Тёплая, безопасная и дружелюбная обстановка.',
      uk: 'Тепла, безпечна та дружня обстановка.',
      en: 'Warm, safe, welcoming environment.',
    },
  },
  {
    key: 'darkness',
    group: 'tone',
    correlationCluster: 'dark_heavy',
    label: { ru: 'Мрачность', uk: 'Похмурість', en: 'Darkness' },
    description: {
      ru: 'Тёмная эстетика, хоррор, готические или постапокалиптические мотивы.',
      uk: 'Темна естетика, хорор, готичні або постапокаліптичні мотиви.',
      en: 'Dark aesthetics, horror, gothic, or grim motifs.',
    },
  },
  {
    key: 'humor',
    group: 'tone',
    label: { ru: 'Юмор', uk: 'Гумор', en: 'Humor' },
    description: {
      ru: 'Комедийные ситуации, сатира и лёгкая самоирония.',
      uk: 'Комедійні ситуації, сатира та легка самоіронія.',
      en: 'Comedy, satire, and lighthearted wit.',
    },
  },
  {
    key: 'nostalgia',
    group: 'tone',
    label: { ru: 'Ностальгичность', uk: 'Ностальгічність', en: 'Nostalgia' },
    description: {
      ru: 'Классические формулы, ретро-эстетика или знакомые серии.',
      uk: 'Класичні формули, ретро-естетика або знайомі серії.',
      en: 'Classic formulas, retro aesthetics, or timeless series.',
    },
  },
  {
    key: 'senseOfAdventure',
    group: 'agency',
    label: { ru: 'Чувство приключения', uk: 'Відчуття пригоди', en: 'Sense of Adventure' },
    description: {
      ru: 'Дух путешествия, новых открытий и масштабных событий.',
      uk: 'Дух подорожі, нових відкриттів та масштабних подій.',
      en: 'Spirit of travel, discovery, and grand journeys.',
    },
  },
  {
    key: 'immersion',
    group: 'tone',
    correlationCluster: 'immersion_atmos',
    label: { ru: 'Погружение в игровой мир', uk: 'Занурення в ігровий світ', en: 'Immersion' },
    description: {
      ru: 'Глубина вовлечения в сюжет, роли и окружение.',
      uk: 'Глибина залучення у сюжет, ролі та оточення.',
      en: 'Depth of involvement in story, role, and setting.',
    },
  },
  {
    key: 'intellectualLoad',
    group: 'cognition',
    correlationCluster: 'cognitive_demand',
    label: { ru: 'Интеллектуальная нагрузка', uk: 'Інтелектуальне навантаження', en: 'Intellectual Load' },
    description: {
      ru: 'Требования к планированию, логике, стратегии и решению задач.',
      uk: 'Вимоги до планування, логіки, стратегії та вирішення задач.',
      en: 'Demand for planning, logic, strategy, and problem-solving.',
    },
  },
  {
    key: 'concentrationRequired',
    group: 'cognition',
    correlationCluster: 'cognitive_demand',
    label: { ru: 'Необходимость концентрации', uk: 'Необхідність концентрації', en: 'Concentration Required' },
    description: {
      ru: 'Требуемое непрерывное внимание и точность действий.',
      uk: 'Потрібна безперервна увага та точність дій.',
      en: 'Sustained focus and precision demanded.',
    },
  },
  {
    key: 'competitiveStress',
    group: 'social',
    correlationCluster: 'stress_tension',
    label: { ru: 'Соревновательное напряжение', uk: 'Змагальна напруга', en: 'Competitive Stress' },
    description: {
      ru: 'Накал соперничества с другими игроками или жёсткими таблицами лидеров.',
      uk: 'Накал суперництва з іншими гравцями або жорсткими таблицями лідерів.',
      en: 'Intensity of competing against other players.',
    },
  },
  {
    key: 'emotionalWeight',
    group: 'tone',
    correlationCluster: 'dark_heavy',
    label: { ru: 'Эмоциональная тяжесть', uk: 'Емоційна важкість', en: 'Emotional Weight' },
    description: {
      ru: 'Драматичные, тяжёлые или философские темы.',
      uk: 'Драматичні, важкі або філософські теми.',
      en: 'Dramatic, somber, or philosophical themes.',
    },
  },
  {
    key: 'frustration',
    group: 'cognition',
    correlationCluster: 'stress_tension',
    label: { ru: 'Риск фрустрации', uk: 'Ризик фрустрації', en: 'Frustration Risk' },
    description: {
      ru: 'Вероятность повторяющихся поражений и жёсткого наказания за ошибки.',
      uk: 'Ймовірність повторних поразок і жорсткого покарання за помилки.',
      en: 'Likelihood of punishing failure loops and steep spikes.',
    },
  },
  {
    key: 'senseOfAchievement',
    group: 'agency',
    label: { ru: 'Чувство достижения', uk: 'Відчуття досягнення', en: 'Sense of Achievement' },
    description: {
      ru: 'Ощутимый прогресс, преодоление препятствий и награда за мастерство.',
      uk: 'Відчутний прогрес, подолання перешкод і винагорода за майстерність.',
      en: 'Tangible progression, mastery, and rewarding milestones.',
    },
  },
  {
    key: 'creativeFreedom',
    group: 'agency',
    label: { ru: 'Творческая свобода', uk: 'Творча свобода', en: 'Creative Freedom' },
    description: {
      ru: 'Строительство, кастомизация, моддинг и самовыражение.',
      uk: 'Будівництво, кастомізація, моддинг і самовираження.',
      en: 'Building, crafting, customization, and self-expression.',
    },
  },
  {
    key: 'socialEngagement',
    group: 'social',
    label: { ru: 'Социальная вовлечённость', uk: 'Соціальна залученість', en: 'Social Engagement' },
    description: {
      ru: 'Взаимодействие, командная работа или общение с другими людьми.',
      uk: 'Взаємодія, командна робота або спілкування з іншими людьми.',
      en: 'Interaction, teamwork, or communication with others.',
    },
  },
  {
    key: 'explorationFreedom',
    group: 'agency',
    label: { ru: 'Свобода исследования', uk: 'Свобода дослідження', en: 'Exploration Freedom' },
    description: {
      ru: 'Открытость маршрутов, секретов и нелинейного исследования локаций.',
      uk: 'Відкритість маршрутів, секретів і нелінійного дослідження локацій.',
      en: 'Openness of routes, secrets, and non-linear discovery.',
    },
  },
];

const traitRegistry = new Map<string, EmotionalTraitDefinition>(
  CORE_TRAITS.map(def => [def.key, def])
);

export function getEmotionalTraitDefinitions(): EmotionalTraitDefinition[] {
  return [...traitRegistry.values()];
}

export function getEmotionalTraitDefinition(key: string): EmotionalTraitDefinition | undefined {
  return traitRegistry.get(key);
}

export function getEmotionalTraitLabel(key: string, locale: Locale = 'ru'): string {
  const def = traitRegistry.get(key);
  return def ? def.label[locale] : key;
}

/**
 * Registers a custom emotional trait so future research dimensions
 * can be added without modifying the recommendation algorithm.
 */
export function registerEmotionalTrait(definition: EmotionalTraitDefinition): void {
  traitRegistry.set(definition.key, definition);
}

export function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}
