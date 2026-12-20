import crypto from 'node:crypto';
import type { OasisDatabase } from './db/database.ts';
import type { UserFeedbackType, UserPreferences } from '../src/core/types.ts';
import { createDefaultPreferences } from '../src/core/userContext.ts';

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export interface AuthUserPublic {
  id: string;
  email: string;
  displayName: string | null;
  avatarUrl: string | null;
  createdAt: string;
}

export interface HydratedUserData {
  preferences: UserPreferences;
  favorites: number[];
  feedbackMap: Record<number, UserFeedbackType>;
}

function hashPassword(password: string, saltHex: string): string {
  return crypto.scryptSync(password, Buffer.from(saltHex, 'hex'), 64).toString('hex');
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const email = raw.trim().toLowerCase();
  if (email.length < 5 || email.length > 160) return null;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return null;
  return email;
}

export function validatePassword(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  if (raw.length < 8 || raw.length > 128) return null;
  return raw;
}

export function createSessionToken(db: OasisDatabase, userId: string): string {
  const token = crypto.randomBytes(32).toString('hex');
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);

  db.raw
    .prepare(
      `INSERT INTO auth_sessions (token_hash, user_id, expires_at, created_at)
       VALUES (?, ?, ?, ?)`
    )
    .run(hashToken(token), userId, expiresAt.toISOString(), now.toISOString());

  return token;
}

export function revokeSessionToken(db: OasisDatabase, token: string): void {
  if (!token) return;
  db.raw.prepare('DELETE FROM auth_sessions WHERE token_hash = ?').run(hashToken(token));
}

export function getUserBySessionToken(db: OasisDatabase, token: string | null | undefined): AuthUserPublic | null {
  if (!token || token.length < 16) return null;
  const row = db.raw
    .prepare(
      `SELECT a.user_id, a.email, a.display_name, a.avatar_url, a.created_at, s.expires_at
       FROM auth_sessions s
       JOIN auth_accounts a ON a.user_id = s.user_id
       WHERE s.token_hash = ?`
    )
    .get(hashToken(token)) as Record<string, unknown> | undefined;

  if (!row) return null;
  if (Date.parse(String(row.expires_at)) <= Date.now()) {
    revokeSessionToken(db, token);
    return null;
  }

  return {
    id: String(row.user_id),
    email: String(row.email),
    displayName: (row.display_name as string) ?? null,
    avatarUrl: (row.avatar_url as string) ?? null,
    createdAt: String(row.created_at),
  };
}

/**
 * Migrates anonymous user data (preferences, hardware, favorites, feedback, sessions)
 * seamlessly into a newly registered account inside a transaction.
 */
function migrateAnonymousData(db: OasisDatabase, fromAnonId: string, toUserId: string): void {
  if (!fromAnonId || fromAnonId === toUserId) return;

  db.raw.exec('BEGIN IMMEDIATE;');
  try {
    db.raw
      .prepare('INSERT OR IGNORE INTO user_preferences SELECT ?, favorite_genres_json, disliked_genres_json, preferred_mechanics_json, favorite_settings_json, platforms_json, preferred_languages_json, preferred_difficulty, updated_at FROM user_preferences WHERE user_id = ?')
      .run(toUserId, fromAnonId);

    db.raw
      .prepare('INSERT OR IGNORE INTO user_hardware SELECT ?, os, cpu_name, gpu_name, gpu_tier, ram_gb, storage_gb, updated_at FROM user_hardware WHERE user_id = ?')
      .run(toUserId, fromAnonId);

    db.raw
      .prepare('INSERT OR IGNORE INTO favorite_games (user_id, game_id, created_at) SELECT ?, game_id, created_at FROM favorite_games WHERE user_id = ?')
      .run(toUserId, fromAnonId);

    db.raw
      .prepare('UPDATE user_feedback SET user_id = ? WHERE user_id = ?')
      .run(toUserId, fromAnonId);

    db.raw
      .prepare('UPDATE recommendation_sessions SET user_id = ? WHERE user_id = ?')
      .run(toUserId, fromAnonId);

    db.raw.exec('COMMIT;');
  } catch (err) {
    db.raw.exec('ROLLBACK;');
    throw err;
  }
}

