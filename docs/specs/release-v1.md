# release-v1: Релиз 1.0.0 через GitHub Actions и трёхъязычный README

- Version: 2
- Status: approved
- Requirements approval: present
- Confirmation: v2 — 2026-12-08, ответы пользователя на вопросы об авторелизе (R-6…R-9: «From package.json», «Windows + Linux», «No, only master», «dev and PRs to master»); v1 — «Approve»
- Approved version: 2
- Human acceptance of the result: absent

## Goal and behavior

Подготовить проект к публичному релизу на GitHub: исходники в публичном репозитории,
сборка и публикация установочных файлов через GitHub Actions, README на трёх языках.

Решения пользователя (2026-12-08, ответы в чате):

- релиз — через GitHub CI (GitHub Actions) и GitHub Releases, **не** GitHub Pages
  («релиз через github ci. не pages»);
- README — три файла: `README.md` (английский), `README.ru.md`, `README.de.md`;
- первая версия — **1.0.0**;
- репозиторий на GitHub пользователь создаёт сам и сообщает адрес перед первым push.

Сценарии:

1. **Проверка изменений (CI).** При push в `dev` и `master` и при pull request в `master`
   GitHub Actions запускает `npm ci`, `npm run typecheck` и `npm test` на Windows и Linux
   (ubuntu) (R-9).
2. **Авторелиз при push в `master`** (R-6…R-8; ручные теги релиз больше не запускают).
   Разработка идёт в ветке `dev`; перед слиянием в `master` пользователь поднимает
   `version` в `package.json`. Workflow:
   - читает `version` из `package.json`; если это не `X.Y.Z` — падает;
   - если тег `v<version>` уже существует — релиза нет (только сообщение в логе), чтобы
     повторные push без смены версии ничего не публиковали;
   - иначе собирает и публикует релиз и создаёт тег `v<version>` на этом коммите;
   - запуски для `master` выполняются строго по очереди (без отмены), поэтому два быстрых
     push с одной версией не создадут два релиза;
   - на `windows-latest`: `npm ci`, проверки, `npm run dist:win` → установщик NSIS и
     portable `.exe`;
   - на `ubuntu-latest`: `npm ci`, проверки, `npm run dist:linux` → `.AppImage` и `.deb`
     (собирается на Linux, поэтому в пакет попадают Linux-бинарники `sharp` — закрывает
     проблему RI-08 / FL-01 в части сборки);
   - проверяет, что в Linux-пакете есть `@img/sharp-linux-x64`, а в Windows-пакете —
     `@img/sharp-win32-x64`;
   - публикует GitHub Release с именем тега, автоматическими заметками о выпуске, четырьмя
     файлами и `SHA256SUMS.txt`.
3. **README.** Английский `README.md` открывается на GitHub по умолчанию; во всех трёх
   файлах вверху — переключатель языка; содержание одинаковое: описание, форматы, установка
   из Releases (включая предупреждение SmartScreen для неподписанных файлов), сборка из
   исходников, CI/релиз (как выпустить версию), лицензия.

## Scope

- Included:
  - `.github/workflows/ci.yml` и `.github/workflows/release.yml`;
  - версия `1.0.0` в `package.json`, поле `repository` (после того как известен адрес);
  - `README.md` (EN), `README.ru.md`, `README.de.md`;
  - обновление документации сборки (`docs/architecture/components/packaging-build.md`).
- Excluded:
  - GitHub Pages и сайт проекта;
  - подпись кода (Windows/Linux), автообновление, macOS;
  - создание репозитория, первый коммит, push и создание тега — это делает пользователь
    или координатор **только по явному разрешению пользователя**.
- Constraints:
  - только `GITHUB_TOKEN`, никаких секретов в репозитории; права `contents: write` только у
    задания публикации релиза, остальным — `contents: read`;
  - сборка не использует сеть, кроме `npm ci` и загрузок electron-builder;
  - HEIC-снимки пользователя в CI отсутствуют — соответствующие тесты пропускаются с
    причиной (как локально без снимков).

## Acceptance criteria

| ID | Verifiable condition | Check |
| --- | --- | --- |
| AC-1 | `README.md`, `README.ru.md`, `README.de.md` существуют, имеют одинаковую структуру разделов и переключатель языка; все команды существуют в `package.json`; все относительные ссылки рабочие | Проверка ссылок + сверка разделов (reviewer) |
| AC-2 | `ci.yml`: на push в `dev`/`master` и PR в `master` — `npm ci`, `typecheck`, `test` на windows-latest и ubuntu-latest | Синтаксис YAML локально; первый зелёный прогон на GitHub после push |
| AC-3 | `release.yml`: на push в `master` с новой версией собираются 4 файла (setup.exe, portable.exe, AppImage, deb), создаётся тег `v<version>` и публикуется GitHub Release вместе с `SHA256SUMS.txt`; ручной push тега релиз не запускает | Первый релиз `v1.0.0` на GitHub |
| AC-4 | Если тег `v<version>` уже есть — сборка и публикация пропускаются; версия не `X.Y.Z` — workflow падает до сборки; параллельные запуски для `master` идут по очереди | Чтение workflow + локальная проверка скрипта сравнения |
| AC-5 | Linux-пакет содержит `sharp-linux-x64`, Windows-пакет — `sharp-win32-x64`; иначе workflow падает | Шаг проверки в workflow; лог первого релиза |
| AC-6 | В workflow нет секретов, кроме `GITHUB_TOKEN`; права минимальные; сторонние actions закреплены на версии | Ревью |
| AC-7 | `package.json` версии `1.0.0`; локальные `typecheck`, `test`, `dist:win` проходят | Повторный прогон координатором |
| AC-8 | Установка из Releases на Linux (AppImage или deb) запускает приложение и конвертирует JPEG → WebP | Ручная проверка пользователя (закрывает остаток FL-01) |

