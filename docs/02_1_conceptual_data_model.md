# 2.1 Концептуальна модель даних

Концептуальна модель системи OASIS відображає предметну область підбору відеоігор з урахуванням розділення **вихідних метаданих**, **оброблених характеристик**, **емоційного профілю**, **контексту користувача**, **історії рекомендацій** та **зворотного зв'язку**.

Модель включає всі 22 обов'язкові сутності предметної області:
`DataSource`, `Game`, `Genre`, `Tag`, `Platform`, `Developer`, `Publisher`, `GameMechanic`, `GameMedia`, `GameMetrics`, `EmotionalGameProfile`, `SystemRequirements`, `GamePrice`, `GameReviewSummary`, `Soundtrack`, `User`, `UserPreferences`, `UserHardware`, `RecommendationSession`, `RecommendationResult`, `UserFeedback`, `FavoriteGame`.

## ER-діаграма предметної області

```mermaid
erDiagram
    DataSource ||--o{ Game : "primary source"
    Game ||--o| GameMetrics : "has metrics"
    Game ||--o| EmotionalGameProfile : "has emotional profile"
    Game ||--o| GameReviewSummary : "has review summary"
    Game ||--o{ GameMedia : "has media"
    Game ||--o{ SystemRequirements : "requires"
    Game ||--o{ GamePrice : "priced in"
    Game ||--o{ Soundtrack : "has soundtrack"

    Game }o--o{ Genre : "categorized by"
    Game }o--o{ Tag : "tagged with"
    Game }o--o{ Platform : "runs on"
    Game }o--o{ Developer : "developed by"
    Game }o--o{ Publisher : "published by"
    Game }o--o{ GameMechanic : "features"

    User ||--o| UserPreferences : "configures"
    User ||--o| UserHardware : "owns PC specs"
    User ||--o{ FavoriteGame : "marks"
    Game ||--o{ FavoriteGame : "favorited in"

    User ||--o{ RecommendationSession : "starts"
    RecommendationSession ||--o{ RecommendationResult : "produces"
    Game ||--o{ RecommendationResult : "ranked in"

    User ||--o{ UserFeedback : "submits"
    RecommendationSession ||--o{ UserFeedback : "context for"
    Game ||--o{ UserFeedback : "evaluated by"
```

## Опис ключових груп сутностей

| Група | Сутності | Призначення |
| --- | --- | --- |
| Джерела та ядро каталогу | `DataSource`, `Game`, `Genre`, `Tag`, `Platform`, `Developer`, `Publisher`, `GameMechanic` | Нормалізоване зберігання метаданих із підтримкою зв'язків M:N та походження даних |
| Аналітика ігрового досвіду | `GameMetrics`, `EmotionalGameProfile`, `GameReviewSummary` | Зберігання попередньо обчислених ігрових метрик, 20 нормалізованих емоційних ознак із версією моделі та впевненістю, зведеної оцінки відгуків |
| Техніка, ціни, мультимедіа | `SystemRequirements`, `GamePrice`, `GameMedia`, `Soundtrack` | Перевірка апаратної сумісності, бюджету, відображення галерей, трейлерів та посилань на саундтреки |
| Персоналізація та історія | `User`, `UserPreferences`, `UserHardware`, `FavoriteGame`, `RecommendationSession`, `RecommendationResult`, `UserFeedback` | Анонімні або ідентифіковані сесії, збереження постійних вподобань окремо від поточного контексту, аудит обчислень та база для майбутнього ML |
