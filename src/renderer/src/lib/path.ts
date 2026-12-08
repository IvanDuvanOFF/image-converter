/** Small path helpers for display; the renderer has no access to Node's `path`. */

export function baseName(path: string): string {
  const parts = path.split(/[\\/]/)
  return parts[parts.length - 1] || path
}

export function dirName(path: string): string {
  const index = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'))
  return index > 0 ? path.slice(0, index) : path.slice(0, index + 1)
}

/** Shorten a long path in the middle, keeping the start and the last segments. */
export function shortenPath(path: string, max = 48): string {
  if (path.length <= max) return path
  const head = Math.floor((max - 1) / 3)
  const tail = max - 1 - head
  return `${path.slice(0, head)}…${path.slice(-tail)}`
}

/** Key used to detect the same file added twice (Windows paths are case-insensitive). */
export function pathKey(path: string): string {
  return path.includes('\\') ? path.toLowerCase() : path
}
