import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { toast } from 'vue-sonner'
import {
  DEFAULT_QUALITY,
  DEFAULT_FORMAT,
  LOSSY_FORMATS,
  clampQuality,
  type BatchProgressEvent,
  type FileStatus,
  type OutputFormat,
  type RejectedPath
} from '@shared/conversion'
import { baseName, dirName, pathKey } from '@/lib/path'
import { message, describeIpcError } from '@shared/messages'

export interface ListItem {
  path: string
  sourceRoot: string | null
  name: string
  folder: string
  status: FileStatus
  error?: string
}

type Phase = 'idle' | 'starting' | 'running'

const MAX_REJECTED_SHOWN = 5

/** State and actions of the single screen. All heavy work happens in the main process. */
export function useConverter() {
  const items = ref<ListItem[]>([])
  const format = ref<OutputFormat>(DEFAULT_FORMAT)
  const quality = ref(DEFAULT_QUALITY)
  const outputDir = ref<string | null>(null)
  const phase = ref<Phase>('idle')
  const cancelling = ref(false)
  const completed = ref(0)
  const total = ref(0)
  const lastOutputRoot = ref<string | null>(null)
  const settingsLoaded = ref(false)

  let batchId: string | null = null
  let batchItems: ListItem[] = []
  let unsubscribe: (() => void) | null = null
  let saveTimer: ReturnType<typeof setTimeout> | null = null

  const busy = computed(() => phase.value !== 'idle')
  const canConvert = computed(() => !busy.value && items.value.some((item) => item.status !== 'done'))
  const qualityApplies = computed(() => LOSSY_FORMATS.includes(format.value))
  const percent = computed(() =>
    total.value > 0 ? Math.round((completed.value / total.value) * 100) : 0
  )

  // ---- settings (AC-5) -------------------------------------------------------

  async function loadSettings(): Promise<void> {
    try {
      const settings = await window.api.getSettings()
      format.value = settings.format
      quality.value = clampQuality(settings.quality)
      outputDir.value = settings.outputDir
    } catch (error) {
      toast.error(`Не удалось загрузить настройки: ${describe(error)}`)
    } finally {
      settingsLoaded.value = true
    }
  }

  watch([format, quality, outputDir], () => {
    if (!settingsLoaded.value) return
    if (saveTimer) clearTimeout(saveTimer)
    saveTimer = setTimeout(() => {
      saveTimer = null
      window.api
        .saveSettings({ format: format.value, quality: quality.value, outputDir: outputDir.value })
        .catch((error) => toast.error(`Не удалось сохранить настройки: ${describe(error)}`))
    }, 250)
  })

  // ---- adding files ----------------------------------------------------------

  async function addPaths(paths: string[]): Promise<void> {
    if (busy.value || paths.length === 0) return
    try {
      const result = await window.api.expandPaths(paths)
      const known = new Set(items.value.map((item) => pathKey(item.path)))
      const added: ListItem[] = []
      let duplicates = 0
      for (const file of result.files) {
        const key = pathKey(file.path)
        if (known.has(key)) {
          duplicates++
          continue
        }
        known.add(key)
        added.push({
          path: file.path,
          sourceRoot: file.sourceRoot,
          name: baseName(file.path),
          folder: dirName(file.path),
          status: 'pending'
        })
      }
      if (added.length > 0) {
        items.value = [...items.value, ...added]
        resetResult()
      }
      if (result.rejected.length > 0) showRejected(result.rejected)
      if (added.length === 0 && result.rejected.length === 0) {
        toast.info(
          duplicates > 0
            ? 'Эти файлы уже есть в списке'
            : 'Подходящих изображений не найдено'
        )
      }
    } catch (error) {
      toast.error(`Не удалось добавить файлы: ${describe(error)}`)
    }
  }

  async function pickFiles(): Promise<void> {
    if (busy.value) return
    try {
      await addPaths(await window.api.pickFiles())
    } catch (error) {
      toast.error(`Не удалось открыть диалог: ${describe(error)}`)
    }
  }

  function showRejected(rejected: RejectedPath[]): void {
    const lines = rejected
      .slice(0, MAX_REJECTED_SHOWN)
      .map((entry) => `${baseName(entry.path)}: ${message(entry.problem)}`)
    if (rejected.length > MAX_REJECTED_SHOWN) {
      lines.push(`…и ещё ${rejected.length - MAX_REJECTED_SHOWN}`)
    }
    toast.warning(`Не добавлено файлов: ${rejected.length}`, {
      description: lines.join('\n'),
      descriptionClass: 'whitespace-pre-line',
      duration: 10000
    })
  }

  function removeItem(path: string): void {
    if (busy.value) return
    items.value = items.value.filter((item) => item.path !== path)
  }

  function clearList(): void {
    if (busy.value) return
    items.value = []
    resetResult()
  }

  function resetResult(): void {
    completed.value = 0
    total.value = 0
    lastOutputRoot.value = null
  }

  // ---- options ---------------------------------------------------------------

  async function chooseOutputFolder(): Promise<void> {
    if (busy.value) return
    try {
      const folder = await window.api.pickOutputFolder()
      if (folder !== null) outputDir.value = folder
    } catch (error) {
      toast.error(`Не удалось выбрать папку: ${describe(error)}`)
    }
  }

  function resetOutputFolder(): void {
    if (!busy.value) outputDir.value = null
  }

  // ---- conversion ------------------------------------------------------------

  function onProgress(event: BatchProgressEvent): void {
    const adopt = phase.value === 'starting' && event.type === 'batch-start'
    if (!adopt && event.batchId !== batchId) return
    if (adopt) batchId = event.batchId

    if (event.type === 'batch-start') {
      total.value = event.total
      completed.value = 0
      phase.value = 'running'
      for (const item of batchItems) {
        item.status = 'pending'
        item.error = undefined
      }
    } else if (event.type === 'file-progress') {
      const item = batchItems[event.index]
      if (item) {
        item.status = event.status
        item.error = event.status === 'processing' || event.status === 'done' ? undefined : message(event.problem)
      }
      completed.value = event.completed
      total.value = event.total
    } else {
      finishBatch(event)
    }
  }

  function finishBatch(event: Extract<BatchProgressEvent, { type: 'batch-end' }>): void {
    const { result } = event
    for (const file of result.files) {
      const item = batchItems[file.index]
      if (item) {
        item.status = file.status
        item.error = file.status === 'done' ? undefined : message(file.problem)
      }
    }
    phase.value = 'idle'
    cancelling.value = false
    batchId = null
    batchItems = []
    const root = result.outputRoots[0] ?? null
    lastOutputRoot.value = root
    completed.value = result.succeeded + result.failed + result.cancelled
    total.value = result.total

    if (result.status === 'rejected') {
      toast.error(message(result.problem))
      return
    }
    const summary = `Готово: ${result.succeeded}, ошибок: ${result.failed}, отменено: ${result.cancelled}`
    const options = {
      duration: 15000,
      action: root ? { label: 'Открыть папку', onClick: () => void openFolder(root) } : undefined
    }
    if (result.failed === 0 && result.cancelled === 0) toast.success(summary, options)
    else toast.warning(summary, options)
  }

  async function startConversion(): Promise<void> {
    if (!canConvert.value) return
    phase.value = 'starting'
    batchId = null
    // Read through the reactive array so that every element is a reactive proxy.
    batchItems = items.value.filter((item) => item.status !== 'done')
    try {
      const response = await window.api.startBatch({
        files: batchItems.map((item) => ({ path: item.path, sourceRoot: item.sourceRoot })),
        format: format.value,
        quality: quality.value,
        outputDir: outputDir.value
      })
      if (!response.ok) {
        phase.value = 'idle'
        batchItems = []
        toast.error(message(response.problem))
        return
      }
      // The reply precedes the first event; adopt the id if batch-start has not been seen yet.
      if (phase.value === 'starting') {
        batchId = response.batchId
        total.value = response.total
        completed.value = 0
        lastOutputRoot.value = null
        phase.value = 'running'
      }
    } catch (error) {
      phase.value = 'idle'
      batchId = null
      batchItems = []
      toast.error(`Не удалось начать конвертацию: ${describe(error)}`)
    }
  }

  async function cancelConversion(): Promise<void> {
    if (!batchId || cancelling.value) return
    cancelling.value = true
    try {
      await window.api.cancelBatch(batchId)
    } catch (error) {
      cancelling.value = false
      toast.error(`Не удалось отменить: ${describe(error)}`)
    }
  }

  async function openFolder(path: string | null = lastOutputRoot.value): Promise<void> {
    if (!path) return
    try {
      const result = await window.api.openFolder(path)
      if (!result.ok) toast.error(message(result.problem))
    } catch (error) {
      toast.error(`Не удалось открыть папку: ${describe(error)}`)
    }
  }

  onMounted(() => {
    // Subscribe before any startBatch call.
    unsubscribe = window.api.onBatchProgress(onProgress)
    void loadSettings()
  })
  onBeforeUnmount(() => {
    unsubscribe?.()
    if (saveTimer) clearTimeout(saveTimer)
  })

  return {
    items,
    format,
    quality,
    outputDir,
    busy,
    canConvert,
    cancelling,
    completed,
    total,
    percent,
    qualityApplies,
    lastOutputRoot,
    addPaths,
    pickFiles,
    removeItem,
    clearList,
    chooseOutputFolder,
    resetOutputFolder,
    startConversion,
    cancelConversion,
    openFolder
  }
}

function describe(error: unknown): string {
  return describeIpcError(error)
}
