# 3.2 Реалізація програмного забезпечення

## 3.2.1 Модульна архітектура (діаграма компонентів)

Система розділена на незалежні та тестовані модулі, причому доменне ядро `src/core/` є спільним для браузера та Node.js-сервера:

```mermaid
flowchart TB
    subgraph Client["Клієнт (React + TypeScript + Vite)"]
        UI["UI Компоненти\n(AtmosphereSelector, Questionnaire, Results, CatalogView, GameDetailModal, CompareModal, EmotionalChart, ScoreBreakdown)"]
        APIClient["API Client\n(src/utils/api.ts)"]
    end

    subgraph Core["Спільне ядро (src/core/)"]
        UC["User Context Management\n(userContext.ts)"]
        EP["Emotional Profiling Engine\n(emotionalProfile.ts)"]
        SE["Semantic Enrichment Engine\n(semanticEnrichment.ts)"]
        RE["Recommendation Engine\n(recommendationEngine.ts)"]
        EE["Explanation Engine\n(explanationEngine.ts)"]
        HW["Hardware Matcher\n(hardwareMatcher.ts)"]
        MM["Media Management\n(mediaManager.ts)"]
    end

    subgraph Server["Сервер (server/)"]
        API["HTTP Backend API\n(server/index.ts + validation.ts)"]
        DAL["Database Access Layer\n(database.ts + repository.ts)"]
        ING["Data Ingestion & Normalization\n(rawgProvider, optionalProviders, normalizer, pipeline, reviewAnalyzer)"]
        DB[("SQLite\n(data/oasis.db)")]
    end

    UI --> APIClient
    APIClient -->|"/api/* (fallback: local cache)"| API
    APIClient --> SE
    APIClient --> RE
    API --> RE
    API --> DAL
    ING --> SE
    ING --> DAL
    DAL --> DB
    RE --> UC
    RE --> EP
    RE --> HW
    RE --> EE
    UI --> MM
```

## 3.2.2 Діаграма варіантів використання (UML Use Case)

```mermaid
flowchart LR
    U(("Користувач\n(без реєстрації)"))
    A(("Адміністратор / Дослідник"))

    subgraph OASIS["Система OASIS"]
        UC1["Обрати атмосферу (Ранок / День / Ніч)"]
        UC2["Швидкий підбір (настрій vs бажаний досвід)"]
        UC3["Розширений підбір (ваги, жанри, механіки, ПК, бюджет)"]
        UC4["Переглянути пояснення та вклад критеріїв"]
        UC5["Візуалізувати емоційний профіль (радар)"]
        UC6["Порівняти рекомендовані ігри"]
        UC7["Шукати і фільтрувати каталог"]
        UC8["Залишити зворотний зв'язок / обране"]
        UC9["Видалити власну історію"]
        UC10["Запустити міграцію / оновлення каталогу"]
        UC11["Переглянути статус джерел даних"]
    end

    U --> UC1
    U --> UC2
    U --> UC3
    U --> UC4
    U --> UC5
    U --> UC6
    U --> UC7
    U --> UC8
    U --> UC9
    A --> UC10
    A --> UC11
```

## 3.2.3 Діаграма послідовності (Sequence Diagram)

```mermaid
sequenceDiagram
    actor User as Користувач
    participant UI as Questionnaire / App
    participant API as Backend API (/api/recommend)
    participant Val as Validation
    participant Rec as Recommendation Engine
    participant Exp as Explanation Engine
    participant Repo as SQLite Repository

    User->>UI: Обирає настрій, бажані емоції, час, бюджет, ваги
    UI->>API: POST /api/recommend (context, preferences, weights, userId)
    API->>Val: validateRecommendationRequest()
    Val-->>API: Валідований запит
    API->>Rec: recommendGames(cachedCatalog, request)
    Rec->>Rec: Побудова targetEmotionalProfile + фільтри + D + P_unc
    Rec->>Exp: buildRecommendationExplanation()
    Exp-->>Rec: Пояснення, причини, застереження, невідомі
    Rec-->>API: RecommendationPipelineOutput
    API->>Repo: saveRecommendationSession(request, output, userId)
    Repo-->>API: sessionId
    API-->>UI: 200 OK (sessionId, results, groupScores, contributions)
    UI-->>User: Відображає картки ігор, радар, пояснення та порівняння
```

## 3.2.4 Заходи безпеки

- Видалено жорстко закодований API-ключ RAWG; створено `.env.example` без секретів.
- Секретні ключі читаються виключно на сервері (`server/env.ts`) і ніколи не передаються у браузерний бандл.
- Валідація вхідних JSON-запитів на бекенді (`server/validation.ts`) та параметризовані SQL-запити.
- Фільтрація зовнішніх URL у `src/core/mediaManager.ts` (блокуються `javascript:`, `data:` та інші небезпечні схеми).
- Описи та відгуки ігор обрамляються як недовірені дані для LLM-режиму.
- Відсутність автозапуску звуку й відео без дії користувача.
- Повне видалення історії, вподобань та зворотного зв'язку користувача через `DELETE /api/users/:id/history`.
