# DOC-05: Documentation for automatic releases on master

- Agent: documenter (codex)
- Time: 2026-12-08T09:37:45+07:00
- Specification: `docs/specs/release-v1.md`, version 2, approved 2026-12-08
- Assignment: DOC-05; synchronize the English, Russian and German README CI/release instructions with DEV-07, update the Russian packaging architecture and documentation index, and check relative links. Only these five documents and this report may be written; no deletions, installs, network, builds, GUI or Git writes.
- Status: complete for the assigned documentation scope; not human acceptance
- Dependency: `docs/changelog/developer/2026-12-08_140000_DEV-07-auto-release.md`, read alongside the actual workflows, scripts and package scripts.
- Report filename: retained exactly as assigned; the Time above is the actual writing time, not the filename's scheduled time.

## Changes

- `README.md`, `README.ru.md`, `README.de.md`: replaced manual tag release instructions with development on `dev`, version bumps in `package.json` and both root lockfile version fields, and merge into `master` via PR or merge plus push. Documented CI push/PR branches, the new `scripts/release-version.mjs` / `npm run release:version`, invalid-version failure, existing-tag skip with job summary, automatic tag creation, and the instruction against manually pushing release tags. Preserved the four release files plus checksums, first-release-pending notices and matching section structure.
- `docs/architecture/components/packaging-build.md`: updated the script table and specification version; documented `decide` outputs and tag lookup, conditional `build`, dependent `release`, tag creation on the pushed commit, and workflow concurrency. Existing build and manual Linux validation limitations remain explicit.
- `docs/README.md`: changed the release specification description to v2 and automatic release on push to `master`; its existing links needed no path changes.
- This report is the only created file. No other files were modified by this executor. Pre-existing workflow, specification, package and script changes were left in place.

## Checks and criteria

| Criterion | Evidence |
| --- | --- |
| AC-1: three READMEs with matching structure and language selectors | Read all three files and inspected headings using `rg`. Each retains one H1, four H2 sections (installation, source build, CI/releases, license), and five H3 source-build subsections in the same order. Language selectors remain at the top. Release paragraphs convey the same behavior in EN/RU/DE. |
| AC-1: commands correspond to package scripts | Read `package.json` and compared the documented `dev`, `typecheck`, `test`, `build`, `pack`, `dist:win`, `dist:linux`, `release:version` and `verify:package` commands with its script keys. These commands were inspected, not executed. |
| AC-1: relative links | Read-only PowerShell checker passed: 87 relative Markdown links across all five modified documents resolve to existing paths; no external links were requested. |
| R-6 / R-8 | All three README release sections and the architecture now identify push to `master` as the trigger, package version as the source, automatic tag creation, existing-tag skip and invalid-version failure. They explicitly say manual tag pushes do not release anything. Compared with `release.yml` and `release-version.mjs`. |
| R-7 | All three READMEs retain setup.exe, portable.exe, AppImage and deb plus `SHA256SUMS.txt`; architecture describes the two build platforms and publication dependency. Compared with workflow file patterns and `verify-package.mjs`. |
| R-9 | All three READMEs and architecture now describe CI on push to `dev`/`master` and PR to `master`, matching `ci.yml`. |
| Obsolete instructions removed from assigned documents | Targeted `rg` search for old script/command names, manual tag commands and the old tag trigger pattern returned no matches (exit 1, expected). |
| Whitespace | Scoped `git diff --check` exited 0; Git emitted only LF-to-CRLF conversion warnings. |

All shell commands ran in the repository root. Read-only inspection commands and their actual results:

