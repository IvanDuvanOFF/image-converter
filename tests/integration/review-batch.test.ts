/** TW-02: spec v5 D-10; RI-06 batch-start recovery; RI-07 cancellation. */
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { convertBatch, expandPaths, type BatchProgressEvent } from '../../src/core'
import { releaseTemporaryFile, temporaryPath, trackTemporaryFile } from '../../src/core/output'
import { message } from '../../src/shared/messages'
import { writeSolid } from '../helpers/fixtures'
import { sha256File } from '../helpers/image'
import { useTempDir } from '../helpers/tmp'

const tmp = useTempDir('tw02-batch')
test('RI-01: rejected explicit paths carry stable codes and Russian user messages', async () => {
  const unsupported = join(tmp(), 'notes.txt')
  const missing = join(tmp(), 'missing.png')
  await writeFile(unsupported, 'not an image')
  const result = await expandPaths([unsupported, missing])
  expect(result.files).toEqual([])
  expect(result.rejected.map((entry) => entry.problem)).toEqual([
    { code: 'unsupported-file-type', extension: '.txt' }, { code: 'path-not-found' }
  ])
  expect(result.rejected.map((entry) => message(entry.problem))).toEqual([
    'Тип файла не поддерживается (.txt)', 'Файл или папка не найдены'
  ])
})
test.each(['converted', 'Converted', 'CONVERTED'])(
  'D-10: nested %s excluded at every depth; explicitly dropped root included', async (name) => {
    const root = join(tmp(), 'drop')
    const keep = await writeSolid(join(root, 'keep.jpg'), [10, 20, 30])
    const nested = await writeSolid(join(root, 'sub', name, 'old.jpg'), [20, 30, 40])
    await writeSolid(join(root, name, 'old.jpg'), [20, 30, 40])
    const result = await expandPaths([root])
    expect(result.files.map((file) => file.path)).toEqual([keep])
    expect(result.rejected).toEqual([])
    const explicit = await expandPaths([join(root, 'sub', name)])
    expect(explicit.files.map((file) => file.path)).toEqual([nested])
    expect(explicit.files[0].sourceRoot).toBe(join(root, 'sub', name))
  })

test('RI-06: batch-start removes stale converter temps before processing, protects other names, sources, active files and directories', async () => {
  const out = join(tmp(), 'out')
  await mkdir(out)
  const stale = temporaryPath(out, '.webp')
  await writeFile(stale, 'partial output')
  const source = await writeSolid(temporaryPath(out, '.png'), [100, 20, 60])
  const hash = await sha256File(source)
  const active = temporaryPath(out, '.png')
  await writeFile(active, 'in progress')
  const otherNames = ['ordinary.tmp.webp', '.image-converter-not-a-uuid.tmp.png', '.image-converter-write-test-probe.tmp', 'photo.webp']
  for (const name of otherNames) await writeFile(join(out, name), 'untouched')
  const directory = temporaryPath(out, '.png')
  await mkdir(directory)
  await writeFile(join(directory, 'child'), 'untouched')
  trackTemporaryFile(active)
  let startFiles: string[] | undefined
  // Capture before the first conversion, not just after normal finally cleanup.
  let inspected: Promise<void> | undefined
  try {
    const result = await convertBatch({ files: [{ path: source }], format: 'webp', outputDir: out }, {
      onProgress: (event) => {
        if (event.type === 'batch-start') inspected = readdir(out).then((names) => { startFiles = names })
      }
    })
    await inspected
    expect(startFiles).toBeDefined()
    expect(startFiles).not.toContain(stale.split(/[\\/]/).at(-1))
    expect(result.files[0].status).toBe('done')
    expect(await sha256File(source)).toBe(hash)
    expect(await readFile(active, 'utf8')).toBe('in progress')
    for (const name of otherNames) expect(await readFile(join(out, name), 'utf8')).toBe('untouched')
    expect(await readFile(join(directory, 'child'), 'utf8')).toBe('untouched')
  } finally { releaseTemporaryFile(active) }
})

test('RI-07: abort on processing lets the in-flight file finish and cancels pending files', async () => {
  const files = await Promise.all([0, 1, 2].map((n) => writeSolid(join(tmp(), `src${n}.png`), [n * 50, 20, 100])))
  const hashes = await Promise.all(files.map(sha256File))
  const controller = new AbortController()
  const events: BatchProgressEvent[] = []
  const out = join(tmp(), 'out')
  const result = await convertBatch({ files: files.map((path) => ({ path })), format: 'webp', outputDir: out, concurrency: 1 }, {
    signal: controller.signal,
    batchId: '00000000-0000-0000-0000-000000000001',
    onProgress: (event) => {
      events.push(event)
      if (event.type === 'file-progress' && event.status === 'processing') controller.abort()
    }
  })
  expect(result.status).toBe('cancelled')
  expect([result.succeeded, result.failed, result.cancelled]).toEqual([1, 0, 2])
  expect(result.files.map((file) => file.status)).toEqual(['done', 'cancelled', 'cancelled'])
  for (const file of result.files.slice(1)) {
    expect(file.problem?.code).toBe('cancelled')
    expect(message(file.problem)).toBe('Отменено')
    expect(file.outputPath).toBeUndefined()
  }
  expect(events[0]).toMatchObject({ type: 'batch-start', files: files.map((path, index) => ({ index, sourcePath: path, status: 'pending' })) })
  expect(events.filter((event) => event.type === 'file-progress').map((event) => [event.index, event.status, event.completed])).toEqual([
    [0, 'processing', 0], [0, 'done', 1], [1, 'cancelled', 2], [2, 'cancelled', 3]
  ])
  expect(events.at(-1)).toMatchObject({ type: 'batch-end', result })
  expect(await readdir(out)).toEqual(['src0.webp'])
  expect(await Promise.all(files.map(sha256File))).toEqual(hashes)
})

test('RI-07: pre-aborted batch cancels every pending file without output', async () => {
  const source = await writeSolid(join(tmp(), 'src.png'), [50, 50, 50])
  const controller = new AbortController()
  controller.abort()
  const out = join(tmp(), 'out')
  const result = await convertBatch({ files: [{ path: source }], format: 'png', outputDir: out }, { signal: controller.signal })
  expect(result).toMatchObject({ status: 'cancelled', succeeded: 0, failed: 0, cancelled: 1 })
  expect(result.files[0]).toMatchObject({ status: 'cancelled', problem: { code: 'cancelled' } })
  expect(await readdir(out)).toEqual([])
})
