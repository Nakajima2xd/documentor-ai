(() => {
  "use strict";

  const STORAGE_KEYS = { theme: "documentor-theme", history: "documentor-history-v1", resumeDraft: "documentor-resume-template-v1", workspaceDraft: "documentor-workspace-v1", authToken: "documentor-auth-token-v1", applications: "documentor-applications-v1", resumeVersions: "documentor-resume-versions-v1", reviewSchedule: "documentor-review-schedule-v1", offers: "documentor-offers-v1", offerPriorities: "documentor-offer-priorities-v1" };
  const SITE_ORIGIN = "https://documentor-career-studio.onrender.com";
  const ROUTE_CONFIG = {
    home: {
      path: "/",
      title: "Аудит резюме под вакансию и тренажёр интервью с ИИ | DocuMentor AI",
      description: "Полноценная карьерная платформа с ИИ: проверка резюме и Match Score, конструктор резюме с нуля, голосовой тренажёр интервью, трекер откликов и сравнение офферов."
    },
    analyze: {
      path: "/analyze",
      title: "Проверка резюме под вакансию, ATS и предпросмотр А4 | DocuMentor AI",
      description: "Загрузите резюме и вакансию или импортируйте с hh.kz: расчёт Match Score, пробелы навыков, редактор с Re-score, лист А4 и экспорт в PDF/DOCX."
    },
    builder: {
      path: "/builder",
      title: "Конструктор резюме с нуля с ИИ и экспортом в PDF/DOCX | DocuMentor AI",
      description: "Соберите сильное резюме с нуля по шагам: опыт, учебные проекты, навыки и достижения с предпросмотром А4 и выгрузкой в PDF и Word."
    },
    interview: {
      path: "/interview",
      title: "Голосовой тренажёр собеседования с ИИ и разбором по STAR | DocuMentor AI",
      description: "Практика интервью с ИИ: вопросы под вакансию и готовые IT-треки, флеш-карточки, конструктор STAR-историй, голосовой ответ и эталон 10/10."
    },
    tracker: {
      path: "/tracker",
      title: "Трекер откликов на вакансии и напоминания по этапам | DocuMentor AI",
      description: "Ведите воронку поиска работы от избранного до оффера, получайте напоминания о контакте с рекрутером и готовьте справку о компании."
    },
    offers: {
      path: "/offers",
      title: "Калькулятор и сравнение офферов по зарплате в тенге | DocuMentor AI",
      description: "Сопоставьте предложения о работе по зарплате в тенге, графику, задачам и бонусам с настраиваемой матрицей приоритетов."
    },
    agents: {
      path: "/agents",
      title: "ИИ-агенты и автономный AI Command Center | DocuMentor AI",
      description: "Автономный цифровой офис DocuMentor AI: 8 карьерных и 5 операционных агентов, центр подтверждений, лента событий в реальном времени и уведомления."
    },
    mobile: {
      path: "/mobile",
      title: "Мобильное приложение и QR-доступ для iOS и Android | DocuMentor AI",
      description: "Откройте DocuMentor Mobile по QR-коду на смартфоне или скачайте Android APK: разбор резюме и голосовой тренажёр интервью в кармане."
    }
  };
  let activeRoute = "home";
  const MAX_HISTORY = 5;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const els = {
    resumeText: $("#resumeText"), jobText: $("#jobText"), githubProfile: $("#githubProfile"), resumeFile: $("#resumeFile"), dropZone: $("#dropZone"), fileSelected: $("#fileSelected"),
    fileName: $("#fileName"), fileSize: $("#fileSize"), resumeCharCount: $("#resumeCharCount"), resumeWordCount: $("#resumeWordCount"), jobCharCount: $("#jobCharCount"), jobWordCount: $("#jobWordCount"),
    resumeSourceLabel: $("#resumeSourceLabel"), analyzeButton: $("#analyzeButton"), formError: $("#formError"), results: $("#results"), loading: $("#loadingState"),
    language: $("#languageSelect"), strictness: $("#strictnessSelect"), historyList: $("#historyList"), serverStatus: $("#serverStatus"), modeBadge: $("#modeBadge"), modeLabel: $("#modeLabel"),
    chatForm: $("#chatForm"), chatAnswer: $("#chatAnswer"), sendAnswerButton: $("#sendAnswerButton"), voiceAnswerButton: $("#voiceAnswerButton"), chatMessages: $("#chatMessages"), selectedQuestionText: $("#selectedQuestionText"),
    selectedQuestion: $("#selectedQuestion"), questionList: $("#questionList"), toastRegion: $("#toastRegion"), scoreValue: $("#scoreValue"), scoreArc: $("#scoreArc"), scoreRing: $("#scoreRing"),
    accountDialog: $("#accountDialog"), accountError: $("#accountError"), profileButton: $("#profileButton"), topbarProfileButton: $("#topbarProfileButton"),
    resumeEditor: $("#resumeEditor"), rescoreButton: $("#rescoreButton"), rescoreStatus: $("#rescoreStatus"),
    coverLetterEditor: $("#coverLetterEditor"), generateCoverButton: $("#generateCoverButton"), coverGeneratorStatus: $("#coverGeneratorStatus"),
    flashcardCard: $("#flashcardCard"), flashcardCounter: $("#flashcardCounter"), flashcardTerm: $("#flashcardTerm"), flashcardQuestion: $("#flashcardQuestion"), flashcardAnswer: $("#flashcardAnswer"), flashcardStatus: $("#flashcardStatus"), generateFlashcardsButton: $("#generateFlashcardsButton")
  };

  const PRESETS = {
    frontend: {
      resume: `Алия Садыкова\nFrontend-разработчик · 4 года опыта\n\nОпыт работы\nFrontend-разработчик — BrightLab, 2022 — настоящее время\n• Разрабатывала интерфейсы личного кабинета и каталога на React, TypeScript и Next.js.\n• Подключила REST API, настроила обработку ошибок и состояния загрузки.\n• Переработала общие UI-компоненты и внедрила Storybook для команды из 6 разработчиков.\n• Участвовала в code review, планировании спринтов и поддержке CI/CD.\n\nFrontend-разработчик — PixelNorth, 2020–2022\n• Создавала адаптивные страницы на JavaScript, HTML и CSS.\n• Оптимизировала загрузку изображений и делала интерфейсы доступнее.\n\nНавыки: JavaScript, TypeScript, React, Next.js, HTML, CSS, Git, REST API, Jest, Figma, Agile.\nОбразование: бакалавр информационных систем. Английский — B2.`,
      job: `Frontend-разработчик\n\nМы ищем разработчика в продуктовую команду цифровых сервисов.\n\nЗадачи:\n• Разрабатывать быстрые и доступные интерфейсы на React и TypeScript.\n• Проектировать повторно используемые компоненты, работать с дизайн-системой.\n• Интегрировать REST API и участвовать в архитектурных решениях.\n• Покрывать логику тестами (Jest, Cypress), проводить code review.\n• Работать с Next.js, Git и CI/CD в команде по Scrum.\n\nОжидаем: от 3 лет коммерческого опыта, понимание Web Vitals и accessibility, умение обсуждать решения с дизайнерами и backend-разработчиками. Будут плюсом: GraphQL и Docker.`
    },
    analyst: {
      resume: `Марат Нурланов\nБизнес-аналитик · 5 лет опыта\n\nОпыт работы\nБизнес-аналитик — Qadam Finance, 2021 — настоящее время\n• Собирал и документировал требования для цифровых финансовых продуктов.\n• Проводил интервью со стейкхолдерами, описывал процессы в BPMN и UML.\n• Готовил SQL-выборки и дашборды в Power BI для контроля KPI.\n• Помог команде сократить число возвратов задач благодаря согласованию критериев приемки.\n• Работал в Agile-команде вместе с Product Owner, дизайнерами и разработчиками.\n\nСистемный аналитик — Orda Consulting, 2019–2021\n• Анализировал интеграции REST API и формировал спецификации для команд разработки.\n• Поддерживал backlog и базу знаний в Jira и Confluence.\n\nНавыки: SQL, BPMN, UML, Power BI, REST API, Jira, Excel, stakeholder management, Agile, requirements analysis. Английский — B2.`,
      job: `Бизнес-аналитик\n\nВ продуктовую команду требуется бизнес-аналитик для развития сервисов самообслуживания.\n\nЧем предстоит заниматься:\n• Выявлять, анализировать и приоритизировать требования бизнеса и пользователей.\n• Моделировать процессы с помощью BPMN, описывать сценарии и критерии приемки.\n• Работать с SQL, готовить аналитические отчеты и отслеживать KPI.\n• Сопровождать интеграции REST API и взаимодействовать с разработчиками.\n• Вести backlog в Jira, фасилитировать встречи со стейкхолдерами.\n\nТребования: опыт бизнес-анализа от 3 лет, знание UML, Excel и Power BI, понимание Agile/Scrum. Важны системное мышление, коммуникация и умение объяснять сложные вещи просто. Будут плюсом опыт в fintech и английский B2.`
    },
    sysadmin: {
      resume: `Данияр Ахметов\nСистемный администратор · 6 лет опыта\n\nОпыт работы\nСистемный администратор — Nomad Retail, 2020 — настоящее время\n• Поддерживал инфраструктуру Linux и Windows Server для 250+ пользователей.\n• Администрировал Active Directory, DNS, DHCP и корпоративную сеть TCP/IP.\n• Настроил резервное копирование, мониторинг доступности и регламент инцидентов.\n• Автоматизировал рутинные операции с помощью Bash и Ansible.\n• Поддерживал Docker-сервисы, Nginx и PostgreSQL совместно с командой разработки.\n\nIT-специалист — Steppe Logistics, 2018–2020\n• Подготавливал рабочие места, управлял доступами и решал обращения пользователей.\n• Вёл инвентаризацию оборудования и базу знаний.\n\nНавыки: Linux, Windows Server, Active Directory, DNS, TCP/IP, Docker, Ansible, Bash, Nginx, PostgreSQL, Git, monitoring, cybersecurity. Английский — B1.`,
      job: `Системный администратор\n\nИщем системного администратора в инфраструктурную команду компании.\n\nЗадачи:\n• Поддержка Linux и Windows Server, Active Directory и доменной инфраструктуры.\n• Администрирование DNS, DHCP, сетей TCP/IP и межсетевых экранов.\n• Настройка резервного копирования, мониторинга и управления инцидентами.\n• Автоматизация процессов с помощью Bash или Ansible.\n• Сопровождение Docker, Nginx и PostgreSQL, участие в обновлении инфраструктуры.\n• Поддержка пользователей, ведение технической документации.\n\nТребования: опыт системного администрирования от 3 лет, уверенное знание Linux, Windows Server, сетевых протоколов и принципов cybersecurity. Приветствуются AWS/Azure, Kubernetes, ITIL и английский язык.`
    }
  };

  let selectedFile = null;
  let activeResumeTab = "manual";
  let currentResult = null;
  let currentContext = { resumeText: "", jobText: "", language: "ru", strictness: "standard", githubProfile: "" };
  let activeQuestion = "";
  let authToken = readStoredToken();
  let authUser = null;
  let pendingAvatarData;
  let history = readHistory();
  let draftSaveTimer;
  let workspaceSaveTimer;
  let activeAnalysisController = null;
  let activeRecognition = null;
  let simulationSession = null;
  let currentHistoryEntryId = null;
  let baselineMatchScore = 0;
  let printCleanupTimer = null;
  let flashcards = [];
  let reviewCards = [];
  let flashcardIndex = 0;
  let flashcardsResolvedKey = "";
  let flashcardGenerationSequence = 0;
  let flashcardGenerationPromise = null;
  let applications = [];
  let offers = [];
  let offerPriorities = { salary: 5, schedule: 3, duties: 4, conditions: 3, salaryTarget: 0 };
  let resumeVersions = [];
  let applicationFilter = "all";
  let applicationSearchQuery = "";

  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  }

  function icon(id) {
    return `<svg class="icon" aria-hidden="true"><use href="#${id}"></use></svg>`;
  }

  function wordCount(text) {
    const matches = String(text || "").trim().match(/[\p{L}\p{N}]+(?:[+#.]?[\p{L}\p{N}]+)*/gu);
    return matches ? matches.length : 0;
  }

  function updateCounters() {
    const resume = els.resumeText.value;
    const job = els.jobText.value;
    els.resumeCharCount.textContent = resume.length.toLocaleString("ru-RU");
    els.resumeWordCount.textContent = wordCount(resume).toLocaleString("ru-RU");
    els.jobCharCount.textContent = job.length.toLocaleString("ru-RU");
    els.jobWordCount.textContent = wordCount(job).toLocaleString("ru-RU");
    updateResumeQualitySignals(resume);
    updateAnalysisReadiness();
  }

  function updateResumeQualitySignals(text) {
    const metricsNode = $("#resumeMetricsCount");
    const verbNode = $("#resumeVerbHint");
    if (!metricsNode || !verbNode) return;
    const metrics = (String(text || "").match(/\b\d+(?:[.,]\d+)?\s*(?:%|₸|тг|млн|тыс|x|раза|лет|года|мес|дн|\+)/giu) || []).length;
    const passive = (String(text || "").match(/\b(занимался|занималась|участвовал|участвовала|делал|делала|отвечал за|отвечала за)\b/giu) || []);
    metricsNode.textContent = `Цифры и метрики: ${metrics}`;
    metricsNode.classList.toggle("is-good", metrics >= 3);
    if (!String(text || "").trim()) {
      verbNode.textContent = "Добавьте конкретные результаты (%, ₸, сроки)";
      verbNode.className = "";
    } else if (passive.length) {
      verbNode.textContent = `Слабые глаголы (${passive.slice(0, 2).join(", ")}) — замените на «разработал», «ускорил», «внедрил»`;
      verbNode.className = "is-warn";
    } else if (metrics >= 2) {
      verbNode.textContent = "Сильные формулировки с измеримым результатом ✓";
      verbNode.className = "is-good";
    } else {
      verbNode.textContent = "Добавьте 2–3 цифры достижений (%, время, объём) для усиления ATS";
      verbNode.className = "";
    }
  }

  function updateAnalysisReadiness() {
    const resumeReady = activeResumeTab === "file" ? Boolean(selectedFile) : els.resumeText.value.trim().length >= 80;
    const jobReady = els.jobText.value.trim().length >= 60;
    const githubReady = Boolean(els.githubProfile.value.trim());
    const percent = (Number(resumeReady) + Number(jobReady)) * 50;
    const root = $("#analysisReadiness");
    if (!root) return;
    root.classList.toggle("is-ready", percent === 100);
    $("#readinessPercent").textContent = `${percent}%`;
    $("#readinessBar").style.width = `${percent}%`;
    $(".readiness-track", root).setAttribute("aria-valuenow", String(percent));
    $("#readinessTitle").textContent = percent === 100 ? "Материалы готовы к анализу" : percent === 50 ? "Остался один шаг" : "Подготовьте материалы";
    $("#readinessHint").textContent = !resumeReady && !jobReady ? "Добавьте резюме и описание вакансии. GitHub можно указать по желанию." : !resumeReady ? "Добавьте резюме: вставьте текст или выберите PDF/TXT." : !jobReady ? "Добавьте описание вакансии, чтобы сравнить требования с резюме." : "Отлично — можно запускать анализ. GitHub-профиль поможет дополнить контекст.";
    $("[data-readiness-step=resume]", root).classList.toggle("is-done", resumeReady);
    $("[data-readiness-step=job]", root).classList.toggle("is-done", jobReady);
    $("[data-readiness-step=github]", root).classList.toggle("is-done", githubReady);
  }

  function setTheme(theme) {
    const safeTheme = theme === "dark" ? "dark" : "light";
    document.documentElement.dataset.theme = safeTheme;
    document.querySelector('meta[name="theme-color"]').content = safeTheme === "dark" ? "#121211" : "#f7f6f2";
    try { localStorage.setItem(STORAGE_KEYS.theme, safeTheme); } catch {}
    $("#themeToggle").setAttribute("aria-label", safeTheme === "dark" ? "Включить светлую тему" : "Включить тёмную тему");
  }

  function initTheme() {
    let theme = "light";
    try { theme = localStorage.getItem(STORAGE_KEYS.theme) || "light"; } catch {}
    setTheme(theme);
    $("#themeToggle").addEventListener("click", () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"));
  }

  function readStoredToken() {
    try { return localStorage.getItem(STORAGE_KEYS.authToken) || ""; } catch { return ""; }
  }

  function workspaceHistoryKey() {
    return authUser ? `${STORAGE_KEYS.history}:user:${authUser.id}` : STORAGE_KEYS.history;
  }

  function workspaceDraftKey(user = authUser) {
    return `${STORAGE_KEYS.resumeDraft}:${user?.id || "guest"}`;
  }

  function readWorkspaceState(user = authUser) {
    try {
      const value = JSON.parse(localStorage.getItem(scopedStorageKey(STORAGE_KEYS.workspaceDraft, user)) || "{}");
      return {
        jobText: typeof value.jobText === "string" ? value.jobText : "",
        githubProfile: typeof value.githubProfile === "string" ? value.githubProfile : "",
        language: ["ru", "en", "kk"].includes(value.language) ? value.language : "ru",
        strictness: ["friendly", "standard", "strict"].includes(value.strictness) ? value.strictness : "standard"
      };
    } catch { return { jobText: "", githubProfile: "", language: "ru", strictness: "standard" }; }
  }

  function setDraftSaveStatus(message, state = "saved") {
    const status = $("#draftSaveStatus");
    if (!status) return;
    status.textContent = message;
    status.dataset.state = state;
  }

  function saveWorkspaceState() {
    clearTimeout(workspaceSaveTimer);
    const value = { jobText: els.jobText.value, githubProfile: els.githubProfile.value, language: els.language.value, strictness: els.strictness.value };
    try {
      localStorage.setItem(scopedStorageKey(STORAGE_KEYS.workspaceDraft), JSON.stringify(value));
      setDraftSaveStatus("Черновик сохранён в этом браузере", "saved");
    } catch { setDraftSaveStatus("Не удалось сохранить черновик — проверьте место в браузере", "error"); }
  }

  function scheduleWorkspaceSave() {
    clearTimeout(workspaceSaveTimer);
    if ($("#draftSaveStatus").dataset.state !== "saving") setDraftSaveStatus("Сохраняем черновик…", "saving");
    workspaceSaveTimer = setTimeout(saveWorkspaceState, 250);
  }

  function scopedStorageKey(key, user = authUser) {
    return `${key}:${user?.id || "guest"}`;
  }

  function readScopedList(key, limit) {
    try {
      const parsed = JSON.parse(localStorage.getItem(scopedStorageKey(key)) || "[]");
      if (!Array.isArray(parsed)) return [];
      const rows = parsed.filter((item) => item && typeof item.id === "string").slice(0, limit);
      if (key === STORAGE_KEYS.applications) {
        const demoCopy = {
          "Qadam Digital": ["Frontend-\u0440\u0430\u0437\u0440\u0430\u0431\u043e\u0442\u0447\u0438\u043a", "\u0414\u0435\u043c\u043e-\u0437\u0430\u043f\u0438\u0441\u044c \u00b7 \u0422\u0435\u0445\u043d\u0438\u0447\u0435\u0441\u043a\u043e\u0435 \u0438\u043d\u0442\u0435\u0440\u0432\u044c\u044e. \u041f\u043e\u0432\u0442\u043e\u0440\u0438\u0442\u044c React, TypeScript \u0438 \u0440\u0430\u0441\u0441\u043a\u0430\u0437 \u043e \u043f\u0440\u043e\u0435\u043a\u0442\u0435 TaskFlow."],
          "Nomad Retail": ["\u0411\u0438\u0437\u043d\u0435\u0441-\u0430\u043d\u0430\u043b\u0438\u0442\u0438\u043a", "\u0414\u0435\u043c\u043e-\u0437\u0430\u043f\u0438\u0441\u044c \u00b7 \u0421\u043a\u0440\u0438\u043d\u0438\u043d\u0433 \u0441 \u0440\u0435\u043a\u0440\u0443\u0442\u0435\u0440\u043e\u043c. \u041f\u043e\u0434\u0433\u043e\u0442\u043e\u0432\u0438\u0442\u044c \u043f\u0440\u0438\u043c\u0435\u0440 \u0441\u0431\u043e\u0440\u0430 \u0442\u0440\u0435\u0431\u043e\u0432\u0430\u043d\u0438\u0439."],
          "Arman Cloud": ["\u0421\u0438\u0441\u0442\u0435\u043c\u043d\u044b\u0439 \u0430\u0434\u043c\u0438\u043d\u0438\u0441\u0442\u0440\u0430\u0442\u043e\u0440", "\u0414\u0435\u043c\u043e-\u0437\u0430\u043f\u0438\u0441\u044c \u00b7 \u041e\u0442\u043a\u043b\u0438\u043a \u043e\u0442\u043f\u0440\u0430\u0432\u043b\u0435\u043d, \u043e\u0436\u0438\u0434\u0430\u0435\u0442\u0441\u044f \u043e\u0442\u0432\u0435\u0442."],
          "Kaspian Labs": ["Frontend-\u0440\u0430\u0437\u0440\u0430\u0431\u043e\u0442\u0447\u0438\u043a", "\u0414\u0435\u043c\u043e-\u0437\u0430\u043f\u0438\u0441\u044c \u00b7 \u041f\u0440\u0438\u043c\u0435\u0440 \u0437\u0430\u0432\u0435\u0440\u0448\u0451\u043d\u043d\u043e\u0433\u043e \u044d\u0442\u0430\u043f\u0430."],
          "Orda Systems": ["QA-\u0438\u043d\u0436\u0435\u043d\u0435\u0440", "\u0414\u0435\u043c\u043e-\u0437\u0430\u043f\u0438\u0441\u044c \u00b7 \u0421\u043e\u0445\u0440\u0430\u043d\u0435\u043d\u043e, \u043e\u0442\u043a\u043b\u0438\u043a \u0435\u0449\u0451 \u043d\u0435 \u043e\u0442\u043f\u0440\u0430\u0432\u043b\u0435\u043d."]
        };
        let changed = false;
        rows.forEach((item) => {
          const fixed = demoCopy[item.company];
          if (item.demo && fixed) { item.role = fixed[0]; item.notes = fixed[1]; changed = true; }
        });
        if (changed) localStorage.setItem(scopedStorageKey(key), JSON.stringify(rows));
      }
      return rows;
    } catch { return []; }
  }

  function persistApplications() {
    applications = applications.slice(0, 40);
    try { localStorage.setItem(scopedStorageKey(STORAGE_KEYS.applications), JSON.stringify(applications)); }
    catch { showToast("Не удалось сохранить отклики: проверьте свободное место в браузере.", "warning"); }
    renderApplications();
  }

  function readOfferPriorities(user = authUser) {
    const defaults = { salary: 5, schedule: 3, duties: 4, conditions: 3, salaryTarget: 0 };
    try {
      const saved = JSON.parse(localStorage.getItem(scopedStorageKey(STORAGE_KEYS.offerPriorities, user)) || "{}");
      return Object.fromEntries(Object.entries(defaults).map(([key, fallback]) => [key, Math.min(key === "salaryTarget" ? 100_000_000 : 5, Math.max(key === "salaryTarget" ? 0 : 1, Number(saved[key]) || fallback))]));
    } catch { return defaults; }
  }

  function saveOfferPriorities() {
    try { localStorage.setItem(scopedStorageKey(STORAGE_KEYS.offerPriorities), JSON.stringify(offerPriorities)); }
    catch { showToast("Не удалось сохранить личные приоритеты в браузере.", "warning"); }
    renderOffers();
  }

  const PRIORITY_LABELS = { 1: "Мин · 1/5", 2: "Низко · 2/5", 3: "Важно · 3/5", 4: "Высоко · 4/5", 5: "Макс · 5/5" };

  function syncPrioritySegmentsUI() {
    $$("[data-offer-priority]").forEach((input) => {
      const key = input.dataset.offerPriority;
      const val = Math.max(1, Math.min(5, Number(offerPriorities[key]) || 3));
      input.value = String(val);
      const output = $(`#priority${key[0].toUpperCase()}${key.slice(1)}Value`);
      if (output) output.textContent = PRIORITY_LABELS[val] || `${val} / 5`;
      $$(`[data-priority-target="${key}"] button[data-step-val]`).forEach((btn) => {
        const bVal = Number(btn.dataset.stepVal) || 1;
        btn.classList.toggle("is-filled", bVal <= val);
        btn.classList.toggle("is-current", bVal === val);
      });
    });
  }

  function applyOfferPriorityControls() {
    offerPriorities = readOfferPriorities();
    syncPrioritySegmentsUI();
    $("#offerSalaryTarget").value = offerPriorities.salaryTarget || "";
  }

  function formatSalary(value) {
    return `${Math.round(Number(value) || 0).toLocaleString("ru-RU")} ₸`;
  }

  function offerScore(offer, maxSalary) {
    const salaryGoal = Number(offerPriorities.salaryTarget) || maxSalary || Number(offer.salary) || 1;
    const ratings = {
      salary: Math.min(100, Math.round(Number(offer.salary) / salaryGoal * 100)),
      schedule: Math.max(0, Math.min(5, Number(offer.schedule_rating) || 0)) * 20,
      duties: Math.max(0, Math.min(5, Number(offer.duties_rating) || 0)) * 20,
      conditions: Math.max(0, Math.min(5, Number(offer.conditions_rating) || 0)) * 20
    };
    const weighted = Object.keys(ratings).reduce((total, key) => total + ratings[key] * Number(offerPriorities[key] || 0), 0);
    const weights = Object.keys(ratings).reduce((total, key) => total + Number(offerPriorities[key] || 0), 0) || 1;
    return { score: Math.round(weighted / weights), ratings };
  }

  function persistOffers() {
    offers = offers.slice(0, 30);
    try { localStorage.setItem(scopedStorageKey(STORAGE_KEYS.offers), JSON.stringify(offers)); }
    catch { showToast("Не удалось сохранить предложения в браузере.", "warning"); }
    renderOffers();
  }

  function renderOffers() {
    const list = $("#offerList");
    if (!list) return;
    const count = offers.length;
    $("#offerCount").textContent = `${count} ${count === 1 ? "предложение" : count > 1 && count < 5 ? "предложения" : "предложений"}`;
    if (!count) {
      list.innerHTML = `
        <div class="offer-empty-showcase">
          <div class="offer-empty-badge"><svg class="icon"><use href="#i-spark"/></svg></div>
          <h4>Соберите наглядную матрицу сравнения офферов</h4>
          <p>Добавьте предложения от компаний или загрузите готовый пример (Kaspi.kz, Kolesa Group, Freedom), чтобы увидеть автоматический расчёт лидера по вашим приоритетам.</p>
          <div class="offer-empty-actions">
            <button class="primary-button" type="button" data-seed-demo-offers><svg class="icon"><use href="#i-spark"/></svg>Загрузить 3 демо-оффера (Kaspi · Kolesa · Freedom)</button>
            <button class="secondary-button" type="button" data-open-offer-form>＋ Добавить свой оффер</button>
          </div>
        </div>`;
      return;
    }
    const maxSalary = Math.max(...offers.map((offer) => Number(offer.salary) || 0), 1);
    const targetSalary = Number(offerPriorities.salaryTarget) || 0;
    const scored = offers.map((offer) => ({ offer, ...offerScore(offer, maxSalary) })).sort((a, b) => b.score - a.score || Number(b.offer.salary) - Number(a.offer.salary));
    const bestId = scored[0]?.offer.id;
    list.innerHTML = scored.map(({ offer, score, ratings }, idx) => {
      const isBest = offer.id === bestId;
      const salaryDelta = targetSalary > 0 ? Number(offer.salary) - targetSalary : 0;
      const deltaBadge = targetSalary > 0
        ? `<span class="offer-salary-delta ${salaryDelta >= 0 ? "is-pos" : "is-neg"}">${salaryDelta >= 0 ? "+" : ""}${Math.round(salaryDelta).toLocaleString("ru-RU")} ₸ к цели</span>`
        : `<span class="offer-salary-delta is-neutral">#${idx + 1} в рейтинге</span>`;
      return `
        <article class="offer-card${isBest ? " is-best" : ""}" data-offer-id="${escapeHTML(offer.id)}">
          ${isBest ? `<div class="offer-leader-ribbon"><svg class="icon"><use href="#i-spark"/></svg><span>Лидер по вашим приоритетам</span></div>` : ""}
          <div class="offer-card-heading">
            <div>
              <span class="panel-kicker">${escapeHTML(offer.company)}</span>
              <h4>${escapeHTML(offer.role)}</h4>
              <p class="offer-schedule-pill">${escapeHTML(offer.schedule)}</p>
            </div>
            <div class="offer-card-score-box">
              <span class="offer-card-score" title="Взвешенная оценка по вашим приоритетам">${score}%</span>
              <small>Индекс</small>
            </div>
          </div>

          <div class="offer-salary-block">
            <p class="offer-card-salary">${formatSalary(offer.salary)}<small> / мес</small></p>
            ${deltaBadge}
          </div>

          <div class="offer-meters">
            <div class="offer-meter-row">
              <div class="offer-meter-label"><span>Финансы</span><b>${ratings.salary}%</b></div>
              <div class="offer-meter-track"><span style="width:${Math.min(100, ratings.salary)}%"></span></div>
            </div>
            <div class="offer-meter-row">
              <div class="offer-meter-label"><span>График и формат</span><b>${Math.round(ratings.schedule / 20)} / 5</b></div>
              <div class="offer-meter-track"><span style="width:${ratings.schedule}%"></span></div>
            </div>
            <div class="offer-meter-row">
              <div class="offer-meter-label"><span>Интерес к задачам</span><b>${Math.round(ratings.duties / 20)} / 5</b></div>
              <div class="offer-meter-track"><span style="width:${ratings.duties}%"></span></div>
            </div>
            <div class="offer-meter-row">
              <div class="offer-meter-label"><span>Бонусы и соцпакет</span><b>${Math.round(ratings.conditions / 20)} / 5</b></div>
              <div class="offer-meter-track"><span style="width:${ratings.conditions}%"></span></div>
            </div>
          </div>

          <div class="offer-details-list">
            <div><strong>Стек и задачи:</strong> ${escapeHTML(offer.duties)}</div>
            <div><strong>Условия и бонусы:</strong> ${escapeHTML(offer.conditions || "Базовый соцпакет")}</div>
          </div>

          <div class="offer-card-footer">
            <span>${isBest ? "Оптимальное соотношение зарплаты и условий" : "Взвешенная оценка по вашим весам"}</span>
            <button class="secondary-button" type="button" data-delete-offer="${escapeHTML(offer.id)}">Удалить</button>
          </div>
        </article>`;
    }).join("");
  }

  function seedDemoOffers() {
    const demoItems = [
      {
        id: `offer-kaspi-${Date.now()}`,
        company: "Kaspi.kz",
        role: "Middle / Senior Frontend Developer",
        salary: 950000,
        schedule: "5/2 · Гибрид (Алматы)",
        duties: "Разработка веб-модулей супераппа на React 18 и TypeScript, дизайн-система, оптимизация Web Vitals.",
        conditions: "Годовой бонус до 3 окладов, расширенный ДМС со стоматологией, MacBook Pro M3, питание.",
        schedule_rating: 4,
        duties_rating: 5,
        conditions_rating: 5,
        created_at: new Date().toISOString()
      },
      {
        id: `offer-kolesa-${Date.now() + 1}`,
        company: "Kolesa Group",
        role: "Frontend Engineer (Product Team)",
        salary: 820000,
        schedule: "Гибкий гибрид / удалёнка",
        duties: "Развитие клиентских сервисов Kolesa.kz, микрофронтенды, A/B-эксперименты, покрытие тестами.",
        conditions: "Оплата профильных конференций, ДМС, сильная инженерная культура и менторство, бюджет на спорт.",
        schedule_rating: 5,
        duties_rating: 5,
        conditions_rating: 4,
        created_at: new Date().toISOString()
      },
      {
        id: `offer-freedom-${Date.now() + 2}`,
        company: "Freedom Holding",
        role: "Frontend Developer (Brokerage)",
        salary: 1050000,
        schedule: "5/2 · Офис (Есентай)",
        duties: "Торговый веб-терминал реального времени, WebSockets, графики котировок и личный кабинет инвестора.",
        conditions: "Высокий фиксированный оклад, квартальные премии, корпоративная страховка.",
        schedule_rating: 3,
        duties_rating: 4,
        conditions_rating: 4,
        created_at: new Date().toISOString()
      }
    ];
    offers = demoItems;
    if (!offerPriorities.salaryTarget) {
      offerPriorities.salaryTarget = 800000;
      const targetInput = $("#offerSalaryTarget");
      if (targetInput) targetInput.value = "800000";
      saveOfferPriorities();
    }
    persistOffers();
    showToast("Добавлены 3 реальных демо-оффера (Kaspi.kz, Kolesa Group, Freedom) для сравнения!");
  }

  function saveOffer(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    offers.unshift({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, company: String(values.company || "").trim().slice(0, 120), role: String(values.role || "").trim().slice(0, 160), salary: Math.max(1, Number(values.salary) || 1), schedule: String(values.schedule || "").trim().slice(0, 100), duties: String(values.duties || "").trim().slice(0, 1000), conditions: String(values.conditions || "").trim().slice(0, 1000), schedule_rating: Number(values.schedule_rating) || 3, duties_rating: Number(values.duties_rating) || 3, conditions_rating: Number(values.conditions_rating) || 3, created_at: new Date().toISOString() });
    event.currentTarget.reset();
    event.currentTarget.closest("details").open = false;
    persistOffers();
    showToast("Предложение добавлено в сравнение.");
  }

  function persistReviewCards() {
    reviewCards = reviewCards.slice(0, 120);
    try { localStorage.setItem(scopedStorageKey(STORAGE_KEYS.reviewSchedule), JSON.stringify(reviewCards)); }
    catch { showToast("Не удалось сохранить расписание повторения в браузере.", "warning"); }
  }

  function upsertReviewCards(items) {
    const contextKey = vacancyFingerprint(currentContext.jobText || "current");
    const contextTitle = String(currentContext.jobText || "").split(/\r?\n/u).map((line) => line.trim()).find(Boolean)?.slice(0, 90) || "Текущая вакансия";
    const now = new Date().toISOString();
    const cardsById = new Map(reviewCards.map((card) => [card.id, card]));
    items.forEach((item) => {
      const termKey = vacancyFingerprint(String(item.term || "").toLocaleLowerCase("ru-RU").trim());
      const id = `${contextKey}-${termKey}`;
      const existing = cardsById.get(id);
      cardsById.set(id, { id, term: String(item.term || "").slice(0, 120), question: String(item.question || "").slice(0, 500), answer: String(item.answer || "").slice(0, 1200), context_title: contextTitle, source_key: contextKey, created_at: existing?.created_at || now, due_at: existing?.due_at || now, interval_days: Number(existing?.interval_days) || 0, repetitions: Number(existing?.repetitions) || 0, last_rating: existing?.last_rating || "" });
    });
    reviewCards = [...cardsById.values()].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 120);
    persistReviewCards();
  }

  function dueReviewCards() {
    const now = Date.now();
    return reviewCards.filter((card) => Date.parse(card.due_at || "") <= now).sort((a, b) => Date.parse(a.due_at || "") - Date.parse(b.due_at || ""));
  }

  function updateReviewScheduleStatus(message = "") {
    const status = $("#reviewScheduleStatus");
    if (!status) return;
    const due = dueReviewCards().length;
    status.classList.toggle("is-done", due === 0 && reviewCards.length > 0);
    status.textContent = message || (due ? `По расписанию к повторению сегодня: ${due} ${due === 1 ? "карточка" : "карточек"}. Сложные ответы вернутся раньше.` : reviewCards.length ? "На сегодня всё: следующая дата повторения сохранена." : "Оцените ответ после переворота — сайт запомнит дату следующего повторения.");
  }

  function safeExternalUrl(value) {
    try {
      const url = new URL(String(value || ""));
      return ["https:", "http:"].includes(url.protocol) ? url.href : "";
    } catch { return ""; }
  }

  const APPLICATION_STATUSES = { saved: "В избранном", applied: "Откликнулся", screening: "Скрининг", interview: "Интервью", offer: "Оффер", rejected: "Отказ" };

  function renderApplications() {
    const filter = $("#applicationFilter");
    if (!filter) return;
    const visible = applications.filter((item) => applicationFilter === "all" || item.status === applicationFilter).filter((item) => {
      if (!applicationSearchQuery) return true;
      const searchable = `${item.company || ""} ${item.role || ""} ${item.notes || ""}`.toLocaleLowerCase("ru-RU");
      return searchable.includes(applicationSearchQuery);
    });
    const total = applications.length;
    const interviews = applications.filter((item) => item.status === "interview").length;
    const offers = applications.filter((item) => item.status === "offer").length;
    $("#applicationsSummary").textContent = total
      ? `${total} ${total === 1 ? "вакансия" : "вакансий"} · ${interviews} интервью · ${offers} офферов. Данные хранятся в этом браузере для текущего пространства.`
      : "Сохранённые вакансии и следующие шаги по каждой компании.";
    $("#applicationsNavCount").textContent = String(total);
    const seedButton = $("#seedDemoDataButton");
    if (seedButton) seedButton.hidden = total > 0;
    renderApplicationInsights();
    renderApplicationReminders();
    if (!visible.length) {
      const message = !total ? "Пока нет сохранённых вакансий. Добавьте первую, чтобы вести этапы поиска здесь." : applicationSearchQuery ? "Ничего не найдено. Попробуйте другой запрос или этап." : "Для этого этапа пока нет вакансий.";
      $("#applicationList").innerHTML = `<p class="applications-empty">${message}</p>`;
      return;
    }
    $("#applicationList").innerHTML = visible.map((item) => {
      const url = safeExternalUrl(item.url);
      const followUp = item.follow_up ? new Date(`${item.follow_up}T12:00:00`).toLocaleDateString("ru-RU", { day: "numeric", month: "short", year: "numeric" }) : "Дата контакта не задана";
      const score = item.match_score !== null && item.match_score !== undefined && Number.isFinite(Number(item.match_score)) ? `<span class="application-score">Match Score ${Math.round(Number(item.match_score))}%</span>` : "";
      const notes = item.notes ? `<p class="application-notes">${escapeHTML(item.notes)}</p>` : "";
      const cover = item.cover_letter ? `<details class="application-cover"><summary>Сохранённое сопроводительное письмо</summary><p>${escapeHTML(item.cover_letter)}</p></details>` : "";
      return `<article class="application-card" data-application-id="${escapeHTML(item.id)}"><div class="application-card-main"><div class="application-card-title"><div><span class="panel-kicker">${escapeHTML(item.company || "Компания")}</span><h3>${escapeHTML(item.role || "Должность")}</h3></div>${score}</div><div class="application-card-meta"><span>${escapeHTML(followUp)}</span>${url ? `<a href="${escapeHTML(url)}" target="_blank" rel="noopener noreferrer">Открыть вакансию ${icon("i-arrow")}</a>` : ""}</div>${notes}${cover}</div><div class="application-card-controls"><label>Этап<select data-application-status="${escapeHTML(item.id)}">${Object.entries(APPLICATION_STATUSES).map(([value, label]) => `<option value="${value}"${item.status === value ? " selected" : ""}>${label}</option>`).join("")}</select></label><div class="application-card-actions"><button class="secondary-button" type="button" data-load-application="${escapeHTML(item.id)}">Открыть материалы</button><button class="icon-button subtle-button" type="button" data-delete-application="${escapeHTML(item.id)}" aria-label="Удалить отклик" title="Удалить отклик">${icon("i-trash")}</button></div></div></article>`;
    }).join("");
  }

  function renderApplicationInsights() {
    const stages = [
      ["\u041e\u0442\u043a\u043b\u0438\u043a\u0438", applications.filter((item) => ["applied", "screening", "interview", "offer", "rejected"].includes(item.status)).length],
      ["\u0421\u043a\u0440\u0438\u043d\u0438\u043d\u0433", applications.filter((item) => item.status === "screening").length],
      ["\u0418\u043d\u0442\u0435\u0440\u0432\u044c\u044e", applications.filter((item) => item.status === "interview").length],
      ["\u041e\u0444\u0444\u0435\u0440\u044b", applications.filter((item) => item.status === "offer").length]
    ];
    const sent = stages[0][1];
    const rate = (count) => sent ? Math.round(count / sent * 100) : 0;
    const node = $("#applicationInsights");
    if (!node) return;
    node.innerHTML = stages.map(([label, count], index) => `<article class="insight-metric"><span>${label}</span><strong>${count}</strong><small>${index === 0 ? "\u0432\u0441\u0435\u0433\u043e \u043e\u0442\u043a\u043b\u0438\u043a\u043e\u0432" : `${rate(count)}% \u043e\u0442 \u043e\u0442\u043a\u043b\u0438\u043a\u043e\u0432`}</small></article>`).join("");
  }

  function renderApplicationReminders() {
    const list = $("#remindersList");
    if (!list) return;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const upcoming = applications.filter((item) => item.follow_up && !["offer", "rejected"].includes(item.status)).map((item) => {
      const date = new Date(`${item.follow_up}T12:00:00`);
      const day = new Date(date); day.setHours(0, 0, 0, 0);
      return { item, date, delta: Math.round((day - today) / 86400000) };
    }).sort((a, b) => a.delta - b.delta).slice(0, 5);
    $("#remindersCount").textContent = String(upcoming.filter(({ delta }) => delta <= 2).length);
    list.innerHTML = upcoming.length ? upcoming.map(({ item, date, delta }) => {
      const label = delta < 0 ? `\u041f\u0440\u043e\u0441\u0440\u043e\u0447\u0435\u043d\u043e \u043d\u0430 ${Math.abs(delta)} \u0434\u043d.` : delta === 0 ? "\u0421\u0432\u044f\u0437\u0430\u0442\u044c\u0441\u044f \u0441\u0435\u0433\u043e\u0434\u043d\u044f" : delta === 1 ? "\u0417\u0430\u0432\u0442\u0440\u0430" : `\u0427\u0435\u0440\u0435\u0437 ${delta} \u0434\u043d.`;
      const stamp = date.toLocaleDateString("ru-RU", { day: "numeric", month: "long" });
      return `<article class="reminder-item ${delta <= 0 ? "is-due" : ""}"><span class="reminder-date">${escapeHTML(stamp)}</span><div class="reminder-copy"><strong>${escapeHTML(item.company || "\u041a\u043e\u043c\u043f\u0430\u043d\u0438\u044f")} · ${escapeHTML(item.role || "\u0412\u0430\u043a\u0430\u043d\u0441\u0438\u044f")}</strong><small>${escapeHTML(label)}${item.notes ? ` · ${escapeHTML(item.notes.slice(0, 100))}` : " · \u041f\u0440\u043e\u0432\u0435\u0440\u044c\u0442\u0435 \u0441\u0442\u0430\u0442\u0443\u0441 \u043e\u0442\u043a\u043b\u0438\u043a\u0430 \u0438 \u043d\u0430\u043f\u0438\u0448\u0438\u0442\u0435 \u0440\u0435\u043a\u0440\u0443\u0442\u0435\u0440\u0443"}</small></div><button type="button" class="secondary-button" data-reminder-application="${escapeHTML(item.id)}">\u041e\u0442\u043a\u0440\u044b\u0442\u044c</button></article>`;
    }).join("") : `<p class="reminders-empty">\u0411\u043b\u0438\u0436\u0430\u0439\u0448\u0438\u0445 \u043a\u043e\u043d\u0442\u0430\u043a\u0442\u043e\u0432 \u043d\u0435\u0442. \u0423\u043a\u0430\u0436\u0438\u0442\u0435 \u0434\u0430\u0442\u0443 \u043d\u0430\u043f\u043e\u043c\u0438\u043d\u0430\u043d\u0438\u044f \u043f\u0440\u0438 \u0434\u043e\u0431\u0430\u0432\u043b\u0435\u043d\u0438\u0438 \u0432\u0430\u043a\u0430\u043d\u0441\u0438\u0438.</p>`;
  }

  function addDemoApplications() {
    const demos = [
      { company: "Qadam Digital", role: "Frontend-\u0440\u0430\u0437\u0440\u0430\u0431\u043e\u0442\u0447\u0438\u043a", status: "interview", follow_up: "2026-11-18", url: "https://example.com/jobs/frontend-qadam", notes: "\u0414\u0435\u043c\u043e-\u0437\u0430\u043f\u0438\u0441\u044c \u00b7 \u0422\u0435\u0445\u043d\u0438\u0447\u0435\u0441\u043a\u043e\u0435 \u0438\u043d\u0442\u0435\u0440\u0432\u044c\u044e. \u041f\u043e\u0432\u0442\u043e\u0440\u0438\u0442\u044c React, TypeScript \u0438 \u0440\u0430\u0441\u0441\u043a\u0430\u0437 \u043e \u043f\u0440\u043e\u0435\u043a\u0442\u0435 TaskFlow.", match_score: 82 },
      { company: "Nomad Retail", role: "\u0411\u0438\u0437\u043d\u0435\u0441-\u0430\u043d\u0430\u043b\u0438\u0442\u0438\u043a", status: "screening", follow_up: "2026-11-20", url: "https://example.com/jobs/analyst-nomad", notes: "\u0414\u0435\u043c\u043e-\u0437\u0430\u043f\u0438\u0441\u044c \u00b7 \u0421\u043a\u0440\u0438\u043d\u0438\u043d\u0433 \u0441 \u0440\u0435\u043a\u0440\u0443\u0442\u0435\u0440\u043e\u043c. \u041f\u043e\u0434\u0433\u043e\u0442\u043e\u0432\u0438\u0442\u044c \u043f\u0440\u0438\u043c\u0435\u0440 \u0441\u0431\u043e\u0440\u0430 \u0442\u0440\u0435\u0431\u043e\u0432\u0430\u043d\u0438\u0439.", match_score: 74 },
      { company: "Arman Cloud", role: "\u0421\u0438\u0441\u0442\u0435\u043c\u043d\u044b\u0439 \u0430\u0434\u043c\u0438\u043d\u0438\u0441\u0442\u0440\u0430\u0442\u043e\u0440", status: "applied", follow_up: "2026-11-24", url: "https://example.com/jobs/sysadmin-arman", notes: "\u0414\u0435\u043c\u043e-\u0437\u0430\u043f\u0438\u0441\u044c \u00b7 \u041e\u0442\u043a\u043b\u0438\u043a \u043e\u0442\u043f\u0440\u0430\u0432\u043b\u0435\u043d, \u043e\u0436\u0438\u0434\u0430\u0435\u0442\u0441\u044f \u043e\u0442\u0432\u0435\u0442.", match_score: 68 },
      { company: "Kaspian Labs", role: "Frontend-\u0440\u0430\u0437\u0440\u0430\u0431\u043e\u0442\u0447\u0438\u043a", status: "offer", follow_up: "", url: "https://example.com/jobs/frontend-kaspian", notes: "\u0414\u0435\u043c\u043e-\u0437\u0430\u043f\u0438\u0441\u044c \u00b7 \u041f\u0440\u0438\u043c\u0435\u0440 \u0437\u0430\u0432\u0435\u0440\u0448\u0451\u043d\u043d\u043e\u0433\u043e \u044d\u0442\u0430\u043f\u0430.", match_score: 91 },
      { company: "Orda Systems", role: "QA-\u0438\u043d\u0436\u0435\u043d\u0435\u0440", status: "saved", follow_up: "2026-11-21", url: "https://example.com/jobs/qa-orda", notes: "\u0414\u0435\u043c\u043e-\u0437\u0430\u043f\u0438\u0441\u044c \u00b7 \u0421\u043e\u0445\u0440\u0430\u043d\u0435\u043d\u043e, \u043e\u0442\u043a\u043b\u0438\u043a \u0435\u0449\u0451 \u043d\u0435 \u043e\u0442\u043f\u0440\u0430\u0432\u043b\u0435\u043d.", match_score: null }
    ];
    const existing = new Set(applications.map((item) => `${item.company}|${item.role}`));
    const additions = demos.filter((item) => !existing.has(`${item.company}|${item.role}`)).map((item) => ({ ...item, id: `demo-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, created_at: new Date().toISOString(), demo: true }));
    if (!additions.length) return showToast("\u0414\u0435\u043c\u043e-\u0434\u0430\u043d\u043d\u044b\u0435 \u0443\u0436\u0435 \u0434\u043e\u0431\u0430\u0432\u043b\u0435\u043d\u044b.", "warning");
    applications = [...additions, ...applications].slice(0, 40);
    persistApplications();
    showToast(`\u0414\u043e\u0431\u0430\u0432\u043b\u0435\u043d\u043e \u0434\u0435\u043c\u043e-\u0432\u0430\u043a\u0430\u043d\u0441\u0438\u0439: ${additions.length}. \u0418\u0445 \u043c\u043e\u0436\u043d\u043e \u0443\u0434\u0430\u043b\u0438\u0442\u044c \u043e\u0442\u0434\u0435\u043b\u044c\u043d\u043e.`);
  }

  function vacancyFingerprint(text) {
    let hash = 2166136261;
    const source = String(text || "").toLocaleLowerCase("ru-RU").replace(/\s+/gu, " ").trim();
    for (let index = 0; index < source.length; index += 1) { hash ^= source.charCodeAt(index); hash = Math.imul(hash, 16777619); }
    return (hash >>> 0).toString(36);
  }

  function persistResumeVersions() {
    resumeVersions = resumeVersions.slice(0, 30);
    try { localStorage.setItem(scopedStorageKey(STORAGE_KEYS.resumeVersions), JSON.stringify(resumeVersions)); }
    catch { showToast("Не удалось сохранить версии резюме в браузере.", "warning"); }
    renderResumeVersions();
  }

  function saveResumeVersion(score, resumeText = els.resumeEditor.value) {
    const text = String(resumeText || "").trim();
    const jobText = String(currentContext.jobText || "").trim();
    if (!text || !jobText) return;
    const jobKey = vacancyFingerprint(jobText);
    const numericScore = score !== null && score !== undefined && Number.isFinite(Number(score)) ? Math.round(Number(score)) : null;
    const duplicate = resumeVersions.find((item) => item.job_key === jobKey && item.resume_text === text && item.match_score === numericScore);
    if (duplicate) return renderResumeVersions();
    const role = jobText.split(/\r?\n/u).map((line) => line.trim()).find(Boolean) || "Вакансия";
    resumeVersions.unshift({ id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, created_at: new Date().toISOString(), job_key: jobKey, role: role.slice(0, 100), resume_text: text, match_score: numericScore });
    persistResumeVersions();
  }

  function renderResumeVersions() {
    const from = $("#resumeVersionFrom");
    const to = $("#resumeVersionTo");
    if (!from || !to) return;
    const jobKey = vacancyFingerprint(currentContext.jobText);
    const matching = resumeVersions.filter((item) => item.job_key === jobKey);
    const options = matching.map((item) => `<option value="${escapeHTML(item.id)}">${escapeHTML(dateLabel(item.created_at))} · ${item.match_score === null ? "без оценки" : `${item.match_score}%`} · ${escapeHTML(item.role)}</option>`).join("");
    from.innerHTML = options;
    to.innerHTML = options;
    if (matching.length > 1) { from.value = matching[1].id; to.value = matching[0].id; }
    const message = matching.length < 2
      ? "Сохраните ещё одну версию или выполните Re-score, чтобы сравнить изменения. Версии другой вакансии не смешиваются."
      : `${matching.length} версий для этой вакансии. Текст сохраняется локально в вашем пространстве.`;
    $("#resumeVersionsStatus").textContent = message;
    $("#resumeVersionDiffOutput").innerHTML = "";
    $("#compareResumeVersionsButton").disabled = matching.length < 2;
  }

  function compareResumeVersions() {
    const from = resumeVersions.find((item) => item.id === $("#resumeVersionFrom").value);
    const to = resumeVersions.find((item) => item.id === $("#resumeVersionTo").value);
    if (!from || !to || from.id === to.id) return showToast("Выберите две разные версии резюме.", "warning");
    const previous = new Set(String(from.resume_text || "").split(/\r?\n/u).map((line) => line.trim()).filter(Boolean));
    const next = new Set(String(to.resume_text || "").split(/\r?\n/u).map((line) => line.trim()).filter(Boolean));
    const added = [...next].filter((line) => !previous.has(line));
    const removed = [...previous].filter((line) => !next.has(line));
    const scoreDelta = from.match_score !== null && from.match_score !== undefined && to.match_score !== null && to.match_score !== undefined && Number.isFinite(Number(from.match_score)) && Number.isFinite(Number(to.match_score)) ? Number(to.match_score) - Number(from.match_score) : null;
    const scoreClass = scoreDelta === null ? "is-neutral" : scoreDelta > 0 ? "is-up" : scoreDelta < 0 ? "is-down" : "is-neutral";
    const scoreLabel = scoreDelta === null ? "Оценки Match Score нет у одной из версий" : `${from.match_score}% → ${to.match_score}%`;
    const scoreChange = scoreDelta === null ? "Сравнение баллов недоступно" : `${scoreDelta > 0 ? "+" : ""}${scoreDelta} п.п. ${scoreDelta > 0 ? "к предыдущей версии" : scoreDelta < 0 ? "к предыдущей версии" : "без изменений"}`;
    const list = (items, kind, empty) => items.length ? `<ul>${items.slice(0, 30).map((line, index) => `<li class="${kind}" style="--diff-index:${Math.min(index, 12)}">${escapeHTML(line)}</li>`).join("")}</ul>` : `<p>${empty}</p>`;
    const output = $("#resumeVersionDiffOutput");
    output.innerHTML = `<div class="version-compare-summary ${scoreClass}"><div class="version-compare-score"><small>Match Score</small><strong>${escapeHTML(scoreLabel)}</strong><span>${escapeHTML(scoreChange)}</span></div><div class="version-change-counts"><span class="added-count"><b>+${added.length}</b> добавлено</span><span class="removed-count"><b>−${removed.length}</b> удалено</span></div></div><div class="version-diff-columns"><section><h4>Новые строки <span>${added.length}</span></h4>${list(added, "diff-added", "Новых строк нет — текст совпадает.")}</section><section><h4>Удалённые строки <span>${removed.length}</span></h4>${list(removed, "diff-removed", "Строки из этой версии не удалялись.")}</section></div><div class="version-compare-actions"><p>Загрузите выбранную версию в редактор, чтобы продолжить работу с ней.</p><button class="secondary-button" type="button" data-restore-resume-version="${escapeHTML(to.id)}">Открыть версию в редакторе</button></div>`;
    output.classList.remove("is-animated");
    void output.offsetWidth;
    output.classList.add("is-animated");
  }

  function restoreResumeVersion(versionId) {
    const version = resumeVersions.find((item) => item.id === versionId);
    if (!version) return showToast("Эта версия уже недоступна.", "warning");
    els.resumeEditor.value = String(version.resume_text || "");
    els.resumeText.value = els.resumeEditor.value;
    currentContext = { ...currentContext, resumeText: els.resumeEditor.value };
    updateResumeCompleteness(els.resumeEditor.value);
    updateCounters();
    saveResumeDraft();
    showToast("Версия открыта в редакторе. Нажмите Re-score, чтобы пересчитать соответствие.");
    els.resumeEditor.focus({ preventScroll: true });
    els.resumeEditor.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function updateResumeCompleteness(sourceOverride = null) {
    const root = $("#resumeCompleteness");
    if (!root) return;
    const source = String(sourceOverride ?? (activeResumeTab === "manual" ? els.resumeText.value : currentContext.resumeText || "")).trim();
    if (!source) { root.hidden = true; return; }
    const text = source.toLocaleLowerCase("ru-RU");
    const sections = [
      /(?:e-?mail|телефон|контакт|linkedin|github|портфолио|\+?\d[\d\s().-]{7,})/iu,
      /(?:опыт работы|опыт|experience|work history|профессиональный опыт)/iu,
      /(?:навыки|ключевые компетенц|skills|технологии|инструменты)/iu,
      /(?:образование|education|университет|колледж|обучение)/iu,
      /(?:достижен|результат|проект|portfolio|achievements|projects|\d+\s*%)/iu
    ];
    const count = sections.filter((pattern) => pattern.test(text)).length;
    const progress = Math.round((count / sections.length) * 100);
    $("#resumeCompletenessValue").textContent = `${count} из ${sections.length} разделов`;
    $("#resumeCompletenessBar").style.width = `${progress}%`;
    $(".completeness-track", root).setAttribute("aria-valuenow", String(count));
    $("#resumeCompletenessNote").textContent = count === sections.length
      ? "Основные блоки найдены. Проверьте, что каждый содержит точные и актуальные сведения."
      : "Подсказка по структуре: проверьте, есть ли контакты, опыт, навыки, образование и результаты/проекты.";
    root.hidden = false;
  }

  function openApplicationDialog() {
    const form = $("#applicationForm");
    form.reset();
    const firstLine = (els.jobText.value || currentContext.jobText).split(/\r?\n/u).map((line) => line.trim()).find(Boolean) || "";
    form.elements.namedItem("role").value = firstLine.slice(0, 160);
    if (!$("#applicationDialog").open) $("#applicationDialog").showModal();
  }

  function saveApplication(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget).entries());
    const manualResume = String(els.resumeText.value || "").trim();
    const editorResume = String(els.resumeEditor.value || "").trim();
    const resumeText = (activeResumeTab === "manual" && manualResume && manualResume !== String(currentContext.resumeText || "").trim()
      ? manualResume : editorResume || manualResume || currentContext.resumeText).trim();
    const jobText = String(els.jobText.value || currentContext.jobText || "").trim();
    const resultIsCurrent = Boolean(currentResult && jobText === currentContext.jobText && resumeText === String(currentResult.resume_text || currentContext.resumeText || "").trim());
    const application = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      company: String(values.company || "").trim(), role: String(values.role || "").trim(),
      url: safeExternalUrl(values.url), company_website: String(values.company_website || "").trim().startsWith("https://") ? safeExternalUrl(values.company_website) : "", status: APPLICATION_STATUSES[values.status] ? values.status : "saved",
      follow_up: String(values.follow_up || ""), notes: String(values.notes || "").trim().slice(0, 1500),
      match_score: resultIsCurrent ? Number(currentResult.match_score) : null,
      job_text: jobText,
      resume_text: resumeText,
      cover_letter: resultIsCurrent ? String(els.coverLetterEditor.value || currentResult?.cover_letter || "").trim() : ""
    };
    applications.unshift(application);
    persistApplications();
    $("#applicationDialog").close();
    showToast("Вакансия добавлена в ваши отклики.");
  }

  function openApplicationMaterials(id) {
    const item = applications.find((application) => application.id === id);
    if (!item) return;
    if (item.resume_text) {
      els.resumeText.value = item.resume_text;
      els.resumeEditor.value = item.resume_text;
      clearSelectedFile();
      setResumeTab("manual");
    }
    if (item.job_text) els.jobText.value = item.job_text;
    updateCounters();
    updateResumeCompleteness();
    saveResumeDraft();
    saveWorkspaceState();
    currentContext = { resumeText: item.resume_text || "", jobText: item.job_text || "", language: els.language.value, strictness: els.strictness.value, githubProfile: "" };
    currentResult = null;
    currentHistoryEntryId = null;
    els.results.hidden = true;
    resetInterviewChrome();
    showToast("Материалы вакансии восстановлены. Запустите анализ, чтобы обновить оценку.");
    $("#analyzer").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  async function downloadResumeDocx(resumeText, button) {
    const text = String(resumeText || "").trim();
    if (!text) return showToast("Сначала добавьте текст резюме.", "warning");
    const original = button.innerHTML;
    button.disabled = true;
    try {
      const response = await fetch("/api/export/resume-docx", {
        method: "POST", headers: { "Content-Type": "application/json", Accept: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
        body: JSON.stringify({ resume_text: text })
      });
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error || "Не удалось подготовить DOCX-файл.");
      }
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = "DocuMentor-resume.docx";
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      showToast("Резюме скачано в формате DOCX.");
    } catch (error) { showToast(error.message || "Ошибка экспорта DOCX.", "warning"); }
    finally { button.disabled = false; button.innerHTML = original; }
  }

  function saveResumeDraft() {
    clearTimeout(draftSaveTimer);
    try {
      localStorage.setItem(workspaceDraftKey(), els.resumeText.value);
      setDraftSaveStatus("Черновик сохранён в этом браузере", "saved");
    } catch { setDraftSaveStatus("Не удалось сохранить черновик — проверьте место в браузере", "error"); }
  }

  function scheduleDraftSave() {
    clearTimeout(draftSaveTimer);
    if ($("#draftSaveStatus").dataset.state !== "saving") setDraftSaveStatus("Сохраняем черновик…", "saving");
    draftSaveTimer = setTimeout(() => { saveResumeDraft(); saveWorkspaceState(); }, 240);
  }

  function readResumeDraft(user = authUser) {
    try { return localStorage.getItem(workspaceDraftKey(user)) || ""; } catch { return ""; }
  }

  function saveAuthToken(token) {
    authToken = token || "";
    try {
      if (authToken) localStorage.setItem(STORAGE_KEYS.authToken, authToken);
      else localStorage.removeItem(STORAGE_KEYS.authToken);
    } catch {}
  }

  function readHistory() {
    try {
      const data = JSON.parse(localStorage.getItem(workspaceHistoryKey()) || "[]");
      return Array.isArray(data) ? data.filter((entry) => entry && entry.result && typeof entry.id === "string").slice(0, MAX_HISTORY) : [];
    } catch { return []; }
  }

  function persistHistory() {
    try { localStorage.setItem(workspaceHistoryKey(), JSON.stringify(history.slice(0, MAX_HISTORY))); }
    catch { showToast("Историю не удалось сохранить — возможно, заполнено хранилище браузера.", "warning"); }
    renderHistory();
  }

  function dateLabel(timestamp) {
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) return "Недавно";
    return new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(date);
  }

  function renderHistory() {
    if (!history.length) {
      els.historyList.innerHTML = '<p class="history-empty">Ваши последние проверки появятся здесь.</p>';
      return;
    }
    els.historyList.innerHTML = history.map((entry) => `<button class="history-item" type="button" data-history-id="${escapeHTML(entry.id)}" title="Открыть проверку"><span class="history-score">${Number(entry.result.match_score) || 0}</span><span class="history-copy"><strong>${escapeHTML(entry.title || "Анализ резюме")}</strong><small>${escapeHTML(dateLabel(entry.createdAt))}</small></span></button>`).join("");
  }

  function paintAvatar(element, imageData, initial) {
    if (!element) return;
    element.textContent = imageData ? "" : initial;
    element.classList.toggle("has-avatar", Boolean(imageData));
    element.style.backgroundImage = imageData ? `url("${imageData}")` : "";
  }

  function updateAvatarDisplays() {
    const initial = Array.from((authUser?.name || "D").trim())[0]?.toLocaleUpperCase("ru-RU") || "D";
    const imageData = pendingAvatarData !== undefined ? pendingAvatarData : (authUser?.avatar_data || "");
    paintAvatar($("#sidebarAvatar"), imageData, initial);
    paintAvatar($("#topbarProfileAvatar") || $("#topbarProfileButton"), imageData, initial);
    paintAvatar($("#profileAvatar"), imageData, initial);
    const removeButton = $("#removeProfileAvatarButton");
    if (removeButton) removeButton.hidden = !imageData;
  }

  function updateProfileCompleteness() {
    const fields = ["#profileName", "#profileEmail", "#profileRole", "#profileLocation", "#profileDesiredLevel", "#profileWorkMode", "#profileEmploymentType"];
    const complete = fields.filter((selector) => $(selector)?.value.trim()).length;
    const percent = Math.round(complete / fields.length * 100);
    const label = $("#profileCompletionLabel");
    const bar = $("#profileCompletionBar");
    if (label) label.textContent = `${complete}/${fields.length} (${percent}%)`;
    if (bar) bar.style.width = `${percent}%`;
  }

  function renderAccountChrome() {
    const name = authUser?.name || "\u0412\u043e\u0439\u0442\u0438";
    const userNameEl = $("#sidebarUserName");
    const userStatusEl = $("#sidebarUserStatus");
    if (userNameEl) userNameEl.textContent = name;
    if (userStatusEl) userStatusEl.textContent = authUser?.email || "\u041b\u0438\u0447\u043d\u044b\u0439 \u043a\u0430\u0431\u0438\u043d\u0435\u0442";
    $("#topbarProfileButton")?.setAttribute("aria-label", authUser ? `\u041d\u0430\u0441\u0442\u0440\u043e\u0439\u043a\u0438 \u0430\u043a\u043a\u0430\u0443\u043d\u0442\u0430: ${name}` : "\u0412\u043e\u0439\u0442\u0438 \u0438\u043b\u0438 \u0441\u043e\u0437\u0434\u0430\u0442\u044c \u0430\u043a\u043a\u0430\u0443\u043d\u0442");
    $("#profileButton")?.setAttribute("aria-label", authUser ? `\u041d\u0430\u0441\u0442\u0440\u043e\u0439\u043a\u0438 \u0430\u043a\u043a\u0430\u0443\u043d\u0442\u0430: ${name}` : "\u041e\u0442\u043a\u0440\u044b\u0442\u044c \u0432\u0445\u043e\u0434 \u0432 \u043b\u0438\u0447\u043d\u044b\u0439 \u043a\u0430\u0431\u0438\u043d\u0435\u0442");
    $("#accountStatusDot")?.classList.toggle("guest-dot", !authUser);
    if (authUser) {
      $("#profileDisplayName").textContent = authUser.name;
      $("#profileDisplayEmail").textContent = authUser.email;
      $("#profileName").value = authUser.name;
      $("#profileEmail").value = authUser.email;
      $("#profileRole").value = authUser.target_role || "";
      $("#profileLocation").value = authUser.location || "";
      $("#profileDesiredLevel").value = authUser.desired_level || "";
      $("#profileWorkMode").value = authUser.work_mode || "";
      $("#profileEmploymentType").value = authUser.employment_type || "";
      $("#profileSalaryExpectation").value = authUser.salary_expectation_kzt || "";
      const lastLogin = new Date(authUser.last_login_at || authUser.created_at);
      $("#profileLastLogin").textContent = Number.isNaN(lastLogin.getTime()) ? "\u2014" : new Intl.DateTimeFormat("ru-RU", { dateStyle: "medium", timeStyle: "short" }).format(lastLogin);
      updateProfileCompleteness();
    }
    updateAvatarDisplays();
  }
  function cancelActiveAnalysis() {
    if (!activeAnalysisController) return;
    const controller = activeAnalysisController;
    activeAnalysisController = null;
    controller.abort();
    els.loading.hidden = true;
    els.analyzeButton.disabled = false;
    $("#quickAnalyzeButton").disabled = false;
    $("#analyzeButton span").textContent = "Разобрать резюме";
  }

  function switchWorkspace(user) {
    cancelActiveAnalysis();
    clearTimeout(draftSaveTimer);
    clearTimeout(workspaceSaveTimer);
    saveResumeDraft();
    saveWorkspaceState();
    authUser = user || null;
    pendingAvatarData = undefined;
    history = readHistory();
    applications = readScopedList(STORAGE_KEYS.applications, 40);
    resumeVersions = readScopedList(STORAGE_KEYS.resumeVersions, 30);
    reviewCards = readScopedList(STORAGE_KEYS.reviewSchedule, 120);
    offers = readScopedList(STORAGE_KEYS.offers, 30);
    applyOfferPriorityControls();
    applicationFilter = "all";
    applicationSearchQuery = "";
    $("#applicationFilter").value = "all";
    $("#applicationSearch").value = "";
    clearSelectedFile();
    setResumeTab("manual");
    els.resumeText.value = readResumeDraft();
    const workspace = readWorkspaceState();
    els.jobText.value = workspace.jobText;
    els.language.value = workspace.language;
    els.strictness.value = workspace.strictness;
    els.results.hidden = true;
    els.loading.hidden = true;
    currentResult = null;
    currentHistoryEntryId = null;
    resetInterviewChrome();
    currentContext = { resumeText: "", jobText: workspace.jobText, language: workspace.language, strictness: workspace.strictness, githubProfile: workspace.githubProfile };
    els.githubProfile.value = workspace.githubProfile;
    ensureRichStarterWorkspace();
    renderHistory();
    renderApplications();
    renderOffers();
    renderResumeVersions();
    renderAccountChrome();
    updateCounters();
    updateResumeCompleteness();
    const initialEntry = history[0];
    if (initialEntry?.result) {
      currentHistoryEntryId = initialEntry.id;
      renderResult(initialEntry.result, { baselineMatchScore: initialEntry.baselineMatchScore, keepScroll: true, keepView: true });
      populateStarterInterviewDemo();
    }
    window.dispatchEvent(new CustomEvent("dm:auth-change", { detail: { user: authUser } }));
  }

  function setAccountAuthTab(tabName) {
    const mode = tabName === "register" ? "register" : tabName === "forgot" ? "forgot" : "login";
    const login = mode === "login";
    const isForgot = mode === "forgot";
    const tabs = $("#accountTabs");
    if (tabs) tabs.hidden = isForgot;
    $("#loginAccountTab").classList.toggle("active", login);
    $("#registerAccountTab").classList.toggle("active", mode === "register");
    $("#loginAccountTab").setAttribute("aria-selected", String(login));
    $("#registerAccountTab").setAttribute("aria-selected", String(mode === "register"));
    $("#loginForm").hidden = !login;
    $("#registerForm").hidden = mode !== "register";
    const forgotForm = $("#forgotPasswordForm");
    if (forgotForm) forgotForm.hidden = !isForgot;
    if (isForgot) {
      $("#accountDialogTitle").textContent = "Восстановление пароля";
      $("#accountDialogCopy").textContent = "Укажите ваш email или логин — мы создадим 6-значный код для смены пароля.";
      const idInput = $("#forgotIdentifier");
      if (idInput && !idInput.value.trim()) {
        idInput.value = $("#loginIdentifier")?.value.trim() || "";
      }
      const notice = $("#forgotCodeNotice");
      const step2 = $("#forgotResetStep");
      const sendBtn = $("#forgotSendCodeButton");
      if (notice) { notice.hidden = true; notice.replaceChildren(); }
      if (step2) step2.hidden = true;
      if (sendBtn) sendBtn.innerHTML = `Получить 6-значный код ${icon("i-arrow")}`;
    } else {
      $("#accountDialogTitle").textContent = login ? "Рады вас видеть" : "Создайте своё пространство";
      $("#accountDialogCopy").textContent = login ? "Войдите, чтобы открыть свою историю и шаблон резюме." : "Создайте аккаунт — ваши материалы будут разделены по пользователям.";
    }
    clearAccountError();
  }

  function openAccountDialog() {
    pendingAvatarData = undefined;
    clearAccountError();
    const isSignedIn = Boolean(authUser);
    $("#accountAuthView").hidden = isSignedIn;
    $("#accountProfileView").hidden = !isSignedIn;
    $("#accountDialogTitle").textContent = isSignedIn ? "Настройки аккаунта" : "Рады вас видеть";
    $("#accountDialogCopy").textContent = isSignedIn ? "Обновите данные профиля, целевую должность или пароль." : "Войдите, чтобы открыть свою историю и шаблон резюме.";
    $("#accountEyebrow").textContent = isSignedIn ? "ВАШ ПРОФИЛЬ" : "ЛИЧНЫЙ КАБИНЕТ";
    if (!isSignedIn) setAccountAuthTab("login");
    else renderAccountChrome();
    els.accountDialog.showModal();
  }

  function clearAccountError() {
    els.accountError.hidden = true;
    els.accountError.textContent = "";
  }

  function showAccountError(message) {
    els.accountError.textContent = message;
    els.accountError.hidden = false;
  }

  async function sendAccountRequest(url, options = {}) {
    const headers = new Headers(options.headers || {});
    if (options.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
    if (authToken) headers.set("Authorization", `Bearer ${authToken}`);
    let response;
    try { response = await fetch(url, { ...options, headers }); }
    catch {
      const error = new Error("Не удалось связаться с сервером. Проверьте подключение к интернету и попробуйте ещё раз.");
      error.status = 0;
      throw error;
    }
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      const error = new Error("Сервис аккаунтов временно недоступен. Обновите страницу через минуту.");
      error.status = response.status || 404;
      throw error;
    }
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      const error = new Error(payload.error || "Не удалось выполнить запрос.");
      error.status = response.status;
      throw error;
    }
    return payload;
  }

  function acceptSignedInSession(payload) {
    saveAuthToken(payload.token);
    switchWorkspace(payload.user);
    els.accountDialog.close();
    showToast(`Добро пожаловать, ${payload.user.name}!`);
  }

  async function restoreAccountSession() {
    if (!authToken) return;
    try {
      const payload = await sendAccountRequest("/api/auth/me");
      switchWorkspace(payload.user);
    } catch (error) {
      if (error.status === 401) saveAuthToken("");
      renderAccountChrome();
    }
  }

  async function submitLogin(event) {
    event.preventDefault();
    clearAccountError();
    const form = new FormData(event.currentTarget);
    try {
      const payload = await sendAccountRequest("/api/auth/login", { method: "POST", body: JSON.stringify({ identifier: form.get("identifier"), password: form.get("password") }) });
      acceptSignedInSession(payload);
    } catch (error) { showAccountError(error.message || "Не удалось войти в аккаунт."); }
  }

  async function submitRegistration(event) {
    event.preventDefault();
    clearAccountError();
    const formEl = event.currentTarget;
    const form = new FormData(formEl);
    const password = String(form.get("password") || "");
    if (password !== String(form.get("password_confirm") || "")) return showAccountError("Пароли не совпадают.");
    try {
      const payload = await sendAccountRequest("/api/auth/register", { method: "POST", body: JSON.stringify({ name: form.get("name"), email: form.get("email"), target_role: form.get("target_role"), password }) });
      formEl.reset();
      acceptSignedInSession(payload);
    } catch (error) { showAccountError(error.message || "Не удалось создать аккаунт."); }
  }

  async function requestForgotPasswordCode() {
    clearAccountError();
    const identifier = $("#forgotIdentifier")?.value.trim() || "";
    if (!identifier) return showAccountError("Введите email или логин аккаунта.");
    const sendBtn = $("#forgotSendCodeButton");
    const prevHtml = sendBtn?.innerHTML || "";
    if (sendBtn) { sendBtn.disabled = true; sendBtn.textContent = "Отправляем код…"; }
    try {
      const payload = await sendAccountRequest("/api/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ identifier })
      });
      const notice = $("#forgotCodeNotice");
      if (notice) {
        notice.replaceChildren();
        const msgEl = document.createElement("span");
        msgEl.textContent = payload.message || "Код подтверждения создан.";
        notice.appendChild(msgEl);
        if (payload.delivery === "demo" && payload.demo_code) {
          const codeRow = document.createElement("div");
          codeRow.className = "account-reset-code-row";
          const codeBadge = document.createElement("code");
          codeBadge.className = "account-reset-code";
          codeBadge.textContent = payload.demo_code;
          const fillBtn = document.createElement("button");
          fillBtn.type = "button";
          fillBtn.className = "account-reset-fill";
          fillBtn.textContent = "Подставить код";
          fillBtn.addEventListener("click", () => {
            const codeInput = $("#forgotCode");
            if (codeInput) {
              codeInput.value = payload.demo_code;
              $("#forgotNewPassword")?.focus();
            }
          });
          codeRow.append(codeBadge, fillBtn);
          notice.appendChild(codeRow);
        }
        notice.hidden = false;
      }
      const step2 = $("#forgotResetStep");
      if (step2) step2.hidden = false;
      if (sendBtn) sendBtn.innerHTML = `Отправить код повторно ${icon("i-arrow")}`;
      $("#forgotCode")?.focus();
    } catch (error) {
      if (sendBtn && prevHtml) sendBtn.innerHTML = prevHtml;
      showAccountError(error.message || "Не удалось сформировать код восстановления.");
    } finally {
      if (sendBtn) sendBtn.disabled = false;
    }
  }

  async function submitForgotPasswordReset(event) {
    event.preventDefault();
    const formEl = event.currentTarget;
    const step2 = $("#forgotResetStep");
    if (step2?.hidden) {
      await requestForgotPasswordCode();
      return;
    }
    clearAccountError();
    const identifier = $("#forgotIdentifier")?.value.trim() || "";
    const code = $("#forgotCode")?.value.replace(/\s+/g, "").trim() || "";
    const newPassword = $("#forgotNewPassword")?.value || "";
    const confirmPassword = $("#forgotNewPasswordConfirm")?.value || "";
    if (!identifier) return showAccountError("Введите email или логин.");
    if (!/^\d{6}$/.test(code)) return showAccountError("Введите 6-значный код подтверждения.");
    if (newPassword.length < 8) return showAccountError("Новый пароль должен содержать не менее 8 символов.");
    if (newPassword !== confirmPassword) return showAccountError("Новые пароли не совпадают.");
    const submitBtn = $("#forgotResetSubmitButton");
    if (submitBtn) submitBtn.disabled = true;
    try {
      const payload = await sendAccountRequest("/api/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ identifier, code, new_password: newPassword })
      });
      formEl.reset();
      acceptSignedInSession(payload);
      showToast("Пароль обновлён! Вы вошли в аккаунт.");
    } catch (error) {
      showAccountError(error.message || "Не удалось сбросить пароль.");
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  async function submitProfile(event) {
    event.preventDefault();
    clearAccountError();
    const newPassword = $("#profileNewPassword").value;
    const passwordConfirm = $("#profilePasswordConfirm").value;
    if (newPassword && newPassword !== passwordConfirm) return showAccountError("Новый пароль и подтверждение не совпадают.");
    if (!newPassword && passwordConfirm) return showAccountError("Введите новый пароль или очистите поле подтверждения.");
    const body = {
      name: $("#profileName").value,
      email: $("#profileEmail").value,
      target_role: $("#profileRole").value,
      location: $("#profileLocation").value,
      desired_level: $("#profileDesiredLevel").value,
      work_mode: $("#profileWorkMode").value,
      employment_type: $("#profileEmploymentType").value,
      salary_expectation_kzt: $("#profileSalaryExpectation").value
    };
    if (pendingAvatarData !== undefined) body.avatar_data = pendingAvatarData;
    if (newPassword) {
      body.new_password = newPassword;
      body.current_password = $("#currentPassword").value;
    }
    try {
      const payload = await sendAccountRequest("/api/auth/profile", { method: "PUT", body: JSON.stringify(body) });
      authUser = payload.user;
      pendingAvatarData = undefined;
      renderAccountChrome();
      $("#currentPassword").value = "";
      $("#profileNewPassword").value = "";
      $("#profilePasswordConfirm").value = "";
      showToast("Настройки аккаунта сохранены.");
    } catch (error) { showAccountError(error.message || "Не удалось сохранить изменения."); }
  }

  function prepareAvatarFile(file) {
    if (!file || !["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      throw new Error("\u0412\u044b\u0431\u0435\u0440\u0438\u0442\u0435 \u0444\u043e\u0442\u043e \u0432 \u0444\u043e\u0440\u043c\u0430\u0442\u0435 PNG, JPG \u0438\u043b\u0438 WebP.");
    }
    if (file.size > 5 * 1024 * 1024) throw new Error("\u0424\u0430\u0439\u043b \u0441\u043b\u0438\u0448\u043a\u043e\u043c \u0431\u043e\u043b\u044c\u0448\u043e\u0439. \u041c\u0430\u043a\u0441\u0438\u043c\u0443\u043c 5 \u041c\u0411.");
    return new Promise((resolve, reject) => {
      const sourceUrl = URL.createObjectURL(file);
      const image = new Image();
      image.onload = () => {
        URL.revokeObjectURL(sourceUrl);
        if (image.naturalWidth > 12000 || image.naturalHeight > 12000) return reject(new Error("\u0418\u0437\u043e\u0431\u0440\u0430\u0436\u0435\u043d\u0438\u0435 \u0441\u043b\u0438\u0448\u043a\u043e\u043c \u0431\u043e\u043b\u044c\u0448\u043e\u0435."));
        const edge = 384;
        const scale = Math.max(edge / image.naturalWidth, edge / image.naturalHeight);
        const canvas = document.createElement("canvas");
        canvas.width = edge;
        canvas.height = edge;
        const context = canvas.getContext("2d");
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, edge, edge);
        const width = image.naturalWidth * scale;
        const height = image.naturalHeight * scale;
        context.drawImage(image, (edge - width) / 2, (edge - height) / 2, width, height);
        let data = canvas.toDataURL("image/jpeg", 0.82);
        if (data.length > 340000) {
          canvas.width = 256;
          canvas.height = 256;
          const smallScale = Math.max(256 / image.naturalWidth, 256 / image.naturalHeight);
          const smallWidth = image.naturalWidth * smallScale;
          const smallHeight = image.naturalHeight * smallScale;
          context.fillStyle = "#ffffff";
          context.fillRect(0, 0, 256, 256);
          context.drawImage(image, (256 - smallWidth) / 2, (256 - smallHeight) / 2, smallWidth, smallHeight);
          data = canvas.toDataURL("image/jpeg", 0.68);
        }
        if (data.length > 340000) return reject(new Error("\u041d\u0435 \u0443\u0434\u0430\u043b\u043e\u0441\u044c \u0441\u0436\u0430\u0442\u044c \u0444\u043e\u0442\u043e. \u0412\u044b\u0431\u0435\u0440\u0438\u0442\u0435 \u0434\u0440\u0443\u0433\u043e\u0435."));
        resolve(data);
      };
      image.onerror = () => { URL.revokeObjectURL(sourceUrl); reject(new Error("\u041d\u0435 \u0443\u0434\u0430\u043b\u043e\u0441\u044c \u043e\u0442\u043a\u0440\u044b\u0442\u044c \u044d\u0442\u043e \u0438\u0437\u043e\u0431\u0440\u0430\u0436\u0435\u043d\u0438\u0435.")); };
      image.src = sourceUrl;
    });
  }

  async function handleProfileAvatarChange(event) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    clearAccountError();
    try {
      pendingAvatarData = await prepareAvatarFile(file);
      updateAvatarDisplays();
      showToast("\u0424\u043e\u0442\u043e \u0433\u043e\u0442\u043e\u0432\u043e \u043a \u0441\u043e\u0445\u0440\u0430\u043d\u0435\u043d\u0438\u044e");
    } catch (error) {
      showAccountError(error.message);
    } finally {
      input.value = "";
    }
  }

  async function endOtherSessions() {
    clearAccountError();
    try {
      await sendAccountRequest("/api/auth/logout-others", { method: "POST" });
      showToast("\u0414\u0440\u0443\u0433\u0438\u0435 \u0441\u0435\u0430\u043d\u0441\u044b \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043d\u044b");
    } catch (error) {
      showAccountError(error.message || "\u041d\u0435 \u0443\u0434\u0430\u043b\u043e\u0441\u044c \u0437\u0430\u0432\u0435\u0440\u0448\u0438\u0442\u044c \u0441\u0435\u0430\u043d\u0441\u044b.");
    }
  }

  function exportProfileData() {
    if (!authUser) return;
    const readJson = (key, fallback) => {
      try { return JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback)); }
      catch { return fallback; }
    };
    const bundle = {
      exported_at: new Date().toISOString(),
      account: authUser,
      resume_history: history,
      resume_template: localStorage.getItem(workspaceDraftKey()) || "",
      workspace_preferences: readJson(scopedStorageKey(STORAGE_KEYS.workspaceDraft), {}),
      applications,
      resume_versions: resumeVersions
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `documentor-data-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("\u0412\u0430\u0448\u0438 \u0434\u0430\u043d\u043d\u044b\u0435 \u0441\u043a\u0430\u0447\u0430\u043d\u044b");
  }
  async function signOut() {
    try { await sendAccountRequest("/api/auth/logout", { method: "POST" }); } catch {}
    saveAuthToken("");
    switchWorkspace(null);
    els.accountDialog.close();
    showToast("Вы вышли из аккаунта.");
  }

  async function deleteAccount() {
    if (!window.confirm("Удалить аккаунт и его данные? Это действие нельзя отменить.")) return;
    try {
      await sendAccountRequest("/api/auth/account", { method: "DELETE" });
      const deletedId = authUser.id;
      saveAuthToken("");
      switchWorkspace(null);
      try {
        localStorage.removeItem(`${STORAGE_KEYS.history}:user:${deletedId}`);
        localStorage.removeItem(`${STORAGE_KEYS.resumeDraft}:${deletedId}`);
        localStorage.removeItem(`${STORAGE_KEYS.workspaceDraft}:${deletedId}`);
        localStorage.removeItem(`${STORAGE_KEYS.applications}:${deletedId}`);
        localStorage.removeItem(`${STORAGE_KEYS.resumeVersions}:${deletedId}`);
      } catch {}
      els.accountDialog.close();
      showToast("Аккаунт и его локальные данные удалены.");
    } catch (error) { showAccountError(error.message || "Не удалось удалить аккаунт."); }
  }

  function showToast(message, kind = "success") {
    const duplicate = [...els.toastRegion.querySelectorAll(".toast")].find((item) => item.textContent.trim() === String(message).trim());
    if (duplicate) return;
    const node = document.createElement("div");
    node.className = "toast";
    node.innerHTML = `${icon(kind === "warning" ? "i-alert" : "i-check")}<span>${escapeHTML(message)}</span>`;
    els.toastRegion.append(node);
    setTimeout(() => node.remove(), 2800);
  }

  function showError(message) {
    els.formError.textContent = message;
    els.formError.hidden = false;
    els.formError.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function clearError() {
    els.formError.hidden = true;
    els.formError.textContent = "";
  }

  function setResumeTab(name) {
    activeResumeTab = name;
    const manual = name === "manual";
    $("#manualTab").classList.toggle("active", manual);
    $("#fileTab").classList.toggle("active", !manual);
    $("#manualTab").setAttribute("aria-selected", String(manual));
    $("#fileTab").setAttribute("aria-selected", String(!manual));
    $("#manualPanel").hidden = !manual;
    $("#filePanel").hidden = manual;
    els.resumeSourceLabel.textContent = manual ? "Текст резюме" : (selectedFile ? selectedFile.name : "Файл не выбран");
    updateResumeCompleteness();
    updateAnalysisReadiness();
  }

  function clearSelectedFile() {
    selectedFile = null;
    els.resumeFile.value = "";
    els.fileSelected.hidden = true;
    els.dropZone.hidden = false;
    els.resumeSourceLabel.textContent = "Текст резюме";
    updateAnalysisReadiness();
  }

  function setSelectedFile(file) {
    if (!file) return;
    const extension = file.name.split(".").pop().toLowerCase();
    if (!["pdf", "txt"].includes(extension)) {
      showError("Поддерживаются только файлы PDF и TXT.");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      showError("Файл слишком большой. Максимальный размер — 8 МБ.");
      return;
    }
    clearError();
    selectedFile = file;
    els.fileName.textContent = file.name;
    els.fileSize.textContent = `${(file.size / 1024).toFixed(file.size > 1024 * 1024 ? 0 : 1)} КБ · будет обработан при анализе`;
    els.fileSelected.hidden = false;
    els.dropZone.hidden = true;
    els.resumeSourceLabel.textContent = file.name;
    setResumeTab("file");
    updateAnalysisReadiness();
  }

  function renderList(node, values, emptyLabel) {
    const list = Array.isArray(values) ? values.filter((item) => typeof item === "string" && item.trim()) : [];
    node.innerHTML = list.length ? list.map((item) => `<li>${escapeHTML(item)}</li>`).join("") : `<li>${escapeHTML(emptyLabel)}</li>`;
  }

  function renderChips(node, values, type, emptyLabel) {
    const list = Array.isArray(values) ? values.filter((item) => typeof item === "string" && item.trim()) : [];
    $(type === "found" ? "#matchedCount" : "#missingCount").textContent = String(list.length);
    if (!list.length) {
      node.innerHTML = `<span class="empty-chip">${escapeHTML(emptyLabel)}</span>`;
      return;
    }
    if (type === "missing") {
      node.innerHTML = list.map((item) => `<button type="button" class="chip chip-missing chip-actionable" data-insert-skill="${escapeHTML(item)}" title="Нажмите, чтобы добавить «${escapeHTML(item)}» в редактор резюме и пересчитать балл">+ ${escapeHTML(item)}</button>`).join("");
    } else {
      node.innerHTML = list.map((item) => `<span class="chip chip-${type}">${escapeHTML(item)}</span>`).join("");
    }
  }

  function renderRequirementAnalysis(items, matchedKeywords = [], missingKeywords = []) {
    const supplied = Array.isArray(items) ? items : [];
    const requirements = supplied.length ? supplied.slice(0, 12) : [
      ...matchedKeywords.map((requirement) => ({ requirement, status: "matched", evidence: "Ключевой термин найден в резюме.", next_step: "Добавьте к нему проект, вашу роль и подтверждаемый результат." })),
      ...missingKeywords.map((requirement) => ({ requirement, status: "missing", evidence: "Прямое упоминание в резюме не найдено.", next_step: "Добавляйте навык только при наличии реального опыта; иначе закрепите его в учебном проекте." }))
    ].slice(0, 12);
    const count = requirements.length;
    $("#requirementsCount").textContent = `${count} ${count === 1 ? "требование" : count > 1 && count < 5 ? "требования" : "требований"}`;
    $("#requirementsList").innerHTML = requirements.length ? requirements.map((item) => {
      const matched = item.status === "matched";
      return `<article class="requirement-item ${matched ? "is-matched" : "is-missing"}"><div class="requirement-title"><span class="requirement-status">${matched ? "Совпадает" : "Пробел"}</span><h4>${escapeHTML(item.requirement || "Требование")}</h4></div><div class="requirement-detail"><span>Что видно в резюме</span><p>${escapeHTML(item.evidence || (matched ? "Термин найден." : "Подтверждение не найдено."))}</p></div><div class="requirement-detail requirement-next"><span>Что сделать</span><p>${escapeHTML(item.next_step || "Уточните проект, личный вклад и проверяемый результат." )}</p></div></article>`;
    }).join("") : `<p class="requirements-empty">Не удалось выделить навыки из текста вакансии. Проверьте, что добавлен полный список требований, а не только название должности.</p>`;
  }

  function animateScore(score) {
    const target = Math.min(100, Math.max(0, Number(score) || 0));
    const circumference = 2 * Math.PI * 51;
    els.scoreArc.style.strokeDasharray = String(circumference);
    els.scoreArc.style.strokeDashoffset = String(circumference);
    els.scoreRing.classList.remove("score-low", "score-mid", "score-high");
    els.scoreRing.classList.add(target < 50 ? "score-low" : target < 75 ? "score-mid" : "score-high");
    const caption = $("#scoreCaption");
    caption.className = "score-caption";
    if (target < 50) { caption.textContent = "Есть над чем поработать"; caption.classList.add("low"); }
    else if (target < 75) { caption.textContent = "Хорошая основа"; }
    else { caption.textContent = "Сильное совпадение"; caption.classList.add("good"); }
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const startTime = performance.now();
    const duration = reducedMotion ? 0 : 950;
    const tick = (now) => {
      const progress = duration ? Math.min(1, (now - startTime) / duration) : 1;
      const eased = 1 - Math.pow(1 - progress, 3);
      els.scoreValue.textContent = String(Math.round(target * eased));
      els.scoreArc.style.strokeDashoffset = String(circumference * (1 - (target * eased) / 100));
      if (progress < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  function renderRewrites(items) {
    const list = Array.isArray(items) ? items.filter((item) => item?.before && item?.after).slice(0, 6) : [];
    $("#rewriteList").innerHTML = list.length ? list.map((item, index) => `<article class="rewrite-card"><div class="rewrite-side before"><div class="rewrite-side-label"><span class="label-dot"></span>СЕЙЧАС</div><p>${escapeHTML(item.before)}</p></div><div class="rewrite-side after"><div class="rewrite-side-label"><span class="label-dot"></span>ВАРИАНТ</div><p>${escapeHTML(item.after)}</p>${item.note ? `<small class="rewrite-note">${escapeHTML(item.note)}</small>` : ""}<div class="rewrite-actions-row"><button type="button" class="rewrite-copy rewrite-apply" data-apply-rewrite="${index}">+ Вставить в резюме</button><button type="button" class="rewrite-copy" data-copy-index="${index}">${icon("i-copy")}Скопировать</button></div></div></article>`).join("") : '<p class="empty-chip">Нет примеров для переписывания.</p>';
  }

  function renderQuestions(items) {
    simulationSession = null;
    $("#simulationProgress").hidden = true;
    $("#simulationNextButton").hidden = true;
    const list = Array.isArray(items) ? items.filter((item) => item?.question).slice(0, 8) : [];
    $("#questionTabCount").textContent = String(list.length);
    $("#interviewNavCount").textContent = String(list.length || "—");
    setChatLiveStatus("Можно начинать");
    els.questionList.innerHTML = list.map((item, index) => `<article class="question-card"><div class="question-top"><span class="question-number">${String(index + 1).padStart(2, "0")}</span><div class="question-main"><strong>${escapeHTML(item.question)}</strong><div class="question-actions"><button type="button" class="question-hint-toggle" data-hint-index="${index}" aria-expanded="false" aria-controls="hint-${index}">${icon("i-help")}Подсказка</button><button type="button" class="practice-question-button" data-question-index="${index}">${icon("i-message")}Потренировать ответ</button></div></div></div><p class="question-hint" id="hint-${index}" hidden>${escapeHTML(item.hint || "Подготовьте ответ по структуре STAR.")}</p></article>`).join("");
    activeQuestion = "";
    els.selectedQuestionText.textContent = list.length ? "Выберите вопрос выше или начните симуляцию." : "Вопросы не найдены. Попробуйте новый анализ.";
    els.chatAnswer.value = "";
    els.chatAnswer.disabled = true;
    els.sendAnswerButton.disabled = true;
    els.voiceAnswerButton.disabled = true;
    els.chatMessages.innerHTML = "";
    stopVoiceInput();
  }

  function isGenericFlashcardAnswer(answer) {
    return !String(answer || "").trim() || String(answer).trim().length < 80 || /^(?:проверьте себя|дайте определение|назовите практический сценарий|self-check|define the concept|check yourself|өзіңізді тексеріңіз)/iu.test(String(answer).trim());
  }

  function flashcardContextKey() {
    const terms = [...(currentResult?.missing_keywords || []), ...(currentResult?.matched_keywords || [])].slice(0, 6);
    return JSON.stringify([authUser?.id || "guest", currentHistoryEntryId || "current", currentContext.language, currentContext.jobText, terms]);
  }

  function ensureFlashcardReviewControls() {
    const navigation = $(".flashcard-navigation");
    if (navigation && !$("#flashcardReviewActions")) navigation.insertAdjacentHTML("afterend", '<div class="flashcard-review-actions" id="flashcardReviewActions" hidden><p>Оцените, насколько легко вспомнили ответ. Сложные темы сайт предложит раньше.</p><div><button class="secondary-button" type="button" data-review-rating="hard">Сложно · завтра</button><button class="secondary-button" type="button" data-review-rating="good">Нормально · через 3 дня</button><button class="primary-button" type="button" data-review-rating="easy">Знаю · через неделю</button></div></div><p class="review-schedule-status" id="reviewScheduleStatus" aria-live="polite"></p>');
    const question = $("#flashcardQuestion");
    if (question && !$("#flashcardContext")) question.insertAdjacentHTML("beforebegin", '<span class="flashcard-context-label" id="flashcardContext"></span>');
  }

  function renderFlashcards(items, missingKeywords = [], matchedKeywords = [], mode = "") {
    ensureFlashcardReviewControls();
    const provided = Array.isArray(items) ? items.filter((item) => item?.term && item?.question && item?.answer) : [];
    const terms = (missingKeywords.length ? missingKeywords : matchedKeywords).filter(Boolean).slice(0, 6);
    const currentCards = provided.length ? provided.slice(0, 8) : (terms.length ? terms : ["Ключевое требование вакансии"]).map((term) => ({
      term,
      question: currentContext.language === "en" ? `How does ${term} work, and when would you use it?` : currentContext.language === "kk" ? `${term} қалай жұмыс істейді және оны қашан қолданасыз?` : `Как работает ${term} и когда вы примените этот навык?`,
      answer: currentContext.language === "en" ? `In this role, ${term} should be explained through its purpose in the work process and a concrete example. Describe the expected input and outcome, then name a practical check or limitation. Do not claim personal experience unless you can support it.` : currentContext.language === "kk" ? `Бұл рөлде ${term} ұғымын жұмыс процесіндегі мақсаты және нақты мысал арқылы түсіндіріңіз. Күтілетін кіріс пен нәтижені, содан кейін тексеру тәсілін немесе шектеуін атаңыз. Растай алмайтын тәжірибені өзіңізге телімеңіз.` : `В этой вакансии ${term} важно объяснить через его назначение в рабочем процессе и конкретный типовой пример. Опишите ожидаемый вход и результат, затем назовите способ проверки или ограничение. Не заявляйте о личном опыте, если не можете его подтвердить.`
    }));
    upsertReviewCards(currentCards);
    const currentSourceKey = vacancyFingerprint(currentContext.jobText || "current");
    const dueCards = dueReviewCards();
    flashcards = dueCards.length ? dueCards : reviewCards.filter((card) => card.source_key === currentSourceKey).slice(0, 8);
    if (!flashcards.length) flashcards = currentCards;
    const hasUsefulAnswers = flashcards.length > 0 && flashcards.every((item) => !isGenericFlashcardAnswer(item.answer));
    const resolvedMode = mode || (currentResult?.flashcards_mode || (currentResult?.mode === "ai" && hasUsefulAnswers ? "ai" : "fallback"));
    els.flashcardStatus.className = `flashcard-ai-status${resolvedMode === "ai" && hasUsefulAnswers ? " is-ready" : resolvedMode === "loading" ? " is-loading" : resolvedMode === "fallback" ? " is-fallback" : ""}`;
    els.flashcardStatus.textContent = resolvedMode === "loading"
      ? "ИИ готовит ответы по навыкам из этой вакансии…"
      : resolvedMode === "ai" && hasUsefulAnswers
        ? "Ответы сгенерированы ИИ по требованиям вакансии. Перед интервью сверьте примеры со своим опытом."
        : resolvedMode === "fallback"
          ? "Показаны объяснения по темам. Если ИИ подключён, нажмите кнопку, чтобы получить персональные ответы."
          : "Нажмите кнопку, чтобы получить содержательные ответы с примерами.";
    flashcardIndex = 0;
    els.flashcardCard.classList.remove("is-flipped");
    els.flashcardCard.setAttribute("aria-pressed", "false");
    renderCurrentFlashcard();
    updateReviewScheduleStatus();
    if (!$("#interviewPanel").hidden && (!hasUsefulAnswers || resolvedMode !== "ai")) window.setTimeout(() => ensureFlashcardAnswers(), 0);
  }

  async function ensureFlashcardAnswers(force = false) {
    if (!currentResult || !currentContext.jobText) return;
    const key = flashcardContextKey();
    const existing = Array.isArray(currentResult.flashcards) ? currentResult.flashcards : flashcards;
    const usefulAIAnswers = currentResult.flashcards_mode === "ai" && existing.length && existing.every((item) => !isGenericFlashcardAnswer(item.answer));
    if (usefulAIAnswers && !force) {
      flashcardsResolvedKey = key;
      els.flashcardStatus.className = "flashcard-ai-status is-ready";
      els.flashcardStatus.textContent = "Ответы сгенерированы ИИ по требованиям вакансии. Перед интервью сверьте примеры со своим опытом.";
      return;
    }
    if (!force && flashcardsResolvedKey === key) return;
    if (flashcardGenerationPromise && !force) return flashcardGenerationPromise;

    const resultReference = currentResult;
    const ownerId = authUser?.id || null;
    const requestId = ++flashcardGenerationSequence;
    const button = els.generateFlashcardsButton;
    const originalLabel = button.textContent;
    button.disabled = true;
    button.classList.add("loading");
    button.textContent = "Готовим ответы…";
    els.flashcardStatus.className = "flashcard-ai-status is-loading";
    els.flashcardStatus.textContent = "ИИ готовит ответы по навыкам из этой вакансии…";

    const request = (async () => {
      try {
        const response = await fetch("/api/flashcards", {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({
            resume_text: currentContext.resumeText || resultReference.resume_text || "",
            job_text: currentContext.jobText,
            language: currentContext.language || "ru",
            missing_keywords: resultReference.missing_keywords || [],
            matched_keywords: resultReference.matched_keywords || [],
            terms: existing.map((item) => item.term).filter(Boolean)
          })
        });
        const payload = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(payload.error || "Не удалось подготовить ответы.");
        if (requestId !== flashcardGenerationSequence || currentResult !== resultReference || (authUser?.id || null) !== ownerId || key !== flashcardContextKey()) return;
        if (!Array.isArray(payload.flashcards) || !payload.flashcards.length) throw new Error("Сервис вернул пустой набор карточек.");

        currentResult.flashcards = payload.flashcards;
        currentResult.flashcards_mode = payload.mode === "ai" ? "ai" : "fallback";
        flashcardsResolvedKey = key;
        renderFlashcards(payload.flashcards, currentResult.missing_keywords || [], currentResult.matched_keywords || [], currentResult.flashcards_mode);
        const entry = history.find((item) => item.id === currentHistoryEntryId);
        if (entry) { entry.result = currentResult; persistHistory(); }
        if (payload.mode === "fallback") {
          els.flashcardStatus.textContent = "ИИ сейчас недоступен — показаны подготовленные объяснения по темам. Можно повторить генерацию позже.";
          if (force) showToast("ИИ недоступен. Оставили объяснения по выбранным темам.", "warning");
        } else if (force) showToast("ИИ подготовил ответы с примерами.");
      } catch (error) {
        if (requestId !== flashcardGenerationSequence || currentResult !== resultReference) return;
        flashcardsResolvedKey = key;
        els.flashcardStatus.className = "flashcard-ai-status is-fallback";
        els.flashcardStatus.textContent = "Не удалось обновить ответы. Оставили объяснения по темам; проверьте соединение и попробуйте ещё раз.";
        if (force) showToast(error.message || "Не удалось сгенерировать ответы.", "warning");
      } finally {
        if (requestId === flashcardGenerationSequence) {
          button.disabled = false;
          button.classList.remove("loading");
          button.textContent = originalLabel;
          flashcardGenerationPromise = null;
        }
      }
    })();
    flashcardGenerationPromise = request;
    return request;
  }

  function renderCurrentFlashcard() {
    const item = flashcards[flashcardIndex];
    const actions = $("#flashcardReviewActions");
    const context = $("#flashcardContext");
    if (!item) {
      els.flashcardCard.classList.add("is-empty");
      els.flashcardCard.classList.remove("is-flipped");
      els.flashcardCard.setAttribute("aria-pressed", "false");
      els.flashcardTerm.textContent = "На сегодня всё";
      els.flashcardQuestion.textContent = "Сложные темы вернутся в выбранный день. Можно продолжить повторение после следующего анализа.";
      els.flashcardAnswer.textContent = "Расписание сохранено в этом браузере для вашего аккаунта.";
      els.flashcardCounter.textContent = "0 / 0";
      if (context) context.textContent = "РАСПИСАНИЕ ПОВТОРЕНИЯ";
      if (actions) actions.hidden = true;
      $("#flashcardPrevious").disabled = true;
      $("#flashcardNext").disabled = true;
      $("#flashcardFlip").disabled = true;
      updateReviewScheduleStatus();
      return;
    }
    els.flashcardCard.classList.remove("is-empty");
    const flipped = els.flashcardCard.classList.contains("is-flipped");
    els.flashcardTerm.textContent = item.term;
    els.flashcardQuestion.textContent = item.question;
    els.flashcardAnswer.textContent = item.answer;
    if (context) context.textContent = item.context_title ? `КОНТЕКСТ · ${item.context_title}` : "ТЕМА ИЗ ТЕКУЩЕЙ ВАКАНСИИ";
    els.flashcardCounter.textContent = `${flashcardIndex + 1} / ${flashcards.length}`;
    els.flashcardCard.setAttribute("aria-label", `${item.term}. ${flipped ? "Ответ" : "Вопрос"}. Нажмите, чтобы перевернуть карточку.`);
    $("#flashcardFlip").innerHTML = `${icon("i-help")}${flipped ? "К вопросу" : "Показать ответ"}`;
    $("#flashcardFlip").disabled = false;
    if (actions) actions.hidden = !flipped;
    $("#flashcardPrevious").disabled = flashcards.length < 2;
    $("#flashcardNext").disabled = flashcards.length < 2;
  }

  function flipFlashcard() {
    const flipped = els.flashcardCard.classList.toggle("is-flipped");
    els.flashcardCard.setAttribute("aria-pressed", String(flipped));
    renderCurrentFlashcard();
  }

  function moveFlashcard(direction) {
    if (flashcards.length < 2) return;
    flashcardIndex = (flashcardIndex + direction + flashcards.length) % flashcards.length;
    els.flashcardCard.classList.remove("is-flipped");
    els.flashcardCard.setAttribute("aria-pressed", "false");
    renderCurrentFlashcard();
  }

  function rateCurrentFlashcard(rating) {
    const item = flashcards[flashcardIndex];
    if (!item?.id || !["hard", "good", "easy"].includes(rating)) return;
    const saved = reviewCards.find((card) => card.id === item.id);
    if (!saved) return;
    const intervals = { hard: 1, good: [3, 7, 14, 30, 60], easy: [7, 14, 30, 60, 90] };
    const repetitions = Number(saved.repetitions) || 0;
    saved.interval_days = rating === "hard" ? 1 : intervals[rating][Math.min(repetitions, intervals[rating].length - 1)];
    saved.repetitions = rating === "hard" ? 0 : (Number(saved.repetitions) || 0) + 1;
    saved.last_rating = rating;
    const nextDate = new Date();
    nextDate.setDate(nextDate.getDate() + saved.interval_days);
    nextDate.setHours(9, 0, 0, 0);
    saved.due_at = nextDate.toISOString();
    persistReviewCards();
    flashcards = dueReviewCards();
    flashcardIndex = 0;
    els.flashcardCard.classList.remove("is-flipped");
    els.flashcardCard.setAttribute("aria-pressed", "false");
    renderCurrentFlashcard();
    updateReviewScheduleStatus(flashcards.length ? `Готово. Следующая карточка в очереди: ${flashcards.length}. Эта тема вернётся ${nextDate.toLocaleDateString("ru-RU", { day: "numeric", month: "long" })}.` : `На сегодня всё. Эта тема вернётся ${nextDate.toLocaleDateString("ru-RU", { day: "numeric", month: "long" })}.`);
    showToast(rating === "hard" ? "Тема запланирована на завтра." : rating === "good" ? "Тема запланирована на повторение через несколько дней." : "Тема отмечена как знакомая.");
  }

  function setResultTab(tabName) {
    if (tabName === "interview") {
      navigateTo("interview");
      return;
    }
    const tabs = { overview: ["#overviewTab", "#overviewPanel"], cover: ["#coverTab", "#coverPanel"] };
    for (const [name, [tabSelector, panelSelector]] of Object.entries(tabs)) {
      const active = name === tabName;
      const tab = $(tabSelector);
      const panel = $(panelSelector);
      if (tab) {
        tab.classList.toggle("active", active);
        tab.setAttribute("aria-selected", String(active));
      }
      if (panel) panel.hidden = !active;
    }
  }

  function renderResult(result, options = {}) {
    currentResult = result;
    if (!currentResult.flashcards_mode) currentResult.flashcards_mode = currentResult.mode === "ai" ? "ai" : "fallback";
    baselineMatchScore = Number(options.baselineMatchScore ?? result.match_score) || 0;
    els.results.hidden = false;
    els.loading.hidden = true;
    els.resumeEditor.value = currentContext.resumeText || result.resume_text || "";
    renderA4Preview(els.resumeEditor.value);
    updateResumeCompleteness();
    saveResumeVersion(result.match_score, els.resumeEditor.value);
    els.rescoreStatus.textContent = "Скор обновится после пересчёта.";
    els.rescoreStatus.className = "rescore-status";
    els.coverLetterEditor.value = String(result.cover_letter || "").replace(/\\n/g, "\n");
    $("#coverToneSelect").value = ["corporate", "confident", "startup", "elevator"].includes(result.cover_letter_tone) ? result.cover_letter_tone : "corporate";
    els.coverGeneratorStatus.textContent = result.cover_letter_mode === "fallback" ? "Черновик создан базовым генератором — проверьте формулировки." : result.cover_letter_mode === "ai" ? "Письмо подготовлено ИИ. Проверьте факты перед отправкой." : result.cover_letter_mode === "edited" ? "Ваши изменения сохранены в истории проверки." : "Это черновик письма из анализа. Выберите тон, чтобы сгенерировать новый вариант.";
    els.coverGeneratorStatus.className = `cover-generator-status${result.cover_letter_mode === "fallback" ? " is-fallback" : result.cover_letter_mode === "ai" || result.cover_letter_mode === "edited" ? " is-ready" : ""}`;
    animateScore(result.match_score);
    $("#summaryText").textContent = result.summary || "Анализ завершён.";
    renderChips($("#matchedKeywords"), result.matched_keywords, "found", "Подтверждённых навыков пока нет");
    renderChips($("#missingKeywords"), result.missing_keywords, "missing", "Ключевые пробелы не обнаружены");
    renderRequirementAnalysis(result.requirement_analysis, result.matched_keywords, result.missing_keywords);
    renderList($("#strengthsList"), result.strengths, "Добавьте в резюме больше примеров достижений.");
    renderList($("#weaknessesList"), result.weaknesses, "Существенных замечаний нет.");
    renderRewrites(result.rewrite_suggestions);
    $("#recommendationText").textContent = result.recommendation || "Свяжите навыки с реальными результатами.";
    renderQuestions(result.interview_questions);
    renderFlashcards(result.flashcards, result.missing_keywords, result.matched_keywords, result.flashcards_mode || (result.mode === "ai" ? "ai" : "fallback"));
    renderSalary(result.salary_estimate);
    renderRoadmap(result.roadmap);
    renderGitHubProjects(result.github_profile);
    const contextNote = $("#interviewContextNote");
    if (contextNote && result.salary_estimate?.level) {
      contextNote.textContent = `Вопросы собраны по профилю «${result.salary_estimate.level}» · выберите любой вопрос или запустите симуляцию.`;
    }
    els.modeBadge.hidden = false;
    els.modeBadge.classList.toggle("fallback", result.mode === "fallback");
    els.modeLabel.textContent = result.mode === "fallback" ? "Базовый анализ" : "ИИ-анализ";
    setResultTab(options.tab || "overview");
    if (!options.keepView && activeRoute !== "analyze" && options.tab !== "interview") {
      navigateTo("analyze", { pushState: false, scrollTop: false });
    }
    if (!options.keepScroll && (activeRoute === "analyze" || !options.keepView)) {
      window.setTimeout(() => els.results.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
    }
  }

  function renderSalary(salary) {
    const estimate = salary && typeof salary === "object" ? salary : { level: "—", range_kzt: "Оценка недоступна", growth_tip: "Сопоставьте требования вакансии с подтверждённым опытом." };
    $("#salaryLevel").textContent = estimate.level || "—";
    $("#salaryRange").textContent = estimate.range_kzt || "Оценка недоступна";
    $("#salaryGrowthTip").textContent = estimate.growth_tip || "Сопоставьте требования вакансии с подтверждённым опытом.";
    $("#salaryProvenance").textContent = estimate.live_data === true
      ? `Источник: ${estimate.source || "внешняя зарплатная статистика"}. Данные обновляются отдельно.`
      : `${estimate.source || "Модельный ориентир DocuMentor AI по роли и грейду"}; актуальная внешняя статистика не подключена.`;
  }

  function roadmapProgressKey() {
    const seed = JSON.stringify({ owner: authUser?.id || "guest", resume: currentContext.resumeText, job: currentContext.jobText, github: currentContext.githubProfile || "", roadmap: currentResult?.roadmap || [] });
    let hash = 2166136261;
    for (let index = 0; index < seed.length; index += 1) { hash ^= seed.charCodeAt(index); hash = Math.imul(hash, 16777619); }
    return `documentor-roadmap-v1:${authUser?.id || "guest"}:${(hash >>> 0).toString(36)}`;
  }

  function renderRoadmap(steps) {
    const list = Array.isArray(steps) ? steps.filter((step) => step?.days && step?.topic && step?.action).slice(0, 4) : [];
    let checked = [];
    try { checked = JSON.parse(localStorage.getItem(roadmapProgressKey()) || "[]"); } catch {}
    $("#roadmapList").innerHTML = list.length ? list.map((step, index) => `<li class="roadmap-step${checked[index] ? " is-complete" : ""}"><label class="roadmap-step-label"><input type="checkbox" data-roadmap-index="${index}"${checked[index] ? " checked" : ""}><span class="roadmap-step-copy"><span class="roadmap-step-top"><span class="roadmap-days">${escapeHTML(step.days)}</span><strong class="roadmap-topic">${escapeHTML(step.topic)}</strong></span><span class="roadmap-action">${escapeHTML(step.action)}</span></span></label></li>`).join("") : '<li class="roadmap-action">План подготовки пока недоступен.</li>';
  }

  function renderGitHubProjects(profile) {
    const card = $("#githubResultsCard");
    const repos = Array.isArray(profile?.repositories) ? profile.repositories.slice(0, 5) : [];
    if (!profile || !repos.length) { card.hidden = true; return; }
    $("#githubUsername").textContent = `@${profile.username || "GitHub"}`;
    $("#githubRepoCount").textContent = `${repos.length} ${repos.length === 1 ? "проект" : repos.length < 5 ? "проекта" : "проектов"}`;
    $("#githubRepositories").innerHTML = repos.map((repo) => {
      const safeUrl = /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/u.test(repo.url || "") ? repo.url : "#";
      return `<li class="github-repository"><a href="${escapeHTML(safeUrl)}" target="_blank" rel="noopener noreferrer">${escapeHTML(repo.name)}</a><p>${escapeHTML(repo.description || "Описание проекта не указано.")}</p><span class="github-language">${escapeHTML(repo.language || "Язык не указан")}</span></li>`;
    }).join("");
    $("#githubInterviewTip").textContent = profile.interview_tip || "Расскажите, какую задачу решает проект, что сделали лично вы и какие решения приняли.";
    card.hidden = false;
  }

  function makeHistoryEntry(result, context, resumeSource, resumeIsManual) {
    const firstLine = context.jobText.split(/\r?\n/).map((line) => line.trim()).find(Boolean) || "Анализ резюме";
    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      createdAt: new Date().toISOString(),
      title: firstLine.slice(0, 58),
      resumeSource,
      resumeText: result.resume_text || context.resumeText || "",
      jobText: context.jobText,
      language: context.language,
      strictness: context.strictness,
      githubProfile: context.githubProfile || "",
      baselineMatchScore: Number(result.match_score) || 0,
      result
    };
  }

  let loadingStepTimer = null;
  function showLoading() {
    clearError();
    els.results.hidden = true;
    els.loading.hidden = false;
    els.analyzeButton.disabled = true;
    $("#quickAnalyzeButton").disabled = true;
    els.analyzeButton.dataset.originalLabel = $("#analyzeButton span").textContent;
    $("#analyzeButton span").textContent = "Анализируем…";
    const steps = $$("#aiLiveSteps li");
    const headline = $("#loadingStepHeadline");
    const titles = [
      "Извлекаем структуру и метрики резюме…",
      "Сравниваем с требованиями вакансии…",
      "Рассчитываем зарплатную вилку по РК…",
      "Готовим письмо и вопросы интервью…"
    ];
    let idx = 0;
    steps.forEach((li, i) => { li.classList.toggle("is-active", i === 0); li.classList.remove("is-done"); });
    if (headline) headline.textContent = titles[0];
    if (loadingStepTimer) clearInterval(loadingStepTimer);
    loadingStepTimer = setInterval(() => {
      if (idx < steps.length - 1) {
        steps[idx]?.classList.remove("is-active");
        steps[idx]?.classList.add("is-done");
        idx += 1;
        steps[idx]?.classList.add("is-active");
        if (headline && titles[idx]) headline.textContent = titles[idx];
      }
    }, 1800);
    els.loading.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function hideLoading() {
    if (loadingStepTimer) { clearInterval(loadingStepTimer); loadingStepTimer = null; }
    els.loading.hidden = true;
    els.analyzeButton.disabled = false;
    $("#quickAnalyzeButton").disabled = false;
    $("#analyzeButton span").textContent = els.analyzeButton.dataset.originalLabel || "Разобрать резюме";
  }

  async function analyze() {
    const resumeText = activeResumeTab === "manual" ? els.resumeText.value.trim() : "";
    const jobText = els.jobText.value.trim();
    if (activeResumeTab === "manual" && !resumeText) return showError("Добавьте текст резюме или переключитесь на загрузку файла.");
    if (activeResumeTab === "file" && !selectedFile) return showError("Выберите файл PDF или TXT для анализа.");
    if (!jobText) return showError("Добавьте описание вакансии.");
    const resumeIsManual = activeResumeTab === "manual";
    const fileForRequest = selectedFile;
    const resumeSource = resumeIsManual ? "Вставленный текст" : fileForRequest.name;
    const candidatePreferences = authUser ? { target_role: authUser.target_role || "", location: authUser.location || "", desired_level: authUser.desired_level || "", work_mode: authUser.work_mode || "", employment_type: authUser.employment_type || "", salary_expectation_kzt: authUser.salary_expectation_kzt || "" } : {};
    const context = { resumeText, jobText, language: els.language.value, strictness: els.strictness.value, githubProfile: els.githubProfile.value.trim(), candidatePreferences };
    const ownerId = authUser?.id || null;
    const controller = new AbortController();
    activeAnalysisController = controller;
    saveResumeDraft();
    saveWorkspaceState();
    currentContext = context;
    showLoading();
    try {
      const body = new FormData();
      if (!resumeIsManual) body.append("resume_file", fileForRequest, fileForRequest.name);
      else body.append("resume_text", resumeText);
      body.append("job_text", jobText);
      body.append("language", context.language);
      body.append("strictness", context.strictness);
      body.append("github_profile", context.githubProfile);
      body.append("candidate_preferences", JSON.stringify(context.candidatePreferences));
      const response = await fetch("/api/analyze", { method: "POST", body, signal: controller.signal });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Не удалось выполнить анализ.");
      if (ownerId !== (authUser?.id || null)) return;
      currentContext = { ...context, resumeText: payload.resume_text || context.resumeText };
      const entry = makeHistoryEntry(payload, currentContext, resumeSource, resumeIsManual);
      history = [entry, ...history.filter((item) => item.title !== entry.title || item.createdAt !== entry.createdAt)].slice(0, MAX_HISTORY);
      currentHistoryEntryId = entry.id;
      persistHistory();
      renderResult(payload);
      if (payload.mode === "fallback") showToast("Результат готов в базовом режиме.", "warning");
    } catch (error) {
      if (error.name === "AbortError") return;
      els.loading.hidden = true;
      showError(error.message || "Не получилось связаться с сервером. Проверьте подключение и попробуйте ещё раз.");
    } finally {
      if (activeAnalysisController === controller) {
        activeAnalysisController = null;
        hideLoading();
      }
    }
  }

  function loadHistoryEntry(id) {
    const entry = history.find((item) => item.id === id);
    if (!entry) return;
    els.resumeText.value = entry.resumeText || entry.result.resume_text || readResumeDraft();
    els.jobText.value = entry.jobText || "";
    els.language.value = entry.language || "ru";
    els.strictness.value = entry.strictness || "standard";
    els.githubProfile.value = entry.githubProfile || "";
    clearSelectedFile();
    setResumeTab("manual");
    updateCounters();
    saveResumeDraft();
    currentContext = { resumeText: entry.resumeText || entry.result.resume_text || "", jobText: entry.jobText || "", language: entry.language || "ru", strictness: entry.strictness || "standard", githubProfile: entry.githubProfile || "" };
    saveWorkspaceState();
    currentHistoryEntryId = entry.id;
    renderResult(entry.result, { baselineMatchScore: entry.baselineMatchScore ?? entry.result.match_score });
    showToast("Проверка из истории открыта.");
  }

  async function rescoreResume() {
    if (!currentResult) return showToast("Сначала выполните анализ резюме.", "warning");
    const ownerId = authUser?.id || null;
    const historyEntryId = currentHistoryEntryId;
    const resultReference = currentResult;
    const resumeText = els.resumeEditor.value.trim();
    if (!resumeText) return showToast("Добавьте текст резюме перед пересчётом.", "warning");
    if (!currentContext.jobText) return showToast("Не найден текст вакансии. Запустите анализ ещё раз.", "warning");
    const buttonLabel = els.rescoreButton.querySelector("span");
    els.rescoreButton.dataset.originalLabel = buttonLabel.textContent;
    buttonLabel.textContent = "Пересчитываем…";
    els.rescoreButton.disabled = true;
    els.rescoreButton.classList.add("loading");
    els.rescoreStatus.className = "rescore-status is-loading";
    els.rescoreStatus.textContent = "Сверяем ключевые требования…";
    try {
      const response = await fetch("/api/rescore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resume_text: resumeText, job_text: currentContext.jobText, language: currentContext.language || "ru" })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Не удалось пересчитать совпадение.");
      const score = Number(payload.match_score);
      if (!Number.isFinite(score) || !Array.isArray(payload.matched_keywords) || !Array.isArray(payload.missing_keywords)) throw new Error("Сервер вернул неполный результат пересчёта.");
      if ((authUser?.id || null) !== ownerId || currentHistoryEntryId !== historyEntryId || currentResult !== resultReference) return;

      currentContext = { ...currentContext, resumeText };
      currentResult = { ...currentResult, ...payload, resume_text: resumeText, flashcards_mode: "fallback" };
      renderA4Preview(resumeText);
      updateResumeCompleteness(resumeText);
      saveResumeVersion(score, resumeText);
      animateScore(score);
      renderChips($("#matchedKeywords"), payload.matched_keywords, "found", "Подтверждённых навыков пока нет");
      renderChips($("#missingKeywords"), payload.missing_keywords, "missing", "Ключевые пробелы не обнаружены");
      renderRequirementAnalysis(payload.requirement_analysis, payload.matched_keywords, payload.missing_keywords);
      renderFlashcards(payload.flashcards, payload.missing_keywords, payload.matched_keywords, "fallback");
      const delta = score - baselineMatchScore;
      const relativeChange = baselineMatchScore > 0 ? Math.round((delta / baselineMatchScore) * 100) : null;
      if (delta > 0) {
        els.rescoreStatus.className = "rescore-status is-up";
        els.rescoreStatus.textContent = `Соответствие выросло${relativeChange === null ? "" : ` на ${relativeChange}%`} (+${delta} п.п. к первому анализу).`;
      } else if (delta < 0) {
        els.rescoreStatus.className = "rescore-status is-down";
        els.rescoreStatus.textContent = `Сейчас${relativeChange === null ? "" : ` на ${Math.abs(relativeChange)}%`} (${delta} п.п.) ниже первого анализа.`;
      } else {
        els.rescoreStatus.className = "rescore-status is-same";
        els.rescoreStatus.textContent = "Оценка совпала с первым анализом. Ключевые навыки обновлены.";
      }

      els.resumeText.value = resumeText;
      clearSelectedFile();
      setResumeTab("manual");
      updateCounters();
      saveResumeDraft();
      const entry = history.find((item) => item.id === currentHistoryEntryId);
      if (entry) {
        entry.resumeText = resumeText;
        entry.result = currentResult;
        entry.baselineMatchScore = baselineMatchScore;
        persistHistory();
      }
      showToast("Соответствие и ключевые навыки обновлены.");
    } catch (error) {
      els.rescoreStatus.className = "rescore-status is-error";
      els.rescoreStatus.textContent = error.message || "Не удалось выполнить пересчёт.";
      showToast(els.rescoreStatus.textContent, "warning");
    } finally {
      buttonLabel.textContent = els.rescoreButton.dataset.originalLabel || "Пересчитать соответствие (Re-score)";
      els.rescoreButton.disabled = false;
      els.rescoreButton.classList.remove("loading");
    }
  }

  async function generateCoverLetter() {
    if (!currentResult) return showToast("Сначала выполните анализ резюме.", "warning");
    const ownerId = authUser?.id || null;
    const historyEntryId = currentHistoryEntryId;
    const resultReference = currentResult;
    const resumeText = els.resumeEditor.value.trim() || currentContext.resumeText;
    if (!resumeText) return showToast("В резюме не найден текст для генерации письма.", "warning");
    if (!currentContext.jobText) return showToast("Не найден текст вакансии. Запустите анализ ещё раз.", "warning");
    const tone = $("#coverToneSelect").value;
    const buttonLabel = els.generateCoverButton.querySelector("span");
    const originalLabel = buttonLabel.textContent;
    els.generateCoverButton.disabled = true;
    els.generateCoverButton.classList.add("loading");
    buttonLabel.textContent = "Готовим письмо…";
    els.coverGeneratorStatus.className = "cover-generator-status is-loading";
    els.coverGeneratorStatus.textContent = "Сопоставляем ваш опыт с вакансией и выбранным тоном…";
    try {
      const response = await fetch("/api/generate-cover-letter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resume_text: resumeText, job_text: currentContext.jobText, tone, language: currentContext.language || "ru" })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Не удалось сгенерировать письмо.");
      if (typeof payload.cover_letter !== "string" || !payload.cover_letter.trim()) throw new Error("Сервер вернул пустое письмо.");
      if ((authUser?.id || null) !== ownerId || currentHistoryEntryId !== historyEntryId || currentResult !== resultReference) return;
      els.coverLetterEditor.value = payload.cover_letter;
      currentResult.cover_letter = payload.cover_letter;
      currentResult.cover_letter_tone = tone;
      currentResult.cover_letter_mode = payload.mode;
      const entry = history.find((item) => item.id === currentHistoryEntryId);
      if (entry) { entry.result = currentResult; persistHistory(); }
      els.coverGeneratorStatus.className = `cover-generator-status${payload.mode === "fallback" ? " is-fallback" : " is-ready"}`;
      els.coverGeneratorStatus.textContent = payload.mode === "fallback" ? "Письмо создано базовым генератором. Проверьте факты и при необходимости отредактируйте текст." : "Письмо готово. Проверьте факты и отредактируйте текст перед отправкой.";
      showToast("Сопроводительное письмо готово.");
    } catch (error) {
      els.coverGeneratorStatus.className = "cover-generator-status is-error";
      els.coverGeneratorStatus.textContent = error.message || "Не удалось сгенерировать письмо.";
      showToast(els.coverGeneratorStatus.textContent, "warning");
    } finally {
      buttonLabel.textContent = originalLabel;
      els.generateCoverButton.disabled = false;
      els.generateCoverButton.classList.remove("loading");
    }
  }

  function saveCoverLetterEdit() {
    if (!currentResult) return;
    currentResult.cover_letter = els.coverLetterEditor.value;
    currentResult.cover_letter_mode = "edited";
    const entry = history.find((item) => item.id === currentHistoryEntryId);
    if (entry) { entry.result = currentResult; persistHistory(); }
    els.coverGeneratorStatus.className = "cover-generator-status is-ready";
    els.coverGeneratorStatus.textContent = "Изменения письма сохранены в истории проверки.";
  }

  function beginPrint(mode, resumeTextOverride = "") {
    if (printCleanupTimer) clearTimeout(printCleanupTimer);
    const resumeText = mode === "resume" ? (resumeTextOverride.trim() || els.resumeEditor.value.trim() || currentContext.resumeText || "") : "";
    if (mode === "resume" && !resumeText) return showToast("Сначала добавьте текст резюме.", "warning");
    const cleanup = () => {
      document.body.classList.remove("print-resume");
      window.removeEventListener("afterprint", cleanup);
      if (printCleanupTimer) clearTimeout(printCleanupTimer);
      printCleanupTimer = null;
    };
    document.body.classList.toggle("print-resume", mode === "resume");
    if (mode === "resume") $("#resumePrintText").textContent = resumeText;
    else $("#coverLetterPrintText").textContent = els.coverLetterEditor.value;
    window.addEventListener("afterprint", cleanup, { once: true });
    printCleanupTimer = window.setTimeout(cleanup, 120_000);
    window.print();
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) await navigator.clipboard.writeText(text);
      else {
        const temporary = document.createElement("textarea");
        temporary.value = text;
        temporary.style.position = "fixed";
        temporary.style.opacity = "0";
        document.body.append(temporary);
        temporary.select();
        const copied = document.execCommand("copy");
        temporary.remove();
        if (!copied) throw new Error("Clipboard unavailable");
      }
      showToast("Скопировано!");
    } catch { showToast("Не получилось скопировать. Выделите текст вручную.", "warning"); }
  }

  async function generateStarStory() {
    const payload = {
      situation: $("#starSituation").value.trim(), task: $("#starTask").value.trim(),
      action: $("#starAction").value.trim(), result: $("#starResult").value.trim(),
      language: currentContext.language || "ru"
    };
    const status = $("#starBuilderStatus");
    const button = $("#generateStarStoryButton");
    if ([payload.situation, payload.task, payload.action, payload.result].some((value) => !value)) {
      status.textContent = "Заполните все четыре части. Точный результат можно описать словами, без цифр.";
      status.className = "star-builder-status is-error";
      return;
    }
    const original = button.innerHTML;
    button.disabled = true; button.classList.add("loading"); button.innerHTML = `${icon("i-spark")}Собираем рассказ…`;
    status.textContent = "Связываем ваши факты в естественный ответ."; status.className = "star-builder-status is-loading";
    try {
      const response = await fetch("/api/star-story", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Не удалось собрать STAR-историю.");
      $("#starStoryText").value = result.story || "";
      $("#starStoryOutput").hidden = false;
      status.textContent = result.mode === "fallback" ? "История собрана базовым алгоритмом. Проверьте точность всех фактов." : "Готово. Проверьте текст и оставьте только то, что можете подтвердить.";
      status.className = `star-builder-status ${result.mode === "fallback" ? "is-fallback" : "is-ready"}`;
    } catch (error) { status.textContent = error.message || "Не удалось собрать историю."; status.className = "star-builder-status is-error"; }
    finally { button.disabled = false; button.classList.remove("loading"); button.innerHTML = original; }
  }

  function putStarStoryInAnswer() {
    const story = $("#starStoryText").value.trim();
    const question = activeQuestion || currentResult?.interview_questions?.[0]?.question;
    if (!story) return;
    if (!question) return showToast("Сначала выполните анализ, чтобы выбрать вопрос интервью.", "warning");
    simulationSession = null; $("#simulationProgress").hidden = true; $("#simulationNextButton").hidden = true;
    chooseQuestion(question); els.chatAnswer.value = story; els.chatAnswer.dispatchEvent(new Event("input", { bubbles: true }));
    setResultTab("interview"); els.chatAnswer.focus({ preventScroll: true });
    els.chatAnswer.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function updateSimulationProgress() {
    if (!simulationSession) return;
    const root = $("#simulationProgress"), total = simulationSession.questions.length, complete = simulationSession.feedback.length;
    root.hidden = false;
    $("#simulationProgressTitle").textContent = simulationSession.complete ? "Симуляция завершена" : "Симуляция интервью";
    $("#simulationProgressHint").textContent = simulationSession.complete ? `Вы ответили на ${total} вопросов` : `Вопрос ${Math.min(simulationSession.index + 1, total)} из ${total}`;
    $("#simulationProgressScore").textContent = `${complete} / ${total}`;
    $("#simulationProgressBar").style.width = `${Math.round(complete / total * 100)}%`;
    $(".simulation-progress-track", root).setAttribute("aria-valuenow", String(complete));
    $(".simulation-progress-track", root).setAttribute("aria-valuemax", String(total));
  }

  function finishInterviewSimulation() {
    if (!simulationSession?.feedback.length) return;
    simulationSession.complete = true; updateSimulationProgress();
    const turns = simulationSession.feedback;
    const average = (pick) => Math.round(turns.reduce((sum, turn) => sum + (Number(pick(turn.feedback)) || 0), 0) / turns.length * 10) / 10;
    const overall = average((item) => item.score), clarity = average((item) => item.dimensions?.clarity ?? item.score);
    const specificity = average((item) => item.dimensions?.specificity ?? item.score), confidence = average((item) => item.dimensions?.confidence ?? item.score);
    const strengths = [...new Set(turns.flatMap((turn) => turn.feedback.strengths || []))].slice(0, 3);
    const improvements = [...new Set(turns.flatMap((turn) => turn.feedback.improvements || []))].slice(0, 3);
    const card = document.createElement("article"); card.className = "chat-message simulation-summary-card";
    card.innerHTML = `<div class="simulation-summary-top"><div><span class="panel-kicker">ИТОГИ РЕПЕТИЦИИ</span><h4>Ваш результат</h4></div><strong class="simulation-final-score">${overall}<small>/10</small></strong></div><div class="simulation-rating-grid"><span>Ясность <b>${clarity}/10</b></span><span>Конкретика <b>${specificity}/10</b></span><span>Уверенность <b>${confidence}/10</b></span></div><p>Среднее по ${turns.length} ответам — ориентир для практики, а не прогноз найма.</p>${strengths.length ? `<strong>Уже получается</strong><ul>${strengths.map((item) => `<li>${escapeHTML(item)}</li>`).join("")}</ul>` : ""}${improvements.length ? `<strong>Следующий фокус</strong><ul>${improvements.map((item) => `<li>${escapeHTML(item)}</li>`).join("")}</ul>` : ""}`;
    els.chatMessages.append(card); card.scrollIntoView({ behavior: "smooth", block: "nearest" }); $("#simulationNextButton").hidden = true;
    showToast("Симуляция завершена. Итог собран по всем ответам.");
  }

  function advanceInterviewSimulation() {
    if (!simulationSession || simulationSession.complete) return;
    const nextIndex = simulationSession.index + 1;
    if (nextIndex >= simulationSession.questions.length) return finishInterviewSimulation();
    simulationSession.index = nextIndex;
    chooseQuestion(simulationSession.questions[nextIndex].question, { preserveMessages: true });
    updateSimulationProgress(); $("#simulationNextButton").hidden = true;
  }

  function beginInterviewSimulation() {
    const questions = (currentResult?.interview_questions || []).filter((item) => item?.question);
    if (!questions.length) return showToast("Сначала выполните анализ резюме.", "warning");
    simulationSession = { questions, index: 0, feedback: [], complete: false };
    setResultTab("interview"); $("#simulationNextButton").hidden = true; chooseQuestion(questions[0].question); updateSimulationProgress();
    $("#chatHeading").scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function setChatLiveStatus(text, state = "") {
    const badge = $("#chatLiveStatus");
    if (!badge) return;
    badge.dataset.state = state;
    const label = badge.querySelector(".chat-live-text");
    if (label) label.textContent = text;
  }

  function resetInterviewChrome() {
    const navCount = $("#interviewNavCount");
    if (navCount) navCount.textContent = "—";
    setChatLiveStatus("Можно начинать");
  }

  function chooseQuestion(question, { preserveMessages = false } = {}) {
    stopVoiceInput();
    activeQuestion = question;
    setChatLiveStatus("Ждём ваш ответ", "waiting");
    els.selectedQuestionText.textContent = question;
    const questionCard = $("#selectedQuestion");
    questionCard.classList.remove("question-arrive");
    void questionCard.offsetWidth;
    questionCard.classList.add("question-arrive");
    els.chatAnswer.disabled = false;
    els.sendAnswerButton.disabled = false;
    els.voiceAnswerButton.disabled = false;
    els.chatAnswer.value = "";
    els.chatAnswer.focus({ preventScroll: true });
    if (!preserveMessages) els.chatMessages.innerHTML = "";
  }

  function resetVoiceButton() {
    els.voiceAnswerButton.classList.remove("recording");
    els.voiceAnswerButton.querySelector("span").textContent = "Ответить голосом";
    els.voiceAnswerButton.setAttribute("aria-label", "Ответить голосом");
  }

  let activeMediaStream = null;
  let activeWavCtx = null;
  let activeWavProcessor = null;
  let activeWavChunks = [];
  let activeWavRate = 16000;
  let isWavRecording = false;

  function buildWav16kBlob(float32Buffers, sourceRate) {
    let totalLen = 0;
    for (const b of float32Buffers) totalLen += b.length;
    const merged = new Float32Array(totalLen);
    let offset = 0;
    for (const b of float32Buffers) { merged.set(b, offset); offset += b.length; }
    const targetRate = 16000;
    let samples = merged;
    if (sourceRate > targetRate) {
      const ratio = sourceRate / targetRate;
      const newLen = Math.round(merged.length / ratio);
      samples = new Float32Array(newLen);
      for (let i = 0; i < newLen; i++) samples[i] = merged[Math.min(merged.length - 1, Math.floor(i * ratio))];
    }
    let maxAbs = 0;
    for (let i = 0; i < samples.length; i++) if (Math.abs(samples[i]) > maxAbs) maxAbs = Math.abs(samples[i]);
    const gain = maxAbs > 0.01 && maxAbs < 0.7 ? Math.min(4.5, 0.85 / maxAbs) : 1;
    const buffer = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(buffer);
    const writeStr = (pos, str) => { for (let i = 0; i < str.length; i++) view.setUint8(pos + i, str.charCodeAt(i)); };
    const finalRate = sourceRate > targetRate ? targetRate : sourceRate;
    writeStr(0, "RIFF");
    view.setUint32(4, 36 + samples.length * 2, true);
    writeStr(8, "WAVE");
    writeStr(12, "fmt ");
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, finalRate, true);
    view.setUint32(28, finalRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, "data");
    view.setUint32(40, samples.length * 2, true);
    let p = 44;
    for (let i = 0; i < samples.length; i++, p += 2) {
      const s = Math.max(-1, Math.min(1, samples[i] * gain));
      view.setInt16(p, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
    }
    return new Blob([buffer], { type: "audio/wav" });
  }

  function stopVoiceInput() {
    isWavRecording = false;
    if (activeWavProcessor) { try { activeWavProcessor.disconnect(); } catch {} activeWavProcessor = null; }
    if (activeWavCtx) { try { activeWavCtx.close(); } catch {} activeWavCtx = null; }
    if (activeMediaStream) {
      activeMediaStream.getTracks().forEach((t) => t.stop());
      activeMediaStream = null;
    }
    resetVoiceButton();
  }

  function voiceRecognitionError(errorCode) {
    const messages = {
      "not-allowed": "Доступ к микрофону запрещён. Разрешите его для localhost в настройках сайта и попробуйте снова.",
      "service-not-allowed": "Браузер запретил службу распознавания речи. Проверьте разрешения сайта или попробуйте Chrome/Edge.",
      "audio-capture": "Не найден микрофон. Подключите его и проверьте, что он выбран в настройках Windows.",
      network: "Служба распознавания речи недоступна. Проверьте интернет и попробуйте ещё раз через минуту.",
      "no-speech": "Речь не обнаружена. Нажмите «Ответить голосом», дождитесь «Слушаю…» и начните говорить.",
      "language-not-supported": "Браузер не поддерживает распознавание для выбранного языка. Переключите язык ответа на русский или английский.",
      "bad-grammar": "Браузер не смог обработать речь. Повторите ответ короче и чётче."
    };
    return messages[errorCode] || "Не удалось распознать речь. Проверьте микрофон и попробуйте ещё раз.";
  }

  function initVoiceInput() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      els.voiceAnswerButton.hidden = true;
      return;
    }
    els.voiceAnswerButton.hidden = false;
    els.voiceAnswerButton.addEventListener("click", async () => {
      if (isWavRecording) {
        const chunksCopy = activeWavChunks.slice();
        const rateCopy = activeWavRate;
        stopVoiceInput();
        if (!chunksCopy.length) return;
        const wavBlob = buildWav16kBlob(chunksCopy, rateCopy);
        els.voiceAnswerButton.querySelector("span").textContent = "Распознаём…";
        els.voiceAnswerButton.disabled = true;
        try {
          const fd = new FormData();
          fd.append("audio", wavBlob, "speech.wav");
          fd.append("language", currentContext.language || "ru");
          const res = await fetch("/api/transcribe", { method: "POST", body: fd });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || "Ошибка распознавания речи.");
          if (data.text && data.text.trim().length > 1) {
            const base = els.chatAnswer.value.trim();
            els.chatAnswer.value = [base, data.text.trim()].filter(Boolean).join(" ");
            els.chatAnswer.dispatchEvent(new Event("input", { bubbles: true }));
            showToast("Речь распознана (WAV 16 kHz) ✓");
          } else {
            showToast("Речь не услышана. Скажите чуть громче.", "warning");
          }
        } catch (err) {
          showToast(err.message || "Не удалось распознать голос.", "warning");
        } finally {
          els.voiceAnswerButton.disabled = false;
          resetVoiceButton();
        }
        return;
      }

      try {
        activeMediaStream = await navigator.mediaDevices.getUserMedia({
          audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true }
        });
        const AC = window.AudioContext || window.webkitAudioContext;
        activeWavCtx = new AC();
        activeWavRate = activeWavCtx.sampleRate || 48000;
        const source = activeWavCtx.createMediaStreamSource(activeMediaStream);
        activeWavProcessor = activeWavCtx.createScriptProcessor(4096, 1, 1);
        activeWavChunks = [];
        isWavRecording = true;
        activeWavProcessor.onaudioprocess = (e) => {
          if (!isWavRecording) return;
          const inp = e.inputBuffer.getChannelData(0);
          const copy = new Float32Array(inp.length);
          copy.set(inp);
          activeWavChunks.push(copy);
        };
        source.connect(activeWavProcessor);
        activeWavProcessor.connect(activeWavCtx.destination);
        els.voiceAnswerButton.classList.add("recording");
        els.voiceAnswerButton.querySelector("span").textContent = "Стоп запись…";
        els.voiceAnswerButton.setAttribute("aria-label", "Остановить запись голоса");
      } catch {
        stopVoiceInput();
        showToast("Разрешите доступ к микрофону в настройках браузера.", "warning");
      }
    });
  }

  function renderFeedback(feedback) {
    const strengths = Array.isArray(feedback.strengths) ? feedback.strengths.filter(Boolean) : [];
    const improvements = Array.isArray(feedback.improvements) ? feedback.improvements.filter(Boolean) : [];
    const dimensions = feedback.dimensions || {};
    const card = document.createElement("article"); card.className = "chat-message feedback-card";
    const strengthsHTML = strengths.length ? `<p><strong>Уже хорошо:</strong></p><ul>${strengths.map((item) => `<li>${escapeHTML(item)}</li>`).join("")}</ul>` : "";
    const improvementsHTML = improvements.length ? `<p><strong>Можно усилить:</strong></p><ul>${improvements.map((item) => `<li>${escapeHTML(item)}</li>`).join("")}</ul>` : "";
    const dimensionHTML = `<div class="feedback-dimensions"><span>Ясность <b>${escapeHTML(dimensions.clarity ?? feedback.score)}/10</b></span><span>Конкретика <b>${escapeHTML(dimensions.specificity ?? feedback.score)}/10</b></span><span>Уверенность <b>${escapeHTML(dimensions.confidence ?? feedback.score)}/10</b></span></div>`;
    setChatLiveStatus("Ответ оценён", "done");
    const sampleText = feedback.sample_answer || "В проекте [название] возникла сложная задача [проблема]. Моей целью было [метрика]. Я спроектировал и внедрил [действия], благодаря чему удалось улучшить показатель на [X%] и выпустить релиз вовремя.";
    const sampleBlock = `<div class="sample-answer"><strong>Эталонный ответ на 10/10 (STAR):</strong><br><span>${escapeHTML(sampleText)}</span><div style="display:flex;gap:8px;margin-top:8px"><button type="button" class="secondary-button" data-speak-web-sample style="min-height:30px;padding:0 10px;font-size:11.5px">🔊 Прослушать эталон</button><button type="button" class="secondary-button" data-use-web-sample style="min-height:30px;padding:0 10px;font-size:11.5px">Взять за основу</button></div></div>`;
    card.innerHTML = `<div class="feedback-score"><span>${escapeHTML(feedback.score)}</span> из 10</div>${dimensionHTML}<p>${escapeHTML(feedback.summary)}</p>${strengthsHTML}${improvementsHTML}${sampleBlock}${feedback.mode === "fallback" ? `<small class="feedback-mode">Базовая оценка · ИИ офлайн</small>` : ""}`;
    card.querySelector("[data-use-web-sample]")?.addEventListener("click", () => {
      els.chatAnswer.value = sampleText;
      els.chatAnswer.focus();
    });
    card.querySelector("[data-speak-web-sample]")?.addEventListener("click", async (ev) => {
      const btn = ev.currentTarget;
      if (btn.dataset.playing === "1") {
        btn._audio?.pause();
        btn.dataset.playing = "0";
        btn.textContent = "🔊 Прослушать эталон";
        return;
      }
      btn.textContent = "Синтезируем голос…";
      try {
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: sampleText, language: currentContext.language || "ru", voice: "female" })
        });
        if (!res.ok) throw new Error();
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        btn._audio = audio;
        btn.dataset.playing = "1";
        btn.textContent = "⏹ Остановить озвучку";
        audio.onended = () => { URL.revokeObjectURL(url); btn.dataset.playing = "0"; btn.textContent = "🔊 Прослушать эталон"; };
        await audio.play();
      } catch {
        btn.dataset.playing = "0";
        btn.textContent = "🔊 Прослушать эталон";
      }
    });
    els.chatMessages.append(card); card.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  async function submitInterviewAnswer(event) {
    event.preventDefault();
    const answer = els.chatAnswer.value.trim();
    if (!activeQuestion) return showToast("Сначала выберите вопрос для тренировки.", "warning");
    if (!answer) return showToast("Напишите ответ, чтобы получить обратную связь.", "warning");
    const userMessage = document.createElement("div");
    userMessage.className = "chat-message user-message";
    userMessage.textContent = answer;
    els.chatMessages.append(userMessage);
    const thinking = document.createElement("div");
    thinking.className = "chat-message thinking-message";
    thinking.textContent = "Интервьюер анализирует ответ…";
    els.chatMessages.append(thinking);
    els.chatAnswer.value = "";
    els.chatAnswer.disabled = true;
    els.sendAnswerButton.disabled = true;
    els.voiceAnswerButton.disabled = true;
    stopVoiceInput();
    const questionForAnswer = activeQuestion;
    let answerAccepted = false;
    try {
      const response = await fetch("/api/interview-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...currentContext, question: activeQuestion, answer })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Не удалось оценить ответ.");
      answerAccepted = true;
      thinking.remove();
      renderFeedback(payload);
      if (simulationSession && !simulationSession.complete) {
        simulationSession.feedback.push({ question: questionForAnswer, answer, feedback: payload });
        updateSimulationProgress();
        if (simulationSession.feedback.length >= simulationSession.questions.length) finishInterviewSimulation();
        else { $("#simulationNextButton").hidden = false; $("#simulationNextButton").innerHTML = `Следующий вопрос ${icon("i-arrow")}`; }
      }
    } catch (error) {
      thinking.remove();
      const errorMessage = document.createElement("div");
      errorMessage.className = "chat-message";
      errorMessage.textContent = error.message || "Сервер недоступен. Проверьте подключение и попробуйте ещё раз.";
      els.chatMessages.append(errorMessage);
    } finally {
      const canContinue = !simulationSession || !answerAccepted;
      els.chatAnswer.disabled = !canContinue;
      els.sendAnswerButton.disabled = !canContinue;
      els.voiceAnswerButton.disabled = !activeQuestion || !canContinue;
      if (canContinue) els.chatAnswer.focus({ preventScroll: true });
    }
  }

  async function checkServer() {
    try {
      const response = await fetch("/api/config", { headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error("Server unavailable");
      const config = await response.json();
      els.serverStatus.className = "server-status online";
      const text = config.gemini_available ? "ИИ-ассистент онлайн" : "Базовый режим";
      els.serverStatus.lastElementChild.textContent = text;
      els.serverStatus.title = config.gemini_available ? "Персональные рекомендации генерирует ИИ" : "ИИ временно недоступен — используется встроенный алгоритм оценки.";
    } catch {
      els.serverStatus.className = "server-status offline";
      els.serverStatus.lastElementChild.textContent = "Нет соединения";
      els.serverStatus.title = "Не удалось связаться с сервером. Проверьте интернет и обновите страницу.";
    }
  }

  function resolveRouteFromLocation() {
    const hash = String(window.location.hash || "").toLowerCase();
    if (hash === "#applications") return "tracker";
    if (hash === "#offercomparison") return "offers";
    if (hash === "#agents") return "agents";
    if (hash === "#analyzer" || hash === "#workspaceheading" || hash === "#results") return "analyze";
    if (hash === "#interviewpanel") return "interview";
    const path = String(window.location.pathname || "/").toLowerCase().replace(/\/+$/, "") || "/";
    for (const [viewKey, cfg] of Object.entries(ROUTE_CONFIG)) {
      if (cfg.path === path) return viewKey;
    }
    const ssrView = document.documentElement.dataset.route;
    return ROUTE_CONFIG[ssrView] ? ssrView : "home";
  }

  function syncHeadForRoute(viewKey) {
    const cfg = ROUTE_CONFIG[viewKey] || ROUTE_CONFIG.home;
    const canonicalUrl = `${SITE_ORIGIN}${cfg.path}`;
    document.title = cfg.title;
    const descEl = $('meta[name="description"]');
    if (descEl) descEl.setAttribute("content", cfg.description);
    const canonEl = $('link[rel="canonical"]');
    if (canonEl) canonEl.setAttribute("href", canonicalUrl);
    const ogUrl = $('meta[property="og:url"]');
    if (ogUrl) ogUrl.setAttribute("content", canonicalUrl);
    const ogTitle = $('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute("content", cfg.title);
  }

  function syncHeadingTagsForRoute(viewKey) {
    $$("[data-view-heading]").forEach((el) => {
      const isTarget = el.dataset.viewHeading === viewKey;
      const desiredTag = isTarget ? "H1" : "H2";
      if (el.tagName === desiredTag) return;
      const replacement = document.createElement(desiredTag.toLowerCase());
      for (const attr of el.attributes) replacement.setAttribute(attr.name, attr.value);
      replacement.innerHTML = el.innerHTML;
      el.replaceWith(replacement);
    });
  }

  function navigateTo(viewKey, { pushState = true, scrollTop = true } = {}) {
    const targetKey = ROUTE_CONFIG[viewKey] ? viewKey : "home";
    const routeChanged = activeRoute !== targetKey;
    activeRoute = targetKey;
    document.documentElement.dataset.route = targetKey;
    $$("[data-page-view]").forEach((section) => {
      const isActive = section.dataset.pageView === targetKey;
      section.hidden = !isActive;
      if (isActive) {
        section.querySelectorAll(".reveal-on-scroll").forEach((el) => el.classList.add("is-visible"));
      }
    });
    $$("[data-route-link]").forEach((link) => {
      link.classList.toggle("active", link.dataset.routeLink === targetKey);
    });
    syncHeadingTagsForRoute(targetKey);
    syncHeadForRoute(targetKey);
    if (pushState) {
      const nextUrl = ROUTE_CONFIG[targetKey].path;
      const curPath = window.location.pathname + window.location.hash;
      if (curPath !== nextUrl) {
        try { window.history.pushState({ view: targetKey }, "", nextUrl); } catch {}
      }
    }
    if (targetKey === "builder") {
      const form = $("#resumeBuilderForm");
      if (form) {
        if (!form.elements.namedItem("name")?.value && authUser?.name) form.elements.namedItem("name").value = authUser.name;
        if (!form.elements.namedItem("target_role")?.value && authUser?.target_role) form.elements.namedItem("target_role").value = authUser.target_role;
      }
      updateBuilderLivePreview();
    }
    if (targetKey === "interview") {
      if (!currentResult?.interview_questions?.length) {
        const showcase = buildStarterShowcaseResult();
        currentResult = showcase;
        renderQuestions(showcase.interview_questions);
        renderFlashcards(showcase.flashcards, showcase.missing_keywords, showcase.matched_keywords, "ai");
        populateStarterInterviewDemo();
      }
      void ensureFlashcardAnswers();
    }
    if (scrollTop && routeChanged) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
    window.dispatchEvent(new CustomEvent("dm:route-change", { detail: { route: targetKey } }));
  }

  function updateBuilderLivePreview() {
    const form = $("#resumeBuilderForm");
    if (!form) return;
    const name = form.elements.namedItem("name")?.value.trim() || "Имя и фамилия";
    const role = form.elements.namedItem("target_role")?.value.trim() || "Желаемая должность";
    const skills = form.elements.namedItem("skills")?.value.trim() || "Укажите ваши ключевые технологии и инструменты слева…";
    const exp = form.elements.namedItem("experience")?.value.trim() || form.elements.namedItem("projects")?.value.trim() || "После нажатия «Собрать черновик» ИИ аккуратно структурирует все разделы для скачивания в PDF и Word.";
    const nEl = $("#builderLiveName");
    const rEl = $("#builderLiveRole");
    const sEl = $("#builderLiveSkills");
    const eEl = $("#builderLiveExp");
    if (nEl) nEl.textContent = name;
    if (rEl) rEl.textContent = role;
    if (sEl) sEl.textContent = skills;
    if (eEl) eEl.textContent = exp.slice(0, 420) + (exp.length > 420 ? "…" : "");
  }

  function openResumeBuilder() {
    const form = $("#resumeBuilderForm");
    if (form) {
      if (!form.elements.namedItem("name")?.value) form.elements.namedItem("name").value = authUser?.name || "";
      if (!form.elements.namedItem("target_role")?.value) form.elements.namedItem("target_role").value = authUser?.target_role || "";
    }
    const err = $("#resumeBuilderError");
    if (err) err.hidden = true;
    navigateTo("builder");
  }

  async function generateResumeDraft(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form).entries());
    const error = $("#resumeBuilderError");
    error.hidden = true;
    if (!String(values.experience || "").trim() && !String(values.projects || "").trim() && !String(values.education || "").trim()) {
      error.textContent = "Добавьте опыт работы, учебный/личный проект или сведения об образовании. Для первого резюме подойдёт учебная практика или профиль обучения.";
      error.hidden = false;
      return;
    }

    const button = $("#generateResumeButton");
    const buttonLabel = button.querySelector("span");
    button.disabled = true;
    button.classList.add("loading");
    buttonLabel.textContent = "Собираем черновик…";
    try {
      const response = await fetch("/api/generate-resume", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ ...values, language: els.language.value, job_text: els.jobText.value.trim() })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(payload.error || "Не удалось собрать черновик резюме.");
      if (typeof payload.resume_text !== "string" || payload.resume_text.trim().length < 40) throw new Error("Сервис вернул неполный черновик. Попробуйте ещё раз.");

      $("#resumeBuilderPreview").value = payload.resume_text;
      $("#resumeBuilderMode").classList.toggle("fallback", payload.mode === "fallback");
      $("#resumeBuilderModeLabel").textContent = payload.mode === "fallback" ? "Базовый шаблон" : "Создано ИИ";
      $("#resumeBuilderStatus").textContent = payload.review_note || "Проверьте текст, контакты и каждый факт перед отправкой работодателю.";
      const guideCard = $("#builderLiveGuideCard");
      if (guideCard) guideCard.hidden = true;
      $("#resumeBuilderResult").hidden = false;
      $("#resumeBuilderPreview").focus({ preventScroll: true });
    } catch (requestError) {
      error.textContent = requestError.message || "Не удалось создать черновик. Проверьте соединение с сервером.";
      error.hidden = false;
    } finally {
      button.disabled = false;
      button.classList.remove("loading");
      buttonLabel.textContent = "Собрать черновик";
    }
  }

  function useGeneratedResume() {
    const resumeText = $("#resumeBuilderPreview").value.trim();
    if (!resumeText) return showToast("Сначала создайте текст резюме.", "warning");
    cancelActiveAnalysis();
    clearSelectedFile();
    setResumeTab("manual");
    els.resumeText.value = resumeText;
    updateCounters();
    updateResumeCompleteness();
    saveResumeDraft();
    clearError();
    navigateTo("analyze");
    showToast(els.jobText.value.trim() ? "Черновик добавлен в анализ. Проверьте текст и запустите разбор." : "Черновик добавлен. Вставьте вакансию и запустите анализ.");
    els.resumeText.focus({ preventScroll: true });
  }

  function initEvents() {
    initVoiceInput();
    els.resumeText.addEventListener("input", () => { updateCounters(); updateResumeCompleteness(); scheduleDraftSave(); });
    els.resumeEditor.addEventListener("input", () => updateResumeCompleteness(els.resumeEditor.value));
    els.jobText.addEventListener("input", () => { updateCounters(); scheduleWorkspaceSave(); });
    els.githubProfile.addEventListener("input", () => { updateAnalysisReadiness(); scheduleWorkspaceSave(); });
    els.language.addEventListener("change", scheduleWorkspaceSave);
    els.strictness.addEventListener("change", scheduleWorkspaceSave);
    $("#manualTab").addEventListener("click", () => setResumeTab("manual"));
    $("#fileTab").addEventListener("click", () => setResumeTab("file"));
    els.resumeFile.addEventListener("change", () => setSelectedFile(els.resumeFile.files?.[0]));
    $("#removeFileButton").addEventListener("click", clearSelectedFile);
    els.dropZone.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); els.resumeFile.click(); }
    });
    for (const eventName of ["dragenter", "dragover"]) els.dropZone.addEventListener(eventName, (event) => { event.preventDefault(); els.dropZone.classList.add("drag-over"); });
    for (const eventName of ["dragleave", "drop"]) els.dropZone.addEventListener(eventName, (event) => { event.preventDefault(); els.dropZone.classList.remove("drag-over"); });
    els.dropZone.addEventListener("drop", (event) => setSelectedFile(event.dataTransfer?.files?.[0]));
    $$("[data-preset]").forEach((button) => button.addEventListener("click", () => {
      const preset = PRESETS[button.dataset.preset];
      if (!preset) return;
      cancelActiveAnalysis();
      clearSelectedFile();
      setResumeTab("manual");
      els.resumeText.value = preset.resume;
      els.jobText.value = preset.job;
      els.githubProfile.value = "";
      updateCounters();
      updateResumeCompleteness();
      saveResumeDraft();
      saveWorkspaceState();
      clearError();
      if (button.hasAttribute("data-open-analyze-after")) {
        navigateTo("analyze");
        showToast("Пример загружен — можно нажать «Разобрать резюме»!");
      } else {
        showToast("Пример загружен — можно запускать анализ.");
      }
      els.resumeText.focus({ preventScroll: true });
    }));
    $("#clearFieldsButton").addEventListener("click", () => {
      cancelActiveAnalysis();
      els.resumeText.value = "";
      els.jobText.value = "";
      els.githubProfile.value = "";
      clearSelectedFile();
      setResumeTab("manual");
      updateCounters();
      updateResumeCompleteness();
      saveResumeDraft();
      saveWorkspaceState();
      clearError();
      els.results.hidden = true;
      currentResult = null;
      currentHistoryEntryId = null;
      resetInterviewChrome();
      currentContext = { resumeText: "", jobText: "", language: els.language.value, strictness: els.strictness.value, githubProfile: "" };
      els.resumeEditor.value = "";
      showToast("Поля очищены.");
      els.resumeText.focus({ preventScroll: true });
    });
    els.analyzeButton.addEventListener("click", analyze);
    $("#quickAnalyzeButton").addEventListener("click", analyze);
    $("#addApplicationFromResultsButton").addEventListener("click", openApplicationDialog);
    $("#printButton").addEventListener("click", () => beginPrint("audit"));
    $("#printResumeButton").addEventListener("click", () => beginPrint("resume"));
    $("#downloadResumeDocxButton").addEventListener("click", (event) => downloadResumeDocx(els.resumeEditor.value || currentContext.resumeText || els.resumeText.value, event.currentTarget));
    $("#downloadBuilderResumeDocxButton").addEventListener("click", (event) => downloadResumeDocx($("#resumeBuilderPreview").value, event.currentTarget));
    els.rescoreButton.addEventListener("click", rescoreResume);
    $("#openResumeBuilderButton")?.addEventListener("click", openResumeBuilder);
    $("#resumeBuilderForm")?.addEventListener("input", updateBuilderLivePreview);
    $("#resumeBuilderForm")?.addEventListener("submit", generateResumeDraft);
    $("#editResumeBuilderAnswers")?.addEventListener("click", () => {
      const firstInput = $("#resumeBuilderForm input[name='name']");
      firstInput?.focus();
      firstInput?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
    $("#printGeneratedResumeButton")?.addEventListener("click", () => beginPrint("resume", $("#resumeBuilderPreview").value));
    $("#useGeneratedResumeButton")?.addEventListener("click", useGeneratedResume);
    $("#copyCoverButton").addEventListener("click", () => copyText(els.coverLetterEditor.value));
    els.generateCoverButton.addEventListener("click", generateCoverLetter);
    els.coverLetterEditor.addEventListener("change", saveCoverLetterEdit);
    $("#clearHistoryButton").addEventListener("click", () => {
      if (!history.length) return showToast("История уже пуста.", "warning");
      history = [];
      persistHistory();
      showToast("История проверок очищена.");
    });
    $("#saveResumeVersionButton").addEventListener("click", () => {
      const text = els.resumeEditor.value.trim();
      const evaluatedText = String(currentResult?.resume_text || currentContext.resumeText || "").trim();
      const score = currentResult && text === evaluatedText ? currentResult.match_score : null;
      saveResumeVersion(score, text);
      showToast(score === null ? "Версия сохранена без оценки — выполните Re-score для сравнения баллов." : "Версия резюме сохранена.");
    });
    $("#compareResumeVersionsButton").addEventListener("click", compareResumeVersions);
    $("#resumeVersionDiffOutput").addEventListener("click", (event) => { const button = event.target.closest("[data-restore-resume-version]"); if (button) restoreResumeVersion(button.dataset.restoreResumeVersion); });
    $("#applicationFilter").addEventListener("change", (event) => { applicationFilter = event.currentTarget.value; renderApplications(); });
    $("#applicationSearch").addEventListener("input", (event) => { applicationSearchQuery = event.currentTarget.value.trim().toLocaleLowerCase("ru-RU"); renderApplications(); });
    $("#addApplicationButton").addEventListener("click", openApplicationDialog);
    $("#seedDemoDataButton").addEventListener("click", addDemoApplications);
    $("#applicationForm").addEventListener("submit", saveApplication);
    $("#offerForm").addEventListener("submit", saveOffer);
    $("#offerList").addEventListener("click", (event) => {
      const remove = event.target.closest("[data-delete-offer]");
      if (!remove) return;
      offers = offers.filter((offer) => offer.id !== remove.dataset.deleteOffer);
      persistOffers();
      showToast("Предложение удалено из сравнения.");
    });
    $$('[data-offer-priority]').forEach((input) => input.addEventListener("input", () => {
      const key = input.dataset.offerPriority;
      offerPriorities[key] = Math.max(1, Math.min(5, Number(input.value) || 1));
      const output = $(`#priority${key[0].toUpperCase()}${key.slice(1)}Value`);
      if (output) output.value = String(offerPriorities[key]);
      saveOfferPriorities();
    }));
    $("#offerSalaryTarget").addEventListener("input", (event) => {
      offerPriorities.salaryTarget = Math.max(0, Number(event.currentTarget.value) || 0);
      saveOfferPriorities();
    });
    $("#closeApplicationDialogButton").addEventListener("click", () => $("#applicationDialog").close());
    $("#cancelApplicationButton").addEventListener("click", () => $("#applicationDialog").close());
    $("#applicationDialog").addEventListener("click", (event) => { if (event.target === event.currentTarget) event.currentTarget.close(); });
    $("#applicationList").addEventListener("change", (event) => {
      const select = event.target.closest("[data-application-status]");
      if (!select) return;
      const item = applications.find((application) => application.id === select.dataset.applicationStatus);
      if (!item) return;
      item.status = APPLICATION_STATUSES[select.value] ? select.value : "saved";
      item.updated_at = new Date().toISOString();
      persistApplications();
    });
    $(".applications-panel").addEventListener("click", (event) => {
      const remove = event.target.closest("[data-delete-application]");
      const load = event.target.closest("[data-load-application], [data-reminder-application]");
      if (remove) {
        applications = applications.filter((item) => item.id !== remove.dataset.deleteApplication);
        persistApplications();
        showToast("Отклик удалён.");
      } else if (load) {
        const applicationId = load.dataset.loadApplication || load.dataset.reminderApplication;
        window.location.href = `/reminders.html?id=${encodeURIComponent(applicationId)}`;
      }
    });
    els.historyList.addEventListener("click", (event) => {
      const button = event.target.closest("[data-history-id]");
      if (button) loadHistoryEntry(button.dataset.historyId);
    });
    $("#roadmapList").addEventListener("change", (event) => {
      const checkbox = event.target.closest("[data-roadmap-index]");
      if (!checkbox) return;
      const checkboxes = $$("[data-roadmap-index]", $("#roadmapList"));
      const progress = checkboxes.map((item) => item.checked);
      checkbox.closest(".roadmap-step")?.classList.toggle("is-complete", checkbox.checked);
      try { localStorage.setItem(roadmapProgressKey(), JSON.stringify(progress)); }
      catch { showToast("Прогресс не удалось сохранить в браузере.", "warning"); }
    });
    $$(".result-tab").forEach((tab) => tab.addEventListener("click", () => {
      const name = tab.id === "coverTab" ? "cover" : tab.id === "interviewTab" ? "interview" : "overview";
      setResultTab(name);
    }));
    els.questionList.addEventListener("click", (event) => {
      const hintButton = event.target.closest("[data-hint-index]");
      if (hintButton) {
        const hint = $(`#hint-${hintButton.dataset.hintIndex}`, els.questionList);
        const expanded = hintButton.getAttribute("aria-expanded") === "true";
        hint.hidden = expanded;
        hintButton.setAttribute("aria-expanded", String(!expanded));
        hintButton.innerHTML = `${icon("i-help")}${expanded ? "Подсказка" : "Скрыть подсказку"}`;
        return;
      }
      const practiceButton = event.target.closest("[data-question-index]");
      if (practiceButton) {
        const question = currentResult?.interview_questions?.[Number(practiceButton.dataset.questionIndex)]?.question;
        if (question) {
          simulationSession = null;
          $("#simulationProgress").hidden = true;
          $("#simulationNextButton").hidden = true;
          chooseQuestion(question);
          setResultTab("interview");
          $("#chatHeading").scrollIntoView({ behavior: "smooth", block: "center" });
        }
      }
    });
    els.flashcardCard.addEventListener("click", flipFlashcard);
    $(".flashcard-panel").addEventListener("click", (event) => {
      const rating = event.target.closest("[data-review-rating]");
      if (rating) rateCurrentFlashcard(rating.dataset.reviewRating);
    });
    $("#flashcardFlip").addEventListener("click", flipFlashcard);
    $("#flashcardPrevious").addEventListener("click", () => moveFlashcard(-1));
    $("#flashcardNext").addEventListener("click", () => moveFlashcard(1));
    els.generateFlashcardsButton.addEventListener("click", () => void ensureFlashcardAnswers(true));
    $("#startSimulationButton").addEventListener("click", beginInterviewSimulation);
    $("#simulationNextButton").addEventListener("click", advanceInterviewSimulation);
    $("#generateStarStoryButton").addEventListener("click", generateStarStory);
    $("#useStarStoryButton").addEventListener("click", putStarStoryInAnswer);
    $("#copyStarStoryButton").addEventListener("click", () => copyText($("#starStoryText").value));
    els.chatForm.addEventListener("submit", submitInterviewAnswer);
    $("#rewriteList").addEventListener("click", (event) => {
      const button = event.target.closest("[data-copy-index]");
      const item = currentResult?.rewrite_suggestions?.[Number(button?.dataset.copyIndex)];
      if (item) copyText(item.after);
    });
    document.addEventListener("click", (event) => {
      const routeLink = event.target.closest("[data-route-link]");
      if (routeLink && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0) {
        const targetRoute = routeLink.dataset.routeLink;
        if (ROUTE_CONFIG[targetRoute]) {
          event.preventDefault();
          navigateTo(targetRoute);
          return;
        }
      }
      const presetBtn = event.target.closest("[data-interview-preset]");
      if (presetBtn) {
        const roleKey = presetBtn.dataset.interviewPreset;
        const packs = {
          frontend: buildStarterShowcaseResult().interview_questions,
          analyst: [
            { question: "Как вы строите модель бизнес-процесса AS-IS и TO-BE в BPMN 2.0?", hint: "Опишите участников (пулы/дорожки), события, шлюзы и проверку граничных случаев со стейкхолдерами." },
            { question: "Приведите пример сложного SQL-запроса для расчёта продуктовой воронки или поиска аномалий.", hint: "Упомяните CTE, оконные функции (ROW_NUMBER, LAG) и оптимизацию по индексам." },
            { question: "Как вы описываете требования к интеграции REST API и проверяете контракты с разработкой?", hint: "Расскажите про OpenAPI/Swagger, коды ответов, таймауты, идемпотентность и тест-кейсы приёмки." },
            { question: "Что делать, если заказчик требует срочно выпустить фичу без согласованных критериев приёмки?", hint: "Покажите подход к приоритизации, оценке рисков и фиксации минимального скоупа MVP." },
            { question: "Как вы измеряете эффект внедрённого процесса или новой фичи в продукте?", hint: "Назовите конкретные продуктовые KPI, конверсию, время цикла и сбор обратной связи." }
          ],
          sysadmin: [
            { question: "Сервер под Linux неожиданно перестал отвечать на HTTP-запросы. Ваши первые 5 шагов диагностики?", hint: "Упомяните проверку CPU/RAM/IO (top/htop, iostat), свободного места (df -h, inodes), логов systemd/nginx и сетевых сокетов (ss -tulpn)." },
            { question: "Как вы автоматизируете настройку серверов и деплой с помощью Ansible и Docker?", hint: "Расскажите про идемпотентность playbook, переменные/секреты, мультистейдж Dockerfiles и healthcheck." },
            { question: "Как устроен жизненный цикл HTTPS-запроса до приложения за обратным прокси Nginx?", hint: "DNS -> TCP/TLS handshake -> Nginx proxy_pass -> заголовки X-Forwarded-* -> upstream сервис." },
            { question: "Какие меры резервного копирования и проверки восстановления PostgreSQL вы настраиваете?", hint: "Упомяните pg_dump / WAL-архивирование, правило 3-2-1 и регулярное тестовое восстановление на стенде." },
            { question: "Как защитить инфраструктуру и корпоративный периметр от брутфорса и утечки секретов?", hint: "SSH-ключи, fail2ban/ufw, принцип наименьших привилегий, ротация секретов и аудит логов." }
          ]
        };
        const chosenQuestions = packs[roleKey];
        if (chosenQuestions && currentResult) {
          $$("[data-interview-preset]").forEach((b) => b.classList.toggle("is-active", b === presetBtn));
          currentResult = { ...currentResult, interview_questions: chosenQuestions };
          simulationSession = null;
          $("#simulationProgress").hidden = true;
          $("#simulationNextButton").hidden = true;
          renderQuestions(chosenQuestions);
          chooseQuestion(chosenQuestions[0].question);
          $("#interviewContextNote").textContent = `Активный трек: ${presetBtn.textContent} · нажмите на любой вопрос или начните симуляцию.`;
          showToast(`Загружены вопросы трека «${presetBtn.textContent}».`);
        }
      }
    });
    window.addEventListener("popstate", () => navigateTo(resolveRouteFromLocation(), { pushState: false, scrollTop: false }));
    window.addEventListener("hashchange", () => {
      const target = resolveRouteFromLocation();
      if (target !== activeRoute) navigateTo(target, { pushState: true, scrollTop: true });
    });
    document.querySelectorAll("[data-open-builder]").forEach((button) => {
      button.addEventListener("click", (event) => {
        event.preventDefault();
        openResumeBuilder();
      });
    });
    const dialog = $("#helpDialog");
    $("#helpButton")?.addEventListener("click", () => dialog.showModal());
    document.querySelectorAll("[data-open-help]").forEach((button) => button.addEventListener("click", () => dialog.showModal()));
    const footerYear = $("#footerYear");
    if (footerYear) footerYear.textContent = String(new Date().getFullYear());
    $("#closeHelpButton")?.addEventListener("click", () => dialog.close());
    dialog?.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
    els.profileButton?.addEventListener("click", openAccountDialog);
    els.topbarProfileButton?.addEventListener("click", openAccountDialog);
    $("#closeAccountButton").addEventListener("click", () => els.accountDialog.close());
    els.accountDialog.addEventListener("click", (event) => { if (event.target === els.accountDialog) els.accountDialog.close(); });
    $("#loginAccountTab").addEventListener("click", () => setAccountAuthTab("login"));
    $("#registerAccountTab").addEventListener("click", () => setAccountAuthTab("register"));
    $("#forgotPasswordButton")?.addEventListener("click", () => setAccountAuthTab("forgot"));
    $("#backToLoginFromForgot")?.addEventListener("click", () => setAccountAuthTab("login"));
    $("#forgotSendCodeButton")?.addEventListener("click", requestForgotPasswordCode);
    $("#loginForm").addEventListener("submit", submitLogin);
    $("#registerForm").addEventListener("submit", submitRegistration);
    $("#forgotPasswordForm")?.addEventListener("submit", submitForgotPasswordReset);
    $("#profileForm").addEventListener("submit", submitProfile);
    $("#profileAvatarInput").addEventListener("change", handleProfileAvatarChange);
    $("#removeProfileAvatarButton").addEventListener("click", () => { pendingAvatarData = ""; updateAvatarDisplays(); });
    $("#logoutOtherSessionsButton").addEventListener("click", endOtherSessions);
    $("#exportProfileDataButton").addEventListener("click", exportProfileData);
    $("#demoLoginButton").addEventListener("click", async () => {
      clearAccountError();
      if (currentResult && !window.confirm("Вы перейдёте в демо-аккаунт. Текущий разбор останется в истории гостевого режима — к нему можно вернуться после выхода. Продолжить?")) return;
      try {
        const payload = await sendAccountRequest("/api/auth/demo", { method: "POST" });
        acceptSignedInSession(payload);
      } catch (error) { showAccountError(error.message || "Демо-вход временно недоступен."); }
    });
    $("#logoutButton").addEventListener("click", signOut);
    $("#deleteAccountButton").addEventListener("click", deleteAccount);
    document.addEventListener("click", (event) => {
      const toggle = event.target.closest("[data-toggle-password]");
      if (!toggle) return;
      const input = $(`#${toggle.dataset.target}`);
      if (!input) return;
      const showing = input.type === "password";
      input.type = showing ? "text" : "password";
      toggle.innerHTML = icon(showing ? "i-eye-off" : "i-eye");
      toggle.setAttribute("aria-label", showing ? "Скрыть пароль" : "Показать пароль");
    });
    $("#accountAuthView").addEventListener("input", clearAccountError);
    $("#accountProfileView").addEventListener("input", () => { clearAccountError(); updateProfileCompleteness(); });
    $("#accountProfileView").addEventListener("change", updateProfileCompleteness);
    document.addEventListener("keydown", (event) => {
      if (!(event.ctrlKey || event.metaKey) || event.key !== "Enter" || event.isComposing || event.target.closest("dialog")) return;
      if (event.target === els.chatAnswer && !els.chatAnswer.disabled) {
        event.preventDefault();
        els.chatForm.requestSubmit();
      } else if (event.target === els.resumeEditor && currentResult) {
        event.preventDefault();
        rescoreResume();
      } else if (event.target === els.resumeText || event.target === els.jobText || event.target === document.body) {
        event.preventDefault();
        analyze();
      }
    });
    window.addEventListener("beforeunload", () => { saveResumeDraft(); saveWorkspaceState(); });
    initNaturalProductFeatures();
  }

  function renderA4Preview(rawText) {
    const sheet = $("#a4Sheet");
    if (!sheet) return;
    const text = String(rawText || els.resumeEditor?.value || els.resumeText?.value || "").trim();
    if (!text) {
      sheet.innerHTML = `<div class="a4-empty">Текст резюме появится здесь после ввода или анализа.</div>`;
      return;
    }
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const nameLine = lines[0] || "Кандидат";
    const subLine = lines[1] && lines[1].length < 110 ? lines[1] : "Профессиональное резюме";
    const bodyLines = lines.slice(lines[1] && lines[1].length < 110 ? 2 : 1);
    const sectionHeaderRe = /^(опыт|навыки|образование|проекты|достижения|о себе|контакты|skills|experience|education|projects|summary)/iu;
    let html = `<header class="a4-doc-head"><h4>${escapeHTML(nameLine)}</h4><p>${escapeHTML(subLine)}</p></header><div class="a4-doc-body">`;
    for (const line of bodyLines) {
      if (sectionHeaderRe.test(line) || (line.length < 42 && line.endsWith(":"))) {
        html += `<h5 class="a4-sec-title">${escapeHTML(line.replace(/:$/, ""))}</h5>`;
      } else if (/^[•\-*–]/.test(line)) {
        html += `<div class="a4-bullet">${escapeHTML(line.replace(/^[•\-*–]\s*/, ""))}</div>`;
      } else {
        html += `<p class="a4-par">${escapeHTML(line)}</p>`;
      }
    }
    html += `</div>`;
    sheet.innerHTML = html;
  }

  function updatePersonalGreetingAndContinue() {
    const node = $("#personalGreeting");
    if (node) {
      const hour = new Date().getHours();
      const greet = hour < 6 ? "ДОБРОЙ НОЧИ" : hour < 12 ? "ДОБРОЕ УТРО" : hour < 18 ? "ДОБРЫЙ ДЕНЬ" : "ДОБРЫЙ ВЕЧЕР";
      const userPart = authUser?.name ? `, ${authUser.name.toUpperCase()}` : "";
      node.textContent = `${greet}${userPart} · КАРЬЕРНЫЙ АССИСТЕНТ`;
    }
    const banner = $("#continueSessionBanner");
    if (!banner) return;
    const latest = history[0];
    if (latest && latest.result && els.results.hidden) {
      banner.hidden = false;
      $("#continueSessionTitle").textContent = `Продолжить: ${latest.title || "Последний разбор"}`;
      $("#continueSessionMeta").textContent = `Match Score ${Math.round(Number(latest.result.match_score) || 0)}% · Нажмите, чтобы открыть результаты и вопросы интервью`;
    } else {
      banner.hidden = true;
    }
  }

  async function importVacancyFromHh(queryText) {
    const input = $("#hhUrlInput");
    const button = $("#hhImportButton");
    const query = String(queryText || input?.value || "").trim();
    if (!query) return showToast("Вставьте ссылку на вакансию hh.kz или название должности.", "warning");
    if (input) input.value = query;
    const orig = button ? button.textContent : "";
    if (button) { button.disabled = true; button.textContent = "Загружаем…"; }
    try {
      const res = await fetch("/api/import-vacancy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Не удалось загрузить вакансию с hh.kz.");
      els.jobText.value = data.job_text || "";
      updateCounters();
      saveWorkspaceState();
      showToast(`Загружена вакансия «${data.title}» (${data.company})`);
    } catch (err) {
      showToast(err.message || "Ошибка импорта с hh.kz", "warning");
    } finally {
      if (button) { button.disabled = false; button.textContent = orig || "Загрузить с hh.kz"; }
    }
  }

  function initNaturalProductFeatures() {
    updatePersonalGreetingAndContinue();
    renderA4Preview();
    els.resumeEditor?.addEventListener("input", () => renderA4Preview(els.resumeEditor.value));
    els.resumeText?.addEventListener("input", () => { if (!currentResult) renderA4Preview(els.resumeText.value); });

    $("#continueSessionButton")?.addEventListener("click", () => {
      const latest = history[0];
      if (!latest) return;
      $("#continueSessionBanner").hidden = true;
      renderResult(latest.result, { baselineMatchScore: latest.baselineMatchScore ?? latest.result.match_score });
    });

    $("#hhImportButton")?.addEventListener("click", () => importVacancyFromHh());
    $("#hhUrlInput")?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); importVacancyFromHh(); }
    });
    $$("[data-hh-query]").forEach((btn) => {
      btn.addEventListener("click", () => importVacancyFromHh(btn.dataset.hhQuery));
    });

    // 1-click insert missing skill into resume editor + instant rescore
    $("#missingKeywords")?.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-insert-skill]");
      if (!btn || !els.resumeEditor) return;
      const skill = btn.dataset.insertSkill;
      if (!skill) return;
      const cur = els.resumeEditor.value.trim();
      els.resumeEditor.value = cur.includes("Ключевые навыки:") ? cur.replace(/Ключевые навыки:\s*/i, `Ключевые навыки: ${skill}, `) : `${cur}\n\nДополнительные навыки: ${skill}`;
      renderA4Preview(els.resumeEditor.value);
      showToast(`Навык «${skill}» добавлен в редактор резюме — пересчитываем балл…`);
      rescoreResume();
    });

    // 1-click apply STAR rewrite suggestion into resume editor
    $("#rewriteList")?.addEventListener("click", (e) => {
      const applyBtn = e.target.closest("[data-apply-rewrite]");
      if (!applyBtn || !els.resumeEditor) return;
      const item = currentResult?.rewrite_suggestions?.[Number(applyBtn.dataset.applyRewrite)];
      if (!item) return;
      const cur = els.resumeEditor.value;
      if (item.before && cur.includes(item.before)) {
        els.resumeEditor.value = cur.replace(item.before, item.after);
      } else {
        els.resumeEditor.value = `${cur.trim()}\n• ${item.after}`;
      }
      renderA4Preview(els.resumeEditor.value);
      showToast("Формулировка вставлена в ваше резюме — пересчитываем балл…");
      rescoreResume();
    });

    // A4 template switcher
    $$("[data-a4-template]").forEach((btn) => {
      btn.addEventListener("click", () => {
        $$("[data-a4-template]").forEach((b) => b.classList.toggle("active", b === btn));
        const sheet = $("#a4Sheet");
        if (sheet) sheet.dataset.template = btn.dataset.a4Template;
      });
    });

    initCustomLuxuryDropdowns();

    $("#seedDemoOffersButton")?.addEventListener("click", seedDemoOffers);
    $("#offerComparison")?.addEventListener("click", (e) => {
      const seedBtn = e.target.closest("[data-seed-demo-offers]");
      if (seedBtn) {
        seedDemoOffers();
        return;
      }
      const openFormBtn = e.target.closest("[data-open-offer-form]");
      if (openFormBtn) {
        const details = $("#offerAddDetails");
        if (details) {
          details.open = true;
          details.scrollIntoView({ behavior: "smooth", block: "center" });
        }
        return;
      }
      const presetBtn = e.target.closest("[data-salary-preset]");
      if (presetBtn) {
        const val = Number(presetBtn.dataset.salaryPreset) || 0;
        const input = $("#offerSalaryTarget");
        if (input && val) {
          input.value = String(val);
          offerPriorities.salaryTarget = val;
          saveOfferPriorities();
        }
        return;
      }
      const salaryStepBtn = e.target.closest("[data-salary-step]");
      if (salaryStepBtn) {
        const input = $("#offerSalaryTarget");
        const next = Math.max(0, Math.min(100000000, (Number(input?.value) || 0) + Number(salaryStepBtn.dataset.salaryStep)));
        if (input) input.value = next ? String(next) : "";
        offerPriorities.salaryTarget = next;
        saveOfferPriorities();
        return;
      }
      const stepBtn = e.target.closest("[data-step-val]");
      if (stepBtn) {
        const group = stepBtn.closest("[data-priority-target]");
        const key = group?.dataset.priorityTarget;
        const val = Number(stepBtn.dataset.stepVal) || 3;
        if (key) {
          offerPriorities[key] = val;
          syncPrioritySegmentsUI();
          saveOfferPriorities();
        }
        return;
      }
      const profileBtn = e.target.closest("[data-priority-profile]");
      if (profileBtn) {
        const prof = profileBtn.dataset.priorityProfile;
        $$("[data-priority-profile]").forEach((b) => b.classList.toggle("is-active", b === profileBtn));
        const presets = {
          income: { salary: 5, schedule: 2, duties: 3, conditions: 5 },
          balance: { salary: 4, schedule: 5, duties: 3, conditions: 4 },
          growth: { salary: 3, schedule: 3, duties: 5, conditions: 3 }
        };
        const chosen = presets[prof];
        if (chosen) {
          Object.assign(offerPriorities, chosen);
          syncPrioritySegmentsUI();
          saveOfferPriorities();
        }
      }
    });
    syncPrioritySegmentsUI();
  }

  function initCustomLuxuryDropdowns() {
    const STAGE_DOTS = {
      ru: "#C85A32", en: "#63869A", kk: "#758955",
      friendly: "#2E7D32", standard: "#C85A32", strict: "#D32F2F",
      corporate: "#C85A32", confident: "#2E7D32", startup: "#63869A", elevator: "#ED6C02",
      all: "#96928A", saved: "#63869A", applied: "#C85A32", screening: "#ED6C02", interview: "#8B5CF6", offer: "#2E7D32", rejected: "#D32F2F"
    };

    function enhanceSelect(sel) {
      if (!sel || sel.dataset.dmSelectEnhanced) return;
      sel.dataset.dmSelectEnhanced = "1";
      const wrap = document.createElement("div");
      wrap.className = "dm-custom-select";
      sel.parentNode.insertBefore(wrap, sel);
      wrap.appendChild(sel);

      const trigger = document.createElement("button");
      trigger.type = "button";
      trigger.className = "dm-select-trigger";

      const menu = document.createElement("div");
      menu.className = "dm-select-menu";

      function buildOptions() {
        menu.innerHTML = "";
        Array.from(sel.options).forEach((opt) => {
          const item = document.createElement("button");
          item.type = "button";
          item.className = `dm-select-option${opt.value === sel.value ? " is-selected" : ""}`;
          item.dataset.val = opt.value;
          const dotColor = STAGE_DOTS[opt.value] || "var(--accent)";
          item.innerHTML = `<span class="dm-opt-left"><span class="dm-opt-dot" style="background:${dotColor}"></span><span class="dm-opt-label">${escapeHTML(opt.textContent)}</span></span><span class="dm-opt-check">✓</span>`;
          item.addEventListener("click", (e) => {
            e.stopPropagation();
            sel.value = opt.value;
            sel.dispatchEvent(new Event("change", { bubbles: true }));
            syncTrigger();
            wrap.classList.remove("is-open");
          });
          menu.appendChild(item);
        });
      }

      function syncTrigger() {
        buildOptions();
        const activeOpt = sel.options[sel.selectedIndex] || sel.options[0];
        const dotColor = STAGE_DOTS[sel.value] || "var(--accent)";
        trigger.innerHTML = `<span class="dm-opt-left"><span class="dm-opt-dot" style="background:${dotColor}"></span><span class="dm-opt-label">${escapeHTML(activeOpt ? activeOpt.textContent : "Выбрать")}</span></span><svg class="dm-select-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>`;
      }

      trigger.addEventListener("click", (e) => {
        e.stopPropagation();
        const willOpen = !wrap.classList.contains("is-open");
        $$(".dm-custom-select.is-open").forEach((other) => other.classList.remove("is-open"));
        if (willOpen) {
          syncTrigger();
          wrap.classList.add("is-open");
        }
      });

      sel.addEventListener("change", syncTrigger);
      const mo = new MutationObserver(syncTrigger);
      mo.observe(sel, { childList: true, subtree: true, attributes: true });

      wrap.appendChild(trigger);
      wrap.appendChild(menu);
      syncTrigger();
    }

    $$("select").forEach(enhanceSelect);
    const bodyObserver = new MutationObserver(() => { $$("select:not([data-dm-select-enhanced])").forEach(enhanceSelect); });
    bodyObserver.observe(document.body, { childList: true, subtree: true });

    document.addEventListener("click", () => {
      $$(".dm-custom-select.is-open").forEach((w) => w.classList.remove("is-open"));
    });
  }

  function isoDayOffset(days) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  }

  function buildStarterShowcaseResult() {
    const resumeText = PRESETS.frontend.resume;
    const jobText = PRESETS.frontend.job;
    return {
      mode: "ai",
      match_score: 88,
      resume_text: resumeText,
      summary: "Сильное совпадение по ключевому стеку React 18, TypeScript и Next.js (88%). Опыт проектирования UI-библиотеки в Storybook и оптимизации Core Web Vitals напрямую закрывает продуктовые задачи команды цифровых сервисов. Для выхода на 95%+ рекомендуется явно указать опыт работы с GraphQL, контейнеризацией Docker и метрики нагрузочного тестирования.",
      matched_keywords: ["React 18", "TypeScript", "Next.js", "JavaScript (ES6+)", "REST API", "Storybook", "Jest", "CI/CD", "Git", "Figma", "Agile / Scrum"],
      missing_keywords: ["GraphQL", "Docker", "Cypress E2E", "Web Vitals (LCP/CLS)"],
      requirement_analysis: [
        { requirement: "Коммерческий опыт разработки на React и TypeScript от 3 лет", status: "matched", evidence: "4 года коммерческого опыта в BrightLab и PixelNorth, перевод ключевых модулей на TypeScript." },
        { requirement: "Проектирование переиспользуемых компонентов и работа с дизайн-системой", status: "matched", evidence: "Переработала общие UI-компоненты и внедрила Storybook для команды из 6 разработчиков." },
        { requirement: "Интеграция REST API, обработка состояний загрузки и ошибок", status: "matched", evidence: "Подключила клиентские сервисы к REST API с централизованной обработкой ошибок." },
        { requirement: "Покрытие бизнес-логики тестами (Jest, Cypress) и участие в Code Review", status: "partial", evidence: "Указан Jest и регулярное проведение code review; рекомендуется добавить пример E2E-тестов на Cypress." },
        { requirement: "Оптимизация производительности Web Vitals и доступности (a11y)", status: "matched", evidence: "Оптимизация загрузки изображений, бандла и повышение доступности клиентских страниц." },
        { requirement: "Опыт работы с GraphQL и контейнеризацией фронтенд-сервисов в Docker", status: "missing", evidence: "В текущем тексте резюме не упомянуты GraphQL-схемы и сборка образов Docker." }
      ],
      strengths: [
        "4 года подтверждённого продуктового опыта на целевом стеке React + TypeScript + Next.js.",
        "Практический опыт создания и внедрения дизайн-системы в Storybook на команду из 6 инженеров.",
        "Понимание полного цикла поставки: CI/CD, тестирование на Jest, code review и работа по Scrum.",
        "Фокус на скорости загрузки интерфейсов, отзывчивости верстки и веб-доступности (Accessibility)."
      ],
      weaknesses: [
        "В ряде пунктов опыта не хватает количественных бизнес-метрик (на сколько процентов ускорился LCP или сократилось время релиза).",
        "Не раскрыт практический опыт работы с GraphQL и контейнеризацией фронтенда в Docker.",
        "Не указан конкретный инструмент E2E-тестирования (например, Cypress или Playwright)."
      ],
      rewrite_suggestions: [
        {
          before: "Разрабатывала интерфейсы личного кабинета и каталога на React, TypeScript и Next.js.",
          after: "Спроектировала и запустила модули личного кабинета и каталога на React 18, TypeScript и Next.js для 50 000+ ежемесячных пользователей, сократив время отклика страниц (LCP) на 34%.",
          why: "Добавляет масштаб аудитории и конкретную метрику Core Web Vitals."
        },
        {
          before: "Переработала общие UI-компоненты и внедрила Storybook для команды из 6 разработчиков.",
          after: "Создала единую дизайн-систему из 32+ переиспользуемых компонентов в Storybook на TypeScript для 6 разработчиков, ускорив сборку новых продуктовых экранов на 28%.",
          why: "Показывает инженерный вклад и измеримую пользу для скорости команды."
        },
        {
          before: "Подключила REST API, настроила обработку ошибок и состояния загрузки.",
          after: "Спроектировала типизированный слой интеграции с REST API и GraphQL с кэшированием запросов и покрытием критичной логики unit-тестами на Jest до 82%.",
          why: "Закрывает требования по типизации API и покрытию автотестами."
        }
      ],
      recommendation: "Добавьте 2–3 точные метрики в описание опыта в BrightLab (ускорение LCP в %, количество компонентов в Storybook, % покрытия тестами Jest) и упомяните практику работы с Docker и GraphQL — это поднимет ваш Match Score выше 94%.",
      salary_estimate: {
        level: "Middle+ / Senior Frontend",
        range_kzt: "850 000 – 1 250 000 ₸ / мес",
        growth_tip: "Добавление в портфолио архитектуры микрофронтендов, GraphQL и E2E-тестирования (Cypress/Playwright) позволяет претендовать на вилку 1 300 000+ ₸ в финтех-командах Алматы и Астаны.",
        source: "Рыночный ориентир IT-сектора Казахстана (Алматы / Астана · FinTech & E-commerce)",
        live_data: false
      },
      roadmap: [
        { days: "Дни 1–2", topic: "Усиление резюме метриками и ключевыми навыками", action: "Вставьте готовые STAR-формулировки с цифрами LCP и Storybook, добавьте навыки GraphQL и Docker в блок компетенций." },
        { days: "Дни 3–4", topic: "Архитектура React 18, Next.js и оптимизация Web Vitals", action: "Повторите паттерны мемоизации, Server/Client Components в Next.js, code-splitting и профилирование рендеров." },
        { days: "День 5", topic: "Практика автотестов (Jest + Cypress) и типизации TypeScript", action: "Подготовьте краткий рассказ о том, как вы тестируете асинхронные хуки, формы и защищаете API-контракты." },
        { days: "Дни 6–7", topic: "Голосовая репетиция интервью по методу STAR", action: "Пройдите 5 вопросов в тренажёре интервью вслух, сверяясь с эталонными ответами 10/10." }
      ],
      github_profile: {
        username: "aliyasadykova",
        interview_tip: "На интервью покажите архитектуру дизайн-системы в репозитории fintech-ui-kit и расскажите, как настроен пайплайн проверок типов и тестов.",
        repositories: [
          { name: "fintech-ui-kit", url: "https://github.com/aliyasadykova/fintech-ui-kit", description: "Библиотека из 35+ доступных React/TypeScript компонентов со Storybook и токенами дизайн-системы.", language: "TypeScript" },
          { name: "next-commerce-portal", url: "https://github.com/aliyasadykova/next-commerce-portal", description: "Клиентский портал и каталог на Next.js с SSR, оптимизацией Core Web Vitals и покрытием Jest/Cypress.", language: "TypeScript" },
          { name: "graphql-rest-state-lab", url: "https://github.com/aliyasadykova/graphql-rest-state-lab", description: "Примеры кэширования, нормализации данных и отказоустойчивых запросов для высоконагруженного фронтенда.", language: "JavaScript" }
        ]
      },
      cover_letter: "Здравствуйте, команда продуктовой разработки!\n\nОткликаюсь на позицию Middle / Senior Frontend-разработчика. За последние 4 года в BrightLab и PixelNorth я специализируюсь на создании быстрых и масштабируемых клиентских сервисов на React, TypeScript и Next.js.\n\nНа текущем проекте я переработала архитектуру общих UI-компонентов и внедрила единый Storybook для команды из 6 инженеров, что заметно ускорило выпуск новых фич и сократило количество визуальных регрессий. Ежедневно работаю с интеграцией REST API, оптимизацией Web Vitals, покрытием логики тестами на Jest и код-ревью в Scrum-процессе.\n\nБуду рада обсудить на интервью, как мой опыт построения дизайн-систем и оптимизации фронтенда поможет вашей продуктовой команде. Спасибо за уделённое время!\n\nС уважением,\nАлия Садыкова",
      cover_letter_tone: "corporate",
      cover_letter_mode: "ai",
      interview_questions: [
        { question: "Расскажите, как вы проектировали и внедряли библиотеку UI-компонентов в Storybook для команды из 6 разработчиков?", hint: "Опишите по STAR: какая проблема была до дизайн-системы, как организовали типизацию пропсов и токены, и на сколько ускорилась сборка фич." },
        { question: "Какие практические приёмы вы используете для улучшения Core Web Vitals (LCP, CLS, INP) в приложении на React и Next.js?", hint: "Назовите динамический импорт (code-splitting), оптимизацию шрифтов и изображений, серверный рендеринг и устранение лишних ререндеров." },
        { question: "Как вы организуете архитектуру работы с REST API и обработку ошибок на клиенте?", hint: "Упомяните централизованный HTTP-клиент, строгие DTO-типы в TypeScript, retry-логику, скелетоны загрузки и понятные уведомления пользователю." },
        { question: "По какому принципу вы выбираете, что покрывать unit-тестами на Jest, а что выносить в E2E-сценарии Cypress?", hint: "Покажите баланс пирамиды тестирования: чистая бизнес-логика и хуки — в Jest, критичные пользовательские пути (авторизация, оплата) — в Cypress." },
        { question: "Вспомните случай на code review, когда вы помогли предотвратить архитектурную ошибку или утечку памяти во фронтенде.", hint: "Приведите конкретный технический пример (неотписанный слушатель, гонка запросов без AbortController или нарушение изоляции слоёв)." }
      ],
      flashcards: [
        { term: "Core Web Vitals (LCP, INP, CLS)", question: "Как измерить и ускорить ключевые метрики производительности веб-приложения на React / Next.js?", answer: "LCP ускоряется за счёт приоритетной загрузки hero-контента, SSR и code-splitting; CLS устраняется резервированием размеров изображений и шрифтов; INP улучшается вынесением тяжёлых вычислений из основного потока и использованием useTransition." },
        { term: "TypeScript Generics & Utility Types", question: "Когда и зачем применять дженерики и утилитарные типы (Partial, Pick, Omit, Record) в продуктовом коде?", answer: "Они позволяют создавать переиспользуемые типобезопасные API-клиенты, формы и таблицы без дублирования интерфейсов и без потери автодополнения при изменении модели данных." },
        { term: "Storybook & Дизайн-система", question: "Как обеспечить стабильность UI-библиотеки при работе нескольких продуктовых команд?", answer: "Через строгие контракты пропсов на TypeScript, единые CSS-переменные (дизайн-токены), изолированные истории для всех состояний компонента и визуальные регрессионные проверки в CI/CD." },
        { term: "GraphQL vs REST API", question: "В чём главное инженерное преимущество GraphQL для сложных клиентских интерфейсов?", answer: "GraphQL решает проблему over-fetching и under-fetching: клиент запрашивает ровно те поля и связанные сущности, которые нужны конкретному экрану, за один сетевой запрос по строго типизированной схеме." },
        { term: "Docker для Frontend-приложений", question: "Зачем использовать multi-stage сборку Dockerfile для приложения на Next.js или React?", answer: "Первый этап (builder) устанавливает dev-зависимости и компилирует бандл, а финальный образ содержит только легковесный рантайм и собранную статику, уменьшая размер контейнера с ~900 МБ до ~120 МБ." }
      ],
      flashcards_mode: "ai"
    };
  }

  function ensureRichStarterWorkspace() {
    const SEED_KEY = "documentor-rich-seed-v3";
    const needsSeed = localStorage.getItem(SEED_KEY) !== "1";
    if (needsSeed) {
      try { localStorage.setItem(SEED_KEY, "1"); } catch {}
    }

    if (needsSeed || !applications.length) {
      applications = [
        { id: "demo-app-kaspi", created_at: new Date().toISOString(), updated_at: new Date().toISOString(), company: "Kaspi.kz", role: "Middle / Senior Frontend Developer", url: "https://hh.kz/vacancy/98412011", company_website: "https://kaspi.kz", status: "interview", follow_up: isoDayOffset(1), notes: "Техническое интервью с лидом фронтенд-платформы в 15:00. Повторить архитектуру дизайн-систем, оптимизацию Web Vitals и типизацию TypeScript.", match_score: 88, job_text: PRESETS.frontend.job, resume_text: PRESETS.frontend.resume, cover_letter: "Здравствуйте! Откликаюсь на позицию Middle / Senior Frontend Developer в команду Kaspi.kz." },
        { id: "demo-app-kolesa", created_at: new Date().toISOString(), updated_at: new Date().toISOString(), company: "Kolesa Group", role: "Frontend Engineer (Product Team)", url: "https://hh.kz/vacancy/98345012", company_website: "https://kolesa.group", status: "offer", follow_up: isoDayOffset(2), notes: "Получен финальный оффер 880 000 ₸ на руки + гибкий гибрид и бюджет на конференции. Нужно дать ответ до конца недели.", match_score: 91, job_text: PRESETS.frontend.job, resume_text: PRESETS.frontend.resume, cover_letter: "" },
        { id: "demo-app-freedom", created_at: new Date().toISOString(), updated_at: new Date().toISOString(), company: "Freedom Holding", role: "Senior React / TypeScript Developer", url: "https://hh.kz/vacancy/98112099", company_website: "https://ffin.kz", status: "screening", follow_up: isoDayOffset(0), notes: "Сегодня созвон с HR-рекрутером по условиям и опыту работы с графиками реального времени и WebSockets.", match_score: 84, job_text: PRESETS.frontend.job, resume_text: PRESETS.frontend.resume, cover_letter: "" },
        { id: "demo-app-halyk", created_at: new Date().toISOString(), updated_at: new Date().toISOString(), company: "Halyk Bank", role: "Frontend Developer (Homebank Web)", url: "https://hh.kz/vacancy/98004512", company_website: "https://halykbank.kz", status: "applied", follow_up: isoDayOffset(3), notes: "Отклик отправлен с адаптированным сопроводительным письмом и портфолио на GitHub.", match_score: 81, job_text: PRESETS.frontend.job, resume_text: PRESETS.frontend.resume, cover_letter: "" },
        { id: "demo-app-choco", created_at: new Date().toISOString(), updated_at: new Date().toISOString(), company: "Chocofamily / Рядом", role: "Fullstack TypeScript Engineer", url: "https://hh.kz/vacancy/97988310", company_website: "https://chocofamily.kz", status: "saved", follow_up: isoDayOffset(5), notes: "Интересная продуктовая команда с высокой автономностью. Подготовить резюме с акцентом на Next.js.", match_score: 86, job_text: PRESETS.frontend.job, resume_text: PRESETS.frontend.resume, cover_letter: "" }
      ];
      try { localStorage.setItem(scopedStorageKey(STORAGE_KEYS.applications), JSON.stringify(applications)); } catch {}
    }

    if (needsSeed || !offers.length) {
      offers = [
        {
          id: "starter-offer-kaspi",
          company: "Kaspi.kz",
          role: "Middle / Senior Frontend Developer",
          salary: 950000,
          schedule: "5/2 · Гибрид (Алматы)",
          duties: "Разработка веб-модулей супераппа на React 18 и TypeScript, единая дизайн-система, оптимизация Web Vitals.",
          conditions: "Годовой бонус до 3 окладов, расширенный ДМС со стоматологией, MacBook Pro M3, корпоративное питание.",
          schedule_rating: 4,
          duties_rating: 5,
          conditions_rating: 5,
          created_at: new Date().toISOString()
        },
        {
          id: "starter-offer-freedom",
          company: "Freedom Holding",
          role: "Senior React Developer (Brokerage)",
          salary: 1050000,
          schedule: "5/2 · Офис (Есентай Тауэрс)",
          duties: "Торговый веб-терминал реального времени, потоковые котировки по WebSockets и личный кабинет инвестора.",
          conditions: "Высокий фиксированный оклад, квартальные премии за релизы, медицинская страховка.",
          schedule_rating: 3,
          duties_rating: 4,
          conditions_rating: 4,
          created_at: new Date().toISOString()
        },
        {
          id: "starter-offer-kolesa",
          company: "Kolesa Group",
          role: "Frontend Engineer (Product Team)",
          salary: 880000,
          schedule: "Гибкий гибрид / удалёнка",
          duties: "Развитие клиентских сервисов Kolesa.kz, микрофронтенды, A/B-эксперименты и высокая культура автотестов.",
          conditions: "Оплата международных конференций, ДМС, сильное менторство, компенсация спорта и обучения.",
          schedule_rating: 5,
          duties_rating: 5,
          conditions_rating: 4,
          created_at: new Date().toISOString()
        }
      ];
      offerPriorities.salaryTarget = 850000;
      const targetInput = $("#offerSalaryTarget");
      if (targetInput) targetInput.value = "850000";
      try { localStorage.setItem(scopedStorageKey(STORAGE_KEYS.offerPriorities), JSON.stringify(offerPriorities)); } catch {}
      try { localStorage.setItem(scopedStorageKey(STORAGE_KEYS.offers), JSON.stringify(offers)); } catch {}
    }

    const showcaseResult = buildStarterShowcaseResult();
    if (needsSeed || history.length < 2) {
      const e1 = makeHistoryEntry(showcaseResult, { resumeText: PRESETS.frontend.resume, jobText: PRESETS.frontend.job, language: "ru", strictness: "standard", githubProfile: "aliyasadykova" }, "Kaspi.kz · Frontend-резюме.pdf", true);
      e1.title = "Kaspi.kz · Middle / Senior Frontend Developer";
      const analystResult = { ...showcaseResult, match_score: 82, resume_text: PRESETS.analyst.resume, summary: "Уверенное совпадение по бизнес- и системному анализу (82%): SQL, Power BI, нотации BPMN 2.0 и UML, проектирование интеграций REST API." };
      const e2 = makeHistoryEntry(analystResult, { resumeText: PRESETS.analyst.resume, jobText: PRESETS.analyst.job, language: "ru", strictness: "standard", githubProfile: "" }, "Kolesa_Analyst_CV.pdf", true);
      e2.title = "Kolesa Group · Бизнес- и Системный аналитик";
      const devopsResult = { ...showcaseResult, match_score: 91, resume_text: PRESETS.sysadmin.resume, summary: "Высокое соответствие требованиям инфраструктурной команды (91%): администрирование Linux, Docker, Ansible, Nginx, PostgreSQL и мониторинг." };
      const e3 = makeHistoryEntry(devopsResult, { resumeText: PRESETS.sysadmin.resume, jobText: PRESETS.sysadmin.job, language: "ru", strictness: "standard", githubProfile: "" }, "Freedom_DevOps_CV.pdf", true);
      e3.title = "Freedom Holding · DevOps & Linux Engineer";
      history = [e1, e2, e3];
      currentHistoryEntryId = e1.id;
      persistHistory();
    }

    if (needsSeed || !els.resumeText.value.trim()) {
      els.resumeText.value = PRESETS.frontend.resume;
    }
    if (needsSeed || !els.jobText.value.trim()) {
      els.jobText.value = PRESETS.frontend.job;
    }
    if (needsSeed || !els.githubProfile.value.trim()) {
      els.githubProfile.value = "aliyasadykova";
    }
    currentContext = {
      ...currentContext,
      resumeText: els.resumeText.value,
      jobText: els.jobText.value,
      githubProfile: els.githubProfile.value
    };
  }

  function populateStarterInterviewDemo() {
    if (!currentResult) return;
    const firstQ = currentResult.interview_questions?.[0]?.question;
    if (!firstQ || els.chatMessages.children.length > 0) return;
    activeQuestion = firstQ;
    els.selectedQuestionText.textContent = firstQ;
    els.chatAnswer.disabled = false;
    els.sendAnswerButton.disabled = false;
    els.voiceAnswerButton.disabled = false;
    setChatLiveStatus("Готов к тренировке", "waiting");
    const sampleAnswer10 = "В BrightLab у команды из 6 фронтенд-разработчиков дублировались кнопки, модальные окна и поля форм в 4 разных модулях, из-за чего вёрстка разъезжалась, а на code review уходило много времени. Я взяла на себя инициативу унифицировать UI: согласовала с дизайнерами токены в Figma, подняла Storybook и разработала 32 переиспользуемых компонента на React и TypeScript со строгой типизацией пропсов и поддержкой доступности (a11y). В результате скорость сборки новых продуктовых экранов выросла на 28%, а количество визуальных багов в продакшене сократилось почти вдвое.";
    const encodedSample = encodeURIComponent(sampleAnswer10);
    els.chatMessages.innerHTML = `
      <article class="chat-message user-message">
        <div class="message-meta"><span>Вы · Пример ответа кандидата</span></div>
        <p>Мы перевели общие кнопки, таблицы и модальные окна в единый Storybook на React и TypeScript для команды из 6 разработчиков. Это помогло быстрее собирать новые страницы и избавиться от дублирования стилей.</p>
      </article>
      <article class="chat-message coach-message">
        <div class="message-meta"><span>DocuMentor AI · Разбор ответа</span><strong class="coach-score">8 / 10</strong></div>
        <p>Хороший, структурированный ответ с понятным контекстом команды! Чтобы превратить его в ответ уровня Senior на 10/10, добавьте исходную боль бизнеса и измеримый результат в процентах.</p>
        <div class="coach-metrics"><span class="coach-metric-pill">Ясность: 9/10</span><span class="coach-metric-pill">Конкретика: 7/10</span><span class="coach-metric-pill">Уверенность: 8/10</span></div>
        <div class="coach-sample-star">
          <div class="coach-sample-head">
            <strong>✦ Эталонный ответ на 10/10 по методу STAR</strong>
            <button type="button" class="secondary-button coach-speak-sample" data-speak-sample="${escapeHTML(encodedSample)}" style="min-height:28px;padding:0 10px;font-size:11.5px">🔊 Прослушать эталон</button>
          </div>
          <p>${escapeHTML(sampleAnswer10)}</p>
        </div>
      </article>`;
  }

  function init() {
    initTheme();
    checkServer();
    initMotion();
    initSpotlightMotion();
    applications = readScopedList(STORAGE_KEYS.applications, 40);
    resumeVersions = readScopedList(STORAGE_KEYS.resumeVersions, 30);
    reviewCards = readScopedList(STORAGE_KEYS.reviewSchedule, 120);
    offers = readScopedList(STORAGE_KEYS.offers, 30);
    applyOfferPriorityControls();
    const workspace = readWorkspaceState();
    els.resumeText.value = readResumeDraft();
    els.jobText.value = workspace.jobText;
    els.githubProfile.value = workspace.githubProfile;
    els.language.value = workspace.language;
    els.strictness.value = workspace.strictness;
    currentContext = { ...currentContext, jobText: workspace.jobText, githubProfile: workspace.githubProfile, language: workspace.language, strictness: workspace.strictness };
    ensureRichStarterWorkspace();
    updateCounters();
    updateResumeCompleteness();
    renderApplications();
    renderOffers();
    renderResumeVersions();
    renderHistory();
    renderAccountChrome();
    initEvents();
    const initialEntry = history[0];
    const startRoute = resolveRouteFromLocation();
    if (initialEntry?.result) {
      currentHistoryEntryId = initialEntry.id;
      renderResult(initialEntry.result, { baselineMatchScore: initialEntry.baselineMatchScore, keepScroll: true, keepView: true });
      populateStarterInterviewDemo();
    } else {
      const showcase = buildStarterShowcaseResult();
      renderResult(showcase, { baselineMatchScore: 88, keepScroll: true, keepView: true });
      populateStarterInterviewDemo();
    }
    navigateTo(startRoute, { pushState: Boolean(window.location.hash), scrollTop: false });
    restoreAccountSession();
  }

  function initMotion() {
    const targets = $$('.landing-section, .results-section, .page-footer');
    if (!targets.length || !('IntersectionObserver' in window) || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    document.body.classList.add('motion-enabled');
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('reveal-on-scroll', 'is-visible');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -24px 0px' });
    targets.forEach((target) => { target.classList.add('reveal-on-scroll'); observer.observe(target); });
  }

  function initSpotlightMotion() {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let activeCard = null;
    let frame = 0;
    let targetX = 50, targetY = 50, smoothX = 50, smoothY = 50;
    let targetTiltX = 0, targetTiltY = 0, smoothTiltX = 0, smoothTiltY = 0;
    const animate = () => {
      frame = 0;
      smoothX += (targetX - smoothX) * .16;
      smoothY += (targetY - smoothY) * .16;
      smoothTiltX += (targetTiltX - smoothTiltX) * .13;
      smoothTiltY += (targetTiltY - smoothTiltY) * .13;
      if (activeCard) {
        activeCard.style.setProperty('--spot-x', `${smoothX}%`);
        activeCard.style.setProperty('--spot-y', `${smoothY}%`);
        activeCard.style.setProperty('--tilt-x', `${smoothTiltX.toFixed(2)}deg`);
        activeCard.style.setProperty('--tilt-y', `${smoothTiltY.toFixed(2)}deg`);
      }
      if (Math.abs(targetX - smoothX) > .08 || Math.abs(targetY - smoothY) > .08 || Math.abs(targetTiltX - smoothTiltX) > .025 || Math.abs(targetTiltY - smoothTiltY) > .025) frame = requestAnimationFrame(animate);
    };
    document.addEventListener('pointermove', (event) => {
      if (event.target.closest('textarea, input, select, button, a') || window.getSelection()?.toString()) {
        if (activeCard) {
          activeCard.classList.remove('pointer-lit');
          activeCard = null;
        }
        targetTiltX = 0;
        targetTiltY = 0;
        if (!frame) frame = requestAnimationFrame(animate);
        return;
      }
      const card = event.target.closest('.panel, .application-card, .input-panel, .insight-metric, .preset-button');
      if (card !== activeCard) {
        if (activeCard) {
          activeCard.classList.remove('pointer-lit');
          activeCard.style.setProperty('--tilt-x', '0deg');
          activeCard.style.setProperty('--tilt-y', '0deg');
        }
        activeCard = card;
        activeCard?.classList.add('pointer-lit');
      }
      if (!card) { targetTiltX = 0; targetTiltY = 0; return; }
      const rect = card.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      targetX = Math.max(0, Math.min(100, x / rect.width * 100));
      targetY = Math.max(0, Math.min(100, y / rect.height * 100));
      targetTiltX = -(y / rect.height - .5) * 2.4;
      targetTiltY = (x / rect.width - .5) * 2.4;
      if (!frame) frame = requestAnimationFrame(animate);
    }, { passive: true });
    document.addEventListener('pointerout', (event) => {
      if (activeCard && (!event.relatedTarget || !activeCard.contains(event.relatedTarget))) {
        activeCard.classList.remove('pointer-lit');
        targetTiltX = 0;
        targetTiltY = 0;
        activeCard = null;
      }
    }, { passive: true });
  }

  init();
})();
