import type { EnrichedGame, GameReviewSummary } from '../../src/core/types.ts';

export type ProviderStatus = 'configured' | 'unconfigured' | 'public_limited';

export interface ProviderMetadata {
  code: string;
  name: string;
  baseUrl: string;
  priority: number;
  requiresAuth: boolean;
  rateLimitRpm: number;
  termsNotes: string;
  status: ProviderStatus;
  availableFields: string[];
}

export interface IngestionBatchResult {
  sourceCode: string;
  status: 'ok' | 'partial' | 'skipped' | 'error';
  games: Partial<EnrichedGame>[];
  fetchedCount: number;
  message?: string;
  errors: string[];
}

export interface RawReviewInput {
  text: string;
  isPositive: boolean;
  source: string;
}

export interface IngestionProvider {
  readonly meta: ProviderMetadata;
  fetchGames(options?: { page?: number; pageSize?: number; updatedSince?: string }): Promise<IngestionBatchResult>;
}

export interface ReviewAnalysisResult {
  summary: GameReviewSummary | null;
}
