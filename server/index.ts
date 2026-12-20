import http from 'node:http';
import { URL } from 'node:url';
import { getServerConfig } from './env.ts';
import { openOasisDatabase } from './db/database.ts';
import { OasisRepository } from './db/repository.ts';
import { recommendGames } from '../src/core/recommendationEngine.ts';
import { RawgProvider } from './ingestion/rawgProvider.ts';
import { createOptionalProviders } from './ingestion/optionalProviders.ts';
import {
  validateFeedbackPayload,
  validatePreferences,
  validateRecommendationRequest,
  validateUserId,
} from './validation.ts';
import {
  getUserBySessionToken,
  loadHydratedUserData,
  loginAccount,
  normalizeEmail,
  registerAccount,
  revokeSessionToken,
  sanitizeAvatarUrl,
  updateAccountProfile,
  validatePassword,
} from './auth.ts';

function extractBearerToken(req: http.IncomingMessage): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  const m = header.match(/^Bearer\s+([a-f0-9]{32,128})$/i);
  return m ? m[1] : null;
}

function readJsonBody(req: http.IncomingMessage, maxBytes: number = 1_000_000): Promise<unknown> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res: http.ServerResponse, status: number, payload: unknown, corsOrigin: string): void {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': corsOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(JSON.stringify(payload));
}

