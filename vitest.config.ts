import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// TW-01: Vitest for the conversion core (src/core) in plain Node (AT-01).
// No Electron, no browser environment. The `@shared` alias mirrors
// electron.vite.config.ts / tsconfig.node.json.
export default defineConfig({
  resolve: {
    alias: { '@shared': resolve(fileURLToPath(new URL('.', import.meta.url)), 'src/shared') }
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    setupFiles: ['tests/setup.ts'],
    // Image encoding (AVIF, 12 MP photos) is slow; generous per-test limits, no skips.
    testTimeout: 180_000,
    hookTimeout: 180_000,
    // Test files run in separate worker processes; tests inside a file run sequentially.
    pool: 'forks',
    // Keep CPU pressure bounded: every file already uses sharp's own thread pool.
    maxWorkers: 4
  }
})
