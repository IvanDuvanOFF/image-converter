/**
 * Make a test-owned temp folder unwritable and restore it (AT-09 item 1).
 *
 * Windows: an `icacls` deny-write ACE for the current user with the specific
 * rights WD,AD,WEA,WA (create files / create subfolders / write attributes).
 * The generic `(W)` right also denies SYNCHRONIZE, which blocks even listing
 * the folder, so it is not used. The folder read-only attribute does not
 * prevent writing on Windows and is not used either.
 * Linux/macOS: `chmod 555`; not possible as root (root bypasses permissions).
 *
 * Only ever called on folders created by the tests under the OS temp dir.
 */
import { execFileSync } from 'node:child_process'
import { chmodSync, realpathSync, unlinkSync, writeFileSync } from 'node:fs'
import { tmpdir, userInfo } from 'node:os'
import { join, relative, resolve, isAbsolute } from 'node:path'
import { TEMP_PREFIX } from './tmp'

function assertTestTempFolder(dir: string): void {
  const base = realpathSync(tmpdir())
  const target = realpathSync(resolve(dir))
  const rel = relative(base, target)
  if (!rel || rel.startsWith('..') || isAbsolute(rel) || !rel.startsWith(TEMP_PREFIX)) {
    throw new Error(`Refusing to change permissions outside the test temp folders: ${dir}`)
  }
}

function windowsAccount(): string {
  const user = process.env.USERNAME || userInfo().username
  const domain = process.env.USERDOMAIN
  return domain ? `${domain}\\${user}` : user
}

/** Reason why the precondition cannot be met on this machine, or null. */
export function unwritableUnsupportedReason(): string | null {
  if (process.platform !== 'win32' && typeof process.getuid === 'function' && process.getuid() === 0) {
    return 'running as root: chmod 555 does not prevent writing (AT-09 item 1)'
  }
  return null
}

export function makeUnwritable(dir: string): void {
  assertTestTempFolder(dir)
  if (process.platform === 'win32') {
    execFileSync('icacls', [dir, '/deny', `${windowsAccount()}:(WD,AD,WEA,WA)`], { stdio: 'pipe' })
  } else {
    chmodSync(dir, 0o555)
  }
}

export function restoreWritable(dir: string): void {
  assertTestTempFolder(dir)
  if (process.platform === 'win32') {
    execFileSync('icacls', [dir, '/remove:d', windowsAccount()], { stdio: 'pipe' })
  } else {
    chmodSync(dir, 0o755)
  }
}

/** True when a file can be created in `dir` (used to verify the precondition). */
export function canWriteInto(dir: string): boolean {
  const probe = join(dir, `tw01-precondition-probe-${process.pid}.tmp`)
  try {
    writeFileSync(probe, 'x', { flag: 'wx' })
  } catch {
    return false
  }
  try {
    unlinkSync(probe)
  } catch {
    // ignore
  }
  return true
}
