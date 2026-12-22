import React, { useState } from 'react';
import type {
  Atmosphere,
  CriterionGroup,
  DesiredEmotionPreset,
  MoodPreset,
  PlatformName,
  RecommendationRequest,
  SessionContext,
  SocialMode,
  UserPreferences,
} from '../core/types.ts';
import {
  DESIRED_EMOTION_OPTIONS,
  MOOD_OPTIONS,
  createDefaultPreferences,
  createDefaultSessionContext,
} from '../core/userContext.ts';
import { DEFAULT_GROUP_WEIGHTS } from '../core/recommendationEngine.ts';
import { GlassSelect } from './GlassSelect.tsx';
import { getTranslations, translateGenre, translateMechanic, translateSetting, type AppLocale } from '../utils/i18n.ts';
import { SlidersHorizontal, Sparkles, RotateCcw } from 'lucide-react';

interface Props {
  atmosphere: Atmosphere;
  locale: AppLocale;
  availableGenres: string[];
  initialPreferences: UserPreferences;
  initialContext?: SessionContext;
  initialGroupWeights?: Record<CriterionGroup, number>;
  initialMinScore?: number;
  initialEnforcePlatform?: boolean;
  initialEnforceHardware?: boolean;
  onSubmit: (request: RecommendationRequest) => void;
  onPreferencesChange: (prefs: UserPreferences) => void;
  onDraftChange?: (draft: {
    context: SessionContext;
    groupWeights: Record<CriterionGroup, number>;
    minScore: number;
    enforcePlatform: boolean;
    enforceHardware: boolean;
  }) => void;
}

const MECHANIC_OPTIONS = [
  'open-world', 'stealth', 'crafting', 'survival', 'turn-based', 'real-time-tactics',
  'roguelike', 'metroidvania', 'deckbuilding', 'narrative-choice', 'souls-like',
  'puzzle-solving', 'parkour', 'shooter', 'city-building', 'investigation', 'coop-teamwork',
];

const SETTING_OPTIONS = [
  'fantasy', 'sci-fi', 'space', 'post-apocalyptic', 'medieval', 'modern',
  'horror-gothic', 'war-military', 'noir', 'nature', 'retro-pixel', 'dystopian',
];

const PLATFORM_OPTIONS: Array<{ key: PlatformName; label: string }> = [
  { key: 'pc', label: 'PC' },
  { key: 'playstation', label: 'PlayStation' },
  { key: 'xbox', label: 'Xbox' },
  { key: 'nintendo', label: 'Switch' },
  { key: 'macos', label: 'macOS' },
  { key: 'linux', label: 'Linux' },
];

const WEIGHT_LABELS: Record<AppLocale, Record<CriterionGroup, string>> = {
  uk: {
    emotional: 'Емоційна відповідність',
    gameplayPreferences: 'Ігрові вподобання',
    sessionContext: 'Контекст сесії (час/пауза)',
    technical: 'Технічна сумісність',
    commercial: 'Бюджет',
    social: 'Соціальний режим',
  },
  en: {
    emotional: 'Emotional match',
    gameplayPreferences: 'Gameplay preferences',
    sessionContext: 'Session context (time/pause)',
    technical: 'Technical compatibility',
    commercial: 'Budget',
    social: 'Social mode',
  },
};

