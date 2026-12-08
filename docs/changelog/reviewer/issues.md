# Implementation review issues

Reviewer maintains open issues here with an ID, severity, source, consequences,
and closure condition. After verification, preserve evidence in a dated report,
then remove closed items. Before a commit message, only this heading and
description remain.

## RI-08 (minor): Linux packages cannot be produced correctly from the current Windows tree and none were built

- Source: REV-01 packaging review; DEV-02 issue 12; AC-9. REV-02 explicitly leaves this issue open; Linux packaging is outside DEV-04.
- Location: `node_modules/@img` in the Windows installation; `electron-builder.yml` (`npmRebuild: false`); `package.json` `dist:linux`.
- Consequence: a Linux cross-build from a Windows dependency tree can package Windows sharp binaries, yielding an application unable to convert on Linux. No Linux AppImage/deb launch evidence exists.
- Status note (REV-05, 2026-12-08): the build part is now addressed by design in `.github/workflows/release.yml` (`npm ci` + `npm run dist:linux -- --publish never` on `ubuntu-latest`, then `node scripts/verify-package.mjs linux` requiring `@img/sharp-linux-x64` `*.node` and `@img/sharp-libvips-linux-x64` `libvips-cpp.so*`). The lockfile contains both Linux packages. Still unverified: no Linux run has happened yet.
- Closure condition: Linux AppImage and deb built on Linux (`npm ci` then `npm run dist:linux`) or with a documented cross-build step that installs `@img/sharp-linux-x64` and `@img/sharp-libvips-linux-x64`; the package contains `app.asar.unpacked/node_modules/@img/sharp-linux-x64`; TC-18 run on Linux.
- Verification: the first `release.yml` run log (build `linux` job: `verify-package` success output listing both Linux packages) plus target-OS TC-18 / release-v1 AC-8 results. These require GitHub/Linux and were not run in REV-05.

## RI-16 (major, needs a human decision): tag `v1.0.0` already exists, so the first automatic release of 1.0.0 will be skipped

- Source: REV-07 (release-v1 v2, AC-3, AC-4, R-6). Evidence: `git tag -l` lists `v1.0.0` (points to `0eb6a68`); an unintended read-only `git ls-remote --exit-code --tags origin refs/tags/v1.0.0` returned exit 0 (tag exists on `origin`). See `docs/changelog/reviewer/2026-12-08_163000_REV-07-dev08.md`.
- Location: git tag `v1.0.0` (local and `origin`); `package.json` `version` `1.0.0`; `.github/workflows/release.yml` job `decide`.
- Consequence: on the first push to `master`, `decide` sets `release=false` (correct per AC-4), so nothing is built or published and AC-3 ("first release `v1.0.0` on GitHub" via push to `master`) cannot be met as is. Whether a GitHub Release for `v1.0.0` already exists (e.g. from the earlier tag-triggered workflow) was not checked.
- Closure condition: the user decides one of: delete tag `v1.0.0` locally and on `origin` (and any draft/partial release) before pushing to `master`; or bump the version (spec change, re-approval); or accept an existing `v1.0.0` GitHub Release as the first release and record that in the spec. Then the chosen state is verified.
- Verification: `git tag -l` / `git ls-remote --tags origin` (with authorization for network) matches the decision; for the delete/bump options, the first `release.yml` run shows `release=true` and publishes the release (AC-3).
