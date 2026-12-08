# DEV-07: Auto-release on push to master; CI on dev and PRs

- Agent: developer
- Role: .claude/agents/developer.md
- Executor: claude
- Model / effort: sonnet / medium
- Tier: medium — changes to two existing workflows and one script with a fixed design
- Routing basis: 5-hour 26 % used, weekly 14 % used (2026-12-08) → Claude branch
- Specification: docs/specs/release-v1.md, version 2, approved 2026-12-08
- Criteria: AC-2, AC-3, AC-4 (v2 wording), AC-5, AC-6; decisions R-6 … R-9
- Human-document language: Russian
- Status: pending
- Dependencies: DEV-06 (report docs/changelog/developer/2026-12-08_100000_DEV-06-ci-release.md)
- Permanent report: docs/changelog/developer/2026-12-08_140000_DEV-07-auto-release.md

## Assignment and completion

Read: `CLAUDE.md`, `docs/specs/release-v1.md` (v2: scenario 1–2, R-6…R-9, AC-2…AC-4), the DEV-06
and REV-05 reports, `.github/workflows/*.yml`, `scripts/*.mjs`, `package.json`.

1. **`ci.yml`** (R-9): triggers `push` to `dev` and `master`, `pull_request` to `master`. Rest
   unchanged (matrix windows/ubuntu, Node 24, `npm ci`, typecheck, test, read permissions,
   concurrency per ref).
2. **`release.yml`** (R-6…R-8):
   - trigger: `push` to `master` only (remove the tag trigger);
   - workflow-level `concurrency: { group: release-master, cancel-in-progress: false }` so runs
     are serialized;
   - job `decide` (ubuntu, `contents: read`): read `version` from `package.json`, fail if it is
     not `X.Y.Z`; check whether tag `v<version>` exists on the remote
     (e.g. `git ls-remote --exit-code --tags origin "refs/tags/v$VERSION"`); outputs `version`,
     `tag`, `release` (`true`/`false`); when the tag exists write a notice to the job summary
     and skip the rest;
   - job `build` runs only if `release == 'true'`; same matrix and steps as now (npm ci,
     typecheck, test, `dist:* -- --publish never`, verify-package, upload-artifact);
   - job `release` (`contents: write`) creates the GitHub Release **and the tag**
     `v<version>` on `${{ github.sha }}` via `softprops/action-gh-release@v2`
     (`tag_name`, `target_commitish`, `name`, `generate_release_notes: true`, the four files +
     `SHA256SUMS.txt`, `fail_on_unmatched_files: true`);
   - pass values into `run:` through `env:`, not by interpolating `${{ }}` into shell code.
3. **Script**: replace the tag-comparison logic with a script suited to the new flow (e.g.
   `scripts/release-version.mjs` that validates and prints the version from `package.json`,
   usable in `decide` and locally). Remove `scripts/check-release-version.mjs` and its npm
   script if no longer used, or keep it only if still referenced; keep `verify-package.mjs`.
   Update `package.json` scripts accordingly.
4. Keep `GITHUB_TOKEN` as the only token; no new secrets; pin actions as before.

Completion criteria (the coordinator re-runs them):

- Both workflow files parse as YAML (`python -c "import yaml,sys; yaml.safe_load(open(sys.argv[1]))" <file>`).
- The version script: valid `1.0.0` → exit 0 and prints it; a temporary copy test with an
  invalid version (do not edit the real `package.json`; pass a path argument or env) → exit 1.
- `npm run typecheck`, `npm test` exit 0.
- The report explains each workflow path (new version → release; same version → skip; invalid
  version → fail; manual tag push → nothing) and what can only be verified on GitHub.

## Boundaries

- Read: whole repository (do not print EXIF data of `tests/fixtures/heic/*` or the contents of
  `.claude/settings.local.json`).
- Modify: `.github/workflows/ci.yml`, `.github/workflows/release.yml`, `scripts/*.mjs`,
  `package.json` (scripts only).
- Create: `scripts/*.mjs`, the report.
- Delete: `scripts/check-release-version.mjs` only if replaced.
- Do not touch: `src/**`, `tests/**`, `README*`, `docs/` (except your report), `CLAUDE.md`,
  `.claude/`, `.gitignore`, `package-lock.json`, `electron-builder.yml`.
- Commands (repository root): `npm run typecheck`, `npm test`, `node scripts/*.mjs …`, the
  python YAML parse, read-only viewing and git commands (no `git ls-remote` needed locally).
- Prohibited: installs; git writes; anything on GitHub; network; GUI.
- Nested delegation: subagents do not launch other subagents.

## Handoff

Save a separate self-contained report in English using docs/sdd/report-template.md at the path in
"Permanent report". Final message: status, report path, blockers.
