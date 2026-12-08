/**
 * AT-02: format matrix and output naming.
 * Cases: TC-01 steps 1-5, 7; TC-02. AC-2, AC-3; D-5, Q-9.
 */
import { copyFile, mkdir, readFile, readdir } from 'node:fs/promises'
import { basename, join } from 'node:path'
import sharp from 'sharp'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { convertBatch, convertFile, OUTPUT_EXTENSIONS, type OutputFormat } from '../../src/core'
import { MATRIX_HEIGHT, MATRIX_WIDTH, writeJpegPhoto, writeMatrixSet, type MatrixSet } from '../helpers/fixtures'
import { detectFormat, downscaledMae, listFiles, samplePixel } from '../helpers/image'
import { makeTempDir, removeDir, useTempDir } from '../helpers/tmp'
import { attachIccToPng, decodeHeic } from '../../src/core/heif'

/**
 * Tolerances (fixed; must not be loosened to make tests pass):
 * - LOSSY_MAE: downscaled (64 x 48) mean absolute error, 0...255 scale, for every
 *   non-GIF output at the default quality 80. Downscaling averages away codec
 *   noise; a correct conversion of the photo-like picture lands well below 4,
 *   while a wrong orientation, channel swap or wrong frame is > 30.
 * - GIF_MAE: palette quantisation + dithering of a noisy photo; sanity only.
 * - PHOTO_MAE: TC-01 4000 x 3000 photo, compared at 400 x 300.
 */
const LOSSY_MAE = 6
const GIF_MAE = 20
const PHOTO_MAE = 6

const OUTPUTS: OutputFormat[] = ['webp', 'jpeg', 'png', 'avif', 'tiff', 'gif']
const SIGNATURE: Record<OutputFormat, string> = { webp: 'webp', jpeg: 'jpeg', png: 'png', avif: 'avif', tiff: 'tiff', gif: 'gif' }

describe('AT-02 item 1: JPG -> WebP (TC-01 steps 1-5)', () => {
  const tmp = useTempDir('at02-tc01')

  test('TC-01: photo-4000x3000.jpg -> WebP: one file, same base name, WebP signature, 4000x3000, MAE below tolerance', async () => {
    const src = await writeJpegPhoto(join(tmp(), 'src', 'photo-4000x3000.jpg'), 4000, 3000)
    const out = join(tmp(), 'out')
    const result = await convertBatch({ files: [{ path: src }], format: 'webp', outputDir: out })
    expect(result.status).toBe('completed')
    expect(result.files[0].status).toBe('done')
    expect(await readdir(out)).toEqual(['photo-4000x3000.webp'])
    expect(result.files[0].outputPath).toBe(join(out, 'photo-4000x3000.webp'))
    const buf = await readFile(join(out, 'photo-4000x3000.webp'))
    expect(detectFormat(buf)).toBe('webp')
    const meta = await sharp(buf).metadata()
    expect([meta.width, meta.height]).toEqual([4000, 3000])
    expect(await downscaledMae(src, buf, 400, 300)).toBeLessThan(PHOTO_MAE)
  })
})

describe('AT-02 item 2: output naming (TC-01 step 7)', () => {
  const tmp = useTempDir('at02-naming')

  // Extension case: DEV-02 decided output extensions are always lower case (OQ-2) -> exact assertion.
  test.each([
    ['my.photo.v2.jpg', 'my.photo.v2.webp'],
    ['фото отпуск.jpg', 'фото отпуск.webp'],
    ['UPPER.JPG', 'UPPER.webp'],
    ['photo.jpeg', 'photo.webp']
  ])('TC-01 step 7: %s -> %s (base name byte-for-byte, lower-case extension)', async (name, expected) => {
    const base = join(tmp(), 'base.jpg')
    await writeJpegPhoto(base, MATRIX_WIDTH, MATRIX_HEIGHT)
    const src = join(tmp(), 'src', name)
    await mkdir(join(tmp(), 'src'), { recursive: true })
    await copyFile(base, src)
    const out = join(tmp(), 'out')
    const result = await convertBatch({ files: [{ path: src }], format: 'webp', outputDir: out })
    expect(result.files[0].status).toBe('done')
    const names = await readdir(out)
    expect(names).toEqual([expected])
    expect(Buffer.from(names[0], 'utf8').equals(Buffer.from(expected.normalize('NFC'), 'utf8'))).toBe(true)
    expect(basename(result.files[0].outputPath!)).toBe(expected)
  })
})