export const Questionnaire: React.FC<Props> = ({
  atmosphere,
  locale,
  availableGenres,
  initialPreferences,
  initialContext,
  initialGroupWeights,
  initialMinScore = 35,
  initialEnforcePlatform = false,
  initialEnforceHardware = false,
  onSubmit,
  onPreferencesChange,
  onDraftChange,
}) => {
  const t = getTranslations(locale);
  const wLabels = WEIGHT_LABELS[locale];
  const [mode, setMode] = useState<'quick' | 'advanced'>('quick');
  const [prefs, setPrefs] = useState<UserPreferences>(initialPreferences);
  const [context, setContext] = useState<SessionContext>(() => initialContext ?? createDefaultSessionContext(atmosphere));
  const [groupWeights, setGroupWeights] = useState<Record<CriterionGroup, number>>(() =>
    initialGroupWeights ? { ...initialGroupWeights } : { ...DEFAULT_GROUP_WEIGHTS }
  );
  const [minScore, setMinScore] = useState<number>(initialMinScore);
  const [enforcePlatform, setEnforcePlatform] = useState<boolean>(initialEnforcePlatform);
  const [enforceHardware, setEnforceHardware] = useState<boolean>(initialEnforceHardware);

  const updatePrefs = (next: UserPreferences) => {
    setPrefs(next);
    onPreferencesChange(next);
  };

  const handleReset = () => {
    const defaultCtx = createDefaultSessionContext(atmosphere);
    const defaultWeights = { ...DEFAULT_GROUP_WEIGHTS };
    setContext(defaultCtx);
    setGroupWeights(defaultWeights);
    setMinScore(35);
    setEnforcePlatform(false);
    setEnforceHardware(false);
    updatePrefs(createDefaultPreferences());
    onDraftChange?.({
      context: defaultCtx,
      groupWeights: defaultWeights,
      minScore: 35,
      enforcePlatform: false,
      enforceHardware: false,
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onDraftChange?.({ context, groupWeights, minScore, enforcePlatform, enforceHardware });
    onSubmit({
      preferences: prefs,
      context: { ...context, atmosphere },
      weights: { groups: groupWeights },
      hardConstraints: {
        requirePausable: context.pausabilityRequired,
        excludeDislikedGenres: true,
        enforcePlatformCompatibility: enforcePlatform,
        enforceBudget: true,
        enforceHardwareMinimum: enforceHardware,
        requireFreeOnly: context.budgetMax === 0,
        minRelevanceScore: minScore,
      },
      limit: 6,
      diversityFactor: 0.25,
    });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="glass-panel animate-fade-in delay-300"
      style={{ maxWidth: '880px', margin: '0 auto', width: '100%' }}
    >
      <div style={{ textAlign: 'center', marginBottom: '20px' }}>
        <h2 className="text-xl font-semibold text-amber" style={{ margin: 0 }}>
          {t.qTitle}
        </h2>
        <p className="text-muted" style={{ fontSize: '0.84rem', marginTop: '4px', marginBottom: '16px' }}>
          {t.qSubtitle}
        </p>

        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <div className="switch-wrapper" style={{ width: '280px', display: 'grid', gridTemplateColumns: '1fr 1fr' }}>
            <button
              type="button"
              className={`switch-option ${mode === 'quick' ? 'selected' : ''}`}
              style={{ background: 'transparent', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', whiteSpace: 'nowrap', padding: '8px 14px' }}
              onClick={() => setMode('quick')}
            >
              <Sparkles size={14} /> {t.modeQuick}
            </button>
            <button
              type="button"
              className={`switch-option ${mode === 'advanced' ? 'selected' : ''}`}
              style={{ background: 'transparent', border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', whiteSpace: 'nowrap', padding: '8px 14px' }}
              onClick={() => setMode('advanced')}
            >
              <SlidersHorizontal size={14} /> {t.modeAdvanced}
            </button>
            <div className="switch-marker" style={{ width: 'calc(50% - 4px)', left: mode === 'quick' ? '4px' : '50%' }} />
          </div>
        </div>
      </div>

      {/* Core Mood & Desired Experience (clean dropdowns) */}
      <div className="responsive-two-col mb-6">
        <GlassSelect
          label={t.moodLabel}
          value={context.currentMood ?? ''}
          placeholder={t.skip}
          options={[
            { value: '', label: t.skip },
            ...MOOD_OPTIONS.map(o => ({ value: o.key, label: o.label[locale] })),
          ]}
          onChange={val => setContext(c => ({ ...c, currentMood: val ? (val as MoodPreset) : null }))}
        />

        <GlassSelect
          multiple
          accent="sky"
          label={t.desiredLabel}
          values={context.desiredEmotions}
          placeholder={t.desiredPlaceholder}
          options={DESIRED_EMOTION_OPTIONS.map(o => ({ value: o.key, label: o.label[locale] }))}
          onChange={vals => setContext(c => ({ ...c, desiredEmotions: vals as DesiredEmotionPreset[] }))}
        />
      </div>

      {/* Quick Core Context */}
      <div className="responsive-two-col mb-6">
        <div>
          <label className="text-muted block" style={{ marginBottom: '8px', fontSize: '0.84rem' }}>
            {t.energyLabel}: <strong className="text-amber">{context.energyLevel ?? t.skip}</strong>
          </label>
          <input
            type="range"
            min="1"
            max="5"
            value={context.energyLevel ?? 3}
            onChange={e => setContext(c => ({ ...c, energyLevel: parseInt(e.target.value, 10) }))}
          />
          <div className="slider-caption"><span>{t.energyLow}</span><span>{t.energyHigh}</span></div>
        </div>

        <GlassSelect
          label={t.timeLabel}
          value={context.availableMinutes === null ? '' : String(context.availableMinutes)}
          options={[
            { value: '', label: t.timeAny },
            { value: '25', label: t.time25 },
            { value: '45', label: t.time45 },
            { value: '90', label: t.time90 },
            { value: '180', label: t.time180 },
          ]}
          onChange={val => setContext(c => ({ ...c, availableMinutes: val ? Number(val) : null }))}
        />
      </div>

      <div className="responsive-three-col mb-6">
        <GlassSelect
          label={t.socialLabel}
          value={context.socialMode ?? ''}
          options={[
            { value: '', label: t.socialAny },
            { value: 'solo', label: t.socialSolo },
            { value: 'coop', label: t.socialCoop },
            { value: 'multiplayer', label: t.socialMulti },
          ]}
          onChange={val => setContext(c => ({ ...c, socialMode: val ? (val as SocialMode) : null }))}
        />

        <GlassSelect
          label={t.pauseLabel}
          value={context.pausabilityRequired ? 'yes' : 'no'}
          options={[
            { value: 'no', label: t.pauseOptional },
            { value: 'yes', label: t.pauseRequired },
          ]}
          onChange={val => setContext(c => ({ ...c, pausabilityRequired: val === 'yes' }))}
        />

        <GlassSelect
          label={t.budgetLabel}
          value={context.budgetMax === null ? '' : String(context.budgetMax)}
          options={[
            { value: '', label: t.budgetAny },
            { value: '0', label: t.budgetFree },
            { value: '20', label: '≤ $20' },
            { value: '40', label: '≤ $40' },
          ]}
          onChange={val => setContext(c => ({ ...c, budgetMax: val === '' ? null : Number(val) }))}
        />
      </div>

      {/* Advanced Mode Section */}
      {mode === 'advanced' && (
        <div style={{ borderTop: '1px solid rgba(255,255,255,0.1)', paddingTop: '20px', marginBottom: '24px' }}>
          <div className="responsive-two-col mb-6">
            <div>
              <label className="text-muted block" style={{ marginBottom: '8px', fontSize: '0.88rem' }}>
                {t.fatigueLabel}: <strong className="text-amber">{context.fatigueLevel ?? t.skip}</strong>
              </label>
              <input
                type="range"
                min="1"
                max="5"
                value={context.fatigueLevel ?? 3}
                onChange={e => setContext(c => ({ ...c, fatigueLevel: parseInt(e.target.value, 10) }))}
              />
              <div className="slider-caption"><span>{t.fatigueLow}</span><span>{t.fatigueHigh}</span></div>
            </div>

            <GlassSelect
              label={t.focusLabel}
              value={context.narrativeFocus ?? ''}
              options={[
                { value: '', label: t.focusAny },
                { value: 'gameplay', label: t.focusGameplay },
                { value: 'narrative', label: t.focusStory },
              ]}
              onChange={val =>
                setContext(c => ({
                  ...c,
                  narrativeFocus: val === 'gameplay' || val === 'narrative' ? val : null,
                }))
              }
            />
          </div>

          <div className="responsive-three-col mb-6">
            <div>
              <label className="text-muted block" style={{ marginBottom: '6px', fontSize: '0.82rem' }}>
                {t.relaxLabel}: {context.desireToRelax === null ? '—' : `${Math.round(context.desireToRelax * 100)}%`}
              </label>
              <input
                type="range"
                min="0"
                max="100"
                value={context.desireToRelax === null ? 50 : Math.round(context.desireToRelax * 100)}
                onChange={e => setContext(c => ({ ...c, desireToRelax: Number(e.target.value) / 100 }))}
              />
            </div>
            <div>
              <label className="text-muted block" style={{ marginBottom: '6px', fontSize: '0.82rem' }}>
                {t.adrenalineLabel}: {context.desireForAdrenaline === null ? '—' : `${Math.round(context.desireForAdrenaline * 100)}%`}
              </label>
              <input
                type="range"
                min="0"
                max="100"
                value={context.desireForAdrenaline === null ? 50 : Math.round(context.desireForAdrenaline * 100)}
                onChange={e => setContext(c => ({ ...c, desireForAdrenaline: Number(e.target.value) / 100 }))}
              />
            </div>
            <div>
              <label className="text-muted block" style={{ marginBottom: '6px', fontSize: '0.82rem' }}>
                {t.escapeLabel}: {context.desireToEscape === null ? '—' : `${Math.round(context.desireToEscape * 100)}%`}
              </label>
              <input
                type="range"
                min="0"
                max="100"
                value={context.desireToEscape === null ? 50 : Math.round(context.desireToEscape * 100)}
                onChange={e => setContext(c => ({ ...c, desireToEscape: Number(e.target.value) / 100 }))}
              />
            </div>
          </div>

          {/* Persistent Preferences (clean multi-select dropdowns) */}
          <div className="responsive-two-col mb-6">
            <GlassSelect
              multiple
              label={t.favGenres}
              values={prefs.favoriteGenres}
              placeholder={t.favGenresPh}
              options={availableGenres.map(g => ({ value: g, label: translateGenre(g, locale) }))}
              onChange={vals =>
                updatePrefs({
                  ...prefs,
                  favoriteGenres: vals,
                  dislikedGenres: prefs.dislikedGenres.filter(x => !vals.includes(x)),
                })
              }
            />

            <GlassSelect
              multiple
              accent="danger"
              label={t.dislikedGenres}
              values={prefs.dislikedGenres}
              placeholder={t.dislikedGenresPh}
              options={availableGenres.map(g => ({ value: g, label: translateGenre(g, locale) }))}
              onChange={vals =>
                updatePrefs({
                  ...prefs,
                  dislikedGenres: vals,
                  favoriteGenres: prefs.favoriteGenres.filter(x => !vals.includes(x)),
                })
              }
            />
          </div>

          <div className="responsive-two-col mb-6">
            <GlassSelect
              multiple
              label={t.mechanics}
              values={prefs.preferredMechanics}
              placeholder={t.mechanicsPh}
              options={MECHANIC_OPTIONS.map(m => ({ value: m, label: translateMechanic(m, locale) }))}
              onChange={vals => updatePrefs({ ...prefs, preferredMechanics: vals })}
            />

            <GlassSelect
              multiple
              accent="sky"
              label={t.settings}
              values={prefs.favoriteSettings}
              placeholder={t.settingsPh}
              options={SETTING_OPTIONS.map(s => ({ value: s, label: translateSetting(s, locale) }))}
              onChange={vals => updatePrefs({ ...prefs, favoriteSettings: vals })}
            />
          </div>

          <div className="responsive-two-col mb-6">
            <div>
              <GlassSelect
                multiple
                label={t.platforms}
                values={prefs.platforms}
                placeholder={t.platformsPh}
                options={PLATFORM_OPTIONS.map(p => ({ value: p.key, label: p.label }))}
                onChange={vals => updatePrefs({ ...prefs, platforms: vals as PlatformName[] })}
              />
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '8px', fontSize: '0.78rem', color: '#94a3b8' }}>
                <input type="checkbox" checked={enforcePlatform} onChange={e => setEnforcePlatform(e.target.checked)} />
                {t.enforcePlatform}
              </label>
            </div>

            <div>
              <label className="text-muted block" style={{ marginBottom: '8px', fontSize: '0.88rem' }}>{t.pcSpecs}</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <input
                  className="glass-input"
                  type="number"
                  min={2}
                  max={256}
                  placeholder={t.ramPh}
                  value={prefs.pcSpecs?.ramGb ?? ''}
                  onChange={e =>
                    updatePrefs({
                      ...prefs,
                      pcSpecs: { ...(prefs.pcSpecs ?? {}), ramGb: e.target.value ? Number(e.target.value) : null },
                    })
                  }
                />
                <input
                  className="glass-input"
                  type="number"
                  min={10}
                  max={10000}
                  placeholder={t.storagePh}
                  value={prefs.pcSpecs?.storageGb ?? ''}
                  onChange={e =>
                    updatePrefs({
                      ...prefs,
                      pcSpecs: { ...(prefs.pcSpecs ?? {}), storageGb: e.target.value ? Number(e.target.value) : null },
                    })
                  }
                />
              </div>
              <GlassSelect
                value={prefs.pcSpecs?.gpuTier ? String(prefs.pcSpecs.gpuTier) : ''}
                placeholder={t.gpuPh}
                options={
                  locale === 'en'
                    ? [
                        { value: '', label: 'GPU tier (skip)' },
                        { value: '1', label: '1 — Integrated / Office' },
                        { value: '2', label: '2 — Budget (GTX 1050 / 1650)' },
                        { value: '3', label: '3 — Mid-range (GTX 1060 / RTX 2060)' },
                        { value: '4', label: '4 — High-end (RTX 3060–4070)' },
                        { value: '5', label: '5 — Enthusiast (RTX 3080–4090)' },
                      ]
                    : [
                        { value: '', label: 'Рівень відеокарти (пропустити)' },
                        { value: '1', label: '1 — Вбудована / офісна' },
                        { value: '2', label: '2 — Бюджетна (GTX 1050 / 1650)' },
                        { value: '3', label: '3 — Середня (GTX 1060 / RTX 2060)' },
                        { value: '4', label: '4 — Вище середнього (RTX 3060–4070)' },
                        { value: '5', label: '5 — Флагман (RTX 3080–4090)' },
                      ]
                }
                onChange={val =>
                  updatePrefs({
                    ...prefs,
                    pcSpecs: { ...(prefs.pcSpecs ?? {}), gpuTier: val ? Number(val) : null },
                  })
                }
                style={{ marginTop: '8px' }}
              />
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '8px', fontSize: '0.78rem', color: '#94a3b8' }}>
                <input type="checkbox" checked={enforceHardware} onChange={e => setEnforceHardware(e.target.checked)} />
                {t.enforceHardware}
              </label>
            </div>
          </div>

          <div className="mb-6">
            <label className="text-muted block" style={{ marginBottom: '10px', fontSize: '0.88rem' }}>
              {t.groupWeights}
            </label>
            <div className="responsive-two-col">
              {(Object.keys(DEFAULT_GROUP_WEIGHTS) as CriterionGroup[]).map(gk => (
                <div key={gk}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', color: '#cbd5e1', marginBottom: '3px' }}>
                    <span>{wLabels[gk]}</span>
                    <span className="text-amber">{groupWeights[gk].toFixed(1)}</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="3"
                    step="0.1"
                    value={groupWeights[gk]}
                    onChange={e => setGroupWeights(w => ({ ...w, [gk]: Number(e.target.value) }))}
                  />
                </div>
              ))}
            </div>
          </div>

          <div style={{ maxWidth: '320px' }}>
            <label className="text-muted block" style={{ marginBottom: '4px', fontSize: '0.82rem' }}>
              {t.minScore}: <strong className="text-amber">{minScore} / 100</strong>
            </label>
            <input
              type="range"
              min="0"
              max="85"
              step="5"
              value={minScore}
              onChange={e => setMinScore(Number(e.target.value))}
            />
          </div>
        </div>
      )}

      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
        <button
          type="submit"
          className="glass-button active"
          style={{ flex: 1, padding: '14px', fontSize: '1.08rem', minWidth: '220px' }}
        >
          {t.submitBtn}
        </button>
        <button
          type="button"
          className="glass-button"
          onClick={handleReset}
          title={t.resetBtn}
        >
          <RotateCcw size={16} /> {t.resetBtn}
        </button>
      </div>
    </form>
  );
};
