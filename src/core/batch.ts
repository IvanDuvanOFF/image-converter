/**
 * Batch conversion: output planning and validation, bounded parallelism,
 * per-file progress events and the final per-file result (AC-6, AC-8, TP-1,
 * TP-3). One failing file never stops the others.
 */
import { randomUUID } from 'node:crypto'
import { availableParallelism, cpus } from 'node:os'
import {
  clampQuality,
  isOutputFormat,
  type BatchProgressEvent,
  type BatchRequest,
  type BatchResult,
  type FileResult
} from '../shared/conversion'
import { convertFile } from './convert'
import { validateBatchOutput } from './plan'
import { removeStaleTemporaryFiles } from './output'
import { conversionProblem, describeConversionError } from './errors'
import { message } from '../shared/messages'
import { pathKey } from './expand'

export { planBatch, validateBatchOutput, type BatchPlan, type BatchValidation } from './plan'

export const MAX_CONCURRENCY = 16

/** `min(4, cpu count)`, at least 1. */
export function defaultConcurrency(): number {
  let cores = 1
  try {
    cores = typeof availableParallelism === 'function' ? availableParallelism() : cpus().length
  } catch {
    cores = 1
  }
  return Math.max(1, Math.min(4, cores))
}

function normalizeConcurrency(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return defaultConcurrency()
  return Math.max(1, Math.min(MAX_CONCURRENCY, Math.floor(value)))
}

export interface ConvertBatchOptions {
  /** Receives `batch-start`, `file-progress` and `batch-end` events in order. */
  onProgress?: (event: BatchProgressEvent) => void
  /** Aborting stops pending files only; files already being converted finish. */
  signal?: AbortSignal
  /** Identifier copied into events and the result; random UUID by default. */
  batchId?: string
}

/**
 * Convert a batch. Resolves with the per-file result; it does not reject for
 * per-file problems or an unusable output folder (status `rejected`).
 * Throws `TypeError` only for an invalid request shape (programming error).
 */
export async function convertBatch(request: BatchRequest, options: ConvertBatchOptions = {}): Promise<BatchResult> {
  if (!request || !Array.isArray(request.files)) throw new TypeError('request.files must be an array')
  if (!isOutputFormat(request.format)) throw new TypeError(`Unsupported output format: ${String(request.format)}`)

  const batchId = options.batchId ?? randomUUID()
  const emit = (event: BatchProgressEvent): void => {
    try {
      options.onProgress?.(event)
    } catch {
      // A failing listener must not break the batch.
    }
  }
  const quality = clampQuality(request.quality)
  const concurrency = normalizeConcurrency(request.concurrency)
  const files = request.files
  const total = files.length

  const finish = (result: Omit<BatchResult, 'batchId' | 'total' | 'succeeded' | 'failed' | 'cancelled'>): BatchResult => {
    const full: BatchResult = {
      batchId,
      total,
      succeeded: result.files.filter((file) => file.status === 'done').length,
      failed: result.files.filter((file) => file.status === 'error').length,
      cancelled: result.files.filter((file) => file.status === 'cancelled').length,
      ...result
    }
    emit({ type: 'batch-end', batchId, result: full })
    return full
  }

  if (total === 0) {
    return finish({ status: 'completed', files: [], outputRoots: [] })
  }

  const validation = await validateBatchOutput(request)
  if (!validation.ok) {
    return finish({ status: 'rejected', reason: validation.reason, problem: validation.problem, files: [], outputRoots: [] })
  }
  const { targets, outputRoots, folderErrors } = validation.plan
  await removeStaleTemporaryFiles([...outputRoots, ...targets.map((target) => target.dir)], files.map((file) => file.path))

  emit({
    type: 'batch-start',
    batchId,
    total,
    outputRoots,
    files: files.map((file, index) => ({ index, sourcePath: file.path, status: 'pending' as const }))
  })

  const results: FileResult[] = new Array(total)
  let completed = 0
  let next = 0
  const successfulRoots = new Map<string, string>()

  const settle = (result: FileResult): void => {
    results[result.index] = result
    if (result.status === 'done') {
      const root = targets[result.index].root
      successfulRoots.set(pathKey(root), root)
    }
    completed++
    emit({
      type: 'file-progress',
      batchId,
      index: result.index,
      sourcePath: result.sourcePath,
      status: result.status,
      outputPath: result.outputPath,
      error: result.error,
      problem: result.problem,
      completed,
      total
    })
  }

  const runLane = async (): Promise<void> => {
    while (next < total) {
      const index = next++
      const sourcePath = files[index].path
      if (options.signal?.aborted) {
        settle({ index, sourcePath, status: 'cancelled', error: 'Cancelled', problem: { code: 'cancelled' } })
        continue
      }
      if (folderErrors[index]) {
        const problem = folderErrors[index]
        settle({ index, sourcePath, status: 'error', error: message(problem), problem })
        continue
      }
      emit({ type: 'file-progress', batchId, index, sourcePath, status: 'processing', completed, total })
      let outcome
      try {
        outcome = await convertFile(sourcePath, { format: request.format, quality, outputDir: targets[index].dir })
      } catch (error) {
        outcome = { ok: false as const, error: describeConversionError(error), problem: conversionProblem(error) }
      }
      settle(
        outcome.ok
          ? { index, sourcePath, status: 'done', outputPath: outcome.outputPath }
          : { index, sourcePath, status: 'error', error: outcome.error, problem: outcome.problem }
      )
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, total) }, () => runLane()))

  const cancelled = results.some((result) => result.status === 'cancelled')
  return finish({ status: cancelled ? 'cancelled' : 'completed', files: results, outputRoots: outputRoots.filter((root) => successfulRoots.has(pathKey(root))) })
}
