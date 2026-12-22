// --- 1. Architecture interactive details ---
const ARCH_NODES = {
  ingest: {
    title: '01. Отримання та нормалізація даних (Data Ingestion)',
    desc: 'Зовнішні джерела (RAWG API + адаптери для IGDB, Steam, YouTube, Spotify) завантажуються пакетно через CLI-скрипти. Користувацькі запити на сайті НЕ витрачають квоту RAWG.',
    bullets: [
      'server/ingestion/rawgProvider.ts — пагінація, retry з backoff, ліміти запитів.',
      'server/ingestion/normalizer.ts — дедуплікація та злиття записів за пріоритетом джерела.',
      'server/scripts/enrichRawg.ts — інкрементальна дозагрузка описів, платформ, Metacritic і трейлерів.',
    ],
  },
  enrich: {
    title: '02. Семантичне збагачення (Semantic Enrichment)',
    desc: 'Стандартні жанри не передають емоційний досвід гри. Модуль аналізує опис, жанри, теги та формує 20 нормалізованих ознак (0..1) заздалегідь, зберігаючи їх у БД.',
    bullets: [
      'Режим 1 (детермінований): зважені словники зі спадною віддачею (oasis-sem-det-2.0.0).',
      'Режим 2 (опціональний LLM): ізольоване обрамлення <GAME_DATA> проти prompt-injection.',
      'Для кожної ознаки фіксується походження (source, method, confidence, modelVersion).',
    ],
  },
  db: {
    title: '03. Реляційна база даних SQLite (22 сутності)',
    desc: 'Використовується вбудований у Node.js 22 модуль node:sqlite (DatabaseSync) у режимі WAL із зовнішніми ключами та CHECK-обмеженнями.',
    bullets: [
      'server/db/schema.sql — 22 нормалізовані таблиці (Game, EmotionalGameProfile, UserFeedback, auth_accounts...).',
      'server/index.ts — тримає збагачений каталог у пам’яті для миттєвого пошуку та рекомендацій.',
      'Пагінація каталогу по 50 ігор, пошук і сортування виконуються на сервері по всій базі.',
    ],
  },
  engine: {
    title: '04. Математичне ядро рекомендацій (oasis-rec-2.0.0)',
    desc: '14-етапний конвеєр: відділення поточного настрою від бажаного досвіду → жорсткі фільтри → зважена метрика відстані D → штраф невизначеності → обмежений бонус атмосфери.',
    bullets: [
      'src/core/userContext.ts — будує цільовий емоційний вектор користувача.',
      'src/core/recommendationEngine.ts — чиста імутабельна математика (без мутації ігор).',
      'Жорсткі обмеження (пауза, бюджет, ПК, виключені жанри) ніколи не перекриваються високими балами.',
    ],
  },
  ui: {
    title: '05. Пояснюваність та інтерфейс (Explanation Engine + React)',
    desc: 'Кожна рекомендація супроводжується реальними причинами, застереженнями, списком невідомих параметрів, SVG-радаром і таблицею вкладу кожного критерію.',
    bullets: [
      'src/core/explanationEngine.ts — формує текстові пояснення на UA / EN з реальних чисел.',
      'src/components/EmotionalChart.tsx — радар порівняння гри та цільового профілю.',
      'Працює без реєстрації; за бажанням акаунт переносить усі анонімні дані в 1 транзакції.',
    ],
  },
};

const archFlow = document.getElementById('archFlow');
const archDetail = document.getElementById('archDetail');

function renderArch(key) {
  const info = ARCH_NODES[key];
  archDetail.innerHTML = `
    <h3>${info.title}</h3>
    <p>${info.desc}</p>
    <ul>${info.bullets.map(b => `<li>${b}</li>`).join('')}</ul>
  `;
  archFlow.querySelectorAll('.arch-node').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.node === key);
  });
}

archFlow.addEventListener('click', e => {
  const btn = e.target.closest('.arch-node');
  if (btn) renderArch(btn.dataset.node);
});
renderArch('ingest');

// --- 2. Interactive 14-Stage Pipeline Simulator ---
const GAMES = [
  {
    name: 'Stardew Valley',
    genres: ['indie', 'casual', 'simulation'],
    pausable: true,
    price: 15,
    completeness: 0.72,
    atmMatch: 2,
    traits: { relaxing: 0.92, dynamism: 0.22, coziness: 0.95, intellectualLoad: 0.42 },
  },
  {
    name: 'DOOM Eternal',
    genres: ['action', 'shooter'],
    pausable: true,
    price: 40,
    completeness: 0.69,
    atmMatch: 2,
    traits: { relaxing: 0.08, dynamism: 0.96, coziness: 0.05, intellectualLoad: 0.38 },
  },
  {
    name: 'Apex Legends',
    genres: ['action', 'shooter'],
    pausable: false,
    price: 0,
    completeness: 0.73,
    atmMatch: 1,
    traits: { relaxing: 0.1, dynamism: 0.92, coziness: 0.05, intellectualLoad: 0.45 },
  },
  {
    name: 'Into the Breach',
    genres: ['strategy', 'indie'],
    pausable: true,
    price: 15,
    completeness: 0.69,
    atmMatch: 1,
    traits: { relaxing: 0.48, dynamism: 0.3, coziness: 0.35, intellectualLoad: 0.91 },
  },
  {
    name: 'Unknown Indie (мало даних)',
    genres: ['indie'],
    pausable: null,
    price: null,
    completeness: 0.25,
    atmMatch: 0,
    traits: { relaxing: 0.5, dynamism: 0.5, coziness: 0.5, intellectualLoad: 0.5 },
  },
];

