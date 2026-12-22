import type {
  EnrichedGame,
  LegacyGame,
  Locale,
  RecommendationPipelineOutput,
  RecommendationRequest,
  UserFeedbackType,
  UserPreferences,
} from '../core/types.ts';
import { enrichLegacyGame } from '../core/semanticEnrichment.ts';
import { recommendGames } from '../core/recommendationEngine.ts';
import localGamesRaw from '../data/games.json';

export type DataSourceMode = 'backend_sqlite' | 'local_cache';

export type CatalogSortOption = 'name' | 'relaxing' | 'dynamism' | 'atmospheric' | 'completeness';

export interface CatalogPageParams {
  search?: string;
  genre?: string;
  pausableOnly?: boolean;
  sortBy?: CatalogSortOption;
  limit?: number;
  offset?: number;
}

export interface CatalogPageResponse {
  total: number;
  offset: number;
  limit: number;
  hasMore: boolean;
  games: EnrichedGame[];
  mode: DataSourceMode;
}

export interface LoadedCatalog {
  games: EnrichedGame[];
  totalCount: number;
  mode: DataSourceMode;
  genres: string[];
}

export interface ApiRecommendationResponse extends RecommendationPipelineOutput {
  sessionId?: string;
  mode: DataSourceMode;
}

const ANON_USER_KEY = 'oasis_anon_user_id';
const AUTH_TOKEN_KEY = 'oasis_auth_token';
const AUTH_USER_KEY = 'oasis_auth_user';
const FEEDBACK_LOCAL_KEY = 'oasis_local_feedback';
const FAVORITES_LOCAL_KEY = 'oasis_local_favorites';
const PREFS_LOCAL_KEY = 'oasis_local_preferences';

export interface AuthUser {
  id: string;
  email: string;
  displayName: string | null;
  avatarUrl: string | null;
  createdAt: string;
}

export interface AuthResponse {
  user: AuthUser;
  token?: string;
  preferences: UserPreferences;
  favorites: number[];
  feedbackMap: Record<number, UserFeedbackType>;
}

export function getSavedAuthToken(): string | null {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function getSavedAuthUser(): AuthUser | null {
  try {
    const raw = localStorage.getItem(AUTH_USER_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

function persistAuth(user: AuthUser, token?: string): void {
  try {
    localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
    if (token) localStorage.setItem(AUTH_TOKEN_KEY, token);
  } catch {
    // Ignore storage errors
  }
}

export function clearSavedAuth(): void {
  try {
    localStorage.removeItem(AUTH_TOKEN_KEY);
    localStorage.removeItem(AUTH_USER_KEY);
  } catch {
    // Ignore
  }
}

export function getActiveUserId(): string {
  return getSavedAuthUser()?.id ?? getOrCreateAnonymousUserId();
}

export async function authRegister(params: {
  email: string;
  password: string;
  displayName?: string;
}): Promise<AuthResponse> {
  const anonUserId = getOrCreateAnonymousUserId();
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...params, anonUserId }),
  });
  const data = (await res.json()) as AuthResponse & { error?: string };
  if (!res.ok) throw new Error(data.error || 'REGISTER_FAILED');
  persistAuth(data.user, data.token);
  return data;
}

export async function authLogin(params: { email: string; password: string }): Promise<AuthResponse> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as AuthResponse & { error?: string };
  if (!res.ok) throw new Error(data.error || 'LOGIN_FAILED');
  persistAuth(data.user, data.token);
  return data;
}

export async function authLogout(): Promise<void> {
  const token = getSavedAuthToken();
  if (token) {
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      // Ignore network error on logout
    }
  }
  clearSavedAuth();
}

export async function authUpdateProfile(params: {
  displayName?: string;
  email?: string;
  avatarUrl?: string;
}): Promise<AuthUser> {
  const token = getSavedAuthToken();
  if (!token) throw new Error('UNAUTHORIZED');
  const res = await fetch('/api/auth/profile', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(params),
  });
  const data = (await res.json()) as { user?: AuthUser; error?: string };
  if (!res.ok || !data.user) throw new Error(data.error || 'UPDATE_FAILED');
  persistAuth(data.user);
  return data.user;
}

