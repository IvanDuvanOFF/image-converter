/**
 * AT-05: batch error isolation and progress.
 * Cases: TC-05 steps 1-6; TC-06. AC-6, AC-8 (core-level progress reporting).
 */
import { existsSync } from 'node:fs'
import { mkdir, readdir } from 'node:fs/promises'
import { basename, join } from 'node:path'
import sharp from 'sharp'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { convertBatch, type BatchProgressEvent, type BatchResult } from '../../src/core'
import { writeBrokenSet, writeMatrixSet, writeSolid, writeUnsupportedSet, type BrokenSet, type MatrixSet } from '../helpers/fixtures'
import { diffSnapshots, snapshotFolder, type Snapshot } from '../helpers/image'
import { makeTempDir, removeDir } from '../helpers/tmp'
import { message } from '../../src/shared/messages'

/** Upper bound for a whole small batch; the call must complete, never hang. */
const BATCH_TIMEOUT_MS = 60_000

let root: string
let srcDir: string
let matrix: MatrixSet
let broken: BrokenSet
let bmp: string
let before: Snapshot

beforeEach(async () => {
  root = await makeTempDir('at05')
  srcDir = join(root, 'src')
  matrix = await writeMatrixSet(join(srcDir, 'matrix'))
  broken = await writeBrokenSet(join(srcDir, 'broken'))
  bmp = (await writeUnsupportedSet(join(srcDir, 'unsupported'))).bmp
  before = await snapshotFolder(srcDir)
})

afterEach(async () => {
  // AT-05 item 8: sources unchanged after every scenario (hash, size, mtime).
  try {
    expect(diffSnapshots(before, await snapshotFolder(srcDir))).toEqual({ added: [], removed: [], changed: [] })
  } finally {
    await removeDir(root)
  }
})

function withTimeout<T>(p: Promise<T>): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`batch did not complete within ${BATCH_TIMEOUT_MS} ms`)), BATCH_TIMEOUT_MS))
  ])
}

const validFiles = (): string[] => [matrix.jpg, matrix.png, matrix.webpLossy, matrix.gif]
const brokenFiles = (): string[] => [broken.truncatedJpg, broken.emptyPng, broken.textAsPng, broken.garbageHeic, broken.badSvg, bmp]

async function assertMixed(result: BatchResult, valid: string[], bad: string[], out: string): Promise<void> {
  expect(result.status).toBe('completed')
  const byPath = new Map(result.files.map((f) => [f.sourcePath, f]))
  for (const v of valid) {
    const f = byPath.get(v)!
    expect(f.status, `${v}: ${f.error}`).toBe('done')
    expect(existsSync(f.outputPath!)).toBe(true)
    await sharp(f.outputPath!).metadata() // decodable
  }
  for (const b of bad) {
    const f = byPath.get(b)!
    expect(f.status, b).toBe('error')
    expect(typeof f.error).toBe('string')
    expect(f.error!.trim().length, b).toBeGreaterThan(0)
  }
  // Item 4 (provisional, OQ-5; DEV-02: temp file removed): no output of any kind for failed files.
  const names = (await readdir(out)).sort()
  const expected = valid.map((v) => basename(byPath.get(v)!.outputPath!)).sort()
  expect(names).toEqual(expected)
  expect(new Set(expected).size).toBe(valid.length)
}

describe('AT-05 items 1-4: mixed batches (TC-05)', () => {
  test('TC-05 steps 1-4: 4 valid + broken/unsupported set (truncated JPEG, 0-byte PNG, text as PNG, random HEIC, bad SVG, BMP) -> WebP', async () => {
    const out = join(root, 'out')
    const files = [...validFiles(), ...brokenFiles()]
    const result = await withTimeout(convertBatch({ files: files.map((path) => ({ path })), format: 'webp', outputDir: out }))
    await assertMixed(result, validFiles(), brokenFiles(), out)
    expect(result.succeeded).toBe(4)
    expect(result.failed).toBe(6)
  })

  test('TC-05 step 5: broken file first', async () => {
    const out = join(root, 'out')
    const files = [broken.truncatedJpg, ...validFiles()]
    const result = await withTimeout(convertBatch({ files: files.map((path) => ({ path })), format: 'webp', outputDir: out }))
    await assertMixed(result, validFiles(), [broken.truncatedJpg], out)
  })

  test('TC-05 step 5: broken file last', async () => {
    const out = join(root, 'out')
    const files = [...validFiles(), broken.textAsPng]
    const result = await withTimeout(convertBatch({ files: files.map((path) => ({ path })), format: 'webp', outputDir: out }))
    await assertMixed(result, validFiles(), [broken.textAsPng], out)
  })

  test('TC-05 step 6: all files broken -> every file error, batch completes, no output files', async () => {
    const out = join(root, 'out')
    const result = await withTimeout(convertBatch({ files: brokenFiles().map((path) => ({ path })), format: 'webp', outputDir: out }))
    expect(result.status).toBe('completed')
    expect(result.files.every((f) => f.status === 'error' && (f.error ?? '').trim().length > 0)).toBe(true)
    expect(result.failed).toBe(brokenFiles().length)
    const names = existsSync(out) ? await readdir(out) : []
    expect(names).toEqual([])
  })

  test('AT-05 item 5 (OQ-5): truncated JPEG gives the same documented result (error) on two runs', async () => {
    const kinds: string[] = []
    for (let i = 0; i < 2; i++) {
      const out = join(root, `out-${i}`)
      const result = await withTimeout(convertBatch({ files: [{ path: broken.truncatedJpg }], format: 'webp', outputDir: out }))
      kinds.push(result.files[0].status)
      expect(result.files[0].problem?.code).toBe('unsupported-or-damaged')
      expect(message(result.files[0].problem)).toBe('Формат изображения не поддерживается или файл повреждён')
      expect(await readdir(out)).toEqual([])
    }
    expect(kinds).toEqual(['error', 'error'])
  })
})