const SCENARIOS = {
  tired_adrenaline: {
    title: 'Втомлений користувач хоче адреналін (розділення стану і бажання)',
    target: { relaxing: 0.12, dynamism: 0.92 },
    favGenres: ['action', 'shooter'],
    requirePausable: false,
    budgetMax: null,
  },
  cozy_evening: {
    title: 'Після важкого дня: затишок, релакс і обов’язкова пауза',
    target: { relaxing: 0.9, coziness: 0.9 },
    favGenres: ['casual', 'indie'],
    requirePausable: true,
    budgetMax: null,
  },
  budget_strategy: {
    title: 'Хочу подумати (стратегія), бюджет суворо ≤ $20',
    target: { intellectualLoad: 0.92, dynamism: 0.28 },
    favGenres: ['strategy'],
    requirePausable: false,
    budgetMax: 20,
  },
};

const STAGES = [
  {
    title: 'Етапи 1–3: Формування цільового емоційного профілю',
    text: 'Система розділяє поточний настрій і бажаний досвід. Якщо втомлений користувач обрав «Адреналін», ціль отримує високий dynamism (~0.92), а не примусовий релакс.',
    formula: 'targetEmotionalProfile = weightedAvg(desiredEmotions, sliders, moodFallback)',
  },
  {
    title: 'Етапи 4–6: Жорсткі обмеження (пауза, бюджет, ПК, виключені жанри)',
    text: 'Ігри, що порушують обов’язкові умови (або мають невідомий статус паузи, коли пауза обов’язкова), відсіюються ДО підрахунку балів.',
    formula: 'if (requirePausable && game.isPausable !== true) -> EXCLUDE; if (price > budgetMax) -> EXCLUDE',
  },
  {
    title: 'Етапи 7–9: Зважена метрика відстані D + Jaccard + кластери',
    text: 'Для емоцій береться нормалізована різниця |gᵢ - uᵢ| (із кластерною дедуплікацією 1/√n), для жанрів/механік — коефіцієнт Жаккара J(A,B) = |A∩B| / |A∪B|.',
    formula: 'D = Σ(wᵢ_eff × dᵢ) / Σ(wᵢ_eff),   де dᵢ ∈ [0, 1]',
  },
  {
    title: 'Етапи 10–11: Штраф невизначеності P_unc та обмежений бонус атмосфери',
    text: 'Невідомі характеристики НІКОЛИ не зараховуються як збіг — вони додають штраф P_unc. Атмосферний бонус обмежений ≤ 0.03, щоб не перебивати смаки.',
    formula: 'D_final = clamp(D + P_unc - min(0.03, 0.008 × atmMatches), 0, 1)',
  },
  {
    title: 'Етапи 12–14: Фінальна оцінка [0..100], поріг релевантності та ранжування',
    text: 'MatchScore = (1 - D_final) × 100. Ігри нижче порогу не показуються — якщо нічого не підійшло, система чесно каже про це.',
    formula: 'MatchScore = round((1 - D_final) × 100, 1)   |   show if MatchScore >= minRelevanceScore',
  },
];

let currentScenario = 'tired_adrenaline';
let currentStage = 0;

function jaccard(a, b) {
  const sa = new Set(a);
  const sb = new Set(b);
  let inter = 0;
  for (const x of sa) if (sb.has(x)) inter++;
  const union = sa.size + sb.size - inter;
  return union === 0 ? 0 : inter / union;
}

function renderSimulator() {
  const sc = SCENARIOS[currentScenario];
  const wEmo = Number(document.getElementById('wEmo').value);
  const wPref = Number(document.getElementById('wPref').value);
  const minScore = Number(document.getElementById('minScore').value);

  document.getElementById('wEmoVal').textContent = wEmo.toFixed(1);
  document.getElementById('wPrefVal').textContent = wPref.toFixed(1);
  document.getElementById('minScoreVal').textContent = String(minScore);
  document.getElementById('stepCounter').textContent = `Етап ${currentStage + 1} / ${STAGES.length}`;

  const st = STAGES[currentStage];
  document.getElementById('stageBanner').innerHTML = `<strong>${st.title}</strong><br/>${st.text}`;
  document.getElementById('formulaBox').textContent = st.formula;

  const rows = GAMES.map(g => {
    let excludedReason = null;
    if (sc.requirePausable && g.pausable !== true) {
      excludedReason = g.pausable === false ? 'немає паузи' : 'пауза невідома';
    } else if (sc.budgetMax !== null && g.price !== null && g.price > sc.budgetMax) {
      excludedReason = `дорожче $${sc.budgetMax}`;
    }

    const keys = Object.keys(sc.target);
    const emoDist =
      keys.reduce((s, k) => s + Math.abs((g.traits[k] ?? 0.5) - sc.target[k]), 0) / keys.length;
    const jSim = jaccard(sc.favGenres, g.genres);
    const prefDist = 1 - jSim;

    const wSum = wEmo + wPref;
    const rawD = wSum > 0 ? (wEmo * emoDist + wPref * prefDist) / wSum : 0.5;
    const pUnc = Math.max(0, (1 - g.completeness) * 0.14);
    const atm = Math.min(0.03, g.atmMatch * 0.008);
    const finalD = Math.max(0, Math.min(1, rawD + pUnc - atm));
    const score = Math.round((1 - finalD) * 1000) / 10;

    return { g, excludedReason, emoDist, jSim, pUnc, atm, score };
  });

  if (currentStage === 4) {
    rows.sort((a, b) => {
      if (Boolean(a.excludedReason) !== Boolean(b.excludedReason)) return a.excludedReason ? 1 : -1;
      return b.score - a.score;
    });
  }

  const tbody = document.getElementById('simTableBody');
  tbody.innerHTML = rows
    .map(r => {
      const showFilter = currentStage >= 1;
      const showDist = currentStage >= 2;
      const showUnc = currentStage >= 3;
      const showFinal = currentStage >= 4;
      const isExcluded = showFilter && Boolean(r.excludedReason);
      const belowMin = showFinal && !r.excludedReason && r.score < minScore;

      return `
        <tr class="${isExcluded || belowMin ? 'excluded' : ''}">
          <td><strong>${r.g.name}</strong><br/><small class="muted">${r.g.genres.join(', ')}</small></td>
          <td>${
            !showFilter
              ? '<span class="muted">очікує...</span>'
              : r.excludedReason
              ? `<span class="bad">Відсіяно: ${r.excludedReason}</span>`
              : '<span class="good">Пройшла</span>'
          }</td>
          <td>${showDist ? r.emoDist.toFixed(2) : '—'}</td>
          <td>${showDist ? `${Math.round(r.jSim * 100)}%` : '—'}</td>
          <td>${showUnc ? `<span class="warn">+${r.pUnc.toFixed(3)}</span>` : '—'}</td>
          <td>${showUnc ? `<span class="good">−${r.atm.toFixed(3)}</span>` : '—'}</td>
          <td>${
            !showFinal || r.excludedReason
              ? '—'
              : belowMin
              ? `<span class="bad">${r.score} (&lt; ${minScore})</span>`
              : `<span class="score-pill">${r.score} / 100</span>`
          }</td>
        </tr>
      `;
    })
    .join('');
}

