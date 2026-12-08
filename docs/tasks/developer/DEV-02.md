# DEV-02: Conversion core, HEIC decoding, settings and IPC

- Agent: developer
- Role: .claude/agents/developer.md
- Executor: claude
- Model / effort: opus / medium
- Tier: heavy — conversion pipeline off the main event loop, native codec (sharp) and WASM HEIC decoder, packaging of native modules
- Routing basis: 5-hour 18 % used, weekly 0 % used (2026-12-07, after DEV-01) → Claude branch
- Specification: docs/specs/mvp-batch-converter.md, version 3, approved 2026-12-07 ("Approve v3")
- Criteria: AC-2, AC-3, AC-3a, AC-4, AC-5 (persistence part), AC-6, AC-7, AC-8 (non-blocking part), AC-10, AC-11; decisions D-2, D-3, D-5, D-6, D-7; defaults Q-6, Q-7, Q-8
- Human-document language: Russian
- Status: pending
- Dependencies: DEV-01 (done, report docs/changelog/developer/2026-12-07_170000_DEV-01-bootstrap.md)
- Permanent report: docs/changelog/developer/2026-12-07_173000_DEV-02-core.md

## Assignment and completion

Implement everything behind the UI. The UI itself is DEV-03: do not change `App.vue`
beyond what is needed to keep the build green.

Read first: the DEV-01 report, `docs/tests/mvp-batch-converter/AT-01.md` (testability
prerequisites TP-1…TP-4 — they are **mandatory** here), and the test cases referenced
by the criteria above, so that the behaviour matches what will be tested.

### 1. Conversion core — `src/core/` (plain TypeScript, no `electron` imports)

Must be importable and runnable in plain Node (TP-1). It provides:

- **Path expansion** (D-7): input = list of files and folders. Folders are walked
  recursively; only supported extensions are listed (case-insensitive); hidden entries
  (name starting with `.`) are skipped; symlinks are not followed; results are
  deduplicated by resolved absolute path. Unsupported files from folders are skipped
  silently; unsupported files given explicitly are returned as rejected with a reason.
- **Output folder validation** before a batch: the folder is created if missing
  (recursively); if it cannot be created or written to, the batch does not start and a
  clear reason is returned.
- **Batch conversion** with options: output format, quality, output folder or "default",
  concurrency (TP-3: configurable, at least 1, default `min(4, cpu count)`). Per-file
  progress events: pending → done (output path) / error (human-readable reason), plus a
  final per-file result. One failing file never stops the others (AC-6). If the
  destination becomes unwritable mid-batch, remaining files fail with a reason.
