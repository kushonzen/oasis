export type AppLocale = 'uk' | 'en';

export interface Translations {
  // Header & Landing
  tagline: string;
  navRecommend: string;
  navCatalog: string;
  navProfile: string;
  searching: string;
  loadingCatalog: string;

  // Atmosphere
  morning: string;
  day: string;
  night: string;

  // Questionnaire
  qTitle: string;
  qSubtitle: string;
  modeQuick: string;
  modeAdvanced: string;
  moodLabel: string;
  desiredLabel: string;
  desiredPlaceholder: string;
  skip: string;
  energyLabel: string;
  energyLow: string;
  energyHigh: string;
  timeLabel: string;
  timeAny: string;
  time25: string;
  time45: string;
  time90: string;
  time180: string;
  socialLabel: string;
  socialAny: string;
  socialSolo: string;
  socialCoop: string;
  socialMulti: string;
  pauseLabel: string;
  pauseOptional: string;
  pauseRequired: string;
  budgetLabel: string;
  budgetAny: string;
  budgetFree: string;
  fatigueLabel: string;
  fatigueLow: string;
  fatigueHigh: string;
  focusLabel: string;
  focusAny: string;
  focusGameplay: string;
  focusStory: string;
  relaxLabel: string;
  adrenalineLabel: string;
  escapeLabel: string;
  favGenres: string;
  favGenresPh: string;
  dislikedGenres: string;
  dislikedGenresPh: string;
  mechanics: string;
  mechanicsPh: string;
  settings: string;
  settingsPh: string;
  platforms: string;
  platformsPh: string;
  enforcePlatform: string;
  pcSpecs: string;
  ramPh: string;
  storagePh: string;
  gpuPh: string;
  enforceHardware: string;
  groupWeights: string;
  minScore: string;
  submitBtn: string;
  resetBtn: string;

  // Results
  resultsFound: string;
  resultsEmpty: string;
  analyzed: string;
  excluded: string;
  belowThreshold: string;
  compare: string;
  editRequest: string;

  // Card
  pauseBadge: string;
  details: string;
  trailer: string;

  // Catalog
  searchPlaceholder: string;
  allGenres: string;
  sortName: string;
  sortRelaxing: string;
  sortDynamism: string;
  sortAtmospheric: string;
  sortCompleteness: string;
  pausableOnly: string;
  shownPrefix: string;
  ofFound: string;
  totalInDb: string;
  noCatalogResults: string;
  loadMore: string;
  loading: string;

  // Profile
  profileTitle: string;
  clearAll: string;
  wishlistCount: string;
  feedbackCount: string;
  savedGenresCount: string;
  profileRadarCaption: string;
  profileRadarEmpty: string;
  wishlistTitle: string;
  wishlistEmpty: string;
  wantToPlay: string;
}