document.querySelectorAll('.scenario-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    currentScenario = btn.dataset.scenario;
    document.querySelectorAll('.scenario-btn').forEach(b => b.classList.toggle('active', b === btn));
    renderSimulator();
  });
});

document.getElementById('prevStep').addEventListener('click', () => {
  currentStage = Math.max(0, currentStage - 1);
  renderSimulator();
});
document.getElementById('nextStep').addEventListener('click', () => {
  currentStage = Math.min(STAGES.length - 1, currentStage + 1);
  renderSimulator();
});
['wEmo', 'wPref', 'minScore'].forEach(id => {
  document.getElementById(id).addEventListener('input', renderSimulator);
});
renderSimulator();

// --- 3. Semantic Enrichment Playground ---
const DEMO_TAGS = [
  'relaxing', 'cozy', 'action', 'shooter', 'horror', 'dark fantasy',
  'story rich', 'atmospheric', 'strategy', 'puzzle', 'difficult', 'co-op', 'funny', 'open world',
];

const activeTags = new Set(['story rich', 'atmospheric', 'open world']);

const DEMO_TRAITS = [
  { key: 'relaxing', label: 'Розслаблюючий характер', base: 0.35, pos: ['relaxing', 'cozy', 'puzzle'], neg: ['horror', 'difficult', 'action', 'shooter'] },
  { key: 'dynamism', label: 'Динамічність', base: 0.38, pos: ['action', 'shooter'], neg: ['relaxing', 'puzzle', 'strategy'] },
  { key: 'tension', label: 'Напруженість', base: 0.3, pos: ['horror', 'difficult', 'dark fantasy'], neg: ['relaxing', 'cozy', 'funny'] },
  { key: 'coziness', label: 'Затишність', base: 0.22, pos: ['cozy', 'relaxing'], neg: ['horror', 'dark fantasy', 'shooter'] },
  { key: 'atmospheric', label: 'Атмосферність', base: 0.38, pos: ['atmospheric', 'dark fantasy', 'story rich', 'open world'], neg: [] },
  { key: 'intellectualLoad', label: 'Інтелектуальне навантаження', base: 0.3, pos: ['strategy', 'puzzle'], neg: ['action'] },
  { key: 'humor', label: 'Гумор', base: 0.1, pos: ['funny'], neg: ['horror'] },
  { key: 'socialEngagement', label: 'Соціальна залученість', base: 0.08, pos: ['co-op'], neg: [] },
];

function renderEnrichment() {
  const picker = document.getElementById('tagPicker');
  picker.innerHTML = DEMO_TAGS.map(
    t => `<button type="button" class="tag-btn ${activeTags.has(t) ? 'active' : ''}" data-tag="${t}">${t}</button>`
  ).join('');

  const bars = document.getElementById('traitBars');
  bars.innerHTML = DEMO_TRAITS.map(tr => {
    let val = tr.base;
    tr.pos.forEach(p => { if (activeTags.has(p)) val += 0.28; });
    tr.neg.forEach(n => { if (activeTags.has(n)) val -= 0.24; });
    val = Math.max(0, Math.min(1, val));
    const pct = Math.round(val * 100);
    return `
      <div class="trait-row">
        <div class="trait-head"><span>${tr.label}</span><strong>${pct}%</strong></div>
        <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
      </div>
    `;
  }).join('');
}

document.getElementById('tagPicker').addEventListener('click', e => {
  const btn = e.target.closest('.tag-btn');
  if (!btn) return;
  const tag = btn.dataset.tag;
  if (activeTags.has(tag)) activeTags.delete(tag);
  else activeTags.add(tag);
  renderEnrichment();
});
renderEnrichment();

