/**
 * Turning low-level errors (fs, libvips, libheif) into short human-readable
 * reasons for per-file and per-batch messages.
 */

import { type Problem } from '../shared/messages'

/** An error with a stable failure descriptor. Legacy messages remain for diagnostics. */
export class ConversionError extends Error {
  constructor(message: string, readonly problem: Problem = { code: 'unsupported-or-damaged' }) {
    super(message)
    this.name = 'ConversionError'
  }
}

export function conversionProblem(error: unknown): Problem {
  if (error instanceof ConversionError) return error.problem
  const text = (error instanceof Error ? error.message : String(error)).toLowerCase()
  if (text.includes('pixel limit')) return { code: 'image-too-large' }
  if (text.includes('no space left') || text.includes('disk full')) return { code: 'disk-full' }
  if (/unsupported|premature|truncated|corrupt|invalid|bad |not a |read error|load_buffer|unable to|error parsing|xml/.test(text)) {
    return { code: 'unsupported-or-damaged' }
  }
  return { code: 'conversion-failed' }
}

export function readProblem(error: unknown): Problem {
  if (error instanceof ConversionError) return error.problem
  switch (errnoCode(error)) {
    case 'ENOENT': return { code: 'source-not-found' }
    case 'EACCES': case 'EPERM': return { code: 'source-not-readable' }
    case 'EISDIR': return { code: 'source-is-folder' }
    case 'EBUSY': return { code: 'source-locked' }
    default: return conversionProblem(error)
  }
}

export function writeProblem(error: unknown, path: string): Problem {
  if (error instanceof ConversionError) return error.problem
  switch (errnoCode(error)) {
    case 'ENOSPC': return { code: 'disk-full', path }
    case 'ENAMETOOLONG': return { code: 'output-path-too-long', path }
    default: return { code: 'folder-not-writable', path }
  }
}

function errnoCode(error: unknown): string | undefined {
  if (error && typeof error === 'object' && 'code' in error) {
    const code = (error as { code: unknown }).code
    return typeof code === 'string' ? code : undefined
  }
  return undefined
}

function firstLine(text: string): string {
  const line = text.split(/\r?\n/).find((part) => part.trim().length > 0) ?? text
  return line.trim().slice(0, 300)
}

/** Reason for a failure while reading a source file. */
export function describeReadError(error: unknown): string {
  if (error instanceof ConversionError) return error.message
  switch (errnoCode(error)) {
    case 'ENOENT':
      return 'Source file not found'
    case 'EACCES':
    case 'EPERM':
      return 'Cannot read the source file: permission denied'
    case 'EISDIR':
      return 'The source is a folder, not a file'
    case 'EBUSY':
      return 'The source file is locked by another program'
  }
  return describeConversionError(error)
}

/** Reason for a failure while writing into `folder`. */
export function describeWriteError(error: unknown, folder: string): string {
  if (error instanceof ConversionError) return error.message
  switch (errnoCode(error)) {
    case 'EACCES':
    case 'EPERM':
      return `Cannot write to the output folder "${folder}": permission denied`
    case 'EROFS':
      return `Cannot write to the output folder "${folder}": the disk is read-only`
    case 'ENOSPC':
      return `Not enough disk space in "${folder}"`
    case 'ENOENT':
      return `The output folder "${folder}" does not exist and cannot be created`
    case 'ENOTDIR':
    case 'EEXIST':
      return `Cannot use "${folder}" as the output folder: a file with this name is in the way`
    case 'ENAMETOOLONG':
      return `The output path in "${folder}" is too long`
  }
  return describeConversionError(error)
}

/** Reason for a decoding/encoding failure. */
export function describeConversionError(error: unknown): string {
  if (error instanceof ConversionError) return error.message
  const message = error instanceof Error ? error.message : String(error)
  const lower = message.toLowerCase()
  if (lower.includes('pixel limit')) {
    return 'The image is too large (it exceeds the 268 megapixel limit)'
  }
  if (lower.includes('no space left') || lower.includes('disk full')) {
    return 'Not enough disk space in the output folder'
  }
  if (lower.includes('unsupported image format')) {
    return 'Not a supported image, or the file is damaged'
  }
  if (
    lower.includes('premature end') ||
    lower.includes('truncated') ||
    lower.includes('corrupt') ||
    lower.includes('invalid') ||
    lower.includes('bad ') ||
    lower.includes('not a ') ||
    lower.includes('read error') ||
    lower.includes('load_buffer') ||
    lower.includes('unable to') ||
    lower.includes('error parsing') ||
    lower.includes('xml')
  ) {
    return `The image is damaged or cannot be decoded (${firstLine(message)})`
  }
  return `Conversion failed: ${firstLine(message)}`
}
