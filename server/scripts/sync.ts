import { getServerConfig } from '../env.ts';
import { openOasisDatabase } from '../db/database.ts';
import { OasisRepository } from '../db/repository.ts';
import { RawgProvider } from '../ingestion/rawgProvider.ts';
import { createOptionalProviders } from '../ingestion/optionalProviders.ts';
import { runIngestionPipeline } from '../ingestion/pipeline.ts';

async function main() {
  const cfg = getServerConfig();
  const db = openOasisDatabase(cfg.dbPath);
  const repo = new OasisRepository(db);

  try {
    const providers = [
      new RawgProvider(cfg.rawgApiKey),
      ...createOptionalProviders(cfg),
    ];

    const report = await runIngestionPipeline(repo, providers, { pages: 1, pageSize: 20 });
    console.log(JSON.stringify(report, null, 2));
  } finally {
    db.close();
  }
}

main().catch(err => {
  console.error('Sync failed:', err);
  process.exit(1);
});
