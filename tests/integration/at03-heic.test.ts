/**
 * AT-03: HEIC input and orientation.
 * Cases: TC-03 steps 1-6, 8. AC-3a, D-2, D-5, Q-7.
 *
 * HEIC fixtures cannot be generated (no HEVC encoder in sharp's prebuilt libheif
 * or in libheif-js). Tests that need them read tests/fixtures/heic/ and are
 * skipped with the reason below while the files are absent.
 */
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { describe, expect, test } from 'vitest'
import { convertBatch, expandPaths, type OutputFormat } from '../../src/core'
import { heicFixture, MARKER, mulberry32 } from '../helpers/fixtures'
import { closeTo, detectFormat, downscaledMae, listFiles, meanAbsoluteError, samplePixel } from '../helpers/image'
import { readContainerMetadata } from '../helpers/metadata'
import { useTempDir } from '../helpers/tmp'

/** Per-channel tolerance for marker blocks after lossy coding (AT-03 item 1). */
const MARKER_TOLERANCE = 40
/** Downscaled MAE vs the phone's reference JPEG (different encoders, same pixels). */
const REFERENCE_MAE = 12
/** Per-channel mean difference vs the reference (catches colour casts / channel swaps). */
const CHANNEL_MEAN_TOLERANCE = 10

const SKIP_SYNTHETIC =
  'HEIC synthetic orientation fixture absent (tests/fixtures/heic/orient-N.heic): no HEVC encoder available to generate it (fixtures.md HEIC synthetic set). AC-3a not covered.'
const SKIP_IROT = 'OQ-12: HEIC irot+EXIF fixtures (tests/fixtures/heic/irot-*-exif.heic) not available. AC-3a not covered.'
const SKIP_REAL = 'OQ-1: real iPhone HEIC fixtures not available (tests/fixtures/heic/iphone-*.HEIC). AC-3a not covered.'

async function assertUprightMarker(outPath: string): Promise<void> {
  const meta = await sharp(outPath).metadata()
  expect([meta.width, meta.height]).toEqual([MARKER.width, MARKER.height])
  expect(meta.orientation === undefined || meta.orientation === 1).toBe(true)
  const independent = readContainerMetadata(await readFile(outPath))
  expect(independent.exif.orientation === undefined || independent.exif.orientation === 1).toBe(true)
  for (const block of [MARKER.red, MARKER.blue, MARKER.green]) {
    const p = await samplePixel(outPath, block.centre[0], block.centre[1])
    expect(closeTo(p, block.rgb, MARKER_TOLERANCE), `block ${block.rgb} at ${block.centre}: got ${JSON.stringify(p)}`).toBe(true)
  }
}

async function convertOne(src: string, format: OutputFormat, out: string): Promise<string> {
  const result = await convertBatch({ files: [{ path: src }], format, outputDir: out })
  expect(result.files[0].status, result.files[0].error).toBe('done')
  return result.files[0].outputPath!
}

describe('AT-03 item 1: synthetic EXIF orientation (TC-03)', () => {
  const tmp = useTempDir('at03-orient')
  const rows = [1, 3, 6, 8].flatMap((n) => (['jpeg', 'webp'] as OutputFormat[]).map((format) => ({ n, format })))
  test.for(rows)('TC-03: orient-N.heic with N = $n -> $format is upright 600x400, Orientation absent or 1', async ({ n, format }, ctx) => {
    const src = heicFixture(`orient-${n}.heic`)
    if (!src) return ctx.skip(SKIP_SYNTHETIC)
    await assertUprightMarker(await convertOne(src, format, join(tmp(), 'out')))
  })
})

describe('AT-03 item 2: irot + EXIF double-rotation guard (TC-03)', () => {
  const tmp = useTempDir('at03-irot')
  const rows = [90, 180, 270].flatMap((deg) => (['jpeg', 'webp'] as OutputFormat[]).map((format) => ({ deg, format })))
  test.for(rows)('TC-03: irot-$deg-exif.heic -> $format is upright, not rotated twice', async ({ deg, format }, ctx) => {
    const src = heicFixture(`irot-${deg}-exif.heic`)
    if (!src) return ctx.skip(SKIP_IROT)
    await assertUprightMarker(await convertOne(src, format, join(tmp(), 'out')))
  })
})

