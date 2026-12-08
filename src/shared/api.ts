/**
 * Contract between the renderer and the main process.
 *
 * The preload script exposes an object of type `ImageConverterApi` as
 * `window.api` through `contextBridge`. Main registers handlers for the
 * channels listed in `IpcChannels` and validates every argument. Both sides
 * import from this file so the contract stays typed end to end.
 */
import type { Problem } from './messages'
import type {
  BatchFileInput,
  BatchProgressEvent,
  ExpandResult,
  OutputFormat,
  Settings
} from './conversion'

export type {
  BatchFileInput,
  BatchProgressEvent,
  BatchResult,
  BatchStatus,
  ExpandResult,
  ExpandedFile,
  FileResult,
  FileStatus,
  FinalFileStatus,
  OutputFormat,
  RejectedPath,
  Settings
} from './conversion'

export const IpcChannels = {
  ping: 'app:ping',
  expandPaths: 'files:expand',
  pickFiles: 'dialog:pick-files',
  pickOutputFolder: 'dialog:pick-output-folder',
  getSettings: 'settings:get',
  saveSettings: 'settings:save',
  startBatch: 'batch:start',
  cancelBatch: 'batch:cancel',
  batchProgress: 'batch:progress',
  openFolder: 'shell:open-folder'
} as const

export type IpcChannel = (typeof IpcChannels)[keyof typeof IpcChannels]

export interface StartBatchRequest {
  /** Files as returned by `expandPaths` (`path` + `sourceRoot`). */
  files: BatchFileInput[]
  format: OutputFormat
  /** 1...100; clamped by main. */
  quality: number
  /** Explicit output folder, or `null` for the default `converted` folder next to the sources. */
  outputDir: string | null
}

export type StartBatchResponse =
  | {
      ok: true
      batchId: string
      total: number
      /** Root output folder(s); the first one is the "open result folder" target. */
      outputRoots: string[]
    }
  | {
      /** The batch did not start (e.g. output folder not writable); no file was processed. */
      ok: false
      reason: string
      problem?: Problem
    }

export interface OpenFolderResult {
  ok: boolean
  reason?: string
  problem?: Problem
}

export interface ImageConverterApi {
  /** Round-trip health check: resolves with `"pong"` from the main process. */
  ping(): Promise<string>

  /** Absolute path of a dropped `File` (via `webUtils.getPathForFile`); `''` if it has none. */
  getPathForFile(file: File): string

  /** Expand files and folders (recursively) into supported files; unsupported explicit files are rejected. */
  expandPaths(paths: string[]): Promise<ExpandResult>

  /** Native multi-file dialog; resolves with the chosen absolute paths (empty when cancelled). */
  pickFiles(): Promise<string[]>

  /** Native folder dialog; resolves with the chosen folder or `null` when cancelled. */
  pickOutputFolder(): Promise<string | null>

  getSettings(): Promise<Settings>

  /** Merge and persist; resolves with the stored settings. */
  saveSettings(partial: Partial<Settings>): Promise<Settings>

  /**
   * Validate the output folder(s) and start converting in a worker thread.
   * Subscribe with `onBatchProgress` before calling this.
   */
  startBatch(request: StartBatchRequest): Promise<StartBatchResponse>

  /** Stop the pending files of a running batch (files being converted finish). */
  cancelBatch(batchId: string): Promise<void>

  /** Progress events of all batches; returns an unsubscribe function. */
  onBatchProgress(callback: (event: BatchProgressEvent) => void): () => void

  /** Open a folder in the system file manager; only output roots of batches started in this session are allowed. */
  openFolder(path: string): Promise<OpenFolderResult>
}
