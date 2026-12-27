'use strict'
// Eigenes Programm «Lua Studio V2»: zeigt die gebaute Oberfläche in einem Fenster. Kein Node-Zugriff in der Oberfläche, nur die Funke (preload.cjs).
const { app, BrowserWindow, ipcMain, shell } = require('electron')
const path = require('path')
const { funkenZugriff, artVon } = require('./funke.cjs')
app.setName('Lua Studio V2')
app.setPath('userData', process.env.LUA_BUILDER_DATEN || path.join(app.getPath('appData'), 'Lua Builder'))
if (!app.requestSingleInstanceLock()) app.exit(0)
let fenster = null
// USB-Kennung aller FrSky-Sender mit Ethos
const ANSCHLUSS = ['serial', 'hid'], istFunke = (g) => Number(g?.vendorId ?? g?.vendor_id) === 1155 && Number(g?.productId ?? g?.product_id) === 22352
function oeffnen() {
  fenster = new BrowserWindow({ width: 1360, height: 880, minWidth: 760, minHeight: 560, title: 'Lua Studio V2', backgroundColor: '#f4f7fa', webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, preload: path.join(__dirname, 'preload.cjs') } })
  fenster.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' } })
  fenster.webContents.on('will-navigate', (e) => e.preventDefault())
  // Kamera, Mikrofon, Mitteilungen usw. braucht das Programm nicht; von den Anschlüssen am USB nur die FrSky-Funke
  const s = fenster.webContents.session, eigen = (o) => String(o ?? '').startsWith('file://')
  s.setPermissionRequestHandler((_, __, antwort) => antwort(false))
  s.setPermissionCheckHandler((_, recht, von) => ANSCHLUSS.includes(recht) && eigen(von))
  s.setDevicePermissionHandler((d) => ANSCHLUSS.includes(d.deviceType) && eigen(d.origin) && istFunke(d.device))
  // Solange auf die Funke geschrieben wird, bleibt das Fenster offen und schliesst danach von selbst
  fenster.on('close', (e) => { if (funke.beschaeftigt()) { e.preventDefault(); void funke.fertig().then(() => { if (fenster && !fenster.isDestroyed()) fenster.close() }) } })
  fenster.loadFile(path.join(__dirname, '../dist/app/browser/index.html'))
}
const funke = funkenZugriff({ wurzel: process.env.LUA_BUILDER_LAUFWERKE || null })
ipcMain.handle('funke', async (e, was, ...args) => {
  if (!fenster || e.sender !== fenster.webContents || e.senderFrame !== fenster.webContents.mainFrame || !['find', 'list', 'read', 'write', 'remove', 'eject', 'diagnose', 'models', 'modelFiles'].includes(was)) return { fehler: 'other' }
  if (was === 'write') { const kanal = String(args[2]); args[2] = (x) => { if (/^funke-stand-\d+$/.test(kanal) && !e.sender.isDestroyed()) e.sender.send(kanal, x) } }
  try { return { wert: await funke[was](...args) } } catch (x) { if (artVon(x) === 'other') console.error('Funke:', was, x); return { fehler: artVon(x) } }
})
ipcMain.handle('programm', () => `Lua Studio V2 ${app.getVersion()}, ${{ darwin: 'macOS', win32: 'Windows' }[process.platform] ?? process.platform} ${process.getSystemVersion()} ${process.arch}, Electron ${process.versions.electron}`)
app.on('second-instance', () => { if (fenster) { if (fenster.isMinimized()) fenster.restore(); fenster.focus() } })
app.whenReady().then(oeffnen)
app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) oeffnen() })
app.on('window-all-closed', () => app.quit())
