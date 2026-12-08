# Интерфейс renderer и настройки

[App.vue](../../../src/renderer/src/App.vue) связывает компоненты одного экрана
на Vue 3 Composition API / TypeScript. `components/ui` — shadcn-vue на Reka UI;
стили Tailwind CSS, светлая/тёмная тема следует системе через
[color-scheme.ts](../../../src/renderer/src/lib/color-scheme.ts) (D-4).

| Часть | Функция |
| --- | --- |
| [useWindowDrop.ts](../../../src/renderer/src/composables/useWindowDrop.ts), [DropOverlay.vue](../../../src/renderer/src/components/DropOverlay.vue) | Window-wide drop, счётчик глубины drag, синхронное получение путей; при busy drop поглощается |
| [FileList.vue](../../../src/renderer/src/components/FileList.vue), [StatusBadge.vue](../../../src/renderer/src/components/StatusBadge.vue) | Скролл, имя, папка, статус, русская причина ошибки, удаление и очистка |
| [OptionsPanel.vue](../../../src/renderer/src/components/OptionsPanel.vue) | Шесть форматов, качество, папка и возврат к converted; качество отключено для PNG/GIF/TIFF |
| [ConvertBar.vue](../../../src/renderer/src/components/ConvertBar.vue) | Счётчик, процент, запуск, отмена и результат |
| [useConverter.ts](../../../src/renderer/src/composables/useConverter.ts) | Список, настройки, IPC, сопоставление индексов, сообщения |

Фазы — idle/starting/running. Во время пакета добавление, удаление, очистка и
параметры блокируются. Прогресс меняет элементы снимка строк конкретного запуска.
D-9: фильтр status !== done допускает новые, ошибочные и отменённые строки;
готовые пропускаются даже при изменении формата. Готовый файл можно удалить
из списка и добавить снова для нового запуска.

Настройки загружаются при mount, изменения сохраняются с задержкой 250 ms.
Unmount удаляет подписку и таймер; flush отложенного сохранения нет. После
загрузки возможна повторная запись тех же значений (наблюдение координатора).
[SettingsStore](../../../src/core/settings.ts) в main хранит outputDir/format/
quality в userData/settings.json, нормализует значения, сериализует записи через
очередь и temp + rename. Недостающий/повреждённый JSON даёт WebP, 80 и папку
по умолчанию. Список и статусы между запусками не сохраняются.

Renderer использует Problem и русский форматтер; rejected paths показываются
в toast (первые пять строк и счётчик остальных). Итоговый toast содержит числа
done/error/cancelled и действие для первого успешного корня; тот же корень
используется нижней кнопкой. Без успешного корня действия нет. Toast один,
top-center, отступ 64 px desktop/mobile, максимум 35vh со скроллом. DEV-05
устранил перекрытие верхних и нижних кнопок.

Свидетельства: [DEV-03](../../changelog/developer/2026-12-07_181500_DEV-03-ui.md),
[двухразмерный smoke](../../changelog/coordinator/2026-12-07_210000_DEV-05-check.md),
[RI-11 smoke](../../changelog/coordinator/2026-12-07_212500_RI-11-gui.md).
Кнопки свободны в двух размерах по screenshots/hit-testing; результат открыт
нижней кнопкой. Toast action отдельно не нажат. 20+ OS drag, диалоги, restart
persistence, UI cancel, 50+ responsiveness, тёмная тема и Linux ещё требуют
ручной проверки. Vue/Electron UI автотестов нет.
