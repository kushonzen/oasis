import { useState, useEffect } from 'react';
import type {
  Atmosphere,
  CriterionGroup,
  EnrichedGame,
  RecommendationRequest,
  RecommendationResult,
  SessionContext,
  UserFeedbackType,
  UserPreferences,
} from './core/types.ts';
import { getTranslations, type AppLocale } from './utils/i18n.ts';
import { createDefaultPreferences } from './core/userContext.ts';
import {
  authFetchMe,
  authLogout,
  clearUserHistory,
  fetchGames,
  getSavedAuthUser,
  loadLocalFavorites,
  loadLocalFeedbackMap,
  loadSavedPreferences,
  requestRecommendations,
  saveLocalFavorites,
  saveUserPreferencesEverywhere,
  submitUserFeedback,
  type ApiRecommendationResponse,
  type AuthResponse,
  type AuthUser,
  type DataSourceMode,
} from './utils/api.ts';
import { AuthModal } from './components/AuthModal.tsx';
import { AtmosphereSelector } from './components/AtmosphereSelector.tsx';
import { AmbientOverlay } from './components/AmbientOverlay.tsx';
import { Questionnaire } from './components/Questionnaire.tsx';
import { Results } from './components/Results.tsx';
import { CatalogView } from './components/CatalogView.tsx';
import { ProfileView } from './components/ProfileView.tsx';
import { GameDetailModal } from './components/GameDetailModal.tsx';
import { TrailerModal } from './components/TrailerModal.tsx';
import { Flame, Compass, Library, User } from 'lucide-react';
import './index.css';

