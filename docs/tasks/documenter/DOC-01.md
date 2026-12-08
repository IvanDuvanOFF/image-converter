# DOC-01: Architecture documentation, flags and batch 1 summary

- Agent: documenter
- Role: .claude/agents/documenter.md
- Executor: codex
- Model / effort: gpt-6.1-sol / medium
- Routing basis: fixed (documenter is always Codex gpt-6.1-sol / medium); the user allowed sending project files to OpenAI on 2026-12-07
- Specification: docs/specs/mvp-batch-converter.md, version 5, approved 2026-12-07
- Criteria: documentation reflects the implemented and verified state of batch 1; open questions for the user are in flags
- Human-document language: Russian
- Status: pending
- Dependencies: DEV-01…DEV-05, TA-01, TA-02, TW-01, TW-02, REV-01…REV-04 (done)
- Permanent report: docs/changelog/documenter/2026-12-07_214500_DOC-01-batch1-docs.md

## Assignment and completion

Read: `CLAUDE.md`, `docs/sdd/README.md`, the specification v5, every report in
`docs/changelog/**` (developer, test-analyst, test-writer, reviewer, coordinator),
`docs/changelog/reviewer/issues.md`, `docs/changelog/flags.md`, and the source tree
(`src/**`, `tests/**`, `package.json`, `electron-builder.yml`, `electron.vite.config.ts`).

Write **in Russian** (human-facing documents):

1. **Architecture** — `docs/architecture/README.md` (overview: processes main / preload /
   renderer / worker, data flow of a batch, IPC contract, security model incl. fuses and
   permission handlers, packaging, settings storage, testing approach) and one file per
   component in `docs/architecture/components/` (at least: core conversion, HEIC path,
   output naming/layout/commit, main process & worker, IPC & preload, renderer UI,
   packaging & build). Only describe what exists in the code; link to source paths. Keep
   decisions D-1…D-12 traceable to the specification.
2. **Flags** — `docs/changelog/flags.md`: add only questions/actions that need the user,
   each with ID, source, consequence, closure condition. Expected candidates (verify them in
   the reports): Linux build and run (RI-08, AC-9, WSL Kali available but not set up);
   manual check of writing to a FAT32/exFAT USB stick (RI-04 verified only by mocked tests);
   iPhone HEIC orientation/irot not verifiable without samples (D-8 residual risk); manual
   test cases not run (list them from TA-02); human acceptance of the batch.
3. **Batch summary** — `docs/changelog/summaries/` using `docs/sdd/summary-template.md`:
   what was built, AC → evidence (Windows / Linux), checks with actual results
   (latest: `npm test` 278 passed / 0 failed / 20 skipped, typecheck 0, pack 0 — from the
   coordinator note `2026-12-07_210000_DEV-05-check.md`), closed issues RI-01…RI-07,
   RI-09…RI-11 with links to the closing reports, open RI-08, routing actually used per
   task (Claude vs GPT and why), limitations. Do **not** state human acceptance.
4. Do **not** prepare a commit message (not requested) and do not delete assignments.

## Boundaries

- Read: whole repository (do not print EXIF data of `tests/fixtures/heic/*`).
- Modify: `docs/architecture/**`, `docs/changelog/flags.md`, `docs/README.md` (only links
  to the new documents, if needed).
- Create: files under `docs/architecture/**`, `docs/changelog/summaries/**`, and the report.
- Delete: nothing.
- Do not touch: `src/**`, `tests/**`, configs, package files, specification,
  `docs/changelog/reviewer/**`, other reports, `docs/tasks/**`, `CLAUDE.md`, `.claude/`.
- Commands: read-only viewing commands only (`Get-Content`, `rg`, `ls`, `git status`,
  `git diff`); nothing that writes outside the allowed paths.
- Prohibited: installs; network; GUI; git writes.
- Nested delegation: subagents do not launch other subagents.

## Handoff

Save a separate self-contained report in English using docs/sdd/report-template.md at the
path in "Permanent report". Final message: status, created/changed documents, flags added,
report path.
