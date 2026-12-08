/**
 * Plain data types and constants of the conversion domain.
 *
 * Shared by the conversion core (`src/core`, plain Node), the main process,
 * the preload script and the renderer. This file must stay free of Node and
 * Electron imports so it can be used in every context.
 */

/** Output formats offered by the product (HEIC output is excluded, D-5). */
export const OUTPUT_FORMATS = ['webp', 'jpeg', 'png', 'avif', 'tiff', 'gif'] as const

import type { Problem } from './messages'

export type OutputFormat = (typeof OUTPUT_FORMATS)[number]

/** Lower-case file extension written for each output format (D-6). */
export const OUTPUT_EXTENSIONS: Readonly<Record<OutputFormat, string>> = {
  webp: '.webp',
  jpeg: '.jpg',
  png: '.png',
  avif: '.avif',
  tiff: '.tiff',
  gif: '.gif'
}

/** Formats for which the quality setting applies (AC-4). */
export const LOSSY_FORMATS: readonly OutputFormat[] = ['webp', 'jpeg', 'avif']

/** Formats that keep animation when the input is animated (Q-8). */
export const ANIMATED_OUTPUT_FORMATS: readonly OutputFormat[] = ['webp', 'gif']

export const QUALITY_MIN = 1
export const QUALITY_MAX = 100
export const DEFAULT_QUALITY = 80
export const DEFAULT_FORMAT: OutputFormat = 'webp'

/**
 * File extensions (lower case, with dot) listed when a folder is expanded and
 * accepted when given explicitly (D-7). Decoding itself is decided by content.
 */
export const SUPPORTED_INPUT_EXTENSIONS: readonly string[] = [
  '.jpg',
  '.jpeg',
  '.jpe',
  '.jfif',
  '.png',
  '.webp',
  '.avif',
  '.gif',
  '.tif',
  '.tiff',
  '.svg',
  '.heic',
  '.heif',
  '.hif'
]

/** Name of the default output subfolder (Q-6). */
export const DEFAULT_OUTPUT_SUBFOLDER = 'converted'

/** A supported file produced by path expansion. */
export interface ExpandedFile {
  /** Absolute path of the source file. */
  path: string
  /**
   * Absolute path of the folder the user dropped/selected that contained this
   * file, or `null` when the file was given individually.
   */
  sourceRoot: string | null
  /** Folder of the file relative to `sourceRoot` (`''` for files at its top level or given individually), `/`-separated. */
  relativeDir: string
}

/** An explicitly given path that cannot be converted. */
export interface RejectedPath {
  path: string
  reason: string
  problem?: Problem
}

export interface ExpandResult {
  files: ExpandedFile[]
  rejected: RejectedPath[]
}

/** One file of a batch request. */
export interface BatchFileInput {
  /** Absolute path of the source file. */
  path: string
  /** Dropped folder that contained the file (see `ExpandedFile.sourceRoot`); omit or `null` for individual files. */
  sourceRoot?: string | null
}

export interface BatchRequest {
  files: BatchFileInput[]
  format: OutputFormat
  /** 1...100, default 80; out-of-range values are clamped. Ignored by PNG, GIF and TIFF. */
  quality?: number
  /** Explicit output folder, or `null`/omitted for the default `converted` folder next to the sources (Q-6). */
  outputDir?: string | null
  /** Number of files converted in parallel; at least 1, default `min(4, cpu count)` (TP-3). */
  concurrency?: number
}

export type FileStatus = 'pending' | 'processing' | 'done' | 'error' | 'cancelled'

export type FinalFileStatus = Extract<FileStatus, 'done' | 'error' | 'cancelled'>

export interface FileResult {
  /** Position of the file in `BatchRequest.files`. */
  index: number
  sourcePath: string
  status: FinalFileStatus
  /** Absolute path of the written file (status `done`). */
  outputPath?: string
  /** Human-readable reason (status `error` or `cancelled`). */
  error?: string
  problem?: Problem
}

export type BatchStatus = 'completed' | 'cancelled' | 'rejected'

export interface BatchResult {
  batchId: string
  /** `rejected`: the batch did not start (see `reason`); no file was processed. */
  status: BatchStatus
  reason?: string
  problem?: Problem
  files: FileResult[]
  /** Roots containing successful outputs, in order of first success. */
  outputRoots: string[]
  total: number
  succeeded: number
  failed: number
  cancelled: number
}

export type BatchProgressEvent =
  | {
      type: 'batch-start'
      batchId: string
      total: number
      outputRoots: string[]
      /** Every file starts in the `pending` state. */
      files: { index: number; sourcePath: string; status: 'pending' }[]
    }
  | {
      type: 'file-progress'
      batchId: string
      index: number
      sourcePath: string
      status: Exclude<FileStatus, 'pending'>
      outputPath?: string
      error?: string
      problem?: Problem
      /** Files in a final state so far (done + error + cancelled). */
      completed: number
      total: number
    }
  | {
      type: 'batch-end'
      batchId: string
      result: BatchResult
    }

/** Persisted user choices (AC-5). */
export interface Settings {
  /** Remembered explicit output folder, or `null` for the default `converted` folder. */
  outputDir: string | null
  format: OutputFormat
  quality: number
}

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  outputDir: null,
  format: DEFAULT_FORMAT,
  quality: DEFAULT_QUALITY
}

export function isOutputFormat(value: unknown): value is OutputFormat {
  return typeof value === 'string' && (OUTPUT_FORMATS as readonly string[]).includes(value)
}

/** Clamp to 1...100 and round; non-numbers give the default 80. */
export function clampQuality(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return DEFAULT_QUALITY
  return Math.min(QUALITY_MAX, Math.max(QUALITY_MIN, Math.round(value)))
}
