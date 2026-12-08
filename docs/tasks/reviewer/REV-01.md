# REV-01: Independent review of batch 1 (mvp-batch-converter v3)

- Agent: reviewer
- Role: .claude/agents/reviewer.md
- Executor: claude
- Model / effort: opus / medium
- Routing basis: 5-hour 64 % used, weekly 7 % used (2026-12-07, after TA-02) → Claude branch. Note: the code was also written by Claude subagents; the user's limit rule takes precedence over the "different executor" recommendation.
- Specification: docs/specs/mvp-batch-converter.md, version 3, approved 2026-12-07 ("Approve v3")
- Criteria: AC-1 … AC-11, AC-3a; D-1 … D-7; Q-5 … Q-9 defaults; decisions recorded in docs/tasks/developer/DEV-02.md
- Human-document language: Russian
- Status: pending
- Dependencies: DEV-01, DEV-02, DEV-03, TW-01, TA-02 (done)
- Permanent report: docs/changelog/reviewer/2026-12-07_190000_REV-01-batch1.md

## Assignment and completion

Review the whole batch against the approved specification and the assignments
DEV-01…DEV-03, TW-01: `src/**`, `tests/**`, `package.json`, `electron-builder.yml`,
`electron.vite.config.ts`, tsconfigs, `vitest.config.ts`. Read all reports in
`docs/changelog/` (developer, test-writer, test-analyst, coordinator).

Focus:

1. Correctness of the conversion core against the spec and DEV-02 decisions: naming and
   collisions under parallelism, temp-file + rename (no partial outputs), output layout,
   metadata policy (EXIF orientation applied, ICC kept, GPS/camera removed), animation,
   HEIC path (double-rotation risk, ICC), sources never written, error handling per file.
2. Electron security: `webPreferences`, preload surface, IPC input validation in main,
   `openFolder` restriction, navigation/window-open handling, CSP.
3. Responsiveness (AC-8): what runs in the worker vs main; anything that can block main.
4. UI against DEV-03: behaviour items, states while running, persistence (AC-5).
   Include the three problems already found by the coordinator
   (docs/changelog/coordinator/2026-12-07_183000_UI-smoke.md) as issues after confirming them.
5. Packaging: sharp / libheif-js packaging on Windows and what is missing for Linux (AC-9).
6. Tests: do they really check what TA-02 says they check; vacuous passes.
7. Dependencies: the 12 `npm audit` findings reported by DEV-01 — which packages, runtime vs
   dev-only, real exposure for this offline desktop app (read `npm audit --json`).

Record every finding in `docs/changelog/reviewer/issues.md` with ID, severity
(critical / major / minor), location, consequence, and closure condition. Do not fix code.
Questions that need the user's decision go to the report as "for flags" (documenter will
move them), not into issues.

Completion: issues list updated; the report summarises findings by severity and gives a
verdict per focus area.

## Boundaries

- Read: whole repository.
- Modify: `docs/changelog/reviewer/issues.md`.
- Create: the report file.
- Delete: nothing.
- Commands (repository root): `npm test`, `npm run typecheck`, `npm run build`,
  `npm audit --json` (read-only, network), read-only viewing and git commands.
- Prohibited: editing `src/**`, `tests/**`, package files, configs, other docs; installs;
  `npm audit fix`; GUI or long-running processes; git writes.
- Nested delegation: subagents do not launch other subagents.

## Handoff

Save a separate self-contained report in English using docs/sdd/report-template.md and
send its path to the coordinator.
