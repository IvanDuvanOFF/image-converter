English | [Русский](README.ru.md) | [Deutsch](README.de.md)

# Image Converter

An offline desktop app for batch image conversion on Windows and Linux. Add files
or a folder, choose the output format, quality and destination, and track progress
and errors for each file. Images stay on your computer; source files are preserved.
The app interface is in Russian.

- Input: JPEG, PNG, WebP, AVIF, GIF, TIFF, SVG, HEIC/HEIF.
- Output: WebP, JPEG, PNG, AVIF, TIFF, GIF. HEIC/HEIF is supported only as input.

[Architecture and components](docs/architecture/README.md).

## Installation

The first release, **v1.0.0, is pending**. Once published, open **Releases** in this
GitHub repository and download the file for your system (x64):

| System | File | Use |
| --- | --- | --- |
| Windows | `image-converter-1.0.0-setup-x64.exe` | NSIS installer with a choice of installation folder |
| Windows | `image-converter-1.0.0-portable-x64.exe` | Run without installation |
| Linux | `image-converter-1.0.0-x86_64.AppImage` | Portable executable |
| Debian/Ubuntu | `image-converter_1.0.0_amd64.deb` | Install with the system package manager |

Windows builds are unsigned, so Windows SmartScreen may show a warning. Check the
download source and checksum before deciding whether to allow the app to run.

On Linux, make the AppImage executable and launch it:

```sh
chmod +x image-converter-1.0.0-x86_64.AppImage
./image-converter-1.0.0-x86_64.AppImage
```

Alternatively, install the deb package:

```sh
sudo apt install ./image-converter_1.0.0_amd64.deb
```

Download `SHA256SUMS.txt` from the same release. On Linux, run this in the download
folder (missing entries are ignored; the downloaded file must report OK):

```sh
sha256sum --check --ignore-missing SHA256SUMS.txt
```

On Windows, use PowerShell and compare the hash with the line for the exact file
in `SHA256SUMS.txt`; for the portable build, use its filename instead:

```powershell
Get-FileHash .\image-converter-1.0.0-setup-x64.exe -Algorithm SHA256
Get-Content .\SHA256SUMS.txt
```

The first CI run, release publication, Linux build and manual Linux conversion
check are still pending. See [open checks](docs/changelog/flags.md).

## Building from source

### Requirements and dependencies

The recorded development environment uses **Node.js v24.16.0** and **npm 11.13.0**.
These are tested environment versions, not minimum supported versions. Git is
needed to obtain the source. Dependencies and build tools require network access;
image conversion itself works offline.

Clone this repository with `git clone` using its actual URL, open its root folder,
and install the locked dependencies:

```sh
npm ci
```

TypeScript is intentionally pinned to **5.9** (`~5.9.3`): `vue-tsc` 3.4.1 uses a
TypeScript JavaScript API absent from TypeScript 7.0.2 tested during setup.
Keep the pinned version for this configuration.

### Development and checks

Run commands from the repository root:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the development server and Electron |
| `npm run typecheck` | Check main/preload/core with tsc and renderer with vue-tsc; excludes test files |
| `npm test` | Run Vitest in Node without the Electron UI |
| `npm run build` | Build the production app into `out/` |

Tests create images and results in OS temporary folders. Real HEIC samples in
`tests/fixtures/heic/` are excluded from Git and absent after cloning. You may add
permitted `*.heic`/`*.heif` samples locally; see the
[fixture instructions](tests/fixtures/heic/README.md) for names, references and
special fixtures. Do not publish private photos or their EXIF data.

Tests requiring missing HEIC samples, iPhone references or synthetic orientation/
irot fixtures explicitly skip with a reason. A passing run with skips does not
verify those cases. The recorded Windows run in
[DEV-06](docs/changelog/developer/2026-12-08_100000_DEV-06-ci-release.md) had
**278 passed, 0 failed, 20 skipped**; typecheck, pack and dist:win exited 0.
These are reported results, not checks rerun for this README.

### Windows x64 packages

On Windows:

```sh
npm run pack
npm run dist:win
```

