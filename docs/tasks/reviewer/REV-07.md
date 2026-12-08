# REV-07: Verify DEV-08 and close RI-14, RI-15

- Agent: reviewer
- Role: .claude/agents/reviewer.md
- Executor: claude
- Model / effort: opus / medium
- Routing basis: 5-hour 36 % used, weekly 16 % used (2026-12-08) → Claude branch. DEV-08 was written by Claude sonnet; the user's limit rule takes precedence over the "different executor" recommendation.
- Specification: docs/specs/release-v1.md, version 2; docs/specs/mvp-batch-converter.md, version 5
- Criteria: closure conditions of RI-14 and RI-15 in docs/changelog/reviewer/issues.md
- Human-document language: Russian
- Status: pending
- Dependencies: DEV-08 (done)
- Permanent report: docs/changelog/reviewer/2026-12-08_163000_REV-07-dev08.md

## Assignment and completion

Read the DEV-08 report (`docs/changelog/developer/2026-12-08_153000_DEV-08-ri14-ri15.md`), the
coordinator check `docs/changelog/coordinator/2026-12-08_160000_DEV-08-check.md` (regression test
fails 3/3 on the pre-fix commit, passes on the fix; 3 green full runs), the changed files
(`src/core/batch.ts`, `src/main/batch-manager.ts`, `.github/workflows/release.yml`,
`tests/integration/review-root-order.test.ts`). Decide RI-14 and RI-15: closed (evidence) or open
(what is missing); look for new defects in these changes. Run `npm test` twice. Remove closed items
from `issues.md` only after preserving evidence in your report. RI-08 stays open.

## Boundaries

- Read: whole repository (do not print EXIF data of `tests/fixtures/heic/*`, the contents of
  `.claude/settings.local.json`, or the Windows username).
- Modify: `docs/changelog/reviewer/issues.md`.
- Create: the report file.
- Delete: nothing.
- Commands (repository root): `npm test`, `npx vitest run <file>`, `npm run typecheck`,
  `python -c "import yaml…"`, read-only viewing and git commands.
- Prohibited: editing anything else; installs; network; GUI; git writes.
- Nested delegation: subagents do not launch other subagents.

## Handoff

Save a separate self-contained report in English using docs/sdd/report-template.md at the path in
"Permanent report". Final message: status, RI-14 / RI-15 decisions, report path.
