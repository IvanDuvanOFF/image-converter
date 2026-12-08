# DEV-05: Toast placement (RI-10) and result-folder selection (RI-11)

- Agent: developer
- Role: .claude/agents/developer.md
- Executor: codex
- Model / effort: gpt-6.1-terra / medium
- Tier: medium — two local fixes in renderer, core result roots and one main-process check, with a regression test
- Routing basis: 5-hour 82 % used, weekly 9 % used (2026-12-07, after REV-02) → GPT branch
- Specification: docs/specs/mvp-batch-converter.md, version 5, approved 2026-12-07
- Criteria: issues RI-10, RI-11 (and the RI-02 closure condition) in docs/changelog/reviewer/issues.md
- Human-document language: Russian
- Status: pending
- Dependencies: DEV-04, TW-02, REV-02 (done)
- Permanent report: docs/changelog/developer/2026-12-07_204500_DEV-05-toast-result-root.md

## Assignment and completion

Read: `CLAUDE.md`, `docs/changelog/reviewer/issues.md` (RI-02, RI-10, RI-11), the REV-02
report `docs/changelog/reviewer/2026-12-07_203000_REV-02-fix-verification.md`, the DEV-04
report.

1. **RI-10 / RI-02.** Place toasts so that neither the header «Добавить файлы» button nor the
   bottom-panel buttons («Открыть папку с результатом», «Конвертировать», «Отменить») are
   covered at 1000×720 and 720×520 — for example `top-center` with an offset that keeps the
   toast below the header row, or a dedicated non-overlapping area. Keep one visible toast.
2. **RI-11.** Result actions must only offer folders that contain successful outputs:
   - the batch result exposes the output roots that received at least one `done` file
     (keep the order of first success); roots where every file failed are not offered;
   - the renderer uses the first successful root for «Открыть папку» (toast action) and
     «Открыть папку с результатом»; if there is none, both actions are hidden/disabled;
   - main's `openFolder` additionally checks that the target exists and is a directory
     (`fs.stat`), and rejects it with a Russian message from `src/shared/messages.ts`
     otherwise.
3. **Regression test** (allowed in this assignment): add
   `tests/integration/review-result-root.test.ts` for the S1-failed / S2-success scenario
   of TC-11 step 4 (S1/converted is a regular file) asserting that the result's successful
   roots contain only S2's root. If `openFolder` validation lives in a pure function, test
   it too (directory ok, file rejected, missing path rejected). Do not modify existing tests
   unless a field rename forces it; list any such change in the report.

Completion criteria (the coordinator re-runs them and repeats the UI smoke at both window
sizes):

- `npm run typecheck`, `npm run build`, `npm test` exit 0 (report sandbox-only failures, e.g.
  `icacls`, separately).
- The report maps RI-10 and RI-11 to changed files and checks.

## Boundaries

- Read: whole repository (do not print EXIF data of `tests/fixtures/heic/*`).
- Modify: `src/**` except `src/renderer/src/components/ui/**`; existing `tests/**` only if a
  field rename forces it.
- Create: `tests/integration/review-result-root.test.ts`, files under `src/**`
  (not `components/ui/`), and the report file.
- Delete: nothing outside files you created in this task.
- Do not touch: `package.json`, `package-lock.json`, configs, `docs/` (except your report),
  `CLAUDE.md`, `.claude/`, `.gitignore`, `tests/fixtures/heic/*`.
- Commands (repository root): `npm run typecheck`, `npm run build`, `npm test`,
  `npx vitest run <file>`; read-only viewing commands (`Get-Content`, `rg`, `ls`,
  `git status`, `git diff`).
- Prohibited: installing packages; network; GUI processes; `npm run pack`; git writes.
- Nested delegation: subagents do not launch other subagents.

## Handoff

Save a separate self-contained report in English using docs/sdd/report-template.md at the
path in "Permanent report". Your final message: status, report path, blockers.
