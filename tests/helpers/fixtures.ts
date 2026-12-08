/**
 * Deterministic fixture generator (AT-01 item 6, docs/tests/mvp-batch-converter/fixtures.md).
 *
 * Every fixture is generated with sharp (or written byte-by-byte) from fixed
 * seeds into a folder given by the caller (a per-test temp folder). Calling a
 * generator twice with the same arguments produces byte-identical files.
 *
 * HEIC/HEIF cannot be generated: neither sharp's prebuilt libheif nor
 * libheif-js has a HEVC encoder. HEIC fixtures are taken from
 * tests/fixtures/heic/ when the user has put them there (see its README.md).
 */
import { existsSync, readdirSync } from 'node:fs'
import { copyFile, mkdir, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

export const SEED = 20261207

export const HEIC_FIXTURE_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'heic')

/** Path of a committed HEIC fixture, or null when it is absent. */
export function heicFixture(name: string): string | null {
  const p = join(HEIC_FIXTURE_DIR, name)
  return existsSync(p) ? p : null
}

/** Local-only phone samples, discovered without exposing their metadata. */
export function discoverHeicSamples(): string[] {
  return readdirSync(HEIC_FIXTURE_DIR, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(heic|heif)$/i.test(entry.name) &&
      !/^(?:orient-(?:1|3|6|8)|irot-(?:90|180|270)-exif|src)\.(?:heic|heif)$/i.test(entry.name))
    .map((entry) => join(HEIC_FIXTURE_DIR, entry.name)).sort()
}

export function matrixHeicFixture(): string | null {
  return heicFixture('src.heic') ?? discoverHeicSamples()[0] ?? null
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Photo-like picture: smooth gradients, a few shapes and seeded Gaussian
 * noise (sigma 10). 3 channels, raw.
 */
export function photoRaw(width: number, height: number, seed = SEED): Buffer {
  const rnd = mulberry32(seed)
  // Pre-computed Gaussian table keeps 12 MP generation fast and deterministic.
  const gauss = new Float32Array(65536)
  for (let i = 0; i < gauss.length; i += 2) {
    const u1 = Math.max(rnd(), 1e-12)
    const u2 = rnd()
    const m = Math.sqrt(-2 * Math.log(u1))
    gauss[i] = m * Math.cos(2 * Math.PI * u2) * 10
    gauss[i + 1] = m * Math.sin(2 * Math.PI * u2) * 10
  }
  const buf = Buffer.alloc(width * height * 3)
  const cx1 = width * 0.3
  const cy1 = height * 0.4
  const r1 = Math.min(width, height) * 0.2
  const cx2 = width * 0.72
  const cy2 = height * 0.6
  const r2 = Math.min(width, height) * 0.15
  let g = Math.floor(rnd() * gauss.length)
  const step = 7919 // prime stride through the noise table
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let r = (255 * x) / width
      let gr = (255 * y) / height
      let b = 128 + 90 * Math.sin((x + y) / (width / 6))
      const d1 = (x - cx1) ** 2 + (y - cy1) ** 2
      if (d1 < r1 * r1) {
        r = 230 - (60 * Math.sqrt(d1)) / r1
        gr = 200
        b = 40
      }
      if (Math.abs(x - cx2) < r2 && Math.abs(y - cy2) < r2 * 0.6) {
        r = 30
        gr = 90 + (80 * (x - cx2 + r2)) / (2 * r2)
        b = 210
      }
      const o = (y * width + x) * 3
      buf[o] = clamp(r + gauss[(g = (g + step) & 65535)])
      buf[o + 1] = clamp(gr + gauss[(g = (g + step) & 65535)])
      buf[o + 2] = clamp(b + gauss[(g = (g + step) & 65535)])
    }
  }
  return buf
}

function clamp(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v)
}

export function photo(width: number, height: number, seed = SEED): sharp.Sharp {
  return sharp(photoRaw(width, height, seed), { raw: { width, height, channels: 3 } })
}

