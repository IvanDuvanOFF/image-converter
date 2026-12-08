[English](README.md) | [Русский](README.ru.md) | Deutsch

# Image Converter

Eine Desktop-App zur Stapelkonvertierung lokaler Bilder unter Windows und Linux.
Dateien oder einen Ordner hinzufügen, Zielformat, Qualität und Ausgabeordner
wählen und Fortschritt sowie Fehler pro Datei verfolgen. Die Konvertierung
funktioniert offline: Bilder bleiben auf dem Rechner, Originaldateien bleiben
erhalten. Die Benutzeroberfläche ist auf Russisch.

- Eingabe: JPEG, PNG, WebP, AVIF, GIF, TIFF, SVG, HEIC/HEIF.
- Ausgabe: WebP, JPEG, PNG, AVIF, TIFF, GIF. HEIC/HEIF wird nur als Eingabe unterstützt.

[Architektur und Komponenten](docs/architecture/README.md).

## Installation

Die erste Veröffentlichung, **v1.0.0, steht noch aus**. Nach der Veröffentlichung
unter **Releases** in diesem GitHub-Repository die passende Datei herunterladen (x64):

| System | Datei | Verwendung |
| --- | --- | --- |
| Windows | `image-converter-1.0.0-setup-x64.exe` | NSIS-Installationsprogramm mit Auswahl des Zielordners |
| Windows | `image-converter-1.0.0-portable-x64.exe` | Ohne Installation starten |
| Linux | `image-converter-1.0.0-x86_64.AppImage` | Portable ausführbare Datei |
| Debian/Ubuntu | `image-converter_1.0.0_amd64.deb` | Mit der Paketverwaltung installieren |

Die Windows-Pakete sind nicht signiert. Windows SmartScreen kann deshalb eine
Warnung anzeigen. Downloadquelle und Prüfsumme prüfen, bevor Sie entscheiden,
ob die App ausgeführt werden darf.

Unter Linux das AppImage ausführbar machen und starten:

```sh
chmod +x image-converter-1.0.0-x86_64.AppImage
./image-converter-1.0.0-x86_64.AppImage
```

Alternativ das deb-Paket installieren:

```sh
sudo apt install ./image-converter_1.0.0_amd64.deb
```

`SHA256SUMS.txt` aus demselben Release herunterladen. Unter Linux im Downloadordner
ausführen (fehlende Dateien werden übersprungen; die heruntergeladene Datei muss
mit OK bestätigt werden):

```sh
sha256sum --check --ignore-missing SHA256SUMS.txt
```

Unter Windows in PowerShell den Hash mit dem Eintrag für genau diese Datei in
`SHA256SUMS.txt` vergleichen; für die portable Version deren Dateinamen einsetzen:

```powershell
Get-FileHash .\image-converter-1.0.0-setup-x64.exe -Algorithm SHA256
Get-Content .\SHA256SUMS.txt
```

Der erste CI-Lauf, die Veröffentlichung, der Linux-Build und ein manueller
Konvertierungstest unter Linux stehen noch aus. Siehe
[offene Prüfungen](docs/changelog/flags.md).

## Aus dem Quellcode bauen

### Voraussetzungen und Abhängigkeiten

Die dokumentierte Entwicklungsumgebung verwendet **Node.js v24.16.0** und
**npm 11.13.0**. Dies sind erprobte Versionen, keine Mindestanforderungen.
Zum Abrufen des Quellcodes wird Git benötigt. Abhängigkeiten und Build-Werkzeuge
werden aus dem Netz geladen; die Bildkonvertierung selbst funktioniert offline.

Das Repository mit `git clone` und seiner tatsächlichen URL klonen, ins
Stammverzeichnis wechseln und die Abhängigkeiten anhand der Lockdatei installieren:

```sh
npm ci
```

