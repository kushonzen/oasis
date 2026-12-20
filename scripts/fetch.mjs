import fs from 'node:fs';
import path from 'node:path';

/**
 * Legacy RAWG fetch helper (secured).
 *
 * SECURITY NOTICE:
 * The previously hardcoded RAWG API key has been removed from source code.
 * Rotate/revoke the old key on rawg.io, then provide a fresh key via the
 * RAWG_API_KEY environment variable (or .env file).
 *
 * For full relational DB ingestion with deduplication, retry, caching and
 * semantic enrichment, prefer: npm run sync
 */
function loadDotEnv() {
  const envPath = path.resolve('.env');
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, 'utf8');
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

loadDotEnv();

const API_KEY = process.env.RAWG_API_KEY?.trim();
if (!API_KEY) {
  console.error('RAWG_API_KEY is not set. Copy .env.example to .env and add your RAWG API key.');
  process.exit(1);
}

const BASE_URL = `https://api.rawg.io/api/games?key=${encodeURIComponent(API_KEY)}&page_size=40`;

function mapRawgToGame(game) {
  const tags = Array.isArray(game.tags) ? game.tags.map(t => t.name.toLowerCase()) : [];
  const genres = Array.isArray(game.genres) ? game.genres.map(g => g.name.toLowerCase()) : [];

  const hasSingleplayer = tags.includes('singleplayer');
  const hasMultiplayer =
    tags.includes('multiplayer') ||
    tags.includes('massively multiplayer') ||
    tags.includes('online multiplayer') ||
    genres.includes('massively multiplayer');
  const hasCoop =
    tags.includes('local co-op') ||
    tags.includes('co-op') ||
    tags.includes('online co-op') ||
    tags.includes('cooperative');

  let socialInteraction = 1;
  if (hasMultiplayer && !hasSingleplayer) socialInteraction = 3;
  else if (hasCoop) socialInteraction = 2;
  else if (hasMultiplayer) socialInteraction = 2;

  const isPausable = hasSingleplayer || socialInteraction === 1;

  let energyLevel = 3;
  if (tags.includes('relaxing') || genres.includes('puzzle') || genres.includes('casual')) energyLevel = 1;
  else if (genres.includes('action') || genres.includes('shooter') || genres.includes('fighting')) energyLevel = 5;
  else if (genres.includes('racing') || genres.includes('platformer')) energyLevel = 4;
  else if (genres.includes('rpg') || genres.includes('strategy')) energyLevel = 3;

  let narrativeFocus = 'gameplay';
  if (tags.includes('story rich') || tags.includes('visual novel') || genres.includes('rpg') || genres.includes('adventure')) {
    narrativeFocus = 'narrative';
  }

  let sessionDuration = 3;
  if (genres.includes('rpg') || tags.includes('open world')) sessionDuration = 5;
  else if (genres.includes('strategy') || genres.includes('simulation')) sessionDuration = 4;
  else if (genres.includes('casual') || genres.includes('puzzle') || tags.includes('short')) sessionDuration = 1;
  else if (genres.includes('indie')) sessionDuration = 2;

  let physicalControl = 3;
  if (genres.includes('casual') || tags.includes('point & click') || genres.includes('puzzle')) physicalControl = 1;
  else if (
    tags.includes('full controller support') ||
    tags.includes('controller support') ||
    genres.includes('racing') ||
    genres.includes('fighting') ||
    genres.includes('platformer')
  ) {
    physicalControl = 2;
  }

  return {
    id: game.id,
    name: game.name,
    background_image: game.background_image || '',
    tags,
    genres,
    clip: game.clip ? game.clip.clip : null,
    slug: game.slug,
    energyLevel,
    narrativeFocus,
    sessionDuration,
    isPausable,
    socialInteraction,
    physicalControl,
  };
}

async function fetchGames() {
  const allGames = [];
  const seenIds = new Set();
  try {
    for (let batch = 0; batch < 5; batch++) {
      const promises = [];
      for (let i = 1; i <= 5; i++) {
        const page = batch * 5 + i;
        console.log(`Fetching page ${page}...`);
        promises.push(
          fetch(`${BASE_URL}&page=${page}`).then(r => {
            if (!r.ok) throw new Error(`RAWG HTTP ${r.status} on page ${page}`);
            return r.json();
          })
        );
      }
      const results = await Promise.all(promises);

      for (const data of results) {
        if (data && Array.isArray(data.results)) {
          for (const raw of data.results) {
            if (seenIds.has(raw.id)) continue;
            seenIds.add(raw.id);
            allGames.push(mapRawgToGame(raw));
          }
        }
      }
    }

    const outputPath = path.resolve('src', 'data', 'games.json');
    fs.writeFileSync(outputPath, JSON.stringify(allGames, null, 2));
    console.log(`Successfully mapped and saved ${allGames.length} unique games to ${outputPath}`);
  } catch (error) {
    console.error('Failed to fetch games:', error);
    process.exitCode = 1;
  }
}

fetchGames();
