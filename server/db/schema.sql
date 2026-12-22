-- OASIS Relational Database Schema (SQLite via Node.js node:sqlite)
-- Normalized schema separating raw metadata, enriched attributes,
-- emotional profiles, user context, recommendations, and feedback.
-- Contains all 22 core domain entities required by the specification.

PRAGMA foreign_keys = ON;

-- 1. DataSource
CREATE TABLE IF NOT EXISTS data_sources (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  base_url TEXT,
  priority INTEGER NOT NULL DEFAULT 10,
  requires_auth INTEGER NOT NULL DEFAULT 0 CHECK (requires_auth IN (0, 1)),
  rate_limit_rpm INTEGER,
  terms_notes TEXT,
  last_synced_at TEXT
);

-- 2. Game (core metadata)
CREATE TABLE IF NOT EXISTS games (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  release_date TEXT,
  series TEXT,
  age_rating TEXT,
  background_image TEXT,
  clip_url TEXT,
  rating REAL CHECK (rating IS NULL OR (rating >= 0 AND rating <= 5)),
  ratings_count INTEGER CHECK (ratings_count IS NULL OR ratings_count >= 0),
  metacritic INTEGER CHECK (metacritic IS NULL OR (metacritic >= 0 AND metacritic <= 100)),
  languages_json TEXT NOT NULL DEFAULT '[]',
  settings_json TEXT NOT NULL DEFAULT '[]',
  themes_json TEXT NOT NULL DEFAULT '[]',
  subgenres_json TEXT NOT NULL DEFAULT '[]',
  provenance_json TEXT NOT NULL DEFAULT '{}',
  data_completeness REAL NOT NULL DEFAULT 0 CHECK (data_completeness >= 0 AND data_completeness <= 1),
  data_confidence REAL NOT NULL DEFAULT 0 CHECK (data_confidence >= 0 AND data_confidence <= 1),
  primary_source_id INTEGER REFERENCES data_sources(id) ON DELETE SET NULL,
  external_ids_json TEXT NOT NULL DEFAULT '{}',
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_games_name ON games(name);
CREATE INDEX IF NOT EXISTS idx_games_completeness ON games(data_completeness DESC);
CREATE INDEX IF NOT EXISTS idx_games_updated ON games(updated_at);

-- 3. Genre
CREATE TABLE IF NOT EXISTS genres (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS game_genres (
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  genre_id INTEGER NOT NULL REFERENCES genres(id) ON DELETE CASCADE,
  PRIMARY KEY (game_id, genre_id)
);

-- 4. Tag
CREATE TABLE IF NOT EXISTS tags (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS game_tags (
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  tag_id INTEGER NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  PRIMARY KEY (game_id, tag_id)
);

-- 5. Platform
CREATE TABLE IF NOT EXISTS platforms (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS game_platforms (
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  platform_id INTEGER NOT NULL REFERENCES platforms(id) ON DELETE CASCADE,
  PRIMARY KEY (game_id, platform_id)
);

-- 6. Developer
CREATE TABLE IF NOT EXISTS developers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS game_developers (
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  developer_id INTEGER NOT NULL REFERENCES developers(id) ON DELETE CASCADE,
  PRIMARY KEY (game_id, developer_id)
);

-- 7. Publisher
CREATE TABLE IF NOT EXISTS publishers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS game_publishers (
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  publisher_id INTEGER NOT NULL REFERENCES publishers(id) ON DELETE CASCADE,
  PRIMARY KEY (game_id, publisher_id)
);

-- 8. GameMechanic
CREATE TABLE IF NOT EXISTS game_mechanics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS game_mechanic_links (
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  mechanic_id INTEGER NOT NULL REFERENCES game_mechanics(id) ON DELETE CASCADE,
  confidence REAL NOT NULL DEFAULT 0.7 CHECK (confidence >= 0 AND confidence <= 1),
  PRIMARY KEY (game_id, mechanic_id)
);

-- 9. GameMedia
CREATE TABLE IF NOT EXISTS game_media (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  media_type TEXT NOT NULL CHECK (media_type IN ('cover', 'logo', 'background', 'screenshot', 'concept_art', 'trailer', 'gameplay_video')),
  url TEXT NOT NULL,
  thumbnail_url TEXT,
  caption TEXT,
  source_code TEXT NOT NULL,
  UNIQUE (game_id, media_type, url)
);

CREATE INDEX IF NOT EXISTS idx_game_media_game ON game_media(game_id);

-- 10. GameMetrics (processed gameplay attributes)
CREATE TABLE IF NOT EXISTS game_metrics (
  game_id INTEGER PRIMARY KEY REFERENCES games(id) ON DELETE CASCADE,
  difficulty REAL CHECK (difficulty IS NULL OR (difficulty >= 0 AND difficulty <= 1)),
  dynamism REAL CHECK (dynamism IS NULL OR (dynamism >= 0 AND dynamism <= 1)),
  narrative_depth REAL CHECK (narrative_depth IS NULL OR (narrative_depth >= 0 AND narrative_depth <= 1)),
  open_world INTEGER CHECK (open_world IS NULL OR open_world IN (0, 1)),
  freedom_of_action REAL CHECK (freedom_of_action IS NULL OR (freedom_of_action >= 0 AND freedom_of_action <= 1)),
  linearity REAL CHECK (linearity IS NULL OR (linearity >= 0 AND linearity <= 1)),
  replayability REAL CHECK (replayability IS NULL OR (replayability >= 0 AND replayability <= 1)),
  session_length_minutes INTEGER CHECK (session_length_minutes IS NULL OR session_length_minutes > 0),
  completion_hours_main REAL CHECK (completion_hours_main IS NULL OR completion_hours_main > 0),
  completion_hours_full REAL CHECK (completion_hours_full IS NULL OR completion_hours_full > 0),
  is_pausable INTEGER CHECK (is_pausable IS NULL OR is_pausable IN (0, 1)),
  singleplayer INTEGER CHECK (singleplayer IS NULL OR singleplayer IN (0, 1)),
  multiplayer INTEGER CHECK (multiplayer IS NULL OR multiplayer IN (0, 1)),
  coop INTEGER CHECK (coop IS NULL OR coop IN (0, 1)),
  competitive INTEGER CHECK (competitive IS NULL OR competitive IN (0, 1)),
  control_types_json TEXT NOT NULL DEFAULT '[]',
  energy_level INTEGER NOT NULL DEFAULT 3 CHECK (energy_level BETWEEN 1 AND 5),
  narrative_focus TEXT NOT NULL DEFAULT 'gameplay' CHECK (narrative_focus IN ('narrative', 'gameplay')),
  session_duration INTEGER NOT NULL DEFAULT 3 CHECK (session_duration BETWEEN 1 AND 5),
  social_interaction INTEGER NOT NULL DEFAULT 1 CHECK (social_interaction BETWEEN 1 AND 3),
  physical_control INTEGER NOT NULL DEFAULT 3 CHECK (physical_control BETWEEN 1 AND 3),
  updated_at TEXT NOT NULL
);

-- 11. EmotionalGameProfile (normalized traits + provenance)
CREATE TABLE IF NOT EXISTS emotional_game_profiles (
  game_id INTEGER PRIMARY KEY REFERENCES games(id) ON DELETE CASCADE,
  relaxing REAL CHECK (relaxing IS NULL OR (relaxing >= 0 AND relaxing <= 1)),
  dynamism REAL CHECK (dynamism IS NULL OR (dynamism >= 0 AND dynamism <= 1)),
  tension REAL CHECK (tension IS NULL OR (tension >= 0 AND tension <= 1)),
  emotional_intensity REAL CHECK (emotional_intensity IS NULL OR (emotional_intensity >= 0 AND emotional_intensity <= 1)),
  atmospheric REAL CHECK (atmospheric IS NULL OR (atmospheric >= 0 AND atmospheric <= 1)),
  coziness REAL CHECK (coziness IS NULL OR (coziness >= 0 AND coziness <= 1)),
  darkness REAL CHECK (darkness IS NULL OR (darkness >= 0 AND darkness <= 1)),
  humor REAL CHECK (humor IS NULL OR (humor >= 0 AND humor <= 1)),
  nostalgia REAL CHECK (nostalgia IS NULL OR (nostalgia >= 0 AND nostalgia <= 1)),
  sense_of_adventure REAL CHECK (sense_of_adventure IS NULL OR (sense_of_adventure >= 0 AND sense_of_adventure <= 1)),
  immersion REAL CHECK (immersion IS NULL OR (immersion >= 0 AND immersion <= 1)),
  intellectual_load REAL CHECK (intellectual_load IS NULL OR (intellectual_load >= 0 AND intellectual_load <= 1)),
  concentration_required REAL CHECK (concentration_required IS NULL OR (concentration_required >= 0 AND concentration_required <= 1)),
  competitive_stress REAL CHECK (competitive_stress IS NULL OR (competitive_stress >= 0 AND competitive_stress <= 1)),
  emotional_weight REAL CHECK (emotional_weight IS NULL OR (emotional_weight >= 0 AND emotional_weight <= 1)),
  frustration REAL CHECK (frustration IS NULL OR (frustration >= 0 AND frustration <= 1)),
  sense_of_achievement REAL CHECK (sense_of_achievement IS NULL OR (sense_of_achievement >= 0 AND sense_of_achievement <= 1)),
  creative_freedom REAL CHECK (creative_freedom IS NULL OR (creative_freedom >= 0 AND creative_freedom <= 1)),
  social_engagement REAL CHECK (social_engagement IS NULL OR (social_engagement >= 0 AND social_engagement <= 1)),
  exploration_freedom REAL CHECK (exploration_freedom IS NULL OR (exploration_freedom >= 0 AND exploration_freedom <= 1)),
  extra_traits_json TEXT NOT NULL DEFAULT '{}',
  provenance_json TEXT NOT NULL DEFAULT '{}',
  overall_confidence REAL NOT NULL DEFAULT 0 CHECK (overall_confidence >= 0 AND overall_confidence <= 1),
  model_version TEXT NOT NULL,
  processed_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_emotion_relaxing ON emotional_game_profiles(relaxing);
CREATE INDEX IF NOT EXISTS idx_emotion_dynamism ON emotional_game_profiles(dynamism);

-- 12. SystemRequirements
CREATE TABLE IF NOT EXISTS system_requirements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  platform_code TEXT NOT NULL,
  tier TEXT NOT NULL CHECK (tier IN ('minimum', 'recommended')),
  os TEXT,
  cpu TEXT,
  ram_gb REAL,
  gpu TEXT,
  storage_gb REAL,
  raw_text TEXT,
  UNIQUE (game_id, platform_code, tier)
);

-- 13. GamePrice
CREATE TABLE IF NOT EXISTS game_prices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  store TEXT NOT NULL,
  url TEXT NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  amount REAL CHECK (amount IS NULL OR amount >= 0),
  discount_percent REAL CHECK (discount_percent IS NULL OR (discount_percent >= 0 AND discount_percent <= 100)),
  is_free INTEGER NOT NULL DEFAULT 0 CHECK (is_free IN (0, 1)),
  region TEXT NOT NULL DEFAULT 'global',
  monetization TEXT NOT NULL DEFAULT 'unknown' CHECK (monetization IN ('free', 'buy_to_play', 'freemium', 'subscription', 'unknown')),
  updated_at TEXT NOT NULL,
  UNIQUE (game_id, store, region)
);

CREATE INDEX IF NOT EXISTS idx_game_prices_free ON game_prices(is_free);

-- 14. GameReviewSummary
CREATE TABLE IF NOT EXISTS game_review_summaries (
  game_id INTEGER PRIMARY KEY REFERENCES games(id) ON DELETE CASCADE,
  total_reviews INTEGER NOT NULL DEFAULT 0 CHECK (total_reviews >= 0),
  positive_ratio REAL CHECK (positive_ratio IS NULL OR (positive_ratio >= 0 AND positive_ratio <= 1)),
  contradiction_index REAL CHECK (contradiction_index IS NULL OR (contradiction_index >= 0 AND contradiction_index <= 1)),
  reliability_score REAL NOT NULL DEFAULT 0 CHECK (reliability_score >= 0 AND reliability_score <= 1),
  aspects_json TEXT NOT NULL DEFAULT '{}',
  strengths_json TEXT NOT NULL DEFAULT '[]',
  weaknesses_json TEXT NOT NULL DEFAULT '[]',
  is_auto_generated INTEGER NOT NULL DEFAULT 1 CHECK (is_auto_generated IN (0, 1)),
  source_code TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 15. Soundtrack
CREATE TABLE IF NOT EXISTS soundtracks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  platform TEXT NOT NULL,
  url TEXT NOT NULL,
  artist TEXT,
  preview_url TEXT,
  source_code TEXT NOT NULL,
  UNIQUE (game_id, platform, url)
);

-- 16. User (minimal privacy-preserving identity; anonymous sessions allowed!)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  display_name TEXT,
  is_anonymous INTEGER NOT NULL DEFAULT 1 CHECK (is_anonymous IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- 17. UserPreferences
CREATE TABLE IF NOT EXISTS user_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  favorite_genres_json TEXT NOT NULL DEFAULT '[]',
  disliked_genres_json TEXT NOT NULL DEFAULT '[]',
  preferred_mechanics_json TEXT NOT NULL DEFAULT '[]',
  favorite_settings_json TEXT NOT NULL DEFAULT '[]',
  platforms_json TEXT NOT NULL DEFAULT '[]',
  preferred_languages_json TEXT NOT NULL DEFAULT '[]',
  preferred_difficulty REAL CHECK (preferred_difficulty IS NULL OR (preferred_difficulty >= 0 AND preferred_difficulty <= 1)),
  updated_at TEXT NOT NULL
);

-- 18. UserHardware
CREATE TABLE IF NOT EXISTS user_hardware (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  os TEXT,
  cpu_name TEXT,
  gpu_name TEXT,
  gpu_tier INTEGER CHECK (gpu_tier IS NULL OR gpu_tier BETWEEN 1 AND 5),
  ram_gb REAL CHECK (ram_gb IS NULL OR ram_gb > 0),
  storage_gb REAL CHECK (storage_gb IS NULL OR storage_gb > 0),
  updated_at TEXT NOT NULL
);

-- 19. RecommendationSession
CREATE TABLE IF NOT EXISTS recommendation_sessions (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  atmosphere TEXT NOT NULL,
  context_json TEXT NOT NULL,
  weights_json TEXT NOT NULL,
  constraints_json TEXT NOT NULL,
  target_emotion_json TEXT NOT NULL,
  algorithm_version TEXT NOT NULL,
  total_candidates INTEGER NOT NULL,
  excluded_count INTEGER NOT NULL,
  below_threshold_count INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rec_sessions_user ON recommendation_sessions(user_id, created_at DESC);

-- 20. RecommendationResult
CREATE TABLE IF NOT EXISTS recommendation_results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL REFERENCES recommendation_sessions(id) ON DELETE CASCADE,
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  rank_position INTEGER NOT NULL CHECK (rank_position >= 1),
  match_score REAL NOT NULL CHECK (match_score >= 0 AND match_score <= 100),
  raw_distance REAL NOT NULL CHECK (raw_distance >= 0 AND raw_distance <= 1),
  final_distance REAL NOT NULL CHECK (final_distance >= 0 AND final_distance <= 1),
  uncertainty_penalty REAL NOT NULL DEFAULT 0,
  context_adjustment REAL NOT NULL DEFAULT 0,
  group_scores_json TEXT NOT NULL,
  contributions_json TEXT NOT NULL,
  explanation_json TEXT NOT NULL,
  UNIQUE (session_id, game_id)
);

CREATE INDEX IF NOT EXISTS idx_rec_results_session ON recommendation_results(session_id, rank_position);

-- 21. UserFeedback
CREATE TABLE IF NOT EXISTS user_feedback (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  session_id TEXT REFERENCES recommendation_sessions(id) ON DELETE SET NULL,
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  feedback_type TEXT NOT NULL CHECK (feedback_type IN (
    'liked', 'disliked', 'already_played', 'want_to_play', 'mood_mismatch', 'preference_mismatch'
  )),
  note TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_user_feedback_game ON user_feedback(game_id);
CREATE INDEX IF NOT EXISTS idx_user_feedback_user ON user_feedback(user_id, created_at DESC);

-- 22. FavoriteGame
CREATE TABLE IF NOT EXISTS favorite_games (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  game_id INTEGER NOT NULL REFERENCES games(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, game_id)
);

-- Operational log table for ingestion audit trail
CREATE TABLE IF NOT EXISTS ingestion_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source_code TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('ok', 'partial', 'skipped', 'error')),
  fetched_count INTEGER NOT NULL DEFAULT 0,
  inserted_count INTEGER NOT NULL DEFAULT 0,
  updated_count INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  started_at TEXT NOT NULL,
  finished_at TEXT NOT NULL
);

-- Optional registered accounts (password hashed with scrypt + random salt)
CREATE TABLE IF NOT EXISTS auth_accounts (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  password_salt TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  display_name TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Opaque server-side session tokens (stored hashed with SHA-256)
CREATE TABLE IF NOT EXISTS auth_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_auth_sessions_user ON auth_sessions(user_id);
