# DEV-04: Fixes after review REV-01 and spec v5 behaviour changes

- Agent: developer
- Role: .claude/agents/developer.md
- Executor: codex
- Model / effort: gpt-6.1-sol / medium
- Tier: heavy — cross-cutting changes in core, main process, packaging hardening and UI
- Routing basis: 5-hour 76 % used, weekly 9 % used (2026-12-07, after REV-01) → GPT branch
- Specification: docs/specs/mvp-batch-converter.md, version 5, approved 2026-12-07
- Criteria: issues RI-01, RI-02, RI-03, RI-04, RI-05, RI-06, RI-09 in docs/changelog/reviewer/issues.md; decisions D-9, D-10, D-11 in the specification
- Human-document language: Russian
- Status: pending
- Dependencies: DEV-01…DEV-03, REV-01 (done)
- Permanent report: docs/changelog/developer/2026-12-07_193000_DEV-04-review-fixes.md

## Assignment and completion

Read first: `CLAUDE.md`, `docs/sdd/README.md`, the specification (version 5, especially
D-9…D-11), `docs/changelog/reviewer/issues.md` and the REV-01 report
`docs/changelog/reviewer/2026-12-07_190000_REV-01-batch1.md`, and the developer reports
DEV-02 and DEV-03 in `docs/changelog/developer/`.

Fix, each to the issue's closure condition:

1. **RI-01** — every user-visible string in Russian. Approach (decided): the core and main
   return stable machine-readable error codes plus parameters (for example
   `{ code: 'unsupported-or-damaged' }`, `{ code: 'folder-not-writable', path }`); Russian
   texts live in one place, `src/shared/messages.ts`, used by main (dialog titles, filter
   names) and the renderer (row errors, toasts). Keep `reason` strings in results only if
   tests need them, but the UI must show the Russian text. Include the `Cancelled` label,
   worker-gone reasons, IPC validation errors and dialog titles/filters.
2. **RI-02** — toasts must not cover the bottom panel at 1000×720 and 720×520 (for example
   position `top-right` / `top-center`).
3. **RI-03** — `lang="ru"` and a Russian `<title>` in `src/renderer/index.html`.
4. **RI-04** — the commit step must succeed on file systems without hard links
   (FAT32/exFAT): treat every `link()` failure that is not "destination exists" (`EEXIST`)
   as "hard links unsupported" and use the no-overwrite fallback (for example
   `fs.copyFile` with `COPYFILE_EXCL`, then remove the temp file). Never overwrite.
5. **RI-05** — HEIC → GIF converts from the HEIC ICC profile to sRGB (same tagged path as
   the other formats).
6. **RI-06** — no `.image-converter-*` temp files remain: on quit during a batch, cancel and
   wait for in-flight files with a time limit (≈5 s) before terminating the worker; and at
   batch start remove stale `.image-converter-*.tmp.*` files in the batch's output folders.
7. **RI-09** — Electron hardening: `electronFuses` in `electron-builder.yml`
   (runAsNode false, enableNodeOptionsEnvironmentVariable false, onlyLoadAppFromAsar true,
   enableEmbeddedAsarIntegrityValidation true, enableNodeCliInspectArguments false) and a
   deny-all `session.setPermissionRequestHandler` / `setPermissionCheckHandler`. The DEV-02
   headless check via `ELECTRON_RUN_AS_NODE` will stop working — that is expected.
   **Keep remote debugging working when the app is started with
   `--remote-debugging-port`** (the coordinator uses it for UI checks), i.e. do not add a
   fuse or code that blocks it.
8. **D-9** — «Конвертировать» processes only files whose status is not `done` (new, error,
   cancelled); done files stay in the list and are skipped. The button is disabled when
   nothing is left to convert.
9. **D-10** — when walking a dropped folder, subfolders named `converted`
   (case-insensitive) are skipped. A `converted` folder dropped explicitly is still walked.
10. **D-11** — default output mode: files whose `converted/` folder cannot be created or
    written get a per-file error with code `folder-not-writable` (Russian text «Нет доступа к
    папке …»); the rest of the batch runs. An explicitly chosen unwritable output folder
    still blocks the batch as before.

Completion criteria (the coordinator re-runs them and repeats the UI smoke):

- `npm run typecheck`, `npm run build`, `npm run pack` exit 0.
- `npm test` runs; list every failing test and whether it fails only because an expected
  message text or behaviour changed by D-9…D-11 / RI-01 (test-writer will update those in
  TW-02). Do not edit `tests/**`.
- The report maps each item 1–10 to the changed files and how it was checked.

## Boundaries

- Read: whole repository.
- Modify: `src/**` except `src/renderer/src/components/ui/**`; `electron-builder.yml`;
  `src/renderer/index.html`.
- Create: files under `src/**` (not `components/ui/`) and the report file.
- Delete: nothing outside files you created in this task.
- Do not touch: `tests/**`, `vitest.config.ts`, `package.json`, `package-lock.json`,
  `docs/` (except your report), `CLAUDE.md`, `.claude/`, `.idea/`, `.gitignore`.
- Commands (working directory: repository root): `npm run typecheck`, `npm run build`,
  `npm run pack`, `npm test`; read-only viewing commands (`Get-Content`, `rg`, `ls`,
  `git status`, `git diff`). Side effects: `out/`, `release/`.
- Prohibited: installing or removing packages (if `electronFuses` needs a package,
  stop and report); network access; GUI or long-running processes (`npm run dev`);
  git write operations; editing tests.
- Nested delegation: subagents do not launch other subagents.

If additional permissions or decisions are needed, stop and describe them in the report.

## Handoff

Save a separate self-contained report in English using docs/sdd/report-template.md at
the path in "Permanent report". Your final message: status, report path, blockers.
