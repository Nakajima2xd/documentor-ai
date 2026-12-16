# DocuMentor AI — Архитектура автономной мультиагентной экосистемы (`AGENT_ARCHITECTURE.md`)

> Документ составлен по результатам полного аудита репозитория перед началом разработки на ветке `feat/multi-agent-ecosystem`.

---

## 1. Аудит текущей архитектуры

### 1.1 Технологический стек и инфраструктура
- **Runtime:** Node.js `^20.16 || ^22.3 || ^23 || ^24` (фактически `node:24-alpine` в `Dockerfile`, ES Modules `"type": "module"`).
- **Web-фреймворк:** `express` `^4.21.2`, `cors`, `dotenv`, `multer`, `pdf-parse`, `msedge-tts`.
- **Хранение данных:**
  - Серверная БД: встроенный `node:sqlite` (`DatabaseSync`), файл `data/documentor.sqlite`. На момент аудита содержит **единственную таблицу** `users (id, email, data_json, created_at, updated_at)` с автомиграцией из устаревшего `data/users.json`.
  - Клиентское хранилище (`localStorage`): история проверок резюме, черновики конструктора, трекер откликов, таблица сравнения офферов и карточки интервального повторения (изолированы по `user.id` в браузере, на сервере не сохраняются).
- **Frontend:**
  - Основной сайт: `public/index.html`, `public/style.css`, `public/app.js` с гибридным SSR SEO + SPA-роутингом (`/`, `/analyze`, `/builder`, `/interview`, `/tracker`, `/offers`, `/mobile`, `/privacy.html`, `/reminders.html`).
  - Мобильная PWA / Capacitor-версия: `public/app.html`, `public/sw.js` (только offline precache `documentor-mobile-v2`, без Web Push обработчиков), `public/app.webmanifest`, `public/site.webmanifest`.
- **Нативная обёртка:** Capacitor 8 (`capacitor.config.json`, ID `ai.documentor.careerstudio`, загружает удалённый URL `https://documentor-career-studio.onrender.com/app`). Имеются проекты `android/` (Gradle APK собирается в GitHub Actions `.github/workflows/build-mobile-apps.yml`) и `ios/` (шаблон Xcode `AppDelegate.swift` / `SceneDelegate.swift` без нативных расширений `WidgetKit` / `ActivityKit`).
- **Render (`render.yaml`):** единый контейнерный `web` сервис (`plan: free`, `runtime: docker`, `healthCheckPath: /api/config`), без выделенного `worker`-процесса, без постоянного диска (`Disk`) и без управляемого PostgreSQL.

### 1.2 Что работает реально, а где используются демо-данные или локальная имитация
| Модуль | Фактическая реализация на момент аудита | Оценка |
|---|---|---|
| Регистрация, вход, сброс пароля | Реальные scrypt-хеши, SHA-256 сессии в SQLite, 6-значный код сброса (`RESEND_API_KEY` или локальный demo-fallback при отсутствии ключа) | Реально (ограничено эфемерным диском Render Free) |
| Аудит резюме, письмо, интервью, DOCX/PDF | Реальные вызовы Groq (`openai/gpt-oss-120b`) / Gemini (`gemini-2.5-flash`) + Whisper + Edge TTS с алгоритмическим fallback при недоступности ключа | Реально |
| Импорт вакансий `hh.kz` (`POST /api/import-vacancy`) | По прямому ID/ссылке `vacancy/12345` реально запрашивает `https://api.hh.ru/vacancies/:id`. По текстовому запросу — отдаёт **статические заготовки** `KZ_CURATED_VACANCIES` | Частично реально / Частично демо |
| Трекер откликов, офферы, история | Работают полностью на клиенте (`localStorage`), при потере устройства/очистке браузера не синхронизируются с сервером | Только локально |
| Фоновая автономность и уведомления | Отсутствуют: очередь задач, воркеры, планировщик, HITL-подтверждения, SSE/WS, Web Push, Telegram и iOS Live Activity отсутствуют | Отсутствуют |
| Разделение ролей `USER` / `ADMIN` | Не реализовано — все пользователи имеют одинаковые права | Отсутствует |

