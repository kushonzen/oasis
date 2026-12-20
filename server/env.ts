import fs from 'node:fs';
import path from 'node:path';

let loaded = false;

export function loadServerEnv(envFilePath?: string): void {
  if (loaded) return;
  loaded = true;
  const resolved = envFilePath ?? path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(resolved)) return;
  const content = fs.readFileSync(resolved, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIdx = line.indexOf('=');
    if (eqIdx <= 0) continue;
    const key = line.slice(0, eqIdx).trim();
    const val = line.slice(eqIdx + 1).trim();
    if (!(key in process.env)) {
      process.env[key] = val;
    }
  }
}

export function getServerConfig() {
  loadServerEnv();
  return {
    port: Number(process.env.PORT ?? 3001) || 3001,
    dbPath: process.env.OASIS_DB_PATH?.trim() || path.resolve(process.cwd(), 'data', 'oasis.db'),
    corsOrigin: process.env.CORS_ORIGIN?.trim() || 'http://localhost:5173',
    rawgApiKey: process.env.RAWG_API_KEY?.trim() || '',
    igdbClientId: process.env.IGDB_CLIENT_ID?.trim() || '',
    igdbClientSecret: process.env.IGDB_CLIENT_SECRET?.trim() || '',
    steamApiKey: process.env.STEAM_API_KEY?.trim() || '',
    youtubeApiKey: process.env.YOUTUBE_API_KEY?.trim() || '',
    spotifyClientId: process.env.SPOTIFY_CLIENT_ID?.trim() || '',
    spotifyClientSecret: process.env.SPOTIFY_CLIENT_SECRET?.trim() || '',
    llmApiUrl: process.env.LLM_API_URL?.trim() || '',
    llmApiKey: process.env.LLM_API_KEY?.trim() || '',
    llmModel: process.env.LLM_MODEL?.trim() || '',
  };
}
