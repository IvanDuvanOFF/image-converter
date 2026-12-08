# DOC-05: Documentation for auto-release on push to master

- Agent: documenter
- Role: .claude/agents/documenter.md
- Executor: codex
- Model / effort: gpt-6.1-sol / medium
- Routing basis: fixed (documenter is always Codex gpt-6.1-sol / medium)
- Specification: docs/specs/release-v1.md, version 2, approved 2026-12-08
- Criteria: AC-1 (README in three languages consistent with the real workflows); R-6 … R-9
- Human-document language: Russian (docs/); README files in their own languages
- Status: pending
- Dependencies: DEV-07 (report docs/changelog/developer/2026-12-08_140000_DEV-07-auto-release.md)
- Permanent report: docs/changelog/documenter/2026-12-08_143000_DOC-05-auto-release-docs.md

## Assignment and completion

Read: the specification v2 (scenarios 1–2, R-6…R-9), the DEV-07 report, `.github/workflows/*.yml`,
`scripts/*.mjs`, `package.json` scripts, the three READMEs,
`docs/architecture/components/packaging-build.md`, `docs/README.md`.

1. In `README.md` (EN), `README.ru.md`, `README.de.md`, rewrite the CI/releases section:
   - branches: work in `dev`; CI on push to `dev`/`master` and PRs to `master`;
   - releasing: bump `version` in `package.json` and both root version fields in
     `package-lock.json` on `dev`, merge into `master` (PR or merge + push); on push to `master`
     the release workflow publishes `v<version>` with the four files and `SHA256SUMS.txt` and
     creates the tag itself; same version → no release (notice in the job summary); invalid
     version → the workflow fails; pushing a tag manually does not release anything — do **not**
     push `v<version>` tags by hand;
   - replace every mention of `check-release-version.mjs` / `npm run check:release-version` /
     tag-triggered releases with the new script `scripts/release-version.mjs` /
     `npm run release:version`;
   - keep the three languages structurally identical; state that the first release (v1.0.0) is
     pending.
2. Update `docs/architecture/components/packaging-build.md` (release flow, decide/build/release
   jobs, serialization) and links in `docs/README.md` if needed.
3. Check all relative links in the changed files (read-only script).

## Boundaries

- Read: whole repository (do not print EXIF data of `tests/fixtures/heic/*` or the contents of
  `.claude/settings.local.json`).
- Modify: `README.md`, `README.ru.md`, `README.de.md`,
  `docs/architecture/components/packaging-build.md`, `docs/README.md`.
- Create: the report file.
- Delete: nothing.
- Commands: read-only viewing commands (`Get-Content`, `rg`, `ls`, `git status`, `git diff`) and a
  read-only link-check script.
- Prohibited: installs; network; builds; GUI; git writes.
- Nested delegation: subagents do not launch other subagents.

## Handoff

Save a separate self-contained report in English using docs/sdd/report-template.md at the path in
"Permanent report". Final message: status, changed files, report path.
