/**
 * HEIC/HEIF decoding (D-2) with libheif compiled to WebAssembly (libheif-js).
 *
 * The prebuilt sharp binaries cannot decode HEVC-coded HEIF, so HEIC files are
 * decoded here into raw RGBA pixels and then handed to sharp. libheif applies
 * the HEIF transformation properties (irot/imir/clap) while decoding, and the
 * raw pixels carry no EXIF, so the picture is never rotated a second time by
 * the EXIF orientation tag (AC-3a).
 *
 * libheif-js does not expose the colour profile through its JS wrapper, so the
 * ICC profile of the primary image is read directly from the HEIF container
 * (`colr` box of type `prof`/`rICC` associated with the primary item).
 */
import { crc32, deflateSync } from 'node:zlib'
import type { LibheifModule } from 'libheif-js/wasm-bundle.js'
import { ConversionError } from './errors'

/** Same limit as sharp's default `limitInputPixels` (0x3FFF * 0x3FFF). */
export const MAX_INPUT_PIXELS = 0x3fff * 0x3fff

const HEIF_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs', 'mif1', 'msf1', 'mif2'])
const AVIF_BRANDS = new Set(['avif', 'avis'])

function fourcc(buffer: Uint8Array, offset: number): string {
  return String.fromCharCode(buffer[offset], buffer[offset + 1], buffer[offset + 2], buffer[offset + 3])
}

/** Brands from the leading `ftyp` box, or `null` if the buffer is not ISOBMFF. */
export function readFtypBrands(buffer: Uint8Array): string[] | null {
  if (buffer.length < 16 || fourcc(buffer, 4) !== 'ftyp') return null
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength)
  const size = Math.min(view.getUint32(0), buffer.length)
  if (size < 16) return null
  const brands = [fourcc(buffer, 8)]
  for (let offset = 16; offset + 4 <= size; offset += 4) brands.push(fourcc(buffer, offset))
  return brands
}

/**
 * True for HEIF files that are not AVIF (AVIF is decoded by sharp itself).
 * Detection is by content (ftyp brands), not by file extension.
 */
export function isHeicContainer(buffer: Uint8Array): boolean {
  const brands = readFtypBrands(buffer)
  if (!brands) return false
  if (brands.some((brand) => AVIF_BRANDS.has(brand))) return false
  return brands.some((brand) => HEIF_BRANDS.has(brand))
}

// ---------------------------------------------------------------------------
// Minimal ISOBMFF box walker for the ICC profile

interface Box {
  type: string
  /** Start of the payload (after the header). */
  start: number
  end: number
}

function readBoxes(view: DataView, start: number, end: number): Box[] {
  const boxes: Box[] = []
  let offset = start
  while (offset + 8 <= end) {
    let size = view.getUint32(offset)
    const type = String.fromCharCode(
      view.getUint8(offset + 4),
      view.getUint8(offset + 5),
      view.getUint8(offset + 6),
      view.getUint8(offset + 7)
    )
    let header = 8
    if (size === 1) {
      if (offset + 16 > end) break
      const large = view.getBigUint64(offset + 8)
      if (large > BigInt(end - offset)) break
      size = Number(large)
      header = 16
    } else if (size === 0) {
      size = end - offset
    }
    if (size < header || offset + size > end) break
    boxes.push({ type, start: offset + header, end: offset + size })
    offset += size
  }
  return boxes
}

/** ICC profile of the primary image, or `undefined` if none is stored. */
export function extractHeifIccProfile(buffer: Uint8Array): Buffer | undefined {
  try {
    const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength)
    const meta = readBoxes(view, 0, buffer.length).find((box) => box.type === 'meta')
    if (!meta) return undefined
    // `meta` is a full box: 4 bytes version/flags before its children.
    const metaChildren = readBoxes(view, meta.start + 4, meta.end)

    let primaryId: number | undefined
    const pitm = metaChildren.find((box) => box.type === 'pitm')
    if (pitm) {
      const version = view.getUint8(pitm.start)
      primaryId = version === 0 ? view.getUint16(pitm.start + 4) : view.getUint32(pitm.start + 4)
    }

    const iprp = metaChildren.find((box) => box.type === 'iprp')
    if (!iprp) return undefined
    const iprpChildren = readBoxes(view, iprp.start, iprp.end)
    const ipco = iprpChildren.find((box) => box.type === 'ipco')
    if (!ipco) return undefined
    const properties = readBoxes(view, ipco.start, ipco.end)

    const iccOf = (property: Box | undefined): Buffer | undefined => {
      if (!property || property.type !== 'colr' || property.end - property.start <= 4) return undefined
      const colourType = fourcc(buffer, property.start)
      if (colourType !== 'prof' && colourType !== 'rICC') return undefined
      return Buffer.from(buffer.subarray(property.start + 4, property.end))
    }

    if (primaryId !== undefined) {
      for (const ipma of iprpChildren.filter((box) => box.type === 'ipma')) {
        const version = view.getUint8(ipma.start)
        const flags = view.getUint32(ipma.start) & 0xffffff
        let offset = ipma.start + 4
        const entryCount = view.getUint32(offset)
        offset += 4
        for (let entry = 0; entry < entryCount && offset < ipma.end; entry++) {
          const itemId = version < 1 ? view.getUint16(offset) : view.getUint32(offset)
          offset += version < 1 ? 2 : 4
          const count = view.getUint8(offset)
          offset += 1
          for (let i = 0; i < count; i++) {
            let index: number
            if (flags & 1) {
              index = view.getUint16(offset) & 0x7fff
              offset += 2
            } else {
              index = view.getUint8(offset) & 0x7f
              offset += 1
            }
            if (itemId === primaryId && index > 0) {
              const icc = iccOf(properties[index - 1])
              if (icc) return icc
            }
          }
        }
      }
    }
    return undefined
  } catch {
    return undefined
  }
}

