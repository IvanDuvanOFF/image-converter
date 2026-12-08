# REV-02: Fix verification — seven issues closed, four remain open

- Agent: reviewer (codex)
- Time: 2026-12-07T18:39:29+07:00 (actual report time; filename prescribed by assignment)
- Specification: `docs/specs/mvp-batch-converter.md`, version 5, approved 2026-12-07.
- Assignment: REV-02. Verify DEV-04 and TW-02 against RI-01…RI-09 and D-8…D-12; review error descriptors, exclusive-copy commits, temporary-file recovery, quit handling, retry/expansion/default-folder behavior, permissions/fuses, and test quality. Record the coordinator's header-toast finding and any new defects. Write only this report and the reviewer issue list.
- Status: complete (review completed; unresolved findings remain; no human acceptance).

## Changes

Created this report before updating `docs/changelog/reviewer/issues.md`, preserving closure evidence here. Removed RI-01, RI-03, RI-04, RI-05, RI-06, RI-07 and RI-09; retained RI-02 pending minimum-size verification and RI-08 for Linux; added RI-10 (header-toast overlap) and RI-11 (mixed default-folder result action selects a failed root). Four open minor issues remain; no major issues remain in the working list.

Changed files:
- `docs/changelog/reviewer/2026-12-07_203000_REV-02-fix-verification.md` (created).
- `docs/changelog/reviewer/issues.md` (updated after saving this evidence).

No product/test/configuration/assignment/other-agent document was edited. No Git writes, installs, network access, GUI, sample EXIF logging, or delegation occurred. The allowed test command generates and removes its own OS temporary fixtures; permission setup is confined to test temporary folders.

### Reviewed sources and provenance

Read root CLAUDE rules, reviewer role, REV-02, SDD README/report template, specification v5, original issue list, REV-01, DEV-04 and TW-02 reports and assignments, coordinator notes `2026-12-07_201000_DEV-04-check.md` and `2026-12-07_190500_HEIC-samples.md`. Reviewed current core output/batch/planning/conversion/errors/expansion/HEIF modules; main manager/worker/IPC/validation/quit handling; shared messages; renderer retry/progress/result logic, App, ConvertBar and Sonner wrapper; fuse/build configuration and built HTML; new regression tests, changed format/metadata/folder/animation tests, HEIC discovery/fixture instructions, and related AT-02/03/09/10/11, TC-10/11/18 and fixture requirements.

The product tree is untracked at directory granularity. `git diff --stat` cannot reconstruct a DEV-04 before/after diff. This is a review of the current files in the reported change areas against the original findings and requirements, not a claim to have reviewed an unavailable patch. Staged IDE files predated this run and were left unchanged.

No `graphify-out/` exists (the read-only listing failed because the path is absent). Used direct searches; creating a graph/installing tools would exceed REV-02's boundaries. Read the graphify skill and Vue review guidance; no implementation or stylistic refactor was performed.

## Checks and criteria

### Commands actually run

All shell commands ran in `<home>\OpenideProjects\image-converter`, PowerShell. Existing `npm.cmd` was used without changing execution policy.

| Command | Exit | Actual result |
| --- | --- | --- |
| `npm.cmd test` | 0 | 17 test files passed; **273 passed, 0 failed, 24 skipped (297)**; duration 77.24 s. |
| `npm.cmd run typecheck` | 0 | Node tsc and renderer vue-tsc passed. This does not typecheck tests excluded by the existing tsconfig files. |
| `git status --short` | 0 | Product/docs/tests untracked; existing staged IDE files present. Warning about access to external Git ignore file; no index changes. |
| `git diff --stat` | 0 | No tracked product diff available. |
| Read-only `Get-Content`, `rg --files`, `rg -n`, `ls` command groups over the materials listed above | 0 for each group except the next row | Inspected source, assignments, requirements, reports, built HTML, tests and installed skill guidance. These are inspection evidence, not runtime checks. Some large tool outputs were truncated; pertinent files/sections were re-read in smaller groups. |
| Group reading output/batch/plan/manager/index/config and ending with `ls graphify-out` | 1 | Earlier reads succeeded; final listing reported the graph directory does not exist. No graph operation ran. |

Read time with the clock tool; used the patch tool only for the two allowed documents. These tool operations do not have shell exit codes.

No build, packaging, audit, fuse-read CLI, GUI or additional targeted test command was run in REV-02. A fresh build was unnecessary for this documentation-only review after successful typecheck/tests and the coordinator's allowed packaging evidence. GUI/network/pack commands are outside this assignment's authorization.

### Independent run versus supplied results

REV-02's own suite has four more skips than the coordinator's supplied outside-sandbox result. The four AT-09 scenarios cannot establish write denial here:
1. TC-10 steps 1–2: explicit unwritable destination.
2. TC-10 step 5: missing destination under an unwritable parent.
3. TC-10 step 6: destination loses permissions after first output.
4. TC-11 step 5: unwritable default source folder.

