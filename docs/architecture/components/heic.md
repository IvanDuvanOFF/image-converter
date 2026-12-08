# Декодирование HEIC/HEIF

[heif.ts](../../../src/core/heif.ts) использует `libheif-js/wasm-bundle.js`:
готовый sharp декодирует AVIF, но не HEVC HEIC (D-2). WASM загружается лениво
один раз на поток; при ошибке загрузки promise сбрасывается. WASM встроен в JS,
отдельный `.wasm` рядом с приложением не требуется.

`isHeicContainer` читает ведущий `ftyp`; `avif`/`avis` исключаются из HEIC-пути.
Декодер выбирает primary image, иначе первую картинку. До выделения RGBA
проверяются положительные размеры и предел `0x3fff * 0x3fff` пикселей, как у sharp.
`display()` libheif применяет `irot`/`imir`/`clap`. Далее идут RGBA 8 bit/channel
без EXIF: повторного применения EXIF orientation в этом пути нет. Ресурсы картинок
и декодера освобождаются в finally. Ошибки становятся результатом файла;
повреждённый HEIC может вызвать диагностический вывод самой libheif в консоль.

JS API декодера не отдаёт ICC. Минимальный ISOBMFF walker ищет `meta/pitm` и
ассоциации `iprp/ipco/ipma`, извлекая `colr` типа `prof`/`rICC` для primary item.
`nclx` не является ICC и этим кодом не сохраняется как профиль. Без подходящего
ICC декодированные RGB остаются без профиля.

[convert.ts](../../../src/core/convert.ts) превращает RGBA в lossless PNG и
добавляет `iCCP` после `IHDR` через `attachIccToPng`: сжатие профиля и CRC делает
Node zlib. Пиксели получают исходный профиль без предварительного преобразования.
Затем sharp сохраняет ICC, а для GIF переводит помеченные пиксели в sRGB
и удаляет профиль. Последнее исправляет RI-05.

## Доказательства и пределы

По D-8 [v5](../../specs/mvp-batch-converter.md) обязательные реальные образцы —
Samsung. Два локальных снимка проходят JPEG/WebP, проверки размеров декодирования,
MAE, ICC двумя readers, удаления EXIF/XMP и неизменности SHA-256:
[review-heic-samples.test.ts](../../../tests/integration/review-heic-samples.test.ts),
[TW-02](../../changelog/test-writer/2026-12-07_201500_TW-02-review-tests.md).
Координатор визуально проверил вертикальный JPEG; это не полный TC-03 на двух ОС.
Пиксельный эталон использует тот же декодер и сам по себе не доказывает
корректность ориентации относительно телефона.

Матрица использует первый обнаруженный образец при отсутствии `src.heic`;
HEIF может быть тем же контейнером с другим расширением, а не отдельным кодированием.
Синтетические box/PNG-тесты и tagged-P3 → GIF регрессия:
[review-heif.test.ts](../../../tests/unit/review-heif.test.ts),
[review-heic-gif.test.ts](../../../tests/unit/review-heic-gif.test.ts).

20 skips: 8 синтетических EXIF orientation, 6 irot+EXIF, 4 iPhone/reference,
2 iPhone metadata. Ориентация iPhone и соответствующие контейнерные случаи
непроверены; Linux не запускался. Образцы пользователя только локальные по D-8:
[инструкция](../../../tests/fixtures/heic/README.md). Фотографии и EXIF в этих
документах не публикуются.
