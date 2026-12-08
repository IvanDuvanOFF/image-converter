/**
 * AT-09: output folder validation, default folder, remembered folder.
 * Cases: TC-10 steps 1-6; TC-11 steps 1-5; TC-16 step 7. AC-5 (support), Q-6,
 * error case "destination not writable".
 *
 * Unwritable folders: Windows icacls deny-write ACE for the current user,
 * Linux chmod 555 (skipped as root). Only on folders created by the test;
 * always restored in `finally`.
 */
import { existsSync } from 'node:fs'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { basename, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, test, type TestContext } from 'vitest'
import { convertBatch, DEFAULT_SETTINGS, SettingsStore, validateOutputFolder, type BatchProgressEvent, type BatchResult } from '../../src/core'
import { writeSolid } from '../helpers/fixtures'
import { diffSnapshots, listFiles, sha256File, snapshotFolder, type Snapshot } from '../helpers/image'
import { canWriteInto, makeUnwritable, restoreWritable, unwritableUnsupportedReason } from '../helpers/permissions'
import { makeTempDir, removeDir } from '../helpers/tmp'
import { message } from '../../src/shared/messages'

let root: string
let srcDir: string
let sources: string[]
let srcBefore: Snapshot

beforeEach(async () => {
  root = await makeTempDir('at09')
  srcDir = join(root, 'src')
  sources = [
    await writeSolid(join(srcDir, 'one.jpg'), [200, 0, 0]),
    await writeSolid(join(srcDir, 'two.png'), [0, 200, 0]),
    await writeSolid(join(srcDir, 'three.webp'), [0, 0, 200])
  ]
  srcBefore = await snapshotFolder(srcDir)
})
afterEach(async () => {
  await removeDir(root)
})

/** Runs `body` with `dir` unwritable; restores permissions even on failure. Skips if the precondition cannot be met. */
async function withUnwritable(ctx: TestContext, dir: string, body: () => Promise<void>): Promise<void> {
  const reason = unwritableUnsupportedReason()
  if (reason) return ctx.skip(reason)
  makeUnwritable(dir)
  try {
    if (canWriteInto(dir)) {
      return ctx.skip(`precondition not met: ${dir} is still writable after ${process.platform === 'win32' ? 'icacls /deny' : 'chmod 555'}`)
    }
    await body()
  } finally {
    restoreWritable(dir)
  }
}

function assertRejectedBeforeStart(result: BatchResult, events: BatchProgressEvent[], folderMention: string): void {
  expect(result.status).toBe('rejected')
  expect(result.problem).toEqual({ code: 'folder-not-writable', path: folderMention })
  expect(message(result.problem)).toBe(`Нет доступа к папке «${folderMention}»`)
  expect(result.files).toEqual([])
  expect(result.succeeded).toBe(0)
  expect(events.some((e) => e.type === 'batch-start' || e.type === 'file-progress')).toBe(false)
}

async function run(outputDir: string | null, files = sources): Promise<{ result: BatchResult; events: BatchProgressEvent[] }> {
  const events: BatchProgressEvent[] = []
  const result = await convertBatch({ files: files.map((path) => ({ path })), format: 'webp', outputDir }, { onProgress: (e) => events.push(e) })
  return { result, events }
}

async function assertSourcesUnchanged(): Promise<void> {
  const after = await snapshotFolder(srcDir, { exclude: (rel) => rel === 'converted/' || rel.startsWith('converted/') })
  expect(diffSnapshots(srcBefore, after)).toEqual({ added: [], removed: [], changed: [] })
}

