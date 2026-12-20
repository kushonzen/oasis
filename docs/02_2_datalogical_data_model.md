# 2.2 Даталогічна модель даних

## 2.2.1 Обґрунтування вибору СУБД та доступу до даних

Для поточної версії курсової роботи обрано **SQLite** (вбудований модуль Node.js 22 `node:sqlite`, клас `DatabaseSync`).

**Обґрунтування вибору:**
- **Нульові зовнішні залежності** для розгортання — не потрібно встановлювати окремий сервер СУБД на комп'ютері викладача або студента, файл БД зберігається у `data/oasis.db`.
- **Повна реляційна цілісність** — активовано `PRAGMA foreign_keys = ON`, використовуються первинні та зовнішні ключі, каскадні видалення (`ON DELETE CASCADE`), `UNIQUE`-обмеження та `CHECK`-перевірки діапазонів (`[0, 1]`, `[0, 100]`, `[1, 5]`).
- **Висока продуктивність читання** — активовано режим `WAL` (`journal_mode = WAL`) та індекси за полями пошуку, повноти даних, емоційними ознаками й сесіями користувача.
- **Легка міграція** — уся взаємодія інкапсульована у шарі доступу до даних (`server/db/repository.ts`), що дозволяє у майбутньому перейти на PostgreSQL без зміни рекомендаційного ядра.

## 2.2.2 Основні таблиці та обмеження цілісності

Фізична схема визначена у файлі [`server/db/schema.sql`](../server/db/schema.sql):

| Таблиця | PK | Ключові FK / UNIQUE | Призначення |
| --- | --- | --- | --- |
| `data_sources` | `id` | `UNIQUE(code)` | Реєстр джерел, пріоритетів, лімітів і часу останньої синхронізації |
| `games` | `id` | `UNIQUE(slug)`, `FK(primary_source_id)` | Основна сутність гри, `data_completeness`, `data_confidence`, `provenance_json` |
| `genres`, `tags`, `platforms`, `developers`, `publishers`, `game_mechanics` | `id` | `UNIQUE(name / code)` | Довідникові таблиці для усунення дублювання |
| `game_genres`, `game_tags`, `game_platforms`, `game_developers`, `game_publishers`, `game_mechanic_links` | складений `(game_id, ...)` | `ON DELETE CASCADE` | Таблиці зв'язку «багато-до-багатьох» |
| `game_metrics` | `game_id` | `FK(game_id)` | Обчислені та прямі ігрові метрики (`CHECK` на `[0,1]`, `[1,5]`, `[1,3]`) |
| `emotional_game_profiles` | `game_id` | `FK(game_id)` | 20 колонок емоційних ознак (`[0,1]`) + `extra_traits_json`, `provenance_json`, `model_version` |
| `game_media` | `id` | `UNIQUE(game_id, media_type, url)` | Обкладинки, фони, скріншоти, концепт-арти, трейлери |
| `system_requirements` | `id` | `UNIQUE(game_id, platform_code, tier)` | Мінімальні та рекомендовані системні вимоги |
| `game_prices` | `id` | `UNIQUE(game_id, store, region)` | Ціни, валюта, знижки, безкоштовна доступність, модель монетизації |
| `game_review_summaries` | `game_id` | `FK(game_id)` | Агреговані аспекти, індекс суперечливості, надійність, прапорець автогенерації |
| `soundtracks` | `id` | `UNIQUE(game_id, platform, url)` | Саундтреки та дозволені посилання на аудіопрев'ю |
| `users` | `id` | — | Мінімальний ідентифікатор (`is_anonymous = 1` за замовчуванням) |
| `user_preferences` | `user_id` | `FK(user_id)` | Постійні вподобання (жанри, механіки, сеттинги, складність) |
| `user_hardware` | `user_id` | `FK(user_id)` | Характеристики ПК користувача |
| `favorite_games` | `(user_id, game_id)` | `FK(user_id, game_id)` | Обрані ігри користувача |
| `recommendation_sessions` | `id` | `FK(user_id) ON DELETE SET NULL` | Знімок контексту, ваг, обмежень і цільового емоційного профілю |
| `recommendation_results` | `id` | `UNIQUE(session_id, game_id)` | Ранжовані результати з метриками `D`, штрафами та JSON-поясненнями |
| `user_feedback` | `id` | `FK(user_id, session_id, game_id)` | 6 типів зворотного зв'язку (`liked`, `disliked`, `already_played`, `want_to_play`, `mood_mismatch`, `preference_mismatch`) |
| `ingestion_logs` | `id` | — | Операційний журнал запусків оновлення каталогу |

## 2.2.3 Індекси та міграція

Створено індекси: `idx_games_name`, `idx_games_completeness`, `idx_games_updated`, `idx_game_media_game`, `idx_emotion_relaxing`, `idx_emotion_dynamism`, `idx_game_prices_free`, `idx_rec_sessions_user`, `idx_rec_results_session`, `idx_user_feedback_game`, `idx_user_feedback_user`.

Міграція зі старого `src/data/games.json` виконується командою `npm run migrate` (`server/db/migrate.ts`), яка в одній транзакції імпортує та збагачує всі **1000 унікальних ігор** і **19 жанрів**.
