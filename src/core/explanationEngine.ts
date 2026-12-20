import type {
  CriterionContribution,
  EnrichedGame,
  GroupScores,
  Locale,
  RecommendationExplanation,
  SessionContext,
} from './types.ts';

function formatTraitPhrase(key: string, value: number, locale: Locale): string | null {
  const high = value >= 0.65;
  const low = value <= 0.35;
  if (!high && !low) return null;

  const ruMap: Record<string, [string, string]> = {
    relaxing: ['спокойный и расслабляющий темп', 'высокий темп без расслабления'],
    dynamism: ['высокая динамика', 'размеренный ритм'],
    tension: ['выраженное напряжение и риск', 'низкий уровень напряжения'],
    coziness: ['уютная атмосфера', 'суровая обстановка'],
    atmospheric: ['сильная атмосферность', 'минимум акцента на атмосфере'],
    darkness: ['мрачный тон', 'светлая эстетика'],
    humor: ['заметный юмор', 'серьёзный тон'],
    nostalgia: ['ностальгическое настроение', 'современная подача'],
    senseOfAdventure: ['яркий дух приключения', 'камерный масштаб'],
    immersion: ['глубокое погружение в мир', 'аркадная подача'],
    intellectualLoad: ['высокая интеллектуальная нагрузка', 'простые для освоения правила'],
    concentrationRequired: ['требует высокой концентрации', 'не требует постоянного напряжения внимания'],
    competitiveStress: ['высокий соревновательный накал', 'минимум соревновательного стресса'],
    emotionalWeight: ['эмоционально насыщенные и серьёзные темы', 'лёгкое настроение'],
    frustration: ['высокий риск фрустрации', 'дружелюбный порог входа'],
    senseOfAchievement: ['сильное чувство достижения', 'ненапряжённый прогресс'],
    creativeFreedom: ['широкая творческая свобода', 'чётко заданная структура'],
    socialEngagement: ['активное социальное взаимодействие', 'ориентация на одиночный опыт'],
    explorationFreedom: ['свобода исследования', 'линейное прохождение'],
    emotionalIntensity: ['яркая эмоциональная интенсивность', 'сдержанный эмоциональный тон'],
  };

  const ukMap: Record<string, [string, string]> = {
    relaxing: ['спокійний та розслаблюючий темп', 'високий темп без розслаблення'],
    dynamism: ['висока динаміка', 'розмірений ритм'],
    tension: ['виражена напруга та ризик', 'низький рівень напруги'],
    coziness: ['затишна атмосфера', 'сувора обстановка'],
    atmospheric: ['сильна атмосферність', 'мінімум акценту на атмосфері'],
    darkness: ['похмурий тон', 'світла естетика'],
    humor: ['помітний гумор', 'серйозний тон'],
    nostalgia: ['ностальгічний настрій', 'сучасна подача'],
    senseOfAdventure: ['яскравий дух пригоди', 'камерний масштаб'],
    immersion: ['глибоке занурення у світ', 'аркадна подача'],
    intellectualLoad: ['високе інтелектуальне навантаження', 'прості правила'],
    concentrationRequired: ['потребує високої концентрації', 'не потребує постійного напруження уваги'],
    competitiveStress: ['високий змагальний накал', 'мінімум змагального стресу'],
    emotionalWeight: ['серйозні емоційні теми', 'легкий настрій'],
    frustration: ['високий ризик фрустрації', 'дружній поріг входу'],
    senseOfAchievement: ['сильне відчуття досягнення', 'ненапружений прогрес'],
    creativeFreedom: ['широка творча свобода', 'чітка структура'],
    socialEngagement: ['активна соціальна взаємодія', 'одиночний досвід'],
    explorationFreedom: ['свобода дослідження', 'лінійне проходження'],
    emotionalIntensity: ['яскрава емоційна інтенсивність', 'стриманий емоційний тон'],
  };

  const enMap: Record<string, [string, string]> = {
    relaxing: ['calm, relaxing pace', 'non-relaxing high pace'],
    dynamism: ['high dynamism', 'measured pacing'],
    tension: ['strong tension and risk', 'low tension'],
    coziness: ['cozy atmosphere', 'grittier tone'],
    atmospheric: ['rich atmosphere', 'minimal atmospheric focus'],
    darkness: ['dark tone', 'brighter aesthetic'],
    humor: ['noticeable humor', 'serious tone'],
    nostalgia: ['nostalgic vibe', 'modern feel'],
    senseOfAdventure: ['strong sense of adventure', 'compact scale'],
    immersion: ['deep world immersion', 'arcade-style flow'],
    intellectualLoad: ['high intellectual load', 'light mental load'],
    concentrationRequired: ['requires strong focus', 'easy to play without constant focus'],
    competitiveStress: ['high competitive intensity', 'low competitive stress'],
    emotionalWeight: ['emotionally heavy themes', 'lighthearted mood'],
    frustration: ['higher frustration risk', 'forgiving flow'],
    senseOfAchievement: ['strong sense of achievement', 'laid-back progression'],
    creativeFreedom: ['broad creative freedom', 'structured gameplay'],
    socialEngagement: ['active social interaction', 'solo-oriented experience'],
    explorationFreedom: ['freedom to explore', 'linear progression'],
    emotionalIntensity: ['strong emotional intensity', 'restrained emotional tone'],
  };

  const dict = locale === 'uk' ? ukMap : locale === 'en' ? enMap : ruMap;
  const pair = dict[key];
  if (!pair) return null;
  return high ? pair[0] : pair[1];
}

