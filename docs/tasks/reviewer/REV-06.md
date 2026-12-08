# REV-06: Review of the auto-release changes (release-v1 v2)

- Agent: reviewer
- Role: .claude/agents/reviewer.md
- Executor: claude
- Model / effort: opus / medium
- Routing basis: 5-hour 29 % used, weekly 15 % used (2026-12-08) → Claude branch. DEV-07 was written by Claude sonnet, DOC-05 by Codex; the user's limit rule takes precedence over the "different executor" recommendation.
- Specification: docs/specs/release-v1.md, version 2, approved 2026-12-08
- Criteria: AC-1 … AC-6 (v2), R-6 … R-9; closure of RI-12 and RI-13
- Human-document language: Russian
- Status: pending
- Dependencies: DEV-07, DOC-05 (done); first commit already on `origin/master` (0eb6a68), current branch `dev`
- Permanent report: docs/changelog/reviewer/2026-12-08_150000_REV-06-auto-release.md

## Assignment and completion

Review `.github/workflows/ci.yml`, `.github/workflows/release.yml`, `scripts/release-version.mjs`,
`scripts/verify-package.mjs`, `package.json`, the three READMEs and
`docs/architecture/components/packaging-build.md` against the specification v2, the DEV-07 and
DOC-05 reports and `docs/changelog/reviewer/issues.md`.

Focus:
1. Release decision: tag detection. The coordinator noticed that
   `git ls-remote --exit-code` exits non-zero both for "no matching ref" (2) and for network/auth
   errors; check whether an error is treated as "no tag → release" and what
   `softprops/action-gh-release` then does with an existing tag/release (duplicate, overwrite,
   failure). Record an issue if the failure mode is unsafe.
2. Serialization (`concurrency` without cancel), `if:` conditions, outputs, permissions per job,
   no `${{ }}` interpolation of untrusted data into `run:`, `target_commitish`, manual tag pushes
   not triggering anything, CI triggers (`dev`, `master`, PR to `master`) and duplicate runs on
   `master` (CI + release both testing — acceptable or not).
3. `npm test` stability: DEV-07 saw one unexplained failing run (later 2 green; the coordinator
   then had 3 green runs). Run the suite at least twice; if you find a timing-sensitive test,
   record it.
4. READMEs EN/RU/DE: same structure, instructions match the workflows, no stale tag-release
   instructions, first release stated as pending.
5. RI-12: `package.json` now has `homepage`, `repository`, `bugs` (added by the coordinator) —
   verify and close if satisfied. RI-13: username removed from `REV-05.md` and the DOC-03 report
   by the coordinator — verify (search all tracked text for the Windows username without printing
   it) and close if satisfied. RI-08 stays open until the first release and AC-8.
6. Update `docs/changelog/reviewer/issues.md` (preserve evidence of closed items in the report).

## Boundaries

- Read: whole repository (do not print EXIF data of `tests/fixtures/heic/*` or the contents of
  `.claude/settings.local.json`).
- Modify: `docs/changelog/reviewer/issues.md`.
- Create: the report file.
- Delete: nothing.
- Commands (repository root): `npm run typecheck`, `npm test`, `node scripts/*.mjs …`,
  `python -c "import yaml…"`, read-only viewing and git commands (`git status`, `git log`,
  `git ls-files`, `git diff`).
- Prohibited: editing anything else; installs; network; GUI; git writes.
- Nested delegation: subagents do not launch other subagents.

## Handoff

Save a separate self-contained report in English using docs/sdd/report-template.md at the path in
"Permanent report". Final message: status, issues closed / open / new by severity, report path.
