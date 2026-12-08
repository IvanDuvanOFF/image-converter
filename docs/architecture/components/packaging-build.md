# Сборка и упаковка

[package.json](../../../package.json) задаёт Electron 45, Vue 3, TypeScript 5.9,
sharp 0.35 и libheif-js 1.23 в текущих диапазонах; точные разрешения в lockfile.
Это версии репозитория, не последние версии в сети. Renderer-библиотеки собирает
Vite; runtime dependencies — @electron-toolkit/utils, sharp, libheif-js.

[electron.vite.config.ts](../../../electron.vite.config.ts) собирает ESM main
в out/main/index.js; ?modulePath создаёт worker chunk в out/main/chunks.
Preload полностью bundled, externalizeDeps:false, CJS out/preload/index.cjs:
sandbox preload не загружает ESM/npm-модули обычным способом. Renderer использует
Vue и Tailwind plugins, aliases @/@shared.

| Скрипт | Назначение и обычные побочные файлы |
| --- | --- |
| npm run dev | Dev-сервер и Electron |
| npm run build | Production build в out/ |
| npm run typecheck | tsc main/preload/core и vue-tsc renderer; tests не включены |
| npm test | Vitest Node, временные фикстуры ОС |
| npm run pack | Build + electron-builder --dir, unpacked приложение в release/ |
| npm run dist:win | Build + NSIS и portable x64 |
| npm run dist:linux | Build + AppImage и deb x64 |
| npm run release:version | Чтение и проверка версии X.Y.Z из package.json, вывод версии; без файловых изменений |
| npm run verify:package -- win / linux | Проверка native sharp и непустых дистрибутивов текущей версии; без файловых изменений |

Таблица описывает команды; DOC-01 их не запускал.

