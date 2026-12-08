[English](README.md) | Русский | [Deutsch](README.de.md)

# Image Converter

Десктоп-приложение для пакетной конвертации локальных изображений под Windows
и Linux. Работает офлайн: изображения никуда не отправляются, исходники
сохраняются. Можно добавить файлы или папку, выбрать формат, качество и папку
результатов, следить за прогрессом и ошибками каждого файла. Интерфейс — на русском.

- Вход: JPEG, PNG, WebP, AVIF, GIF, TIFF, SVG, HEIC/HEIF.
- Выход: WebP, JPEG, PNG, AVIF, TIFF, GIF. HEIC/HEIF поддерживается только на входе.

[Архитектура и компоненты](docs/architecture/README.md).

## Установка

Первый релиз **v1.0.0 ещё не опубликован**. После публикации откройте **Releases**
в этом GitHub-репозитории и скачайте файл для своей системы (x64):

| Система | Файл | Назначение |
| --- | --- | --- |
| Windows | `image-converter-1.0.0-setup-x64.exe` | Установщик NSIS с выбором каталога |
| Windows | `image-converter-1.0.0-portable-x64.exe` | Запуск без установки |
| Linux | `image-converter-1.0.0-x86_64.AppImage` | Переносимый исполняемый файл |
| Debian/Ubuntu | `image-converter_1.0.0_amd64.deb` | Установка системным менеджером пакетов |

Windows-пакеты не подписаны, поэтому Windows SmartScreen может показать
предупреждение. Проверьте источник загрузки и контрольную сумму, прежде чем
решать, разрешать ли запуск.

На Linux разрешите исполнение AppImage и запустите его:

```sh
chmod +x image-converter-1.0.0-x86_64.AppImage
./image-converter-1.0.0-x86_64.AppImage
```

Либо установите deb-пакет:

```sh
sudo apt install ./image-converter_1.0.0_amd64.deb
```

Скачайте `SHA256SUMS.txt` из того же релиза. На Linux выполните в папке загрузки
(отсутствующие файлы пропускаются; для скачанного файла должно быть OK):

```sh
sha256sum --check --ignore-missing SHA256SUMS.txt
```

На Windows используйте PowerShell и сравните хеш со строкой именно этого файла
в `SHA256SUMS.txt`; для portable укажите его имя:

```powershell
Get-FileHash .\image-converter-1.0.0-setup-x64.exe -Algorithm SHA256
Get-Content .\SHA256SUMS.txt
```

Первый прогон CI, публикация релиза, Linux-сборка и ручная конвертация на Linux
ещё ожидаются. См. [открытые проверки](docs/changelog/flags.md).

## Сборка из исходников

### Требования и зависимости

Использованные в проекте версии: **Node.js v24.16.0** и **npm 11.13.0**.
Для получения исходников нужен Git. Это версии рабочей среды, а не утверждение
о минимально поддерживаемых версиях. Зависимости и инструменты сборки
устанавливаются из сети; само приложение конвертирует файлы офлайн.

Получите репозиторий командой `git clone` с его фактическим адресом, откройте
корневой каталог и установите зависимости по lockfile:

```sh
npm ci
```

TypeScript намеренно закреплён в ветке **5.9** (`~5.9.3`): `vue-tsc` 3.4.1
зависит от JavaScript API TypeScript, которого нет у проверенной при настройке
версии TypeScript 7.0.2. Для этой конфигурации используйте закреплённую версию.

### Разработка и проверки

Все команды выполняются из корня репозитория:

| Команда | Назначение |
| --- | --- |
| `npm run dev` | Запуск dev-сервера и Electron |
| `npm run typecheck` | Проверка main/preload/core через tsc и renderer через vue-tsc; тестовые файлы не входят |
| `npm test` | Запуск Vitest в Node без интерфейса Electron |
| `npm run build` | Production-сборка приложения в `out/` |

Тесты создают изображения и результаты во временных каталогах ОС. Реальные
HEIC-снимки в `tests/fixtures/heic/` исключены из Git и после клонирования
отсутствуют. Можно локально добавить разрешённые снимки `*.heic`/`*.heif`;
правила имён, эталоны и специальные фикстуры описаны в
[инструкции к фикстурам](tests/fixtures/heic/README.md).
Не публикуйте личные снимки и их EXIF.

При отсутствии HEIC-снимков, iPhone-эталонов или синтетических orientation/irot
фикстур соответствующие проверки явно пропускаются с причиной. Успешный запуск
с пропусками не подтверждает эти случаи. В записанном Windows-прогоне
[DEV-06](docs/changelog/developer/2026-12-08_100000_DEV-06-ci-release.md) —
**278 passed, 0 failed, 20 skipped**; typecheck, pack и dist:win завершились с кодом 0.
Это результаты из отчёта, а не повторный прогон при подготовке README.