async function ensureDir(file: string): Promise<string> {
  await mkdir(dirname(file), { recursive: true })
  return file
}

// ---------------------------------------------------------------------------
// Marker picture (600 x 400 displayed)

export const MARKER = {
  width: 600,
  height: 400,
  grey: [128, 128, 128] as [number, number, number],
  red: { rgb: [255, 0, 0] as [number, number, number], centre: [50, 50] as [number, number] },
  blue: { rgb: [0, 0, 255] as [number, number, number], centre: [550, 350] as [number, number] },
  green: { rgb: [0, 255, 0] as [number, number, number], centre: [325, 75] as [number, number] }
}

export function markerRaw(): Buffer {
  const { width: w, height: h } = MARKER
  const buf = Buffer.alloc(w * h * 3)
  for (let i = 0; i < w * h; i++) buf.set(MARKER.grey, i * 3)
  const block = (x0: number, y0: number, size: number, rgb: number[]): void => {
    for (let y = y0; y < y0 + size; y++) for (let x = x0; x < x0 + size; x++) buf.set(rgb, (y * w + x) * 3)
  }
  block(0, 0, 100, MARKER.red.rgb)
  block(w - 100, h - 100, 100, MARKER.blue.rgb)
  block(300, 50, 50, MARKER.green.rgb)
  return buf
}

/** Marker picture stored so that EXIF orientation 6 (rotate 90 CW to display) restores it. */
export async function markerStoredForOrientation6(): Promise<{ data: Buffer; width: number; height: number }> {
  const { data, info } = await sharp(markerRaw(), { raw: { width: MARKER.width, height: MARKER.height, channels: 3 } })
    .rotate(-90)
    .raw()
    .toBuffer({ resolveWithObject: true })
  return { data, width: info.width, height: info.height }
}

// ---------------------------------------------------------------------------
// Sets

export const MATRIX_WIDTH = 256
export const MATRIX_HEIGHT = 192

export const MATRIX_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="192" viewBox="0 0 256 192">' +
  '<rect width="256" height="192" fill="#c85028"/>' +
  '<circle cx="80" cy="96" r="50" fill="#2050c8"/>' +
  '<rect x="150" y="40" width="80" height="110" fill="#30b040"/>' +
  '<polygon points="10,180 60,120 110,180" fill="#f0e010"/>' +
  '</svg>\n'

export interface MatrixSet {
  jpg: string
  png: string
  webpLossy: string
  webpLossless: string
  avif: string
  gif: string
  tif: string
  svg: string
  /** From tests/fixtures/heic when present, else null. */
  heic: string | null
  heif: string | null
}

/** RGBA raw photo (256 x 192) with a fully transparent left half. */
export function matrixRgba(): Buffer {
  const rgb = photoRaw(MATRIX_WIDTH, MATRIX_HEIGHT, SEED + 1)
  const out = Buffer.alloc(MATRIX_WIDTH * MATRIX_HEIGHT * 4)
  for (let i = 0; i < MATRIX_WIDTH * MATRIX_HEIGHT; i++) {
    out[i * 4] = rgb[i * 3]
    out[i * 4 + 1] = rgb[i * 3 + 1]
    out[i * 4 + 2] = rgb[i * 3 + 2]
    out[i * 4 + 3] = i % MATRIX_WIDTH < MATRIX_WIDTH / 2 ? 0 : 255
  }
  return out
}

