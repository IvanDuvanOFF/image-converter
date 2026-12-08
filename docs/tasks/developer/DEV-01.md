# DEV-01: Project bootstrap — Electron + Vue 3 + TypeScript + Tailwind + shadcn-vue

- Agent: developer
- Role: .claude/agents/developer.md
- Executor: claude
- Model / effort: opus / medium
- Tier: heavy — project bootstrap, build tooling and packaging decisions that every later task depends on
- Routing basis: 5-hour 6 % used, weekly 77 % used (2026-12-07 16:52 +07:00) → Claude branch
- Specification: docs/specs/mvp-batch-converter.md, version 3, approved 2026-12-07 ("Approve v3")
- Criteria: foundation for AC-1…AC-11; directly prepares AC-9 (Windows/Linux builds) and D-1, D-3, D-4
- Human-document language: Russian
- Status: pending
- Dependencies: none
- Permanent report: docs/changelog/developer/2026-12-07_170000_DEV-01-bootstrap.md

## Assignment and completion

Create the application skeleton in the repository root (it currently contains only
IDE files, `.gitignore`, `CLAUDE.md`, `.claude/` and `docs/`).

Required result:

1. `package.json` (name `image-converter`, `"private": true`, `"type": "module"` if the
   tooling supports it) with scripts at least: `dev`, `build`, `typecheck`, `pack`
   (unpacked build for the current OS), `dist:win`, `dist:linux`.
2. Build tooling: **electron-vite** with the standard three entry points
   `src/main`, `src/preload`, `src/renderer` (Vue 3 + TypeScript, `<script setup>`).
3. Security baseline for the window: `contextIsolation: true`, `nodeIntegration: false`,
   `sandbox: true`; the renderer talks to main only through a typed API exposed with
   `contextBridge` in preload. Expose a placeholder API object (e.g. `window.api.ping()`
   → `"pong"` via `ipcMain.handle`) and a shared TypeScript type for it in a place both
   sides can import (e.g. `src/shared/`). DEV-02 will extend this API.
4. Styling: Tailwind CSS v4 (`@tailwindcss/vite`) and **shadcn-vue** initialised
   (components.json, `@/` alias to `src/renderer/src`, `cn()` util). Add the shadcn-vue
   components `button`, `card`, `select`, `slider`, `progress`, `badge`, `scroll-area`,
   `sonner` (or `toast` if sonner is unavailable). Use neutral base colour, CSS variables,
   and support the OS light/dark preference.
5. A minimal `App.vue` that shows the app title and a Button that calls `window.api.ping()`
   and displays the result — only to prove the IPC + shadcn-vue chain works. The real UI
   is DEV-03; do not build it here.
6. Packaging: electron-builder config (`electron-builder.yml` or in package.json):
   - appId `local.imageconverter`, productName `Image Converter`;
   - Windows targets: `nsis` and `portable`, x64;
   - Linux targets: `AppImage` and `deb`, x64;
   - `asarUnpack` prepared for native image libs: `**/node_modules/sharp/**/*` and
     `**/node_modules/@img/**/*` (sharp itself is installed in DEV-02);
   - output directory `release/`.
7. `tsconfig` set up so `npm run typecheck` checks main/preload (tsc) and renderer (vue-tsc).
8. Update `.gitignore` only if the tooling produces additional build directories not yet listed.

Completion criteria (the coordinator re-runs them):

- `npm run typecheck` exits 0.
- `npm run build` exits 0.
- `npm run pack` exits 0 on Windows and produces an unpacked app in `release/`.
- No warnings about insecure `webPreferences` in the build output.

## Boundaries

- Read: whole repository; `docs/specs/mvp-batch-converter.md` (version 3).
- Modify: `.gitignore` (append only).
- Create: `package.json`, `package-lock.json`, `electron.vite.config.ts`,
  `electron-builder.yml`, `components.json`, `tsconfig*.json`, `src/**`,
  `resources/**` (icons, optional), `build/**` (builder resources, optional),
  `node_modules/`, `out/`, `release/`, and the report file.
- Delete: nothing outside the paths you created yourself.
- Do not touch: `docs/` (except your report), `CLAUDE.md`, `.claude/`, `.idea/`,
  `image-converter.iml`.
- Commands (working directory: repository root):
  - `npm install` / `npm install -D` for these packages only: `electron`, `electron-vite`,
    `vite`, `@vitejs/plugin-vue`, `vue`, `typescript`, `vue-tsc`, `@types/node`,
    `@electron-toolkit/preload`, `@electron-toolkit/utils`, `@electron-toolkit/tsconfig`,
    `tailwindcss`, `@tailwindcss/vite`, `tw-animate-css`, `reka-ui`,
    `class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-vue-next`,
    `vue-sonner`, `@vueuse/core`, `electron-builder`. Side effects: network access,
    `node_modules/`, `package-lock.json`, the Electron binary download into the user cache.
    If another package is genuinely required, stop and report it instead of installing.
  - `npx shadcn-vue@latest init` and `npx shadcn-vue@latest add <component>` with
    non-interactive flags (side effect: network, writes into `src/renderer/src/components/ui`,
    `components.json`, CSS).
  - `npm run typecheck`, `npm run build`, `npm run pack` (side effect: `out/`, `release/`,
    electron-builder downloads into the user cache).
  - Read-only git commands (`git status`, `git diff`).
- Prohibited: starting long-running processes (`npm run dev`, watchers) — they would block;
  global installs; changing npm/global config; `npm audit fix`; git commits or any
  write git operation; installing `sharp` or HEIC libraries (DEV-02 scope).
- Nested delegation: subagents do not launch other subagents.

If additional permissions or decisions are needed, notify the coordinator before
dependent work. Do not write to the same files concurrently with another agent
(test-analyst works in parallel only in `docs/tests/` and its own report folder).

## Handoff

Save a separate self-contained report using docs/sdd/report-template.md (in English,
per the CLAUDE.md language rules) and send its path to the coordinator. List the exact
installed package versions, every command with exit code, and any limitation
(for example: Linux packages cannot be verified on Windows).
