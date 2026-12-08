/**
 * Independent metadata reader (AT-10 item 6, TC-12 step 8).
 *
 * Parses the containers directly (JPEG APP segments, PNG chunks, WebP RIFF
 * chunks, TIFF IFDs, ISOBMFF item info for AVIF/HEIF) and the EXIF TIFF
 * structure. It does not use sharp/libvips, so it is not the library that
 * wrote the files. Only what the tests need is implemented.
 */
import { inflateSync } from 'node:zlib'
import { detectFormat } from './image'

export interface ExifSummary {
  orientation?: number
  make?: string
  model?: string
  dateTimeOriginal?: string
  hasGps: boolean
  /** Number of GPS tags found in the GPS IFD. */
  gpsTagCount: number
}

export interface ContainerMetadata {
  format: string
  /** EXIF found (APP1 Exif, eXIf, EXIF chunk, ISOBMFF Exif item, or TIFF IFD tags of interest). */
  hasExif: boolean
  exif: ExifSummary
  hasXmp: boolean
  icc: Buffer | null
  /** Raw description of what was found, for failure messages. */
  notes: string[]
}

const TAG_MAKE = 271
const TAG_MODEL = 272
const TAG_ORIENTATION = 274
const TAG_XMP = 700
const TAG_EXIF_IFD = 34665
const TAG_GPS_IFD = 34853
const TAG_ICC = 34675
const TAG_DATETIME_ORIGINAL = 36867

const TYPE_SIZES: Record<number, number> = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8 }

interface IfdEntry {
  tag: number
  type: number
  count: number
  valueOffset: number // absolute offset of the value bytes inside the TIFF buffer
}

interface TiffReader {
  le: boolean
  buf: Buffer
  u16(o: number): number
  u32(o: number): number
}

function tiffReader(buf: Buffer): TiffReader | null {
  if (buf.length < 8) return null
  const order = buf.subarray(0, 2).toString('latin1')
  if (order !== 'II' && order !== 'MM') return null
  const le = order === 'II'
  const r: TiffReader = {
    le,
    buf,
    u16: (o) => (le ? buf.readUInt16LE(o) : buf.readUInt16BE(o)),
    u32: (o) => (le ? buf.readUInt32LE(o) : buf.readUInt32BE(o))
  }
  if (r.u16(2) !== 42) return null
  return r
}

function readIfd(r: TiffReader, offset: number): IfdEntry[] {
  if (offset <= 0 || offset + 2 > r.buf.length) return []
  const n = r.u16(offset)
  const entries: IfdEntry[] = []
  for (let i = 0; i < n; i++) {
    const e = offset + 2 + i * 12
    if (e + 12 > r.buf.length) break
    const tag = r.u16(e)
    const type = r.u16(e + 2)
    const count = r.u32(e + 4)
    const size = (TYPE_SIZES[type] ?? 1) * count
    const valueOffset = size <= 4 ? e + 8 : r.u32(e + 8)
    entries.push({ tag, type, count, valueOffset })
  }
  return entries
}

function asciiValue(r: TiffReader, e: IfdEntry): string {
  return r.buf
    .subarray(e.valueOffset, e.valueOffset + e.count)
    .toString('latin1')
    .replace(/\0+$/, '')
}

function shortValue(r: TiffReader, e: IfdEntry): number {
  return e.type === 4 ? r.u32(e.valueOffset) : r.u16(e.valueOffset)
}

function longValue(r: TiffReader, e: IfdEntry): number {
  return e.type === 3 ? r.u16(e.valueOffset) : r.u32(e.valueOffset)
}

