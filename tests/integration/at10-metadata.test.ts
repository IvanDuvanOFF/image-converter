/**
 * AT-10: metadata policy (Q-7): orientation applied, ICC kept, other metadata removed.
 * Cases: TC-12. Supports AC-3a.
 *
 * Oracles: (1) tests/helpers/metadata.ts, an independent container/EXIF parser
 * that does not use sharp/libvips (AT-10 item 6); (2) sharp metadata. No
 * extra npm package or external tool (exiftool) is used.
 */
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { convertBatch, OUTPUT_FORMATS, type OutputFormat } from '../../src/core'
import { heicFixture, MARKER, writeMetaSet, type MetaSet } from '../helpers/fixtures'
import { closeTo, downscaledMae, samplePixel } from '../helpers/image'
import { parseExifTiff, readContainerMetadata, type ContainerMetadata } from '../helpers/metadata'
import { makeTempDir, removeDir } from '../helpers/tmp'

/** Per-channel tolerance for marker blocks after lossy coding (as AT-03 item 1). */
const MARKER_TOLERANCE = 40
/** GIF colour sanity vs an sRGB reference: palette quantisation only (OQ-11). */
const GIF_SANITY_MAE = 20

let root: string
let meta: MetaSet
let counter = 0

beforeAll(async () => {
  root = await makeTempDir('at10')
  meta = await writeMetaSet(join(root, 'meta'))
  // A broken fixture fails the setup, not the product test.
  const src = readContainerMetadata(await readFile(meta.p3GpsOrient6Jpg))
  if (!(src.exif.orientation === 6 && src.exif.hasGps && src.exif.make && src.exif.model && src.exif.dateTimeOriginal && src.hasXmp && src.icc)) {
    throw new Error(`metadata fixture incomplete: ${JSON.stringify({ ...src, icc: src.icc?.length })}`)
  }
  // G-4: prove sharp exposes an AVIF Exif payload and the TIFF oracle detects its GPS.
  const avifWithGps = await sharp(meta.p3GpsOrient6Jpg).keepMetadata().avif().toBuffer()
  const exif = (await sharp(avifWithGps).metadata()).exif
  expect(exif !== undefined, 'AVIF positive control contains EXIF').toBe(true)
  const tiff = exif!.subarray(exif!.subarray(0, 6).equals(Buffer.from('Exif\0\0')) ? 6 : 0)
  expect(parseExifTiff(tiff).hasGps, 'AVIF GPS positive control').toBe(true)
})
afterAll(async () => {
  await removeDir(root)
})

async function convert(src: string, format: OutputFormat): Promise<string> {
  const result = await convertBatch({ files: [{ path: src }], format, outputDir: join(root, 'out', String(counter++)) })
  expect(result.files[0].status, result.files[0].error).toBe('done')
  return result.files[0].outputPath!
}

function describeMeta(m: ContainerMetadata): string {
  return JSON.stringify({ ...m, icc: m.icc ? `${m.icc.length} bytes` : null })
}

async function assertIccEqual(outPath: string, srcPath: string): Promise<void> {
  const srcIcc = (await sharp(srcPath).metadata()).icc
  const outIcc = (await sharp(outPath).metadata()).icc
  expect(srcIcc, 'source ICC').toBeDefined()
  expect(outIcc, 'output ICC (sharp)').toBeDefined()
  expect(Buffer.compare(outIcc!, srcIcc!), 'ICC byte-equal (sharp)').toBe(0)
  const independent = readContainerMetadata(await readFile(outPath))
  expect(independent.icc, `output ICC (independent reader): ${describeMeta(independent)}`).not.toBeNull()
  expect(Buffer.compare(independent.icc!, srcIcc!), 'ICC byte-equal (independent reader)').toBe(0)
}