`pack` builds an unpacked app at `release/win-unpacked/image-converter.exe`.
`dist:win` creates the setup and portable files listed above under `release/`.
DEV-06 records successful builds for version **1.0.0**. The user accepted the MVP
on 2026-12-08 after checking a build; that does not verify a future GitHub release
or every installer scenario.

Packaging applies Electron fuses, including `runAsNode: false`.
`ELECTRON_RUN_AS_NODE` cannot start the packaged app in Node mode; the old DEV-02
headless smoke predates that change.

### Linux x64 packages

**Build on Linux, after installing dependencies on Linux.** In a separate Linux
source checkout:

```sh
npm ci
npm run dist:linux
```

The AppImage and deb filenames are listed above; output goes into `release/`.
Linux packaging and launch remain unverified
([FL-01](docs/changelog/flags.md), [RI-08](docs/changelog/reviewer/issues.md)).
Dependencies must include `@img/sharp-linux-x64` and
`@img/sharp-libvips-linux-x64`. Do not reuse Windows `node_modules`: Windows sharp
binaries cannot convert images on Linux. Package inspection and a manual Linux
launch/conversion check are still required.

### Build output and troubleshooting

`out/` contains main, preload, renderer and worker builds; `release/` contains
unpacked apps and distributables. Both folders are ignored by Git.
See [package.json](package.json), [electron-builder.yml](electron-builder.yml) and
[packaging details](docs/architecture/components/packaging-build.md).

- If sharp fails to load on Linux, install dependencies on Linux, check both
  Linux `@img` packages above, and rebuild in that environment.
- For TypeScript 7 incompatibility with vue-tsc, keep the pinned 5.9 version and
  install with `npm ci`.

Remaining manual Windows/Linux checks and HEIC limits are recorded in
[open checks](docs/changelog/flags.md).

## CI and releases

Develop on `dev`. [ci.yml](.github/workflows/ci.yml) runs on pushes to `dev` and
`master`, and on pull requests to `master`.
On `windows-latest` and `ubuntu-latest`, with Node.js 24, it runs `npm ci`,
`npm run typecheck` and `npm test`. Private HEIC samples are absent in CI, so the
corresponding tests skip with a reason.

To prepare a release, bump `version` in `package.json` and both root version
fields in `package-lock.json` (top-level and `packages[""]`) on `dev`. Commit the
changes and merge into `master` through a pull request or a merge followed by a push.

[release.yml](.github/workflows/release.yml) starts on pushes to `master`.
[scripts/release-version.mjs](scripts/release-version.mjs) reads `package.json`,
requires `X.Y.Z` and prints the version; an invalid version fails the workflow
before builds. Run `npm run release:version` to check it locally. If the tag
`v<version>` already exists, builds and publication are skipped, with a notice
in the job summary. The workflow creates the tag itself on the pushed commit.
Do **not** push `v<version>` tags by hand: a manual tag push does not release anything.

Release runs share the `release-master` concurrency group with
`cancel-in-progress: false`: the active run is not cancelled. GitHub keeps only
one pending run in the group, so a newer push can replace an older pending run.

Each OS installs dependencies, typechecks and tests, then runs
`npm run dist:win -- --publish never` or
`npm run dist:linux -- --publish never` on its own OS.
[scripts/verify-package.mjs](scripts/verify-package.mjs) checks unpacked sharp,
the platform's native binaries and nonempty distributables for the current
version (`npm run verify:package -- win` or `npm run verify:package -- linux`).
Windows must include `@img/sharp-win32-x64` with its libvips DLL; Linux must
include both Linux packages named above.

After both builds pass, the publish job creates a GitHub Release named after
the tag, with generated release notes, the four files listed in Installation
and `SHA256SUMS.txt`. Only this job has `contents: write`; publication uses
`GITHUB_TOKEN`. Code signing, auto-updates and macOS builds are outside this release.
The first **v1.0.0** release and successful GitHub runs are still pending.

## License

[MIT](LICENSE) — Copyright (c) 2026 IvanDuvanOFF.
