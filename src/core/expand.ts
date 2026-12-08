/**
 * Path expansion (D-7, AC-11): turn a list of dropped/selected files and
 * folders into the list of supported image files.
 *
 * - Folders are walked recursively; only supported extensions are listed
 *   (case-insensitive). Unsupported files inside folders are skipped silently.
 * - Hidden entries (name starting with `.`) inside folders are skipped.
 * - Symbolic links (and Windows junctions) inside folders are not followed.
 * - Results are deduplicated by resolved absolute path (case-insensitive on
 *   Windows and macOS); the first occurrence wins.
 * - Explicitly given paths that are unsupported, missing or not regular files
 *   are returned in `rejected` with a reason.
 * - Order is deterministic: input order; inside a folder, entries sorted by
 *   name (code-unit order), files and subfolders interleaved by name.
 */
import type { Dirent } from 'node:fs'
import { readdir, stat } from 'node:fs/promises'
import { basename, extname, join, relative, resolve, sep } from 'node:path'
import {
  SUPPORTED_INPUT_EXTENSIONS,
  type ExpandResult,
  type ExpandedFile,
  type RejectedPath
} from '../shared/conversion'

export function isSupportedExtension(filePath: string): boolean {
  return SUPPORTED_INPUT_EXTENSIONS.includes(extname(filePath).toLowerCase())
}

/** Key used to compare paths for equality on the current platform. */
export function pathKey(filePath: string): string {
  const resolved = resolve(filePath)
  return process.platform === 'win32' || process.platform === 'darwin'
    ? resolved.toLowerCase()
    : resolved
}

function compareNames(a: Dirent, b: Dirent): number {
  return a.name < b.name ? -1 : a.name > b.name ? 1 : 0
}

function toPosixRelative(from: string, to: string): string {
  const rel = relative(from, to)
  return rel === '' ? '' : rel.split(sep).join('/')
}

export async function expandPaths(paths: readonly string[]): Promise<ExpandResult> {
  const files: ExpandedFile[] = []
  const rejected: RejectedPath[] = []
  const seen = new Set<string>()

  const add = (file: ExpandedFile): void => {
    const key = pathKey(file.path)
    if (seen.has(key)) return
    seen.add(key)
    files.push(file)
  }

  const walk = async (root: string, dir: string): Promise<void> => {
    let entries: Dirent[]
    try {
      entries = await readdir(dir, { withFileTypes: true })
    } catch {
      // Unreadable subfolder: skipped like any other non-convertible entry.
      return
    }
    entries.sort(compareNames)
    for (const entry of entries) {
      if (entry.name.startsWith('.')) continue
      if (entry.isSymbolicLink()) continue
      const full = join(dir, entry.name)
      if (entry.isDirectory()) {
        if (entry.name.toLowerCase() === 'converted') continue
        await walk(root, full)
      } else if (entry.isFile() && isSupportedExtension(entry.name)) {
        add({ path: full, sourceRoot: root, relativeDir: toPosixRelative(root, dir) })
      }
    }
  }

  for (const input of paths) {
    if (typeof input !== 'string' || input.length === 0) continue
    const absolute = resolve(input)
    let info
    try {
      info = await stat(absolute)
    } catch (error) {
      const code = (error as { code?: string }).code
      rejected.push({
        path: absolute,
        problem: { code: code === 'ENOENT' ? 'path-not-found' : 'path-not-accessible' },
        reason:
          code === 'ENOENT'
            ? 'File or folder not found'
            : code === 'EACCES' || code === 'EPERM'
              ? 'Cannot access the file or folder: permission denied'
              : 'Cannot access the file or folder'
      })
      continue
    }
    if (info.isDirectory()) {
      await walk(absolute, absolute)
    } else if (info.isFile()) {
      if (isSupportedExtension(absolute)) {
        add({ path: absolute, sourceRoot: null, relativeDir: '' })
      } else {
        const ext = extname(absolute)
        rejected.push({
          path: absolute,
          problem: { code: 'unsupported-file-type', extension: ext.toLowerCase() || undefined },
          reason: ext
            ? `Unsupported file type (${ext.toLowerCase()})`
            : `Unsupported file type (no extension): ${basename(absolute)}`
        })
      }
    } else {
      rejected.push({ path: absolute, reason: 'Not a regular file or folder', problem: { code: 'not-regular-path' } })
    }
  }

  return { files, rejected }
}
