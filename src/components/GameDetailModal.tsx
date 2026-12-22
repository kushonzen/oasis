import React, { useEffect, useState } from 'react';
import type { EmotionalTraitVector, EnrichedGame, RecommendationResult, UserFeedbackType } from '../core/types.ts';
import { EmotionalChart } from './EmotionalChart.tsx';
import { ScoreBreakdown } from './ScoreBreakdown.tsx';
import { getExternalTrailerLink, getPlayableTrailerUrl, getSafeMediaByType, getSoundtrackLinks } from '../core/mediaManager.ts';
import type { AppLocale } from '../utils/i18n.ts';
import { translateGenre, translateMechanic, translateSetting } from '../utils/i18n.ts';
import { X, Play, Music, ExternalLink, Heart, Cpu, Database, ThumbsUp, ThumbsDown, CheckCircle2, Bookmark, CloudOff, Sliders } from 'lucide-react';

interface Props {
  game: EnrichedGame;
  locale?: AppLocale;
  recommendation?: RecommendationResult;
  targetEmotionalProfile?: EmotionalTraitVector;
  isFavorite: boolean;
  feedback?: UserFeedbackType;
  onClose: () => void;
  onToggleFavorite: (gameId: number) => void;
  onWatchTrailer: (clipUrl: string | null, fallbackUrl: string | null, title: string) => void;
  onFeedback: (gameId: number, type: UserFeedbackType) => void;
}

const FEEDBACK_BUTTONS: Record<
  AppLocale,
  Array<{ type: UserFeedbackType; label: string; tone: 'good' | 'bad' | 'sky' | 'warn' | 'neutral' }>
> = {
  uk: [
    { type: 'liked', label: 'Сподобалась', tone: 'good' },
    { type: 'disliked', label: 'Не сподобалась', tone: 'bad' },
    { type: 'want_to_play', label: 'Хочу пограти', tone: 'sky' },
    { type: 'already_played', label: 'Вже грав', tone: 'neutral' },
    { type: 'mood_mismatch', label: 'Не в настрій', tone: 'warn' },
    { type: 'preference_mismatch', label: 'Не за смаком', tone: 'warn' },
  ],
  en: [
    { type: 'liked', label: 'Liked', tone: 'good' },
    { type: 'disliked', label: 'Disliked', tone: 'bad' },
    { type: 'want_to_play', label: 'Want to play', tone: 'sky' },
    { type: 'already_played', label: 'Already played', tone: 'neutral' },
    { type: 'mood_mismatch', label: 'Mood mismatch', tone: 'warn' },
    { type: 'preference_mismatch', label: 'Not my taste', tone: 'warn' },
  ],
};

function renderFeedbackIcon(type: UserFeedbackType) {
  switch (type) {
    case 'liked': return <ThumbsUp size={14} />;
    case 'disliked': return <ThumbsDown size={14} />;
    case 'want_to_play': return <Bookmark size={14} />;
    case 'already_played': return <CheckCircle2 size={14} />;
    case 'mood_mismatch': return <CloudOff size={14} />;
    case 'preference_mismatch': return <Sliders size={14} />;
  }
}

const REQ_LABELS: Record<string, string> = {
  os: 'ОС',
  processor: 'Процессор',
  cpu: 'Процессор',
  memory: 'ОЗУ',
  ram: 'ОЗУ',
  graphics: 'Видеокарта',
  gpu: 'Видеокарта',
  directx: 'DirectX',
  network: 'Сеть',
  storage: 'Место на диске',
  'hdd space': 'Место на диске',
  'hard drive': 'Место на диске',
  'sound card': 'Звуковая карта',
  'additional notes': 'Примечание',
};