describe('AT-10 item 1: p3-gps-orient6.jpg -> JPEG, WebP, PNG, AVIF, TIFF (TC-12 steps 1-3, 8)', () => {
  const formats: OutputFormat[] = ['jpeg', 'webp', 'png', 'avif', 'tiff']

  test.for(formats)('TC-12 step 1: -> %s: pixels upright (marker), Orientation absent or 1', async (format) => {
    const out = await convert(meta.p3GpsOrient6Jpg, format)
    const m = await sharp(out).metadata()
    expect([m.width, m.height]).toEqual([MARKER.width, MARKER.height])
    expect(m.orientation === undefined || m.orientation === 1).toBe(true)
    const independent = readContainerMetadata(await readFile(out))
    expect(independent.exif.orientation === undefined || independent.exif.orientation === 1, describeMeta(independent)).toBe(true)
    for (const block of [MARKER.red, MARKER.blue, MARKER.green]) {
      const p = await samplePixel(out, block.centre[0], block.centre[1])
      expect(closeTo(p, block.rgb, MARKER_TOLERANCE), `block ${block.rgb} at ${block.centre}: ${JSON.stringify(p)}`).toBe(true)
    }
  })

  test.for(formats)('TC-12 step 2: -> %s: ICC profile present and equal to the source', async (format) => {
    await assertIccEqual(await convert(meta.p3GpsOrient6Jpg, format), meta.p3GpsOrient6Jpg)
  })

  test.for(formats)('TC-12 steps 3, 8: -> %s: no GPS, Make, Model, DateTimeOriginal, XMP (independent reader + sharp)', async (format) => {
    const out = await convert(meta.p3GpsOrient6Jpg, format)
    const buf = await readFile(out)
    const m = readContainerMetadata(buf)
    const info = describeMeta(m)
    expect(m.exif.hasGps, info).toBe(false)
    expect(m.exif.make, info).toBeUndefined()
    expect(m.exif.model, info).toBeUndefined()
    expect(m.exif.dateTimeOriginal, info).toBeUndefined()
    expect(m.hasXmp, info).toBe(false)
    // Raw byte scan for the fixture's distinctive values (catches containers the parser does not know).
    for (const needle of ['TW01Cam', 'TW01Model', '2020:01:02 03:04:05', 'TW-01 fixture', 'adobe:ns:meta']) {
      expect(buf.indexOf(needle, 0, 'latin1'), `"${needle}" found in output bytes`).toBe(-1)
    }
    const sm = await sharp(out).metadata()
    expect(sm.xmp, 'sharp: XMP').toBeUndefined()
    if (sm.exif) {
      // sharp may expose a minimal EXIF block; it must not contain the removed tags.
      const tiff = sm.exif.subarray(sm.exif.subarray(0, 6).equals(Buffer.from('Exif\0\0')) ? 6 : 0)
      expect(tiff.subarray(0, 2).toString('latin1')).toMatch(/^(II|MM)$/)
      const parsed = { exif: parseExifTiff(tiff) }
      expect(parsed.exif.hasGps).toBe(false)
      expect(parsed.exif.make).toBeUndefined()
      expect(parsed.exif.model).toBeUndefined()
      expect(parsed.exif.dateTimeOriginal).toBeUndefined()
    }
  })
})

describe('AT-10 item 2: p3-gps-orient6.jpg -> GIF (TC-12 step 4, OQ-11)', () => {
  test('TC-12 step 4: GIF succeeds, has no EXIF/ICC/XMP, colours sane vs an sRGB reference', async () => {
    const out = await convert(meta.p3GpsOrient6Jpg, 'gif')
    const buf = await readFile(out)
    const m = readContainerMetadata(buf)
    expect(m.hasExif, describeMeta(m)).toBe(false)
    expect(m.icc, describeMeta(m)).toBeNull()
    expect(m.hasXmp).toBe(false)
    const sm = await sharp(out).metadata()
    expect(sm.icc).toBeUndefined()
    expect(sm.exif).toBeUndefined()
    // Reference: the source auto-oriented and converted to sRGB by the test.
    const reference = await sharp(meta.p3GpsOrient6Jpg).autoOrient().toColourspace('srgb').png().toBuffer()
    expect(await downscaledMae(out, reference, 60, 40)).toBeLessThan(GIF_SANITY_MAE)
  })
})

describe('AT-10 item 3: non-sRGB PNG (iCCP, no EXIF) -> JPEG, WebP (TC-12 step 5)', () => {
  test.for(['jpeg', 'webp'] as OutputFormat[])('TC-12 step 5: adobergb.png (Display P3 profile) -> %s keeps the ICC profile', async (format) => {
    await assertIccEqual(await convert(meta.nonSrgbPng, format), meta.nonSrgbPng)
  })
})

describe('AT-10 item 4: sRGB JPEG without profile -> all outputs (TC-12 step 6)', () => {
  test.for([...OUTPUT_FORMATS])('TC-12 step 6: srgb-noprofile.jpg -> %s succeeds (profile presence not asserted)', async (format) => {
    const out = await convert(meta.srgbNoProfileJpg, format)
    const m = await sharp(out).metadata()
    expect([m.width, m.height]).toEqual([MARKER.width, MARKER.height])
  })
})

describe('AT-10 item 5: real iPhone HEIC (TC-12 step 7)', () => {
  test.for(['jpeg', 'webp'] as OutputFormat[])('TC-12 step 7: iphone-portrait.HEIC -> %s: Display P3 ICC present, no GPS/Make/Model, upright', async (format, ctx) => {
    const src = heicFixture('iphone-portrait.HEIC')
    if (!src) return ctx.skip('OQ-1: real iPhone HEIC fixtures not available (tests/fixtures/heic/iphone-portrait.HEIC)')
    const out = await convert(src, format)
    const sm = await sharp(out).metadata()
    expect(sm.icc).toBeDefined()
    expect(sm.icc!.toString('latin1')).toMatch(/P3/)
    const m = readContainerMetadata(await readFile(out))
    expect(m.exif.hasGps).toBe(false)
    expect(m.exif.make).toBeUndefined()
    expect(m.exif.model).toBeUndefined()
    expect(sm.orientation === undefined || sm.orientation === 1).toBe(true)
    expect(sm.height!).toBeGreaterThan(sm.width!)
  })
})
