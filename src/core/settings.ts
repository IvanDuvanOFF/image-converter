/**
 * Persisted settings (AC-5): remembered output folder, last format and quality.
 *
 * The storage location is injectable (TP-2): pass a directory (the file is
 * `<dir>/settings.json`) or a path ending in `.json`. In the app the directory
 * is Electron's `app.getPath('userData')`. A missing or corrupted file yields
 * the defaults; invalid fields are replaced by their defaults individually.
 */
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises'
import { dirname, isAbsolute, join } from 'node:path'
import { DEFAULT_SETTINGS, clampQuality, isOutputFormat, type Settings } from '../shared/conversion'

export const SETTINGS_FILE_NAME = 'settings.json'

/** Coerce unknown JSON into valid settings. */
export function sanitizeSettings(raw: unknown): Settings {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const outputDir =
    typeof source.outputDir === 'string' && source.outputDir.length > 0 && isAbsolute(source.outputDir)
      ? source.outputDir
      : null
  return {
    outputDir,
    format: isOutputFormat(source.format) ? source.format : DEFAULT_SETTINGS.format,
    quality: typeof source.quality === 'number' ? clampQuality(source.quality) : DEFAULT_SETTINGS.quality
  }
}

export class SettingsStore {
  readonly filePath: string
  private queue: Promise<unknown> = Promise.resolve()

  /** @param location directory for `settings.json`, or a full `.json` file path */
  constructor(location: string) {
    this.filePath = location.toLowerCase().endsWith('.json') ? location : join(location, SETTINGS_FILE_NAME)
  }

  async load(): Promise<Settings> {
    try {
      const text = await readFile(this.filePath, 'utf8')
      return sanitizeSettings(JSON.parse(text))
    } catch {
      return { ...DEFAULT_SETTINGS }
    }
  }

  /** Merge `partial` into the stored settings and write them atomically. */
  save(partial: Partial<Settings>): Promise<Settings> {
    const run = async (): Promise<Settings> => {
      const current = await this.load()
      const defined = Object.fromEntries(
        Object.entries(partial ?? {}).filter(([, value]) => value !== undefined)
      )
      const merged = sanitizeSettings({ ...current, ...defined })
      await mkdir(dirname(this.filePath), { recursive: true })
      const temp = `${this.filePath}.${randomUUID()}.tmp`
      try {
        await writeFile(temp, `${JSON.stringify(merged, null, 2)}\n`, 'utf8')
        await rename(temp, this.filePath)
      } catch (error) {
        await unlink(temp).catch(() => undefined)
        throw error
      }
      return merged
    }
    const result = this.queue.then(run, run)
    this.queue = result.catch(() => undefined)
    return result
  }
}