export function createOasisServer(options?: { dbPath?: string; corsOrigin?: string }) {
  const cfg = getServerConfig();
  const db = openOasisDatabase(options?.dbPath ?? cfg.dbPath);
  const repo = new OasisRepository(db);
  const corsOrigin = options?.corsOrigin ?? cfg.corsOrigin;

  const providersMeta = [
    new RawgProvider(cfg.rawgApiKey).meta,
    ...createOptionalProviders(cfg).map(p => p.meta),
  ];

  // Cache enriched catalog in memory after DB load for sub-10ms recommendation latency
  let cachedCatalog = repo.getAllEnrichedGames();
  const refreshCatalog = () => {
    cachedCatalog = repo.getAllEnrichedGames();
  };

  const server = http.createServer(async (req, res) => {
    const method = req.method ?? 'GET';
    if (method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': corsOrigin,
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      });
      res.end();
      return;
    }

    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
    const pathname = url.pathname;

    try {
      if (method === 'POST' && pathname === '/api/auth/register') {
        const body = (await readJsonBody(req)) as Record<string, unknown>;
        const email = normalizeEmail(body.email);
        if (!email) {
          sendJson(res, 400, { error: 'INVALID_EMAIL' }, corsOrigin);
          return;
        }
        const password = validatePassword(body.password);
        if (!password) {
          sendJson(res, 400, { error: 'WEAK_PASSWORD' }, corsOrigin);
          return;
        }
        const displayName = typeof body.displayName === 'string' ? body.displayName : null;
        const anonUserId = validateUserId(body.anonUserId);
        try {
          const { user, token } = registerAccount(db, { email, password, displayName, anonUserId });
          const data = loadHydratedUserData(db, user.id);
          sendJson(res, 201, { user, token, ...data }, corsOrigin);
        } catch (e) {
          if (e instanceof Error && e.message === 'EMAIL_ALREADY_EXISTS') {
            sendJson(res, 409, { error: 'EMAIL_ALREADY_EXISTS' }, corsOrigin);
            return;
          }
          throw e;
        }
        return;
      }

      if (method === 'POST' && pathname === '/api/auth/login') {
        const body = (await readJsonBody(req)) as Record<string, unknown>;
        const email = normalizeEmail(body.email);
        const password = typeof body.password === 'string' ? body.password : '';
        if (!email || !password) {
          sendJson(res, 400, { error: 'INVALID_CREDENTIALS' }, corsOrigin);
          return;
        }
        const result = loginAccount(db, { email, password });
        if (!result) {
          sendJson(res, 401, { error: 'INVALID_CREDENTIALS' }, corsOrigin);
          return;
        }
        const data = loadHydratedUserData(db, result.user.id);
        sendJson(res, 200, { user: result.user, token: result.token, ...data }, corsOrigin);
        return;
      }

      if (method === 'POST' && pathname === '/api/auth/logout') {
        const token = extractBearerToken(req);
        if (token) revokeSessionToken(db, token);
        sendJson(res, 200, { loggedOut: true }, corsOrigin);
        return;
      }

      if (method === 'GET' && pathname === '/api/auth/me') {
        const token = extractBearerToken(req);
        const user = getUserBySessionToken(db, token);
        if (!user) {
          sendJson(res, 401, { error: 'UNAUTHORIZED' }, corsOrigin);
          return;
        }
        const data = loadHydratedUserData(db, user.id);
        sendJson(res, 200, { user, ...data }, corsOrigin);
        return;
      }

      if (method === 'PUT' && pathname === '/api/auth/profile') {
        const token = extractBearerToken(req);
        const sessionUser = getUserBySessionToken(db, token);
        if (!sessionUser) {
          sendJson(res, 401, { error: 'UNAUTHORIZED' }, corsOrigin);
          return;
        }
        const body = (await readJsonBody(req)) as Record<string, unknown>;
        let nextEmail: string | undefined;
        if (typeof body.email === 'string' && body.email.trim()) {
          const normalized = normalizeEmail(body.email);
          if (!normalized) {
            sendJson(res, 400, { error: 'INVALID_EMAIL' }, corsOrigin);
            return;
          }
          nextEmail = normalized;
        }
        const displayName = typeof body.displayName === 'string' ? body.displayName : undefined;
        const avatarUrl =
          body.avatarUrl === null || body.avatarUrl === ''
            ? null
            : typeof body.avatarUrl === 'string'
            ? sanitizeAvatarUrl(body.avatarUrl)
            : undefined;
        try {
          const updated = updateAccountProfile(db, sessionUser.id, { displayName, email: nextEmail, avatarUrl });
          sendJson(res, 200, { user: updated }, corsOrigin);
        } catch (e) {
          if (e instanceof Error && e.message === 'EMAIL_ALREADY_EXISTS') {
            sendJson(res, 409, { error: 'EMAIL_ALREADY_EXISTS' }, corsOrigin);
            return;
          }
          throw e;
        }
        return;
      }

      if (method === 'GET' && pathname === '/api/health') {
        sendJson(
          res,
          200,
          {
            status: 'ok',
            gamesCount: cachedCatalog.length,
            genresCount: repo.getAllGenres().length,
            database: 'sqlite (node:sqlite)',
            timestamp: new Date().toISOString(),
          },
          corsOrigin
        );
        return;
      }

      if (method === 'GET' && pathname === '/api/sources') {
        sendJson(res, 200, { sources: providersMeta }, corsOrigin);
        return;
      }

      if (method === 'GET' && pathname === '/api/genres') {
        sendJson(res, 200, { genres: repo.getAllGenres() }, corsOrigin);
        return;
      }

      if (method === 'GET' && pathname === '/api/games') {
        const search = (url.searchParams.get('search') ?? '').trim().toLowerCase();
        const genre = (url.searchParams.get('genre') ?? '').trim().toLowerCase();
        const pausableOnly = url.searchParams.get('pausable') === 'true';
        const sortBy = (url.searchParams.get('sort') ?? 'name').trim().toLowerCase();

        const rawLimit = Number(url.searchParams.get('limit'));
        const limit = Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(200, Math.floor(rawLimit)) : 50;
        const rawOffset = Number(url.searchParams.get('offset'));
        const offset = Number.isFinite(rawOffset) && rawOffset >= 0 ? Math.floor(rawOffset) : 0;

        const filtered = cachedCatalog.filter(g => {
          if (search && !g.name.toLowerCase().includes(search) && !g.tags.some(t => t.toLowerCase().includes(search))) {
            return false;
          }
          if (genre && !g.genres.some(gn => gn.toLowerCase() === genre)) {
            return false;
          }
          if (pausableOnly && g.metrics.isPausable !== true) {
            return false;
          }
          return true;
        });

        filtered.sort((a, b) => {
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

        const pageGames = filtered.slice(offset, offset + limit);
        const hasMore = offset + pageGames.length < filtered.length;

        sendJson(
          res,
          200,
          {
            total: filtered.length,
            offset,
            limit,
            hasMore,
            games: pageGames,
          },
          corsOrigin
        );
        return;
      }

      const gameDetailMatch = pathname.match(/^\/api\/games\/(\d+)$/);
      if (method === 'GET' && gameDetailMatch) {
        const gameId = Number(gameDetailMatch[1]);
        const game = cachedCatalog.find(g => g.id === gameId);
        if (!game) {
          sendJson(res, 404, { error: 'Game not found' }, corsOrigin);
          return;
        }
        sendJson(res, 200, { game }, corsOrigin);
        return;
      }

      if (method === 'POST' && pathname === '/api/recommend') {
        const body = await readJsonBody(req);
        const { request, locale, userId } = validateRecommendationRequest(body);
        const output = recommendGames(cachedCatalog, request, locale);
        const sessionId = repo.saveRecommendationSession(request, output, userId);
        sendJson(res, 200, { sessionId, ...output }, corsOrigin);
        return;
      }

      if (method === 'PUT' && pathname === '/api/preferences') {
        const body = (await readJsonBody(req)) as Record<string, unknown>;
        const userId = validateUserId(body.userId);
        if (!userId) {
          sendJson(res, 400, { error: 'Valid userId is required' }, corsOrigin);
          return;
        }
        const prefs = validatePreferences(body.preferences);
        repo.saveUserPreferences(userId, prefs);
        sendJson(res, 200, { saved: true, userId }, corsOrigin);
        return;
      }

      if (method === 'POST' && pathname === '/api/feedback') {
        const body = await readJsonBody(req);
        const payload = validateFeedbackPayload(body);
        const saved = repo.saveFeedback(payload);
        sendJson(res, 201, { feedback: saved }, corsOrigin);
        return;
      }

      const historyMatch = pathname.match(/^\/api\/users\/([^/]+)\/history$/);
      if (method === 'DELETE' && historyMatch) {
        const userId = validateUserId(historyMatch[1]);
        if (!userId) {
          sendJson(res, 400, { error: 'Invalid userId' }, corsOrigin);
          return;
        }
        const result = repo.deleteUserHistory(userId);
        sendJson(res, 200, { deleted: true, ...result }, corsOrigin);
        return;
      }

      sendJson(res, 404, { error: 'Not found' }, corsOrigin);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Internal server error';
      const status = msg.includes('JSON') || msg.includes('required') || msg.includes('Invalid') ? 400 : 500;
      sendJson(res, status, { error: msg }, corsOrigin);
    }
  });

  return { server, db, repo, refreshCatalog, port: cfg.port };
}

// Direct CLI execution guard
const isMain = process.argv[1] && process.argv[1].endsWith('index.ts') || (process.argv[1] && process.argv[1].endsWith('index.js'));
if (isMain) {
  const { server, port, db } = createOasisServer();
  server.listen(port, () => {
    console.log(`OASIS Backend API listening on http://localhost:${port}`);
  });
  process.on('SIGINT', () => {
    server.close();
    db.close();
    process.exit(0);
  });
}
