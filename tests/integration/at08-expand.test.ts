/**
 * AT-08: recursive folder expansion.
 * Cases: TC-09 steps 1-7. AC-11, D-7, Q-9.
 *
 * Decided behaviour (DEV-02): hidden = dot-prefixed names only (the Windows
 * hidden attribute is not detected), symlinks/junctions inside folders are not
 * followed, duplicates removed (first occurrence wins), output layout mirrors
 * the dropped folder under `<output>/<folder name>/<subfolders>/` (OQ-9).
 */
import { existsSync } from 'node:fs'
import { mkdir, readFile, symlink, writeFile } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import sharp from 'sharp'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { convertBatch, expandPaths, type ExpandResult } from '../../src/core'
import { TREE_HIDDEN, TREE_SKIPPED, TREE_SUPPORTED, writeSolid, writeTree } from '../helpers/fixtures'
import { detectFormat, listFiles } from '../helpers/image'
import { makeTempDir, removeDir } from '../helpers/tmp'

const EXPAND_TIMEOUT_MS = 10_000

let root: string
let tree: string
let realHeic: boolean

beforeEach(async () => {
  root = await makeTempDir('at08')
  tree = join(root, 'tree')
  ;({ realHeic } = await writeTree(tree))
})
afterEach(async () => {
  await removeDir(root)
})

const rel = (p: string): string => relative(tree, p).split(sep).join('/')

describe('AT-08 items 1-3: expansion of the TC-09 tree', () => {
  test('TC-09 step 1: tree/ expands to exactly the 12 supported files; .hidden/p.jpg excluded (dot-prefixed, DEV-02 decision for OQ-7)', async () => {
    const r = await expandPaths([tree])
    expect(r.files.map((f) => rel(f.path)).sort()).toEqual([...TREE_SUPPORTED].sort())
    expect(r.files.map((f) => rel(f.path))).not.toContain(TREE_HIDDEN)
    for (const f of r.files) expect(f.sourceRoot).toBe(tree)
  })

  test('TC-09 step 2: skipped entries are absent and not reported as rejected/errors', async () => {
    const r = await expandPaths([tree])
    const listed = r.files.map((f) => rel(f.path))
    for (const s of TREE_SKIPPED) expect(listed).not.toContain(s)
    expect(r.rejected).toEqual([])
  })

  test('TC-09 step 3: no duplicates; two expansions return the same order', async () => {
    const a = await expandPaths([tree])
    const b = await expandPaths([tree])
    const pa = a.files.map((f) => f.path)
    expect(new Set(pa).size).toBe(pa.length)
    expect(b.files.map((f) => f.path)).toEqual(pa)
  })
})

describe('AT-08 item 4: folders without supported files (TC-09 step 4)', () => {
  test('TC-09 step 4: empty folder -> empty result, no throw', async () => {
    expect(await expandPaths([join(tree, 'empty')])).toEqual({ files: [], rejected: [] } satisfies ExpandResult)
  })

  test('TC-09 step 4: folder with only .txt -> empty result, no throw', async () => {
    const dir = join(root, 'only-txt')
    await mkdir(dir)
    await writeFile(join(dir, 'a.txt'), 'x')
    await writeFile(join(dir, 'b.txt'), 'y')
    expect(await expandPaths([dir])).toEqual({ files: [], rejected: [] })
  })
})

describe('AT-08 item 5: symlink loop (TC-09 step 5)', () => {
  test('TC-09 step 5: sub1/loop -> .. terminates within a timeout and lists each real file at most once', async (ctx) => {
    const link = join(tree, 'sub1', 'loop')
    let kind = 'symlink'
    try {
      await symlink(tree, link, 'dir')
    } catch (error) {
      if (process.platform !== 'win32') throw error
      try {
        // Windows without symlink privilege: a directory junction forms the same loop.
        await symlink(tree, link, 'junction')
        kind = 'junction'
      } catch {
        return ctx.skip('Windows: neither a directory symlink (no SeCreateSymbolicLinkPrivilege) nor a junction could be created')
      }
    }
    const r = await Promise.race([
      expandPaths([tree]),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error(`expansion did not terminate (${kind})`)), EXPAND_TIMEOUT_MS))
    ])
    const paths = r.files.map((f) => rel(f.path))
    expect(new Set(paths).size).toBe(paths.length)
    expect(paths.some((p) => p.split('/').includes('loop')), `entries listed through the ${kind}`).toBe(false)
    expect(paths.sort()).toEqual([...TREE_SUPPORTED].sort())
  })
})

describe('AT-08 item 6: mixed input (TC-09 step 6, OQ-8)', () => {
  test('TC-09 step 6: folder + a file inside it -> file listed once (first occurrence wins)', async () => {
    const inside = join(tree, 'sub1', 'm.jpeg')
    const folderFirst = await expandPaths([tree, inside])
    expect(folderFirst.files.filter((f) => f.path === inside)).toHaveLength(1)
    expect(folderFirst.files.find((f) => f.path === inside)!.sourceRoot).toBe(tree)
    expect(folderFirst.files).toHaveLength(TREE_SUPPORTED.length)
    const fileFirst = await expandPaths([inside, tree])
    expect(fileFirst.files.filter((f) => f.path === inside)).toHaveLength(1)
    expect(fileFirst.files[0]).toEqual({ path: inside, sourceRoot: null, relativeDir: '' })
    expect(fileFirst.files).toHaveLength(TREE_SUPPORTED.length)
  })

  test('TC-09 step 6: the same file given twice with different case on Windows/macOS -> listed once', async (ctx) => {
    if (process.platform !== 'win32' && process.platform !== 'darwin') return ctx.skip('case-sensitive file system (Linux): different case is a different path')
    const a = join(tree, 'a.jpg')
    const r = await expandPaths([a, join(tree, 'A.JPG')])
    expect(r.files).toHaveLength(1)
  })
})

