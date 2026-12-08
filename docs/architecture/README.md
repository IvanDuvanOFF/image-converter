# Архитектура конвертера изображений

Состояние пакета 1 по [спецификации v5](../specs/mvp-batch-converter.md), утверждённой
2026-12-07. Приложение конвертирует локальные изображения пакетами, сохраняет
оригиналы и показывает результат каждого файла. Приёмка результата ещё не записана.
[Итоги и доказательства](../changelog/summaries/2026-12-07_214500_batch1.md) отделяют
реализованное поведение от непроведённых проверок.

## Части приложения

| Контекст | Ответственность | Исходники |
| --- | --- | --- |
| Main, Electron | Окно, диалоги, настройки, проверка IPC, управление пакетом и открытие результатов | [index.ts](../../src/main/index.ts), [ipc.ts](../../src/main/ipc.ts), [batch-manager.ts](../../src/main/batch-manager.ts) |
| Preload в изолированном контексте | Типизированный `window.api`, путь из перетащенного `File`, подписка на прогресс | [index.ts](../../src/preload/index.ts) |
| Renderer, Vue 3 | Список, параметры, сообщения и прогресс; обращения к main через preload | [App.vue](../../src/renderer/src/App.vue), [useConverter.ts](../../src/renderer/src/composables/useConverter.ts) |
| Worker, поток Node внутри main-процесса | Ядро, sharp/libvips и WASM libheif; отмена ожидающих файлов | [conversion-worker.ts](../../src/main/conversion-worker.ts), [ядро](../../src/core/index.ts) |

Worker — `worker_threads.Worker`, а не отдельный Electron utility process.
Ядро не зависит от Electron и импортируется в обычном Node для тестов.
[Типы](../../src/shared/conversion.ts), [API](../../src/shared/api.ts) и
[русские сообщения](../../src/shared/messages.ts) общие для контекстов.

## Поток данных пакета

1. Renderer синхронно получает пути перетащенных `File` через preload либо
   запрашивает системный диалог. Main раскрывает папки, отбирает расширения
   и возвращает `files` и `rejected`.
2. Renderer убирает дубликаты и выбирает для запуска строки со статусом,
   отличным от `done` (включая отменённые).
3. `startBatch` проверяет IPC и назначение в main. Явная недоступная папка
   отклоняет запуск; по умолчанию проблемы назначения фиксируются по файлам.
   Проверка создаёт папки и временную пробу записи.
4. Manager выдаёт UUID и планируемые корни, затем через `setImmediate` передаёт
   запрос лениво создаваемому worker. Worker повторяет проверку назначения:
   ядро должно работать независимо от Electron.
5. Ядро очищает подходящие старые temp в планируемых каталогах, сообщает
   `batch-start`, читает исходники и кодирует с ограниченным параллелизмом.
6. Результат публикуется без перезаписи существующих файлов. `file-progress`
   обновляет строку и счётчик; ошибка файла не останавливает остальные.
   Отмена оставляет текущие конвертации завершиться.
7. `batch-end` возвращает статусы и только корни успешных результатов в порядке
   первого успеха. Renderer предлагает открыть первый корень. Main допускает
   лишь корни успешных результатов текущей сессии и проверяет directory.

Подробности: [компоненты](components/README.md).

## Безопасность и локальные данные

В [окне](../../src/main/index.ts) включены `contextIsolation`, `sandbox`,
`webSecurity`, отключён `nodeIntegration`. Preload не отдаёт renderer
`ipcRenderer` или `IpcRendererEvent`. Main проверяет отправителя: `file:` либо
префикс dev URL в development; это схема/префикс, не точное сопоставление
единственного файла. Переходы окна блокируются, кроме dev-сервера; новые окна
запрещены, `https://` передаётся системному браузеру. Allowlist HTTPS-хостов нет.

Оба обработчика разрешений `session.defaultSession` устанавливаются до окна
и всегда отказывают. [CSP](../../src/renderer/index.html) ограничивает источники
локальными; разрешены inline-стили, `data:`/`blob:` для изображений, `data:` для
шрифтов. Код конвертации работает с локальными файлами; облачных функций нет.
Отсутствие runtime сетевых соединений ещё не проверено (TC-19).

В [упаковке](../../electron-builder.yml) выключены `runAsNode`,
`enableNodeOptionsEnvironmentVariable`, `enableNodeCliInspectArguments`, включены
`onlyLoadAppFromAsar`, `enableEmbeddedAsarIntegrityValidation`. Координатор
подтвердил применение fuses при Windows pack и работу Chromium remote debugging;
отдельного чтения fuses из exe и runtime permission tests не было.
DEV-02 smoke с `ELECTRON_RUN_AS_NODE` предшествует этому усилению защиты
и не описывает способ запуска текущей упакованной версии.

Настройки `outputDir`, `format`, `quality` лежат в
`app.getPath('userData')/settings.json`: очередь записей, temp + rename,
нормализация полей и defaults при ошибке чтения. Изображения туда не сохраняются.
Реальные HEIC-фикстуры остаются локально по D-8; их содержимое/EXIF не публикуются.

## Сборка и проверки

Стек: Electron + Vue 3 + TypeScript, shadcn-vue/Reka UI, Tailwind CSS, sharp и
libheif-js. electron-vite собирает ESM main, worker chunk, единый CJS preload и
renderer. electron-builder использует asar, выносит sharp/@img на диск, задаёт
Windows NSIS/portable и Linux AppImage/deb x64. Проверены pack и запуск Windows
unpacked. Windows installers и Linux не подтверждены; RI-08 остаётся открытым.

Vitest выполняет ядро в Node: генерируемые фикстуры, временные каталоги, сигнатуры,
размеры, пиксели, метаданные, хеши и конкурентная запись. Последний результат
координатора: 278 passed, 0 failed, 20 skipped; typecheck и pack — exit 0.
DOC-01 эти команды не запускал. Автотестов renderer/Electron transport нет;
typecheck не включает `tests/**`. Ручные пробелы: [flags](../changelog/flags.md).

## Связь с решениями спецификации

Все D-ID относятся к [v5](../specs/mvp-batch-converter.md).

| Решение | Реализация / свидетельство |
| --- | --- |
| D-1 | Electron/Vue/TS/sharp: [package.json](../../package.json), [ядро](components/core-conversion.md) |
| D-2 | WASM libheif перед sharp: [HEIC](components/heic.md) |
| D-3 | Worker: [main и worker](components/main-worker.md) |
| D-4 | shadcn-vue/Reka UI/Tailwind: [интерфейс](components/renderer-ui.md) |
| D-5 | HEIC только вход; шесть выходов в [conversion.ts](../../src/shared/conversion.ts) |
| D-6 | Нумерация ` (N)`: [выходные файлы](components/output.md) |
| D-7 | Рекурсивный обход: [expand.ts](../../src/core/expand.ts) |
| D-8 | Samsung, локальные фикстуры; iPhone/irot непроверены: [HEIC](components/heic.md) |
| D-9 | Повторный запуск пропускает `done`: [useConverter.ts](../../src/renderer/src/composables/useConverter.ts) |
| D-10 | Обход пропускает вложенные `converted` без учёта регистра; явный корень обходится |
| D-11 | Недоступность назначения по умолчанию затрагивает соответствующие файлы: [plan.ts](../../src/core/plan.ts) |
| D-12 | 12 build-tool audit findings приняты до обновления electron-builder: [v5](../specs/mvp-batch-converter.md), [REV-01](../changelog/reviewer/2026-12-07_190000_REV-01-batch1.md); нового audit в DOC-01 не было |