const UK: Translations = {
  tagline: 'Підбір ігор під твій настрій прямо зараз',
  navRecommend: 'Підбір',
  navCatalog: 'Каталог',
  navProfile: 'Профіль',
  searching: 'Підбираю ігри під твій настрій...',
  loadingCatalog: 'Відкриваю каталог...',

  morning: 'Ранок',
  day: 'День',
  night: 'Ніч',

  qTitle: 'У що пограти зараз?',
  qSubtitle: 'Можеш вказати, як почуваєшся, і чого хочеться — усе зайве легко пропустити.',
  modeQuick: 'Швидкий',
  modeAdvanced: 'Розширений',
  moodLabel: '1. Як ви почуваєтеся зараз?',
  desiredLabel: '2. Який досвід хочете отримати?',
  desiredPlaceholder: 'Обрати емоції (можна кілька)',
  skip: 'Пропустити',
  energyLabel: 'Рівень енергії',
  energyLow: 'Виснажений',
  energyHigh: 'Готовий до екшену',
  timeLabel: 'Доступний час',
  timeAny: 'Будь-який',
  time25: '≤ 25 хв',
  time45: '≤ 45 хв',
  time90: '≤ 1.5 год',
  time180: 'Весь вечір',
  socialLabel: 'Соціальний контекст',
  socialAny: 'Не важливо',
  socialSolo: 'Один',
  socialCoop: 'Кооп',
  socialMulti: 'Онлайн',
  pauseLabel: 'Можливість паузи',
  pauseOptional: 'Не обов’язково',
  pauseRequired: 'Обов’язково',
  budgetLabel: 'Бюджет',
  budgetAny: 'Будь-який',
  budgetFree: 'Безкоштовно',
  fatigueLabel: 'Рівень втоми',
  fatigueLow: 'Свіжий',
  fatigueHigh: 'Дуже втомлений',
  focusLabel: 'Фокус гри',
  focusAny: 'Не важливо',
  focusGameplay: 'Геймплей',
  focusStory: 'Сюжет',
  relaxLabel: 'Бажання розслабитися',
  adrenalineLabel: 'Бажання адреналіну',
  escapeLabel: 'Зануритися в інший світ',
  favGenres: 'Улюблені жанри',
  favGenresPh: 'Усі жанри',
  dislikedGenres: 'Виключити жанри (жорсткий фільтр)',
  dislikedGenresPh: 'Нічого не виключено',
  mechanics: 'Бажані механіки',
  mechanicsPh: 'Будь-які механіки',
  settings: 'Улюблені сеттинги',
  settingsPh: 'Будь-які сеттинги',
  platforms: 'Платформи',
  platformsPh: 'Будь-які платформи',
  enforcePlatform: 'Суворо виключати ігри без підтвердженої платформи',
  pcSpecs: 'Характеристики ПК (необов’язково)',
  ramPh: 'ОЗП (ГБ)',
  storagePh: 'Вільно (ГБ)',
  gpuPh: 'Рівень відеокарти (пропустити)',
  enforceHardware: 'Виключати ігри вище характеристик ПК',
  groupWeights: 'Важливість груп критеріїв (0 = вимкнути групу)',
  minScore: 'Мінімальний поріг релевантності',
  submitBtn: 'Підібрати ігри зараз',
  resetBtn: 'Скинути',

  resultsFound: 'Ось що підійде на зараз',
  resultsEmpty: 'Нічого точного не знайшлося',
  analyzed: 'Проаналізовано',
  excluded: 'Відсіяно обмеженнями',
  belowThreshold: 'Нижче порогу',
  compare: 'Порівняти',
  editRequest: 'Змінити запит',

  pauseBadge: 'Пауза',
  details: 'Детальніше',
  trailer: 'Дивитися трейлер',

  searchPlaceholder: 'Пошук за назвою або тегом...',
  allGenres: 'Усі жанри',
  sortName: 'Сортування: назва',
  sortRelaxing: 'Найбільш розслаблюючі',
  sortDynamism: 'Найдинамічніші',
  sortAtmospheric: 'Найатмосферніші',
  sortCompleteness: 'За повнотою даних',
  pausableOnly: 'Лише з паузою',
  shownPrefix: 'Показано',
  ofFound: 'з',
  totalInDb: 'всього у базі',
  noCatalogResults: 'За поточними фільтрами ігри не знайдено.',
  loadMore: 'Показати ще',
  loading: 'Завантаження...',

  profileTitle: 'Накопичений профіль',
  clearAll: 'Очистити все',
  wishlistCount: 'У списку бажаного',
  feedbackCount: 'Усього оцінок',
  savedGenresCount: 'Збережені жанри',
  profileRadarCaption: 'Усереднений емоційний портрет за вашими улюбленими та збереженими іграми:',
  profileRadarEmpty: 'Позначте ігри сердечком або оцінкою «Сподобалась» / «Хочу пограти» — тут з’явиться ваш емоційний портрет.',
  wishlistTitle: 'Список бажаного та обране',
  wishlistEmpty: 'Поки порожньо. Натискайте сердечко на картках або «Хочу пограти» у вікні гри.',
  wantToPlay: 'Хочу пограти',
};

