/** IPC handlers behind `window.api` (see src/shared/api.ts). */
import { BrowserWindow, dialog, ipcMain, shell, type IpcMainInvokeEvent, type OpenDialogOptions } from 'electron'
import { is } from '@electron-toolkit/utils'
import { resolve } from 'node:path'
import { stat } from 'node:fs/promises'
import { expandPaths } from '../core/expand'
import { SettingsStore } from '../core/settings'
import { SUPPORTED_INPUT_EXTENSIONS } from '../shared/conversion'
import { IpcChannels, type OpenFolderResult } from '../shared/api'
import { messages, message } from '../shared/messages'
import { BatchManager } from './batch-manager'
import {
  IpcValidationError,
  assertAbsolutePath,
  validateBatchId,
  validatePathList,
  validateSettingsPartial,
  validateStartBatchRequest
} from './validation'

/**
 * Accept calls only from the app's own page: the packaged renderer is loaded
 * from a file:// URL (navigation elsewhere is blocked in index.ts); in
 * development the Vite dev server is also allowed.
 */
function assertTrustedSender(event: IpcMainInvokeEvent): void {
  const url = event.senderFrame?.url ?? ''
  const devUrl = process.env['ELECTRON_RENDERER_URL']
  let trusted = false
  try {
    trusted = new URL(url).protocol === 'file:'
  } catch {
    trusted = false
  }
  if (!trusted && is.dev && devUrl) trusted = url.startsWith(devUrl)
  if (!trusted) throw new Error('image-converter-error:untrusted-page')
}

type Handler = (event: IpcMainInvokeEvent, ...args: unknown[]) => unknown

function handle(channel: string, handler: Handler): void {
  ipcMain.handle(channel, async (event, ...args) => {
    assertTrustedSender(event)
    try {
      return await handler(event, ...args)
    } catch (error) {
      throw new Error(`image-converter-error:${error instanceof IpcValidationError ? 'invalid-argument' : 'operation-failed'}`)
    }
  })
}

export interface IpcContext {
  settings: SettingsStore
  batches: BatchManager
}

export function registerIpcHandlers(userDataDir: string): IpcContext {
  const settings = new SettingsStore(userDataDir)
  const batches = new BatchManager()

  handle(IpcChannels.ping, () => 'pong')

  handle(IpcChannels.expandPaths, (_event, paths) => expandPaths(validatePathList(paths)))

  handle(IpcChannels.pickFiles, async (event) => {
    const options: OpenDialogOptions = {
      title: messages.pickFiles,
      properties: ['openFile', 'multiSelections'],
      filters: [
        { name: messages.imagesFilter, extensions: SUPPORTED_INPUT_EXTENSIONS.map((ext) => ext.slice(1)) },
        { name: messages.allFilesFilter, extensions: ['*'] }
      ]
    }
    const window = BrowserWindow.fromWebContents(event.sender)
    const result = window ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options)
    return result.canceled ? [] : result.filePaths
  })

  handle(IpcChannels.pickOutputFolder, async (event) => {
    const current = (await settings.load()).outputDir
    const options: OpenDialogOptions = {
      title: messages.pickOutputFolder,
      properties: ['openDirectory', 'createDirectory', 'promptToCreate'],
      defaultPath: current ?? undefined
    }
    const window = BrowserWindow.fromWebContents(event.sender)
    const result = window ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options)
    return result.canceled || result.filePaths.length === 0 ? null : result.filePaths[0]
  })

  handle(IpcChannels.getSettings, () => settings.load())

  handle(IpcChannels.saveSettings, (_event, partial) => settings.save(validateSettingsPartial(partial)))

  handle(IpcChannels.startBatch, (event, request) =>
    batches.start(event.sender, validateStartBatchRequest(request))
  )

  handle(IpcChannels.cancelBatch, (_event, batchId) => {
    batches.cancel(validateBatchId(batchId))
  })

  handle(IpcChannels.openFolder, async (_event, folder): Promise<OpenFolderResult> => {
    const path = resolve(assertAbsolutePath(folder, 'path'))
    if (!batches.isOpenableFolder(path)) {
      throw new IpcValidationError('only output folders of batches started in this session can be opened')
    }
    const directory = await stat(path).then((entry) => entry.isDirectory()).catch(() => false)
    if (!directory) {
      const problem = { code: 'open-folder-failed' as const, path }
      return { ok: false, reason: message(problem), problem }
    }
    const error = await shell.openPath(path)
    return error
      ? { ok: false, reason: message({ code: 'open-folder-failed', path }), problem: { code: 'open-folder-failed', path } }
      : { ok: true }
  })

  return { settings, batches }
}
