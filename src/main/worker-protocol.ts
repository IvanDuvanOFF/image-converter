/** Messages between the main process and the conversion worker thread. */
import type { BatchProgressEvent, BatchRequest } from '../shared/conversion'
import type { Problem } from '../shared/messages'

export type MainToWorkerMessage =
  | { type: 'start'; batchId: string; request: BatchRequest }
  | { type: 'cancel'; batchId: string }

export type WorkerToMainMessage =
  | { type: 'progress'; event: BatchProgressEvent }
  | { type: 'failed'; batchId: string; problem: Problem }