describe('AT-09 items 1-6: unwritable destination (TC-10)', () => {
  test('TC-10 steps 1-2: unwritable OUT -> rejected before any file, one error naming the folder, OUT empty, sources unchanged', async (ctx) => {
    const out = join(root, 'OUT')
    await mkdir(out)
    await withUnwritable(ctx, out, async () => {
      const { result, events } = await run(out)
      assertRejectedBeforeStart(result, events, out)
      expect(await readdir(out)).toEqual([])
      expect(await validateOutputFolder(out)).toMatchObject({ ok: false })
      expect(await readdir(out)).toEqual([])
    })
    await assertSourcesUnchanged()
  })

  test('TC-10 step 3: destination is an existing regular file -> rejected before start; the file unchanged', async () => {
    const file = join(root, 'iam-a-file')
    await writeFile(file, 'not a folder\n')
    const hash = await sha256File(file)
    const { result, events } = await run(file)
    assertRejectedBeforeStart(result, events, file)
    expect(await sha256File(file)).toBe(hash)
    await assertSourcesUnchanged()
  })

  test('TC-10 step 4 (OQ-10, DEV-02: destination auto-created): missing OUT with writable parent -> created, full batch succeeds', async () => {
    const out = join(root, 'new', 'nested', 'OUT')
    const { result } = await run(out)
    expect(result.status).toBe('completed')
    expect(result.succeeded).toBe(sources.length)
    expect(await listFiles(out)).toEqual(['one.webp', 'three.webp', 'two.webp'])
  })

  test('TC-10 step 5: missing OUT with unwritable parent -> rejected before start', async (ctx) => {
    const parent = join(root, 'locked-parent')
    await mkdir(parent)
    const out = join(parent, 'OUT')
    await withUnwritable(ctx, parent, async () => {
      const { result, events } = await run(out)
      assertRejectedBeforeStart(result, events, out)
      expect(existsSync(out)).toBe(false)
      expect(await readdir(parent)).toEqual([])
    })
    await assertSourcesUnchanged()
  })

  test('TC-10 step 6: OUT becomes unwritable after the first file -> remaining files error with a reason, batch completes', async (ctx) => {
    const reason = unwritableUnsupportedReason()
    if (reason) return ctx.skip(reason)
    const out = join(root, 'OUT')
    await mkdir(out)
    const files = [...sources]
    for (let i = 0; i < 3; i++) files.push(await writeSolid(join(srcDir, `extra${i}.gif`), [i * 60, 60, 60]))
    srcBefore = await snapshotFolder(srcDir)
    let locked = false
    let permissionPreconditionFailed = false
    try {
      const events: BatchProgressEvent[] = []
      const result = await convertBatch(
        { files: files.map((path) => ({ path })), format: 'webp', outputDir: out, concurrency: 1 },
        {
          onProgress: (e) => {
            events.push(e)
            if (!locked && e.type === 'file-progress' && e.status === 'done') {
              makeUnwritable(out) // synchronous: the next file starts after this returns
              locked = true
              permissionPreconditionFailed = canWriteInto(out)
            }
          }
        }
      )
      expect(locked).toBe(true)
      if (permissionPreconditionFailed) return ctx.skip('TC-10 step 6 precondition unavailable: OUT remains writable after icacls /deny or chmod 555; remaining-file failure assertions were not run')
      expect(canWriteInto(out), 'precondition: OUT unwritable after the first file').toBe(false)
      expect(result.status).toBe('completed')
      expect(result.files[0].status).toBe('done')
      for (const f of result.files.slice(1)) {
        expect(f.status, basename(f.sourcePath)).toBe('error')
        expect((f.error ?? '').trim().length).toBeGreaterThan(0)
      }
      expect(events.at(-1)?.type).toBe('batch-end')
      // Already written output remains (best effort, TC-10 step 6); nothing else.
      expect(await readdir(out)).toEqual([basename(result.files[0].outputPath!)])
    } finally {
      if (locked) restoreWritable(out)
    }
    await assertSourcesUnchanged()
  })
})