---

## 2. Найденные проблемы

1. **Отсутствие персистентной бизнес-БД:** личные карьерные артефакты (отклики, вакансии, версии резюме, задачи, уведомления) не хранятся на сервере и недоступны для фоновой работы при закрытом браузере.
2. **Операции выполняются синхронно в HTTP-запросе:** длительные вызовы ИИ ограничены 35-секундным таймаутом и зависят от открытой вкладки.
3. **Эфемерность Render Free и засыпание сервиса:** через 15 минут простоя сервис останавливается, а при каждом новом деплое без Render Disk или PostgreSQL файл `data/documentor.sqlite` пересоздаётся с нуля.
4. **Смешивание живых и статических вакансий при поиске по ключевым словам:** `/api/import-vacancy` при поиске по названию подставляет пресеты `KZ_CURATED_VACANCIES`, что неприемлемо в `PRODUCTION`-режиме автономного Job Hunter.
5. **Отсутствие изоляции ролей и центра подтверждений (Human-in-the-Loop):** нет разграничения пользовательских карьерных агентов и административных операционных агентов, нет аудита действий и лимитирования ИИ-бюджета.
6. **Отсутствие автоматического тестирования:** в `package.json` отсутствуют наборы unit, integration, API и security-тестов (`test` script не задан).

---

## 3. Технические ограничения

1. **Инфраструктура Render Free (`render.yaml`):**
   - Сервис не гарантирует работу 24/7: при отсутствии входящего HTTP-трафика Render засыпает (~15 мин), что приостанавливает встроенный планировщик/воркер. Внешний ping (`.github/workflows/keep-alive.yml`) снижает риск засыпания, но не даёт SLA 24/7.
   - Локальный `data/documentor.sqlite` сбрасывается при пересборке контейнера без платного `Render Persistent Disk` (или внешней БД PostgreSQL).
2. **Среда сборки Apple / iOS:**
   - Текущая рабочая станция работает под Windows; `xcodebuild`, компиляция Swift `WidgetKit` / `ActivityKit` (Live Activities / Dynamic Island) и тестирование APNs на реальном iPhone здесь технически невозможны.
   - Обычный PWA / WebView не может отрисовывать системный Dynamic Island / Live Activity на экране блокировки iOS — для этого требуются нативный Xcode-проект на macOS и сертификаты Apple Developer Program.
3. **Интеграция с hh.kz / api.hh.ru:**
   - Официальный публичный поиск `https://api.hh.ru/vacancies` доступен для чтения вакансий (`area=40` Казахстан), но отправка реального отклика от имени соискателя через API HeadHunter требует OAuth2-приложения HH (ручного токена/ключа, не подключённого в проекте). Следовательно, **Application Manager** в DocuMentor AI готовит материалы, черновики и переводит в статус `Ожидает подтверждения` / `Подготовлен для отправки с hh.kz`, а статус `Отклик отправлен` ставит только после подтверждённого действия пользователя или разрешённой интеграции.
4. **Платёжная модель:** подключение платных ресурсов (PostgreSQL, Background Worker, Render Starter/Standard, Apple Developer, провайдеры рассылок) без явного согласия владельца запрещено.

---

## 4. Необходимые изменения

