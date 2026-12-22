import fs from 'node:fs';
import path from 'node:path';
import { getServerConfig } from '../env.ts';
import { openOasisDatabase } from './database.ts';
import { OasisRepository } from './repository.ts';
import { enrichLegacyGame } from '../../src/core/semanticEnrichment.ts';
import type { LegacyGame } from '../../src/core/types.ts';

function runMigration() {
  const cfg = getServerConfig();
  const sourcePath = path.resolve(process.cwd(), 'src', 'data', 'games.json');
  if (!fs.existsSync(sourcePath)) {
    throw new Error(`Legacy catalog not found at ${sourcePath}`);
  }

  const rawText = fs.readFileSync(sourcePath, 'utf8');
  const legacyGames = JSON.parse(rawText) as LegacyGame[];

  // Deduplicate defensively by game ID
  const deduped = new Map<number, LegacyGame>();
  for (const g of legacyGames) {
    if (g && typeof g.id === 'number' && g.name) {
      deduped.set(g.id, g);
    }
  }

  const db = openOasisDatabase(cfg.dbPath);
  const repo = new OasisRepository(db);
  const startedAt = new Date().toISOString();

  try {
    repo.upsertDataSource({
      code: 'rawg_local_cache',
      name: 'RAWG Local Cache (games.json)',
      baseUrl: 'https://api.rawg.io/api',
      priority: 10,
      requiresAuth: true,
      rateLimitRpm: 60,
      termsNotes: 'Legacy pre-fetched catalog migrated into SQLite; refresh via RAWG_API_KEY.',
    });

    const enriched = [...deduped.values()].map(g => enrichLegacyGame(g, startedAt));
    const stats = repo.bulkUpsertGames(enriched, 'rawg_local_cache');
    const finishedAt = new Date().toISOString();

    repo.markDataSourceSynced('rawg_local_cache', finishedAt);
    repo.logIngestion({
      sourceCode: 'rawg_local_cache',
      status: 'ok',
      fetchedCount: legacyGames.length,
      insertedCount: stats.inserted,
      updatedCount: stats.updated,
      startedAt,
      finishedAt,
    });

    console.log(
      `Migration complete -> ${cfg.dbPath}: ${repo.countGames()} games total (inserted=${stats.inserted}, updated=${stats.updated}, uniqueGenres=${repo.getAllGenres().length})`
    );
  } finally {
    db.close();
  }
}

runMigration();