[electron-builder.yml](../../../electron-builder.yml): appId local.imageconverter,
productName Image Converter, выход release/, asar с out/** и runtime dependencies.
sharp/@img вынесены в app.asar.unpacked; libheif WASM bundle остаётся внутри asar.
npmRebuild:false опирается на готовые native binaries. Fuses: [обзор](../README.md).
Windows: image-converter.exe, NSIS с выбором каталога и portable. Linux:
AppImage/deb, категория Graphics, placeholder maintainer
Image Converter <noreply@localhost>. Иконка стандартная Electron.

## Подтверждённое состояние

Координатор после DEV-05 записал typecheck=0, pack=0, npm test=0
(278 passed / 0 failed / 20 skipped), smoke Windows win-unpacked.
[DEV-06](../../changelog/developer/2026-12-08_100000_DEV-06-ci-release.md)
повторил typecheck/test/pack и собрал NSIS/portable версии 1.0.0 с кодом 0;
проверка Windows-пакета прошла. Пользователь принял MVP 2026-12-08 после
проверки сборки; это не подтверждает каждый сценарий установки.
Linux AppImage/deb ещё не собраны и не запускались на целевой ОС:
RI-08/AC-9 и FL-01 остаются открытыми.

Windows node_modules нельзя считать пригодным для Linux: нужны
@img/sharp-linux-x64 и @img/sharp-libvips-linux-x64. Условие закрытия RI-08 —
сборка после установки зависимостей на Linux либо документированный cross-build
с нужными optional packages, проверка состава unpacked и TC-18 на Linux.
WSL Kali упомянут в DOC-01; готовность среды и GUI не проверялась. Здесь нет
свидетельства установки/запуска в WSL.

REV-01 нашёл 12 audit findings в build toolchain electron-builder, не в runtime
дереве; D-12 v5 принимает их до обновления electron-builder. Новый audit,
обновление пакетов и сборки в DOC-01 не выполнялись.

## CI и релизы

Утверждённая [release-v1 v2](../../specs/release-v1.md) задаёт выпуск через
GitHub Actions и Releases. Первый релиз **v1.0.0** и первый успешный прогон
GitHub ещё ожидаются; DOC-05 не запускал сборки или тесты.

[ci.yml](../../../.github/workflows/ci.yml) проверяет push в `dev` и `master`,
а также pull request в `master` на
windows-latest и ubuntu-latest: Node.js 24, npm ci, npm run typecheck, npm test.
Личные HEIC-снимки не публикуются, соответствующие проверки пропускаются с причиной.

[release.yml](../../../.github/workflows/release.yml) запускается только на push
в `master`. Разработка ведётся в `dev`: перед релизом поднимают `version` в
`package.json` и оба корневых поля версии `package-lock.json` (верхний уровень и
`packages[""]`), коммитят и сливают в `master` через pull request либо merge с push.
Теги `v<version>` вручную не отправляют: push тега релиз не запускает.

Задание `decide` на ubuntu-latest вызывает
[release-version.mjs](../../../scripts/release-version.mjs): скрипт читает
`package.json` (либо файл из первого аргумента), требует `X.Y.Z`, выводит версию
и возвращает 1 при ошибке. Локальная команда — `npm run release:version`.
Задание формирует `v<version>` и проверяет тег в `origin` через `git ls-remote`.
Если тег уже есть, выдаёт notice и сообщение в job summary, устанавливает
`release=false`; сборка и публикация пропускаются. Иначе передаёт `version`,
`tag`, `release=true` следующим заданиям. Некорректная версия останавливает workflow до сборки.

Общая workflow concurrency-группа `release-master` с `cancel-in-progress: false`
исключает одновременное выполнение релизных запусков и отмену активного запуска.
GitHub оставляет только один ожидающий запуск: новый push может заменить более
старый ожидающий. Это ограничение очереди отмечено в
[DEV-07](../../changelog/developer/2026-12-08_140000_DEV-07-auto-release.md);
обработка каждого промежуточного push не гарантируется.

Задание `build` зависит от `decide` и выполняется только при `release=true`.
В матрице каждая ОС устанавливает собственные зависимости, выполняет typecheck/test и
`npm run dist:win -- --publish never` либо
`npm run dist:linux -- --publish never`. Linux собирается на ubuntu-latest.
[verify-package.mjs](../../../scripts/verify-package.mjs) проверяет sharp и
платформенные библиотеки в app.asar.unpacked/node_modules:
Windows — @img/sharp-win32-x64 с .node и libvips DLL;
Linux — @img/sharp-linux-x64 с .node и @img/sharp-libvips-linux-x64 с libvips-cpp.so.
Без --skip-dist скрипт также требует непустые дистрибутивы текущей версии в release/.

Имена артефактов версии 1.0.0 из electron-builder.yml и проверки DEV-06:

- `image-converter-1.0.0-setup-x64.exe`;
- `image-converter-1.0.0-portable-x64.exe`;
- `image-converter-1.0.0-x86_64.AppImage` (electron-builder преобразует x64 в x86_64);
- `image-converter_1.0.0_amd64.deb`.

Задание `release` зависит от `decide` и обеих сборок `build`;
upload/download-artifact@v4 передают ему файлы.
Оно требует ровно четыре дистрибутива, создаёт SHA256SUMS.txt через sha256sum и
публикует пять файлов с автоматическими заметками через softprops/action-gh-release@v2.
Имя релиза совпадает с тегом из `decide`; action создаёт этот тег на коммите
push (`target_commitish: github.sha`). По умолчанию contents: read; только задание
публикации получает contents: write и GITHUB_TOKEN. Подпись отключена,
auto-update и macOS вне объёма. Проверка Linux-пакета, публикация и ручная
конвертация JPEG → WebP из установленного Linux-релиза (AC-8) ещё не выполнены.

Источники: [DEV-01](../../changelog/developer/2026-12-07_170000_DEV-01-bootstrap.md),
[DEV-02](../../changelog/developer/2026-12-07_173000_DEV-02-core.md),
[последний check](../../changelog/coordinator/2026-12-07_210000_DEV-05-check.md),
[RI-08](../../changelog/reviewer/issues.md).