1. **Модульный Backend ядра агентов (`src/agents/`):**
   - `db.js` — схема всех 19 сущностей в SQLite (`node:sqlite` + внешние ключи + индексы + транзакции + миграции, спроектированные совместимо с PostgreSQL при переходе).
   - `registry.js` — паспорта всех 13 агентов (`01–08` Career, `09–13` Business Operations) с системными инструкциями, инструментами, ограничениями и метриками.
   - `tools.js` — безопасный `Tool Registry` (RBAC, SSRF-allowlist только `api.hh.ru` и разрешённые провайдеры, защита от prompt injection, разделение `DEMO` и `PRODUCTION`).
   - `orchestrator.js` — `Orchestrator` + `Persistent Task Queue` + `Background Worker` (строгий граф состояний `CREATED -> QUEUED -> RUNNING -> WAITING_APPROVAL -> RETRYING -> PAUSED -> COMPLETED -> FAILED -> CANCELLED`, heartbeat, восстановление после рестарта, backoff, идемпотентность, анти-цикл/лимит глубины, AI Cost Controller).
   - `scheduler.js` — планировщик и событийные триггеры (`Asia/Almaty` по умолчанию, гибкая настройка часового пояса, интервалов и вкл/выкл).
   - `eventBus.js` — шина событий и курсорный SSE-поток `GET /api/events` с переподключением `Last-Event-ID`.
   - `notifications.js` — многоуровневая доставка (In-App центр, реальный Web Push VAPID в `public/sw.js`, Telegram Bot API при заданном `TELEGRAM_BOT_TOKEN`, а также шаблоны/payloads под APNs/Android).
   - `routes.js` — REST API для агентов, задач, подтверждений (с SHA-256 хешем содержимого и блокировкой повторного использования), уведомлений, подписок, расписаний, метрик, миграции `localStorage -> SQLite`, админ-инцидентов и `/health`.
2. **Обновление существующих интерфейсов:**
   - **Web (`/agents`):** новый раздел **«ИИ-агенты»** (и вкладка **«AI Command Center»** для роли `ADMIN`) с живой лентой, 3 ключевыми счётчиками (Выполнено сегодня / В работе / Ждут решения), карточками агентов 01–08 и 09–13, центром подтверждений, историей с фильтрами, центром уведомлений и настройками расписания/бюджета/Telegram/Push + добровольной миграцией данных.
   - **Mobile (`/app`):** нижняя навигация `Главная | Агенты | Отклики | Уведомления | Профиль` с сохранением всех существующих инструментов (разбор резюме, конструктор, интервью, офферы) через удобные экраны и адаптацией под `360px`, `390px`, `430px`, `768px`, desktop и safe area.
   - **Native Templates (`ios/LiveActivity/` & `android/`):** исходники SwiftUI `WidgetKit`/`ActivityKit` для iOS Live Activity и пошаговая инструкция сборки в Xcode + Firebase/APNs (честно отмечены как требующие сборки на macOS/Xcode).

---

## 5. План интеграции (по этапам)

1. **Этап 1–2 (Текущий):** ветка `feat/multi-agent-ecosystem`, аудит и фиксация `AGENT_ARCHITECTURE.md`.
2. **Этап 3:** создание `src/agents/db.js` с миграциями (расширение `users` полями `role`, `timezone` + создание таблиц `user_profiles`, `agents`, `agent_configurations`, `agent_permissions`, `tasks`, `task_steps`, `task_events`, `agent_runs`, `agent_memory`, `schedules`, `approvals`, `notifications`, `notification_subscriptions`, `usage_metrics`, `system_incidents`, `audit_logs`, `vacancies`, `resume_versions`, `applications`).
3. **Этап 4–6:** реализация сквозного конвейера:
   - сначала рабочий каркас: `AI Supervisor (01)` -> `Job Hunter (02)` -> `Resume Analyst (03)` -> `Resume Writer (04)` -> `Interview Coach (05)` -> `Application Manager (06)` с реальным созданием `Approval` и уведомлений;
   - далее `Market Intelligence (07)`, `Offer Analyst (08)` и изолированные административные агенты `Operations Manager (09)`, `System Monitor (10)`, `AI Cost Controller (11)`, `Product Analytics (12)`, `Customer Support (13)`.
4. **Этап 7–9:** API-маршруты, SSE `/api/events`, UI раздел `/agents` (`ИИ-агенты` + `AI Command Center` для админа), Центр подтверждений.
5. **Этап 10–12:** переработка `/app` под 5-вкладочную архитектуру, Web Push (`web-push` + VAPID в `sw.js`), Telegram Bot linking/delivery, нативные Swift Live Activity шаблоны и документация.
6. **Этап 13–16:** безопасность (RBAC, prompt-injection изоляция, SSRF-фильтры, удаление данных), комплексный набор тестов `node:test`, браузерные e2e и responsive-проверки.