describe('AT-02 items 3-5: format matrix (TC-02)', () => {
  let root: string
  let set: MatrixSet
  const heicReferences = new Map<string, Buffer>()

  beforeAll(async () => {
    root = await makeTempDir('at02-matrix')
    set = await writeMatrixSet(join(root, 'matrix'))
    for (const input of [set.heic, set.heif]) {
      if (!input) continue
      const decoded = await decodeHeic(await readFile(input))
      const png = await sharp(decoded.data, { raw: { width: decoded.width, height: decoded.height, channels: 4 } }).png().toBuffer()
      heicReferences.set(input, decoded.icc ? attachIccToPng(png, decoded.icc) : png)
    }
  })
  afterAll(async () => {
    await removeDir(root)
  })

  type Row = { label: string; key: keyof MatrixSet; heic?: boolean }
  const INPUTS: Row[] = [
    { label: 'JPEG', key: 'jpg' },
    { label: 'PNG (RGBA)', key: 'png' },
    { label: 'WebP lossy', key: 'webpLossy' },
    { label: 'WebP lossless', key: 'webpLossless' },
    { label: 'AVIF', key: 'avif' },
    { label: 'GIF', key: 'gif' },
    { label: 'TIFF', key: 'tif' },
    { label: 'SVG', key: 'svg' },
    { label: 'HEIC', key: 'heic', heic: true },
    { label: 'HEIF', key: 'heif', heic: true }
  ]
  const rows = INPUTS.flatMap((input) => OUTPUTS.map((output) => ({ ...input, output })))

  test.for(rows)('TC-02: $label -> $output', async ({ key, output, heic }, ctx) => {
    const src = set[key] as string | null
    if (heic && !src) {
      ctx.skip(
        'HEIC/HEIF matrix input absent: tests/fixtures/heic/src.heic|src.heif not provided (no HEVC encoder available to generate it; fixtures.md HEIC set). AC-3 partially covered.'
      )
      return
    }
    const out = join(root, `out-${key}-${output}`)
    const result = await convertBatch({ files: [{ path: src! }], format: output, outputDir: out })
    expect(result.status).toBe('completed')
    expect(result.files[0].status, result.files[0].error).toBe('done')
    const outPath = result.files[0].outputPath!
    expect(outPath.endsWith(OUTPUT_EXTENSIONS[output])).toBe(true)
    const buf = await readFile(outPath)
    expect(detectFormat(buf)).toBe(SIGNATURE[output])
    const meta = await sharp(buf).metadata() // decodable
    const reference = heic ? heicReferences.get(src!)! : src!
    const srcMeta = await sharp(reference).metadata()
    expect([meta.width, meta.height]).toEqual([srcMeta.width, srcMeta.height])
    const mae = await downscaledMae(reference, buf)
    expect(mae).toBeLessThan(output === 'gif' ? GIF_MAE : LOSSY_MAE)
  })

  // Alpha: transparent left half of src.png; sample (10, 10) transparent and (200, 100) opaque.
  test.each(['webp', 'png', 'avif', 'tiff', 'gif'] as OutputFormat[])(
    'TC-02 steps 6-7: RGBA PNG -> %s keeps transparency',
    async (output) => {
      const out = join(root, `alpha-${output}`)
      const result = await convertBatch({ files: [{ path: set.png }], format: output, outputDir: out })
      expect(result.files[0].status).toBe('done')
      const meta = await sharp(result.files[0].outputPath!).metadata()
      expect(meta.hasAlpha).toBe(true)
      expect((await samplePixel(result.files[0].outputPath!, 10, 10)).a).toBe(0)
      expect((await samplePixel(result.files[0].outputPath!, 200, 100)).a).toBe(255)
    }
  )

  test('TC-02 step 7: RGBA PNG -> JPEG has no alpha (background colour not asserted, OQ-3)', async () => {
    const out = join(root, 'alpha-jpeg')
    const result = await convertBatch({ files: [{ path: set.png }], format: 'jpeg', outputDir: out })
    expect(result.files[0].status).toBe('done')
    const meta = await sharp(result.files[0].outputPath!).metadata()
    expect(meta.hasAlpha).toBe(false)
    expect(meta.channels).toBe(3)
  })

  test.each(['heic', 'heif', 'bmp', 'ico'])(
    'AT-02 item 5 (D-5, Q-9): output format "%s" is rejected through the module boundary, no file written',
    async (format) => {
      const out = join(root, `reject-${format}`)
      await mkdir(out, { recursive: true })
      await expect(convertBatch({ files: [{ path: set.jpg }], format: format as OutputFormat, outputDir: out })).rejects.toThrow(
        /format/i
      )
      expect(await listFiles(out)).toEqual([])
      const single = await convertFile(set.jpg, { format: format as OutputFormat, outputDir: out })
      expect(single.ok).toBe(false)
      expect(await listFiles(out)).toEqual([])
    }
  )
})
