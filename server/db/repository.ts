import crypto from 'node:crypto';
import type { OasisDatabase } from './database.ts';
import type {
  EmotionalGameProfile,
  EmotionalTraitVector,
  EnrichedGame,
  GameMediaItem,
  GameMetrics,
  GamePrice,
  GameReviewSummary,
  PlatformName,
  ProvenanceMeta,
  RecommendationPipelineOutput,
  RecommendationRequest,
  SoundtrackEntry,
  SystemRequirements,
  UserFeedbackRecord,
  UserFeedbackType,
  UserPreferences,
} from '../../src/core/types.ts';

function boolToInt(val: boolean | null | undefined): number | null {
  if (val === null || val === undefined) return null;
  return val ? 1 : 0;
}

function intToBool(val: unknown): boolean | null {
  if (val === null || val === undefined) return null;
  return Number(val) === 1;
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export interface DataSourceRecord {
  code: string;
  name: string;
  baseUrl?: string | null;
  priority: number;
  requiresAuth: boolean;
  rateLimitRpm?: number | null;
  termsNotes?: string | null;
}

export class OasisRepository {
  private readonly db: OasisDatabase;
  constructor(db: OasisDatabase) {
    this.db = db;
  }

  upsertDataSource(src: DataSourceRecord): number {
    this.db.raw
      .prepare(
        `INSERT INTO data_sources (code, name, base_url, priority, requires_auth, rate_limit_rpm, terms_notes)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(code) DO UPDATE SET
           name = excluded.name,
           base_url = excluded.base_url,
           priority = excluded.priority,
           requires_auth = excluded.requires_auth,
           rate_limit_rpm = excluded.rate_limit_rpm,
           terms_notes = excluded.terms_notes`
      )
      .run(
        src.code,
        src.name,
        src.baseUrl ?? null,
        src.priority,
        src.requiresAuth ? 1 : 0,
        src.rateLimitRpm ?? null,
        src.termsNotes ?? null
      );

    const row = this.db.raw
      .prepare('SELECT id FROM data_sources WHERE code = ?')
      .get(src.code) as { id: number };
    return row.id;
  }

  markDataSourceSynced(code: string, iso: string = new Date().toISOString()): void {
    this.db.raw.prepare('UPDATE data_sources SET last_synced_at = ? WHERE code = ?').run(iso, code);
  }

  logIngestion(entry: {
    sourceCode: string;
    status: 'ok' | 'partial' | 'skipped' | 'error';
    fetchedCount: number;
    insertedCount: number;
    updatedCount: number;
    errorMessage?: string | null;
    startedAt: string;
    finishedAt: string;
  }): void {
    this.db.raw
      .prepare(
        `INSERT INTO ingestion_logs
         (source_code, status, fetched_count, inserted_count, updated_count, error_message, started_at, finished_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        entry.sourceCode,
        entry.status,
        entry.fetchedCount,
        entry.insertedCount,
        entry.updatedCount,
        entry.errorMessage ?? null,
        entry.startedAt,
        entry.finishedAt
      );
  }

  private getOrCreateLookupId(table: 'genres' | 'tags' | 'developers' | 'publishers', name: string): number {
    this.db.raw.prepare(`INSERT OR IGNORE INTO ${table} (name) VALUES (?)`).run(name);
    const row = this.db.raw.prepare(`SELECT id FROM ${table} WHERE name = ?`).get(name) as { id: number };
    return row.id;
  }

  private getOrCreatePlatformId(code: string): number {
    this.db.raw.prepare(`INSERT OR IGNORE INTO platforms (code, name) VALUES (?, ?)`).run(code, code.toUpperCase());
    const row = this.db.raw.prepare(`SELECT id FROM platforms WHERE code = ?`).get(code) as { id: number };
    return row.id;
  }

  private getOrCreateMechanicId(code: string): number {
    this.db.raw.prepare(`INSERT OR IGNORE INTO game_mechanics (code, name) VALUES (?, ?)`).run(code, code);
    const row = this.db.raw.prepare(`SELECT id FROM game_mechanics WHERE code = ?`).get(code) as { id: number };
    return row.id;
  }

  upsertGame(game: EnrichedGame, primarySourceCode: string = 'rawg_local_cache'): 'inserted' | 'updated' {
    const now = game.updatedAt ?? new Date().toISOString();
    const existing = this.db.raw.prepare('SELECT id FROM games WHERE id = ?').get(game.id) as { id: number } | undefined;
    const sourceRow = this.db.raw.prepare('SELECT id FROM data_sources WHERE code = ?').get(primarySourceCode) as
      | { id: number }
      | undefined;

    this.db.raw
      .prepare(
        `INSERT INTO games (
           id, slug, name, description, release_date, series, age_rating,
           background_image, clip_url, rating, ratings_count, metacritic,
           languages_json, settings_json, themes_json, subgenres_json,
           provenance_json, data_completeness, data_confidence, primary_source_id, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           slug = excluded.slug,
           name = excluded.name,
           description = COALESCE(excluded.description, games.description),
           release_date = COALESCE(excluded.release_date, games.release_date),
           series = COALESCE(excluded.series, games.series),
           age_rating = COALESCE(excluded.age_rating, games.age_rating),
           background_image = COALESCE(NULLIF(excluded.background_image, ''), games.background_image),
           clip_url = COALESCE(excluded.clip_url, games.clip_url),
           rating = COALESCE(excluded.rating, games.rating),
           ratings_count = COALESCE(excluded.ratings_count, games.ratings_count),
           metacritic = COALESCE(excluded.metacritic, games.metacritic),
           languages_json = excluded.languages_json,
           settings_json = excluded.settings_json,
           themes_json = excluded.themes_json,
           subgenres_json = excluded.subgenres_json,
           provenance_json = excluded.provenance_json,
           data_completeness = excluded.data_completeness,
           data_confidence = excluded.data_confidence,
           primary_source_id = COALESCE(excluded.primary_source_id, games.primary_source_id),
           updated_at = excluded.updated_at`
      )
      .run(
        game.id,
        game.slug,
        game.name,
        game.description ?? null,
        game.releaseDate ?? null,
        game.series ?? null,
        game.ageRating ?? null,
        game.background_image || null,
        game.clip ?? null,
        game.rating ?? null,
        game.ratingsCount ?? null,
        game.metacritic ?? null,
        JSON.stringify(game.languages ?? []),
        JSON.stringify(game.settings ?? []),
        JSON.stringify(game.themes ?? []),
        JSON.stringify(game.subgenres ?? []),
        JSON.stringify(game.provenance ?? {}),
        game.dataCompleteness,
        game.dataConfidence,
        sourceRow?.id ?? null,
        now
      );

    // Sync relations
    this.db.raw.prepare('DELETE FROM game_genres WHERE game_id = ?').run(game.id);
    for (const g of new Set(game.genres.map(x => x.toLowerCase().trim()).filter(Boolean))) {
      const gid = this.getOrCreateLookupId('genres', g);
      this.db.raw.prepare('INSERT OR IGNORE INTO game_genres (game_id, genre_id) VALUES (?, ?)').run(game.id, gid);
    }

    this.db.raw.prepare('DELETE FROM game_tags WHERE game_id = ?').run(game.id);
    for (const t of new Set(game.tags.map(x => x.toLowerCase().trim()).filter(Boolean))) {
      const tid = this.getOrCreateLookupId('tags', t);
      this.db.raw.prepare('INSERT OR IGNORE INTO game_tags (game_id, tag_id) VALUES (?, ?)').run(game.id, tid);
    }

    this.db.raw.prepare('DELETE FROM game_platforms WHERE game_id = ?').run(game.id);
    for (const p of new Set(game.platforms)) {
      const pid = this.getOrCreatePlatformId(p);
      this.db.raw.prepare('INSERT OR IGNORE INTO game_platforms (game_id, platform_id) VALUES (?, ?)').run(game.id, pid);
    }

    this.db.raw.prepare('DELETE FROM game_developers WHERE game_id = ?').run(game.id);
    for (const d of new Set(game.developers.map(x => x.trim()).filter(Boolean))) {
      const did = this.getOrCreateLookupId('developers', d);
      this.db.raw.prepare('INSERT OR IGNORE INTO game_developers (game_id, developer_id) VALUES (?, ?)').run(game.id, did);
    }

    this.db.raw.prepare('DELETE FROM game_publishers WHERE game_id = ?').run(game.id);
    for (const pub of new Set(game.publishers.map(x => x.trim()).filter(Boolean))) {
      const pubId = this.getOrCreateLookupId('publishers', pub);
      this.db.raw.prepare('INSERT OR IGNORE INTO game_publishers (game_id, publisher_id) VALUES (?, ?)').run(game.id, pubId);
    }

    this.db.raw.prepare('DELETE FROM game_mechanic_links WHERE game_id = ?').run(game.id);
    for (const m of new Set(game.mechanics.map(x => x.toLowerCase().trim()).filter(Boolean))) {
      const mid = this.getOrCreateMechanicId(m);
      this.db.raw
        .prepare('INSERT OR IGNORE INTO game_mechanic_links (game_id, mechanic_id, confidence) VALUES (?, ?, ?)')
        .run(game.id, mid, game.provenance?.mechanics?.confidence ?? 0.7);
    }

    // Metrics
    const m = game.metrics;
    this.db.raw
      .prepare(
        `INSERT INTO game_metrics (
           game_id, difficulty, dynamism, narrative_depth, open_world,
           freedom_of_action, linearity, replayability, session_length_minutes,
           completion_hours_main, completion_hours_full, is_pausable,
           singleplayer, multiplayer, coop, competitive, control_types_json,
           energy_level, narrative_focus, session_duration, social_interaction,
           physical_control, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(game_id) DO UPDATE SET
           difficulty = excluded.difficulty,
           dynamism = excluded.dynamism,
           narrative_depth = excluded.narrative_depth,
           open_world = excluded.open_world,
           freedom_of_action = excluded.freedom_of_action,
           linearity = excluded.linearity,
           replayability = excluded.replayability,
           session_length_minutes = excluded.session_length_minutes,
           completion_hours_main = COALESCE(excluded.completion_hours_main, game_metrics.completion_hours_main),
           completion_hours_full = COALESCE(excluded.completion_hours_full, game_metrics.completion_hours_full),
           is_pausable = excluded.is_pausable,
           singleplayer = excluded.singleplayer,
           multiplayer = excluded.multiplayer,
           coop = excluded.coop,
           competitive = excluded.competitive,
           control_types_json = excluded.control_types_json,
           energy_level = excluded.energy_level,
           narrative_focus = excluded.narrative_focus,
           session_duration = excluded.session_duration,
           social_interaction = excluded.social_interaction,
           physical_control = excluded.physical_control,
           updated_at = excluded.updated_at`
      )
      .run(
        game.id,
        m.difficulty,
        m.dynamism,
        m.narrativeDepth,
        boolToInt(m.openWorld),
        m.freedomOfAction,
        m.linearity,
        m.replayability,
        m.sessionLengthMinutes,
        m.completionHoursMain,
        m.completionHoursFull,
        boolToInt(m.isPausable),
        boolToInt(m.singleplayer),
        boolToInt(m.multiplayer),
        boolToInt(m.coop),
        boolToInt(m.competitive),
        JSON.stringify(m.controlTypes ?? []),
        m.energyLevel,
        m.narrativeFocus,
        m.sessionDuration,
        m.socialInteraction,
        m.physicalControl,
        now
      );

    // Emotional profile
    const ep = game.emotionalProfile;
    const t = ep.traits;
    const coreKeys = new Set([
      'relaxing', 'dynamism', 'tension', 'emotionalIntensity', 'atmospheric',
      'coziness', 'darkness', 'humor', 'nostalgia', 'senseOfAdventure',
      'immersion', 'intellectualLoad', 'concentrationRequired', 'competitiveStress',
      'emotionalWeight', 'frustration', 'senseOfAchievement', 'creativeFreedom',
      'socialEngagement', 'explorationFreedom',
    ]);
    const extraTraits: Record<string, number> = {};
    for (const [k, v] of Object.entries(t)) {
      if (!coreKeys.has(k) && typeof v === 'number') extraTraits[k] = v;
    }

    this.db.raw
      .prepare(
        `INSERT INTO emotional_game_profiles (
           game_id, relaxing, dynamism, tension, emotional_intensity, atmospheric,
           coziness, darkness, humor, nostalgia, sense_of_adventure, immersion,
           intellectual_load, concentration_required, competitive_stress,
           emotional_weight, frustration, sense_of_achievement, creative_freedom,
           social_engagement, exploration_freedom, extra_traits_json,
           provenance_json, overall_confidence, model_version, processed_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(game_id) DO UPDATE SET
           relaxing = excluded.relaxing, dynamism = excluded.dynamism,
           tension = excluded.tension, emotional_intensity = excluded.emotional_intensity,
           atmospheric = excluded.atmospheric, coziness = excluded.coziness,
           darkness = excluded.darkness, humor = excluded.humor,
           nostalgia = excluded.nostalgia, sense_of_adventure = excluded.sense_of_adventure,
           immersion = excluded.immersion, intellectual_load = excluded.intellectual_load,
           concentration_required = excluded.concentration_required,
           competitive_stress = excluded.competitive_stress,
           emotional_weight = excluded.emotional_weight, frustration = excluded.frustration,
           sense_of_achievement = excluded.sense_of_achievement,
           creative_freedom = excluded.creative_freedom,
           social_engagement = excluded.social_engagement,
           exploration_freedom = excluded.exploration_freedom,
           extra_traits_json = excluded.extra_traits_json,
           provenance_json = excluded.provenance_json,
           overall_confidence = excluded.overall_confidence,
           model_version = excluded.model_version,
           processed_at = excluded.processed_at`
      )
      .run(
        game.id,
        t.relaxing ?? null,
        t.dynamism ?? null,
        t.tension ?? null,
        t.emotionalIntensity ?? null,
        t.atmospheric ?? null,
        t.coziness ?? null,
        t.darkness ?? null,
        t.humor ?? null,
        t.nostalgia ?? null,
        t.senseOfAdventure ?? null,
        t.immersion ?? null,
        t.intellectualLoad ?? null,
        t.concentrationRequired ?? null,
        t.competitiveStress ?? null,
        t.emotionalWeight ?? null,
        t.frustration ?? null,
        t.senseOfAchievement ?? null,
        t.creativeFreedom ?? null,
        t.socialEngagement ?? null,
        t.explorationFreedom ?? null,
        JSON.stringify(extraTraits),
        JSON.stringify(ep.provenance ?? {}),
        ep.overallConfidence,
        ep.modelVersion,
        ep.processedAt
      );

    // Media
    for (const item of game.media ?? []) {
      this.db.raw
        .prepare(
          `INSERT OR IGNORE INTO game_media (game_id, media_type, url, thumbnail_url, caption, source_code)
           VALUES (?, ?, ?, ?, ?, ?)`
        )
        .run(game.id, item.type, item.url, item.thumbnailUrl ?? null, item.caption ?? null, item.source);
    }

    // System requirements
    for (const req of game.systemRequirements ?? []) {
      this.db.raw
        .prepare(
          `INSERT INTO system_requirements (game_id, platform_code, tier, os, cpu, ram_gb, gpu, storage_gb, raw_text)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(game_id, platform_code, tier) DO UPDATE SET
             os = COALESCE(excluded.os, system_requirements.os),
             cpu = COALESCE(excluded.cpu, system_requirements.cpu),
             ram_gb = COALESCE(excluded.ram_gb, system_requirements.ram_gb),
             gpu = COALESCE(excluded.gpu, system_requirements.gpu),
             storage_gb = COALESCE(excluded.storage_gb, system_requirements.storage_gb),
             raw_text = COALESCE(excluded.raw_text, system_requirements.raw_text)`
        )
        .run(
          game.id,
          req.platform,
          req.tier,
          req.os ?? null,
          req.cpu ?? null,
          req.ramGb ?? null,
          req.gpu ?? null,
          req.storageGb ?? null,
          req.rawText ?? null
        );
    }

    // Prices
    for (const p of game.prices ?? []) {
      this.db.raw
        .prepare(
          `INSERT INTO game_prices (game_id, store, url, currency, amount, discount_percent, is_free, region, monetization, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(game_id, store, region) DO UPDATE SET
             url = excluded.url, currency = excluded.currency, amount = excluded.amount,
             discount_percent = excluded.discount_percent, is_free = excluded.is_free,
             monetization = excluded.monetization, updated_at = excluded.updated_at`
        )
        .run(
          game.id,
          p.store,
          p.url,
          p.currency,
          p.amount,
          p.discountPercent,
          p.isFree ? 1 : 0,
          p.region,
          p.monetization,
          p.updatedAt
        );
    }

    // Soundtracks
    for (const s of game.soundtracks ?? []) {
      this.db.raw
        .prepare(
          `INSERT OR IGNORE INTO soundtracks (game_id, title, platform, url, artist, preview_url, source_code)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(game.id, s.title, s.platform, s.url, s.artist ?? null, s.previewUrl ?? null, s.source);
    }

    // Review summary
    if (game.reviewSummary) {
      const r = game.reviewSummary;
      this.db.raw
        .prepare(
          `INSERT INTO game_review_summaries (
             game_id, total_reviews, positive_ratio, contradiction_index, reliability_score,
             aspects_json, strengths_json, weaknesses_json, is_auto_generated, source_code, updated_at
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(game_id) DO UPDATE SET
             total_reviews = excluded.total_reviews,
             positive_ratio = excluded.positive_ratio,
             contradiction_index = excluded.contradiction_index,
             reliability_score = excluded.reliability_score,
             aspects_json = excluded.aspects_json,
             strengths_json = excluded.strengths_json,
             weaknesses_json = excluded.weaknesses_json,
             is_auto_generated = excluded.is_auto_generated,
             source_code = excluded.source_code,
             updated_at = excluded.updated_at`
        )
        .run(
          game.id,
          r.totalReviews,
          r.positiveRatio,
          r.contradictionIndex,
          r.reliabilityScore,
          JSON.stringify(r.aspects),
          JSON.stringify(r.strengths),
          JSON.stringify(r.weaknesses),
          r.isAutoGeneratedSummary ? 1 : 0,
          r.source,
          r.updatedAt
        );
    }

    return existing ? 'updated' : 'inserted';
  }

  bulkUpsertGames(games: EnrichedGame[], primarySourceCode: string = 'rawg_local_cache'): { inserted: number; updated: number } {
    let inserted = 0;
    let updated = 0;
    this.db.raw.exec('BEGIN IMMEDIATE;');
    try {
      for (const game of games) {
        const res = this.upsertGame(game, primarySourceCode);
        if (res === 'inserted') inserted++;
        else updated++;
      }
      this.db.raw.exec('COMMIT;');
    } catch (err) {
      this.db.raw.exec('ROLLBACK;');
      throw err;
    }
    return { inserted, updated };
  }

  countGames(): number {
    const row = this.db.raw.prepare('SELECT COUNT(*) as cnt FROM games').get() as { cnt: number };
    return row.cnt;
  }

  getAllGenres(): string[] {
    const rows = this.db.raw.prepare('SELECT name FROM genres ORDER BY name ASC').all() as Array<{ name: string }>;
    return rows.map(r => r.name);
  }

  getAllEnrichedGames(filter?: {
    search?: string;
    genre?: string;
    pausableOnly?: boolean;
    limit?: number;
    offset?: number;
  }): EnrichedGame[] {
    const clauses: string[] = [];
    const params: (string | number)[] = [];

    if (filter?.search && filter.search.trim()) {
      clauses.push('LOWER(g.name) LIKE ?');
      params.push(`%${filter.search.trim().toLowerCase()}%`);
    }
    if (filter?.genre && filter.genre.trim()) {
      clauses.push(
        'EXISTS (SELECT 1 FROM game_genres gg JOIN genres gn ON gn.id = gg.genre_id WHERE gg.game_id = g.id AND LOWER(gn.name) = ?)'
      );
      params.push(filter.genre.trim().toLowerCase());
    }
    if (filter?.pausableOnly) {
      clauses.push('gm.is_pausable = 1');
    }

    const where = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
    const limitClause =
      typeof filter?.limit === 'number'
        ? `LIMIT ${Math.max(1, Math.min(2000, Math.floor(filter.limit)))} OFFSET ${Math.max(0, Math.floor(filter.offset ?? 0))}`
        : '';

    const gameRows = this.db.raw
      .prepare(
        `SELECT g.*, gm.difficulty, gm.dynamism AS m_dynamism, gm.narrative_depth, gm.open_world,
                gm.freedom_of_action, gm.linearity, gm.replayability, gm.session_length_minutes,
                gm.completion_hours_main, gm.completion_hours_full, gm.is_pausable,
                gm.singleplayer, gm.multiplayer, gm.coop, gm.competitive, gm.control_types_json,
                gm.energy_level, gm.narrative_focus, gm.session_duration, gm.social_interaction,
                gm.physical_control,
                ep.relaxing, ep.dynamism AS e_dynamism, ep.tension, ep.emotional_intensity,
                ep.atmospheric, ep.coziness, ep.darkness, ep.humor, ep.nostalgia,
                ep.sense_of_adventure, ep.immersion, ep.intellectual_load, ep.concentration_required,
                ep.competitive_stress, ep.emotional_weight, ep.frustration, ep.sense_of_achievement,
                ep.creative_freedom, ep.social_engagement, ep.exploration_freedom,
                ep.extra_traits_json, ep.provenance_json AS ep_provenance_json,
                ep.overall_confidence, ep.model_version, ep.processed_at
         FROM games g
         LEFT JOIN game_metrics gm ON gm.game_id = g.id
         LEFT JOIN emotional_game_profiles ep ON ep.game_id = g.id
         ${where}
         ORDER BY g.id ASC
         ${limitClause}`
      )
      .all(...params) as Array<Record<string, unknown>>;

    if (gameRows.length === 0) return [];

    // Batch-load lookup relations cleanly in a few queries
    const groupMap = (sql: string, keyCol: string, valCol: string): Map<number, string[]> => {
      const m = new Map<number, string[]>();
      const rows = this.db.raw.prepare(sql).all() as Array<Record<string, unknown>>;
      for (const r of rows) {
        const id = Number(r[keyCol]);
        const val = String(r[valCol]);
        let arr = m.get(id);
        if (!arr) {
          arr = [];
          m.set(id, arr);
        }
        arr.push(val);
      }
      return m;
    };

    const genresMap = groupMap(
      'SELECT gg.game_id, gn.name FROM game_genres gg JOIN genres gn ON gn.id = gg.genre_id',
      'game_id',
      'name'
    );
    const tagsMap = groupMap(
      'SELECT gt.game_id, tg.name FROM game_tags gt JOIN tags tg ON tg.id = gt.tag_id',
      'game_id',
      'name'
    );
    const platformsMap = groupMap(
      'SELECT gp.game_id, p.code FROM game_platforms gp JOIN platforms p ON p.id = gp.platform_id',
      'game_id',
      'code'
    );
    const devsMap = groupMap(
      'SELECT gd.game_id, d.name FROM game_developers gd JOIN developers d ON d.id = gd.developer_id',
      'game_id',
      'name'
    );
    const pubsMap = groupMap(
      'SELECT gp.game_id, p.name FROM game_publishers gp JOIN publishers p ON p.id = gp.publisher_id',
      'game_id',
      'name'
    );
    const mechMap = groupMap(
      'SELECT gm.game_id, m.code FROM game_mechanic_links gm JOIN game_mechanics m ON m.id = gm.mechanic_id',
      'game_id',
      'code'
    );

    const mediaMap = new Map<number, GameMediaItem[]>();
    for (const r of this.db.raw.prepare('SELECT * FROM game_media').all() as Array<Record<string, unknown>>) {
      const id = Number(r.game_id);
      const list = mediaMap.get(id) ?? [];
      list.push({
        type: r.media_type as GameMediaItem['type'],
        url: String(r.url),
        thumbnailUrl: (r.thumbnail_url as string) ?? null,
        caption: (r.caption as string) ?? null,
        source: String(r.source_code),
      });
      mediaMap.set(id, list);
    }

    const reqMap = new Map<number, SystemRequirements[]>();
    for (const r of this.db.raw.prepare('SELECT * FROM system_requirements').all() as Array<Record<string, unknown>>) {
      const id = Number(r.game_id);
      const list = reqMap.get(id) ?? [];
      list.push({
        platform: r.platform_code as PlatformName,
        tier: r.tier as 'minimum' | 'recommended',
        os: (r.os as string) ?? null,
        cpu: (r.cpu as string) ?? null,
        ramGb: r.ram_gb !== null ? Number(r.ram_gb) : null,
        gpu: (r.gpu as string) ?? null,
        storageGb: r.storage_gb !== null ? Number(r.storage_gb) : null,
        rawText: (r.raw_text as string) ?? null,
      });
      reqMap.set(id, list);
    }

    const priceMap = new Map<number, GamePrice[]>();
    for (const r of this.db.raw.prepare('SELECT * FROM game_prices').all() as Array<Record<string, unknown>>) {
      const id = Number(r.game_id);
      const list = priceMap.get(id) ?? [];
      list.push({
        store: String(r.store),
        url: String(r.url),
        currency: String(r.currency),
        amount: r.amount !== null ? Number(r.amount) : null,
        discountPercent: r.discount_percent !== null ? Number(r.discount_percent) : null,
        isFree: Number(r.is_free) === 1,
        region: String(r.region),
        monetization: r.monetization as GamePrice['monetization'],
        updatedAt: String(r.updated_at),
      });
      priceMap.set(id, list);
    }

    const soundtrackMap = new Map<number, SoundtrackEntry[]>();
    for (const r of this.db.raw.prepare('SELECT * FROM soundtracks').all() as Array<Record<string, unknown>>) {
      const id = Number(r.game_id);
      const list = soundtrackMap.get(id) ?? [];
      list.push({
        title: String(r.title),
        platform: String(r.platform),
        url: String(r.url),
        artist: (r.artist as string) ?? null,
        previewUrl: (r.preview_url as string) ?? null,
        source: String(r.source_code),
      });
      soundtrackMap.set(id, list);
    }

    const reviewMap = new Map<number, GameReviewSummary>();
    for (const r of this.db.raw.prepare('SELECT * FROM game_review_summaries').all() as Array<Record<string, unknown>>) {
      const id = Number(r.game_id);
      reviewMap.set(id, {
        totalReviews: Number(r.total_reviews),
        positiveRatio: r.positive_ratio !== null ? Number(r.positive_ratio) : null,
        contradictionIndex: r.contradiction_index !== null ? Number(r.contradiction_index) : null,
        reliabilityScore: Number(r.reliability_score),
        aspects: safeJsonParse(r.aspects_json, {}),
        strengths: safeJsonParse(r.strengths_json, []),
        weaknesses: safeJsonParse(r.weaknesses_json, []),
        isAutoGeneratedSummary: Number(r.is_auto_generated) === 1,
        source: String(r.source_code),
        updatedAt: String(r.updated_at),
      });
    }

    return gameRows.map(row => {
      const id = Number(row.id);
      const extraTraits = safeJsonParse<Record<string, number>>(row.extra_traits_json, {});
      const traits: EmotionalTraitVector = {
        ...extraTraits,
        relaxing: row.relaxing !== null && row.relaxing !== undefined ? Number(row.relaxing) : undefined,
        dynamism: row.e_dynamism !== null && row.e_dynamism !== undefined ? Number(row.e_dynamism) : undefined,
        tension: row.tension !== null && row.tension !== undefined ? Number(row.tension) : undefined,
        emotionalIntensity: row.emotional_intensity !== null && row.emotional_intensity !== undefined ? Number(row.emotional_intensity) : undefined,
        atmospheric: row.atmospheric !== null && row.atmospheric !== undefined ? Number(row.atmospheric) : undefined,
        coziness: row.coziness !== null && row.coziness !== undefined ? Number(row.coziness) : undefined,
        darkness: row.darkness !== null && row.darkness !== undefined ? Number(row.darkness) : undefined,
        humor: row.humor !== null && row.humor !== undefined ? Number(row.humor) : undefined,
        nostalgia: row.nostalgia !== null && row.nostalgia !== undefined ? Number(row.nostalgia) : undefined,
        senseOfAdventure: row.sense_of_adventure !== null && row.sense_of_adventure !== undefined ? Number(row.sense_of_adventure) : undefined,
        immersion: row.immersion !== null && row.immersion !== undefined ? Number(row.immersion) : undefined,
        intellectualLoad: row.intellectual_load !== null && row.intellectual_load !== undefined ? Number(row.intellectual_load) : undefined,
        concentrationRequired: row.concentration_required !== null && row.concentration_required !== undefined ? Number(row.concentration_required) : undefined,
        competitiveStress: row.competitive_stress !== null && row.competitive_stress !== undefined ? Number(row.competitive_stress) : undefined,
        emotionalWeight: row.emotional_weight !== null && row.emotional_weight !== undefined ? Number(row.emotional_weight) : undefined,
        frustration: row.frustration !== null && row.frustration !== undefined ? Number(row.frustration) : undefined,
        senseOfAchievement: row.sense_of_achievement !== null && row.sense_of_achievement !== undefined ? Number(row.sense_of_achievement) : undefined,
        creativeFreedom: row.creative_freedom !== null && row.creative_freedom !== undefined ? Number(row.creative_freedom) : undefined,
        socialEngagement: row.social_engagement !== null && row.social_engagement !== undefined ? Number(row.social_engagement) : undefined,
        explorationFreedom: row.exploration_freedom !== null && row.exploration_freedom !== undefined ? Number(row.exploration_freedom) : undefined,
      };

      const emotionalProfile: EmotionalGameProfile = {
        traits,
        provenance: safeJsonParse<Record<string, ProvenanceMeta>>(row.ep_provenance_json, {}),
        overallConfidence: Number(row.overall_confidence ?? 0),
        modelVersion: String(row.model_version ?? 'unknown'),
        processedAt: String(row.processed_at ?? row.updated_at),
      };

      const metrics: GameMetrics = {
        difficulty: row.difficulty !== null && row.difficulty !== undefined ? Number(row.difficulty) : null,
        dynamism: row.m_dynamism !== null && row.m_dynamism !== undefined ? Number(row.m_dynamism) : null,
        narrativeDepth: row.narrative_depth !== null && row.narrative_depth !== undefined ? Number(row.narrative_depth) : null,
        openWorld: intToBool(row.open_world),
        freedomOfAction: row.freedom_of_action !== null && row.freedom_of_action !== undefined ? Number(row.freedom_of_action) : null,
        linearity: row.linearity !== null && row.linearity !== undefined ? Number(row.linearity) : null,
        replayability: row.replayability !== null && row.replayability !== undefined ? Number(row.replayability) : null,
        sessionLengthMinutes: row.session_length_minutes !== null && row.session_length_minutes !== undefined ? Number(row.session_length_minutes) : null,
        completionHoursMain: row.completion_hours_main !== null && row.completion_hours_main !== undefined ? Number(row.completion_hours_main) : null,
        completionHoursFull: row.completion_hours_full !== null && row.completion_hours_full !== undefined ? Number(row.completion_hours_full) : null,
        isPausable: intToBool(row.is_pausable),
        singleplayer: intToBool(row.singleplayer),
        multiplayer: intToBool(row.multiplayer),
        coop: intToBool(row.coop),
        competitive: intToBool(row.competitive),
        controlTypes: safeJsonParse(row.control_types_json, []),
        energyLevel: Number(row.energy_level ?? 3),
        narrativeFocus: (row.narrative_focus as 'narrative' | 'gameplay') ?? 'gameplay',
        sessionDuration: Number(row.session_duration ?? 3),
        socialInteraction: Number(row.social_interaction ?? 1),
        physicalControl: Number(row.physical_control ?? 3),
      };

      return {
        id,
        slug: String(row.slug),
        name: String(row.name),
        description: (row.description as string) ?? null,
        releaseDate: (row.release_date as string) ?? null,
        series: (row.series as string) ?? null,
        ageRating: (row.age_rating as string) ?? null,
        background_image: String(row.background_image ?? ''),
        clip: (row.clip_url as string) ?? null,
        rating: row.rating !== null && row.rating !== undefined ? Number(row.rating) : null,
        ratingsCount: row.ratings_count !== null && row.ratings_count !== undefined ? Number(row.ratings_count) : null,
        metacritic: row.metacritic !== null && row.metacritic !== undefined ? Number(row.metacritic) : null,
        tags: tagsMap.get(id) ?? [],
        genres: genresMap.get(id) ?? [],
        platforms: (platformsMap.get(id) ?? []) as PlatformName[],
        developers: devsMap.get(id) ?? [],
        publishers: pubsMap.get(id) ?? [],
        mechanics: mechMap.get(id) ?? [],
        settings: safeJsonParse(row.settings_json, []),
        themes: safeJsonParse(row.themes_json, []),
        subgenres: safeJsonParse(row.subgenres_json, []),
        languages: safeJsonParse(row.languages_json, []),
        media: mediaMap.get(id) ?? [],
        systemRequirements: reqMap.get(id) ?? [],
        prices: priceMap.get(id) ?? [],
        soundtracks: soundtrackMap.get(id) ?? [],
        reviewSummary: reviewMap.get(id) ?? null,
        metrics,
        emotionalProfile,
        provenance: safeJsonParse(row.provenance_json, {}),
        dataCompleteness: Number(row.data_completeness ?? 0),
        dataConfidence: Number(row.data_confidence ?? 0),
        energyLevel: metrics.energyLevel,
        narrativeFocus: metrics.narrativeFocus,
        sessionDuration: metrics.sessionDuration,
        isPausable: metrics.isPausable ?? true,
        socialInteraction: metrics.socialInteraction,
        physicalControl: metrics.physicalControl,
        updatedAt: String(row.updated_at),
      };
    });
  }

  getGameById(id: number): EnrichedGame | null {
    const games = this.getAllEnrichedGames();
    return games.find(g => g.id === id) ?? null;
  }

  // --- Users, Preferences, Hardware, Favorites, Sessions, Feedback ---

  ensureUser(userId: string, isAnonymous: boolean = true): void {
    const now = new Date().toISOString();
    this.db.raw
      .prepare(
        `INSERT OR IGNORE INTO users (id, is_anonymous, created_at, updated_at)
         VALUES (?, ?, ?, ?)`
      )
      .run(userId, isAnonymous ? 1 : 0, now, now);
  }

  saveUserPreferences(userId: string, prefs: UserPreferences): void {
    const now = new Date().toISOString();
    this.ensureUser(userId, true);

    this.db.raw
      .prepare(
        `INSERT INTO user_preferences (
           user_id, favorite_genres_json, disliked_genres_json, preferred_mechanics_json,
           favorite_settings_json, platforms_json, preferred_languages_json,
           preferred_difficulty, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET
           favorite_genres_json = excluded.favorite_genres_json,
           disliked_genres_json = excluded.disliked_genres_json,
           preferred_mechanics_json = excluded.preferred_mechanics_json,
           favorite_settings_json = excluded.favorite_settings_json,
           platforms_json = excluded.platforms_json,
           preferred_languages_json = excluded.preferred_languages_json,
           preferred_difficulty = excluded.preferred_difficulty,
           updated_at = excluded.updated_at`
      )
      .run(
        userId,
        JSON.stringify(prefs.favoriteGenres),
        JSON.stringify(prefs.dislikedGenres),
        JSON.stringify(prefs.preferredMechanics),
        JSON.stringify(prefs.favoriteSettings),
        JSON.stringify(prefs.platforms),
        JSON.stringify(prefs.preferredLanguages),
        prefs.preferredDifficulty,
        now
      );

    if (prefs.pcSpecs) {
      this.db.raw
        .prepare(
          `INSERT INTO user_hardware (user_id, os, cpu_name, gpu_name, gpu_tier, ram_gb, storage_gb, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(user_id) DO UPDATE SET
             os = excluded.os, cpu_name = excluded.cpu_name, gpu_name = excluded.gpu_name,
             gpu_tier = excluded.gpu_tier, ram_gb = excluded.ram_gb, storage_gb = excluded.storage_gb,
             updated_at = excluded.updated_at`
        )
        .run(
          userId,
          prefs.pcSpecs.os ?? null,
          prefs.pcSpecs.cpuName ?? null,
          prefs.pcSpecs.gpuName ?? null,
          prefs.pcSpecs.gpuTier ?? null,
          prefs.pcSpecs.ramGb ?? null,
          prefs.pcSpecs.storageGb ?? null,
          now
        );
    }

    this.db.raw.prepare('DELETE FROM favorite_games WHERE user_id = ?').run(userId);
    for (const gameId of new Set(prefs.favoriteGameIds)) {
      this.db.raw
        .prepare('INSERT OR IGNORE INTO favorite_games (user_id, game_id, created_at) VALUES (?, ?, ?)')
        .run(userId, gameId, now);
    }
  }

  saveRecommendationSession(
    request: RecommendationRequest,
    output: RecommendationPipelineOutput,
    userId?: string | null
  ): string {
    const sessionId = crypto.randomUUID();
    if (userId) this.ensureUser(userId, true);

    this.db.raw
      .prepare(
        `INSERT INTO recommendation_sessions (
           id, user_id, atmosphere, context_json, weights_json, constraints_json,
           target_emotion_json, algorithm_version, total_candidates,
           excluded_count, below_threshold_count, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        sessionId,
        userId ?? null,
        request.context.atmosphere,
        JSON.stringify(request.context),
        JSON.stringify(request.weights ?? {}),
        JSON.stringify(request.hardConstraints ?? {}),
        JSON.stringify(output.targetEmotionalProfile),
        output.algorithmVersion,
        output.totalCandidates,
        output.excludedCount,
        output.belowThresholdCount,
        output.computedAt
      );

    output.results.forEach((res, idx) => {
      this.db.raw
        .prepare(
          `INSERT INTO recommendation_results (
             session_id, game_id, rank_position, match_score, raw_distance, final_distance,
             uncertainty_penalty, context_adjustment, group_scores_json,
             contributions_json, explanation_json
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          sessionId,
          res.game.id,
          idx + 1,
          res.matchScore,
          res.rawDistance,
          res.finalDistance,
          res.uncertaintyPenalty,
          res.contextAdjustment,
          JSON.stringify(res.groupScores),
          JSON.stringify(res.contributions),
          JSON.stringify(res.explanation)
        );
    });

    return sessionId;
  }

  saveFeedback(record: {
    userId?: string | null;
    sessionId?: string | null;
    gameId: number;
    feedbackType: UserFeedbackType;
    note?: string | null;
  }): UserFeedbackRecord {
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    if (record.userId) this.ensureUser(record.userId, true);

    this.db.raw
      .prepare(
        `INSERT INTO user_feedback (id, user_id, session_id, game_id, feedback_type, note, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        id,
        record.userId ?? null,
        record.sessionId ?? null,
        record.gameId,
        record.feedbackType,
        record.note ?? null,
        now
      );

    return {
      id,
      userId: record.userId ?? null,
      sessionId: record.sessionId ?? null,
      gameId: record.gameId,
      feedbackType: record.feedbackType,
      note: record.note ?? null,
      createdAt: now,
    };
  }

  getFeedbackByUser(userId: string): UserFeedbackRecord[] {
    const rows = this.db.raw
      .prepare('SELECT * FROM user_feedback WHERE user_id = ? ORDER BY created_at DESC')
      .all(userId) as Array<Record<string, unknown>>;
    return rows.map(r => ({
      id: String(r.id),
      userId: (r.user_id as string) ?? null,
      sessionId: (r.session_id as string) ?? null,
      gameId: Number(r.game_id),
      feedbackType: r.feedback_type as UserFeedbackType,
      note: (r.note as string) ?? null,
      createdAt: String(r.created_at),
    }));
  }

  /**
   * Privacy compliance (Section 18): permanently deletes user's history,
   * preferences, hardware, favorites, feedback, and sessions.
   */
  deleteUserHistory(userId: string): { deletedSessions: number; deletedFeedback: number } {
    const sessions = this.db.raw
      .prepare('DELETE FROM recommendation_sessions WHERE user_id = ?')
      .run(userId);
    const feedback = this.db.raw
      .prepare('DELETE FROM user_feedback WHERE user_id = ?')
      .run(userId);
    this.db.raw.prepare('DELETE FROM users WHERE id = ?').run(userId);
    return {
      deletedSessions: Number(sessions.changes ?? 0),
      deletedFeedback: Number(feedback.changes ?? 0),
    };
  }
}