## Decisions and questions

Решения:

- **R-1.** Публикация через `softprops/action-gh-release` с `GITHUB_TOKEN`, electron-builder
  вызывается с `--publish never` — так workflow не зависит от названия репозитория.
- **R-2.** Сторонние actions закрепляются на мажорных версиях (`actions/checkout@v4` и т.п.).
- **R-3.** Node.js в CI — 24.x (та же ветка, что локально).

- **R-4 (Q-1, решение пользователя 2026-12-08: «Everything except .idea»).** `.idea/` и
  `*.iml` исключаются из git; `docs/`, `CLAUDE.md`, `.claude/` публикуются, имя пользователя
  Windows в путях отчётов и на скриншотах заменяется на `<home>` / скрывается.
- **R-5 (Q-2, решение пользователя 2026-12-08: «master»).** Основная ветка — `master`.
- **R-6 (v2, решение пользователя 2026-12-08: «From package.json»).** Релиз — при push в
  `master`, если тега `v<version>` ещё нет; версия берётся из `package.json`.
- **R-7 (v2, «Windows + Linux»).** Состав релиза не меняется: setup.exe, portable.exe,
  AppImage, deb, `SHA256SUMS.txt`.
- **R-8 (v2, «No, only master»).** Push тега вручную релиз не запускает.
- **R-9 (v2, «dev and PRs to master»).** CI — на push в `dev` и `master` и на PR в `master`.

Закрытые вопросы:

- **Q-1. Что публикуется в открытый репозиторий.** Сейчас в рабочей папке, кроме кода:
  `.idea/` и `image-converter.iml` (уже добавлены в git вашей IDE), `CLAUDE.md`, `.claude/`
  (роли агентов), `docs/` (спецификации, задания, отчёты агентов). В отчётах координатора
  есть скриншоты и пути вида `C:\Users\<имя пользователя Windows>\…`.
  Предложение: `.idea/` и `*.iml` исключить; `docs/`, `CLAUDE.md`, `.claude/` оставить, но
  пути с именем пользователя в отчётах заменить на `<home>`.
- **Q-2. Основная ветка.** Сейчас `master` без коммитов. Предложение: `main`.

## Execution

| Задание | Роль · исполнитель | Результат |
| --- | --- | --- |
| DEV-06 | developer · Claude opus (heavy) | `ci.yml`, `release.yml`, `scripts/check-release-version.mjs`, `scripts/verify-package.mjs`, версия 1.0.0 — [отчёт](../changelog/developer/2026-12-08_100000_DEV-06-ci-release.md) |
| DOC-03 | documenter · Codex gpt-6.1-sol | README EN/RU/DE, замена путей `<home>`, флаги — [отчёт](../changelog/documenter/2026-12-08_110000_DOC-03-readme-i18n.md) |
| REV-05 | reviewer · Claude opus | 0 серьёзных, 3 мелких (RI-08, RI-12, RI-13) — [отчёт](../changelog/reviewer/2026-12-08_120000_REV-05-release.md) |

Осталось: RI-12 (поле `repository`/`homepage` после получения адреса репозитория),
закрытие RI-13 ревьюером (координатор убрал имя пользователя из `REV-05.md` и отчёта DOC-03
2026-12-08), первый коммит и push, первый прогон CI, тег `v1.0.0` и релиз — только с
разрешения пользователя; AC-8 — ручная проверка пользователя на Linux.

## Acceptance and history

- 2026-12-08 — v1 создана как черновик по запросу пользователя и его ответам в чате.
  Перед этим пользователь сообщил: «я проверил сборку. все ок» (2026-12-07/08) —
  записано как результат ручной проверки сборки; формальная приёмка пакета
  mvp-batch-converter (FL-05) подтверждается отдельно.
- 2026-12-08 — v1 утверждена пользователем («Approve»), Q-1 → R-4, Q-2 → R-5.
- 2026-12-08 — v2: авторелиз при push в `master` по версии из `package.json` (R-6…R-9), утверждена ответами пользователя.
- 2026-12-08 — первые прогоны на GitHub: CI на `master` зелёный (Windows, Ubuntu); релиз по тегу
  `v1.0.0` (старый workflow v1) упал на тесте RI-15, ничего не опубликовано. Решение
  пользователя по RI-16 — удалить тег `v1.0.0` и выпустить 1.0.0 авторелизом
  ([заметка](../changelog/coordinator/2026-12-08_170000_github-first-runs.md)).