### Пакеты Windows x64

На Windows:

```sh
npm run pack
npm run dist:win
```

`pack` создаёт распакованное приложение
`release/win-unpacked/image-converter.exe`. `dist:win` создаёт перечисленные выше
setup и portable в `release/`. DEV-06 подтверждает успешную сборку версии
**1.0.0**. Пользователь принял MVP 2026-12-08 после проверки сборки; это не
подтверждает будущий GitHub-релиз или все сценарии установки.

Во время упаковки применяются Electron fuses, в том числе `runAsNode: false`.
Запуск упакованного приложения в Node-режиме через `ELECTRON_RUN_AS_NODE`
отключён; старый headless smoke из DEV-02 предшествует этому изменению.

### Пакеты Linux x64

**Сборку нужно выполнять на Linux после установки зависимостей на Linux.**
В отдельном Linux-каталоге с исходниками:

```sh
npm ci
npm run dist:linux
```

Имена AppImage и deb перечислены выше; результат — в `release/`.
Linux-сборка и запуск ещё не проверены
([FL-01](docs/changelog/flags.md), [RI-08](docs/changelog/reviewer/issues.md)).
Нужны зависимости `@img/sharp-linux-x64` и `@img/sharp-libvips-linux-x64`.
Не используйте Windows `node_modules`: Windows-бинарники sharp не смогут
конвертировать на Linux. Проверка состава пакета и ручной запуск с конвертацией
на Linux остаются обязательными.

### Артефакты и устранение проблем

`out/` содержит сборки main, preload, renderer и worker; `release/` —
распакованные приложения и дистрибутивы. Оба каталога исключены из Git.
См. [package.json](package.json), [electron-builder.yml](electron-builder.yml) и
[подробности упаковки](docs/architecture/components/packaging-build.md).

- Если sharp не загружается на Linux, установите зависимости на Linux,
  проверьте оба перечисленных Linux-пакета `@img` и повторите сборку в этой среде.
- При несовместимости TypeScript 7 с vue-tsc используйте закреплённую ветку 5.9
  и установку по lockfile через `npm ci`.

Оставшиеся ручные проверки Windows/Linux и ограничения HEIC перечислены в
[открытых проверках](docs/changelog/flags.md).

## CI и релизы

Разработка ведётся в `dev`. [ci.yml](.github/workflows/ci.yml) запускается на push
в `dev` и `master`, а также на pull request в `master`.
На `windows-latest` и `ubuntu-latest` с Node.js 24 выполняются `npm ci`,
`npm run typecheck` и `npm test`. Личные HEIC-снимки в CI отсутствуют,
соответствующие тесты пропускаются с причиной.

Для релиза поднимите `version` в `package.json` и оба корневых поля версии
в `package-lock.json` (верхний уровень и `packages[""]`) в ветке `dev`.
Закоммитьте изменения и слейте их в `master` через pull request либо merge с последующим push.

[release.yml](.github/workflows/release.yml) запускается на push в `master`.
[scripts/release-version.mjs](scripts/release-version.mjs) читает `package.json`,
требует формат `X.Y.Z` и выводит версию; некорректная версия завершает workflow
ошибкой до сборки. Локальная проверка: `npm run release:version`. Если тег
`v<version>` уже существует, сборки и публикация пропускаются с уведомлением
в job summary. Workflow сам создаёт тег на отправленном коммите.
**Не отправляйте** теги `v<version>` вручную: ручной push тега ничего не публикует.

Запуски релиза используют общую concurrency-группу `release-master` с
`cancel-in-progress: false`: активный запуск не отменяется. GitHub хранит только
один ожидающий запуск в группе, поэтому новый push может заменить предыдущий ожидающий.

На каждой ОС устанавливаются зависимости, выполняются typecheck и тесты, затем
`npm run dist:win -- --publish never` или
`npm run dist:linux -- --publish never` на соответствующей ОС.
[scripts/verify-package.mjs](scripts/verify-package.mjs) проверяет unpacked sharp,
нативные библиотеки нужной платформы и непустые дистрибутивы текущей версии
(`npm run verify:package -- win` или `npm run verify:package -- linux`).
На Windows нужен `@img/sharp-win32-x64` с libvips DLL; на Linux — оба указанных
выше Linux-пакета.

После обеих успешных сборок задание публикации создаёт GitHub Release с именем
тега, автоматическими заметками, четырьмя файлами из раздела установки и
`SHA256SUMS.txt`. Только это задание имеет `contents: write`; используется
`GITHUB_TOKEN`. Подпись кода, автообновление и macOS в этот релиз не входят.
Первый релиз **v1.0.0** и успешные прогоны на GitHub ещё ожидаются.

## Лицензия

[MIT](LICENSE) — Copyright (c) 2026 IvanDuvanOFF.