export async function writeMatrixSet(dir: string): Promise<MatrixSet> {
  await mkdir(dir, { recursive: true })
  const base = (): sharp.Sharp => photo(MATRIX_WIDTH, MATRIX_HEIGHT, SEED + 1)
  const set: MatrixSet = {
    jpg: join(dir, 'src.jpg'),
    png: join(dir, 'src.png'),
    webpLossy: join(dir, 'src-lossy.webp'),
    webpLossless: join(dir, 'src-lossless.webp'),
    avif: join(dir, 'src.avif'),
    gif: join(dir, 'src.gif'),
    tif: join(dir, 'src.tif'),
    svg: join(dir, 'src.svg'),
    heic: null,
    heif: null
  }
  await base().jpeg({ quality: 90 }).toFile(set.jpg)
  await sharp(matrixRgba(), { raw: { width: MATRIX_WIDTH, height: MATRIX_HEIGHT, channels: 4 } }).png().toFile(set.png)
  await base().webp({ quality: 80 }).toFile(set.webpLossy)
  await base().webp({ lossless: true }).toFile(set.webpLossless)
  await base().avif({ quality: 60 }).toFile(set.avif)
  await base().gif().toFile(set.gif)
  await base().tiff({ compression: 'lzw' }).toFile(set.tif)
  await writeFile(set.svg, MATRIX_SVG)
  const heic = matrixHeicFixture()
  const heif = heicFixture('src.heif') ?? heic
  if (heic) await copyFile(heic, (set.heic = join(dir, 'src.heic')))
  if (heif) await copyFile(heif, (set.heif = join(dir, 'src.heif')))
  return set
}

export async function writeJpegPhoto(file: string, width: number, height: number, quality = 90, seed = SEED): Promise<string> {
  await photo(width, height, seed).jpeg({ quality }).toFile(await ensureDir(file))
  return file
}

export async function writePngPhoto(file: string, width: number, height: number, seed = SEED): Promise<string> {
  await photo(width, height, seed).png().toFile(await ensureDir(file))
  return file
}

/** Small solid-colour image; format by extension (jpg, png, webp, gif, tif). */
export async function writeSolid(file: string, rgb: [number, number, number], size = 32): Promise<string> {
  await sharp({ create: { width: size, height: size, channels: 3, background: { r: rgb[0], g: rgb[1], b: rgb[2] } } }).toFile(
    await ensureDir(file)
  )
  return file
}

export interface BrokenSet {
  truncatedJpg: string
  emptyPng: string
  textAsPng: string
  garbageHeic: string
  badSvg: string
}

export async function writeBrokenSet(dir: string): Promise<BrokenSet> {
  await mkdir(dir, { recursive: true })
  const valid = await photo(256, 192, SEED + 2).jpeg({ quality: 90 }).toBuffer()
  const set: BrokenSet = {
    truncatedJpg: join(dir, 'truncated.jpg'),
    emptyPng: join(dir, 'empty.png'),
    textAsPng: join(dir, 'text-as.png'),
    garbageHeic: join(dir, 'garbage.heic'),
    badSvg: join(dir, 'bad.svg')
  }
  await writeFile(set.truncatedJpg, valid.subarray(0, Math.floor(valid.length / 2)))
  await writeFile(set.emptyPng, Buffer.alloc(0))
  await writeFile(set.textAsPng, 'This is a plain text file, not a PNG image.\n')
  const rnd = mulberry32(SEED + 3)
  const garbage = Buffer.alloc(4096)
  for (let i = 0; i < garbage.length; i++) garbage[i] = Math.floor(rnd() * 256)
  await writeFile(set.garbageHeic, garbage)
  await writeFile(set.badSvg, '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="red"\n')
  return set
}

/** Minimal valid 2 x 2 24-bit BMP, written byte by byte. */
export function bmpBytes(): Buffer {
  const rowSize = 8 // 2 px * 3 bytes = 6, padded to 8
  const pixelBytes = rowSize * 2
  const buf = Buffer.alloc(14 + 40 + pixelBytes)
  buf.write('BM', 0, 'latin1')
  buf.writeUInt32LE(buf.length, 2)
  buf.writeUInt32LE(54, 10)
  buf.writeUInt32LE(40, 14)
  buf.writeInt32LE(2, 18)
  buf.writeInt32LE(2, 22)
  buf.writeUInt16LE(1, 26)
  buf.writeUInt16LE(24, 28)
  buf.writeUInt32LE(pixelBytes, 34)
  for (let i = 0; i < pixelBytes; i++) buf[54 + i] = i % 3 === 2 ? 0xff : 0
  return buf
}

