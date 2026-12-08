/**
 * Output layout (Q-6), output folder validation and collision-free naming
 * with an atomic commit (D-6, AC-10).
 */
import { randomUUID } from 'node:crypto'
import { constants } from 'node:fs'
import { copyFile, link, lstat, mkdir, open, readdir, stat, unlink } from 'node:fs/promises'
import type { Problem } from '../shared/messages'
import { basename, dirname, isAbsolute, join, parse, relative, resolve } from 'node:path'
import {
  DEFAULT_OUTPUT_SUBFOLDER,
  OUTPUT_EXTENSIONS,
  type BatchFileInput,
  type OutputFormat
} from '../shared/conversion'
import { ConversionError, describeWriteError } from './errors'
import { pathKey } from './expand'

export interface OutputTarget {
  /** Folder the output file is written to (created on demand). */
  dir: string
  /** Root output folder reported to the user and validated before the batch. */
  root: string
}

/** Name of a dropped folder used under the output root (drive roots get their letter). */
function folderName(folder: string): string {
  const name = basename(folder)
  if (name) return name
  const cleaned = folder.replace(/[:\\/]+/g, '')
  return cleaned || 'root'
}

function isInside(parent: string, child: string): boolean {
  const rel = relative(parent, child)
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel)
}

/**
 * Where a source file goes.
 *
 * Explicit folder `O`: individual files -> `O/`; files from a dropped folder
 * `R` -> `O/<name of R>/<subfolders>/`.
 * Default: individual files -> `<source folder>/converted/`; files from a
 * dropped folder `R` -> `<parent of R>/converted/<name of R>/<subfolders>/`.
 */
export function resolveOutputTarget(file: BatchFileInput, outputDir: string | null): OutputTarget {
  const source = resolve(file.path)
  const root = file.sourceRoot ? resolve(file.sourceRoot) : null
  const fromFolder = root !== null && isInside(root, source)

  if (outputDir) {
    const out = resolve(outputDir)
    if (!fromFolder) return { dir: out, root: out }
    const sub = relative(root, dirname(source))
    return { dir: join(out, folderName(root), sub), root: out }
  }

  if (!fromFolder) {
    const dir = join(dirname(source), DEFAULT_OUTPUT_SUBFOLDER)
    return { dir, root: dir }
  }
  const base = join(dirname(root), DEFAULT_OUTPUT_SUBFOLDER)
  const sub = relative(root, dirname(source))
  return { dir: join(base, folderName(root), sub), root: base }
}

export type FolderCheck = { ok: true } | { ok: false; reason: string; problem: Problem }

/**
 * Make sure `folder` exists (created recursively if missing), is a folder and
 * is writable. A probe file is created and removed again.
 */
export async function validateOutputFolder(folder: string): Promise<FolderCheck> {
  if (typeof folder !== 'string' || folder.length === 0 || !isAbsolute(folder)) {
    return { ok: false, reason: 'The output folder must be an absolute path', problem: { code: 'invalid-argument' } }
  }
  const dir = resolve(folder)
  try {
    await mkdir(dir, { recursive: true })
  } catch (error) {
    try {
      const info = await stat(dir)
      if (!info.isDirectory()) {
        return { ok: false, reason: `"${dir}" exists but is not a folder`, problem: { code: 'folder-not-writable', path: dir } }
      }
    } catch {
      // fall through to the mkdir error
    }
    return { ok: false, reason: describeWriteError(error, dir), problem: { code: 'folder-not-writable', path: dir } }
  }
  try {
    const info = await stat(dir)
    if (!info.isDirectory()) return { ok: false, reason: `"${dir}" exists but is not a folder`, problem: { code: 'folder-not-writable', path: dir } }
  } catch (error) {
    return { ok: false, reason: describeWriteError(error, dir), problem: { code: 'folder-not-writable', path: dir } }
  }
  const probe = join(dir, `.image-converter-write-test-${randomUUID()}.tmp`)
  try {
    const handle = await open(probe, 'wx')
    await handle.close()
  } catch (error) {
    return { ok: false, reason: describeWriteError(error, dir), problem: { code: 'folder-not-writable', path: dir } }
  }
  try {
    await unlink(probe)
  } catch {
    // Best effort: a probe that cannot be removed does not make the folder unusable.
  }
  return { ok: true }
}

// ---------------------------------------------------------------------------
// Naming

/** Output names reserved by running conversions in this process. */
const reservedNames = new Set<string>()

async function existsOnDisk(filePath: string): Promise<boolean> {
  try {
    await lstat(filePath)
    return true
  } catch (error) {
    const code = (error as { code?: string }).code
    if (code === 'ENOENT') return false
    // ENOTDIR and others: treat the name as unavailable but let the write report the real problem.
    if (code === 'ENOTDIR') throw error
    return true
  }
}

