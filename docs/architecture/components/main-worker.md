# Main и worker

[index.ts](../../../src/main/index.ts) создаёт русское окно 1000×720, минимум
720×520, регистрирует IPC и передаёт хранилищу путь userData. Безопасность:
[обзор](../README.md).

[BatchManager](../../../src/main/batch-manager.ts) валидирует назначение без
загрузки sharp, создаёт ID пакета и откладывает отправку через setImmediate.
Допускается один активный пакет; старты во время shutdown/активного пакета
отклоняются. Worker создаётся на первом запуске через electron-vite `?modulePath`
и используется повторно.

[Протокол](../../../src/main/worker-protocol.ts): main → start с ID и запросом
либо cancel с ID; worker → progress с событием ядра либо failed с Problem.
[Worker](../../../src/main/conversion-worker.ts) хранит AbortController по ID
и запускает convertBatch. WASM и sharp находятся в worker (D-3). Синхронная
работа WASM может задержать обработку сообщения отмены самим worker.

Manager пересылает события запустившему пакет WebContents, если тот ещё существует,
и запоминает финальные результаты по индексам. Корень становится разрешённым
для открытия после done. При error/exit worker незавершённые файлы получают error,
затем batch-end; готовые результаты и успешные корни сохраняются. Следующий
запуск может создать новый worker.

before-quit предотвращает немедленный выход и повторные запросы завершения,
дожидается dispose, затем вызывает app.quit(). Disposal блокирует старты,
отменяет ожидающие файлы, ждёт до 5 секунд, завершает worker и пытается очистить
temp в захваченных планируемых папках. Это best effort; runtime shutdown/crash/
timeout-сценарии не проверены полностью.

[DEV-02](../../changelog/developer/2026-12-07_173000_DEV-02-core.md) проверял
worker chunk и таймер вызывающего потока;
[TW-02](../../changelog/test-writer/2026-12-07_201500_TW-02-review-tests.md) добавил
проверки отмены и восстановления ядра;
[REV-02](../../changelog/reviewer/2026-12-07_203000_REV-02-fix-verification.md)
закрыл RI-06/07 по ограниченному критерию code + tests. Это не автоматизация
BatchManager, Electron transport или выхода во время конвертации. AC-8 с 50+
файлами остаётся ручным TC-17.
