/**
 * Conversion of a single file with sharp (libvips); HEIC/HEIF is decoded by
 * libheif first (see heif.ts).
 *
 * Policy:
 * - decode by content; supported decoded formats: JPEG, PNG, WebP, AVIF,
 *   GIF, TIFF, SVG, HEIC/HEIF;
 * - EXIF orientation applied to the pixels, ICC profile kept, all other
 *   metadata dropped (Q-7);
 * - animation kept for GIF/WebP -> GIF/WebP, first frame otherwise (Q-8);
 * - alpha flattened onto white for JPEG; GIF converted to sRGB before
 *   palette reduction; PNG lossless, TIFF with lossless LZW compression;
 * - quality applies to WebP, JPEG and AVIF (AC-4);
 * - sharp's default pixel limit; sources are only read (AC-7).
 */
import { mkdir, open, readFile, unlink } from 'node:fs/promises'
import sharp, { type Metadata, type Sharp, type SharpOptions } from 'sharp'
import { ANIMATED_OUTPUT_FORMATS, clampQuality, type OutputFormat } from '../shared/conversion'
import { ConversionError, conversionProblem, readProblem, writeProblem, describeConversionError, describeReadError, describeWriteError } from './errors'
import type { Problem } from '../shared/messages'
import { attachIccToPng, decodeHeic, isHeicContainer } from './heif'
import { commitOutput, outputNameParts, releaseName, reserveOutputName, temporaryPath, trackTemporaryFile, releaseTemporaryFile } from './output'

/** sharp `metadata().format` values accepted as input. */
const SUPPORTED_DECODED_FORMATS = new Set(['jpeg', 'png', 'webp', 'gif', 'tiff', 'svg', 'heif'])

/** Abort on decoder errors and truncated data; tolerate harmless warnings. */
const FAIL_ON: SharpOptions['failOn'] = 'error'

export interface ConvertFileOptions {
  format: OutputFormat
  quality?: number
  /** Folder to write into; created if missing. */
  outputDir: string
}

export type ConvertFileResult = { ok: true; outputPath: string } | { ok: false; error: string; problem: Problem }

interface PreparedInput {
  pipeline: Sharp
  hasAlpha: boolean
  keepIcc: boolean
}

async function prepareSharpInput(buffer: Buffer, format: OutputFormat): Promise<PreparedInput> {
  let meta: Metadata
  try {
    meta = await sharp(buffer, { failOn: FAIL_ON }).metadata()
  } catch (error) {
    throw new ConversionError(describeConversionError(error), conversionProblem(error))
  }
  const detected = meta.format ?? 'unknown'
  if (!SUPPORTED_DECODED_FORMATS.has(detected)) {
    throw new ConversionError(`Unsupported image format (${detected})`)
  }
  if (detected === 'heif' && meta.compression && meta.compression !== 'av1') {
    // HEVC-coded HEIF that was not recognised by its brands.
    return prepareHeicInput(buffer)
  }

  const pages = meta.pages ?? 1
  const animated =
    pages > 1 &&
    (detected === 'gif' || detected === 'webp') &&
    (ANIMATED_OUTPUT_FORMATS as readonly string[]).includes(format)

  const pipeline = sharp(buffer, {
    failOn: FAIL_ON,
    animated,
    // EXIF orientation is applied to single images; animated frames are kept as stored.
    autoOrient: !animated
  })
  const keepIcc = Boolean(meta.icc) && meta.space !== 'cmyk'
  return { pipeline, hasAlpha: Boolean(meta.hasAlpha), keepIcc }
}

async function prepareHeicInput(buffer: Buffer): Promise<PreparedInput> {
  const decoded = await decodeHeic(buffer)
  const raw = { width: decoded.width, height: decoded.height, channels: 4 as const }
  if (decoded.icc) {
    // Tag the decoded pixels with the HEIC's ICC profile through a lossless
    // PNG intermediate (sharp cannot attach a profile to raw input without
    // converting the pixels).
    let intermediate = sharp(decoded.data, { raw })
    if (!decoded.hasAlpha) intermediate = intermediate.removeAlpha()
    const png = await intermediate.png({ compressionLevel: 1, adaptiveFiltering: false }).toBuffer()
    return {
      pipeline: sharp(attachIccToPng(png, decoded.icc), { failOn: FAIL_ON }),
      hasAlpha: decoded.hasAlpha,
      keepIcc: true
    }
  }
  let pipeline = sharp(decoded.data, { raw })
  if (!decoded.hasAlpha) pipeline = pipeline.removeAlpha()
  return { pipeline, hasAlpha: decoded.hasAlpha, keepIcc: false }
}