describe('AT-03 item 3: real iPhone samples (TC-03)', () => {
  const tmp = useTempDir('at03-real')
  const rows = (['portrait', 'landscape'] as const).flatMap((kind) => (['jpeg', 'webp'] as OutputFormat[]).map((format) => ({ kind, format })))
  test.for(rows)('TC-03: real iPhone $kind sample -> $format matches the reference (aspect, size, MAE, channel means)', async ({ kind, format }, ctx) => {
    const src = heicFixture(`iphone-${kind}.HEIC`)
    const ref = heicFixture(`iphone-${kind}.reference.jpg`)
    if (!src || !ref) return ctx.skip(SKIP_REAL)
    const out = await convertOne(src, format, join(tmp(), 'out'))
    const o = await sharp(out).metadata()
    const r = await sharp(ref).autoOrient().toBuffer({ resolveWithObject: true })
    expect([o.width, o.height]).toEqual([r.info.width, r.info.height])
    if (kind === 'portrait') expect(o.height!).toBeGreaterThan(o.width!)
    else expect(o.width!).toBeGreaterThan(o.height!)
    expect(o.orientation === undefined || o.orientation === 1).toBe(true)
    expect(await downscaledMae(out, r.data, 64, Math.round((64 * r.info.height) / r.info.width))).toBeLessThan(REFERENCE_MAE)
    const statsOut = await sharp(out).toColourspace('srgb').stats()
    const statsRef = await sharp(r.data).toColourspace('srgb').stats()
    for (let c = 0; c < 3; c++) {
      expect(Math.abs(statsOut.channels[c].mean - statsRef.channels[c].mean)).toBeLessThan(CHANNEL_MEAN_TOLERANCE)
    }
  })
})

describe('AT-03 items 4-5: extensions and output restriction (TC-03 steps 6, 8)', () => {
  const tmp = useTempDir('at03-ext')

  test('TC-03: .HEIC, .heic, .heif, .HEIF are recognised as supported inputs (explicit and inside a folder)', async () => {
    const dir = join(tmp(), 'heic-names')
    await mkdir(dir, { recursive: true })
    const names = ['a.HEIC', 'b.heic', 'c.heif', 'd.HEIF']
    for (const n of names) await writeFile(join(dir, n), 'placeholder')
    const fromFolder = await expandPaths([dir])
    expect(fromFolder.files.map((f) => f.path).sort()).toEqual(names.map((n) => join(dir, n)).sort())
    expect(fromFolder.rejected).toEqual([])
    const explicit = await expandPaths(names.map((n) => join(dir, n)))
    expect(explicit.files).toHaveLength(4)
    expect(explicit.rejected).toEqual([])
  })

  test.each(['heic', 'heif'])('TC-03 / D-5: requesting "%s" as output format is rejected, no file written', async (format) => {
    const src = join(tmp(), 'x.png')
    await sharp({ create: { width: 8, height: 8, channels: 3, background: '#808080' } }).png().toFile(src)
    const out = join(tmp(), 'out')
    await mkdir(out, { recursive: true })
    await expect(convertBatch({ files: [{ path: src }], format: format as OutputFormat, outputDir: out })).rejects.toThrow(`Unsupported output format: ${format}`)
    expect(await listFiles(out)).toEqual([])
  })
})

describe('AT-03 / TC-05: HEIC error handling without samples', () => {
  const tmp = useTempDir('at03-err')

  test('TC-05: damaged HEIC containers (garbage, ftyp-only, truncated meta) -> error with reason, no output, batch completes', async () => {
    const dir = join(tmp(), 'src')
    await mkdir(dir, { recursive: true })
    const rnd = mulberry32(42)
    const garbage = Buffer.alloc(4096)
    for (let i = 0; i < garbage.length; i++) garbage[i] = Math.floor(rnd() * 256)
    const ftyp = Buffer.from('\0\0\0\x18ftypheic\0\0\0\0mif1heic', 'latin1')
    const truncatedMeta = Buffer.concat([ftyp, Buffer.from('\0\0\x01\0meta\0\0\0\0\0\0\0\x21hdlr', 'latin1'), garbage.subarray(0, 64)])
    const files = {
      'garbage.heic': garbage,
      'ftyp-only.heic': ftyp,
      'ftyp-plus-garbage.HEIC': Buffer.concat([ftyp, garbage]),
      'truncated-meta.heif': truncatedMeta
    }
    for (const [name, data] of Object.entries(files)) await writeFile(join(dir, name), data)
    const out = join(tmp(), 'out')
    const result = await convertBatch({ files: Object.keys(files).map((n) => ({ path: join(dir, n) })), format: 'jpeg', outputDir: out })
    expect(result.status).toBe('completed')
    for (const f of result.files) {
      expect(f.status, f.sourcePath).toBe('error')
      expect((f.error ?? '').trim().length).toBeGreaterThan(0)
    }
    expect(await readdir(out)).toEqual([])
  })

  test('TC-03 support: a valid AVIF (HEIF container, AV1) is not mistaken for HEVC HEIC', async () => {
    const src = join(tmp(), 'x.avif')
    await sharp({ create: { width: 32, height: 32, channels: 3, background: { r: 200, g: 10, b: 10 } } }).avif().toFile(src)
    const out = await convertOne(src, 'png', join(tmp(), 'out'))
    expect(detectFormat(await readFile(out))).toBe('png')
    const p = await samplePixel(out, 16, 16)
    expect(meanAbsoluteError(Buffer.from([p.r, p.g, p.b]), Buffer.from([200, 10, 10]))).toBeLessThan(12)
  })
})
