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

## RI-12 (minor): deb build relies on an implicit project URL; `package.json` has no `homepage` or `repository`

- Source: REV-05 (release-v1 v1, AC-3, scope item "поле `repository`").
- Location: `package.json` (no `homepage`, no `repository`); `node_modules/app-builder-lib/out/targets/FpmTarget.js:79-83` (`computeFpmMetaInfoOptions` throws "Please specify project homepage" when `computePackageUrl()` returns null); `node_modules/app-builder-lib/out/util/repositoryInfo.js` (fallback reads `[remote "origin"]` from `.git/config`).
- Consequence: `npm run dist:linux` succeeds for the deb target only if electron-builder can derive a GitHub URL from `.git/config`. In `release.yml` this most likely works because `actions/checkout@v4` adds `origin`, but it is implicit and unverified; a Linux build from a source archive or a checkout without an `origin` GitHub remote fails at the deb step, and the README's "build on Linux" instructions would then fail. AC-3 (four files) depends on it.
- Closure condition: `repository` (and/or `homepage`) set in `package.json` to the actual GitHub URL once the user provides it (already in release-v1 scope), before the first `v1.0.0` tag; or an explicit coordinator decision to rely on the checkout remote, confirmed by a successful first release log with the `.deb`.
- Verification: read `package.json`; on Linux, `npm run dist:linux -- --publish never` produces `release/image-converter_1.0.0_amd64.deb` (first release log is sufficient).

## RI-13 (minor): Windows username still present in publishable Markdown as a search pattern (R-4)

- Source: REV-05 publication hygiene scan (case-insensitive search over `git ls-files --others --exclude-standard`, 229 files, excluding the intentional `IvanDuvanOFF` copyright attribution).
- Location: `docs/tasks/reviewer/REV-05.md:32` (literal username inside the quoted `rg` pattern); `docs/changelog/documenter/2026-12-08_110000_DOC-03-readme-i18n.md:65` (bracketed regex form that still spells the username).
- Consequence: release-v1 R-4 requires the Windows username to be removed from publishable docs; both files are untracked and would be published with the first commit. The assignment file is normally deleted after acceptance, but DOC-03's report is permanent.
- Closure condition: both occurrences replaced by a neutral placeholder (for example "the Windows username"/`<user>`), or the assignment deleted before the commit and the DOC-03 report corrected via the owner's new-report/edit rules; a repeated scan finds no occurrence outside ignored paths.
- Verification: case-insensitive search of the username over `git ls-files --others --exclude-standard` (and `git ls-files` after the first commit) returns only the intended `IvanDuvanOFF` attribution.