function App() {
  const [isIgnited, setIsIgnited] = useState(false);
  const [atmosphere, setAtmosphere] = useState<Atmosphere>('night');
  const [locale, setLocale] = useState<AppLocale>(() => {
    try {
      return localStorage.getItem('oasis_locale') === 'en' ? 'en' : 'uk';
    } catch {
      return 'uk';
    }
  });
  const [activeTab, setActiveTab] = useState<'recommend' | 'catalog' | 'profile'>(() => {
    const p = window.location.pathname;
    if (p.startsWith('/catalog')) return 'catalog';
    if (p.startsWith('/profile')) return 'profile';
    return 'recommend';
  });
  const t = getTranslations(locale);

  const toggleLocale = (next: AppLocale) => {
    setLocale(next);
    try {
      localStorage.setItem('oasis_locale', next);
    } catch {
      // Ignore storage errors
    }
  };

  const [gamesDb, setGamesDb] = useState<EnrichedGame[]>([]);
  const [totalCatalogCount, setTotalCatalogCount] = useState(0);
  const [genres, setGenres] = useState<string[]>([]);
  const [dataMode, setDataMode] = useState<DataSourceMode>('local_cache');
  const [isCatalogLoading, setIsCatalogLoading] = useState(true);

  const [preferences, setPreferences] = useState<UserPreferences>(() => ({
    ...createDefaultPreferences(),
    ...(loadSavedPreferences() ?? {}),
  }));
  const [favorites, setFavorites] = useState<number[]>(() => loadLocalFavorites());
  const [feedbackMap, setFeedbackMap] = useState<Record<number, UserFeedbackType>>(() => loadLocalFeedbackMap());

  const [isSearching, setIsSearching] = useState(false);
  const [response, setResponse] = useState<ApiRecommendationResponse | null>(null);
  const [lastDraft, setLastDraft] = useState<{
    context: SessionContext;
    groupWeights: Record<CriterionGroup, number>;
    minScore: number;
    enforcePlatform: boolean;
    enforceHardware: boolean;
  } | null>(null);

  const [detailState, setDetailState] = useState<{ game: EnrichedGame; rec?: RecommendationResult } | null>(null);
  const [trailerState, setTrailerState] = useState<{ clipUrl: string | null; fallbackUrl: string | null; title: string } | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(() => getSavedAuthUser());
  const [authModalMode, setAuthModalMode] = useState<'login' | 'register' | null>(null);

  // Restore signed-in session and sync latest profile data from SQLite
  useEffect(() => {
    void authFetchMe().then(res => {
      if (!res) return;
      setAuthUser(res.user);
      setPreferences(res.preferences);
      setFavorites(res.favorites);
      saveLocalFavorites(res.favorites);
      setFeedbackMap(res.feedbackMap);
    });
  }, []);

  const handleAuthSuccess = (res: AuthResponse) => {
    setAuthUser(res.user);
    setPreferences(res.preferences);
    setFavorites(res.favorites);
    saveLocalFavorites(res.favorites);
    setFeedbackMap(res.feedbackMap);
    setAuthModalMode(null);
  };

  const handleLogout = async () => {
    await authLogout();
    setAuthUser(null);
  };

  // Lightweight URL routing sync (supports Back/Forward and direct /game/:id links)
  const navigateTo = (tab: 'recommend' | 'catalog' | 'profile') => {
    setActiveTab(tab);
    setDetailState(null);
    const targetPath = tab === 'catalog' ? '/catalog' : tab === 'profile' ? '/profile' : '/';
    if (window.location.pathname !== targetPath) {
      window.history.pushState({ tab }, '', targetPath);
    }
  };

  const openGameDetails = (game: EnrichedGame, rec?: RecommendationResult) => {
    setDetailState({ game, rec });
    const targetPath = `/game/${game.id}`;
    if (window.location.pathname !== targetPath) {
      window.history.pushState({ gameId: game.id, tab: activeTab }, '', targetPath);
    }
  };

  const closeGameDetails = () => {
    setDetailState(null);
    const fallbackPath = activeTab === 'catalog' ? '/catalog' : activeTab === 'profile' ? '/profile' : '/';
    if (window.location.pathname.startsWith('/game/')) {
      window.history.pushState({ tab: activeTab }, '', fallbackPath);
    }
  };

  useEffect(() => {
    const handlePopState = () => {
      const p = window.location.pathname;
      const gameMatch = p.match(/^\/game\/(\d+)$/);
      if (gameMatch) {
        const gid = Number(gameMatch[1]);
        const localMatch = gamesDb.find(g => g.id === gid);
        if (localMatch) {
          setDetailState({ game: localMatch });
          return;
        }
        void fetch(`/api/games/${gid}`)
          .then(r => (r.ok ? r.json() : null))
          .then((d: { game?: EnrichedGame } | null) => {
            if (d?.game) setDetailState({ game: d.game });
          });
        return;
      }
      setDetailState(null);
      if (p.startsWith('/catalog')) setActiveTab('catalog');
      else if (p.startsWith('/profile')) setActiveTab('profile');
      else setActiveTab('recommend');
    };

    window.addEventListener('popstate', handlePopState);
    // Open direct /game/:id link on initial load
    if (window.location.pathname.match(/^\/game\/(\d+)$/)) {
      setIsIgnited(true);
      handlePopState();
    }
    return () => window.removeEventListener('popstate', handlePopState);
  }, [gamesDb]);

  useEffect(() => {
    fetchGames().then(loaded => {
      setGamesDb(loaded.games);
      setTotalCatalogCount(loaded.totalCount);
      setGenres(loaded.genres);
      setDataMode(loaded.mode);
      setIsCatalogLoading(false);
    });
  }, []);

  const getBgPath = (atm: Atmosphere) => {
    switch (atm) {
      case 'morning': return '/assets/morning.jpg';
      case 'day': return '/assets/day.jpg';
      case 'night': return '/assets/night.jpg';
      default: return '/assets/night.jpg';
    }
  };

  const handlePreferencesChange = (next: UserPreferences) => {
    const synced = { ...next, favoriteGameIds: favorites };
    setPreferences(synced);
    void saveUserPreferencesEverywhere(synced);
  };

  const handleToggleFavorite = (gameId: number) => {
    setFavorites(prev => {
      const next = prev.includes(gameId) ? prev.filter(id => id !== gameId) : [...prev, gameId];
      saveLocalFavorites(next);
      setPreferences(p => ({ ...p, favoriteGameIds: next }));
      return next;
    });
  };

  const handleFeedback = async (gameId: number, type: UserFeedbackType) => {
    setFeedbackMap(prev => ({ ...prev, [gameId]: type }));
    await submitUserFeedback({ gameId, feedbackType: type, sessionId: response?.sessionId });
  };

  const handleSearch = async (request: RecommendationRequest) => {
    setIsSearching(true);
    setResponse(null);
    const enrichedRequest: RecommendationRequest = {
      ...request,
      preferences: { ...request.preferences, favoriteGameIds: favorites },
    };
    const [result] = await Promise.all([
      requestRecommendations(gamesDb, enrichedRequest, locale, dataMode === 'backend_sqlite'),
      new Promise(resolve => setTimeout(resolve, 2000)),
    ]);
    setResponse(result);
    setIsSearching(false);
  };

  const handleClearHistory = async () => {
    await clearUserHistory();
    setFavorites([]);
    setFeedbackMap({});
    setPreferences(createDefaultPreferences());
    setLastDraft(null);
    setResponse(null);
  };

  return (
    <>
      {(['morning', 'day', 'night'] as Atmosphere[]).map(atm => (
        <div
          key={atm}
          className={`bg-layer ${isIgnited && atmosphere === atm ? 'active' : ''}`}
          style={{ backgroundImage: `url(${getBgPath(atm)})` }}
        />
      ))}

      <div
        className={`bg-layer ${!isIgnited ? 'active' : ''}`}
        style={{ backgroundColor: '#000' }}
      />

      {isIgnited && <AmbientOverlay atmosphere={atmosphere} />}

      <div
        style={{
          position: 'relative',
          zIndex: 10,
          minHeight: '100vh',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: isIgnited ? 'flex-start' : 'center',
          padding: '20px 16px 36px',
        }}
      >
        {!isIgnited ? (
          <div className="animate-fade-in delay-300" style={{ textAlign: 'center' }}>
            <button
              type="button"
              className="ignite-button"
              onClick={() => setIsIgnited(true)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '16px' }}
            >
              <Flame size={32} /> Ignite
            </button>
            <p className="text-muted" style={{ marginTop: '20px', fontSize: '0.9rem', letterSpacing: '0.06em' }}>
              {t.tagline}
            </p>
          </div>
        ) : (
          <div style={{ width: '100%', maxWidth: '1220px', flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', animation: 'fadeIn 0.8s ease forwards' }}>
            <header className="oasis-header">
              <div style={{ display: 'flex', gap: '14px', alignItems: 'center' }}>
                <h1
                  className="text-amber"
                  onClick={() => {
                    setResponse(null);
                    navigateTo('recommend');
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={e => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      setResponse(null);
                      navigateTo('recommend');
                    }
                  }}
                  style={{
                    fontSize: '1.5rem',
                    fontWeight: 400,
                    letterSpacing: '0.22rem',
                    margin: 0,
                    textTransform: 'uppercase',
                    cursor: 'pointer',
                    userSelect: 'none',
                  }}
                >
                  Oasis
                </h1>
                <AtmosphereSelector current={atmosphere} locale={locale} onChange={setAtmosphere} />
              </div>

              <nav style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center' }}>
                <button
                  type="button"
                  className={`glass-button ${activeTab === 'recommend' ? 'active' : ''}`}
                  style={{ padding: '8px 16px', fontSize: '0.88rem' }}
                  onClick={() => navigateTo('recommend')}
                >
                  <Compass size={15} /> {t.navRecommend}
                </button>
                <button
                  type="button"
                  className={`glass-button ${activeTab === 'catalog' ? 'active' : ''}`}
                  style={{ padding: '8px 16px', fontSize: '0.88rem' }}
                  onClick={() => navigateTo('catalog')}
                >
                  <Library size={15} /> {t.navCatalog} ({totalCatalogCount})
                </button>
              </nav>

              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <div style={{ display: 'inline-flex', gap: '2px', padding: '3px', borderRadius: '999px', background: 'rgba(15,23,42,0.55)', border: '1px solid rgba(255,255,255,0.1)' }}>
                  <button
                    type="button"
                    className={`atm-icon-btn ${locale === 'uk' ? 'active' : ''}`}
                    style={{ width: 'auto', padding: '0 10px', fontSize: '0.75rem', fontWeight: 600 }}
                    onClick={() => toggleLocale('uk')}
                  >
                    UA
                  </button>
                  <button
                    type="button"
                    className={`atm-icon-btn ${locale === 'en' ? 'active' : ''}`}
                    style={{ width: 'auto', padding: '0 10px', fontSize: '0.75rem', fontWeight: 600 }}
                    onClick={() => toggleLocale('en')}
                  >
                    EN
                  </button>
                </div>
                <button
                  type="button"
                  className={`atm-icon-btn ${activeTab === 'profile' ? 'active' : ''}`}
                  style={{
                    position: 'relative',
                    width: '38px',
                    height: '38px',
                    background: 'rgba(15,23,42,0.55)',
                    border: activeTab === 'profile' ? '1px solid var(--color-amber)' : '1px solid rgba(255,255,255,0.1)',
                  }}
                  onClick={() => navigateTo('profile')}
                  title={t.navProfile}
                  aria-label={t.navProfile}
                >
                  <User size={17} />
                  {favorites.length > 0 && (
                    <span
                      style={{
                        position: 'absolute',
                        top: '-4px',
                        right: '-4px',
                        minWidth: '17px',
                        height: '17px',
                        padding: '0 4px',
                        borderRadius: '999px',
                        background: 'var(--color-amber)',
                        color: '#0c0f14',
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {favorites.length}
                    </span>
                  )}
                </button>
              </div>
            </header>

            <main style={{ width: '100%', flex: 1 }}>
              {isCatalogLoading ? (
                <div className="glass-panel" style={{ padding: '40px', textAlign: 'center', maxWidth: '420px', margin: '40px auto' }}>
                  <Flame size={42} className="text-amber" />
                  <p className="text-muted" style={{ marginTop: '12px' }}>{t.loadingCatalog}</p>
                </div>
              ) : activeTab === 'profile' ? (
                <ProfileView
                  dataMode={dataMode}
                  locale={locale}
                  authUser={authUser}
                  preferences={preferences}
                  favorites={favorites}
                  feedbackMap={feedbackMap}
                  onOpenDetails={game => openGameDetails(game)}
                  onToggleFavorite={handleToggleFavorite}
                  onClearHistory={handleClearHistory}
                  onOpenAuth={setAuthModalMode}
                  onLogout={handleLogout}
                  onUserUpdated={setAuthUser}
                />
              ) : activeTab === 'catalog' ? (
                <CatalogView
                  genres={genres}
                  locale={locale}
                  dataMode={dataMode}
                  totalCatalogCount={totalCatalogCount}
                  favorites={favorites}
                  feedbackMap={feedbackMap}
                  onOpenDetails={game => openGameDetails(game)}
                  onWatchTrailer={(clipUrl, fallbackUrl, title) => setTrailerState({ clipUrl, fallbackUrl, title })}
                  onToggleFavorite={handleToggleFavorite}
                  onFeedback={handleFeedback}
                />
              ) : isSearching ? (
                <div className="glass-panel animate-fade-in" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '56px 32px', maxWidth: '420px', margin: '48px auto' }}>
                  <Flame size={54} className="text-amber flame-pulse" />
                  <p className="text-muted" style={{ marginTop: '18px', fontSize: '1.05rem', letterSpacing: '0.03em' }}>
                    {t.searching}
                  </p>
                </div>
              ) : response ? (
                <Results
                  response={response}
                  locale={locale}
                  favorites={favorites}
                  feedbackMap={feedbackMap}
                  onReset={() => setResponse(null)}
                  onOpenDetails={(game, rec) => openGameDetails(game, rec)}
                  onWatchTrailer={(clipUrl, fallbackUrl, title) => setTrailerState({ clipUrl, fallbackUrl, title })}
                  onToggleFavorite={handleToggleFavorite}
                  onFeedback={handleFeedback}
                />
              ) : (
                <Questionnaire
                  atmosphere={atmosphere}
                  locale={locale}
                  availableGenres={genres}
                  initialPreferences={preferences}
                  initialContext={lastDraft?.context}
                  initialGroupWeights={lastDraft?.groupWeights}
                  initialMinScore={lastDraft?.minScore}
                  initialEnforcePlatform={lastDraft?.enforcePlatform}
                  initialEnforceHardware={lastDraft?.enforceHardware}
                  onSubmit={handleSearch}
                  onPreferencesChange={handlePreferencesChange}
                  onDraftChange={setLastDraft}
                />
              )}
            </main>
          </div>
        )}
      </div>

      {detailState && (
        <GameDetailModal
          game={detailState.game}
          locale={locale}
          recommendation={detailState.rec}
          targetEmotionalProfile={response?.targetEmotionalProfile}
          isFavorite={favorites.includes(detailState.game.id)}
          feedback={feedbackMap[detailState.game.id]}
          onClose={closeGameDetails}
          onToggleFavorite={handleToggleFavorite}
          onWatchTrailer={(clipUrl, fallbackUrl, title) => setTrailerState({ clipUrl, fallbackUrl, title })}
          onFeedback={handleFeedback}
        />
      )}

      {trailerState && (
        <TrailerModal
          clipUrl={trailerState.clipUrl}
          fallbackSearchUrl={trailerState.fallbackUrl}
          title={trailerState.title}
          onClose={() => setTrailerState(null)}
        />
      )}

      {authModalMode && (
        <AuthModal
          initialMode={authModalMode}
          locale={locale}
          onSuccess={handleAuthSuccess}
          onClose={() => setAuthModalMode(null)}
        />
      )}
    </>
  );
}

export default App;
