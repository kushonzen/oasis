import type { OasisRepository } from '../db/repository.ts';
import type { IngestionProvider, IngestionBatchResult } from './types.ts';
import { enrichLegacyGame } from '../../src/core/semanticEnrichment.ts';
import { mergeGameRecords } from './normalizer.ts';

export interface SyncReport {
  startedAt: string;
  finishedAt: string;
  providers: Array<{
    sourceCode: string;
    status: IngestionBatchResult['status'];
    fetchedCount: number;
    inserted: number;
    updated: number;
    message?: string;
    errors: string[];
  }>;
}

/**
 * Orchestrates incremental catalog updates across configured providers
 * with logging, deduplication, priority merging, and zero fake fallbacks.
 */
export async function runIngestionPipeline(
  repo: OasisRepository,
  providers: IngestionProvider[],
  options?: { pages?: number; pageSize?: number; updatedSince?: string }
): Promise<SyncReport> {
  const startedAt = new Date().toISOString();
  const report: SyncReport = {
    startedAt,
    finishedAt: startedAt,
    providers: [],
  };

  for (const provider of providers) {
    const pStart = new Date().toISOString();
    repo.upsertDataSource({
      code: provider.meta.code,
      name: provider.meta.name,
      baseUrl: provider.meta.baseUrl,
      priority: provider.meta.priority,
      requiresAuth: provider.meta.requiresAuth,
      rateLimitRpm: provider.meta.rateLimitRpm,
      termsNotes: provider.meta.termsNotes,
    });

    const pages = Math.max(1, options?.pages ?? 1);
    let fetched = 0;
    let inserted = 0;
    let updated = 0;
    let finalStatus: IngestionBatchResult['status'] = 'ok';
    let lastMsg: string | undefined;
    const allErrors: string[] = [];

    for (let page = 1; page <= pages; page++) {
      const batch = await provider.fetchGames({
        page,
        pageSize: options?.pageSize ?? 20,
        updatedSince: options?.updatedSince,
      });

      finalStatus = batch.status;
      lastMsg = batch.message;
      fetched += batch.fetchedCount;
      allErrors.push(...batch.errors);

      if (batch.status === 'skipped' || batch.status === 'error') {
        break;
      }

      const existingAll = repo.getAllEnrichedGames();
      const existingById = new Map(existingAll.map(g => [g.id, g]));

      for (const incoming of batch.games) {
        if (typeof incoming.id !== 'number' || !incoming.name || !incoming.slug) continue;
        const prev = existingById.get(incoming.id);
        const gameToSave = prev
          ? mergeGameRecords(prev, incoming, provider.meta.priority, 10)
          : {
              ...enrichLegacyGame({
                id: incoming.id,
                name: incoming.name,
                slug: incoming.slug,
                background_image: incoming.background_image ?? '',
                tags: incoming.tags ?? [],
                genres: incoming.genres ?? [],
                clip: incoming.clip ?? null,
                energyLevel: 3,
                narrativeFocus: 'gameplay',
                sessionDuration: 3,
                isPausable: true,
                socialInteraction: 1,
                physicalControl: 3,
              }),
              ...incoming,
            };

        const action = repo.upsertGame(gameToSave, provider.meta.code);
        if (action === 'inserted') inserted++;
        else updated++;
      }

      // Polite rate limiting between pages
      if (page < pages) {
        const delayMs = Math.max(250, Math.ceil(60000 / Math.max(1, provider.meta.rateLimitRpm)));
        await new Promise(r => setTimeout(r, Math.min(delayMs, 1500)));
      }
    }

    const pEnd = new Date().toISOString();
    if (finalStatus === 'ok') {
      repo.markDataSourceSynced(provider.meta.code, pEnd);
    }

    repo.logIngestion({
      sourceCode: provider.meta.code,
      status: finalStatus,
      fetchedCount: fetched,
      insertedCount: inserted,
      updatedCount: updated,
      errorMessage: allErrors.length > 0 ? allErrors.join('; ') : lastMsg ?? null,
      startedAt: pStart,
      finishedAt: pEnd,
    });

    report.providers.push({
      sourceCode: provider.meta.code,
      status: finalStatus,
      fetchedCount: fetched,
      inserted,
      updated,
      message: lastMsg,
      errors: allErrors,
    });
  }

  report.finishedAt = new Date().toISOString();
  return report;
}