export async function authFetchMe(): Promise<AuthResponse | null> {
  const token = getSavedAuthToken();
  if (!token) return null;
  try {
    const res = await fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) {
      if (res.status === 401) clearSavedAuth();
      return null;
    }
    const data = (await res.json()) as AuthResponse;
    persistAuth(data.user);
    return data;
  } catch {
    return null;
  }
}

let cachedLocalCatalog: EnrichedGame[] | null = null;

function getLocalCatalog(): EnrichedGame[] {
  if (!cachedLocalCatalog) {
    const raw = localGamesRaw as LegacyGame[];
    cachedLocalCatalog = raw.map(g => enrichLegacyGame(g));
  }
  return cachedLocalCatalog;
}

export function getOrCreateAnonymousUserId(): string {
  try {
    let id = localStorage.getItem(ANON_USER_KEY);
    if (!id || !/^[a-zA-Z0-9_-]{3,80}$/.test(id)) {
      id = `anon_${Math.random().toString(36).slice(2, 12)}_${Date.now().toString(36)}`;
      localStorage.setItem(ANON_USER_KEY, id);
    }
    return id;
  } catch {
    return 'anon_ephemeral';
  }
}

export async function fetchGames(): Promise<LoadedCatalog> {
  try {
    const [healthRes, genresRes] = await Promise.all([
      fetch('/api/health', { signal: AbortSignal.timeout(1800) }),
      fetch('/api/genres', { signal: AbortSignal.timeout(1800) }),
    ]);
    if (healthRes.ok && genresRes.ok) {
      const health = (await healthRes.json()) as { status?: string; gamesCount?: number };
      const genresData = (await genresRes.json()) as { genres?: string[] };
      if (health.status === 'ok' && (health.gamesCount ?? 0) > 0 && Array.isArray(genresData.genres)) {
        return {
          games: [],
          totalCount: health.gamesCount ?? 0,
          mode: 'backend_sqlite',
          genres: genresData.genres,
        };
      }
    }
  } catch {
    // Backend API unavailable (e.g. static Vite preview) — fall back transparently to enriched local cache
  }

  const local = getLocalCatalog();
  const genres = [...new Set(local.flatMap(g => g.genres))].sort();
  return { games: local, totalCount: local.length, mode: 'local_cache', genres };
}

export async function fetchCatalogPage(
  params: CatalogPageParams,
  preferBackend: boolean = true
): Promise<CatalogPageResponse> {
  const limit = Math.max(1, Math.min(200, Math.floor(params.limit ?? 50)));
  const offset = Math.max(0, Math.floor(params.offset ?? 0));
  const search = (params.search ?? '').trim();
  const genre = (params.genre ?? '').trim();
  const pausableOnly = Boolean(params.pausableOnly);
  const sortBy: CatalogSortOption = params.sortBy ?? 'name';

  if (preferBackend) {
    try {
      const qs = new URLSearchParams({
        limit: String(limit),
        offset: String(offset),
        sort: sortBy,
      });
      if (search) qs.set('search', search);
      if (genre) qs.set('genre', genre);
      if (pausableOnly) qs.set('pausable', 'true');

      const res = await fetch(`/api/games?${qs.toString()}`, { signal: AbortSignal.timeout(3000) });
      if (res.ok) {
        const data = (await res.json()) as {
          total: number;
          offset: number;
          limit: number;
          hasMore: boolean;
          games: EnrichedGame[];
        };
        return {
          total: data.total,
          offset: data.offset,
          limit: data.limit,
          hasMore: Boolean(data.hasMore),
          games: Array.isArray(data.games) ? data.games : [],
          mode: 'backend_sqlite',
        };
      }
    } catch {
      // Fallback transparently to local cache
    }
  }

  const q = search.toLowerCase();
  const gLower = genre.toLowerCase();
  const local = getLocalCatalog().filter(g => {
    if (q && !g.name.toLowerCase().includes(q) && !g.tags.some(t => t.toLowerCase().includes(q))) return false;
    if (gLower && !g.genres.some(gn => gn.toLowerCase() === gLower)) return false;
    if (pausableOnly && g.metrics.isPausable !== true) return false;
    return true;
  });

  local.sort((a, b) => {
    if (sortBy === 'completeness') {
      if (b.dataCompleteness !== a.dataCompleteness) return b.dataCompleteness - a.dataCompleteness;
      return a.name.localeCompare(b.name);
    }
    if (sortBy === 'relaxing' || sortBy === 'dynamism' || sortBy === 'atmospheric') {
      const av = a.emotionalProfile.traits[sortBy] ?? 0;
      const bv = b.emotionalProfile.traits[sortBy] ?? 0;
      if (bv !== av) return bv - av;
      return a.name.localeCompare(b.name);
    }
    return a.name.localeCompare(b.name);
  });

  const pageGames = local.slice(offset, offset + limit);
  return {
    total: local.length,
    offset,
    limit,
    hasMore: offset + pageGames.length < local.length,
    games: pageGames,
    mode: 'local_cache',
  };
}

