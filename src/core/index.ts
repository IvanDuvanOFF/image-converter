/**
 * Conversion core: plain TypeScript for Node, no `electron` in the import
 * graph (TP-1). Used by the main-process worker thread and by the tests.
 */
export * from '../shared/conversion'
export { expandPaths, isSupportedExtension, pathKey } from './expand'
export {
  resolveOutputTarget,
  validateOutputFolder,
  candidateName,
  type FolderCheck,
  type OutputTarget
} from './output'
export { convertFile, type ConvertFileOptions, type ConvertFileResult } from './convert'
export {
  convertBatch,
  defaultConcurrency,
  planBatch,
  validateBatchOutput,
  MAX_CONCURRENCY,
  type BatchPlan,
  type BatchValidation,
  type ConvertBatchOptions
} from './batch'
export { SettingsStore, sanitizeSettings, SETTINGS_FILE_NAME } from './settings'
export { decodeHeic, extractHeifIccProfile, isHeicContainer, MAX_INPUT_PIXELS } from './heif'
export { ConversionError } from './errors'
