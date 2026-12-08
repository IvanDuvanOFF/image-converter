/**
 * Regression for RI-15: `outputRoots` follows the batch plan order, not the
 * completion order of the concurrent lanes. The first file is large and the
 * later ones tiny, so with concurrency >= 2 the S2 file finishes before S1.
 */
import { join } from 'node:path'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { convertBatch, type BatchProgressEvent } from '../../src/core'
import { writePngPhoto, writeSolid } from '../helpers/fixtures'
import { makeTempDir, removeDir } from '../helpers/tmp'

let root: string
beforeEach(async () => {
  root = await makeTempDir('root-order')
})
afterEach(async () => {
  await removeDir(root)
})

test('RI-15: outputRoots are in plan order although the later root completes first', async () => {
  const big = await writePngPhoto(join(root, 'S1', 'big.png'), 2400, 1800)
  const small = await writeSolid(join(root, 'S2', 'small.png'), [10, 20, 30])
  const small2 = await writeSolid(join(root, 'S3', 'small2.png'), [30, 20, 10])
  const doneOrder: number[] = []
  const events: BatchProgressEvent[] = []
  const result = await convertBatch(
    { files: [{ path: big }, { path: small }, { path: small2 }], format: 'webp', outputDir: null, concurrency: 3 },
    {
      onProgress: (event) => {
        events.push(event)
        if (event.type === 'file-progress' && event.status === 'done') doneOrder.push(event.index)
      }
    }
  )
  expect(result.succeeded).toBe(3)
  // Precondition: completion order differs from plan order.
  expect(doneOrder[0]).not.toBe(0)
  expect(doneOrder.indexOf(0)).toBeGreaterThan(0)
  const expected = [join(root, 'S1', 'converted'), join(root, 'S2', 'converted'), join(root, 'S3', 'converted')]
  expect(result.outputRoots).toEqual(expected)
  const end = events.at(-1)
  expect(end?.type === 'batch-end' ? end.result.outputRoots : null).toEqual(expected)
})

test('RI-15: a root without successful files is omitted, order is preserved', async () => {
  const a = await writeSolid(join(root, 'A', 'a.png'), [1, 2, 3])
  const missing = join(root, 'B', 'missing.png')
  const c = await writeSolid(join(root, 'C', 'c.png'), [3, 2, 1])
  const result = await convertBatch({ files: [{ path: a }, { path: missing }, { path: c }], format: 'webp', outputDir: null, concurrency: 3 })
  expect(result.outputRoots).toEqual([join(root, 'A', 'converted'), join(root, 'C', 'converted')])
})
