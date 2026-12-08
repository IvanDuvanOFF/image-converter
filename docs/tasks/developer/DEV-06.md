# DEV-06: GitHub Actions CI and release workflows, version 1.0.0

- Agent: developer
- Role: .claude/agents/developer.md
- Executor: claude
- Model / effort: opus / medium
- Tier: heavy — packaging for Windows/Linux in CI, release pipeline, artefact verification
- Routing basis: 5-hour 10 % used, weekly 12 % used (2026-12-08) → Claude branch
- Specification: docs/specs/release-v1.md, version 1, approved 2026-12-08
- Criteria: AC-2, AC-3, AC-4, AC-5, AC-6, AC-7; decisions R-1, R-2, R-3, R-5
- Human-document language: Russian
- Status: pending
- Dependencies: mvp-batch-converter v5 accepted (2026-12-08)
- Permanent report: docs/changelog/developer/2026-12-08_100000_DEV-06-ci-release.md

## Assignment and completion

Read: `CLAUDE.md`, `docs/specs/release-v1.md`, `package.json`, `electron-builder.yml`,
`docs/architecture/components/packaging-build.md`, the DEV-02 report (Linux sharp binaries).

1. `package.json`: `"version": "1.0.0"`; update the two root `version` fields in
   `package-lock.json` to match (edit only those fields). Add scripts if useful, e.g.
   `"verify:package": "node scripts/verify-package.mjs"`.
2. `scripts/check-release-version.mjs` — reads the tag (argument or `GITHUB_REF_NAME`), requires
   the form `vX.Y.Z`, compares with `package.json` `version`; exit 1 with a clear message on
   mismatch (AC-4).
3. `scripts/verify-package.mjs <platform>` — for `win` checks
   `release/win-unpacked/resources/app.asar.unpacked/node_modules/@img/sharp-win32-x64`, for
   `linux` checks `release/linux-unpacked/resources/app.asar.unpacked/node_modules/@img/sharp-linux-x64`
   (and the matching `sharp-libvips-*` package); also checks that the expected distributables exist
   in `release/` (win: `*-setup-x64.exe`, `*-portable-x64.exe`; linux: `*.AppImage`, `*.deb`);
   exit 1 otherwise (AC-5). Use the artefact names produced by `electron-builder.yml`; if the
   Linux names are not configured explicitly, configure `artifactName` for AppImage and deb so
   that they are predictable, and document them.
4. `.github/workflows/ci.yml` (AC-2): on `push` and `pull_request` to `master`; matrix
   `windows-latest`, `ubuntu-latest`; Node 24 via `actions/setup-node` with npm cache;
   `npm ci`, `npm run typecheck`, `npm test`. `permissions: contents: read`. Concurrency group
   that cancels superseded runs for the same ref.
5. `.github/workflows/release.yml` (AC-3…AC-6): on `push` of tags `v*.*.*`.
   - job `check-version` (ubuntu): `node scripts/check-release-version.mjs`;
   - job `build` (needs check-version), matrix windows-latest → `npm run dist:win`,
     ubuntu-latest → `npm run dist:linux`; before packaging run `npm ci`, `npm run typecheck`,
     `npm test`; electron-builder must not publish (`--publish never` or env); then
     `node scripts/verify-package.mjs <platform>`; upload the distributables with
     `actions/upload-artifact`; `permissions: contents: read`;
   - job `release` (needs build, ubuntu): download all artefacts, create `SHA256SUMS.txt`
     (`sha256sum` over the four files), publish with `softprops/action-gh-release` (tag name as
     release name, `generate_release_notes: true`, the four files + `SHA256SUMS.txt`);
     `permissions: contents: write` only here. Only `GITHUB_TOKEN`; no other secrets.
   - Pin third-party actions to major versions (R-2): `actions/checkout@v4`,
     `actions/setup-node@v4`, `actions/upload-artifact@v4`, `actions/download-artifact@v4`,
     `softprops/action-gh-release@v2`.
   - Set `CSC_IDENTITY_AUTO_DISCOVERY: false` (no signing). Do not add macOS.
6. Confirm `package-lock.json` already contains the Linux optional packages
   `@img/sharp-linux-x64` and `@img/sharp-libvips-linux-x64` so that `npm ci` on ubuntu
   installs them; if not, stop and report (no installs allowed here).

Completion criteria (the coordinator re-runs them):

- Both workflow files parse as YAML (`python -c "import yaml,sys; yaml.safe_load(open(sys.argv[1]))" <file>`).
- `node scripts/check-release-version.mjs v1.0.0` exits 0; `… v1.0.1` and `… 1.0.0` exit 1.
- `npm run typecheck`, `npm test` exit 0; `npm run pack` exits 0 and
  `node scripts/verify-package.mjs win` passes against the unpacked build (distributable check may
  be skipped locally with a documented flag, or run after `npm run dist:win`).
- The report states clearly what can only be verified on GitHub (first CI run, first release).

## Boundaries

- Read: whole repository (do not print EXIF data of `tests/fixtures/heic/*`).
- Modify: `package.json` (version, scripts), `package-lock.json` (root version fields only),
  `electron-builder.yml` (artifact names only, if needed).
- Create: `.github/workflows/ci.yml`, `.github/workflows/release.yml`, `scripts/*.mjs`, the report.
- Delete: nothing outside files you created.
- Do not touch: `src/**`, `tests/**`, `README*`, `docs/` (except your report), `CLAUDE.md`,
  `.claude/`, `.gitignore`.
- Commands (repository root): `npm run typecheck`, `npm test`, `npm run pack`,
  `npm run dist:win`, `node scripts/*.mjs …`, the python YAML parse above, read-only viewing
  and git commands. Side effects: `out/`, `release/`.
- Prohibited: installing/removing packages; git writes (no commit, no tag, no push); creating
  anything on GitHub; GUI processes.
- Nested delegation: subagents do not launch other subagents.

## Handoff

Save a separate self-contained report in English using docs/sdd/report-template.md at the path
in "Permanent report". Final message: status, report path, blockers.
