/**
 * Batch output planning and validation. Kept apart from the conversion code
 * so the main process can validate a batch without loading sharp.
 */
import type { BatchRequest } from '../shared/conversion'
import type { Problem } from '../shared/messages'
import { pathKey } from './expand'
import { resolveOutputTarget, validateOutputFolder, type OutputTarget } from './output'

export interface BatchPlan {
  folderErrors: Record<number, Problem>
  /** Output target for each file, by index. */
  targets: OutputTarget[]
  /** Distinct root output folders in order of first use. */
  outputRoots: string[]
}

/** Compute where every file goes, without touching the disk. */
export function planBatch(request: Pick<BatchRequest, 'files' | 'outputDir'>): BatchPlan {
  const outputDir = request.outputDir ?? null
  const targets = request.files.map((file) => resolveOutputTarget(file, outputDir))
  const seen = new Set<string>()
  const outputRoots: string[] = []
  for (const target of targets) {
    const key = pathKey(target.root)
    if (!seen.has(key)) {
      seen.add(key)
      outputRoots.push(target.root)
    }
  }
  return { targets, outputRoots, folderErrors: {} }
}

export type BatchValidation =
  | { ok: true; plan: BatchPlan }
  | { ok: false; reason: string; problem: Problem; plan: BatchPlan }

/**
 * Validate every root output folder (created recursively if missing, must be
 * writable). An empty batch is valid and touches nothing.
 */
export async function validateBatchOutput(request: Pick<BatchRequest, 'files' | 'outputDir'>): Promise<BatchValidation> {
  const plan = planBatch(request)
  if (request.outputDir) {
    const check = await validateOutputFolder(request.outputDir)
    if (!check.ok) return { ok: false, reason: check.reason, problem: check.problem, plan }
  } else {
    const checks = new Map<string, Awaited<ReturnType<typeof validateOutputFolder>>>()
    for (const [index, target] of plan.targets.entries()) {
      const key = pathKey(target.dir)
      let check = checks.get(key)
      if (!check) {
        check = await validateOutputFolder(target.dir)
        checks.set(key, check)
      }
      if (!check.ok) plan.folderErrors[index] = { code: 'folder-not-writable', path: target.dir }
    }
  }
  return { ok: true, plan }
}
