# REV-05: Review of the release preparation (release-v1)

- Agent: reviewer
- Role: .claude/agents/reviewer.md
- Executor: claude
- Model / effort: opus / medium
- Routing basis: 5-hour 17 % used, weekly 13 % used (2026-12-08) → Claude branch. Note: DEV-06 was also written by Claude opus; DOC-03 by Codex. The user's limit rule takes precedence over the "different executor" recommendation.
- Specification: docs/specs/release-v1.md, version 1, approved 2026-12-08
- Criteria: AC-1 … AC-7 (AC-8 is a manual user check after the first release); R-1 … R-5
- Human-document language: Russian
- Status: pending
- Dependencies: DEV-06, DOC-03 (done)
- Permanent report: docs/changelog/reviewer/2026-12-08_120000_REV-05-release.md

## Assignment and completion

Review `.github/workflows/ci.yml`, `.github/workflows/release.yml`, `scripts/*.mjs`,
`package.json`, `package-lock.json` root fields, `.gitignore`, `README.md`, `README.ru.md`,
`README.de.md`, `LICENSE`, and the DEV-06 / DOC-03 reports, against the specification.

Focus:
1. Workflows: triggers (`master`, tags `v*.*.*`), permissions per job, no secrets besides
   `GITHUB_TOKEN`, no script injection from untrusted context into `run:`, matrix and artefact
   paths vs. real electron-builder names, `--publish never`, failure modes (version mismatch,
   missing native binaries, fewer than 4 files), Linux build prerequisites on ubuntu-latest
   (AppImage/deb with electron-builder; anything missing such as `fpm`/`rpm` dependencies or
   libfuse), tests on ubuntu (permission tests as non-root), Node 24 availability.
2. Scripts: correctness and cross-platform paths of `check-release-version.mjs` and
   `verify-package.mjs`.
3. READMEs: same structure in EN/RU/DE, correct commands and artefact names, no claims of
   runs/releases that have not happened, language switcher links.
4. Publication hygiene (R-4): no Windows username in tracked text files (a search for the Windows username
   outside ignored paths), `.idea/`, `*.iml`, `.claude/settings.local.json` ignored, no secrets
   in the tree (look for tokens/keys patterns), HEIC samples ignored. Check `git status` and
   `git check-ignore` — the repository has no commits yet.
5. Record findings in `docs/changelog/reviewer/issues.md` (keep RI-08 as is or note that the
   release workflow addresses its build part, still unverified until the first run).

## Boundaries

- Read: whole repository (do not print EXIF data of `tests/fixtures/heic/*`; do not print the
  contents of `.claude/settings.local.json`).
- Modify: `docs/changelog/reviewer/issues.md`.
- Create: the report file.
- Delete: nothing.
- Commands (repository root): `npm run typecheck`, `npm test`, `node scripts/*.mjs …`,
  `python -c "import yaml…"`, read-only viewing and git commands (`git status`,
  `git check-ignore`, `git ls-files`).
- Prohibited: editing anything else; installs; network; GUI; git writes.
- Nested delegation: subagents do not launch other subagents.

## Handoff

Save a separate self-contained report in English using docs/sdd/report-template.md at the path
in "Permanent report". Final message: status, counts by severity, report path, blockers.
