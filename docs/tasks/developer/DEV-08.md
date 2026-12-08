# DEV-08: Fix RI-14 (tag check errors) and RI-15 (non-deterministic outputRoots order)

- Agent: developer
- Role: .claude/agents/developer.md
- Executor: claude
- Model / effort: sonnet / medium
- Tier: medium — two local fixes with a fixed design plus a regression test
- Routing basis: 5-hour 33 % used, weekly 15 % used (2026-12-08) → Claude branch
- Specification: docs/specs/release-v1.md, version 2 (AC-2, AC-4); docs/specs/mvp-batch-converter.md, version 5 (main scenario step 7)
- Criteria: closure conditions of RI-14 and RI-15 in docs/changelog/reviewer/issues.md
- Human-document language: Russian
- Status: pending
- Dependencies: REV-06 (report docs/changelog/reviewer/2026-12-08_150000_REV-06-auto-release.md)
- Permanent report: docs/changelog/developer/2026-12-08_153000_DEV-08-ri14-ri15.md

## Decisions (coordinator, routine technical)

- RI-15: `outputRoots` (and the successful roots offered to the UI) are returned in **batch plan
  order** (the order in which the planned output roots appear for the input files), filtered to
  roots with at least one `done` file. This replaces DEV-05's "order of first success". The first
  element is the «Открыть папку» target.
- RI-14: in the `decide` job, `git ls-remote --exit-code` exit 0 → tag exists → skip; exit 2 → no
  tag → release; any other exit code → the step fails and prints the git error (stderr not
  discarded).

## Assignment and completion

1. Fix `src/core/batch.ts` and `src/main/batch-manager.ts` (and any other place that builds the
   roots list) per the RI-15 decision.
2. Fix `.github/workflows/release.yml` `decide` step per the RI-14 decision (keep `set -euo
   pipefail` semantics working with the explicit exit-code handling).
3. Add a regression test `tests/integration/review-root-order.test.ts` that makes completion order
   differ from plan order deterministically (e.g. a large first file and small later files across
   two output roots, concurrency ≥ 2, or a hook if the core exposes one) and asserts plan order;
   if `tests/integration/at09-output-folder.test.ts` TC-11 step 3 asserts an order, keep it — it
   must now pass deterministically. Do not weaken existing tests.
4. Run `npm test` **five times**; all must exit 0. Run `npm run typecheck`. Parse both workflow
   files as YAML.

## Boundaries

- Read: whole repository (do not print EXIF data of `tests/fixtures/heic/*` or the contents of
  `.claude/settings.local.json`).
- Modify: `src/core/batch.ts`, `src/main/batch-manager.ts`, other `src/**` files only if needed
  for the roots order (list them), `.github/workflows/release.yml`.
- Create: `tests/integration/review-root-order.test.ts`, the report.
- Delete: nothing.
- Do not touch: other tests, `package*.json`, configs, `README*`, `docs/` (except your report),
  `CLAUDE.md`, `.claude/`.
- Commands (repository root): `npm run typecheck`, `npm test`, `npx vitest run <file>`,
  `python -c "import yaml…"`, read-only viewing and git commands.
- Prohibited: installs; git writes; network; GUI.
- Nested delegation: subagents do not launch other subagents.

## Handoff

Save a separate self-contained report in English using docs/sdd/report-template.md at the path in
"Permanent report". Final message: status, the five test results, report path, blockers.
