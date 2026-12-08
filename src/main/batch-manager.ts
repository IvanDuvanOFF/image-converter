/**
 * Runs batches in a long-lived worker thread and forwards progress events to
 * the renderer that started them (D-3, AC-8).
 */
import { randomUUID } from 'node:crypto'
import { Worker } from 'node:worker_threads'
import type { WebContents } from 'electron'
import workerPath from './conversion-worker?modulePath'
import { planBatch, validateBatchOutput } from '../core/plan'
import { removeStaleTemporaryFiles } from '../core/output'
import { message, type Problem } from '../shared/messages'
import { pathKey } from '../core/expand'
import { IpcChannels, type StartBatchRequest, type StartBatchResponse } from '../shared/api'
import type { BatchProgressEvent, BatchResult, FileResult } from '../shared/conversion'
import type { MainToWorkerMessage, WorkerToMainMessage } from './worker-protocol'

interface ActiveBatch {
  sender: WebContents
  request: StartBatchRequest
  successfulRoots: Map<string, string>
  /** Planned output roots in plan order (defines the order of the result). */
  plannedRoots: string[]
  results: Map<number, FileResult>
}

export class BatchManager {
  private disposing = false
  private worker: Worker | null = null
  private readonly active = new Map<string, ActiveBatch>()
  /** Output roots of batches started in this session (allowed for `openFolder`). */
  private readonly openableRoots = new Set<string>()

  async start(sender: WebContents, request: StartBatchRequest): Promise<StartBatchResponse> {
    if (this.disposing || this.active.size > 0) {
      const problem: Problem = { code: 'invalid-argument' }
      return { ok: false, reason: message(problem), problem }
    }
    if (request.files.length === 0) return { ok: false, reason: 'There are no files to convert', problem: { code: 'no-files' } }

    const validation = await validateBatchOutput(request)
    if (!validation.ok) return { ok: false, reason: validation.reason, problem: validation.problem }
    if (this.disposing || this.active.size > 0) {
      const problem: Problem = { code: 'invalid-argument' }
      return { ok: false, reason: message(problem), problem }
    }

    const batchId = randomUUID()
    const { outputRoots } = validation.plan
    this.active.set(batchId, { sender, request, successfulRoots: new Map(), plannedRoots: outputRoots, results: new Map() })

    const startMessage: MainToWorkerMessage = {
      type: 'start',
      batchId,
      request: {
        files: request.files,
        format: request.format,
        quality: request.quality,
        outputDir: request.outputDir
      }
    }
    // Post after the invoke reply has been sent, so the renderer learns the
    // batch id before the first progress event.
    setImmediate(() => {
      if (this.disposing) {
        this.failBatch(batchId, { code: 'cancelled' })
        return
      }
      try {
        this.ensureWorker().postMessage(startMessage)
      } catch {
        this.failBatch(batchId, { code: 'worker-gone' })
      }
    })
    return { ok: true, batchId, total: request.files.length, outputRoots }
  }

  cancel(batchId: string): void {
    if (!this.active.has(batchId) || !this.worker) return
    const message: MainToWorkerMessage = { type: 'cancel', batchId }
    this.worker.postMessage(message)
  }

  isOpenableFolder(folder: string): boolean {
    return this.openableRoots.has(pathKey(folder))
  }

  async dispose(): Promise<void> {
    this.disposing = true
    const batches = [...this.active.values()]
    const sources = batches.flatMap((batch) => batch.request.files.map((file) => file.path))
    const folders = batches.flatMap((batch) => {
      const plan = planBatch(batch.request)
      return [...plan.outputRoots, ...plan.targets.map((target) => target.dir)]
    })
    for (const batchId of this.active.keys()) this.cancel(batchId)
    const deadline = Date.now() + 5000
    while (this.active.size > 0 && Date.now() < deadline) {
      await new Promise<void>((resolve) => setTimeout(resolve, 25))
    }
    const worker = this.worker
    this.worker = null
    if (worker) await worker.terminate()
    await removeStaleTemporaryFiles(folders, sources)
  }

  private ensureWorker(): Worker {
    if (this.worker) return this.worker
    const worker = new Worker(workerPath)
    worker.on('message', (message: WorkerToMainMessage) => this.onWorkerMessage(message))
    worker.on('error', () => {
      this.onWorkerGone(worker, { code: 'worker-gone' })
    })
    worker.on('exit', () => {
      this.onWorkerGone(worker, { code: 'worker-gone' })
    })
    this.worker = worker
    return worker
  }

  private onWorkerGone(worker: Worker, problem: Problem): void {
    if (this.worker !== worker) return
    this.worker = null
    for (const batchId of [...this.active.keys()]) this.failBatch(batchId, problem)
  }

  private onWorkerMessage(message: WorkerToMainMessage): void {
    if (message.type === 'failed') {
      this.failBatch(message.batchId, message.problem)
      return
    }
    const event = message.event
    const batch = this.active.get(event.batchId)
    if (!batch) return
    if (event.type === 'file-progress' && event.status !== 'processing') {
      batch.results.set(event.index, {
        index: event.index,
        sourcePath: event.sourcePath,
        status: event.status,
        outputPath: event.outputPath,
        error: event.error,
        problem: event.problem
      })
      if (event.status === 'done') {
        const root = planBatch(batch.request).targets[event.index].root
        const key = pathKey(root)
        batch.successfulRoots.set(key, root)
        this.openableRoots.add(key)
      }
    }
    if (event.type === 'batch-end') this.active.delete(event.batchId)
    this.send(batch.sender, event)
  }

  /** End a batch whose worker failed: every unfinished file becomes an error. */
  private failBatch(batchId: string, problem: Problem): void {
    const reason = message(problem)
    const batch = this.active.get(batchId)
    if (!batch) return
    this.active.delete(batchId)
    const files: FileResult[] = batch.request.files.map(
      (file, index) =>
        batch.results.get(index) ?? { index, sourcePath: file.path, status: 'error', error: reason, problem }
    )
    const result: BatchResult = {
      batchId,
      status: 'completed',
      reason,
      problem,
      files,
      outputRoots: batch.plannedRoots.filter((root) => batch.successfulRoots.has(pathKey(root))),
      total: files.length,
      succeeded: files.filter((file) => file.status === 'done').length,
      failed: files.filter((file) => file.status === 'error').length,
      cancelled: files.filter((file) => file.status === 'cancelled').length
    }
    let completed = batch.results.size
    for (const file of files) {
      if (batch.results.has(file.index)) continue
      completed++
      this.send(batch.sender, {
        type: 'file-progress',
        batchId,
        index: file.index,
        sourcePath: file.sourcePath,
        status: 'error',
        error: reason,
        problem,
        completed,
        total: files.length
      })
    }
    this.send(batch.sender, { type: 'batch-end', batchId, result })
  }

  private send(sender: WebContents, event: BatchProgressEvent): void {
    if (!sender.isDestroyed()) sender.send(IpcChannels.batchProgress, event)
  }
}