// ---------------------------------------------------------------------------
// Decoding

let libheifPromise: Promise<LibheifModule> | null = null

/** Load the WASM decoder once per thread (lazily: only when a HEIC file is met). */
export function loadLibheif(): Promise<LibheifModule> {
  if (!libheifPromise) {
    libheifPromise = import('libheif-js/wasm-bundle.js').then(
      (module) => (module as unknown as { default?: LibheifModule }).default ?? (module as unknown as LibheifModule)
    )
    libheifPromise.catch(() => {
      libheifPromise = null
    })
  }
  return libheifPromise
}

export interface DecodedHeif {
  width: number
  height: number
  /** Interleaved RGBA, 8 bit per channel, transformations applied. */
  data: Buffer
  hasAlpha: boolean
  icc?: Buffer
}

export async function decodeHeic(buffer: Uint8Array): Promise<DecodedHeif> {
  const libheif = await loadLibheif()
  const decoder = new libheif.HeifDecoder()
  let images: ReturnType<typeof decoder.decode> = []
  try {
    images = decoder.decode(buffer)
    if (!images.length) {
      throw new ConversionError('The HEIC/HEIF file is damaged or contains no decodable image')
    }
    const image = images.find((candidate) => candidate.is_primary()) ?? images[0]
    const width = image.get_width()
    const height = image.get_height()
    if (!(width > 0 && height > 0)) {
      throw new ConversionError('The HEIC/HEIF file is damaged (invalid image size)')
    }
    if (width * height > MAX_INPUT_PIXELS) {
      throw new ConversionError('The image is too large (it exceeds the 268 megapixel limit)', { code: 'image-too-large' })
    }
    const pixels = new Uint8ClampedArray(width * height * 4)
    await new Promise<void>((resolveDisplay, rejectDisplay) => {
      image.display({ data: pixels, width, height }, (result) => {
        if (result) resolveDisplay()
        else
          rejectDisplay(
            new ConversionError('The HEIC/HEIF image cannot be decoded (damaged file or unsupported coding)')
          )
      })
    })
    return {
      width,
      height,
      data: Buffer.from(pixels.buffer, pixels.byteOffset, pixels.byteLength),
      hasAlpha: image.has_alpha_channel(),
      icc: extractHeifIccProfile(buffer)
    }
  } finally {
    for (const image of images) {
      try {
        image.free()
      } catch {
        // ignore
      }
    }
    try {
      decoder.decoder?.delete()
    } catch {
      // ignore
    }
  }
}

// ---------------------------------------------------------------------------
// Attaching an ICC profile to a lossless PNG intermediate

function pngChunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const typeAndData = Buffer.concat([Buffer.from(type, 'latin1'), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(typeAndData) >>> 0)
  return Buffer.concat([length, typeAndData, crc])
}

/**
 * Insert an `iCCP` chunk right after `IHDR` of a PNG produced by sharp, so the
 * pixels are tagged with (not converted to) the given profile.
 */
export function attachIccToPng(png: Buffer, icc: Buffer): Buffer {
  const ihdrEnd = 8 + 4 + 4 + 13 + 4
  if (png.length < ihdrEnd || png.toString('latin1', 12, 16) !== 'IHDR') return png
  const data = Buffer.concat([Buffer.from('ICC Profile\0\0', 'latin1'), deflateSync(icc)])
  return Buffer.concat([png.subarray(0, ihdrEnd), pngChunk('iCCP', data), png.subarray(ihdrEnd)])
}