const EN: Translations = {
  tagline: 'Find the right game for your mood right now',
  navRecommend: 'Discover',
  navCatalog: 'Catalog',
  navProfile: 'Profile',
  searching: 'Finding the right games for you...',
  loadingCatalog: 'Opening catalog...',

  morning: 'Morning',
  day: 'Day',
  night: 'Night',

  qTitle: 'What do you feel like playing?',
  qSubtitle: 'Pick how you feel and what you want to experience — skip anything you don’t care about.',
  modeQuick: 'Quick',
  modeAdvanced: 'Advanced',
  moodLabel: '1. How are you feeling right now?',
  desiredLabel: '2. What experience do you want?',
  desiredPlaceholder: 'Choose emotions (multi-select)',
  skip: 'Skip',
  energyLabel: 'Energy level',
  energyLow: 'Exhausted',
  energyHigh: 'Ready for action',
  timeLabel: 'Available time',
  timeAny: 'Any',
  time25: '≤ 25 min',
  time45: '≤ 45 min',
  time90: '≤ 1.5 hrs',
  time180: 'All evening',
  socialLabel: 'Social context',
  socialAny: 'Any',
  socialSolo: 'Solo',
  socialCoop: 'Co-op',
  socialMulti: 'Online',
  pauseLabel: 'Pausable?',
  pauseOptional: 'Optional',
  pauseRequired: 'Required',
  budgetLabel: 'Budget',
  budgetAny: 'Any',
  budgetFree: 'Free only',
  fatigueLabel: 'Fatigue level',
  fatigueLow: 'Fresh',
  fatigueHigh: 'Very tired',
  focusLabel: 'Game focus',
  focusAny: 'Any',
  focusGameplay: 'Gameplay',
  focusStory: 'Story',
  relaxLabel: 'Desire to relax',
  adrenalineLabel: 'Desire for adrenaline',
  escapeLabel: 'Escape / immersion',
  favGenres: 'Favorite genres',
  favGenresPh: 'All genres',
  dislikedGenres: 'Exclude genres (hard filter)',
  dislikedGenresPh: 'None excluded',
  mechanics: 'Preferred mechanics',
  mechanicsPh: 'Any mechanics',
  settings: 'Favorite settings',
  settingsPh: 'Any settings',
  platforms: 'Platforms',
  platformsPh: 'Any platforms',
  enforcePlatform: 'Strictly exclude games without confirmed platform',
  pcSpecs: 'PC Specs (optional)',
  ramPh: 'RAM (GB)',
  storagePh: 'Free disk (GB)',
  gpuPh: 'GPU tier (skip)',
  enforceHardware: 'Exclude games above my PC specs',
  groupWeights: 'Criterion group weights (0 = disable group)',
  minScore: 'Minimum relevance threshold',
  submitBtn: 'Find games now',
  resetBtn: 'Reset',

  resultsFound: 'Good fits for right now',
  resultsEmpty: 'No close matches found',
  analyzed: 'Analyzed',
  excluded: 'Filtered out',
  belowThreshold: 'Below threshold',
  compare: 'Compare',
  editRequest: 'Edit request',

  pauseBadge: 'Pause',
  details: 'Details',
  trailer: 'Watch trailer',

  searchPlaceholder: 'Search by title or tag...',
  allGenres: 'All genres',
  sortName: 'Sort: title',
  sortRelaxing: 'Most relaxing',
  sortDynamism: 'Most dynamic',
  sortAtmospheric: 'Most atmospheric',
  sortCompleteness: 'Data completeness',
  pausableOnly: 'Pausable only',
  shownPrefix: 'Showing',
  ofFound: 'of',
  totalInDb: 'total in DB',
  noCatalogResults: 'No games match the current filters.',
  loadMore: 'Load more',
  loading: 'Loading...',

  profileTitle: 'Accumulated profile',
  clearAll: 'Clear all',
  wishlistCount: 'In wishlist',
  feedbackCount: 'Total feedback',
  savedGenresCount: 'Saved genres',
  profileRadarCaption: 'Average emotional portrait based on your favorited and saved games:',
  profileRadarEmpty: 'Heart games or mark them "Liked" / "Want to play" to build your emotional portrait here.',
  wishlistTitle: 'Wishlist & Favorites',
  wishlistEmpty: 'Nothing here yet. Click the heart on game cards or "Want to play" in details.',
  wantToPlay: 'Want to play',
};

export function getTranslations(locale: AppLocale): Translations {
  return locale === 'en' ? EN : UK;
}

