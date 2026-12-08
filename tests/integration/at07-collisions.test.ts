/**
 * AT-07: name collisions `name (N).ext`.
 * Cases: TC-08. AC-10, D-6.
 *
 * Provisional expectations follow the DEV-02 decisions: lowest free N
 * (`photo (1)` when `photo` and `photo (2)` exist) and literal D-6 for
 * `photo (1).jpg` -> `photo (1) (1).webp` (OQ-6).
 */
import { existsSync } from 'node:fs'
import { mkdir, readdir, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { convertBatch, defaultConcurrency, MAX_CONCURRENCY, type BatchResult } from '../../src/core'
import { writeSolid } from '../helpers/fixtures'
import { closeTo, samplePixel, sha256File } from '../helpers/image'
import { makeTempDir, removeDir } from '../helpers/tmp'

/** Solid colours survive WebP coding within this per-channel tolerance. */
const COLOUR_TOLERANCE = 12

let root: string
let out: string
let preexisting: Map<string, string>

beforeEach(async () => {
  root = await makeTempDir('at07')
  out = join(root, 'out')
  await mkdir(out, { recursive: true })
  preexisting = new Map()
})

afterEach(async () => {
  try {
    // AT-07 item 1: pre-existing outputs unchanged in every scenario.
    for (const [name, hash] of preexisting) expect(await sha256File(join(out, name)), name).toBe(hash)
    // AT-07 item 5: no temporary files remain.
    if (existsSync(out)) expect((await readdir(out)).filter((n) => n.startsWith('.') || n.includes('.tmp'))).toEqual([])
  } finally {
    await removeDir(root)
  }
})

/** Create a pre-existing output file with known bytes and remember its hash. */
async function existing(name: string): Promise<void> {
  const p = join(out, name)
  await writeFile(p, `pre-existing ${name}\n`)
  preexisting.set(name, await sha256File(p))
}

/** AT-07 item 4: every reported output path is the file actually created (exact name on disk). */
async function assertReportedPathsExist(result: BatchResult): Promise<void> {
  for (const f of result.files) {
    expect(f.status, f.error).toBe('done')
    expect(existsSync(f.outputPath!)).toBe(true)
    expect(await readdir(join(f.outputPath!, '..'))).toContain(basename(f.outputPath!))
  }
}

async function convert(files: string[], concurrency?: number): Promise<BatchResult> {
  const result = await convertBatch({ files: files.map((path) => ({ path })), format: 'webp', outputDir: out, concurrency })
  await assertReportedPathsExist(result)
  return result
}

describe('AT-07 item 2: scenarios with exact expected names (TC-08)', () => {
  test('TC-08 step 1: existing photo.webp -> new photo (1).webp', async () => {
    await existing('photo.webp')
    const src = await writeSolid(join(root, 'src', 'photo.jpg'), [200, 30, 30])
    const r = await convert([src])
    expect(basename(r.files[0].outputPath!)).toBe('photo (1).webp')
    expect((await readdir(out)).sort()).toEqual(['photo (1).webp', 'photo.webp'])
  })

  test('TC-08 step 2: existing photo.webp, photo (1).webp -> new photo (2).webp', async () => {
    await existing('photo.webp')
    await existing('photo (1).webp')
    const src = await writeSolid(join(root, 'src', 'photo.jpg'), [200, 30, 30])
    const r = await convert([src])
    expect(basename(r.files[0].outputPath!)).toBe('photo (2).webp')
  })

  test('TC-08 step 3 (provisional OQ-6, DEV-02: lowest free N): existing photo.webp, photo (2).webp -> new photo (1).webp', async () => {
    await existing('photo.webp')
    await existing('photo (2).webp')
    const src = await writeSolid(join(root, 'src', 'photo.jpg'), [200, 30, 30])
    const r = await convert([src])
    expect(basename(r.files[0].outputPath!)).toBe('photo (1).webp')
  })

  test('TC-08 step 4: same batch a/photo.jpg + b/photo.png -> photo.webp and photo (1).webp, contents traceable', async () => {
    const red: [number, number, number] = [220, 20, 20]
    const blue: [number, number, number] = [20, 20, 220]
    const a = await writeSolid(join(root, 'a', 'photo.jpg'), red)
    const b = await writeSolid(join(root, 'b', 'photo.png'), blue)
    const r = await convert([a, b])
    expect(r.files.map((f) => basename(f.outputPath!)).sort()).toEqual(['photo (1).webp', 'photo.webp'])
    expect(closeTo(await samplePixel(r.files[0].outputPath!, 16, 16), red, COLOUR_TOLERANCE)).toBe(true)
    expect(closeTo(await samplePixel(r.files[1].outputPath!, 16, 16), blue, COLOUR_TOLERANCE)).toBe(true)
  })

  const parallelism = [
    { label: 'sequential (concurrency 1)', concurrency: 1 },
    { label: `default (${defaultConcurrency()})`, concurrency: undefined },
    { label: `maximum (${MAX_CONCURRENCY})`, concurrency: MAX_CONCURRENCY }
  ]
  test.for(parallelism)('TC-08 step 5 (TP-3): 10 sources -> photo.webp ... photo (9).webp, 10 distinct valid files, $label', async ({ concurrency }) => {
    const sources: { path: string; rgb: [number, number, number] }[] = []
    for (let i = 0; i < 10; i++) {
      const rgb: [number, number, number] = [i * 25, 255 - i * 25, (i * 70) % 256]
      sources.push({ path: await writeSolid(join(root, `d${i}`, 'photo.jpg'), rgb), rgb })
    }
    const r = await convert(
      sources.map((s) => s.path),
      concurrency
    )
    const expected = ['photo.webp', ...Array.from({ length: 9 }, (_, i) => `photo (${i + 1}).webp`)].sort()
    expect((await readdir(out)).sort()).toEqual(expected)
    expect(r.files.map((f) => basename(f.outputPath!)).sort()).toEqual(expected)
    expect(new Set(await Promise.all(r.files.map((f) => sha256File(f.outputPath!)))).size).toBe(10)
    for (const f of r.files) {
      const p = await samplePixel(f.outputPath!, 16, 16)
      expect(closeTo(p, sources[f.index].rgb, COLOUR_TOLERANCE), `${basename(f.outputPath!)} traceable to source #${f.index}`).toBe(true)
    }
  })

  test('TC-08 step 6 (provisional OQ-6, DEV-02 literal D-6): photo (1).jpg with existing photo (1).webp -> photo (1) (1).webp', async () => {
    await existing('photo (1).webp')
    const src = await writeSolid(join(root, 'src', 'photo (1).jpg'), [30, 200, 30])
    const r = await convert([src])
    expect(basename(r.files[0].outputPath!)).toBe('photo (1) (1).webp')
  })

  test('TC-08 step 7: running the same batch twice -> second run gets (1) names', async () => {
    const a = await writeSolid(join(root, 'src', 'photo.jpg'), [200, 30, 30])
    const b = await writeSolid(join(root, 'src', 'other.png'), [30, 30, 200])
    const first = await convert([a, b])
    expect(first.files.map((f) => basename(f.outputPath!))).toEqual(['photo.webp', 'other.webp'])
    for (const f of first.files) preexisting.set(basename(f.outputPath!), await sha256File(f.outputPath!))
    const second = await convert([a, b])
    expect(second.files.map((f) => basename(f.outputPath!))).toEqual(['photo (1).webp', 'other (1).webp'])
  })
})

describe('AT-07 item 3: case sensitivity (TC-08 OS-specific step)', () => {
  test('TC-08: existing PHOTO.webp, convert photo.jpg -> Windows/macOS: photo (1).webp; Linux: photo.webp; PHOTO.webp unchanged', async () => {
    await existing('PHOTO.webp')
    const src = await writeSolid(join(root, 'src', 'photo.jpg'), [200, 30, 30])
    const r = await convert([src])
    const caseInsensitive = process.platform === 'win32' || process.platform === 'darwin'
    expect(basename(r.files[0].outputPath!)).toBe(caseInsensitive ? 'photo (1).webp' : 'photo.webp')
    expect((await readdir(out)).sort()).toEqual(caseInsensitive ? ['PHOTO.webp', 'photo (1).webp'] : ['PHOTO.webp', 'photo.webp'])
  })
})
