import React, { useEffect, useMemo, useState } from 'react';
import type {
  EmotionalTraitVector,
  EnrichedGame,
  RecommendationResult,
  UserFeedbackType,
  UserPreferences,
} from '../core/types.ts';
import { getEmotionalTraitDefinitions } from '../core/emotionalProfile.ts';
import { createDefaultSessionContext } from '../core/userContext.ts';
import { authUpdateProfile, fetchCatalogPage, requestRecommendations, type AuthUser, type DataSourceMode } from '../utils/api.ts';
import { EmotionalChart } from './EmotionalChart.tsx';
import { getTranslations, type AppLocale } from '../utils/i18n.ts';
import { Heart, Trash2, UserCheck, Bookmark, Sparkles, LogIn, LogOut, UserPlus, Pencil, Check, Upload } from 'lucide-react';

interface Props {
  dataMode: DataSourceMode;
  locale: AppLocale;
  authUser: AuthUser | null;
  preferences: UserPreferences;
  favorites: number[];
  feedbackMap: Record<number, UserFeedbackType>;
  onOpenDetails: (game: EnrichedGame) => void;
  onToggleFavorite: (gameId: number) => void;
  onClearHistory: () => void;
  onOpenAuth: (mode: 'login' | 'register') => void;
  onLogout: () => void;
  onUserUpdated: (user: AuthUser) => void;
}

const FEEDBACK_LABELS: Record<AppLocale, Record<UserFeedbackType, string>> = {
  uk: {
    liked: 'Сподобалися',
    disliked: 'Не сподобалися',
    already_played: 'Вже грав',
    want_to_play: 'Хочу пограти',
    mood_mismatch: 'Не в настрій',
    preference_mismatch: 'Не за смаком',
  },
  en: {
    liked: 'Liked',
    disliked: 'Disliked',
    already_played: 'Already played',
    want_to_play: 'Want to play',
    mood_mismatch: 'Mood mismatch',
    preference_mismatch: 'Preference mismatch',
  },
};

