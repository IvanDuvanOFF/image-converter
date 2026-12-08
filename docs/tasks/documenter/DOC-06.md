# DOC-06: Commit message for the dev branch (auto-release and fixes)

- Agent: documenter
- Role: .claude/agents/documenter.md
- Executor: codex
- Model / effort: gpt-6.1-sol / medium
- Routing basis: fixed (documenter is always Codex gpt-6.1-sol / medium)
- Specification: docs/specs/release-v1.md, version 2
- Criteria: commit message for all uncommitted changes on branch `dev` since commit `0eb6a68`
- Human-document language: Russian
- Status: pending
- Dependencies: DEV-07, DOC-05, DEV-08, REV-06, REV-07 (done)
- Permanent report: docs/changelog/documenter/2026-12-08_173000_DOC-06-commit-message.md

## Basis and deviation

The user commits and pushes themselves (as for `0eb6a68`). Open items remain (RI-08, RI-16 in
issues; FL-01…FL-04 in flags), so the "clean lists" prerequisite is not met; prepare the message
anyway at the user's request (same basis as DOC-04) and record the deviation. Do **not** delete any
assignments.

## Assignment and completion

1. Read `git status` / `git diff --stat` against `0eb6a68` (read-only) and the reports of DEV-07,
   DOC-05, DEV-08, REV-06, REV-07, plus `docs/changelog/coordinator/2026-12-08_170000_github-first-runs.md`.
2. Create `docs/commits/2026-12-08_173000_auto-release.md` (template
   `docs/sdd/commit-message-template.md`) and the plain message
   `docs/commits/2026-12-08_173000_auto-release.txt`. Russian; subject ≤ 72 characters; body
   wrapped at ~72; no Co-authored-by or agent trailers. Content: auto-release on push to `master`
   by `package.json` version (skip if the tag exists, fail on invalid version, tag lookup errors
   fail the run), CI on `dev`/`master`/PR, `scripts/release-version.mjs` replacing the tag check,
   deterministic `outputRoots` order (fixes the intermittent TC-11 failure that broke the first
   release run), regression test, README EN/RU/DE and build docs updated, review/coordinator
   records. Do not claim a successful release.
3. At the end of the `.md` (outside the message): the user's next steps — delete tag `v1.0.0`
   locally and on origin (RI-16 decision), merge `dev` → `master`, push; open items RI-08 / AC-8,
   Node 20 deprecation warnings for actions v4 (follow-up).

## Boundaries

- Read: whole repository (do not print EXIF data of `tests/fixtures/heic/*`, the contents of
  `.claude/settings.local.json`, or the Windows username).
- Modify: nothing.
- Create: the two files in `docs/commits/` and the report file.
- Delete: nothing.
- Commands: read-only viewing commands (`Get-Content`, `rg`, `ls`, `git status`, `git diff`,
  `git log`).
- Prohibited: git writes; installs; network; GUI.
- Nested delegation: subagents do not launch other subagents.

## Handoff

Save a separate self-contained report in English using docs/sdd/report-template.md at the path in
"Permanent report". Final message: status, the two file paths, report path.
