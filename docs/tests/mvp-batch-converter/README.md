# Test design: mvp-batch-converter

- Specification / version: docs/specs/mvp-batch-converter.md / v3 (approved 2026-12-07)
- Author: test-analyst (TA-01)
- Status: designed before product code exists (TA-01); automated part implemented by TW-01 and
  executed on Windows only by TA-02 (`docs/changelog/test-analyst/2026-12-07_184500_TA-02-run-and-assess.md`).
  Linux has not been run. Manual cases are not run unless a report says otherwise.

## Contents

- Test cases: [TC-01](TC-01.md) ... [TC-19](TC-19.md) (one case per file, template `docs/sdd/testcase-template.md`).
- Automated test requirements for test-writer: [AT-01](AT-01.md) ... [AT-11](AT-11.md)
  (template `docs/sdd/autotest-task-template.md`). AT-01 is infrastructure, fixtures and
  testability prerequisites TP-1...TP-4 for the conversion core.
- Fixture specification: [fixtures.md](fixtures.md).
- Open questions OQ-1...OQ-14 are listed in the TA-01 report
  (`docs/changelog/test-analyst/2026-12-07_170000_TA-01-test-design.md`). Assertions marked
  "provisional" depend on them.

## Case index

| Case | Scenario | Type | Execution | OS |
| --- | --- | --- | --- | --- |
| TC-01 | JPG to WebP, naming, browser check | positive | automated + manual | both |
| TC-02 | Format matrix 8 inputs x 6 outputs, alpha | positive | automated | both |
| TC-03 | iPhone HEIC with EXIF orientation / `irot` to JPEG, WebP | positive / boundary | automated + manual | both |
| TC-04 | Quality affects size; range boundaries | positive / boundary | automated + manual | both |
| TC-05 | Corrupted and unsupported files in a batch | error / boundary | automated + manual | both |
| TC-06 | Per-file status and progress notifications | positive | automated | both |
| TC-07 | Sources never modified | positive / regression | automated | both |
| TC-08 | Name collisions `name (N).ext` | boundary | automated | both (OS-specific step 6) |
| TC-09 | Recursive folders, unsupported files skipped | positive / boundary | automated + manual | both |
| TC-10 | Unwritable destination blocks start | error | automated + manual | both |
| TC-11 | Default `converted` folder (Q-6) | positive / boundary | automated + manual | both |
| TC-12 | Metadata policy (Q-7) | positive / boundary | automated | both |
| TC-13 | Animation GIF <-> WebP, first frame otherwise (Q-8) | positive / boundary | automated + manual | both |
| TC-14 | Drag-and-drop 20+ files | positive / boundary | manual | both |
| TC-15 | File dialog, list editing, open result folder | positive | manual | both |
| TC-16 | Output folder chosen and remembered | positive / boundary | manual + automated support | both |
| TC-17 | UI responsive with 50+ files, progress | positive / boundary | manual | both |
| TC-18 | Windows and Linux builds, end-to-end smoke | positive / regression | manual | Windows artifacts on Windows, Linux artifacts on Linux |
| TC-19 | Offline operation | positive | manual (+ optional static check) | both |

## Traceability: AC -> test cases -> automated requirements

| AC / item | Test cases | Automated requirements | Manual part |
| --- | --- | --- | --- |
| AC-1 Drag-and-drop 20+ files | TC-14, TC-15 | - (not automatable in Node) | TC-14 on Windows and Linux |
| AC-2 JPG -> WebP, browser, name | TC-01, TC-15 | AT-02 | TC-01 step 6 |
| AC-3 All format pairs | TC-02, TC-13 | AT-02, AT-11 | - |
| AC-3a iPhone HEIC with orientation | TC-03, TC-12, TC-18 | AT-03, AT-10 | TC-03 step 7 on both OS, TC-18 step 5 |
| AC-4 Quality affects size | TC-04, TC-18 | AT-04 | TC-04 steps 6-7 |
| AC-5 Chosen folder used and remembered | TC-16, TC-11, TC-10 | AT-09 (support only) | TC-16 |
| AC-6 Corrupted file marked, others converted | TC-05, TC-06 | AT-05, AT-03 (damaged HEIC containers) | TC-05 step 7 |
| AC-7 Sources unchanged (hash) | TC-07, TC-05 step 6 | AT-06 | - |
| AC-8 UI not frozen, progress visible (50+) | TC-17, TC-06 | AT-05 items 6-7 (core progress only) | TC-17 on both OS |
| AC-9 Windows and Linux builds | TC-18 | - | TC-18 |
| AC-10 `name (N).ext`, existing unchanged | TC-08, TC-07 step 2 | AT-07 | - |
| AC-11 Recursive folders, unsupported skipped | TC-09 | AT-08 | TC-09 step 8 |
| Error case: unwritable destination | TC-10 | AT-09 | TC-10 step 7 |
| Q-6 Default output folder | TC-11 | AT-09 | TC-11 step 6 |
| Q-7 Metadata policy | TC-12 | AT-10 | - |
| Q-8 Animation | TC-13 | AT-11 | TC-13 step 6 |
| D-5 / Q-9 Excluded outputs and inputs (HEIC out, BMP, ICO) | TC-02, TC-05, TC-09 | AT-02 item 5, AT-03 item 5, AT-05, AT-08 | - |
| Constraint: offline | TC-19 | AT-01 TP-4 (optional) | TC-19 |
| Infrastructure | all automated cases | AT-01 | - |

## Implementation: automated requirements -> test files (TW-01, checked by TA-02)

| AT | Test file | Extra tests beyond the AT (mapping added by TA-02) |
| --- | --- | --- |
| AT-01 | `tests/unit/at01-infrastructure.test.ts` (+ `tests/helpers/**`, `tests/setup.ts`, `vitest.config.ts`) | - |
| AT-02 | `tests/integration/at02-formats.test.ts` | - |
| AT-03 | `tests/integration/at03-heic.test.ts` | damaged HEIC containers -> error (TC-05, AC-6); AVIF not routed to the HEIC decoder (TC-03 support) |
| AT-04 | `tests/integration/at04-quality.test.ts` | - |
| AT-05 | `tests/integration/at05-errors-progress.test.ts` | - |
| AT-06 | `tests/integration/at06-immutability.test.ts` | - |
| AT-07 | `tests/integration/at07-collisions.test.ts` | concurrency 16 run in addition to 1 and default (TP-3) |
| AT-08 | `tests/integration/at08-expand.test.ts` | same file twice with different case on Windows -> listed once (TC-09 step 6, AC-11) |
| AT-09 | `tests/integration/at09-output-folder.test.ts` | `.json` file path as settings location; six corrupted-storage variants (TC-16 step 7) |
| AT-10 | `tests/integration/at10-metadata.test.ts` | - |
| AT-11 | `tests/integration/at11-animation.test.ts` | - |

Fixture substitutions accepted by TA-02 (expected results unchanged): `meta/adobergb.png` is generated
with a Display P3 profile (allowed by fixtures.md); on Windows the TC-09 step 5 loop is a directory
junction when symlink creation is not permitted; the TC-09 `.hidden` entry is a dot-prefixed folder
without the Windows hidden attribute (TC-09 Windows variant not exercised).

Reverse check: every AT points to cases (AT-01 -> fixtures/all; AT-02 -> TC-01, TC-02; AT-03 -> TC-03;
AT-04 -> TC-04; AT-05 -> TC-05, TC-06; AT-06 -> TC-07; AT-07 -> TC-08; AT-08 -> TC-09;
AT-09 -> TC-10, TC-11, TC-16; AT-10 -> TC-12; AT-11 -> TC-13).