| Invocation / commands | Exit code and result |
| --- | --- |
| `Get-Content CLAUDE.md; if (Test-Path AGENTS.md) { Get-Content AGENTS.md }; if (Test-Path docs/sdd/README.md) { Get-Content docs/sdd/README.md }` | 0; root/workflow rules read; no root AGENTS.md output. Initial default decoding garbled some non-ASCII text; subsequent reads used UTF8. |
| `Get-Content -Encoding UTF8 .claude/agents/documenter.md; Get-Content -Encoding UTF8 docs/tasks/documenter/DOC-05.md` | 0; role body and assignment read. Frontmatter was not applied. |
| UTF8 `Get-Content` of `docs/specs/release-v1.md`, DEV-07 report, `docs/sdd/report-template.md`, flags and reviewer issues; `git status --short` | 0; requirements, dependency, template, existing limitations and initial working tree read. Git warned that its global ignore file was inaccessible. |
| UTF8 `Get-Content .github/workflows/*.yml`, `scripts/*.mjs`, `package.json` | 0; actual workflows and helpers read. |
| UTF8 `Get-Content` of all five assigned documents | 0; existing documentation read. |
| UTF8 `Get-Content` of `ci.yml`, `release.yml`, `release-version.mjs`, `verify-package.mjs`, `package.json` | 0; repeated focused read after combined output truncation. |
| UTF8 `Get-Content` of flags/issues; README EN/RU tails with `Select-Object -Skip 163`; `git status --short` | 0; focused repeat of truncated material and baseline status. Same global-ignore warning. |
| `rg -n` heading/release-location search over the three READMEs and packaging guide; UTF8 EN/RU README reads with `Select-Object -First 164` / `-First 166` | 0; located stale release sections and read earlier README content. Exact regex reproduced below. |
| Inline read-only PowerShell link checker (reproduced below) | 0; 87 targets checked, all exist. |
| `git diff --check; git diff --stat; git diff -- README.md README.ru.md README.de.md docs/README.md docs/architecture/components/packaging-build.md`; `rg -n` heading/command search over READMEs/packaging guide | 0 overall; reviewed scoped changes, heading/command output and pending-release notices. Whole-tree stat also showed pre-existing changes; those are not DOC-05 edits. Exact regex below. |
| Scoped `git diff --check` followed by obsolete-reference `rg -n` over the five modified documents | 1 overall because the final `rg` found no obsolete references, as expected. Exact regex below. |
| `git diff --check -- README.md README.ru.md README.de.md docs/README.md docs/architecture/components/packaging-build.md` (standalone repeat) | 0; no whitespace errors. |
| `git status --short; Get-Content -Encoding UTF8 docs/changelog/documenter/2026-12-08_143000_DOC-05-auto-release-docs.md` with `Select-Object -First 10` | 0; confirmed the five intended document edits and new report alongside unchanged pre-existing work. Same global-ignore warning. |

The three `rg` expressions above, in invocation order, were:

```text
^##|^###|ci.yml|check-release|git tag|git push|release.yml
^#{1,3} |npm (run|test|ci)|release-version|v\*|git tag|git push|v1.0.0
check-release-version|check:release-version|git tag|git push origin|v\*\.\*\.\*
```

The read-only link checker actually run was:

```powershell
$files = @('README.md', 'README.ru.md', 'README.de.md', 'docs/architecture/components/packaging-build.md', 'docs/README.md')
$count = 0
$missing = @()
foreach ($file in $files) {
  $content = Get-Content -Raw -Encoding UTF8 $file
  foreach ($match in [regex]::Matches($content, '\[[^\]]*\]\(([^)]+)\)')) {
    $target = $match.Groups[1].Value
    if ($target -match '^[a-zA-Z][a-zA-Z0-9+.-]*:' -or $target.StartsWith('#')) { continue }
    $path = [uri]::UnescapeDataString(($target -split '#', 2)[0])
    $resolved = Join-Path (Split-Path (Join-Path $PWD $file)) $path
    $count++
    if (-not (Test-Path -LiteralPath $resolved)) { $missing += "${file}: $target" }
  }
}
"Checked $count relative links across $($files.Count) changed documents."
if ($missing.Count) { $missing; exit 1 }
'PASS: all relative link targets exist.'
```

The checker verifies local target existence, not external URLs or heading fragments (none were present in these checked relative links). No application tests, helper execution, builds, GitHub runs or Linux manual checks were performed: DOC-05 permits documentation inspection and a read-only link check only. DEV-07's reported test/build outcomes are not claimed as DOC-05 checks.

## Issues and decisions

- No blocker to the assigned documentation work. No flag or review issue was closed; those files are outside the write allowlist.
- Serialization limitation: DEV-07 states that `release-master` with `cancel-in-progress: false` preserves an active run but only one pending run; a newer pending run can replace an older one. Documentation describes this actual implementation rather than guaranteeing processing of every push. GitHub behavior was not independently exercised (network prohibited).
- First v1.0.0 publication, successful GitHub runs, Linux package validation and installed Linux JPEG-to-WebP conversion remain pending. Existing FL-01/RI-08 and other manual checks remain open.
- DEV-07 records an unexplained initial `npm test` failure followed by two successful reruns; DOC-05 neither investigated it nor converted it into a fresh passing check.
- Existing RI-12/RI-13 entries were read and left unchanged; closing them belongs to their assigned verification owners. Human acceptance is not recorded by this report.
