/**
 * AT-04: quality setting.
 * Cases: TC-04 steps 1-5. AC-4.
 *
 * Documented behaviour (DEV-02 decision, answers OQ-4 for the core): quality is an
 * integer 1...100, default 80; out-of-range values are clamped, non-integers are
 * rounded, a missing or non-number value gives 80. PNG, GIF and TIFF ignore it.
 */
import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, test } from 'vitest'
import { convertBatch, DEFAULT_QUALITY, QUALITY_MAX, QUALITY_MIN, type OutputFormat } from '../../src/core'
import { writeJpegPhoto, writePngPhoto } from '../helpers/fixtures'
import { sha256File } from '../helpers/image'
import { makeTempDir, removeDir } from '../helpers/tmp'

let root: string
let sources: { label: string; path: string }[]
let counter = 0

beforeAll(async () => {
  root = await makeTempDir('at04')
  sources = [
    // photo-4000x3000.jpg downscaled to 1920 x 1440 (AT-04 item 1 allows >= 1920 px wide) to keep AVIF runtime reasonable.
    { label: 'photo-1920x1440.jpg', path: await writeJpegPhoto(join(root, 'src', 'photo-1920x1440.jpg'), 1920, 1440, 95) },
    { label: 'photo-1920x1080.png', path: await writePngPhoto(join(root, 'src', 'photo-1920x1080.png'), 1920, 1080) }
  ]
})
afterAll(async () => {
  await removeDir(root)
})

/** Convert into a fresh folder; returns output path and size. */
async function convertAt(src: string, format: OutputFormat, quality: unknown): Promise<{ path: string; size: number }> {
  const out = join(root, 'out', String(counter++))
  const request: Parameters<typeof convertBatch>[0] = { files: [{ path: src }], format, outputDir: out }
  if (quality !== undefined) request.quality = quality as number
  const result = await convertBatch(request)
  expect(result.status).toBe('completed')
  expect(result.files[0].status, result.files[0].error).toBe('done')
  const path = result.files[0].outputPath!
  return { path, size: (await stat(path)).size }
}

const LOSSY: OutputFormat[] = ['jpeg', 'webp', 'avif']
const rows = LOSSY.flatMap((format) => [0, 1].map((s) => ({ format, s })))

describe('AT-04 items 1-2, 4: lossy outputs (TC-04 steps 1-3)', () => {
  test.for(rows)('TC-04: source #$s -> $format: sizes q30 < q60 < q90, min <= all <= max, default = q80', async ({ format, s }) => {
    const src = sources[s].path
    const q30 = await convertAt(src, format, 30)
    const q60 = await convertAt(src, format, 60)
    const q90 = await convertAt(src, format, 90)
    expect(q30.size, `${sources[s].label} ${format}`).toBeLessThan(q60.size)
    expect(q60.size).toBeLessThan(q90.size)
    const min = await convertAt(src, format, QUALITY_MIN)
    const max = await convertAt(src, format, QUALITY_MAX)
    for (const x of [q30, q60, q90]) {
      expect(min.size).toBeLessThanOrEqual(x.size)
      expect(x.size).toBeLessThanOrEqual(max.size)
    }
    // Item 4: no quality given -> same output as the documented default (80).
    const dflt = await convertAt(src, format, undefined)
    const q80 = await convertAt(src, format, DEFAULT_QUALITY)
    expect(DEFAULT_QUALITY).toBe(80)
    expect(dflt.size).toBe(q80.size)
    expect(await sha256File(dflt.path)).toBe(await sha256File(q80.path))
  })
})

describe('AT-04 item 3: out-of-range quality is clamped (documented, OQ-4)', () => {
  // A small source keeps this fast; equality of bytes proves which setting was used.
  let small: string
  beforeAll(async () => {
    small = await writeJpegPhoto(join(root, 'src', 'small.jpg'), 320, 240)
  })

  test.for(LOSSY)('TC-04 step 4: %s: 0 and -5 -> as 1; 101 and 1000 -> as 100; 50.4 -> as 50; NaN/Infinity/"90" -> default 80', async (format) => {
    const hash = async (q: unknown): Promise<string> => sha256File((await convertAt(small, format, q)).path)
    const at1 = await hash(1)
    const at100 = await hash(100)
    const at50 = await hash(50)
    const at80 = await hash(80)
    expect(await hash(0)).toBe(at1)
    expect(await hash(-5)).toBe(at1)
    expect(await hash(101)).toBe(at100)
    expect(await hash(1000)).toBe(at100)
    expect(await hash(50.4)).toBe(at50)
    expect(await hash(Number.NaN)).toBe(at80)
    expect(await hash(Number.POSITIVE_INFINITY)).toBe(at80)
    expect(await hash('90')).toBe(at80)
  })
})

describe('AT-04 item 5: lossless outputs ignore quality (TC-04 step 5)', () => {
  let small: string
  beforeAll(async () => {
    small = await writeJpegPhoto(join(root, 'src', 'small-lossless.jpg'), 320, 240)
  })

  test.for(['png', 'gif', 'tiff'] as OutputFormat[])('TC-04 step 5: %s with quality 30 / 90 / 150 / none: success, identical output', async (format) => {
    const outs = [await convertAt(small, format, 30), await convertAt(small, format, 90), await convertAt(small, format, 150), await convertAt(small, format, undefined)]
    const hashes = await Promise.all(outs.map((o) => sha256File(o.path)))
    expect(new Set(hashes).size).toBe(1)
  })
})
