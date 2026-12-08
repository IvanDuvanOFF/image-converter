/**
 * Per-test temporary folders under the OS temp directory (AT-01 item 2).
 * Created in setup, removed in teardown (also on failure).
 */
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, beforeEach } from 'vitest'

export const TEMP_PREFIX = 'ic-tw01-'

export async function makeTempDir(label: string): Promise<string> {
  return mkdtemp(join(tmpdir(), `${TEMP_PREFIX}${label}-`))
}

export async function removeDir(dir: string | undefined): Promise<void> {
  if (!dir) return
  await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
}

/** A fresh temp folder for every test of the enclosing suite. */
export function useTempDir(label: string): () => string {
  let dir: string | undefined
  beforeEach(async () => {
    dir = await makeTempDir(label)
  })
  afterEach(async () => {
    await removeDir(dir)
    dir = undefined
  })
  return () => {
    if (!dir) throw new Error('temp dir not initialised')
    return dir
  }
}

/** One temp folder shared by all tests of the enclosing suite (read-only fixtures). */
export function useSharedTempDir(label: string): () => string {
  let dir: string | undefined
  beforeAll(async () => {
    dir = await makeTempDir(label)
  })
  afterAll(async () => {
    await removeDir(dir)
    dir = undefined
  })
  return () => {
    if (!dir) throw new Error('shared temp dir not initialised')
    return dir
  }
}
