/**
 * AT-01: infrastructure, fixtures and testability prerequisites TP-1...TP-4.
 * Cases: prerequisite for AT-02...AT-11; TC-16 step 7 (TP-2, see AT-09); TC-19 (TP-4, optional).
 */
import { readFile, readdir } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, test } from 'vitest'
import * as core from '../../src/core'
import {
  bmpBytes,
  generateBulkSet,
  icoBytes,
  writeAnimSet,
  writeBrokenSet,
  writeMatrixSet,
  writeMetaSet,
  writeUnsupportedSet
} from '../helpers/fixtures'
import { detectFileFormat, detectFormat, diffSnapshots, snapshotFolder } from '../helpers/image'
import { readContainerMetadata } from '../helpers/metadata'
import { useTempDir } from '../helpers/tmp'

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..')

describe('AT-01 TP-1: core importable in plain Node without electron', () => {
  test('AT-01 TP-1: src/core import graph has no "electron" import', async () => {
    const coreDir = join(REPO, 'src', 'core')
    const files = (await readdir(coreDir)).filter((n) => n.endsWith('.ts'))
    expect(files.length).toBeGreaterThan(0)
    const offenders: string[] = []
    for (const name of files) {
      const text = await readFile(join(coreDir, name), 'utf8')
      if (/from\s+['"]electron['"]|require\(\s*['"]electron['"]\s*\)|import\(\s*['"]electron['"]\s*\)/.test(text)) offenders.push(name)
      // Relative imports may only stay inside src/core or reach src/shared.
      for (const m of text.matchAll(/from\s+['"](\.[^'"]+)['"]/g)) {
        if (!m[1].startsWith('./') && !m[1].startsWith('../shared/')) offenders.push(`${name}: ${m[1]}`)
      }
    }
    expect(offenders).toEqual([])
  })

  test('AT-01 TP-1 (a)-(d): public API entry points exist', () => {
    expect(typeof core.expandPaths).toBe('function') // (a)
    expect(typeof core.validateOutputFolder).toBe('function') // (b)
    expect(typeof core.convertBatch).toBe('function') // (c), (d) via onProgress
    expect(typeof core.SettingsStore).toBe('function') // TP-2
    expect(core.OUTPUT_FORMATS).toEqual(['webp', 'jpeg', 'png', 'avif', 'tiff', 'gif'])
  })

  test('AT-01 TP-3: concurrency is configurable (default min(4, cpus) >= 1, max 16)', () => {
    expect(core.defaultConcurrency()).toBeGreaterThanOrEqual(1)
    expect(core.defaultConcurrency()).toBeLessThanOrEqual(4)
    expect(core.MAX_CONCURRENCY).toBe(16)
  })
})

describe('AT-01 TP-4 (optional): renderer CSP allows no remote origins (TC-19 support)', () => {
  test('AT-01 TP-4: Content-Security-Policy meta in src/renderer/index.html has no http(s)/ws origins or wildcards', async () => {
    const html = await readFile(join(REPO, 'src', 'renderer', 'index.html'), 'utf8')
    const match = /<meta[^>]+http-equiv=["']Content-Security-Policy["'][^>]*content=(?:"([^"]+)"|'([^']+)')/is.exec(html)
    expect(match, 'CSP meta tag present').not.toBeNull()
    const csp = match![1] ?? match![2]
    expect(csp).toMatch(/default-src\s+'self'/)
    expect(csp).not.toMatch(/https?:|wss?:|\*/)
  })
})

describe('AT-01 item 6-8: fixture generator and helpers', () => {
  const tmp = useTempDir('at01')

  test('AT-01 item 6: generator is deterministic and idempotent (same bytes on two runs)', async () => {
    const a = join(tmp(), 'a')
    const b = join(tmp(), 'b')
    for (const dir of [a, b]) {
      await writeMatrixSet(join(dir, 'matrix'))
      await writeBrokenSet(join(dir, 'broken'))
      await writeUnsupportedSet(join(dir, 'unsupported'))
      await writeMetaSet(join(dir, 'meta'))
      await writeAnimSet(join(dir, 'anim'))
    }
    // Regenerating into the same folder overwrites with identical bytes (idempotent).
    await writeMatrixSet(join(a, 'matrix'))
    const sa = await snapshotFolder(a)
    const sb = await snapshotFolder(b)
    const hashes = (s: Map<string, { sha256: string }>): [string, string][] => [...s].map(([k, v]) => [k, v.sha256] as [string, string]).sort()
    expect(hashes(sa)).toEqual(hashes(sb))
    expect(diffSnapshots(sa, sa)).toEqual({ added: [], removed: [], changed: [] })
  })

  test('AT-01 item 8: signature detection recognises every generated format', async () => {
    const m = await writeMatrixSet(join(tmp(), 'matrix'))
    expect(await detectFileFormat(m.jpg)).toBe('jpeg')
    expect(await detectFileFormat(m.png)).toBe('png')
    expect(await detectFileFormat(m.webpLossy)).toBe('webp')
    expect(await detectFileFormat(m.webpLossless)).toBe('webp')
    expect(await detectFileFormat(m.avif)).toBe('avif')
    expect(await detectFileFormat(m.gif)).toBe('gif')
    expect(await detectFileFormat(m.tif)).toBe('tiff')
    expect(await detectFileFormat(m.svg)).toBe('svg')
    expect(detectFormat(bmpBytes())).toBe('bmp')
    expect(detectFormat(icoBytes())).toBe('ico')
  })

  test('AT-01 item 8 / AT-10 item 6: independent metadata reader sees the metadata fixture contents', async () => {
    const meta = await writeMetaSet(join(tmp(), 'meta'))
    const md = readContainerMetadata(await readFile(meta.p3GpsOrient6Jpg))
    expect(md.hasExif).toBe(true)
    expect(md.exif.orientation).toBe(6)
    expect(md.exif.make).toBe('TW01Cam')
    expect(md.exif.model).toBe('TW01Model')
    expect(md.exif.dateTimeOriginal).toBe('2020:01:02 03:04:05')
    expect(md.exif.hasGps).toBe(true)
    expect(md.exif.gpsTagCount).toBeGreaterThanOrEqual(4)
    expect(md.hasXmp).toBe(true)
    expect(md.icc?.length ?? 0).toBeGreaterThan(100)
    const png = readContainerMetadata(await readFile(meta.nonSrgbPng))
    expect(png.icc?.length ?? 0).toBeGreaterThan(100)
    expect(png.hasExif).toBe(false)
  })

  test('AT-01 item 6: standalone bulk generator produces dnd-25 (25 mixed-format files)', async () => {
    const result = await generateBulkSet(tmp(), 'dnd-25')
    expect(result.files).toHaveLength(25)
    const formats = new Set(await Promise.all(result.files.map((f) => detectFileFormat(f))))
    expect([...formats].sort()).toEqual(['avif', 'gif', 'jpeg', 'png', 'tiff', 'webp'])
  })
})