// --- 5. Project Files Map ---
const PROJECT_FILES = [
  // Core
  { path: 'src/core/types.ts', cat: 'core', layer: 'Ядро', desc: 'Усі суворі TypeScript-типи: ігри, 20 емоційних ознак, профіль користувача, контекст сесії, пояснення, зворотний зв’язок.' },
  { path: 'src/core/emotionalProfile.ts', cat: 'core', layer: 'Ядро', desc: 'Розширюваний реєстр із 20 емоційних характеристик (UA/EN/RU), кластери кореляції та функція registerEmotionalTrait().' },
  { path: 'src/core/semanticEnrichment.ts', cat: 'core', layer: 'Ядро', desc: 'Дворежимне семантичне збагачення (детерміновані словники + опціональний LLM-адаптер із захистом від prompt-injection), оцінка повноти даних.' },
  { path: 'src/core/userContext.ts', cat: 'core', layer: 'Ядро', desc: 'Відділяє поточний настрій від бажаного ігрового досвіду та будує цільовий емоційний вектор користувача.' },
  { path: 'src/core/recommendationEngine.ts', cat: 'core', layer: 'Ядро', desc: '14-етапний алгоритм recommendGames (метрика D, Jaccard, кластери, жорсткі обмеження, штраф P_unc, бонус ≤ 0.03) + scoreGamesLegacy для порівняння.' },
  { path: 'src/core/explanationEngine.ts', cat: 'core', layer: 'Ядро', desc: 'Генерує зрозумілі текстові пояснення, причини, застереження та список невідомих параметрів на основі реальних обчислень.' },
  { path: 'src/core/hardwareMatcher.ts', cat: 'core', layer: 'Ядро', desc: 'Консервативна перевірка сумісності ПК (ОЗП, диск, GPU) з мінімальними/рекомендованими вимогами без вигадування даних.' },
  { path: 'src/core/mediaManager.ts', cat: 'core', layer: 'Ядро', desc: 'Безпечна перевірка URL (блокує javascript:/data:), підбір трейлерів, галерей та посилань на саундтреки.' },

  // UI
  { path: 'src/App.tsx', cat: 'ui', layer: 'Інтерфейс', desc: 'Головний компонент: екран Ignite, шапка, синхронізація URL (/catalog, /profile, /game/:id), стан авторизації, 2-секундна анімація підбору.' },
  { path: 'src/components/Questionnaire.tsx', cat: 'ui', layer: 'Інтерфейс', desc: 'Анкета підбору у Швидкому та Розширеному режимах, налаштування ваг 6 груп, збереження чернетки й повний скид.' },
  { path: 'src/components/GlassSelect.tsx', cat: 'ui', layer: 'Інтерфейс', desc: 'Кастомний скляний випадаючий список (одиночний та мульти-вибір, підтримка клавіатури/Esc).' },
  { path: 'src/components/Results.tsx', cat: 'ui', layer: 'Інтерфейс', desc: 'Видача рекомендованих ігор, статистика відсіву, чесна порожня видача та запуск порівняння.' },
  { path: 'src/components/GameCard.tsx', cat: 'ui', layer: 'Інтерфейс', desc: 'Компактна картка гри з балом відповідності [0..100], обраним, порівнянням, головною причиною та кнопкою трейлера.' },
  { path: 'src/components/GameDetailModal.tsx', cat: 'ui', layer: 'Інтерфейс', desc: 'Детальна картка гри з 3 вкладками (Огляд, Емоції та розрахунок, Техніка та медіа), форматуванням вимог і 6 кнопками оцінки.' },
  { path: 'src/components/EmotionalChart.tsx', cat: 'ui', layer: 'Інтерфейс', desc: 'Власний SVG-радар (гра vs ціль користувача) і шкали по всіх 20 емоційних ознаках.' },
  { path: 'src/components/ScoreBreakdown.tsx', cat: 'ui', layer: 'Інтерфейс', desc: 'Таблиця вкладу кожного критерію (важливість, різниця, вплив), групові оцінки та метрики якості даних.' },
  { path: 'src/components/CompareModal.tsx', cat: 'ui', layer: 'Інтерфейс', desc: 'Порівняння 2–3 рекомендованих ігор поруч за оцінками, жанрами, паузою та емоційними шкалами.' },
  { path: 'src/components/CatalogView.tsx', cat: 'ui', layer: 'Інтерфейс', desc: 'Каталог із серверною пагінацією по 50 ігор, кнопкою «Показати ще», серверним пошуком, фільтрами та сортуванням.' },
  { path: 'src/components/ProfileView.tsx', cat: 'ui', layer: 'Інтерфейс', desc: 'Профіль користувача: акаунт/аватар, накопичений емоційний радар, живі рекомендації під профіль, список бажаного, підтвердження очистки.' },
  { path: 'src/components/AuthModal.tsx', cat: 'ui', layer: 'Інтерфейс', desc: 'Модальне вікно опціональної реєстрації та входу з валідацією email/пароля.' },
  { path: 'src/components/AtmosphereSelector.tsx', cat: 'ui', layer: 'Інтерфейс', desc: 'Перемикач атмосфер Ранок / День / Ніч.' },
  { path: 'src/components/AmbientOverlay.tsx', cat: 'ui', layer: 'Інтерфейс', desc: 'Легкий CSS-шар частинок (іскри костра вночі, дощ удень, пилок уранці) без навантаження на CPU.' },
  { path: 'src/components/TrailerModal.tsx', cat: 'ui', layer: 'Інтерфейс', desc: 'Безпечний перегляд MP4-трейлера без автозапуску або перехід на пошук офіційного трейлера.' },

  // Server & DB
  { path: 'server/index.ts', cat: 'server', layer: 'Сервер', desc: 'HTTP REST API (node:http): /api/games, /api/recommend, /api/feedback, /api/preferences, /api/auth/*, кеш каталогу в пам’яті.' },
  { path: 'server/auth.ts', cat: 'server', layer: 'Сервер', desc: 'Реєстрація, вхід, хешування паролів scrypt + сіль, SHA-256 токени сесій, перенесення анонімних даних, оновлення профілю й аватара.' },
  { path: 'server/validation.ts', cat: 'server', layer: 'Сервер', desc: 'Сувора валідація всіх вхідних JSON-запитів API.' },
  { path: 'server/env.ts', cat: 'server', layer: 'Сервер', desc: 'Завантаження серверних змінних із .env (секрети ніколи не потрапляють у браузер).' },
  { path: 'server/db/schema.sql', cat: 'server', layer: 'БД', desc: 'Реляційна схема SQLite: 22 основні сутності, таблиці авторизації, PK/FK/CHECK/UNIQUE та індекси.' },
  { path: 'server/db/database.ts', cat: 'server', layer: 'БД', desc: 'Підключення до SQLite через вбудований node:sqlite (DatabaseSync), WAL-режим, авто-міграція схеми.' },
  { path: 'server/db/repository.ts', cat: 'server', layer: 'БД', desc: 'Типізований DAL: параметризовані запити CRUD для ігор, сесій, вподобань, зворотного зв’язку та видалення історії.' },
  { path: 'server/db/migrate.ts', cat: 'server', layer: 'БД', desc: 'CLI-міграція локального games.json у SQLite зі збагаченням усіх 1 000 ігор.' },
  { path: 'server/ingestion/rawgProvider.ts', cat: 'server', layer: 'Джерела', desc: 'Інтеграція з RAWG API (списки, деталі, трейлери, retry, rate limit).' },
  { path: 'server/ingestion/optionalProviders.ts', cat: 'server', layer: 'Джерела', desc: 'Розширювані адаптери для IGDB, Steam, HowLongToBeat, YouTube, Spotify та офіційних сайтів (без фіктивних даних).' },
  { path: 'server/ingestion/normalizer.ts', cat: 'server', layer: 'Джерела', desc: 'Дедуплікація та злиття записів із різних джерел із урахуванням пріоритету.' },
  { path: 'server/ingestion/reviewAnalyzer.ts', cat: 'server', layer: 'Джерела', desc: 'Аспектний аналіз відгуків (атмосфера, сюжет, складність, продуктивність, суперечливість, надійність).' },
  { path: 'server/ingestion/pipeline.ts', cat: 'server', layer: 'Джерела', desc: 'Оркестратор інкрементального оновлення каталогу з журналюванням у ingestion_logs.' },
  { path: 'server/scripts/enrichRawg.ts', cat: 'server', layer: 'Скрипти', desc: 'Возобновлюване пакетне дозавантаження описів, платформ, Metacritic і трейлерів із RAWG.' },
  { path: 'server/scripts/sync.ts', cat: 'server', layer: 'Скрипти', desc: 'CLI-запуск синхронізації налаштованих зовнішніх джерел.' },

  // Other
  { path: 'src/utils/api.ts', cat: 'other', layer: 'Утиліти', desc: 'Клієнтський шар API: запити до /api/*, прозорий фолбэк на локальний кеш, робота з localStorage та Bearer-токеном.' },
  { path: 'src/utils/i18n.ts', cat: 'other', layer: 'Утиліти', desc: 'Словник локалізації UA / EN для інтерфейсу, 19 жанрів, 17 механік і 12 сеттингів.' },
  { path: 'src/index.css', cat: 'other', layer: 'Стилі', desc: 'Візуальна система OASIS: темна палітра, теплий янтарний акцент, строгі грані, анімації фонів та адаптивність.' },
  { path: 'tests/oasis.test.ts', cat: 'other', layer: 'Тести', desc: '24 автотести (node:test): усі сценарії алгоритму, 5 000 ігор за ~240 мс, SQLite, пагінація, 0 запитів у RAWG, авторизація.' },
  { path: 'docs/*.md', cat: 'other', layer: 'Документація', desc: 'Повна технічна документація курсової роботи українською мовою з Mermaid-діаграмами (ER, UML, Sequence, Flowchart).' },
];