TypeScript bleibt bewusst auf **5.9** (`~5.9.3`): `vue-tsc` 3.4.1 verwendet eine
JavaScript-API von TypeScript, die in der bei der Einrichtung getesteten Version
7.0.2 fehlt. Für diese Konfiguration die festgelegte Version beibehalten.

### Entwicklung und Prüfungen

Alle Befehle im Stammverzeichnis des Repositorys ausführen:

| Befehl | Zweck |
| --- | --- |
| `npm run dev` | Entwicklungsserver und Electron starten |
| `npm run typecheck` | main/preload/core mit tsc und Renderer mit vue-tsc prüfen; Testdateien sind ausgenommen |
| `npm test` | Vitest unter Node ohne Electron-Oberfläche ausführen |
| `npm run build` | Produktionsbuild in `out/` erstellen |

Tests erzeugen Bilder und Ergebnisse in temporären Ordnern des Betriebssystems.
Echte HEIC-Aufnahmen unter `tests/fixtures/heic/` sind von Git ausgeschlossen
und fehlen nach dem Klonen. Zulässige `*.heic`/`*.heif`-Aufnahmen können lokal
ergänzt werden; Namen, Referenzen und spezielle Fixtures beschreibt die
[Fixture-Anleitung](tests/fixtures/heic/README.md).
Private Aufnahmen und deren EXIF-Daten nicht veröffentlichen.

Fehlen HEIC-Aufnahmen, iPhone-Referenzen oder synthetische orientation/irot-Fixtures,
werden die betreffenden Tests ausdrücklich mit Begründung übersprungen.
Ein erfolgreicher Lauf mit übersprungenen Tests bestätigt diese Fälle nicht.
Der dokumentierte Windows-Lauf in
[DEV-06](docs/changelog/developer/2026-12-08_100000_DEV-06-ci-release.md) ergab
**278 passed, 0 failed, 20 skipped**; typecheck, pack und dist:win endeten mit Code 0.
Diese Ergebnisse stammen aus dem Bericht; für dieses README wurden sie nicht erneut geprüft.

### Windows-x64-Pakete

Unter Windows:

```sh
npm run pack
npm run dist:win
```

`pack` erstellt die entpackte App unter
`release/win-unpacked/image-converter.exe`. `dist:win` erstellt die oben genannten
Setup- und portablen Dateien unter `release/`. DEV-06 dokumentiert erfolgreiche
Builds für **1.0.0**. Der Nutzer hat das MVP am 08.12.2026 nach einem Build-Test
abgenommen; damit sind weder ein künftiges GitHub-Release noch sämtliche
Installationsszenarien geprüft.

Beim Verpacken werden Electron-Fuses gesetzt, darunter `runAsNode: false`.
Die verpackte App lässt sich mit `ELECTRON_RUN_AS_NODE` nicht im Node-Modus
starten; der alte Headless-Smoke-Test aus DEV-02 stammt aus der Zeit vor dieser Änderung.

### Linux-x64-Pakete

**Unter Linux bauen und die Abhängigkeiten zuvor unter Linux installieren.**
In einem separaten Linux-Checkout:

```sh
npm ci
npm run dist:linux
```

Die AppImage- und deb-Dateinamen stehen oben; die Ausgabe liegt unter `release/`.
Linux-Build und Start sind noch nicht geprüft
([FL-01](docs/changelog/flags.md), [RI-08](docs/changelog/reviewer/issues.md)).
Benötigt werden `@img/sharp-linux-x64` und `@img/sharp-libvips-linux-x64`.
Windows-`node_modules` dürfen nicht wiederverwendet werden: Die Windows-Binärdateien
von sharp können unter Linux keine Bilder konvertieren. Paketinhalt und manueller
Start mit Konvertierung unter Linux müssen noch geprüft werden.

### Build-Ausgabe und Fehlerbehebung

