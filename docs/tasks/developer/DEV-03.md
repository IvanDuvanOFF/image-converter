# DEV-03: User interface on shadcn-vue

- Agent: developer
- Role: .claude/agents/developer.md
- Executor: claude
- Model / effort: sonnet / medium
- Tier: medium — one renderer screen on top of a finished, typed IPC API and ready shadcn-vue components
- Routing basis: 5-hour 36 % used, weekly 3 % used (2026-12-07, after DEV-02) → Claude branch
- Specification: docs/specs/mvp-batch-converter.md, version 3, approved 2026-12-07 ("Approve v3")
- Criteria: AC-1, AC-5, AC-6 (UI part), AC-8 (UI part), AC-11 (drop part); D-4; Q-6 default folder display
- Human-document language: Russian
- Status: pending
- Dependencies: DEV-01, DEV-02 (done; reports in docs/changelog/developer/)
- Permanent report: docs/changelog/developer/2026-12-07_181500_DEV-03-ui.md

## Assignment and completion

Build the single application screen in `src/renderer/src/` using the typed `window.api`
from `src/shared/api.ts` (read the DEV-02 report for its semantics) and the shadcn-vue
components already in `src/renderer/src/components/ui/` (button, card, select, slider,
progress, badge, scroll-area, sonner) plus Tailwind utilities and `lucide-vue-next`
icons. **UI text is in Russian** (the app's user is Russian-speaking).

Required behaviour:

1. **Adding files.** Drag-and-drop of many files and folders anywhere onto the window
   with a visible drop overlay while dragging; paths via `window.api.getPathForFile`,
   then `window.api.expandPaths`. A button «Добавить файлы» opens `pickFiles()`.
   Rejected paths are shown in a toast with their reasons. Files already in the list
   (same path) are not added twice. Adding is disabled while a batch runs.
2. **File list** (ScrollArea): file name, the folder it came from (shortened), and a
   status Badge (ожидает / конвертируется / готово / ошибка / отменено). For errors show
   the reason text. Per-item remove button and «Очистить список» (both disabled while
   running). Must stay smooth with 200+ items (no per-item heavy work).
   Empty state: a large drop zone hint with the list of supported input formats.
3. **Options:** output format Select (WebP, JPEG, PNG, AVIF, TIFF, GIF); quality Slider
   1–100 with the numeric value, disabled with a hint for PNG, GIF, TIFF.
4. **Output folder:** shows either «Рядом с исходниками (папка converted)» or the chosen
   path; buttons «Выбрать папку…» (`pickOutputFolder`) and «По умолчанию» (reset to
   `null`). Format, quality and output folder are loaded with `getSettings()` on start and
   saved with `saveSettings()` on change (AC-5).
5. **Converting:** «Конвертировать» button (disabled when the list is empty or a batch
   runs). Subscribe to `onBatchProgress` before `startBatch`. Show a Progress bar and
   «N из M», update item statuses live, and a «Отменить» button while running
   (`cancelBatch`). If `startBatch` returns `ok: false`, show the reason (toast or inline)
   and change nothing. On `batch-end` show a toast summary (готово / ошибок / отменено)
   with an action «Открыть папку» that calls `openFolder(outputRoots[0])`, and keep an
   «Открыть папку с результатом» button visible after the batch.
6. **Look:** clean single-window layout (header with app name, left/top: drop zone + list,
   side/bottom panel: options and the convert button), follows OS light/dark
   (already configured), sensible at the window's minimum size 720×520. Keep `App.vue`
   small: split into components under `src/renderer/src/components/` (not inside `ui/`)
   and composables under `src/renderer/src/composables/` as you see fit.
7. Remove the DEV-01 ping demo from the UI (the `ping` API itself may stay).

Completion criteria (the coordinator re-runs them, then launches the app by hand):

- `npm run typecheck`, `npm run build`, `npm run pack` exit 0.
- The report lists every behaviour item above with where it is implemented.

## Boundaries

- Read: whole repository.
- Modify: `src/renderer/**` except `src/renderer/src/components/ui/**`.
- Create: files under `src/renderer/src/**` (not under `components/ui/`) and the report.
- Delete: nothing outside files you created in this task, plus the ping demo code in
  `App.vue`.
- Do not touch: `src/main/**`, `src/preload/**`, `src/shared/**`, `src/core/**`,
  `package.json`, `package-lock.json`, configs, `tests/**`, `vitest.config.*`, `docs/`
  (except your report), `CLAUDE.md`, `.claude/`. If the IPC API lacks something you
  need, stop and report it instead of changing main/preload/shared.
- Commands (repository root): `npm run typecheck`, `npm run build`, `npm run pack`;
  read-only git commands.
- Prohibited: `npm install` / `npx shadcn-vue add` or any package change (it would edit
  `package.json`, which test-writer edits in parallel) — build with the existing
  components and Tailwind; `npm run dev` or any GUI/long-running process; git writes.
- Parallel work: test-writer (TW-01) runs at the same time and writes only `tests/**`,
  `vitest.config.ts`, `package.json`, `package-lock.json`. Do not touch those.
- Nested delegation: subagents do not launch other subagents.

## Handoff

Save a separate self-contained report in English using docs/sdd/report-template.md and
send its path to the coordinator.