export async function requestRecommendations(
  catalog: EnrichedGame[],
  request: RecommendationRequest,
  locale: Locale = 'ru',
  preferBackend: boolean = true
): Promise<ApiRecommendationResponse> {
  const userId = getActiveUserId();

  if (preferBackend) {
    try {
      const res = await fetch('/api/recommend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...request, locale, userId }),
        signal: AbortSignal.timeout(3500),
      });
      if (res.ok) {
        const data = (await res.json()) as RecommendationPipelineOutput & { sessionId?: string };
        return { ...data, mode: 'backend_sqlite' };
      }
    } catch {
      // Fallback transparently to deterministic client-side engine
    }
  }

  const output = recommendGames(catalog, request, locale);
  return { ...output, mode: 'local_cache' };
}

export async function submitUserFeedback(params: {
  gameId: number;
  feedbackType: UserFeedbackType;
  sessionId?: string;
}): Promise<{ storedIn: DataSourceMode }> {
  const userId = getActiveUserId();
  try {
    const existing = JSON.parse(localStorage.getItem(FEEDBACK_LOCAL_KEY) ?? '{}') as Record<string, UserFeedbackType>;
    existing[String(params.gameId)] = params.feedbackType;
    localStorage.setItem(FEEDBACK_LOCAL_KEY, JSON.stringify(existing));
  } catch {
    // Ignore storage quota errors
  }

  try {
    const res = await fetch('/api/feedback', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...params, userId }),
      signal: AbortSignal.timeout(2000),
    });
    if (res.ok) return { storedIn: 'backend_sqlite' };
  } catch {
    // Stored locally
  }
  return { storedIn: 'local_cache' };
}

export function loadLocalFeedbackMap(): Record<number, UserFeedbackType> {
  try {
    const raw = JSON.parse(localStorage.getItem(FEEDBACK_LOCAL_KEY) ?? '{}') as Record<string, UserFeedbackType>;
    const out: Record<number, UserFeedbackType> = {};
    for (const [k, v] of Object.entries(raw)) out[Number(k)] = v;
    return out;
  } catch {
    return {};
  }
}

export function loadLocalFavorites(): number[] {
  try {
    const raw = JSON.parse(localStorage.getItem(FAVORITES_LOCAL_KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter((n): n is number => typeof n === 'number') : [];
  } catch {
    return [];
  }
}

export function saveLocalFavorites(ids: number[]): void {
  try {
    localStorage.setItem(FAVORITES_LOCAL_KEY, JSON.stringify([...new Set(ids)]));
  } catch {
    // Ignore
  }
}

export function loadSavedPreferences(): Partial<UserPreferences> | null {
  try {
    const raw = localStorage.getItem(PREFS_LOCAL_KEY);
    return raw ? (JSON.parse(raw) as Partial<UserPreferences>) : null;
  } catch {
    return null;
  }
}

export async function saveUserPreferencesEverywhere(prefs: UserPreferences): Promise<void> {
  try {
    localStorage.setItem(PREFS_LOCAL_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore
  }
  const userId = getActiveUserId();
  try {
    await fetch('/api/preferences', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId, preferences: prefs }),
      signal: AbortSignal.timeout(2000),
    });
  } catch {
    // Offline fallback already saved locally
  }
}

export async function clearUserHistory(): Promise<void> {
  const userId = getActiveUserId();
  try {
    localStorage.removeItem(FEEDBACK_LOCAL_KEY);
    localStorage.removeItem(FAVORITES_LOCAL_KEY);
    localStorage.removeItem(PREFS_LOCAL_KEY);
  } catch {
    // Ignore
  }
  try {
    await fetch(`/api/users/${encodeURIComponent(userId)}/history`, {
      method: 'DELETE',
      signal: AbortSignal.timeout(2000),
    });
  } catch {
    // Ignore when backend offline
  }
}
