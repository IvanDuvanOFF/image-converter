import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron'
import {
  IpcChannels,
  type BatchProgressEvent,
  type ExpandResult,
  type ImageConverterApi,
  type OpenFolderResult,
  type Settings,
  type StartBatchResponse
} from '@shared/api'

const api: ImageConverterApi = {
  ping: () => ipcRenderer.invoke(IpcChannels.ping) as Promise<string>,

  getPathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file)
    } catch {
      return ''
    }
  },

  expandPaths: (paths) => ipcRenderer.invoke(IpcChannels.expandPaths, paths) as Promise<ExpandResult>,

  pickFiles: () => ipcRenderer.invoke(IpcChannels.pickFiles) as Promise<string[]>,

  pickOutputFolder: () => ipcRenderer.invoke(IpcChannels.pickOutputFolder) as Promise<string | null>,

  getSettings: () => ipcRenderer.invoke(IpcChannels.getSettings) as Promise<Settings>,

  saveSettings: (partial) => ipcRenderer.invoke(IpcChannels.saveSettings, partial) as Promise<Settings>,

  startBatch: (request) => ipcRenderer.invoke(IpcChannels.startBatch, request) as Promise<StartBatchResponse>,

  cancelBatch: async (batchId) => {
    await ipcRenderer.invoke(IpcChannels.cancelBatch, batchId)
  },

  onBatchProgress: (callback) => {
    // Only the event payload is passed on; the IpcRendererEvent (with its
    // `sender`) never reaches the page.
    const listener = (_event: IpcRendererEvent, payload: BatchProgressEvent): void => callback(payload)
    ipcRenderer.on(IpcChannels.batchProgress, listener)
    return () => {
      ipcRenderer.removeListener(IpcChannels.batchProgress, listener)
    }
  },

  openFolder: (path) => ipcRenderer.invoke(IpcChannels.openFolder, path) as Promise<OpenFolderResult>
}

// contextIsolation is always enabled for this app (see src/main/index.ts),
// so the API is exposed only through the context bridge.
contextBridge.exposeInMainWorld('api', api)