function applyOutputFormat(input: PreparedInput, format: OutputFormat, quality: number): Sharp {
  let pipeline = input.pipeline
  // Only the ICC profile is kept; EXIF (GPS, camera, ...) and XMP are dropped
  // because sharp strips all metadata unless asked to keep it.
  if (input.keepIcc && format !== 'gif') pipeline = pipeline.keepIccProfile()
  switch (format) {
    case 'webp':
      return pipeline.webp({ quality })
    case 'jpeg':
      return pipeline.flatten({ background: '#ffffff' }).jpeg({ quality })
    case 'avif':
      return pipeline.avif({ quality })
    case 'png':
      return pipeline.png()
    case 'tiff':
      return pipeline.tiff({ compression: 'lzw' })
    case 'gif':
      return pipeline.toColourspace('srgb').gif()
  }
}

/**
 * Convert one source file into `options.outputDir`. Never throws for
 * per-file problems; returns `{ ok: false, error }` with a readable reason.
 */
export async function convertFile(sourcePath: string, options: ConvertFileOptions): Promise<ConvertFileResult> {
  const quality = clampQuality(options.quality)

  let buffer: Buffer
  try {
    // Read-only access; the source is never opened for writing (AC-7).
    buffer = await readFile(sourcePath, { flag: 'r' })
  } catch (error) {
    return { ok: false, error: describeReadError(error), problem: readProblem(error) }
  }
  if (buffer.length === 0) return { ok: false, error: 'The file is empty', problem: { code: 'empty-file' } }

  let pipeline: Sharp
  try {
    const prepared = isHeicContainer(buffer)
      ? await prepareHeicInput(buffer)
      : await prepareSharpInput(buffer, options.format)
    pipeline = applyOutputFormat(prepared, options.format, quality)
  } catch (error) {
    return { ok: false, error: describeConversionError(error), problem: conversionProblem(error) }
  }

  const dir = options.outputDir
  try {
    await mkdir(dir, { recursive: true })
  } catch (error) {
    return { ok: false, error: describeWriteError(error, dir), problem: writeProblem(error, dir) }
  }

  const { baseName, extension } = outputNameParts(sourcePath, options.format)
  let reserved: string
  try {
    reserved = await reserveOutputName(dir, baseName, extension)
  } catch (error) {
    return { ok: false, error: describeWriteError(error, dir), problem: writeProblem(error, dir) }
  }

  const temp = temporaryPath(dir, extension)
  trackTemporaryFile(temp)
  let finalPath = reserved
  try {
    try {
      // Create the temporary file first so that a write problem is reported as such.
      const handle = await open(temp, 'wx')
      await handle.close()
    } catch (error) {
      return { ok: false, error: describeWriteError(error, dir), problem: writeProblem(error, dir) }
    }
    try {
      // Decoding is lazy in libvips: damaged pixel data fails here.
      await pipeline.toFile(temp)
    } catch (error) {
      const code = (error as { code?: string }).code
      return { ok: false, error: code ? describeWriteError(error, dir) : describeConversionError(error), problem: code ? writeProblem(error, dir) : conversionProblem(error) }
    }
    try {
      finalPath = await commitOutput(temp, reserved, baseName, extension)
    } catch (error) {
      return { ok: false, error: describeWriteError(error, dir), problem: writeProblem(error, dir) }
    }
    return { ok: true, outputPath: finalPath }
  } finally {
    releaseName(reserved)
    if (finalPath !== reserved) releaseName(finalPath)
    // Remove the temporary file if it is still there (failure paths).
    await unlink(temp).catch(() => undefined)
    releaseTemporaryFile(temp)
  }
}