describe('AT-08 item 7: convert the expanded tree (TC-09 step 7, layout OQ-9)', () => {
  test('TC-09 step 7: non-HEIC entries -> one valid WebP each at <out>/tree/<subdirs>/<base>.webp', async () => {
    const out = join(root, 'out')
    const r = await expandPaths([tree])
    const files = r.files.filter((f) => !/\.(heic|heif)$/i.test(f.path))
    const result = await convertBatch({ files, format: 'webp', outputDir: out })
    expect(result.status).toBe('completed')
    for (const f of result.files) expect(f.status, `${f.sourcePath}: ${f.error}`).toBe('done')
    const expected = TREE_SUPPORTED.filter((p) => !/\.(heic|heif)$/i.test(p)).map((p) => `tree/${p.replace(/\.[^.]+$/, '.webp')}`)
    expect(await listFiles(out)).toEqual(expected.sort())
    for (const name of expected) expect(detectFormat(await readFile(join(out, name)))).toBe('webp')
  })

  test('TC-09 step 7: HEIC entries of the tree (k.HEIC, l.heif) convert', async (ctx) => {
    if (!realHeic) return ctx.skip('OQ-1: no HEIC sample in tests/fixtures/heic (src.heic) to place in the tree; HEIC part of AC-11 not covered')
    const out = join(root, 'out')
    const r = await expandPaths([join(tree, 'sub1', 'k.HEIC'), join(tree, 'sub1', 'l.heif')])
    const result = await convertBatch({ files: r.files, format: 'webp', outputDir: out })
    for (const f of result.files) expect(f.status, f.error).toBe('done')
  })

  test('TC-09 step 7: same base names in different subfolders keep their subfolders (no collision rename)', async () => {
    const drop = join(root, 'drop')
    await writeSolid(join(drop, 'x', 'photo.jpg'), [200, 0, 0])
    await writeSolid(join(drop, 'y', 'photo.jpg'), [0, 0, 200])
    await writeSolid(join(drop, 'photo.png'), [0, 200, 0])
    const out = join(root, 'out')
    const r = await expandPaths([drop])
    const result = await convertBatch({ files: r.files, format: 'webp', outputDir: out })
    expect(result.succeeded).toBe(3)
    expect(await listFiles(out)).toEqual(['drop/photo.webp', 'drop/x/photo.webp', 'drop/y/photo.webp'])
  })

  test('TC-09 step 7: files of the same folder level with the same base name get collision names (AT-07)', async () => {
    const drop = join(root, 'drop2')
    await writeSolid(join(drop, 'photo.jpg'), [200, 0, 0])
    await writeSolid(join(drop, 'photo.png'), [0, 0, 200])
    const out = join(root, 'out')
    const r = await expandPaths([drop])
    const result = await convertBatch({ files: r.files, format: 'webp', outputDir: out })
    expect(result.succeeded).toBe(2)
    expect(await listFiles(out)).toEqual(['drop2/photo (1).webp', 'drop2/photo.webp'])
  })
})

describe('AT-08 item 8: upper-case extensions (TC-09)', () => {
  test('TC-09: X.JPG, Y.JPEG, Z.TIFF, W.WEBP, V.PNG, U.GIF, T.AVIF, S.SVG recognised explicitly and in folders, and convert', async () => {
    const dir = join(root, 'upper')
    await mkdir(dir)
    const names: [string, keyof sharp.FormatEnum][] = [
      ['X.JPG', 'jpeg'],
      ['Y.JPEG', 'jpeg'],
      ['Z.TIFF', 'tiff'],
      ['W.WEBP', 'webp'],
      ['V.PNG', 'png'],
      ['U.GIF', 'gif'],
      ['T.AVIF', 'avif']
    ]
    for (const [n, fmt] of names) {
      await sharp({ create: { width: 16, height: 16, channels: 3, background: '#336699' } }).toFormat(fmt).toFile(join(dir, n))
    }
    await writeFile(join(dir, 'S.SVG'), '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="#336699"/></svg>')
    const all = [...names.map(([n]) => n), 'S.SVG']
    const fromFolder = await expandPaths([dir])
    expect(fromFolder.files.map((f) => rel(f.path).split('/').pop()).sort()).toEqual([...all].sort())
    const explicit = await expandPaths(all.map((n) => join(dir, n)))
    expect(explicit.files).toHaveLength(all.length)
    expect(explicit.rejected).toEqual([])
    const result = await convertBatch({ files: explicit.files, format: 'png', outputDir: join(root, 'out') })
    expect(result.succeeded).toBe(all.length)
    expect(existsSync(join(root, 'out', 'X.png'))).toBe(true)
  })
})
