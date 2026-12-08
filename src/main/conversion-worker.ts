/**
 * Worker thread entry (D-3, AC-8): runs the conversion core so that sharp
 * calls and the synchronous WASM HEIC decoder never block the main process
 * event loop. One long-lived worker serves all batches of the app session.
 */
import { parentPort } from 'node:worker_threads'
import { convertBatch } from '../core/batch'
import { conversionProblem } from '../core/errors'
import type { MainToWorkerMessage, WorkerToMainMessage } from './worker-protocol'

const port = parentPort
if (!port) throw new Error('conversion-worker must run as a worker thread')

const controllers = new Map<string, AbortController>()

function post(message: WorkerToMainMessage): void {
  port!.postMessage(message)
}

port.on('message', (message: MainToWorkerMessage) => {
  if (message.type === 'cancel') {
    controllers.get(message.batchId)?.abort()
    return
  }
  if (message.type === 'start') {
    const controller = new AbortController()
    controllers.set(message.batchId, controller)
    convertBatch(message.request, {
      batchId: message.batchId,
      signal: controller.signal,
      onProgress: (event) => post({ type: 'progress', event })
    })
      .catch((error: unknown) => {
        post({
          type: 'failed',
          batchId: message.batchId,
          problem: conversionProblem(error)
        })
      })
      .finally(() => {
        controllers.delete(message.batchId)
      })
  }
})