Their tests probe writability and skip with a reason if the precondition fails; they retain behavior assertions and restore permissions. These are unexecuted behavior checks in this run, not passes. TW-02 reports the same 273/24 sandbox outcome. REV-02 explicitly authorizes relying on the coordinator's outside-sandbox `npm test`: **277 passed, 0 failed, 20 skipped**, plus `npm run typecheck` exit 0 and `npm run pack` exit 0. Those results are supplied evidence, not commands run by this reviewer. The coordinator note predates TW-02 and records the then-expected two old D-11 assertion failures; the final 277/20 result comes from REV-02's later assignment text, not that older note.

The other 20 skips are 8 synthetic EXIF-orientation cases, 6 synthetic irot/EXIF cases, 4 optional iPhone/reference cases in AT-03 and 2 optional iPhone metadata cases in AT-10. Both actual Samsung sample tests and the HEIC/HEIF matrix execute. D-8 permits Samsung samples and preserves the unverified iPhone/irot risk.

### RI-01…RI-09 closure decisions

| ID | Decision | Preserved evidence and limits |
| --- | --- | --- |
| RI-01 | **Closed** | `src/shared/messages.ts` defines Russian strings for all stable failure codes, app/dialog titles and filters. Core/worker/main propagate serializable problems; `ipc.ts` serializes rejected invokes as stable tokens. `useConverter.ts` renders `message(problem)` and `describeIpcError`, never the legacy diagnostic `error/reason`. Unrecognized errors get a Russian fallback. Passing tests assert rejected-path, truncated-image, cancelled and folder code/text. Coordinator smoke confirms the damaged-file row and title in Russian. Legacy English diagnostics intentionally remain internal. Native dialogs and every failure path were not GUI-tested here. |
| RI-02 | **Open, verification gap** | App now uses top-right, one visible toast, max height 35vh with scrolling. Coordinator confirms the bottom actions are clear in its smoke. No 720×520 smoke evidence was supplied; the original closure condition explicitly includes both default and minimum sizes. Keep until both-size evidence exists. Header overlap is separately RI-10. |
| RI-03 | **Closed** | Read `out/renderer/index.html`: `<html lang="ru">`; source also ru. Coordinator independently observed `document.documentElement.lang === 'ru'`. No rebuild claimed. |
| RI-04 | **Closed for this assignment's code + mocked-test criterion** | `commitOutput` falls back for every non-EEXIST link failure to real `copyFile(..., COPYFILE_EXCL)`. EEXIST from link/copy reserves the next name. Eight passing regression tests inject EISDIR/EPERM/ENOTSUP/EXDEV/EINVAL/ENOSYS/EACCES, verify the competing file bytes remain unchanged, actual new bytes, exact listings/temp removal and exclusive-copy arguments; EEXIST separately verifies no fallback copy. Real Windows FAT32/exFAT and Linux vfat are still untested, as REV-02 explicitly permits. This is not a physical-volume certification. |
| RI-05 | **Closed** | HEIC ICC now always tags the PNG intermediate before GIF's sRGB conversion. Passing synthetic decoded-P3 regression uses actual sharp conversion and actual ICC attachment; verifies attachment, absent GIF ICC/EXIF, MAE < 1 against tagged sRGB reference. A positive control requires untagged pixels to differ by MAE > 3, so the former skipped-tag path cannot pass. Only decoding is mocked in this targeted test; real decoding runs separately. |
| RI-06 | **Closed for this assignment's code + test criterion** | `before-quit` prevents quitting, guards repeated quit requests, awaits manager disposal then quits. Disposal blocks starts, requests cancellation, waits up to 5 s, terminates the worker and cleans captured target/root directories. Core also recovers stale matching regular files at next batch start. Passing regression checks absence at batch-start inspection, ordinary/malformed names and directories preserved, source hash unchanged, active temp preserved. Current source paths are excluded. No quit-mid-batch, forced worker crash or timeout runtime test was performed; REV-02 explicitly allows code + tests. Cleanup is best effort on inaccessible destinations. |
| RI-07 | **Closed against its enumerated closure condition** | Passing cancellation tests assert first file completes, two pending files cancel, exact ordered/monotonic progress, final cancelled status, one output and source hashes; pre-aborted batch writes nothing. Direct `validation.ts` tests cover shapes/absolute paths/NUL/length/count/enums/quality/settings/IDs. Eight synthetic HEIF/PNG tests exercise primary association, colr kinds, box variants/truncation/offsets and iCCP compression/CRC/pixels. BatchManager open-folder/crash/disposal paths remain unautomated; the original explicit closure condition required cancel, validation and HEIF helpers, not manager tests. RI-11 demonstrates why that remaining integration coverage matters. |
| RI-08 | **Open** | Linux packaging was outside DEV-04 and is expressly excluded from closure by REV-02. No Linux artifact/launch/TC-18 evidence. Keep original Linux-native-package and target-OS smoke closure condition. |
| RI-09 | **Closed on source plus supplied packaging/smoke evidence** | Builder config contains all five requested fuses with correct booleans. Main installs deny-all request/check permission callbacks before window creation. Coordinator records pack exit 0 and applied fuses, plus packaged CDP smoke showing remote debugging still works. Actual executable fuse read-out and permission-request runtime tests were not run/supplied; this closure relies on successful builder application as authorized by REV-02. Existing system-browser HTTPS behavior is unchanged; tightening its allowlist was not part of the explicit fuse/permission closure condition. |