function parseRequirementRows(req: {
  os?: string | null;
  cpu?: string | null;
  ramGb?: number | null;
  gpu?: string | null;
  storageGb?: number | null;
  rawText?: string | null;
}): Array<{ label: string; value: string }> {
  if (req.rawText) {
    const cleaned = req.rawText
      .replace(/<[^>]+>/g, ' ')
      .replace(/^\s*(minimum|recommended)\s*:?\s*/i, '')
      .replace(/\r/g, '')
      // Split single-line RAWG blobs before known requirement labels
      .replace(
        /\s*(?=\b(?:OS|Processor|CPU|Memory|RAM|Graphics|GPU|DirectX|Network|Storage|HDD Space|Hard Drive|Sound Card|Additional Notes)\s*:)/gi,
        '\n'
      )
      .trim();

    const lines = cleaned
      .split(/\n+/)
      .map(l => l.trim())
      .filter(Boolean);

    const parsed: Array<{ label: string; value: string }> = [];
    for (const line of lines) {
      const m = line.match(/^([A-Za-z ]{2,22}):\s*(.+)$/);
      if (m) {
        const key = m[1].trim().toLowerCase();
        parsed.push({ label: REQ_LABELS[key] ?? m[1].trim(), value: m[2].trim() });
      } else {
        parsed.push({ label: 'Info', value: line });
      }
    }
    if (parsed.length > 0) return parsed;
  }

  const fallback: Array<{ label: string; value: string }> = [];
  if (req.os) fallback.push({ label: 'ОС', value: req.os });
  if (req.cpu) fallback.push({ label: 'Процессор', value: req.cpu });
  if (req.ramGb) fallback.push({ label: 'ОЗУ', value: `${req.ramGb} ГБ` });
  if (req.gpu) fallback.push({ label: 'Видеокарта', value: req.gpu });
  if (req.storageGb) fallback.push({ label: 'Место на диске', value: `${req.storageGb} ГБ` });
  return fallback;
}

