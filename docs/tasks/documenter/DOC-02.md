# DOC-02: Root README with build instructions and MIT licence

- Agent: documenter
- Role: .claude/agents/documenter.md
- Executor: codex
- Model / effort: gpt-6.1-sol / medium
- Routing basis: fixed (documenter is always Codex gpt-6.1-sol / medium); OpenAI use allowed by the user on 2026-12-07
- Specification: docs/specs/mvp-batch-converter.md, version 5 (no requirement change; user request in chat 2026-12-07: «подготовь инструкцию для сборки. укажи ее разделом в readme.md. добавь лицензию mit»)
- Criteria: README.md has a build-instructions section that matches the real scripts and verified facts; MIT licence present
- Human-document language: Russian
- Status: pending
- Dependencies: DOC-01 (done)
- Permanent report: docs/changelog/documenter/2026-12-07_223000_DOC-02-readme-license.md

## Assignment and completion

1. **`README.md`** in the repository root, in Russian:
   - short description of the app (what it does, supported input/output formats incl. HEIC
     input only, offline, Windows/Linux) and a link to `docs/architecture/README.md`;
   - section **«Сборка»** (the main part), based only on facts from `package.json`,
     `electron-builder.yml`, `electron.vite.config.ts`, `vitest.config.ts`,
     `docs/architecture/components/packaging-build.md`, the DEV-01/DEV-02 reports, the
     coordinator notes and `docs/changelog/flags.md`:
     - requirements: Node.js and npm versions actually used (Node v24.16.0, npm 11.13.0),
       git; note TypeScript is pinned to 5.9 on purpose;
     - getting the code and installing dependencies (`npm ci`);
     - development run (`npm run dev`), type check (`npm run typecheck`), tests (`npm test`,
       incl. the local-only HEIC samples in `tests/fixtures/heic/` that are not in git and the
       skip behaviour), production build (`npm run build`);
     - Windows packages: `npm run pack` (unpacked, `release/win-unpacked/`),
       `npm run dist:win` → `release/image-converter-<version>-setup-x64.exe` and
       `…-portable-x64.exe`; unsigned → SmartScreen warning; fuses are applied during packaging
       (no `ELECTRON_RUN_AS_NODE` in the packaged app);
     - Linux packages: `npm run dist:linux` (AppImage, deb) **must be run on Linux** from a
       Linux `npm ci` so that `@img/sharp-linux-x64` and `@img/sharp-libvips-linux-x64` are
       installed; building from a Windows `node_modules` produces a package that cannot convert;
       state clearly that the Linux build has **not been verified yet** (FL-01, RI-08);
     - where artefacts go (`out/`, `release/`) and that they are git-ignored;
     - short troubleshooting only for problems actually recorded in the reports (e.g. sharp
       native binaries for the wrong platform; TypeScript 7 incompatibility with vue-tsc).
   - section «Лицензия» linking to `LICENSE`.
   Every command in the README must exist in `package.json` scripts or be a standard
   npm/git command. Do not invent CI, signing, auto-update or macOS support.
2. **`LICENSE`** — the standard MIT licence text, unmodified, English, with
   `Copyright (c) 2026 IvanDuvanOFF`.
3. **`package.json`** — set `"license": "MIT"` (only this field).
4. **`electron-builder.yml`** — change only the `copyright:` line to
   `Copyright (c) 2026 IvanDuvanOFF`.
5. Add a link to the README from `docs/README.md` if that file lists entry points.

Completion: files exist; every relative link in README resolves; the report lists each
README claim with its source (file/report).

## Boundaries

- Read: whole repository (do not print EXIF data of `tests/fixtures/heic/*`).
- Modify: `package.json` (`license` field only), `electron-builder.yml` (`copyright` line
  only), `docs/README.md` (links only).
- Create: `README.md`, `LICENSE`, the report file.
- Delete: nothing.
- Do not touch: `src/**`, `tests/**`, other configs, `package-lock.json`, the specification,
  other docs, `docs/tasks/**`, `CLAUDE.md`, `.claude/`.
- Commands: read-only viewing commands only (`Get-Content`, `rg`, `ls`, `git status`,
  `git diff`).
- Prohibited: installs; network; builds; GUI; git writes.
- Nested delegation: subagents do not launch other subagents.

## Handoff

Save a separate self-contained report in English using docs/sdd/report-template.md at the
path in "Permanent report". Final message: status, created/changed files, report path.
