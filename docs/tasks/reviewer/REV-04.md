# REV-04: Decide RI-11 with the coordinator's GUI evidence

- Agent: reviewer
- Role: .claude/agents/reviewer.md
- Executor: codex
- Model / effort: gpt-6.1-sol / medium
- Routing basis: 5-hour 86 % used, weekly 10 % used (2026-12-07, before launch) → GPT branch
- Specification: docs/specs/mvp-batch-converter.md, version 5, approved 2026-12-07
- Criteria: closure condition of RI-11 in docs/changelog/reviewer/issues.md
- Human-document language: Russian
- Status: pending
- Dependencies: REV-03 (done)
- Permanent report: docs/changelog/reviewer/2026-12-07_213000_REV-04-ri11.md

## Assignment and completion

Read `docs/changelog/reviewer/issues.md` (RI-11), the REV-03 report and the coordinator's
runtime evidence `docs/changelog/coordinator/2026-12-07_212500_RI-11-gui.md` (+ screenshot).
Decide whether RI-11 is closed: the closure condition is behavioural ("result actions select a
valid root containing successful outputs; failed/invalid roots are not offered; main verifies
that an allowed shell target is a directory"). If you still require an automated renderer/main
regression test, keep it open and state exactly which test (file, scenario, how to run without
Electron) — otherwise close it, preserving the evidence in your report. Do not reopen closed
issues without new evidence. RI-08 stays open.

## Boundaries

- Read: whole repository (do not print EXIF data of `tests/fixtures/heic/*`).
- Modify: `docs/changelog/reviewer/issues.md`.
- Create: the report file.
- Delete: nothing.
- Commands: read-only viewing commands (`Get-Content`, `rg`, `ls`, `git status`, `git diff`),
  `npx vitest run <file>`.
- Prohibited: editing anything else; installs; network; GUI; git writes.
- Nested delegation: subagents do not launch other subagents.

## Handoff

Save a separate self-contained report in English using docs/sdd/report-template.md at the path
in "Permanent report". Final message: status, RI-11 decision, report path.
