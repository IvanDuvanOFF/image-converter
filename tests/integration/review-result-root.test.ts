import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { afterEach, expect, test } from 'vitest'
import { convertBatch } from '../../src/core'
import { writeSolid } from '../helpers/fixtures'
import { makeTempDir, removeDir } from '../helpers/tmp'

let root: string | undefined

afterEach(async () => {
  if (root) await removeDir(root)
})

test('only a root receiving a successful output is returned when the first root is blocked', async () => {
  root = await makeTempDir('review-result-root')
  const first = await writeSolid(join(root, 'S1', 'x.jpg'), [10, 20, 30])
  const second = await writeSolid(join(root, 'S2', 'y.jpg'), [30, 20, 10])
  await writeFile(join(root, 'S1', 'converted'), 'blocker')

  const result = await convertBatch({ files: [{ path: first }, { path: second }], format: 'webp' })

  expect(result.files.map((file) => file.status)).toEqual(['error', 'done'])
  expect(result.outputRoots).toEqual([join(root, 'S2', 'converted')])
})