const GENRE_LABELS: Record<AppLocale, Record<string, string>> = {
  uk: {
    action: 'Екшен',
    rpg: 'RPG',
    shooter: 'Шутер',
    puzzle: 'Головоломка',
    adventure: 'Пригоди',
    indie: 'Інді',
    platformer: 'Платформер',
    'massively multiplayer': 'MMO',
    sports: 'Спорт',
    racing: 'Перегони',
    simulation: 'Симулятор',
    arcade: 'Аркада',
    casual: 'Казуальні',
    strategy: 'Стратегія',
    fighting: 'Файтинг',
    family: 'Сімейні',
    educational: 'Освітні',
    card: 'Карткові',
    'board games': 'Настільні',
  },
  en: {
    action: 'Action',
    rpg: 'RPG',
    shooter: 'Shooter',
    puzzle: 'Puzzle',
    adventure: 'Adventure',
    indie: 'Indie',
    platformer: 'Platformer',
    'massively multiplayer': 'MMO',
    sports: 'Sports',
    racing: 'Racing',
    simulation: 'Simulation',
    arcade: 'Arcade',
    casual: 'Casual',
    strategy: 'Strategy',
    fighting: 'Fighting',
    family: 'Family',
    educational: 'Educational',
    card: 'Card',
    'board games': 'Board Games',
  },
};

const MECHANIC_LABELS: Record<AppLocale, Record<string, string>> = {
  uk: {
    'open-world': 'Відкритий світ',
    stealth: 'Стелс',
    crafting: 'Крафт і будівництво',
    survival: 'Виживання',
    'turn-based': 'Покрокові бої',
    'real-time-tactics': 'Тактика в реальному часі',
    roguelike: 'Рогалик (Roguelike)',
    metroidvania: 'Метроїдванія',
    deckbuilding: 'Збірка колоди',
    'narrative-choice': 'Сюжетний вибір',
    'souls-like': 'Souls-like',
    'puzzle-solving': 'Розв’язання задач',
    parkour: 'Паркур / платформинг',
    shooter: 'Стрілянина',
    'city-building': 'Містобудування',
    investigation: 'Розслідування',
    'coop-teamwork': 'Командна гра',
  },
  en: {
    'open-world': 'Open World',
    stealth: 'Stealth',
    crafting: 'Crafting & Building',
    survival: 'Survival',
    'turn-based': 'Turn-based',
    'real-time-tactics': 'Real-time Tactics',
    roguelike: 'Roguelike',
    metroidvania: 'Metroidvania',
    deckbuilding: 'Deckbuilding',
    'narrative-choice': 'Narrative Choice',
    'souls-like': 'Souls-like',
    'puzzle-solving': 'Puzzle Solving',
    parkour: 'Parkour / Platforming',
    shooter: 'Shooter',
    'city-building': 'City Building',
    investigation: 'Investigation',
    'coop-teamwork': 'Co-op Teamwork',
  },
};

const SETTING_LABELS: Record<AppLocale, Record<string, string>> = {
  uk: {
    fantasy: 'Фентезі',
    'sci-fi': 'Наукова фантастика',
    space: 'Космос',
    'post-apocalyptic': 'Постапокаліпсис',
    medieval: 'Середньовіччя',
    modern: 'Сучасність',
    'horror-gothic': 'Готика / хорор',
    'war-military': 'Війна / мілітарі',
    noir: 'Нуар',
    nature: 'Природа',
    'retro-pixel': 'Ретро / піксель-арт',
    dystopian: 'Антиутопія',
  },
  en: {
    fantasy: 'Fantasy',
    'sci-fi': 'Sci-Fi',
    space: 'Space',
    'post-apocalyptic': 'Post-Apocalyptic',
    medieval: 'Medieval',
    modern: 'Modern',
    'horror-gothic': 'Gothic / Horror',
    'war-military': 'War / Military',
    noir: 'Noir',
    nature: 'Nature',
    'retro-pixel': 'Retro / Pixel Art',
    dystopian: 'Dystopian',
  },
};

export function translateGenre(key: string, locale: AppLocale): string {
  return GENRE_LABELS[locale][key.toLowerCase()] ?? key;
}

export function translateMechanic(key: string, locale: AppLocale): string {
  return MECHANIC_LABELS[locale][key.toLowerCase()] ?? key;
}

export function translateSetting(key: string, locale: AppLocale): string {
  return SETTING_LABELS[locale][key.toLowerCase()] ?? key;
}
