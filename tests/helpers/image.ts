/**
 * Image and file helpers (AT-01 item 8): SHA-256, signature-byte format
 * detection (independent of the product), downscaled mean absolute error,
 * pixel sampling and folder snapshots.
 */
import { createHash } from 'node:crypto'
import { readFile, readdir, stat } from 'node:fs/promises'
import { join, relative, sep } from 'node:path'
import sharp from 'sharp'

export async function sha256File(filePath: string): Promise<string> {
  return createHash('sha256').update(await readFile(filePath)).digest('hex')
}

export type DetectedFormat = 'jpeg' | 'png' | 'gif' | 'webp' | 'tiff' | 'avif' | 'heic' | 'svg' | 'bmp' | 'ico' | 'unknown'

/** Format by signature bytes only (does not use sharp). */
export function detectFormat(buf: Buffer): DetectedFormat {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'jpeg'
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'png'
  if (buf.length >= 6 && /^GIF8[79]a$/.test(buf.subarray(0, 6).toString('latin1'))) return 'gif'
  if (buf.length >= 12 && buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') return 'webp'
  if (buf.length >= 4 && (buf.subarray(0, 4).equals(Buffer.from([0x49, 0x49, 0x2a, 0x00])) || buf.subarray(0, 4).equals(Buffer.from([0x4d, 0x4d, 0x00, 0x2a])))) return 'tiff'
  if (buf.length >= 12 && buf.subarray(4, 8).toString('latin1') === 'ftyp') {
    const size = buf.readUInt32BE(0)
    const brands: string[] = [buf.subarray(8, 12).toString('latin1')]
    for (let o = 16; o + 4 <= Math.min(size, buf.length); o += 4) brands.push(buf.subarray(o, o + 4).toString('latin1'))
    if (brands.includes('avif') || brands.includes('avis')) return 'avif'
    if (brands.some((b) => ['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'mif1', 'msf1'].includes(b))) return 'heic'
  }
  if (buf.length >= 2 && buf[0] === 0x42 && buf[1] === 0x4d) return 'bmp'
  if (buf.length >= 4 && buf.readUInt32BE(0) === 0x00000100) return 'ico'
  if (/<svg[\s>]/.test(buf.subarray(0, 512).toString('utf8'))) return 'svg'
  return 'unknown'
}

export async function detectFileFormat(filePath: string): Promise<DetectedFormat> {
  return detectFormat(await readFile(filePath))
}

/**
 * Decode to RGB flattened onto white and downscaled to `width` x `height`
 * (first page for multi-page input). Colour managed to sRGB.
 */
export async function downscaledRgb(input: string | Buffer, width: number, height: number): Promise<Buffer> {
  return sharp(input, { failOn: 'none' })
    .autoOrient()
    .flatten({ background: '#ffffff' })
    .resize(width, height, { fit: 'fill' })
    .toColourspace('srgb')
    .removeAlpha()
    .raw()
    .toBuffer()
}

/** Mean absolute error per channel value (0...255) between two equally sized raw buffers. */
export function meanAbsoluteError(a: Buffer, b: Buffer): number {
  if (a.length !== b.length) throw new Error(`buffer sizes differ: ${a.length} vs ${b.length}`)
  let sum = 0
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i])
  return sum / a.length
}

/** Downscaled MAE between two images (both flattened onto white, sRGB). */
export async function downscaledMae(a: string | Buffer, b: string | Buffer, width = 64, height = 48): Promise<number> {
  return meanAbsoluteError(await downscaledRgb(a, width, height), await downscaledRgb(b, width, height))
}

export interface Pixel {
  r: number
  g: number
  b: number
  a: number
}

/** Pixel at (x, y) of the displayed image (first page), RGBA, colour managed to sRGB. */
export async function samplePixel(input: string | Buffer, x: number, y: number, options: { page?: number } = {}): Promise<Pixel> {
  const px = await sharp(input, { page: options.page ?? 0 })
    .autoOrient()
    .toColourspace('srgb')
    .ensureAlpha()
    .extract({ left: x, top: y, width: 1, height: 1 })
    .raw()
    .toBuffer()
  return { r: px[0], g: px[1], b: px[2], a: px[3] }
}

export function closeTo(p: Pixel, rgb: [number, number, number], tolerance: number): boolean {
  return Math.abs(p.r - rgb[0]) <= tolerance && Math.abs(p.g - rgb[1]) <= tolerance && Math.abs(p.b - rgb[2]) <= tolerance
}

// ---------------------------------------------------------------------------
// Folder snapshots

export interface FileEntry {
  size: number
  sha256: string
  mtimeMs: number
  mode: number
}

export type Snapshot = Map<string, FileEntry>

/** Recursive snapshot: relative path ('/'-separated) -> size, hash, mtime, mode. Folders listed with a trailing '/'. */
export async function snapshotFolder(root: string, options: { exclude?: (rel: string) => boolean } = {}): Promise<Snapshot> {
  const snap: Snapshot = new Map()
  const walk = async (dir: string): Promise<void> => {
    const entries = await readdir(dir, { withFileTypes: true })
    for (const entry of entries) {
      const full = join(dir, entry.name)
      const rel = relative(root, full).split(sep).join('/')
      if (options.exclude?.(rel)) continue
      if (entry.isDirectory()) {
        snap.set(`${rel}/`, { size: 0, sha256: '', mtimeMs: 0, mode: 0 })
        await walk(full)
      } else {
        const info = await stat(full)
        snap.set(rel, { size: info.size, sha256: await sha256File(full), mtimeMs: info.mtimeMs, mode: info.mode })
      }
    }
  }
  await walk(root)
  return snap
}

export interface SnapshotDiff {
  added: string[]
  removed: string[]
  changed: string[]
}

export function diffSnapshots(before: Snapshot, after: Snapshot): SnapshotDiff {
  const added = [...after.keys()].filter((k) => !before.has(k)).sort()
  const removed = [...before.keys()].filter((k) => !after.has(k)).sort()
  const changed = [...before.keys()]
    .filter((k) => after.has(k))
    .filter((k) => {
      const a = before.get(k)!
      const b = after.get(k)!
      return a.size !== b.size || a.sha256 !== b.sha256 || a.mtimeMs !== b.mtimeMs || a.mode !== b.mode
    })
    .sort()
  return { added, removed, changed }
}

/** All file names (recursive, '/'-separated relative paths) below `root`. */
export async function listFiles(root: string): Promise<string[]> {
  const out: string[] = []
  const walk = async (dir: string): Promise<void> => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name)
      if (entry.isDirectory()) await walk(full)
      else out.push(relative(root, full).split(sep).join('/'))
    }
  }
  await walk(root)
  return out.sort()
}