/** Parse a TIFF-structured EXIF block (starting at the byte-order mark). */
export function parseExifTiff(tiff: Buffer): ExifSummary & { xmpInIfd0: boolean; iccInIfd0: Buffer | null } {
  const summary: ExifSummary & { xmpInIfd0: boolean; iccInIfd0: Buffer | null } = {
    hasGps: false,
    gpsTagCount: 0,
    xmpInIfd0: false,
    iccInIfd0: null
  }
  const r = tiffReader(tiff)
  if (!r) return summary
  const ifd0 = readIfd(r, r.u32(4))
  for (const e of ifd0) {
    if (e.tag === TAG_MAKE) summary.make = asciiValue(r, e)
    else if (e.tag === TAG_MODEL) summary.model = asciiValue(r, e)
    else if (e.tag === TAG_ORIENTATION) summary.orientation = shortValue(r, e)
    else if (e.tag === TAG_XMP) summary.xmpInIfd0 = true
    else if (e.tag === TAG_ICC) summary.iccInIfd0 = Buffer.from(tiff.subarray(e.valueOffset, e.valueOffset + e.count))
    else if (e.tag === TAG_GPS_IFD) {
      const gps = readIfd(r, longValue(r, e))
      summary.hasGps = true
      summary.gpsTagCount = gps.length
    } else if (e.tag === TAG_EXIF_IFD) {
      for (const x of readIfd(r, longValue(r, e))) {
        if (x.tag === TAG_DATETIME_ORIGINAL) summary.dateTimeOriginal = asciiValue(r, x)
      }
    }
  }
  return summary
}

function mergeExif(target: ExifSummary, src: ExifSummary): void {
  target.orientation ??= src.orientation
  target.make ??= src.make
  target.model ??= src.model
  target.dateTimeOriginal ??= src.dateTimeOriginal
  target.hasGps ||= src.hasGps
  target.gpsTagCount += src.gpsTagCount
}

function emptyResult(format: string): ContainerMetadata {
  return { format, hasExif: false, exif: { hasGps: false, gpsTagCount: 0 }, hasXmp: false, icc: null, notes: [] }
}

function readJpeg(buf: Buffer): ContainerMetadata {
  const res = emptyResult('jpeg')
  const iccParts: { seq: number; data: Buffer }[] = []
  let o = 2
  while (o + 4 <= buf.length) {
    if (buf[o] !== 0xff) break
    const marker = buf[o + 1]
    if (marker === 0xd9 || marker === 0xda) break
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01 || marker === 0xff) {
      o += marker === 0xff ? 1 : 2
      continue
    }
    const len = buf.readUInt16BE(o + 2)
    const data = buf.subarray(o + 4, o + 2 + len)
    if (marker === 0xe1 && data.subarray(0, 6).toString('latin1') === 'Exif\0\0') {
      res.hasExif = true
      res.notes.push('APP1 Exif')
      mergeExif(res.exif, parseExifTiff(data.subarray(6)))
    } else if (marker === 0xe1 && data.toString('latin1', 0, 29) === 'http://ns.adobe.com/xap/1.0/\0') {
      res.hasXmp = true
      res.notes.push('APP1 XMP')
    } else if (marker === 0xe2 && data.toString('latin1', 0, 12) === 'ICC_PROFILE\0') {
      iccParts.push({ seq: data[12], data: Buffer.from(data.subarray(14)) })
    }
    o += 2 + len
  }
  if (iccParts.length) {
    iccParts.sort((a, b) => a.seq - b.seq)
    res.icc = Buffer.concat(iccParts.map((p) => p.data))
    res.notes.push('APP2 ICC_PROFILE')
  }
  return res
}

function readPng(buf: Buffer): ContainerMetadata {
  const res = emptyResult('png')
  let o = 8
  while (o + 12 <= buf.length) {
    const len = buf.readUInt32BE(o)
    const type = buf.toString('latin1', o + 4, o + 8)
    const data = buf.subarray(o + 8, o + 8 + len)
    if (type === 'eXIf') {
      res.hasExif = true
      res.notes.push('eXIf')
      mergeExif(res.exif, parseExifTiff(data))
    } else if (type === 'iCCP') {
      const nul = data.indexOf(0)
      res.icc = inflateSync(data.subarray(nul + 2))
      res.notes.push('iCCP')
    } else if (type === 'iTXt' || type === 'tEXt' || type === 'zTXt') {
      const keyword = data.subarray(0, Math.max(0, data.indexOf(0))).toString('latin1')
      if (keyword === 'XML:com.adobe.xmp' || keyword === 'Raw profile type xmp') {
        res.hasXmp = true
        res.notes.push(`${type} ${keyword}`)
      }
      if (keyword === 'Raw profile type exif' || keyword === 'Raw profile type APP1') {
        res.hasExif = true
        res.notes.push(`${type} ${keyword}`)
      }
    } else if (type === 'IEND') break
    o += 12 + len
  }
  return res
}

