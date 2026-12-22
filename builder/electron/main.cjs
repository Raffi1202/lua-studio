'use strict'
// Eigenes Programm «Lua Builder»: zeigt die gebaute Oberfläche in einem Fenster. Kein Node-Zugriff in der Oberfläche.
const { app, BrowserWindow, shell } = require('electron')
const path = require('path')
app.setName('Lua Builder')
app.setPath('userData', process.env.LUA_BUILDER_DATEN || path.join(app.getPath('appData'), 'Lua Builder'))
if (!app.requestSingleInstanceLock()) app.exit(0)
let fenster = null
function oeffnen() {
  fenster = new BrowserWindow({ width: 1360, height: 880, minWidth: 760, minHeight: 560, title: 'Lua Builder', backgroundColor: '#f4f7fa', webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true } })
  fenster.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' } })
  fenster.webContents.on('will-navigate', (e) => e.preventDefault())
  fenster.loadFile(path.join(__dirname, '../dist/app/browser/index.html'))
}
app.on('second-instance', () => { if (fenster) { if (fenster.isMinimized()) fenster.restore(); fenster.focus() } })
app.whenReady().then(oeffnen)
app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) oeffnen() })
app.on('window-all-closed', () => app.quit())
