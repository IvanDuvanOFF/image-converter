# Coordinator: first GitHub Actions runs and the stale v1.0.0 tag (RI-16)

- Date: 2026-12-08
- Source: public pages `https://github.com/IvanDuvanOFF/image-converter/actions`, run
  `47970435098`, and `/releases`, read without signing in (logs need sign-in; annotations are public).
- Commit `0eb6a68` (first commit, pushed by the user) contains the **v1 (tag-triggered)** workflows.

| Run | Trigger | Result | Notes |
| --- | --- | --- | --- |
| CI #1 | push `master` | success (2m 35s) | typecheck + tests on windows-latest and ubuntu-latest → first evidence for AC-2 on GitHub |
| Release #1 | push tag `v1.0.0` | failure (3m 1s) | `Build linux`: `tests/integration/at09-output-folder.test.ts:187` TC-11 step 3 — `outputRoots` order (exactly RI-15, fixed by DEV-08); `Build win` cancelled by fail-fast; `Publish GitHub Release` not run |

- Releases page: "There aren't any releases here" — nothing was published.
- Warnings: `actions/checkout@v4`, `actions/setup-node@v4` target the deprecated Node.js 20 runtime
  and are forced to Node 24 — not an error; follow-up candidate (bump action majors).
- Local tag: `v1.0.0` → `0eb6a68`.

## RI-16 decision (user, 2026-12-08)

User chose «Delete the tag»: delete `v1.0.0` locally and on `origin` (the user runs the commands),
then merge `dev` → `master`; the auto-release (v2 workflow) will publish `v1.0.0` and recreate the
tag on the release commit. No version change; the specification stays at v2.
