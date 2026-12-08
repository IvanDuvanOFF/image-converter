import { join } from 'node:path'
import { app, BrowserWindow, session, shell } from 'electron'
import { messages } from '../shared/messages'
import { electronApp, is, optimizer } from '@electron-toolkit/utils'
import { registerIpcHandlers, type IpcContext } from './ipc'

let ipcContext: IpcContext | null = null

function createWindow(): void {
  const mainWindow = new BrowserWindow({
    width: 1000,
    height: 720,
    minWidth: 720,
    minHeight: 520,
    show: false,
    title: messages.appTitle,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  // Open external links in the system browser, never inside the app window.
  mainWindow.webContents.setWindowOpenHandler((details) => {
    if (details.url.startsWith('https://')) {
      void shell.openExternal(details.url)
    }
    return { action: 'deny' }
  })

  // Block in-window navigation away from the app's own page.
  mainWindow.webContents.on('will-navigate', (event, url) => {
    const devUrl = process.env['ELECTRON_RENDERER_URL']
    if (!(is.dev && devUrl && url.startsWith(devUrl))) {
      event.preventDefault()
    }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    void mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
  session.defaultSession.setPermissionCheckHandler(() => false)
  electronApp.setAppUserModelId('local.imageconverter')

  // Default open/close DevTools by F12 in development and ignore
  // CommandOrControl + R in production.
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // Settings live in Electron's per-user data folder (AC-5); conversion runs
  // in a worker thread started on the first batch (D-3).
  ipcContext = registerIpcHandlers(app.getPath('userData'))
  createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

let quitting = false
let quitReady = false
app.on('before-quit', (event) => {
  if (quitReady || !ipcContext) return
  event.preventDefault()
  if (quitting) return
  quitting = true
  void ipcContext.batches.dispose().catch(() => undefined).finally(() => {
    quitReady = true
    app.quit()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