---

## 6. План миграции данных

1. Существующая таблица `users` сохраняется и расширяется через безопасные `ALTER TABLE ... ADD COLUMN` при старте сервера (`role DEFAULT 'user'`, `timezone DEFAULT 'Asia/Almaty'`).
2. Администраторские права (`role = 'admin'`) выдаются **только явно** через переменную окружения `ADMIN_EMAILS` на сервере (или явный флаг в тестовой среде) — обычный пользователь не может повысить свою роль через API.
3. **Добровольная клиентская миграция (`localStorage -> SQLite`):**
   - Существующие резюме, история разборов, отклики и офферы пользователя остаются в `localStorage` без скрытой отправки на сервер.
   - В разделах «ИИ-агенты» и «Профиль» пользователю показывается понятный диалог с объяснением: что именно переносится в серверную БД (`resume_versions`, `applications`, настройки профиля), зачем это нужно (автономная работа фоновых агентов при закрытом браузере) и кнопка явного согласия **«Перенести мои данные в облачный офис»** (а также кнопка полного удаления облачных данных).

---

## 7. Риски и меры снижения

| Риск | Вероятность | Мера снижения |
|---|---|---|
| Render Free засыпает или стирает SQLite при редеплое | Высокая | Открытое информирование в документации и UI; восстановление зависших задач при старте; поддержка перевода на Render Starter + PostgreSQL/Persistent Disk без переписывания логики |
| Зависание фоновых задач / бесконечные циклы Supervisor | Средняя | Жёсткий граф переходов, heartbeat с TTL, лимит глубины делегирования (`<= 4`), `idempotency_key`, дедупликация |
| Превышение лимитов / расходов ИИ-API (429 / бюджет) | Средняя | Дневной и месячный бюджет в `AI Cost Controller`, выбор лёгкого алгоритма для фильтрации/агрегации, backoff при 429, автоматическая пауза при исчерпании лимита |
| Prompt injection из текста вакансии | Высокая | Жёсткое оборачивание внешних текстов как JSON-данных с системной инструкцией игнорировать команды внутри резюме/вакансий + валидация схем ответа |
| Ошибка авторизации между Career и Ops агентами | Критическая | Отдельная проверка `scope` + `requireAdmin` на всех `/api/admin/*` и `ops`-агентах, фильтрация всех SQL-запросов по `owner_id = req.account.id` |
| Ложные обещания по iOS Live Activities на Windows | Высокая | Нативный код поставляется отдельно как подготовленный Swift-модуль с чёткой пометкой о необходимости Xcode/macOS и Apple Push; PWA честно использует Web Push / Telegram / In-App |

---

## 8. Критерии готовности (Definition of Done)

1. Ветки изолированы: вся разработка выполнена в `feat/multi-agent-ecosystem`.
2. Реализованы все 13 паспортизированных агентов (8 пользовательских, 5 административных) без пустых заглушек; сквозной сценарий Supervisor (`01 -> 02 -> 03 -> 04 -> 05 -> 06 -> Approval -> Notification`) реально работает асинхронно.
3. Состояние задач и расписаний переживает закрытие браузера и рестарт локального сервера (восстановление `RUNNING` задач по истёкшему heartbeat).
4. Все 20 обязательных тестовых сценариев (lifecycle, failure/retry, cancel, approval/reject/hash tampering, isolation 2 users, admin access, idempotency, budget limit, reconnect SSE, regression existing features, Production vs Demo no-fake-data) покрыты автоматизированными тестами и пройдены.
5. Новые интерфейсы `/agents` и `/app` проверены в браузере (360px, 390px, 430px, 768px, desktop 1440px), а существующий функционал (резюме, ATS, интервью, DOCX/PDF, отклики, офферы, вход/сброс пароля) полностью сохранён.
6. Все ограничения инфраструктуры Render Free и нативной сборки iOS честно задокументированы в итоговом отчёте.
