/**
 * Global test setup (vitest `setupFiles`).
 *
 * Test helpers open images by path with sharp. libvips keeps recently used
 * files open in its operation cache, which on Windows blocks removing the
 * per-test temp folders. Disabling the cache only affects performance; the
 * product reads sources as buffers and is not affected functionally.
 */
import sharp from 'sharp'

sharp.cache(false)