export function buildRecommendationExplanation(params: {
  game: EnrichedGame;
  contributions: CriterionContribution[];
  groupScores: GroupScores;
  matchScore: number;
  context: SessionContext;
  moodVsDesiredConflict: boolean;
  locale?: Locale;
}): RecommendationExplanation {
  const { game, contributions, matchScore, moodVsDesiredConflict, locale = 'ru' } = params;

  const matched = contributions
    .filter(c => c.status === 'matched' && c.effectiveWeight > 0)
    .sort((a, b) => b.effectiveWeight - a.effectiveWeight);

  const mismatched = contributions
    .filter(c => c.status === 'mismatched' && c.effectiveWeight > 0)
    .sort((a, b) => b.weightedMismatch - a.weightedMismatch);

  const unknowns = contributions
    .filter(c => c.status === 'unknown')
    .map(c => c.label);

  const reasons: string[] = [];
  for (const c of matched.slice(0, 4)) {
    if (c.key.startsWith('emotion:')) {
      const traitKey = c.key.slice('emotion:'.length);
      const val = game.emotionalProfile.traits[traitKey];
      const phrase = typeof val === 'number' ? formatTraitPhrase(traitKey, val, locale) : null;
      if (phrase) {
        reasons.push(`${c.label}: ${phrase} (${Math.round(c.matchScore ?? 0)}%)`);
        continue;
      }
    }
    reasons.push(
      c.detail
        ? `${c.label}: ${c.detail}`
        : `${c.label}: совпадение ${Math.round(c.matchScore ?? 0)}%`
    );
  }

  if (game.metrics.isPausable === true && params.context.pausabilityRequired) {
    reasons.push(
      locale === 'en'
        ? 'Supports pausing whenever needed'
        : locale === 'uk'
        ? 'Підтримує паузу в будь-який момент'
        : 'Поддерживает паузу в любой момент'
    );
  }

  const caveats: string[] = [];
  for (const c of mismatched.slice(0, 3)) {
    caveats.push(
      c.detail
        ? `${c.label}: ${c.detail}`
        : locale === 'en'
        ? `Lower match on "${c.label}" (${Math.round(c.matchScore ?? 0)}%)`
        : locale === 'uk'
        ? `Нижча відповідність за «${c.label}» (${Math.round(c.matchScore ?? 0)}%)`
        : `Слабее совпадает по критерию «${c.label}» (${Math.round(c.matchScore ?? 0)}%)`
    );
  }

  if (game.dataCompleteness < 0.5) {
    caveats.push(
      locale === 'en'
        ? `Limited source metadata (${Math.round(game.dataCompleteness * 100)}% completeness)`
        : locale === 'uk'
        ? `Обмежена повнота даних (${Math.round(game.dataCompleteness * 100)}%)`
        : `Неполные данные в каталоге (${Math.round(game.dataCompleteness * 100)}%)`
    );
  }

  const moodDistinctionNote = moodVsDesiredConflict
    ? locale === 'en'
      ? 'Your desired experience differs from your current energy/mood — recommendations follow what you want right now.'
      : locale === 'uk'
      ? 'Бажаний ігровий досвід відрізняється від поточного стану — підбір орієнтовано саме на те, чого ви хочете зараз.'
      : 'Желаемый игровой опыт отличается от текущего состояния — подбор ориентирован именно на то, чего вы хотите сейчас.'
    : undefined;

  const summary =
    locale === 'en'
      ? `${game.name} scores ${Math.round(matchScore)}/100 for your current request${
          matched[0] ? `, led by ${matched[0].label.toLowerCase()}` : ''
        }.`
      : locale === 'uk'
      ? `${game.name} відповідає вашому поточному запиту на ${Math.round(matchScore)}/100${
          matched[0] ? `, насамперед за критерієм «${matched[0].label}»` : ''
        }.`
      : `${game.name} соответствует вашему текущему запросу на ${Math.round(matchScore)}/100${
          matched[0] ? `, прежде всего по критерию «${matched[0].label}»` : ''
        }.`;

  return {
    summary,
    reasons: reasons.slice(0, 5),
    caveats: caveats.slice(0, 4),
    unknowns: unknowns.slice(0, 6),
    moodDistinctionNote,
  };
}