export function registerAccount(
  db: OasisDatabase,
  params: { email: string; password: string; displayName?: string | null; anonUserId?: string | null }
): { user: AuthUserPublic; token: string } {
  const existing = db.raw
    .prepare('SELECT user_id FROM auth_accounts WHERE email = ?')
    .get(params.email) as { user_id: string } | undefined;

  if (existing) {
    throw new Error('EMAIL_ALREADY_EXISTS');
  }

  const userId = `usr_${crypto.randomUUID().replace(/-/g, '')}`;
  const now = new Date().toISOString();
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = hashPassword(params.password, salt);
  const displayName = params.displayName?.trim().slice(0, 60) || null;

  db.raw
    .prepare('INSERT INTO users (id, display_name, is_anonymous, created_at, updated_at) VALUES (?, ?, 0, ?, ?)')
    .run(userId, displayName, now, now);

  db.raw
    .prepare(
      `INSERT INTO auth_accounts (user_id, email, password_salt, password_hash, display_name, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(userId, params.email, salt, hash, displayName, now, now);

  if (params.anonUserId) {
    migrateAnonymousData(db, params.anonUserId, userId);
  }

  const token = createSessionToken(db, userId);
  return {
    user: { id: userId, email: params.email, displayName, avatarUrl: null, createdAt: now },
    token,
  };
}

export function loginAccount(
  db: OasisDatabase,
  params: { email: string; password: string }
): { user: AuthUserPublic; token: string } | null {
  const row = db.raw
    .prepare(
      `SELECT user_id, email, password_salt, password_hash, display_name, avatar_url, created_at
       FROM auth_accounts WHERE email = ?`
    )
    .get(params.email) as Record<string, unknown> | undefined;

  if (!row) return null;

  const computed = hashPassword(params.password, String(row.password_salt));
  if (!safeEqualHex(computed, String(row.password_hash))) {
    return null;
  }

  const userId = String(row.user_id);
  const token = createSessionToken(db, userId);
  return {
    user: {
      id: userId,
      email: String(row.email),
      displayName: (row.display_name as string) ?? null,
      avatarUrl: (row.avatar_url as string) ?? null,
      createdAt: String(row.created_at),
    },
    token,
  };
}

export function sanitizeAvatarUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // Allow small base64 image data URLs uploaded from PC (strictly image MIME + size cap)
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed.length <= 260_000 ? trimmed : null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.toString().slice(0, 500);
  } catch {
    return null;
  }
}

export function updateAccountProfile(
  db: OasisDatabase,
  userId: string,
  params: { displayName?: string | null; email?: string; avatarUrl?: string | null }
): AuthUserPublic {
  const current = db.raw
    .prepare('SELECT user_id, email, display_name, avatar_url, created_at FROM auth_accounts WHERE user_id = ?')
    .get(userId) as Record<string, unknown> | undefined;

  if (!current) throw new Error('NOT_FOUND');

  const nextEmail = params.email ?? String(current.email);
  if (nextEmail !== String(current.email)) {
    const conflict = db.raw
      .prepare('SELECT user_id FROM auth_accounts WHERE email = ? AND user_id != ?')
      .get(nextEmail, userId) as { user_id: string } | undefined;
    if (conflict) throw new Error('EMAIL_ALREADY_EXISTS');
  }

  const nextName =
    params.displayName !== undefined
      ? params.displayName?.trim().slice(0, 60) || null
      : ((current.display_name as string) ?? null);

  const nextAvatar =
    params.avatarUrl !== undefined ? params.avatarUrl : ((current.avatar_url as string) ?? null);

  const now = new Date().toISOString();
  db.raw
    .prepare(
      `UPDATE auth_accounts
       SET email = ?, display_name = ?, avatar_url = ?, updated_at = ?
       WHERE user_id = ?`
    )
    .run(nextEmail, nextName, nextAvatar, now, userId);

  db.raw
    .prepare('UPDATE users SET display_name = ?, updated_at = ? WHERE id = ?')
    .run(nextName, now, userId);

  return {
    id: userId,
    email: nextEmail,
    displayName: nextName,
    avatarUrl: nextAvatar,
    createdAt: String(current.created_at),
  };
}

function safeJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function loadHydratedUserData(db: OasisDatabase, userId: string): HydratedUserData {
  const defaults = createDefaultPreferences();
  const prefRow = db.raw
    .prepare('SELECT * FROM user_preferences WHERE user_id = ?')
    .get(userId) as Record<string, unknown> | undefined;
  const hwRow = db.raw
    .prepare('SELECT * FROM user_hardware WHERE user_id = ?')
    .get(userId) as Record<string, unknown> | undefined;
  const favRows = db.raw
    .prepare('SELECT game_id FROM favorite_games WHERE user_id = ?')
    .all(userId) as Array<{ game_id: number }>;
  const fbRows = db.raw
    .prepare('SELECT game_id, feedback_type FROM user_feedback WHERE user_id = ? ORDER BY created_at ASC')
    .all(userId) as Array<{ game_id: number; feedback_type: UserFeedbackType }>;

  const favorites = favRows.map(r => Number(r.game_id));
  const feedbackMap: Record<number, UserFeedbackType> = {};
  for (const r of fbRows) {
    feedbackMap[Number(r.game_id)] = r.feedback_type;
  }

  const preferences: UserPreferences = prefRow
    ? {
        favoriteGameIds: favorites,
        favoriteGenres: safeJson(prefRow.favorite_genres_json, []),
        dislikedGenres: safeJson(prefRow.disliked_genres_json, []),
        preferredMechanics: safeJson(prefRow.preferred_mechanics_json, []),
        favoriteSettings: safeJson(prefRow.favorite_settings_json, []),
        platforms: safeJson(prefRow.platforms_json, []),
        preferredLanguages: safeJson(prefRow.preferred_languages_json, []),
        preferredDifficulty: prefRow.preferred_difficulty !== null ? Number(prefRow.preferred_difficulty) : null,
        pcSpecs: hwRow
          ? {
              os: (hwRow.os as string) ?? null,
              cpuName: (hwRow.cpu_name as string) ?? null,
              gpuName: (hwRow.gpu_name as string) ?? null,
              gpuTier: hwRow.gpu_tier !== null ? Number(hwRow.gpu_tier) : null,
              ramGb: hwRow.ram_gb !== null ? Number(hwRow.ram_gb) : null,
              storageGb: hwRow.storage_gb !== null ? Number(hwRow.storage_gb) : null,
            }
          : null,
      }
    : { ...defaults, favoriteGameIds: favorites };

  return { preferences, favorites, feedbackMap };
}