export const GameDetailModal: React.FC<Props> = ({
  game,
  locale = 'uk',
  recommendation,
  targetEmotionalProfile,
  isFavorite,
  feedback,
  onClose,
  onToggleFavorite,
  onWatchTrailer,
  onFeedback,
}) => {
  const [activeTab, setActiveTab] = useState<'overview' | 'emotions' | 'tech'>('overview');
  const isEn = locale === 'en';

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const playableClip = getPlayableTrailerUrl(game);
  const trailerFallback = getExternalTrailerLink(game);
  const gallery = getSafeMediaByType(game, ['screenshot', 'concept_art', 'background']);
  const soundtracks = getSoundtrackLinks(game);

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1050,
        background: 'rgba(2, 6, 23, 0.86)',
        backdropFilter: 'blur(10px)',
        overflowY: 'auto',
        padding: '24px 12px',
      }}
      onClick={e => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-panel" style={{ maxWidth: '960px', margin: '0 auto', padding: 0, overflow: 'hidden' }}>
        {/* Atmospheric header backdrop */}
        <div style={{ position: 'relative', minHeight: '240px', display: 'flex', alignItems: 'flex-end' }}>
          {game.background_image && (
            <img
              src={game.background_image}
              alt={game.name}
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: 0.45 }}
            />
          )}
          <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(10,14,23,0.3), rgba(10,14,23,0.97))' }} />

          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть карточку игры"
            className="icon-badge-btn"
            style={{ position: 'absolute', top: '16px', right: '16px', zIndex: 2, padding: '8px' }}
          >
            <X size={20} />
          </button>

          <div style={{ position: 'relative', zIndex: 1, padding: '24px', width: '100%' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '16px' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.9rem', color: '#fff' }}>{game.name}</h2>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
                  {game.genres.map(g => <span key={g} className="tag-pill">{translateGenre(g, locale)}</span>)}
                  {game.releaseDate && <span className="tag-pill">{game.releaseDate}</span>}
                  {game.metacritic && <span className="tag-pill">Metacritic: {game.metacritic}</span>}
                </div>
              </div>

              {recommendation && (
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>{isEn ? 'Match score' : 'Відповідність запиту'}</div>
                  <div style={{ fontSize: '2rem', fontWeight: 700, color: '#f59e0b' }}>
                    {Math.round(recommendation.matchScore)} <span style={{ fontSize: '1rem', fontWeight: 400 }}>/ 100</span>
                  </div>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', marginTop: '16px' }}>
              <button
                type="button"
                className="glass-button active"
                onClick={() => onWatchTrailer(playableClip, trailerFallback, game.name)}
              >
                <Play size={15} /> {playableClip ? (isEn ? 'Watch trailer' : 'Дивитися трейлер') : (isEn ? 'Trailer (YouTube)' : 'Трейлер (YouTube)')}
              </button>
              <button
                type="button"
                className="glass-button"
                onClick={() => onToggleFavorite(game.id)}
              >
                <Heart size={15} fill={isFavorite ? '#f43f5e' : 'none'} color={isFavorite ? '#f43f5e' : '#f8fafc'} />
                {isFavorite ? (isEn ? 'In favorites' : 'В обраному') : (isEn ? 'Favorite' : 'В обране')}
              </button>
              {soundtracks.map((s, idx) => (
                <a
                  key={idx}
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="glass-button"
                  style={{ textDecoration: 'none' }}
                >
                  <Music size={15} /> {s.isSearchFallback ? (isEn ? 'Soundtrack (search)' : 'Саундтрек (пошук)') : s.title}
                </a>
              ))}
            </div>
          </div>
        </div>

        <div className="modal-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            className={`modal-tab ${activeTab === 'overview' ? 'active' : ''}`}
            onClick={() => setActiveTab('overview')}
          >
            {isEn ? 'Overview' : 'Огляд'}
          </button>
          <button
            type="button"
            role="tab"
            className={`modal-tab ${activeTab === 'emotions' ? 'active' : ''}`}
            onClick={() => setActiveTab('emotions')}
          >
            {isEn ? 'Emotions & Scoring' : 'Емоції та розрахунок'}
          </button>
          <button
            type="button"
            role="tab"
            className={`modal-tab ${activeTab === 'tech' ? 'active' : ''}`}
            onClick={() => setActiveTab('tech')}
          >
            {isEn ? 'Specs & Media' : 'Техніка та медіа'}
          </button>
        </div>

        <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {activeTab === 'overview' && (
            <>
              {/* Personalized Explanation */}
              {recommendation && (
                <section>
                  <h3 className="section-heading">{isEn ? 'Why this game is recommended' : 'Чому рекомендована ця гра'}</h3>
                  <p style={{ color: '#e2e8f0', lineHeight: 1.55, marginBottom: '12px' }}>
                    {recommendation.explanation.summary}
                  </p>
                  {recommendation.explanation.moodDistinctionNote && (
                    <div style={{ padding: '10px 14px', borderRadius: '10px', background: 'rgba(56,189,248,0.12)', border: '1px solid rgba(56,189,248,0.35)', color: '#bae6fd', fontSize: '0.86rem', marginBottom: '12px' }}>
                      {recommendation.explanation.moodDistinctionNote}
                    </div>
                  )}
                  <div className="responsive-two-col">
                    <div>
                      <strong style={{ color: '#34d399', fontSize: '0.86rem' }}>{isEn ? 'Key reasons' : 'Основні причини'}</strong>
                      <ul style={{ margin: '6px 0 0 18px', color: '#cbd5e1', fontSize: '0.86rem', lineHeight: 1.5 }}>
                        {recommendation.explanation.reasons.length > 0 ? (
                          recommendation.explanation.reasons.map((r, i) => <li key={i}>{r}</li>)
                        ) : (
                          <li>Нет ярко выраженных совпадений — оценка получена по совокупности критериев.</li>
                        )}
                      </ul>
                    </div>
                    <div>
                      <strong style={{ color: '#fbbf24', fontSize: '0.86rem' }}>{isEn ? 'Caveats & unknown data' : 'Застереження та невідомі дані'}</strong>
                      <ul style={{ margin: '6px 0 0 18px', color: '#cbd5e1', fontSize: '0.86rem', lineHeight: 1.5 }}>
                        {recommendation.explanation.caveats.map((c, i) => <li key={i}>{c}</li>)}
                        {recommendation.explanation.unknowns.length > 0 && (
                          <li style={{ color: '#94a3b8' }}>
                            {isEn ? 'Unknown' : 'Невідомо'}: {recommendation.explanation.unknowns.join(', ')}
                          </li>
                        )}
                        {recommendation.explanation.caveats.length === 0 && recommendation.explanation.unknowns.length === 0 && (
                          <li>Критических несоответствий не обнаружено.</li>
                        )}
                      </ul>
                    </div>
                  </div>
                </section>
              )}

              {/* Description & Metadata */}
              {game.description && (
                <section>
                  <h3 className="section-heading">{isEn ? 'Description' : 'Опис'}</h3>
                  <p style={{ color: '#cbd5e1', lineHeight: 1.6, fontSize: '0.92rem' }}>{game.description}</p>
                </section>
              )}

              {/* Mechanics & Settings */}
              {(game.mechanics.length > 0 || game.settings.length > 0) && (
                <section>
                  <h3 className="section-heading"><Database size={15} /> {isEn ? 'Mechanics & Setting' : 'Механіки та сеттинг'}</h3>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {game.mechanics.map(m => <span key={m} className="tag-pill">{translateMechanic(m, locale)}</span>)}
                    {game.settings.map(s => <span key={s} className="tag-pill" style={{ borderColor: 'rgba(56,189,248,0.35)' }}>{translateSetting(s, locale)}</span>)}
                  </div>
                </section>
              )}

              {/* Feedback actions */}
              <section style={{ borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '18px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                  <span style={{ fontSize: '0.84rem', color: '#98a2b3' }}>
                    {isEn ? 'How does this pick feel?' : 'Як тобі ця рекомендація?'}
                  </span>
                  {feedback && (
                    <span style={{ fontSize: '0.78rem', color: '#e2a44b' }}>
                      {isEn ? 'Saved to your profile' : 'Збережено у профілі'}
                    </span>
                  )}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '8px' }}>
                  {FEEDBACK_BUTTONS[locale].map(btn => {
                    const isActive = feedback === btn.type;
                    const activeStyles: Record<string, React.CSSProperties> = {
                      good: { background: 'rgba(52,211,153,0.16)', borderColor: 'rgba(52,211,153,0.65)', color: '#6ee7b7' },
                      bad: { background: 'rgba(248,113,113,0.16)', borderColor: 'rgba(248,113,113,0.65)', color: '#fca5a5' },
                      sky: { background: 'rgba(56,189,248,0.16)', borderColor: 'rgba(56,189,248,0.65)', color: '#7dd3fc' },
                      warn: { background: 'rgba(226,164,75,0.16)', borderColor: 'rgba(226,164,75,0.65)', color: '#f3cf95' },
                      neutral: { background: 'rgba(148,163,184,0.18)', borderColor: 'rgba(148,163,184,0.55)', color: '#f1f5f9' },
                    };
                    return (
                      <button
                        key={btn.type}
                        type="button"
                        className="glass-button"
                        style={{
                          padding: '9px 12px',
                          fontSize: '0.82rem',
                          justifyContent: 'flex-start',
                          ...(isActive ? activeStyles[btn.tone] : {}),
                        }}
                        onClick={() => onFeedback(game.id, btn.type)}
                      >
                        {renderFeedbackIcon(btn.type)}
                        <span>{btn.label}</span>
                      </button>
                    );
                  })}
                </div>
              </section>
            </>
          )}

          {activeTab === 'emotions' && (
            <>
              <section>
                <h3 className="section-heading">
                  {isEn ? 'Emotional game profile' : 'Емоційний профіль ігрового досвіду'}
                  <span style={{ fontSize: '0.75rem', fontWeight: 400, color: '#94a3b8', marginLeft: '10px' }}>
                    {isEn ? '(orange = game, blue = target)' : '(помаранчевий = гра, блакитний = ціль)'}
                  </span>
                </h3>
                <EmotionalChart traits={game.emotionalProfile.traits} targetTraits={targetEmotionalProfile} locale={locale} />
              </section>

              {recommendation && (
                <section>
                  <h3 className="section-heading">{isEn ? 'Criterion contributions' : 'Внесок критеріїв у підсумкову оцінку'}</h3>
                  <ScoreBreakdown result={recommendation} locale={locale} />
                </section>
              )}
            </>
          )}

          {activeTab === 'tech' && (
            <>
              <section className="responsive-two-col">
                <div>
                  <h3 className="section-heading"><Cpu size={15} /> {isEn ? 'System Requirements & Platforms' : 'Системні вимоги та платформи'}</h3>
                  <p style={{ fontSize: '0.84rem', color: '#cbd5e1', marginBottom: '10px', display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                    <span>{isEn ? 'Platforms:' : 'Платформи:'}</span>
                    {game.platforms.length > 0 ? (
                      game.platforms.map(p => (
                        <span key={p} className="tag-pill" style={{ textTransform: 'uppercase' }}>{p}</span>
                      ))
                    ) : (
                      <span style={{ color: '#94a3b8', fontStyle: 'italic' }}>
                        {isEn ? 'not confirmed in source' : 'не підтверджено у джерелі'}
                      </span>
                    )}
                  </p>
                  {game.systemRequirements.length > 0 ? (
                    game.systemRequirements.map((req, i) => {
                      const rows = parseRequirementRows(req);
                      return (
                        <div
                          key={i}
                          style={{
                            marginBottom: '10px',
                            fontSize: '0.8rem',
                            padding: '12px',
                            borderRadius: '10px',
                            background: 'rgba(255,255,255,0.04)',
                            border: '1px solid rgba(255,255,255,0.08)',
                          }}
                        >
                          <div style={{ color: '#fbbf24', fontWeight: 600, marginBottom: '8px', textTransform: 'uppercase', fontSize: '0.75rem', letterSpacing: '0.04em' }}>
                            {req.platform} · {req.tier === 'minimum' ? (isEn ? 'Minimum' : 'Мінімальні') : (isEn ? 'Recommended' : 'Рекомендовані')}
                          </div>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                            {rows.map((row, idx) => (
                              <div
                                key={idx}
                                style={{
                                  display: 'grid',
                                  gridTemplateColumns: row.label === 'Info' ? '1fr' : '120px 1fr',
                                  gap: '8px',
                                  paddingBottom: '4px',
                                  borderBottom: idx < rows.length - 1 ? '1px solid rgba(255,255,255,0.05)' : 'none',
                                }}
                              >
                                {row.label !== 'Info' && <span style={{ color: '#94a3b8' }}>{row.label}</span>}
                                <span style={{ color: '#e2e8f0', lineHeight: 1.4 }}>{row.value}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <p style={{ fontSize: '0.82rem', color: '#94a3b8', fontStyle: 'italic' }}>
                      {isEn
                        ? 'Detailed system requirements are not loaded yet (available via Steam/RAWG API).'
                        : 'Точні системні вимоги ще не завантажені (підключаються через Steam/RAWG API).'}
                    </p>
                  )}
                </div>

                <div>
                  <h3 className="section-heading"><Database size={15} /> {isEn ? 'Reviews & Data Provenance' : 'Відгуки та походження даних'}</h3>
                  {game.reviewSummary ? (
                    <div style={{ fontSize: '0.82rem', color: '#cbd5e1', padding: '10px', borderRadius: '8px', background: 'rgba(255,255,255,0.04)', marginBottom: '12px' }}>
                      <div>
                        {isEn
                          ? `Auto-generated summary (${game.reviewSummary.totalReviews} reviews, positive: ${game.reviewSummary.positiveRatio !== null ? `${Math.round(game.reviewSummary.positiveRatio * 100)}%` : '—'}, reliability: ${Math.round(game.reviewSummary.reliabilityScore * 100)}%)`
                          : `Автоматичне зведення (${game.reviewSummary.totalReviews} відгуків, позитивних: ${game.reviewSummary.positiveRatio !== null ? `${Math.round(game.reviewSummary.positiveRatio * 100)}%` : '—'}, надійність: ${Math.round(game.reviewSummary.reliabilityScore * 100)}%)`}
                      </div>
                      {game.reviewSummary.strengths.length > 0 && (
                        <div style={{ marginTop: '6px', color: '#6ee7b7' }}>
                          {isEn ? 'Pros' : 'Плюси'}: {game.reviewSummary.strengths.join('; ')}
                        </div>
                      )}
                      {game.reviewSummary.weaknesses.length > 0 && (
                        <div style={{ marginTop: '4px', color: '#fca5a5' }}>
                          {isEn ? 'Cons' : 'Мінуси'}: {game.reviewSummary.weaknesses.join('; ')}
                        </div>
                      )}
                    </div>
                  ) : (
                    <p style={{ fontSize: '0.82rem', color: '#94a3b8', fontStyle: 'italic', marginBottom: '12px' }}>
                      {isEn
                        ? 'User review summary will appear after connecting a permitted review source (Steam API).'
                        : 'Зведення відгуків користувачів з’явиться після підключення дозволеного джерела (Steam API).'}
                    </p>
                  )}

                  <div style={{ fontSize: '0.78rem', color: '#94a3b8', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <span>{isEn ? 'Profile model' : 'Модель профілю'}: <strong style={{ color: '#e2e8f0' }}>{game.emotionalProfile.modelVersion}</strong></span>
                    <span>{isEn ? 'Profile confidence' : 'Впевненість профілю'}: <strong style={{ color: '#e2e8f0' }}>{Math.round(game.emotionalProfile.overallConfidence * 100)}%</strong></span>
                    <span>{isEn ? 'Data completeness' : 'Повнота запису'}: <strong style={{ color: '#e2e8f0' }}>{Math.round(game.dataCompleteness * 100)}%</strong></span>
                    <a
                      href={`https://rawg.io/games/${encodeURIComponent(game.slug)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ color: '#38bdf8', display: 'inline-flex', alignItems: 'center', gap: '4px', textDecoration: 'none', marginTop: '4px' }}
                    >
                      {isEn ? 'View on RAWG' : 'Сторінка у RAWG'} <ExternalLink size={12} />
                    </a>
                  </div>
                </div>
              </section>

              {gallery.length > 1 && (
                <section>
                  <h3 className="section-heading">{isEn ? 'Gallery' : 'Галерея'}</h3>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: '10px' }}>
                    {gallery.slice(0, 6).map((item, i) => (
                      <a key={i} href={item.url} target="_blank" rel="noopener noreferrer">
                        <img
                          src={item.url}
                          alt={`${game.name} screenshot ${i + 1}`}
                          loading="lazy"
                          style={{ width: '100%', height: '110px', objectFit: 'cover', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.1)' }}
                        />
                      </a>
                    ))}
                  </div>
                </section>
              )}

              <section>
                <h3 className="section-heading">{isEn ? 'Tags' : 'Теги'}</h3>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
                  {game.tags.map(t => <span key={t} className="tag-pill" style={{ opacity: 0.85 }}>{t}</span>)}
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