/** `<base>.<ext>` for N = 0, `<base> (N).<ext>` otherwise. */
export function candidateName(baseName: string, extension: string, n: number): string {
  return n === 0 ? `${baseName}${extension}` : `${baseName} (${n})${extension}`
}

const MAX_SUFFIX = 100_000

/**
 * Reserve the lowest free name `<base>.<ext>` / `<base> (N).<ext>` in `dir`
 * that neither exists on disk nor is reserved by another running conversion.
 * Call `releaseName` when done (after commit or failure).
 */
export async function reserveOutputName(
  dir: string,
  baseName: string,
  extension: string,
  startAt = 0
): Promise<string> {
  for (let n = startAt; n < MAX_SUFFIX; n++) {
    const full = join(dir, candidateName(baseName, extension, n))
    const key = pathKey(full)
    if (reservedNames.has(key)) continue
    // Reserve before the asynchronous existence check so that concurrent
    // reservations in this process never pick the same name.
    reservedNames.add(key)
    let taken: boolean
    try {
      taken = await existsOnDisk(full)
    } catch (error) {
      reservedNames.delete(key)
      throw error
    }
    if (!taken) return full
    reservedNames.delete(key)
  }
  throw new ConversionError(`No free output name for "${baseName}${extension}" in "${dir}"`, { code: 'no-free-name', path: dir })
}

export function releaseName(fullPath: string): void {
  reservedNames.delete(pathKey(fullPath))
}

/** Temporary file in the destination folder for an output with `extension`. */
export function temporaryPath(dir: string, extension: string): string {
  return join(dir, `.image-converter-${randomUUID()}.tmp${extension}`)
}

function suffixOf(fullPath: string, baseName: string, extension: string): number {
  const name = parse(fullPath).base
  if (name === `${baseName}${extension}`) return 0
  const match = /^ \((\d+)\)$/.exec(name.slice(baseName.length, name.length - extension.length))
  return match ? Number(match[1]) : 0
}

/**
 * Move a finished temporary file to its reserved name without ever
 * overwriting an existing file. If the name was taken in the meantime (by
 * another program), the next free name is used. Returns the final path.
 */
export async function commitOutput(
  tempPath: string,
  reservedPath: string,
  baseName: string,
  extension: string
): Promise<string> {
  let target = reservedPath
  for (let attempt = 0; attempt < 1000; attempt++) {
    try {
      // link() fails with EEXIST instead of replacing an existing file.
      try {
        await link(tempPath, target)
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'EEXIST') throw error
        // Any other link failure may mean this file system lacks hard links.
        // COPYFILE_EXCL keeps the destination protected even during a race.
        await copyFile(tempPath, target, constants.COPYFILE_EXCL)
      }
      await unlink(tempPath).catch(() => undefined)
      return target
    } catch (error) {
      const code = (error as { code?: string }).code
      if (code === 'EEXIST') {
        releaseName(target)
        target = await reserveOutputName(
          dirname(target),
          baseName,
          extension,
          suffixOf(target, baseName, extension) + 1
        )
        continue
      }
      throw error
    }
  }
  throw new ConversionError(`No free output name for "${baseName}${extension}"`, { code: 'no-free-name' })
}

/** Recover only converter-owned temporary files, directly in planned output folders. */
export async function removeStaleTemporaryFiles(folders: readonly string[], sources: readonly string[] = []): Promise<void> {
  const protectedPaths = new Set(sources.map(pathKey))
  for (const folder of new Set(folders)) {
    try {
      const entries = await readdir(folder, { withFileTypes: true })
      for (const entry of entries) {
        if (entry.isFile() && /^\.image-converter-[0-9a-f-]{36}\.tmp\.[a-z0-9]+$/i.test(entry.name)) {
          const path = join(folder, entry.name)
          const key = pathKey(path)
          if (!protectedPaths.has(key) && !activeTemporaryPaths.has(key)) {
            await unlink(path).catch(() => undefined)
          }
        }
      }
    } catch {
      // Missing/inaccessible destinations are handled by validation or per-file writes.
    }
  }
}

const activeTemporaryPaths = new Set<string>()
export function trackTemporaryFile(path: string): void {
  activeTemporaryPaths.add(pathKey(path))
}
export function releaseTemporaryFile(path: string): void {
  activeTemporaryPaths.delete(pathKey(path))
}

/** Base name (without the last extension) and output extension for a source. */
export function outputNameParts(sourcePath: string, format: OutputFormat): { baseName: string; extension: string } {
  const parsed = parse(sourcePath)
  return { baseName: parsed.name || parsed.base, extension: OUTPUT_EXTENSIONS[format] }
}