let activeFileCat = 'all';

function renderFiles() {
  const list = activeFileCat === 'all' ? PROJECT_FILES : PROJECT_FILES.filter(f => f.cat === activeFileCat);
  document.getElementById('filesTableBody').innerHTML = list
    .map(
      f => `
        <tr>
          <td><code>${f.path}</code></td>
          <td><span class="pill">${f.layer}</span></td>
          <td>${f.desc}</td>
        </tr>
      `
    )
    .join('');
}

document.getElementById('fileFilters').addEventListener('click', e => {
  const btn = e.target.closest('button');
  if (!btn) return;
  activeFileCat = btn.dataset.cat;
  document.querySelectorAll('#fileFilters button').forEach(b => b.classList.toggle('active', b === btn));
  renderFiles();
});
renderFiles();

// --- 5b. Interactive SVG File Dependency Graph ---
const GRAPH_NODES = [
  // Col 0: UI
  { id: 'App.tsx', col: 0, row: 0, color: '#38bdf8', desc: 'Головний контейнер SPA, маршрутизація URL, стан сесії та авторизації.' },
  { id: 'Questionnaire.tsx', col: 0, row: 1, color: '#38bdf8', desc: 'Анкета Швидкий / Розширений, ваги груп, GlassSelect.' },
  { id: 'Results + Card', col: 0, row: 2, color: '#38bdf8', desc: 'Results.tsx, GameCard.tsx, CompareModal.tsx — видача й порівняння.' },
  { id: 'GameDetailModal', col: 0, row: 3, color: '#38bdf8', desc: '3 вкладки, EmotionalChart.tsx (радар) і ScoreBreakdown.tsx.' },
  { id: 'Catalog + Profile', col: 0, row: 4, color: '#38bdf8', desc: 'CatalogView.tsx (пагінація 50), ProfileView.tsx, AuthModal.tsx.' },

  // Col 1: Client Utils & Shared Core
  { id: 'utils/api.ts', col: 1, row: 0, color: '#e2a44b', desc: 'Клієнт /api/* із фолбеком на локальний кеш та Bearer-токеном.' },
  { id: 'recommendationEngine', col: 1, row: 1, color: '#e2a44b', desc: '14-етапний алгоритм D = Σwᵢdᵢ / Σwᵢ + Jaccard + штрафи.' },
  { id: 'userContext.ts', col: 1, row: 2, color: '#e2a44b', desc: 'Розділення настрою та бажаного досвіду → targetEmotionalProfile.' },
  { id: 'semanticEnrichment', col: 1, row: 3, color: '#e2a44b', desc: '20 емоційних ознак (emotionalProfile.ts) + детермінований / LLM режим.' },
  { id: 'explanation + hw', col: 1, row: 4, color: '#e2a44b', desc: 'explanationEngine.ts, hardwareMatcher.ts, mediaManager.ts.' },

  // Col 2: Server
  { id: 'server/index.ts', col: 2, row: 0, color: '#34d399', desc: 'HTTP REST API (/api/games, /api/recommend, /api/auth/*, /api/feedback).' },
  { id: 'server/auth.ts', col: 2, row: 1, color: '#34d399', desc: 'scrypt-паролі, SHA-256 сесії, міграція анонімних даних, аватари.' },
  { id: 'validation + env', col: 2, row: 2, color: '#34d399', desc: 'validation.ts (перевірка JSON) та env.ts (секрети лише на сервері).' },
  { id: 'db/repository.ts', col: 2, row: 3, color: '#34d399', desc: 'Параметризований SQL CRUD для всіх 22 сутностей.' },
  { id: 'ingestion/pipeline', col: 2, row: 4, color: '#34d399', desc: 'rawgProvider.ts, normalizer.ts, reviewAnalyzer.ts, enrichRawg.ts.' },

  // Col 3: Storage & External
  { id: 'data/oasis.db', col: 3, row: 1, color: '#c084fc', desc: 'Реляційна БД SQLite (schema.sql + database.ts, 1 000 збагачених ігор).' },
  { id: 'RAWG / External', col: 3, row: 3, color: '#c084fc', desc: 'RAWG API (лише через CLI sync/enrich) + адаптери Steam/IGDB/YouTube.' },
  { id: 'tests/oasis.test.ts', col: 3, row: 4, color: '#f87171', desc: '24 автотести: ядро, 5 000 ігор, SQLite, API, авторизація, 0 запитів RAWG.' },
];

