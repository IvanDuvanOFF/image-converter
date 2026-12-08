/**
 * Standalone fixture generator for manual-test folders (AT-01 item 6).
 *
 * Usage (repository root):
 *   npx tsx tests/tools/generate-fixtures.ts <dnd-25|dnd-100|perf-60|all> <destination folder>
 *
 * Writes `<destination>/<set>/...`. Deterministic: the same command produces
 * the same files. perf-60 writes 12 MP images (several hundred MB in total).
 */
import { resolve } from 'node:path'
import { generateBulkSet, type BulkSetName } from '../helpers/fixtures'

const SETS: BulkSetName[] = ['dnd-25', 'dnd-100', 'perf-60']

async function main(): Promise<void> {
  const [setArg, destArg] = process.argv.slice(2)
  if (!setArg || !destArg || (setArg !== 'all' && !SETS.includes(setArg as BulkSetName))) {
    console.error('Usage: npx tsx tests/tools/generate-fixtures.ts <dnd-25|dnd-100|perf-60|all> <destination folder>')
    process.exitCode = 2
    return
  }
  const destination = resolve(destArg)
  const sets = setArg === 'all' ? SETS : [setArg as BulkSetName]
  for (const set of sets) {
    const result = await generateBulkSet(destination, set)
    console.log(`${set}: ${result.files.length} files in ${result.folder}`)
    for (const note of result.notes) console.log(`  note: ${note}`)
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