- **Formats.** Input: JPEG, PNG, WebP, AVIF, GIF, TIFF, SVG, HEIC/HEIF. Output: WebP,
  JPEG, PNG, AVIF, TIFF, GIF. Use `sharp` for everything except HEIC/HEIF decoding.
  Decode by content (sharp's detection); extensions only drive folder listing.
- **HEIC/HEIF** (D-2): decode with a WASM libheif decoder (`heic-decode`, or
  `libheif-js` if `heic-decode` is unsuitable — justify in the report), then feed raw
  pixels to `sharp`. libheif already applies the HEIF transforms (irot/imir); make sure
  the result is not rotated a second time by EXIF orientation. Take the ICC profile
  from the HEIC if the decoder exposes it; if not, note it in the report.
- **Output naming** (D-6): `<source base name>.<ext>` with lower-case extensions
  `.webp .jpg .png .avif .tiff .gif`. On collision append ` (N)` to the base name with
  the lowest free N ≥ 1 (`photo.webp` → `photo (1).webp`; source `photo (1).jpg` →
  `photo (1).webp`, then `photo (1) (1).webp`). Never overwrite an existing file. Write
  to a temporary file in the destination folder and rename on success, so no partial or
  zero-byte file remains after a failure. Reserve names atomically enough that parallel
  workers in one batch cannot pick the same name.
- **Output layout.** Explicit output folder: files dropped individually go flat into it;
  files that came from a dropped folder keep their relative subfolder path under
  `<output>/<dropped folder name>/…`. Default output (Q-6): individual files →
  `converted/` next to the source file; files from a dropped folder →
  `<parent of dropped folder>/converted/<dropped folder name>/…` mirrored. The result of a
  batch reports the root output folder(s) so "open result folder" can open the first one.
- **Quality** (AC-4): integer 1…100, default 80, values outside the range are
  clamped. Applies to WebP, JPEG, AVIF. PNG, GIF and TIFF ignore it (PNG lossless,
  TIFF with lossless compression).
- **Metadata** (Q-7): apply EXIF orientation to the pixels, keep the ICC colour profile,
  drop all other metadata (GPS, camera model, etc.).
- **Animation** (Q-8): keep animation when both input and output support it
  (GIF ↔ WebP, WebP → WebP, GIF → GIF); otherwise use the first frame.
- **Transparency to JPEG**: flatten onto white.
- **GIF output**: convert to sRGB before palette reduction.
- **Very large images**: keep sharp's default pixel limit; exceeding it is a per-file
  error with a readable reason.
- **Sources are never modified** (AC-7): open inputs read-only.

### 2. Settings — `src/core/` or `src/main/`

Remembered output folder (and last chosen format and quality) stored as JSON. The
storage location must be injectable (TP-2); in the app it is `app.getPath('userData')`.
If the remembered folder no longer exists, it is recreated at batch start (it was the
user's explicit choice).

### 3. Running off the main event loop (D-3, AC-8)

Run the core in a `worker_threads` Worker (or Electron `utilityProcess`) started by main,
so WASM HEIC decoding and sharp calls never block main's event loop. Progress events are
forwarded to the renderer.

### 4. IPC API — extend `src/shared/api.ts`, `src/preload/index.ts`, `src/main/`

Typed `window.api` for DEV-03, at least:

- `getPathForFile(file: File): string` — via `webUtils.getPathForFile` in preload
  (`File.path` does not exist with sandbox + contextIsolation);
- `expandPaths(paths)` → accepted files (with source root info) + rejected;
- `pickFiles()` and `pickOutputFolder()` — native dialogs from main;
- `getSettings()` / `saveSettings(partial)`;
- `startBatch(request)` returning a batch id, `onBatchProgress(cb)` returning an
  unsubscribe function, and an optional `cancelBatch(id)` (stops pending files only);
- `openFolder(path)` — `shell.openPath`, only for folders produced by a batch.

Validate every IPC input in main (types, absolute paths, enum values). Keep the
renderer free of Node access.

### 5. Packaging

- `sharp` and the HEIC decoder in `dependencies`; asarUnpack already covers sharp.
  Make sure the HEIC decoder's WASM loads from the packaged app (unpack it if needed).
- Verify on Windows that the **packaged** app (`release/win-unpacked`) can load `sharp`
  and the HEIC decoder. Choose a method that does not need a GUI (for example
  `ELECTRON_RUN_AS_NODE=1` with the packaged executable); if impossible, report it as
  not verified with the reason.
- Linux packages need the linux-x64 sharp binaries. Do not build Linux packages here;
  document in the report what a Linux build needs.

### Completion criteria (the coordinator re-runs them)

- `npm run typecheck`, `npm run build`, `npm run pack` exit 0.
- A smoke run in plain Node of the core (via `tsx`) on images generated with `sharp`
  in a temporary folder outside the repository: JPEG → WebP, PNG with alpha → JPEG,
  animated GIF → WebP (still animated), a corrupted file in the same batch → error while
  the rest succeed, a name collision → ` (1)` suffix, source hashes unchanged.
  Record the commands and outputs. HEIC can be smoke-tested only if a sample exists;
  no sample is available yet (see TA-01 OQ-1), so report HEIC as unverified with
  real files.

## Boundaries

- Read: whole repository.
- Modify: `src/**`, `package.json`, `package-lock.json`, `electron.vite.config.ts`,
  `electron-builder.yml`, `tsconfig*.json`, `.gitignore` (append only).
- Create: `src/**` and the report file.
- Delete: nothing outside files you created in this task.
- Do not touch: `docs/` (except your report), `CLAUDE.md`, `.claude/`, `.idea/`,
  `src/renderer/src/components/ui/**`.
- Commands (working directory: repository root unless stated):
  - `npm install sharp heic-decode` (or `libheif-js` instead of `heic-decode`) and
    `npm install -D tsx`. Side effects: network, `node_modules/`, `package-lock.json`.
    Any other package: stop and report instead of installing.
  - `npm run typecheck`, `npm run build`, `npm run pack`.
  - `npx tsx <script>` for the smoke run; the smoke script and its images live in a
    temporary directory under the OS temp folder (not in the repository) and are deleted
    afterwards; quote the script in the report.
  - Running the packaged executable headless for the load check (no GUI).
  - Read-only git commands.
- Prohibited: `npm run dev` or any long-running/GUI process; global installs; npm config
  changes; `npm audit fix`; git write operations; adding a test framework (TW-01 scope);
  network downloads other than npm installs listed above.
- Nested delegation: subagents do not launch other subagents.

If additional permissions or decisions are needed, notify the coordinator before
dependent work.

## Handoff

Save a separate self-contained report in English using docs/sdd/report-template.md and
send its path to the coordinator. Include: the final IPC API (signatures), the core
module's public API (for TW-01), how TP-1…TP-4 are met, installed package versions,
every command with exit code, and every limitation.
