# DEV-05: Toast placement and successful result roots

- Agent: developer (codex)
- Time: 2026-12-07T18:44:02+07:00
- Specification: `docs/specs/mvp-batch-converter.md`, version 5, approved 2026-12-07.
- Assignment: DEV-05, fix RI-10 and RI-11 and support RI-02 verification: move the single visible toast away from header and bottom actions, expose only roots with successful outputs in first-success order, validate directories before opening, and add the mixed-root regression test. GUI verification is reserved for the coordinator.
- Status: complete for assigned implementation and automated checks; not human acceptance.

## Changes

- `src/renderer/src/App.vue`: positions the one visible toast at top center with a 64px top offset, retaining its 35vh height limit and scrolling.
- `src/core/batch.ts` and `src/shared/conversion.ts`: completed and cancelled batch results now contain distinct roots in first-success order; rejected batches have no successful roots. Planned roots remain available for validation and cleanup.
- `src/main/batch-manager.ts`: allows opening roots only after a file succeeds and retains success order if the worker fails. `src/main/ipc.ts` checks with `stat` that an allowed target exists and is a directory before invoking the shell; failure returns the existing Russian `open-folder-failed` message from `src/shared/messages.ts`.
- `tests/integration/review-result-root.test.ts`: creates the TC-11 step 4 blocker-file scenario and checks that only S2's successful root is returned. Existing tests were not modified. The directory check is inline in the IPC handler, not a pure function; no separate pure-function test applies.

## Checks and criteria

All shell commands ran in `<home>\OpenideProjects\image-converter` with PowerShell. `npm.cmd` uses the installed npm executable without changing PowerShell execution policy. The build writes its normal output and tests use temporary fixtures.

| Criterion | Evidence and limitations |
| --- | --- |
| RI-10 / RI-02 | Toast placement and bounds changed in `App.vue`; renderer typecheck and build passed. No GUI was launched, as prohibited by the assignment. Screenshots and click verification at 1000×720 and 720×520, including mixed/error summaries, remain for the coordinator. |
| RI-11 | Core tracks successful roots on settlement; the renderer already selects the first returned root and hides/disables actions when none exists. The manager tracks successful roots, including worker failure, and IPC checks the directory before opening. The new S1-blocked/S2-success regression passed as part of the full suite. Direct IPC and renderer UI interactions were not exercised. |

| Command actually run | Exit | Result |
| --- | --- | --- |
| `npm.cmd run typecheck` | 0 | Node TypeScript and renderer vue-tsc passed. |
| `npm.cmd run build` | 0 | Main, worker, preload and renderer built. |
| `npm.cmd test` | 0 | 18 files passed; 274 tests passed, 24 skipped; 74.02 seconds. Skips are not passes. |
| Initial grouped `Get-Content` of rules, optional AGENTS/README, role and assignment | 0 | Read executor instructions and boundaries. |
| Grouped `Get-Content` of specification, issue list, REV-02, DEV-04, template and Vue skill | 0 | Read referenced materials; output was truncated and relevant material was re-read. |
| Initial grouped Vue references and source inspection | 1 | PowerShell rejected brace syntax before execution; no reads in that command ran. |
| Corrected grouped Vue references, search and source/test inspection | 0 | Read required Vue references and relevant code; output was truncated. |
| Grouped batch, plan, IPC, manager and renderer reads and vue-sonner declaration search | 1 | Source reads succeeded; search used a nonexistent `dist` directory. |
| Sonner wrapper, shared types, declaration search and REV-02 read | 0 | Confirmed supported offset properties and reviewed findings. |

Patch operations created/modified only the files listed above and this report. Time was read from the clock tool. No separate targeted test was run because the full suite included the new test. No GUI, packaging, network, install, Git write, delegation, or HEIC EXIF output was performed.

## Issues and decisions

RI-10 and RI-02 remain subject to the coordinator's required two-size visual and click verification. RI-11's IPC directory check and the UI actions have source and build evidence but no direct runtime integration test in this assignment. The suite's 24 skips include environment/fixture-dependent cases and are not represented as successful checks. No blocker prevented the assigned work; no reviewer issue was closed or human acceptance claimed.
