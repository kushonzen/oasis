import { getServerConfig } from '../env.ts';
import { openOasisDatabase } from '../db/database.ts';
import { OasisRepository } from '../db/repository.ts';
import { RawgProvider } from '../ingestion/rawgProvider.ts';
import { mergeGameRecords } from '../ingestion/normalizer.ts';

function parseLimit(): number {
  const arg = process.argv.find(a => a.startsWith('--limit='));
  if (!arg) return 25;
  const n = Number(arg.split('=')[1]);
  return Number.isFinite(n) && n > 0 ? Math.min(1000, Math.floor(n)) : 25;
}

async function main() {
  const cfg = getServerConfig();
  if (!cfg.rawgApiKey) {
    console.error('RAWG_API_KEY is not set in .env');
    process.exit(1);
  }

  const limit = parseLimit();
  const db = openOasisDatabase(cfg.dbPath);
  const repo = new OasisRepository(db);
  const provider = new RawgProvider(cfg.rawgApiKey);
  const startedAt = new Date().toISOString();

  try {
    repo.upsertDataSource({
      code: provider.meta.code,
      name: provider.meta.name,
      baseUrl: provider.meta.baseUrl,
      priority: provider.meta.priority,
      requiresAuth: true,
      rateLimitRpm: provider.meta.rateLimitRpm,
      termsNotes: provider.meta.termsNotes,
    });

    const allGames = repo.getAllEnrichedGames();
    // Incremental & resumable: only enrich games missing a real description
    const pending = allGames.filter(g => !g.description || g.description.trim().length < 20).slice(0, limit);

    console.log(`Enriching ${pending.length} games from RAWG (out of ${allGames.length} total, limit=${limit})...`);

    let updated = 0;
    let errors = 0;
    for (const game of pending) {
      try {
        const detail = await provider.fetchGameDetails(game.id);
        if (!detail) {
          errors++;
          continue;
        }
        const merged = mergeGameRecords(game, detail, provider.meta.priority, 10);
        if (detail.emotionalProfile) {
          merged.emotionalProfile = detail.emotionalProfile;
          merged.dataConfidence = Math.round(
            (detail.emotionalProfile.overallConfidence * 0.65 + merged.dataCompleteness * 0.35) * 1000
          ) / 1000;
        }
        repo.upsertGame(merged, 'rawg');
        updated++;
        console.log(
          `[${updated}/${pending.length}] ${merged.name} | completeness=${Math.round(merged.dataCompleteness * 100)}% | devs=${merged.developers.length} | reqs=${merged.systemRequirements.length} | clip=${merged.clip ? 'yes' : 'no'}`
        );
      } catch (err) {
        errors++;
        console.error(`Failed game ${game.id} (${game.name}):`, err instanceof Error ? err.message : err);
      }

      // Polite rate limiting
      await new Promise(r => setTimeout(r, 220));
    }

    const finishedAt = new Date().toISOString();
    repo.markDataSourceSynced('rawg', finishedAt);
    repo.logIngestion({
      sourceCode: 'rawg',
      status: errors === 0 ? 'ok' : updated > 0 ? 'partial' : 'error',
      fetchedCount: pending.length,
      insertedCount: 0,
      updatedCount: updated,
      errorMessage: errors > 0 ? `${errors} games failed to fetch` : null,
      startedAt,
      finishedAt,
    });

    console.log(`Done! Enriched ${updated} games (errors=${errors}). Re-run npm run enrich:rawg -- --limit=50 to continue.`);
  } finally {
    db.close();
  }
}

main().catch(err => {
  console.error('Enrichment failed:', err);
  process.exit(1);
});
