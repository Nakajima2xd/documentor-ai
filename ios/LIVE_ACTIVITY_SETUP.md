# Нативная интеграция iOS Live Activities (WidgetKit + ActivityKit + APNs)

## Честный статус проверки
- Текущая разработка выполнена на Windows-станции; `xcodebuild`, компиляция Swift/WidgetKit и тестирование push-уведомлений APNs на физическом iPhone в этой среде **не запускались и помечены как непроверенные**.
- Для веб-пользователей и PWA уведомления работают через реальные уровни 1–3 (`In-App`, `Web Push VAPID`, `Telegram Bot`). Обычный PWA **не** имитирует Dynamic Island на экране блокировки iOS.

## Системные ограничения Apple ActivityKit
- Apple ограничивает максимальную длительность активного Live Activity (обычно до 8 часов активности + до 4 часов на экране блокировки, не работает как круглосуточный бесконечный виджет).
- Фоновые обновления при закрытом приложении требуют APNs Live Activity Push (`apns-push-type: liveactivity`) и платной подписки Apple Developer Program.

## Инструкция по сборке в Xcode (macOS)
1. Откройте `ios/App/App.xcworkspace` в Xcode 15+ на macOS (iOS Deployment Target >= 16.2).
2. В `App` target включите Capabilities: `Push Notifications` и `Background Modes -> Remote notifications`.
3. В `Info.plist` основного таргета `App` добавьте ключ:
   - `NSSupportsLiveActivities` = `YES`
   - `NSSupportsLiveActivitiesFrequentUpdates` = `YES` (опционально)
4. Создайте `File -> New -> Target -> Widget Extension` (включите чекбокс `Include Live Activity`), назовите `DocuMentorWidget`.
5. Добавьте `ios/LiveActivity/DocuMentorActivityAttributes.swift` в оба таргета (`App` и `DocuMentorWidget`), а `ios/LiveActivity/DocuMentorLiveActivityWidget.swift` — в `DocuMentorWidget` (удалив шаблонную заготовку, если она дублирует bundle).
6. Для удалённого обновления из сервера `server.js` передавайте push-to-start / push-update токены APNs через защищённый endpoint и подписывайте запросы в APNs ключом `.p8` (Key ID / Team ID).
