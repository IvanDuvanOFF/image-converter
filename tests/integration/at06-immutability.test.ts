/**
 * AT-06: source immutability.
 * Cases: TC-07 (all scenarios). AC-7, AC-10 (same-folder naming), Q-6.
 */
import { chmod, copyFile, readdir, stat } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { convertBatch, OUTPUT_FORMATS, type OutputFormat } from '../../src/core'
import { heicFixture, writeBrokenSet, writeMatrixSet, type MatrixSet } from '../helpers/fixtures'
import { diffSnapshots, sha256File, snapshotFolder } from '../helpers/image'
import { makeTempDir, removeDir } from '../helpers/tmp'

const NO_CHANGES = { added: [], removed: [], changed: [] }

let root: string
let srcDir: string
let matrix: MatrixSet

beforeEach(async () => {
  root = await makeTempDir('at06')
  srcDir = join(root, 'sources')
  matrix = await writeMatrixSet(srcDir)
  await writeBrokenSet(srcDir)
  // Available HEIC samples are included (AT-06 item 1); none are generated.
  for (const name of ['iphone-portrait.HEIC', 'iphone-landscape.HEIC', 'orient-6.heic']) {
    const p = heicFixture(name)
    if (p) await copyFile(p, join(srcDir, name))
  }
})

afterEach(async () => {
  await removeDir(root)
})

async function allSourceFiles(): Promise<string[]> {
  return (await readdir(srcDir, { withFileTypes: true })).filter((e) => e.isFile()).map((e) => join(srcDir, e.name))
}

describe('AT-06 items 1, 5: convert everything to each output format (TC-07 steps 1, 5)', () => {
  test.for([...OUTPUT_FORMATS])('TC-07: all sources -> %s into a separate folder: source folder snapshot identical (incl. failed files)', async (format) => {
    const files = await allSourceFiles()
    const before = await snapshotFolder(srcDir)
    const result = await convertBatch({ files: files.map((path) => ({ path })), format, outputDir: join(root, `out-${format}`) })
    expect(result.status).toBe('completed')
    // Sanity: the broken set failed and the matrix set converted, so both paths were exercised.
    expect(result.failed).toBeGreaterThanOrEqual(5)
    expect(result.succeeded).toBeGreaterThanOrEqual(8)
    expect(diffSnapshots(before, await snapshotFolder(srcDir))).toEqual(NO_CHANGES)
  })
})

describe('AT-06 item 2: output folder = source folder, same format (TC-07 step 2, AC-10)', () => {
  const cases: { label: string; key: keyof MatrixSet | 'tiff'; format: OutputFormat; expected: string }[] = [
    { label: 'JPEG->JPEG', key: 'jpg', format: 'jpeg', expected: 'src (1).jpg' },
    { label: 'PNG->PNG', key: 'png', format: 'png', expected: 'src (1).png' },
    { label: 'WebP->WebP', key: 'webpLossy', format: 'webp', expected: 'src-lossy (1).webp' },
    { label: 'GIF->GIF', key: 'gif', format: 'gif', expected: 'src (1).gif' },
    // Output extension is .tiff (D-6), so the TIFF source is named src.tiff to produce a real collision.
    { label: 'TIFF->TIFF', key: 'tiff', format: 'tiff', expected: 'src (1).tiff' },
    { label: 'AVIF->AVIF', key: 'avif', format: 'avif', expected: 'src (1).avif' }
  ]
  test.for(cases)('TC-07 step 2: $label in the source folder -> "$expected", source hash unchanged', async ({ key, format, expected }) => {
    let src: string
    if (key === 'tiff') {
      src = join(srcDir, 'src.tiff')
      await copyFile(matrix.tif, src)
    } else {
      src = matrix[key] as string
    }
    const before = await snapshotFolder(srcDir)
    const result = await convertBatch({ files: [{ path: src }], format, outputDir: srcDir })
    expect(result.files[0].status, result.files[0].error).toBe('done')
    expect(basename(result.files[0].outputPath!)).toBe(expected)
    const diff = diffSnapshots(before, await snapshotFolder(srcDir))
    expect(diff).toEqual({ added: [expected], removed: [], changed: [] })
  })
})

describe('AT-06 item 3: default output folder (TC-07 step 3, Q-6)', () => {
  test('TC-07 step 3: no output folder -> source folder gains only converted/, all source hashes unchanged', async () => {
    const files = await allSourceFiles()
    const before = await snapshotFolder(srcDir)
    const result = await convertBatch({ files: files.map((path) => ({ path })), format: 'webp', outputDir: null })
    expect(result.status).toBe('completed')
    expect(result.outputRoots).toEqual([join(srcDir, 'converted')])
    const after = await snapshotFolder(srcDir, { exclude: (rel) => rel.startsWith('converted/') })
    expect(diffSnapshots(before, after)).toEqual({ added: ['converted/'], removed: [], changed: [] })
    for (const f of result.files.filter((x) => x.status === 'done')) {
      expect(f.outputPath!.startsWith(join(srcDir, 'converted'))).toBe(true)
    }
  })
})

describe('AT-06 item 4: read-only sources (TC-07 step 4)', () => {
  test('TC-07 step 4: read-only sources (Linux chmod 444 / Windows read-only attribute) convert; permissions unchanged', async () => {
    const files = [matrix.jpg, matrix.png, matrix.gif]
    const modesBefore: number[] = []
    const hashesBefore: string[] = []
    try {
      for (const f of files) {
        // On Windows, fs.chmod without write bits sets the read-only attribute.
        await chmod(f, 0o444)
        modesBefore.push((await stat(f)).mode)
        hashesBefore.push(await sha256File(f))
      }
      for (const m of modesBefore) expect(m & 0o222).toBe(0)
      const result = await convertBatch({ files: files.map((path) => ({ path })), format: 'webp', outputDir: join(root, 'out') })
      expect(result.succeeded).toBe(files.length)
      for (let i = 0; i < files.length; i++) {
        expect((await stat(files[i])).mode).toBe(modesBefore[i])
        expect(await sha256File(files[i])).toBe(hashesBefore[i])
      }
    } finally {
      for (const f of files) await chmod(f, 0o644).catch(() => undefined)
    }
  })
})