export const ProfileView: React.FC<Props> = ({
  dataMode,
  locale,
  authUser,
  preferences,
  favorites,
  feedbackMap,
  onOpenDetails,
  onToggleFavorite,
  onClearHistory,
  onOpenAuth,
  onLogout,
  onUserUpdated,
}) => {
  const t = getTranslations(locale);
  const fbLabels = FEEDBACK_LABELS[locale];
  const [editingAccount, setEditingAccount] = useState(false);
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editAvatar, setEditAvatar] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [savingAccount, setSavingAccount] = useState(false);

  const openEditor = () => {
    if (!authUser) return;
    setEditName(authUser.displayName ?? '');
    setEditEmail(authUser.email);
    setEditAvatar(authUser.avatarUrl ?? '');
    setEditError(null);
    setEditingAccount(true);
  };

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setEditError(locale === 'en' ? 'Please choose an image file.' : 'Обери файл зображення.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 160;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
        setEditAvatar(dataUrl);
        setEditError(null);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditError(null);
    setSavingAccount(true);
    try {
      const updated = await authUpdateProfile({
        displayName: editName,
        email: editEmail.trim(),
        avatarUrl: editAvatar.trim(),
      });
      onUserUpdated(updated);
      setEditingAccount(false);
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      if (code === 'INVALID_EMAIL') {
        setEditError(locale === 'en' ? 'Enter a valid email address.' : 'Введи коректний email.');
      } else if (code === 'EMAIL_ALREADY_EXISTS') {
        setEditError(locale === 'en' ? 'This email is already taken.' : 'Цей email уже зайнятий.');
      } else {
        setEditError(locale === 'en' ? 'Could not save changes.' : 'Не вдалося зберегти зміни.');
      }
    } finally {
      setSavingAccount(false);
    }
  };
  const [loadedGames, setLoadedGames] = useState<Map<number, EnrichedGame>>(new Map());
  const [loading, setLoading] = useState(false);
  const [profileRecs, setProfileRecs] = useState<RecommendationResult[]>([]);
  const [loadingRecs, setLoadingRecs] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const wishlistIds = useMemo(() => {
    const ids = new Set<number>(favorites);
    for (const [idStr, type] of Object.entries(feedbackMap)) {
      if (type === 'want_to_play') ids.add(Number(idStr));
    }
    return [...ids].filter(id => Number.isFinite(id) && id > 0);
  }, [favorites, feedbackMap]);

  const positiveIds = useMemo(() => {
    const ids = new Set<number>(favorites);
    for (const [idStr, type] of Object.entries(feedbackMap)) {
      if (type === 'liked' || type === 'want_to_play') ids.add(Number(idStr));
    }
    return [...ids].filter(id => Number.isFinite(id) && id > 0);
  }, [favorites, feedbackMap]);

  // Fetch only the games we need for wishlist/profile (from backend API or local cache)
  useEffect(() => {
    const needed = new Set<number>([...wishlistIds, ...positiveIds]);
    if (needed.size === 0) return;
    let cancelled = false;
    setLoading(true);

    const load = async () => {
      const map = new Map<number, EnrichedGame>();
      if (dataMode === 'backend_sqlite') {
        await Promise.all(
          [...needed].map(async id => {
            try {
              const res = await fetch(`/api/games/${id}`, { signal: AbortSignal.timeout(2500) });
              if (res.ok) {
                const data = (await res.json()) as { game?: EnrichedGame };
                if (data.game) map.set(id, data.game);
              }
            } catch {
              // Ignore individual lookup errors
            }
          })
        );
      } else {
        const res = await fetchCatalogPage({ limit: 200, offset: 0 }, false);
        for (const g of res.games) {
          if (needed.has(g.id)) map.set(g.id, g);
        }
      }
      if (!cancelled) {
        setLoadedGames(map);
        setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [wishlistIds, positiveIds, dataMode]);

  const wishlistGames = useMemo(
    () => wishlistIds.map(id => loadedGames.get(id)).filter((g): g is EnrichedGame => Boolean(g)),
    [wishlistIds, loadedGames]
  );

  // Average accumulated emotional profile from liked / favorited / wishlist games
  const accumulatedProfile = useMemo<EmotionalTraitVector | null>(() => {
    const sample = positiveIds.map(id => loadedGames.get(id)).filter((g): g is EnrichedGame => Boolean(g));
    if (sample.length === 0) return null;

    const defs = getEmotionalTraitDefinitions();
    const out: EmotionalTraitVector = {};
    for (const def of defs) {
      let sum = 0;
      let cnt = 0;
      for (const g of sample) {
        const v = g.emotionalProfile.traits[def.key];
        if (typeof v === 'number') {
          sum += v;
          cnt++;
        }
      }
      if (cnt > 0) out[def.key] = Math.round((sum / cnt) * 1000) / 1000;
    }
    return out;
  }, [positiveIds, loadedGames]);

  const feedbackCounts = useMemo(() => {
    const counts: Record<UserFeedbackType, number> = {
      liked: 0,
      disliked: 0,
      already_played: 0,
      want_to_play: 0,
      mood_mismatch: 0,
      preference_mismatch: 0,
    };
    for (const type of Object.values(feedbackMap)) {
      if (type in counts) counts[type]++;
    }
    return counts;
  }, [feedbackMap]);

  const totalFeedback = Object.values(feedbackCounts).reduce((a, b) => a + b, 0);

  const hasProfileSignal =
    preferences.favoriteGenres.length > 0 ||
    preferences.preferredMechanics.length > 0 ||
    preferences.favoriteSettings.length > 0 ||
    Boolean(accumulatedProfile);

  // Live-updating recommendations driven by the user's accumulated profile & preferences
  useEffect(() => {
    if (!hasProfileSignal) {
      setProfileRecs([]);
      return;
    }
    let cancelled = false;
    setLoadingRecs(true);

    const run = async () => {
      const ctx = createDefaultSessionContext('night');
      ctx.targetTraits = accumulatedProfile ?? undefined;
      ctx.energyLevel = null;

      const knownIds = new Set<number>([...favorites]);
      for (const [idStr, type] of Object.entries(feedbackMap)) {
        if (type === 'already_played' || type === 'disliked' || type === 'liked' || type === 'want_to_play') {
          knownIds.add(Number(idStr));
        }
      }

      const res = await requestRecommendations(
        [],
        {
          preferences: { ...preferences, favoriteGameIds: favorites },
          context: ctx,
          hardConstraints: { minRelevanceScore: 0 },
          limit: 12,
          diversityFactor: 0.3,
        },
        locale,
        dataMode === 'backend_sqlite'
      );

      if (cancelled) return;
      const fresh = res.results.filter(r => !knownIds.has(r.game.id)).slice(0, 3);
      setProfileRecs(fresh.length > 0 ? fresh : res.results.slice(0, 3));
      setLoadingRecs(false);
    };

    void run();
    return () => {
      cancelled = true;
    };
  }, [hasProfileSignal, accumulatedProfile, preferences, favorites, feedbackMap, locale, dataMode]);

  return (
    <div style={{ width: '100%', maxWidth: '1100px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Optional Account Sync Banner */}
      <div className="glass-panel" style={{ padding: '16px 20px' }}>
        {authUser ? (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                {authUser.avatarUrl ? (
                  <img
                    src={authUser.avatarUrl}
                    alt={authUser.displayName || authUser.email}
                    style={{ width: '44px', height: '44px', borderRadius: '6px', objectFit: 'cover', border: '1px solid var(--color-glass-border)' }}
                  />
                ) : (
                  <div
                    style={{
                      width: '44px',
                      height: '44px',
                      borderRadius: '6px',
                      background: 'rgba(226, 164, 75, 0.16)',
                      border: '1px solid rgba(226, 164, 75, 0.4)',
                      color: 'var(--color-amber)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 600,
                      fontSize: '1.1rem',
                    }}
                  >
                    {(authUser.displayName || authUser.email).slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div>
                  <div style={{ fontWeight: 500, color: '#f1f3f5', fontSize: '0.94rem' }}>
                    {authUser.displayName || authUser.email}
                  </div>
                  <div className="text-muted" style={{ fontSize: '0.78rem' }}>
                    {authUser.email} · {locale === 'en' ? 'Synced across devices' : 'Синхронізується між пристроями'}
                  </div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                <button type="button" className="glass-button" style={{ padding: '8px 14px', fontSize: '0.82rem' }} onClick={editingAccount ? () => setEditingAccount(false) : openEditor}>
                  <Pencil size={14} /> {locale === 'en' ? 'Edit' : 'Змінити'}
                </button>
                <button type="button" className="glass-button" style={{ padding: '8px 14px', fontSize: '0.82rem' }} onClick={onLogout}>
                  <LogOut size={14} /> {locale === 'en' ? 'Sign out' : 'Вийти'}
                </button>
              </div>
            </div>

            {editingAccount && (
              <form onSubmit={handleSaveAccount} style={{ marginTop: '14px', paddingTop: '14px', borderTop: '1px solid rgba(255,255,255,0.08)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px', alignItems: 'end' }}>
                <div>
                  <label className="text-muted" style={{ fontSize: '0.75rem', display: 'block', marginBottom: '4px' }}>
                    {locale === 'en' ? 'Name' : 'Ім’я'}
                  </label>
                  <input className="glass-input" style={{ padding: '8px 10px' }} value={editName} onChange={e => setEditName(e.target.value)} maxLength={60} />
                </div>
                <div>
                  <label className="text-muted" style={{ fontSize: '0.75rem', display: 'block', marginBottom: '4px' }}>Email</label>
                  <input className="glass-input" style={{ padding: '8px 10px' }} type="email" value={editEmail} onChange={e => setEditEmail(e.target.value)} required />
                </div>
                <div>
                  <label className="text-muted" style={{ fontSize: '0.75rem', display: 'block', marginBottom: '4px' }}>
                    {locale === 'en' ? 'Avatar' : 'Аватар'}
                  </label>
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <label
                      className="glass-button"
                      style={{ padding: '8px 14px', fontSize: '0.82rem', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                      title={locale === 'en' ? 'Upload image' : 'Завантажити фото'}
                    >
                      <Upload size={14} />
                      {editAvatar ? (locale === 'en' ? 'Selected' : 'Обрано') : ''}
                      <input type="file" accept="image/*" onChange={handleAvatarFileChange} style={{ display: 'none' }} />
                    </label>
                    {editAvatar && (
                      <button
                        type="button"
                        className="glass-button"
                        style={{ padding: '8px 10px', color: '#fca5a5', borderColor: 'rgba(248,113,113,0.45)' }}
                        title={locale === 'en' ? 'Remove avatar' : 'Видалити фото'}
                        aria-label={locale === 'en' ? 'Remove avatar' : 'Видалити фото'}
                        onClick={() => setEditAvatar('')}
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button type="submit" className="glass-button active" disabled={savingAccount} style={{ padding: '8px 14px', fontSize: '0.82rem' }}>
                    <Check size={14} /> {savingAccount ? '...' : locale === 'en' ? 'Save' : 'Зберегти'}
                  </button>
                  <button type="button" className="glass-button" style={{ padding: '8px 14px', fontSize: '0.82rem' }} onClick={() => setEditingAccount(false)}>
                    {locale === 'en' ? 'Cancel' : 'Скасувати'}
                  </button>
                </div>
                {editError && (
                  <div style={{ gridColumn: '1 / -1', fontSize: '0.8rem', color: '#fca5a5' }}>{editError}</div>
                )}
              </form>
            )}
          </>
        ) : (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <div style={{ fontWeight: 500, color: '#f1f3f5', fontSize: '0.94rem' }}>
                {locale === 'en' ? 'Keep your profile on every device' : 'Збережи профіль на будь-якому пристрої'}
              </div>
              <div className="text-muted" style={{ fontSize: '0.78rem' }}>
                {locale === 'en'
                  ? 'Optional account — all saved genres, favorites, and feedback move over automatically.'
                  : 'Необов’язково — усі збережені жанри, обране й оцінки перенесуться автоматично.'}
              </div>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button type="button" className="glass-button" style={{ padding: '8px 14px', fontSize: '0.82rem' }} onClick={() => onOpenAuth('login')}>
                <LogIn size={14} /> {locale === 'en' ? 'Sign in' : 'Увійти'}
              </button>
              <button type="button" className="glass-button active" style={{ padding: '8px 14px', fontSize: '0.82rem' }} onClick={() => onOpenAuth('register')}>
                <UserPlus size={14} /> {locale === 'en' ? 'Create account' : 'Створити акаунт'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Accumulated User Profile & Preferences */}
      <div className="glass-panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '16px' }}>
          <h2 className="text-amber" style={{ margin: 0, fontSize: '1.35rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <UserCheck size={20} /> {t.profileTitle}
          </h2>
          {confirmClear ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '0.82rem', color: '#fca5a5' }}>
                {locale === 'en' ? 'Delete all data?' : 'Точно видалити все?'}
              </span>
              <button
                type="button"
                className="glass-button"
                style={{
                  padding: '6px 12px',
                  fontSize: '0.8rem',
                  background: 'rgba(248,113,113,0.18)',
                  borderColor: 'rgba(248,113,113,0.7)',
                  color: '#fca5a5',
                }}
                onClick={() => {
                  setConfirmClear(false);
                  onClearHistory();
                }}
              >
                {locale === 'en' ? 'Yes, delete' : 'Так, видалити'}
              </button>
              <button
                type="button"
                className="glass-button"
                style={{ padding: '6px 12px', fontSize: '0.8rem' }}
                onClick={() => setConfirmClear(false)}
              >
                {locale === 'en' ? 'Cancel' : 'Скасувати'}
              </button>
            </div>
          ) : (
            <button type="button" className="glass-button" style={{ padding: '8px 14px', fontSize: '0.82rem' }} onClick={() => setConfirmClear(true)}>
              <Trash2 size={14} /> {t.clearAll}
            </button>
          )}
        </div>

        <div className="responsive-three-col" style={{ marginBottom: '18px' }}>
          <div style={{ padding: '12px', borderRadius: '10px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
            <div className="text-muted" style={{ fontSize: '0.76rem' }}>{t.wishlistCount}</div>
            <div style={{ fontSize: '1.4rem', fontWeight: 600, color: '#fbbf24' }}>{wishlistIds.length}</div>
          </div>
          <div style={{ padding: '12px', borderRadius: '10px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
            <div className="text-muted" style={{ fontSize: '0.76rem' }}>{t.feedbackCount}</div>
            <div style={{ fontSize: '1.4rem', fontWeight: 600, color: '#38bdf8' }}>{totalFeedback}</div>
          </div>
          <div style={{ padding: '12px', borderRadius: '10px', background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.08)' }}>
            <div className="text-muted" style={{ fontSize: '0.76rem' }}>{t.savedGenresCount}</div>
            <div style={{ fontSize: '1.4rem', fontWeight: 600, color: '#34d399' }}>{preferences.favoriteGenres.length}</div>
          </div>
        </div>

        {totalFeedback > 0 && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '18px' }}>
            {(Object.keys(fbLabels) as UserFeedbackType[]).map(k =>
              feedbackCounts[k] > 0 ? (
                <span key={k} className="tag-pill">
                  {fbLabels[k]}: <strong style={{ color: '#fbbf24' }}>{feedbackCounts[k]}</strong>
                </span>
              ) : null
            )}
          </div>
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: accumulatedProfile ? '20px' : 0 }}>
          {preferences.favoriteGenres.map(g => (
            <span key={`fav-${g}`} className="tag-pill" style={{ borderColor: 'rgba(52,211,153,0.45)', color: '#6ee7b7' }}>
              + {g}
            </span>
          ))}
          {preferences.dislikedGenres.map(g => (
            <span key={`dis-${g}`} className="tag-pill" style={{ borderColor: 'rgba(244,63,94,0.45)', color: '#fda4af' }}>
              − {g}
            </span>
          ))}
          {preferences.preferredMechanics.map(m => (
            <span key={`mech-${m}`} className="tag-pill">{m}</span>
          ))}
          {preferences.favoriteSettings.map(s => (
            <span key={`set-${s}`} className="tag-pill" style={{ borderColor: 'rgba(56,189,248,0.4)' }}>{s}</span>
          ))}
          {preferences.platforms.map(p => (
            <span key={`plat-${p}`} className="tag-pill" style={{ textTransform: 'uppercase' }}>{p}</span>
          ))}
        </div>

        {accumulatedProfile ? (
          <div style={{ borderTop: '1px solid rgba(255,255,255,0.08)', paddingTop: '16px' }}>
            <div style={{ fontSize: '0.9rem', color: '#cbd5e1', marginBottom: '12px' }}>
              {t.profileRadarCaption}
            </div>
            <EmotionalChart traits={accumulatedProfile} locale={locale} />
          </div>
        ) : (
          <p className="text-muted" style={{ fontSize: '0.86rem', margin: '12px 0 0' }}>
            {t.profileRadarEmpty}
          </p>
        )}
      </div>

      {/* Live Profile-Based Recommendations */}
      <div className="glass-panel">
        <h2 className="text-amber" style={{ margin: '0 0 14px', fontSize: '1.25rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Sparkles size={18} /> {locale === 'en' ? 'Picked for your profile' : 'Підібрано під твій профіль'}
        </h2>

        {!hasProfileSignal ? (
          <p className="text-muted" style={{ fontSize: '0.86rem', margin: 0 }}>
            {locale === 'en'
              ? 'Save a few genres or heart games you like — live suggestions will appear here automatically.'
              : 'Обери кілька жанрів або відміть улюблені ігри сердечком — тут автоматично оновлюватимуться рекомендації.'}
          </p>
        ) : loadingRecs ? (
          <p className="text-muted" style={{ fontSize: '0.86rem', margin: 0 }}>{t.loading}</p>
        ) : profileRecs.length === 0 ? (
          <p className="text-muted" style={{ fontSize: '0.86rem', margin: 0 }}>
            {locale === 'en' ? 'No fresh matches right now.' : 'Поки немає нових збігів.'}
          </p>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '14px' }}>
            {profileRecs.map(rec => (
              <div
                key={rec.game.id}
                style={{
                  display: 'flex',
                  gap: '12px',
                  alignItems: 'center',
                  padding: '10px',
                  borderRadius: '6px',
                  background: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(255,255,255,0.08)',
                  cursor: 'pointer',
                }}
                onClick={() => onOpenDetails(rec.game)}
              >
                {rec.game.background_image ? (
                  <img
                    src={rec.game.background_image}
                    alt={rec.game.name}
                    loading="lazy"
                    style={{ width: '60px', height: '60px', borderRadius: '4px', objectFit: 'cover', flexShrink: 0 }}
                  />
                ) : (
                  <div style={{ width: '60px', height: '60px', borderRadius: '4px', background: '#1e293b', flexShrink: 0 }} />
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 500, color: '#f8fafc', fontSize: '0.9rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {rec.game.name}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: '#98a2b3', marginTop: '2px' }}>
                    {rec.game.genres.slice(0, 2).join(', ')}
                  </div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--color-amber)', fontWeight: 600, marginTop: '3px' }}>
                    {Math.round(rec.matchScore)} / 100
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Wishlist / Favorites */}
      <div className="glass-panel">
        <h2 className="text-amber" style={{ margin: '0 0 16px', fontSize: '1.35rem', display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Bookmark size={20} /> {t.wishlistTitle} ({wishlistIds.length})
        </h2>

        {loading && wishlistGames.length === 0 ? (
          <p className="text-muted">{t.loading}</p>
        ) : wishlistGames.length === 0 ? (
          <p className="text-muted" style={{ fontSize: '0.88rem', margin: 0 }}>
            {t.wishlistEmpty}
          </p>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '16px' }}>
            {wishlistGames.map(game => (
              <div
                key={game.id}
                style={{
                  display: 'flex',
                  gap: '12px',
                  alignItems: 'center',
                  padding: '10px',
                  borderRadius: '12px',
                  background: 'rgba(255,255,255,0.04)',
                  border: '1px solid rgba(255,255,255,0.08)',
                  cursor: 'pointer',
                }}
                onClick={() => onOpenDetails(game)}
              >
                {game.background_image ? (
                  <img
                    src={game.background_image}
                    alt={game.name}
                    loading="lazy"
                    style={{ width: '64px', height: '64px', borderRadius: '8px', objectFit: 'cover', flexShrink: 0 }}
                  />
                ) : (
                  <div style={{ width: '64px', height: '64px', borderRadius: '8px', background: '#1e293b', flexShrink: 0 }} />
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 500, color: '#f8fafc', fontSize: '0.92rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {game.name}
                  </div>
                  <div style={{ fontSize: '0.76rem', color: '#94a3b8', marginTop: '3px' }}>
                    {game.genres.slice(0, 2).join(', ')}
                  </div>
                  {feedbackMap[game.id] === 'want_to_play' && (
                    <span className="tag-pill" style={{ marginTop: '4px', fontSize: '0.68rem', color: '#bae6fd', borderColor: 'rgba(56,189,248,0.4)' }}>
                      {t.wantToPlay}
                    </span>
                  )}
                </div>
                {favorites.includes(game.id) && (
                  <button
                    type="button"
                    className="icon-badge-btn"
                    title="Убрать из избранного"
                    aria-label="Убрать из избранного"
                    onClick={e => {
                      e.stopPropagation();
                      onToggleFavorite(game.id);
                    }}
                  >
                    <Heart size={14} fill="#f43f5e" color="#f43f5e" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