const GRAPH_EDGES = [
  ['App.tsx', 'Questionnaire.tsx'],
  ['App.tsx', 'Results + Card'],
  ['App.tsx', 'GameDetailModal'],
  ['App.tsx', 'Catalog + Profile'],
  ['App.tsx', 'utils/api.ts'],
  ['Catalog + Profile', 'utils/api.ts'],
  ['utils/api.ts', 'server/index.ts'],
  ['utils/api.ts', 'recommendationEngine'],
  ['server/index.ts', 'recommendationEngine'],
  ['server/index.ts', 'server/auth.ts'],
  ['server/index.ts', 'validation + env'],
  ['server/index.ts', 'db/repository.ts'],
  ['recommendationEngine', 'userContext.ts'],
  ['recommendationEngine', 'explanation + hw'],
  ['recommendationEngine', 'semanticEnrichment'],
  ['server/auth.ts', 'data/oasis.db'],
  ['db/repository.ts', 'data/oasis.db'],
  ['ingestion/pipeline', 'semanticEnrichment'],
  ['ingestion/pipeline', 'db/repository.ts'],
  ['ingestion/pipeline', 'RAWG / External'],
  ['tests/oasis.test.ts', 'recommendationEngine'],
  ['tests/oasis.test.ts', 'server/index.ts'],
];

let selectedGraphNode = null;

