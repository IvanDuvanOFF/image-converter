/**
 * Validation of every value received over IPC from the renderer. Invalid
 * input throws, which rejects the renderer's `invoke` promise.
 */
import { isAbsolute } from 'node:path'
import {
  clampQuality,
  isOutputFormat,
  type BatchFileInput,
  type Settings
} from '../shared/conversion'
import type { StartBatchRequest } from '../shared/api'

export const MAX_PATHS = 100_000
const MAX_PATH_LENGTH = 32_767

export class IpcValidationError extends Error {
  constructor(message: string) {
    super(`Invalid argument: ${message}`)
    this.name = 'IpcValidationError'
  }
}

export function isAbsolutePath(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= MAX_PATH_LENGTH &&
    !value.includes('\0') &&
    isAbsolute(value)
  )
}

export function assertAbsolutePath(value: unknown, name: string): string {
  if (!isAbsolutePath(value)) throw new IpcValidationError(`${name} must be an absolute path`)
  return value
}

export function validatePathList(value: unknown, name = 'paths'): string[] {
  if (!Array.isArray(value)) throw new IpcValidationError(`${name} must be an array`)
  if (value.length > MAX_PATHS) throw new IpcValidationError(`${name} has more than ${MAX_PATHS} entries`)
  return value.map((item, index) => assertAbsolutePath(item, `${name}[${index}]`))
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function validateStartBatchRequest(value: unknown): StartBatchRequest {
  if (!isPlainObject(value)) throw new IpcValidationError('request must be an object')
  const { files, format, quality, outputDir } = value
  if (!Array.isArray(files)) throw new IpcValidationError('request.files must be an array')
  if (files.length > MAX_PATHS) throw new IpcValidationError(`request.files has more than ${MAX_PATHS} entries`)
  const cleanFiles: BatchFileInput[] = files.map((file, index) => {
    if (!isPlainObject(file)) throw new IpcValidationError(`request.files[${index}] must be an object`)
    const path = assertAbsolutePath(file.path, `request.files[${index}].path`)
    const root = file.sourceRoot
    if (root !== undefined && root !== null && !isAbsolutePath(root)) {
      throw new IpcValidationError(`request.files[${index}].sourceRoot must be an absolute path or null`)
    }
    return { path, sourceRoot: root ?? null }
  })
  if (!isOutputFormat(format)) throw new IpcValidationError('request.format is not a supported output format')
  if (typeof quality !== 'number' || !Number.isFinite(quality)) {
    throw new IpcValidationError('request.quality must be a finite number')
  }
  if (outputDir !== null && !isAbsolutePath(outputDir)) {
    throw new IpcValidationError('request.outputDir must be an absolute path or null')
  }
  return { files: cleanFiles, format, quality: clampQuality(quality), outputDir }
}

export function validateSettingsPartial(value: unknown): Partial<Settings> {
  if (!isPlainObject(value)) throw new IpcValidationError('settings must be an object')
  const result: Partial<Settings> = {}
  if ('outputDir' in value && value.outputDir !== undefined) {
    if (value.outputDir !== null && !isAbsolutePath(value.outputDir)) {
      throw new IpcValidationError('settings.outputDir must be an absolute path or null')
    }
    result.outputDir = value.outputDir
  }
  if ('format' in value && value.format !== undefined) {
    if (!isOutputFormat(value.format)) throw new IpcValidationError('settings.format is not a supported output format')
    result.format = value.format
  }
  if ('quality' in value && value.quality !== undefined) {
    if (typeof value.quality !== 'number' || !Number.isFinite(value.quality)) {
      throw new IpcValidationError('settings.quality must be a finite number')
    }
    result.quality = clampQuality(value.quality)
  }
  return result
}

export function validateBatchId(value: unknown): string {
  if (typeof value !== 'string' || !/^[0-9a-f-]{36}$/i.test(value)) {
    throw new IpcValidationError('batchId must be a batch identifier')
  }
  return value
}
