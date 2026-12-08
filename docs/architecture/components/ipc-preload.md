# IPC и preload

Публичный мост — `window.api: ImageConverterApi` из
[api.ts](../../../src/shared/api.ts). [Preload](../../../src/preload/index.ts)
экспортирует его через contextBridge; доступа к Node/Electron у renderer нет.
Сборка preload — единый index.cjs для sandbox.

| Метод API | Канал / исполнение | Результат |
| --- | --- | --- |
| ping() | app:ping | pong |
| getPathForFile(File) | webUtils в preload | Абсолютный путь либо пустая строка |
| expandPaths(paths) | files:expand | Файлы с sourceRoot/relativeDir и rejected |
| pickFiles() | dialog:pick-files | Пути; [] при отмене |
| pickOutputFolder() | dialog:pick-output-folder | Путь; null при отмене |
| getSettings() / saveSettings(partial) | settings:get / settings:save | Settings |
| startBatch(request) | batch:start | ok:true + batchId/total/планируемые outputRoots либо ok:false + reason/problem |
| cancelBatch(batchId) | batch:cancel | Завершение запроса отмены, не мгновенная остановка кодека |
| onBatchProgress(callback) | batch:progress, main → renderer | Возвращает функцию отписки |
| openFolder(path) | shell:open-folder | ok/reason/problem либо rejected invoke при недопустимом аргументе |

StartBatchRequest: files `{path,sourceRoot?}[]`, format, обязательное конечное
число quality, outputDir (абсолютный путь или null). Параллелизм доступен ядру,
но не IPC-запросу. [События](../../../src/shared/conversion.ts):

- batch-start: ID, total, планируемые корни и pending-строки.
- file-progress: ID, индекс, путь, processing/done/error/cancelled, completed/total,
  при необходимости outputPath/problem/error.
- batch-end: ID и BatchResult с результатами, счётчиками и успешными корнями.

Подписка оформляется до запуска. Preload передаёт callback только payload,
без IpcRendererEvent; отписка удаляет созданный listener. Планируемые корни
ответа запуска не доказывают успеха записи: итоговые корни фильтруются по done.

[ipc.ts](../../../src/main/ipc.ts) проверяет отправителя каждого invoke:
file: либо префикс dev URL в development. Диалоги привязаны к окну отправителя.
[validation.ts](../../../src/main/validation.ts) проверяет формы запросов,
абсолютные пути без NUL длиной до 32767, списки до 100000, формат, конечное
числовое качество и settings partial. Идентификатор проверяется выражением
из 36 hex/дефисов; это не строгий UUID-parser.

Исключения сериализуются в `image-converter-error:<code>`;
[messages.ts](../../../src/shared/messages.ts) превращает токены и Problem
в русские сообщения без произвольного внутреннего exception. Открытие папки
требует session allowlist успешных корней и stat(...).isDirectory() перед shell.

Валидаторы тестируются напрямую в Node:
[review-validation.test.ts](../../../tests/unit/review-validation.test.ts).
[REV-04](../../changelog/reviewer/2026-12-07_213000_REV-04-ri11.md) закрыл RI-11:
папка открыта нижней кнопкой в Windows, неверные пути отклонены allowlist.
Ветка stat-отказа имеет только source evidence; автоматизации IPC transport нет.