function renderFileGraph() {
  const svg = document.getElementById('fileGraphSvg');
  const colX = [24, 270, 520, 768];
  const rowY = [46, 120, 194, 268, 342];
  const nodeW = 192;
  const nodeH = 44;

  const pos = new Map();
  GRAPH_NODES.forEach(n => {
    pos.set(n.id, { x: colX[n.col], y: rowY[n.row], cx: colX[n.col] + nodeW / 2, cy: rowY[n.row] + nodeH / 2 });
  });

  const colHeaders = ['ІНТЕРФЕЙС (UI)', 'ЯДРО (src/core)', 'СЕРВЕР (server/)', 'БД / ДЖЕРЕЛА'];
  const headerSvg = colHeaders
    .map((h, i) => `<text x="${colX[i] + nodeW / 2}" y="22" text-anchor="middle" fill="#98a2b3" font-size="11" font-weight="600">${h}</text>`)
    .join('');

  const related = new Set();
  if (selectedGraphNode) {
    related.add(selectedGraphNode);
    GRAPH_EDGES.forEach(([a, b]) => {
      if (a === selectedGraphNode) related.add(b);
      if (b === selectedGraphNode) related.add(a);
    });
  }

  const edgesSvg = GRAPH_EDGES.map(([from, to]) => {
    const p1 = pos.get(from);
    const p2 = pos.get(to);
    const isHit = selectedGraphNode && (from === selectedGraphNode || to === selectedGraphNode);
    const cls = selectedGraphNode ? (isHit ? 'graph-edge active' : 'graph-edge dimmed') : 'graph-edge';
    const x1 = p1.x + (p2.x > p1.x ? nodeW : p2.x < p1.x ? 0 : nodeW / 2);
    const y1 = p1.cy;
    const x2 = p2.x + (p2.x > p1.x ? 0 : p2.x < p1.x ? nodeW : nodeW / 2);
    const y2 = p2.cy;
    const mx = (x1 + x2) / 2;
    return `<path class="${cls}" d="M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}" fill="none" stroke="rgba(148,163,184,0.32)" stroke-width="1.4" marker-end="url(#arrowHead)" />`;
  }).join('');

  const nodesSvg = GRAPH_NODES.map(n => {
    const p = pos.get(n.id);
    const dimmed = selectedGraphNode && !related.has(n.id);
    const active = selectedGraphNode === n.id;
    return `
      <g class="graph-node ${dimmed ? 'dimmed' : ''}" data-node-id="${n.id}">
        <rect x="${p.x}" y="${p.y}" width="${nodeW}" height="${nodeH}" rx="4"
          fill="${active ? 'rgba(226,164,75,0.22)' : '#151b26'}"
          stroke="${active ? '#e2a44b' : n.color}"
          stroke-width="${active ? '2' : '1.1'}" />
        <text x="${p.cx}" y="${p.cy + 4}" text-anchor="middle" fill="#f1f3f5" font-size="12" font-family="ui-monospace, Consolas, monospace">${n.id}</text>
      </g>
    `;
  }).join('');

  svg.innerHTML = `
    <defs>
      <marker id="arrowHead" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto">
        <polygon points="0 0, 7 3.5, 0 7" fill="rgba(226,164,75,0.65)" />
      </marker>
    </defs>
    ${headerSvg}
    ${edgesSvg}
    ${nodesSvg}
  `;

  const infoBox = document.getElementById('graphInfo');
  if (selectedGraphNode) {
    const node = GRAPH_NODES.find(n => n.id === selectedGraphNode);
    const outgoing = GRAPH_EDGES.filter(([a]) => a === selectedGraphNode).map(([, b]) => b);
    const incoming = GRAPH_EDGES.filter(([, b]) => b === selectedGraphNode).map(([a]) => a);
    infoBox.innerHTML = `
      <strong style="color:var(--amber)">${node.id}</strong> — ${node.desc}<br/>
      ${incoming.length ? `Викликається з: <code>${incoming.join(', ')}</code> · ` : ''}
      ${outgoing.length ? `Використовує: <code>${outgoing.join(', ')}</code>` : ''}
      <span style="margin-left:8px;color:#7dd3fc;cursor:pointer" id="clearGraphSel">(скинути вибір)</span>
    `;
    const clr = document.getElementById('clearGraphSel');
    if (clr) {
      clr.onclick = () => {
        selectedGraphNode = null;
        renderFileGraph();
      };
    }
  } else {
    infoBox.textContent = 'Натисніть на будь-який файл на схемі, щоб підсвітити, від чого він залежить і хто його викликає.';
  }
}

document.getElementById('fileGraphSvg').addEventListener('click', e => {
  const g = e.target.closest('.graph-node');
  if (!g) {
    selectedGraphNode = null;
    renderFileGraph();
    return;
  }
  const id = g.getAttribute('data-node-id');
  selectedGraphNode = selectedGraphNode === id ? null : id;
  renderFileGraph();
});
renderFileGraph();

// --- 6. Full SQLite ER Diagram & Real Data Samples ---
const ER_TABLES = [
  // Catalog & sources
  { id: 'data_sources', x: 16, y: 24, w: 185, h: 68, color: '#c084fc', fields: ['PK id', 'code (UNIQUE)', 'priority, rate_limit'] },
  { id: 'games', x: 240, y: 24, w: 220, h: 120, color: '#e2a44b', fields: ['PK id', 'slug (UNIQUE), name', 'description, release_date', 'metacritic, rating', 'completeness, confidence', 'FK primary_source_id'] },
  { id: 'game_metrics', x: 500, y: 24, w: 215, h: 96, color: '#38bdf8', fields: ['PK/FK game_id', 'difficulty, dynamism', 'is_pausable, open_world', 'session_length_minutes', 'single/multi/coop'] },
  { id: 'emotional_game_profiles', x: 750, y: 24, w: 230, h: 96, color: '#38bdf8', fields: ['PK/FK game_id', '20 ознак ∈ [0, 1]', 'provenance_json', 'overall_confidence', 'model_version'] },

  // M:N Lookups
  { id: 'genres / tags / platforms', x: 16, y: 175, w: 205, h: 86, color: '#94a3b8', fields: ['PK id, name (UNIQUE)', 'M:N game_genres', 'M:N game_tags', 'M:N game_platforms'] },
  { id: 'devs / pubs / mechanics', x: 16, y: 286, w: 205, h: 86, color: '#94a3b8', fields: ['PK id, name (UNIQUE)', 'M:N game_developers', 'M:N game_publishers', 'M:N game_mechanic_links'] },

  // Media, prices, reqs, reviews
  { id: 'game_media & soundtracks', x: 255, y: 182, w: 215, h: 80, color: '#38bdf8', fields: ['PK id, FK game_id', 'media_type, url', 'title, platform, preview'] },
  { id: 'system_requirements', x: 255, y: 286, w: 215, h: 74, color: '#38bdf8', fields: ['PK id, FK game_id', 'platform_code, tier', 'ram_gb, gpu, raw_text'] },
  { id: 'game_prices & reviews', x: 505, y: 182, w: 215, h: 80, color: '#38bdf8', fields: ['FK game_id, store, amount', 'is_free, monetization', 'positive_ratio, reliability'] },

  // Users, Auth, Sessions, Feedback
  { id: 'users', x: 505, y: 315, w: 195, h: 74, color: '#34d399', fields: ['PK id (anon_ / usr_)', 'display_name', 'is_anonymous'] },
  { id: 'auth_accounts & sessions', x: 740, y: 182, w: 240, h: 96, color: '#34d399', fields: ['PK/FK user_id, email', 'password_salt + scrypt', 'avatar_url', 'token_hash (SHA-256)'] },
  { id: 'user_prefs & hardware', x: 740, y: 300, w: 240, h: 80, color: '#34d399', fields: ['PK/FK user_id', 'genres, mechanics, specs', 'favorite_games (M:N)'] },
  { id: 'rec_sessions & results', x: 255, y: 396, w: 260, h: 84, color: '#f87171', fields: ['PK id, FK user_id', 'context_json, target_emotion', 'FK session_id, game_id, D'] },
  { id: 'user_feedback', x: 555, y: 406, w: 230, h: 74, color: '#f87171', fields: ['PK id, FK user_id, game_id', 'FK session_id', 'feedback_type (6 типів)'] },
  { id: 'ingestion_logs', x: 16, y: 406, w: 205, h: 74, color: '#c084fc', fields: ['PK id, source_code', 'status, fetched/updated', 'started_at, finished_at'] },
];