/** Minimal valid 1 x 1 32-bit ICO (BMP payload), written byte by byte. */
export function icoBytes(): Buffer {
  const dib = Buffer.alloc(40 + 4 + 4)
  dib.writeUInt32LE(40, 0)
  dib.writeInt32LE(1, 4)
  dib.writeInt32LE(2, 8) // height doubled (XOR + AND masks)
  dib.writeUInt16LE(1, 12)
  dib.writeUInt16LE(32, 14)
  dib.writeUInt32LE(8, 20)
  dib.set([0x00, 0x00, 0xff, 0xff], 40) // BGRA red
  const header = Buffer.alloc(6 + 16)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(1, 4)
  header[6] = 1
  header[7] = 1
  header.writeUInt16LE(1, 10)
  header.writeUInt16LE(32, 12)
  header.writeUInt32LE(dib.length, 14)
  header.writeUInt32LE(22, 18)
  return Buffer.concat([header, dib])
}

export const PDF_BYTES = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n', 'latin1')

export interface UnsupportedSet {
  bmp: string
  ico: string
  txt: string
  pdf: string
  noext: string
}

export async function writeUnsupportedSet(dir: string): Promise<UnsupportedSet> {
  await mkdir(dir, { recursive: true })
  const set: UnsupportedSet = {
    bmp: join(dir, 'sample.bmp'),
    ico: join(dir, 'sample.ico'),
    txt: join(dir, 'notes.txt'),
    pdf: join(dir, 'doc.pdf'),
    noext: join(dir, 'noext')
  }
  await writeFile(set.bmp, bmpBytes())
  await writeFile(set.ico, icoBytes())
  await writeFile(set.txt, 'notes\n')
  await writeFile(set.pdf, PDF_BYTES)
  await writeFile(set.noext, 'no extension\n')
  return set
}

/** Supported files of the TC-09 tree (relative, '/'-separated). `.hidden/p.jpg` excluded. */
export const TREE_SUPPORTED = [
  'a.jpg',
  'b.PNG',
  'c.webp',
  'sub1/f.avif',
  'sub1/g.gif',
  'sub1/h.tif',
  'sub1/i.tiff',
  'sub1/j.svg',
  'sub1/k.HEIC',
  'sub1/l.heif',
  'sub1/m.jpeg',
  'sub1/sub2/deep/n.jpg'
]

export const TREE_SKIPPED = ['notes.txt', 'd.bmp', 'e.ico', 'noext', 'sub1/readme.md', 'sub1/sub2/deep/o.pdf', 'q.jpg.txt']

export const TREE_HIDDEN = '.hidden/p.jpg'

/**
 * TC-09 tree. HEIC entries (k.HEIC, l.heif) are copies of tests/fixtures/heic/src.heic|src.heif
 * when present, otherwise placeholder bytes (only their extension matters for expansion).
 * Returns whether real HEIC content was used.
 */