describe('AT-09 items 7-9: default output folder (TC-11)', () => {
  test('TC-11 step 1: S1/x.jpg without output folder -> S1/converted/x.webp (folder created)', async () => {
    const x = await writeSolid(join(root, 'S1', 'x.jpg'), [10, 20, 30])
    const r = await convertBatch({ files: [{ path: x }], format: 'webp', outputDir: null })
    expect(r.files[0].status).toBe('done')
    expect(r.files[0].outputPath).toBe(join(root, 'S1', 'converted', 'x.webp'))
    expect(r.outputRoots).toEqual([join(root, 'S1', 'converted')])
  })

  test('TC-11 step 2: second run -> S1/converted/x (1).webp; existing x.webp unchanged', async () => {
    const x = await writeSolid(join(root, 'S1', 'x.jpg'), [10, 20, 30])
    const first = await convertBatch({ files: [{ path: x }], format: 'webp', outputDir: null })
    const hash = await sha256File(first.files[0].outputPath!)
    const second = await convertBatch({ files: [{ path: x }], format: 'webp', outputDir: null })
    expect(second.files[0].outputPath).toBe(join(root, 'S1', 'converted', 'x (1).webp'))
    expect(await sha256File(first.files[0].outputPath!)).toBe(hash)
  })

  test('TC-11 step 3 (OQ-9, DEV-02 layout): S1/y.png + S2/z.jpg in one batch -> each in its own converted/', async () => {
    const y = await writeSolid(join(root, 'S1', 'y.png'), [10, 20, 30])
    const z = await writeSolid(join(root, 'S2', 'z.jpg'), [30, 20, 10])
    const r = await convertBatch({ files: [{ path: y }, { path: z }], format: 'webp', outputDir: null })
    expect(r.files.map((f) => f.outputPath)).toEqual([join(root, 'S1', 'converted', 'y.webp'), join(root, 'S2', 'converted', 'z.webp')])
    expect(r.outputRoots).toEqual([join(root, 'S1', 'converted'), join(root, 'S2', 'converted')])
  })

  test('TC-11 step 4 / D-11: blocked S1/converted affects only S1; S2 converts, blocker and sources unchanged', async () => {
    const x = await writeSolid(join(root, 'S1', 'x.jpg'), [10, 20, 30])
    const y = await writeSolid(join(root, 'S2', 'y.jpg'), [30, 20, 10])
    const sourceHashes = await Promise.all([x, y].map(sha256File))
    const blocker = join(root, 'S1', 'converted')
    await writeFile(blocker, 'I am a file named converted\n')
    const hash = await sha256File(blocker)
    const { result, events } = await run(null, [x, y])
    expect(result.status).toBe('completed')
    expect([result.succeeded, result.failed]).toEqual([1, 1])
    expect(result.files[0]).toMatchObject({ index: 0, sourcePath: x, status: 'error', problem: { code: 'folder-not-writable', path: blocker } })
    expect(message(result.files[0].problem)).toBe(`Нет доступа к папке «${blocker}»`)
    expect(result.files[1]).toMatchObject({ index: 1, sourcePath: y, status: 'done', outputPath: join(root, 'S2', 'converted', 'y.webp') })
    expect(events[0].type).toBe('batch-start')
    expect(events.at(-1)?.type).toBe('batch-end')
    expect(await sha256File(blocker)).toBe(hash)
    expect(await Promise.all([x, y].map(sha256File))).toEqual(sourceHashes)
  })

  test('TC-11 step 5 / D-11: S1 unwritable -> only S1 errors, S2 still converts', async (ctx) => {
    const s1 = join(root, 'S1')
    const x = await writeSolid(join(s1, 'x.jpg'), [10, 20, 30])
    const hash = await sha256File(x)
    const y = await writeSolid(join(root, 'S2', 'y.jpg'), [30, 20, 10])
    const yHash = await sha256File(y)
    await withUnwritable(ctx, s1, async () => {
      const { result } = await run(null, [x, y])
      expect(result.status).toBe('completed')
      expect([result.succeeded, result.failed]).toEqual([1, 1])
      expect(result.files[0]).toMatchObject({ status: 'error', problem: { code: 'folder-not-writable', path: join(s1, 'converted') } })
      expect(message(result.files[0].problem)).toBe(`Нет доступа к папке «${join(s1, 'converted')}»`)
      expect(result.files[1]).toMatchObject({ status: 'done', outputPath: join(root, 'S2', 'converted', 'y.webp') })
      expect(await readdir(s1)).toEqual(['x.jpg'])
    })
    expect(await sha256File(x)).toBe(hash)
    expect(await sha256File(y)).toBe(yHash)
  })
})

describe('AT-09 item 10: remembered folder (TC-16 step 7, TP-2)', () => {
  test('TC-16 step 7: save a folder with spaces and Cyrillic, read back with a new store instance on the same location', async () => {
    const location = join(root, 'user data', 'Настройки')
    const folder = join(root, 'Мои картинки', 'сжатые фото')
    const saved = await new SettingsStore(location).save({ outputDir: folder })
    expect(saved.outputDir).toBe(folder)
    const loaded = await new SettingsStore(location).load()
    expect(loaded.outputDir).toBe(folder)
    expect(loaded.format).toBe(DEFAULT_SETTINGS.format)
    expect(loaded.quality).toBe(DEFAULT_SETTINGS.quality)
    // The file lives at the injected location only.
    expect(existsSync(join(location, 'settings.json'))).toBe(true)
    expect(JSON.parse(await readFile(join(location, 'settings.json'), 'utf8')).outputDir).toBe(folder)
  })

  test('TC-16 step 7: a .json path is accepted as the storage location', async () => {
    const file = join(root, 'cfg', 'my-settings.json')
    await new SettingsStore(file).save({ outputDir: join(root, 'out dir'), format: 'avif', quality: 55 })
    expect(await new SettingsStore(file).load()).toEqual({ outputDir: join(root, 'out dir'), format: 'avif', quality: 55 })
  })

  test('TC-16 step 7: missing storage -> defaults', async () => {
    expect(await new SettingsStore(join(root, 'does-not-exist')).load()).toEqual({ ...DEFAULT_SETTINGS })
  })

  test.for([
    ['broken JSON', '{ "outputDir": '],
    ['empty file', ''],
    ['JSON array', '[1,2,3]'],
    ['wrong types', '{"outputDir": 42, "format": "bmp", "quality": "high"}'],
    ['relative outputDir', '{"outputDir": "relative/path"}'],
    ['binary garbage', '\u0000\u0001ÿþ']
  ])('TC-16 step 7: corrupted storage (%s) -> defaults, no throw', async ([, content]) => {
    const location = join(root, 'corrupt')
    await mkdir(location, { recursive: true })
    await writeFile(join(location, 'settings.json'), content)
    expect(await new SettingsStore(location).load()).toEqual({ ...DEFAULT_SETTINGS })
  })
})