const ER_LINKS = [
  ['data_sources', 'games'],
  ['games', 'game_metrics'],
  ['games', 'emotional_game_profiles'],
  ['genres / tags / platforms', 'games'],
  ['devs / pubs / mechanics', 'games'],
  ['games', 'game_media & soundtracks'],
  ['games', 'system_requirements'],
  ['games', 'game_prices & reviews'],
  ['users', 'auth_accounts & sessions'],
  ['users', 'user_prefs & hardware'],
  ['users', 'rec_sessions & results'],
  ['users', 'user_feedback'],
  ['games', 'rec_sessions & results'],
  ['games', 'user_feedback'],
];

function renderErDiagram() {
  const svg = document.getElementById('erDiagramSvg');
  const map = new Map(ER_TABLES.map(t => [t.id, t]));

  const lines = ER_LINKS.map(([a, b]) => {
    const t1 = map.get(a);
    const t2 = map.get(b);
    const x1 = t1.x + t1.w / 2;
    const y1 = t1.y + t1.h / 2;
    const x2 = t2.x + t2.w / 2;
    const y2 = t2.y + t2.h / 2;
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="rgba(148,163,184,0.28)" stroke-width="1.3" />`;
  }).join('');

  const boxes = ER_TABLES.map(t => {
    const rows = t.fields
      .map((f, i) => `<text x="${t.x + 8}" y="${t.y + 34 + i * 14}" fill="#cbd5e1" font-size="10.5" font-family="ui-monospace, Consolas, monospace">${f}</text>`)
      .join('');
    return `
      <g>
        <rect x="${t.x}" y="${t.y}" width="${t.w}" height="${t.h}" rx="4" fill="#141923" stroke="${t.color}" stroke-width="1.2" />
        <rect x="${t.x}" y="${t.y}" width="${t.w}" height="20" rx="3" fill="rgba(255,255,255,0.06)" />
        <text x="${t.x + 8}" y="${t.y + 14}" fill="${t.color}" font-size="11" font-weight="700" font-family="ui-monospace, Consolas, monospace">${t.id}</text>
        ${rows}
      </g>
    `;
  }).join('');

  svg.innerHTML = lines + boxes;
}

const REAL_SAMPLE_GAMES = [
  { id: 3328, name: 'The Witcher 3: Wild Hunt', release_date: '2015-05-18', metacritic: 92, rating: 4.64, completeness: '65%', confidence: '71%' },
  { id: 3498, name: 'Grand Theft Auto V', release_date: '2013-09-17', metacritic: 92, rating: 4.47, completeness: '77%', confidence: '74%' },
  { id: 4200, name: 'Portal 2', release_date: '2011-04-18', metacritic: 95, rating: 4.57, completeness: '65%', confidence: '70%' },
];

const REAL_SAMPLE_EMOS = [
  { id: 3328, relaxing: 0.374, dynamism: 0.884, tension: 0.494, atmospheric: 1.0, coziness: 0.068, immersion: 0.985, intellectual: 0.455, model: 'oasis-sem-det-2.0.0' },
  { id: 3498, relaxing: 0.164, dynamism: 0.812, tension: 0.037, atmospheric: 0.795, coziness: 0.232, immersion: 0.94, intellectual: 0.455, model: 'oasis-sem-det-2.0.0' },
  { id: 4200, relaxing: 0.339, dynamism: 0.526, tension: 0.037, atmospheric: 0.929, coziness: 0.088, immersion: 0.985, intellectual: 0.707, model: 'oasis-sem-det-2.0.0' },
];

document.getElementById('dbSampleGames').innerHTML = REAL_SAMPLE_GAMES.map(
  g => `<tr><td><code>${g.id}</code></td><td><strong>${g.name}</strong></td><td>${g.release_date}</td><td class="good">${g.metacritic}</td><td>${g.rating}</td><td>${g.completeness}</td><td>${g.confidence}</td></tr>`
).join('');

document.getElementById('dbSampleEmos').innerHTML = REAL_SAMPLE_EMOS.map(
  e => `<tr><td><code>${e.id}</code></td><td>${e.relaxing}</td><td>${e.dynamism}</td><td>${e.tension}</td><td class="warn">${e.atmospheric}</td><td>${e.coziness}</td><td class="good">${e.immersion}</td><td>${e.intellectual}</td><td><code>${e.model}</code></td></tr>`
).join('');

renderErDiagram();