None of these issues is silently accepted/deferred. RI-04/06 use the specifically authorized verification substitution; RI-08 remains open. RI-02 remains open because its size-specific evidence is incomplete. Reopening a closed item is appropriate if future device/runtime checks contradict this evidence.

### Specification decisions and regression quality

| Criterion | Evidence / verdict |
| --- | --- |
| D-8 / AC-3a / Q-7 / AC-7 | Two local Samsung samples each convert to JPEG and WebP in passing tests; decoded dimensions, fixed pixel MAE, byte-equal ICC via sharp + independent container reader, no EXIF/XMP/GPS, and source SHA-256 unchanged. Test reference uses the same decoder as the product, so it checks conversion against decoded pixels, not independently correct device orientation. Coordinator's prior visual JPEG inspection supports upright Samsung output. Linux/manual comparisons and unavailable iPhone/irot behavior remain unverified. Samples stay local; no EXIF values printed. |
| AC-3 HEIC matrix | All six outputs for HEIC and HEIF rows execute, with signatures/extensions/dimensions/fixed MAE. Missing named inputs use the first discovered local sample. HEIF is the same container under another extension, not independent evidence for a distinct encoding. |
| D-9 | `canConvert` derives eligibility from any non-done row; `startConversion` snapshots only non-done reactive rows and submits that snapshot. Progress/result indexes map back to it, preserving done rows. Cancelled rows are eligible under DEV-04's explicit interpretation. Source inspection/typecheck pass; repeat-click GUI or composable test was not run and is still desirable. Coordinator tested button eligibility, not the repeat itself. |
| D-10 / AC-11 | Recursive walker skips case-insensitive converted directories, while explicit roots are walked. Three passing tests assert nested exclusions at multiple depths and explicit-root inclusion; coordinator smoke confirms old-result omission. |
| D-11 / AC-6 | Default planning caches checks by actual target directory and maps failures by file index; batch settles affected files and continues. Passing blocker-file test checks one error + one success, exact folder problem, preserved blocker/source hashes. Explicit invalid destination still rejects before start. Permission tests skip here; rely on supplied outside-sandbox pass. New result-action interaction is RI-11. |
| D-12 | User acceptance of 12 build-tool audit findings is recorded in approved spec v5. No dependency change or new audit run in this review; no new acceptance claimed. |
| G-4 | AVIF EXIF payload is parsed through the independent TIFF reader; a GPS-bearing AVIF positive control proves that the oracle detects GPS. No removed GPS/Make/Model/DateTimeOriginal/XMP in outputs. |
| G-5 | HEIC/HEIF output rejection asserts the precise unsupported-format exception text, so an arbitrary unrelated rejection cannot satisfy it. |
| G-6 | Animation requires `metadata.loop === 0` for fixtures and converted outputs; absence cannot default to success. |

No new vacuous-pass defect was found in the reviewed TW-02 regressions. Mocking is limited where real HEVC generation or filesystem error injection is needed; observable filesystem/pixel/metadata effects are asserted. Remaining coverage boundaries are stated above rather than inferred as passes.

## Issues and decisions

### RI-10 (new, minor): result toast covers the header Add files action

Source: coordinator DEV-04 check, UI smoke paragraph; corroborated by current top-right App layout and 15-second summary duration. The move resolves the original default-size bottom obstruction but places the toast over «Добавить файлы». Record under a new ID rather than hiding this regression inside RI-02. Closure: toast placement/layout keeps header and bottom actions unobstructed at both 1000×720 and 720×520, with screenshot/click evidence. No new GUI observation claimed.

### RI-11 (new, minor): D-11 mixed success offers the failed first output path

Code-level finding, not a GUI reproduction. Use the existing passing TC-11 step 4 setup: S1/converted is a regular blocker file; S2/converted receives a successful result. `planBatch` keeps both roots in input order; `convertBatch` returns them unchanged despite `folderErrors`. `useConverter.ts:218` selects `result.outputRoots[0]` for both result actions. `BatchManager.start:47` puts even the failed root into its allowlist; `ipc.ts:107` calls `shell.openPath` without checking that it is a directory. The offered action therefore targets the blocker file (which can launch its associated application) or an inaccessible/missing folder, rather than the available S2 results.

This violates the expected ability to open results after a partially successful batch and is newly reachable through D-11's per-file continuation. Closure: derive/select an output root with successful results, do not offer invalid/failed destinations as results, and validate directory type before invoking shell. Test the mixed S1-failed/S2-success case across the result action/main handler; existing core assertions do not cover it.

### Remaining limitations and handoff

The coordinator should assign RI-10/11 fixes and RI-02's two-size UI check; Linux RI-08 remains a separate packaging task. No user decision is necessary to implement these fixes within spec v5. No blocker prevented this bounded review/report. Environment restrictions prevent physical-volume, GUI, packaged-fuse read-out, shutdown/crash, and Linux checks here. A clean suite and this report do not constitute full MVP acceptance or target-OS certification.