export async function writeTree(root: string): Promise<{ realHeic: boolean }> {
  const m = await writeMatrixSet(join(root, '..', `${pathTail(root)}-matrix`))
  const copies: [string, string][] = [
    ['a.jpg', m.jpg],
    ['b.PNG', m.png],
    ['c.webp', m.webpLossy],
    ['sub1/f.avif', m.avif],
    ['sub1/g.gif', m.gif],
    ['sub1/h.tif', m.tif],
    ['sub1/i.tiff', m.tif],
    ['sub1/j.svg', m.svg],
    ['sub1/m.jpeg', m.jpg],
    ['sub1/sub2/deep/n.jpg', m.jpg],
    ['.hidden/p.jpg', m.jpg]
  ]
  for (const [rel, src] of copies) await copyFile(src, await ensureDir(join(root, rel)))
  const heic = matrixHeicFixture()
  const heif = heicFixture('src.heif') ?? heic
  const placeholder = Buffer.from('placeholder: no HEIC fixture available\n')
  if (heic) await copyFile(heic, await ensureDir(join(root, 'sub1/k.HEIC')))
  else await writeFile(await ensureDir(join(root, 'sub1/k.HEIC')), placeholder)
  if (heif) await copyFile(heif, await ensureDir(join(root, 'sub1/l.heif')))
  else await writeFile(await ensureDir(join(root, 'sub1/l.heif')), placeholder)
  await writeFile(join(root, 'notes.txt'), 'notes\n')
  await writeFile(join(root, 'd.bmp'), bmpBytes())
  await writeFile(join(root, 'e.ico'), icoBytes())
  await writeFile(join(root, 'noext'), 'no extension\n')
  await writeFile(join(root, 'q.jpg.txt'), 'not an image\n')
  await writeFile(join(root, 'sub1/readme.md'), '# readme\n')
  await writeFile(join(root, 'sub1/sub2/deep/o.pdf'), PDF_BYTES)
  await mkdir(join(root, 'empty'), { recursive: true })
  return { realHeic: Boolean(heic) }
}

function pathTail(p: string): string {
  return p.split(/[\\/]/).filter(Boolean).pop() ?? 'tree'
}

// ---------------------------------------------------------------------------
// Metadata set (TC-12)

export const META_EXIF = {
  make: 'TW01Cam',
  model: 'TW01Model',
  dateTimeOriginal: '2020:01:02 03:04:05'
}

export const META_XMP =
  '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">' +
  '<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:creator>TW-01 fixture</dc:creator>' +
  '</rdf:Description></rdf:RDF></x:xmpmeta>'

export interface MetaSet {
  p3GpsOrient6Jpg: string
  nonSrgbPng: string
  srgbNoProfileJpg: string
}

export async function writeMetaSet(dir: string): Promise<MetaSet> {
  await mkdir(dir, { recursive: true })
  const set: MetaSet = {
    p3GpsOrient6Jpg: join(dir, 'p3-gps-orient6.jpg'),
    nonSrgbPng: join(dir, 'adobergb.png'),
    srgbNoProfileJpg: join(dir, 'srgb-noprofile.jpg')
  }
  const stored = await markerStoredForOrientation6()
  await sharp(stored.data, { raw: { width: stored.width, height: stored.height, channels: 3 } })
    .withIccProfile('p3')
    .withExif({
      IFD0: { Make: META_EXIF.make, Model: META_EXIF.model },
      IFD2: { DateTimeOriginal: META_EXIF.dateTimeOriginal },
      // Fake coordinate 0.0001 N, 0.0001 E (0 deg 0 min 0.36 sec).
      IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '0/1 0/1 36/100', GPSLongitudeRef: 'E', GPSLongitude: '0/1 0/1 36/100' }
    })
    .withMetadata({ orientation: 6 })
    .withXmp(META_XMP)
    .jpeg({ quality: 95 })
    .toFile(set.p3GpsOrient6Jpg)
  // "Any non-sRGB profile is acceptable; Display P3 is fine" (fixtures.md): sharp's built-in p3.
  await sharp(markerRaw(), { raw: { width: MARKER.width, height: MARKER.height, channels: 3 } })
    .withIccProfile('p3')
    .png()
    .toFile(set.nonSrgbPng)
  await sharp(markerRaw(), { raw: { width: MARKER.width, height: MARKER.height, channels: 3 } })
    .jpeg({ quality: 95 })
    .toFile(set.srgbNoProfileJpg)
  return set
}

// ---------------------------------------------------------------------------
// Animation set (TC-13)