describe('AT-05 item 6: progress notifications (TC-06)', () => {
  test('TC-06: 10 valid + 2 broken: pending -> one final state each, monotonic count to 12, result 10 done / 2 error, outputs exist', async () => {
    const dir = join(srcDir, 'progress')
    await mkdir(dir, { recursive: true })
    const valid: string[] = []
    for (let i = 0; i < 10; i++) valid.push(await writeSolid(join(dir, `v${i}.png`), [i * 25, 100, 200 - i * 10]))
    before = await snapshotFolder(srcDir)
    const files = [...valid.slice(0, 5), broken.emptyPng, ...valid.slice(5), broken.truncatedJpg]
    const events: BatchProgressEvent[] = []
    const out = join(root, 'out')
    const result = await withTimeout(
      convertBatch({ files: files.map((path) => ({ path })), format: 'webp', outputDir: out, concurrency: 3 }, { onProgress: (e) => events.push(structuredClone(e)) })
    )

    const start = events[0]
    expect(start.type).toBe('batch-start')
    if (start.type !== 'batch-start') return
    expect(start.total).toBe(12)
    expect(start.files.map((f) => f.status)).toEqual(new Array(12).fill('pending'))
    expect(start.files.map((f) => f.sourcePath)).toEqual(files)
    expect(events.filter((e) => e.type === 'batch-start')).toHaveLength(1)
    expect(events.at(-1)?.type).toBe('batch-end')
    expect(events.filter((e) => e.type === 'batch-end')).toHaveLength(1)

    const progress = events.filter((e): e is Extract<BatchProgressEvent, { type: 'file-progress' }> => e.type === 'file-progress')
    const finals = new Map<number, (typeof progress)[number]>()
    let lastCompleted = 0
    for (const e of progress) {
      expect(e.completed).toBeGreaterThanOrEqual(lastCompleted)
      lastCompleted = e.completed
      expect(finals.has(e.index), `index ${e.index} changed after its final state`).toBe(false)
      if (e.status === 'done') {
        expect(typeof e.outputPath).toBe('string')
        finals.set(e.index, e)
      } else if (e.status === 'error') {
        expect((e.error ?? '').trim().length).toBeGreaterThan(0)
        finals.set(e.index, e)
      } else {
        expect(e.status).toBe('processing')
      }
    }
    expect(lastCompleted).toBe(12)
    expect(finals.size).toBe(12)
    expect([...finals.values()].filter((e) => e.status === 'done')).toHaveLength(10)
    expect([...finals.values()].filter((e) => e.status === 'error').map((e) => e.index).sort((a, b) => a - b)).toEqual([5, 11])

    expect(result.total).toBe(12)
    expect(result.succeeded).toBe(10)
    expect(result.failed).toBe(2)
    for (const f of result.files) {
      expect(f.status).toBe(finals.get(f.index)!.status)
      if (f.status === 'done') expect(existsSync(f.outputPath!)).toBe(true)
    }
    const end = events.at(-1)
    if (end?.type === 'batch-end') expect(end.result).toEqual(result)
  })
})

describe('AT-05 item 7: empty batch (TC-06)', () => {
  test('TC-06: 0 files -> completes with 0/0, no output folder created, no throw', async () => {
    const out = join(root, 'never-created')
    const events: BatchProgressEvent[] = []
    const result = await convertBatch({ files: [], format: 'webp', outputDir: out }, { onProgress: (e) => events.push(e) })
    expect(['completed', 'rejected']).toContain(result.status)
    expect(result.total).toBe(0)
    expect(result.succeeded).toBe(0)
    expect(result.failed).toBe(0)
    expect(result.files).toEqual([])
    expect(existsSync(out)).toBe(false)
    expect(events.some((e) => e.type === 'file-progress')).toBe(false)
  })
})
