# DOC-03: Trilingual README, release documentation, publication clean-up

- Agent: documenter
- Role: .claude/agents/documenter.md
- Executor: codex
- Model / effort: gpt-6.1-sol / medium
- Routing basis: fixed (documenter is always Codex gpt-6.1-sol / medium); OpenAI use allowed by the user on 2026-12-07
- Specification: docs/specs/release-v1.md, version 1, approved 2026-12-08
- Criteria: AC-1; decision R-4 (username in paths → `<home>`); flags/summary up to date
- Human-document language: Russian (for docs/ files); README files in their own languages as specified below
- Status: pending
- Dependencies: DEV-06 (report docs/changelog/developer/2026-12-08_100000_DEV-06-ci-release.md)
- Permanent report: docs/changelog/documenter/2026-12-08_110000_DOC-03-readme-i18n.md

## Assignment and completion

Read: `CLAUDE.md`, `docs/specs/release-v1.md`, the DEV-06 report, `.github/workflows/*.yml`,
`scripts/*.mjs`, `package.json`, `electron-builder.yml`, the current `README.md` (Russian,
from DOC-02), `docs/changelog/flags.md`, `docs/specs/mvp-batch-converter.md` (acceptance line).

1. **README in three languages** (AC-1):
   - `README.md` — **English** (the default on GitHub), `README.ru.md` — Russian (based on the
     current README), `README.de.md` — German. Same section structure and content in all three.
   - At the top of each: a language switcher line, e.g. `English | [Русский](README.ru.md) |
     [Deutsch](README.de.md)` (current language not linked).
   - Sections: description and formats; **Installation** from GitHub Releases (which file to
     pick on Windows/Linux, unsigned → SmartScreen note, AppImage `chmod +x`, deb via
     `sudo apt install ./….deb`, `SHA256SUMS.txt` verification); **Building from source**
     (keep everything verified from the current README; Linux build must run on Linux);
     **CI and releases** (what `ci.yml` runs; how to cut a release: set `version` in
     `package.json` (+ lock root fields), commit, `git tag vX.Y.Z`, `git push origin vX.Y.Z`;
     the version check; what the release contains); **License** (MIT, IvanDuvanOFF).
   - Do not claim a CI run or a release that has not happened yet; state that the first
     release (v1.0.0) is pending. Use artefact names exactly as configured.
   - Keep German and English natural and technically precise; no machine-translation artefacts.
2. **Publication clean-up (R-4)**: in every file under `docs/` replace the Windows user path
   prefix `<home>` / `<home>` / `<home>` (any slash style, also inside
   longer paths) with `<home>`; replace any other standalone occurrence of the username
   `<home>` in paths the same way. Do not change meaning otherwise. Do not touch images (the
   coordinator already pixelated them). Report the number of replacements per file.
3. **Docs**: update `docs/architecture/components/packaging-build.md` (CI/release section,
   artefact names, verification scripts); `docs/README.md` links (README languages, new spec);
   `docs/changelog/flags.md`: close FL-05 (acceptance given 2026-12-08, «Yes, I accept», see
   `docs/specs/mvp-batch-converter.md`) after preserving the decision; update FL-01 (Linux build
   now planned in CI on ubuntu-latest; still unverified until the first release and a manual
   Linux run, AC-8 of release-v1).

Completion: all relative links in the three READMEs and changed docs resolve (check with a
read-only script); `rg -n "<home>" docs` returns nothing; the report lists files and counts.

## Boundaries

- Read: whole repository (do not print EXIF data of `tests/fixtures/heic/*`).
- Modify: `README.md`, `docs/**/*.md` (text only; not images, not `docs/specs/**` status
  lines, not `docs/tasks/**` except the path replacement in item 2).
- Create: `README.ru.md`, `README.de.md`, the report file.
- Delete: nothing.
- Do not touch: `src/**`, `tests/**`, `.github/**`, `scripts/**`, `package*.json`, configs,
  `LICENSE`, `CLAUDE.md`, `.claude/`, images.
- Commands: read-only viewing commands (`Get-Content`, `rg`, `ls`, `git status`, `git diff`)
  and a read-only link-check script (no writes).
- Prohibited: installs; network; builds; GUI; git writes.
- Nested delegation: subagents do not launch other subagents.

## Handoff

Save a separate self-contained report in English using docs/sdd/report-template.md at the path
in "Permanent report". Final message: status, created/changed files, report path.
