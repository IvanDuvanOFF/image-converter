import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'

/**
 * Window-wide drag-and-drop of files and folders.
 *
 * `onPaths` receives absolute paths resolved synchronously (the `File` objects of a
 * drop are only usable inside the event handler). While `enabled` is false the drop
 * is swallowed so that the window never navigates to the dropped file.
 */
export function useWindowDrop(
  onPaths: (paths: string[]) => void,
  enabled: Ref<boolean>
): { dragging: Ref<boolean> } {
  const dragging = ref(false)
  let depth = 0

  const hasFiles = (event: DragEvent): boolean =>
    !!event.dataTransfer && Array.from(event.dataTransfer.types).includes('Files')

  function reset(): void {
    depth = 0
    dragging.value = false
  }

  function onDragEnter(event: DragEvent): void {
    if (!hasFiles(event)) return
    event.preventDefault()
    depth++
    if (enabled.value) dragging.value = true
  }

  function onDragOver(event: DragEvent): void {
    if (!hasFiles(event)) return
    event.preventDefault()
    if (event.dataTransfer) event.dataTransfer.dropEffect = enabled.value ? 'copy' : 'none'
    if (enabled.value) dragging.value = true
  }

  function onDragLeave(event: DragEvent): void {
    if (!hasFiles(event)) return
    depth = Math.max(0, depth - 1)
    if (depth === 0) dragging.value = false
  }

  function onDrop(event: DragEvent): void {
    if (!hasFiles(event)) return
    event.preventDefault()
    const files = Array.from(event.dataTransfer?.files ?? [])
    reset()
    if (!enabled.value) return
    const paths = files.map((file) => window.api.getPathForFile(file)).filter((p) => p !== '')
    if (paths.length > 0) onPaths(paths)
  }

  onMounted(() => {
    window.addEventListener('dragenter', onDragEnter)
    window.addEventListener('dragover', onDragOver)
    window.addEventListener('dragleave', onDragLeave)
    window.addEventListener('drop', onDrop)
    window.addEventListener('blur', reset)
  })
  onBeforeUnmount(() => {
    window.removeEventListener('dragenter', onDragEnter)
    window.removeEventListener('dragover', onDragOver)
    window.removeEventListener('dragleave', onDragLeave)
    window.removeEventListener('drop', onDrop)
    window.removeEventListener('blur', reset)
  })

  return { dragging }
}