function readWebp(buf: Buffer): ContainerMetadata {
  const res = emptyResult('webp')
  let o = 12
  while (o + 8 <= buf.length) {
    const type = buf.toString('latin1', o, o + 4)
    const len = buf.readUInt32LE(o + 4)
    const data = buf.subarray(o + 8, o + 8 + len)
    if (type === 'EXIF') {
      res.hasExif = true
      res.notes.push('EXIF chunk')
      const tiff = data.subarray(0, 6).toString('latin1') === 'Exif\0\0' ? data.subarray(6) : data
      mergeExif(res.exif, parseExifTiff(tiff))
    } else if (type === 'XMP ') {
      res.hasXmp = true
      res.notes.push('XMP chunk')
    } else if (type === 'ICCP') {
      res.icc = Buffer.from(data)
      res.notes.push('ICCP chunk')
    }
    o += 8 + len + (len % 2)
  }
  return res
}

function readTiff(buf: Buffer): ContainerMetadata {
  const res = emptyResult('tiff')
  const parsed = parseExifTiff(buf)
  // For a TIFF file IFD0 is the image directory; EXIF-like tags of interest live there.
  if (parsed.make !== undefined || parsed.model !== undefined || parsed.hasGps || parsed.dateTimeOriginal !== undefined) {
    res.hasExif = true
    res.notes.push('IFD0 EXIF tags')
  }
  mergeExif(res.exif, parsed)
  res.hasXmp = parsed.xmpInIfd0
  res.icc = parsed.iccInIfd0
  return res
}

/** ISOBMFF (AVIF/HEIF): Exif and XMP items listed in `iinf`, ICC from a `colr` `prof`/`rICC` box. */
function readIsobmff(buf: Buffer, format: string): ContainerMetadata {
  const res = emptyResult(format)
  // infe boxes (version >= 2): item_type four-character code.
  let idx = buf.indexOf('infe', 0, 'latin1')
  while (idx >= 4) {
    const boxStart = idx - 4
    const version = buf[idx + 4]
    let p = idx + 8
    if (version >= 2) {
      p += version === 2 ? 2 : 4 // item_ID
      p += 2 // item_protection_index
      const itemType = buf.toString('latin1', p, p + 4)
      if (itemType === 'Exif') {
        res.hasExif = true
        res.notes.push('Exif item')
      } else if (itemType === 'mime') {
        const rest = buf.toString('latin1', p + 4, Math.min(buf.length, boxStart + buf.readUInt32BE(boxStart)))
        if (rest.includes('application/rdf+xml')) {
          res.hasXmp = true
          res.notes.push('XMP mime item')
        }
      }
    }
    idx = buf.indexOf('infe', idx + 4, 'latin1')
  }
  let c = buf.indexOf('colr', 0, 'latin1')
  while (c >= 4) {
    const size = buf.readUInt32BE(c - 4)
    const kind = buf.toString('latin1', c + 4, c + 8)
    if (kind === 'prof' || kind === 'rICC') {
      res.icc = Buffer.from(buf.subarray(c + 8, c - 4 + size))
      res.notes.push(`colr ${kind}`)
      break
    }
    c = buf.indexOf('colr', c + 4, 'latin1')
  }
  return res
}

function readGif(buf: Buffer): ContainerMetadata {
  const res = emptyResult('gif')
  // Application extensions: XMP ("XMP DataXMP"), ICC ("ICCRGBG1012"); EXIF has no standard place in GIF.
  if (buf.indexOf('XMP DataXMP', 0, 'latin1') >= 0) {
    res.hasXmp = true
    res.notes.push('XMP application extension')
  }
  if (buf.indexOf('ICCRGBG1012', 0, 'latin1') >= 0) {
    res.icc = Buffer.alloc(1)
    res.notes.push('ICC application extension')
  }
  if (buf.indexOf('Exif\0\0', 0, 'latin1') >= 0) {
    res.hasExif = true
    res.notes.push('Exif bytes')
  }
  return res
}

export function readContainerMetadata(buf: Buffer): ContainerMetadata {
  const format = detectFormat(buf)
  switch (format) {
    case 'jpeg':
      return readJpeg(buf)
    case 'png':
      return readPng(buf)
    case 'webp':
      return readWebp(buf)
    case 'tiff':
      return readTiff(buf)
    case 'avif':
    case 'heic':
      return readIsobmff(buf, format)
    case 'gif':
      return readGif(buf)
    default:
      return emptyResult(format)
  }
}