`out/` enthält main, preload, Renderer und Worker; `release/` enthält entpackte
Apps und Distributionspakete. Beide Ordner sind von Git ausgeschlossen.
Siehe [package.json](package.json), [electron-builder.yml](electron-builder.yml) und
[Details zur Paketierung](docs/architecture/components/packaging-build.md).

- Lädt sharp unter Linux nicht, die Abhängigkeiten unter Linux installieren,
  beide genannten Linux-`@img`-Pakete prüfen und dort erneut bauen.
- Bei Inkompatibilität zwischen TypeScript 7 und vue-tsc die festgelegte Version
  5.9 beibehalten und mit `npm ci` installieren.

Verbleibende manuelle Windows-/Linux-Prüfungen und HEIC-Einschränkungen stehen in
den [offenen Prüfungen](docs/changelog/flags.md).

## CI und Releases

Die Entwicklung erfolgt in `dev`. [ci.yml](.github/workflows/ci.yml) läuft bei
Pushes nach `dev` und `master` sowie bei Pull Requests nach `master`.
Mit Node.js 24 werden auf `windows-latest` und `ubuntu-latest` `npm ci`,
`npm run typecheck` und `npm test` ausgeführt. Private HEIC-Aufnahmen fehlen in CI;
die betreffenden Tests werden mit Begründung übersprungen.

Für ein Release `version` in `package.json` und beide Versionsfelder an der
Wurzel von `package-lock.json` (oberste Ebene und `packages[""]`) in `dev` erhöhen.
Die Änderungen committen und per Pull Request oder Merge mit anschließendem Push
in `master` übernehmen.

[release.yml](.github/workflows/release.yml) startet bei Pushes nach `master`.
[scripts/release-version.mjs](scripts/release-version.mjs) liest `package.json`,
verlangt `X.Y.Z` und gibt die Version aus; eine ungültige Version lässt den
Workflow vor dem Build fehlschlagen. Lokal mit `npm run release:version` prüfen.
Existiert der Tag `v<version>` bereits, werden Builds und Veröffentlichung
übersprungen; ein Hinweis erscheint in der Job-Zusammenfassung. Der Workflow
erstellt den Tag selbst am gepushten Commit. Tags `v<version>` **nicht manuell
pushen**: Ein manueller Tag-Push veröffentlicht nichts.

Release-Läufe verwenden die gemeinsame Concurrency-Gruppe `release-master` mit
`cancel-in-progress: false`: Der aktive Lauf wird nicht abgebrochen. GitHub hält
nur einen wartenden Lauf pro Gruppe; ein neuer Push kann einen älteren wartenden Lauf ersetzen.

Auf jedem Betriebssystem werden Abhängigkeiten installiert, Typen geprüft und
Tests ausgeführt, danach `npm run dist:win -- --publish never` bzw.
`npm run dist:linux -- --publish never` auf dem jeweiligen Betriebssystem.
[scripts/verify-package.mjs](scripts/verify-package.mjs) prüft das entpackte sharp,
die nativen Bibliotheken der Plattform und nicht leere Distributionsdateien für
die aktuelle Version (`npm run verify:package -- win` bzw.
`npm run verify:package -- linux`). Windows benötigt `@img/sharp-win32-x64`
einschließlich libvips-DLL; Linux benötigt beide oben genannten Linux-Pakete.

Nach beiden erfolgreichen Builds erstellt der Veröffentlichungsjob ein GitHub-Release
mit dem Namen des Tags, automatisch erzeugten Versionshinweisen, den vier Dateien
aus dem Installationsabschnitt und `SHA256SUMS.txt`. Nur dieser Job besitzt
`contents: write`; die Veröffentlichung verwendet `GITHUB_TOKEN`.
Codesignierung, automatische Updates und macOS gehören nicht zu diesem Release.
Das erste Release **v1.0.0** und erfolgreiche GitHub-Läufe stehen noch aus.

## Lizenz

[MIT](LICENSE) — Copyright (c) 2026 IvanDuvanOFF.