export const ANIM_COLOURS: [number, number, number][] = [
  [255, 0, 0],
  [0, 255, 0],
  [0, 0, 255],
  [255, 255, 0],
  [255, 0, 255]
]
export const ANIM_DELAYS = [100, 200, 300, 400, 500]
export const ANIM_SIZE = 64

export interface AnimSet {
  gif: string
  webp: string
  singleGif: string
}

export async function writeAnimSet(dir: string): Promise<AnimSet> {
  await mkdir(dir, { recursive: true })
  const s = ANIM_SIZE
  const frames = Buffer.alloc(s * s * ANIM_COLOURS.length * 3)
  ANIM_COLOURS.forEach((rgb, f) => {
    for (let i = 0; i < s * s; i++) frames.set(rgb, (f * s * s + i) * 3)
  })
  const raw = { width: s, height: s * ANIM_COLOURS.length, channels: 3 as const, pageHeight: s }
  const set: AnimSet = {
    gif: join(dir, 'counter-5.gif'),
    webp: join(dir, 'counter-5.webp'),
    singleGif: join(dir, 'single-frame.gif')
  }
  await sharp(frames, { raw }).gif({ delay: ANIM_DELAYS, loop: 0 }).toFile(set.gif)
  await sharp(frames, { raw }).webp({ delay: ANIM_DELAYS, loop: 0, lossless: true }).toFile(set.webp)
  await sharp({ create: { width: s, height: s, channels: 3, background: { r: 255, g: 0, b: 0 } } }).gif().toFile(set.singleGif)
  return set
}

// ---------------------------------------------------------------------------
// Bulk sets for manual runs (TC-14, TC-15, TC-17)

export type BulkSetName = 'dnd-25' | 'dnd-100' | 'perf-60'

export interface BulkResult {
  folder: string
  files: string[]
  notes: string[]
}

/**
 * Generate a bulk folder `<destination>/<name>` for manual tests.
 * dnd-25 / dnd-100: mixed formats, 640 x 480. perf-60: 12 MP (4000 x 3000)
 * mixed JPEG/PNG/WebP; the HEIC part uses the real iPhone samples from
 * tests/fixtures/heic (duplicated under different names) when present.
 */
export async function generateBulkSet(destination: string, name: BulkSetName): Promise<BulkResult> {
  const folder = join(destination, name)
  await mkdir(folder, { recursive: true })
  const count = name === 'dnd-25' ? 25 : name === 'dnd-100' ? 100 : 60
  const [w, h] = name === 'perf-60' ? [4000, 3000] : [640, 480]
  const formats = name === 'perf-60' ? (['jpg', 'png', 'webp'] as const) : (['jpg', 'png', 'webp', 'gif', 'tif', 'avif'] as const)
  const files: string[] = []
  const notes: string[] = []
  const iphone = [heicFixture('iphone-portrait.HEIC'), heicFixture('iphone-landscape.HEIC')].filter((p): p is string => Boolean(p))
  const heicCount = name === 'perf-60' ? (iphone.length ? 10 : 0) : 0
  if (name === 'perf-60' && !iphone.length) notes.push('HEIC part skipped: real iPhone samples absent (OQ-1)')
  const pixels = photoRaw(w, h, SEED + 10)
  for (let i = 0; i < count - heicCount; i++) {
    const ext = formats[i % formats.length]
    const file = join(folder, `image-${String(i + 1).padStart(3, '0')}.${ext}`)
    // Vary content cheaply: rotate hue per file.
    const img = sharp(pixels, { raw: { width: w, height: h, channels: 3 } }).modulate({ hue: (i * 37) % 360 })
    await img.toFormat(ext === 'jpg' ? 'jpeg' : ext === 'tif' ? 'tiff' : ext).toFile(file)
    files.push(file)
  }
  for (let i = 0; i < heicCount; i++) {
    const file = join(folder, `iphone-${String(i + 1).padStart(3, '0')}.HEIC`)
    await copyFile(iphone[i % iphone.length], file)
    files.push(file)
  }
  return { folder, files, notes }
}
