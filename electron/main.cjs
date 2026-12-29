'use strict'
// Eigenes Programm «Lua Studio»: zeigt die gebaute Oberfläche in einem Fenster. Kein Node-Zugriff in der Oberfläche, nur die Funke (preload.cjs).
const { app, BrowserWindow, ipcMain, net, shell } = require('electron')
const path = require('path')
const { funkenZugriff, artVon, istFunke } = require('./funke.cjs')
const { updateDienst, sicherung, SEITE } = require('./update.cjs')
app.setName('Lua Studio')
// Eigene Ordner für Daten und Laufwerke gibt es nur beim Entwickeln und Testen
const nurTest = (name) => (app.isPackaged ? null : process.env[name] || null)
app.setPath('userData', nurTest('LUA_STUDIO_DATEN') ?? path.join(app.getPath('appData'), 'Lua Builder'))
if (!app.requestSingleInstanceLock()) app.exit(0)
let fenster = null
const ANSCHLUSS = ['serial', 'hid']
function oeffnen() {
  fenster = new BrowserWindow({ width: 1360, height: 880, minWidth: 760, minHeight: 560, title: 'Lua Studio', backgroundColor: '#f4f7fa', webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, preload: path.join(__dirname, 'preload.cjs') } })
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
const funke = funkenZugriff({ wurzel: nurTest('LUA_STUDIO_LAUFWERKE') })
ipcMain.handle('funke', async (e, was, ...args) => {
  if (!fenster || e.sender !== fenster.webContents || e.senderFrame !== fenster.webContents.mainFrame || !['find', 'list', 'read', 'write', 'remove', 'eject', 'diagnose', 'models', 'modelFiles'].includes(was)) return { fehler: 'other' }
  if (was === 'write') { const kanal = String(args[2]); args[2] = (x) => { if (/^funke-stand-\d+$/.test(kanal) && !e.sender.isDestroyed()) e.sender.send(kanal, x) } }
  try { return { wert: await funke[was](...args) } } catch (x) { if (artVon(x) === 'other') console.error('Funke:', was, x); return { fehler: artVon(x) } }
})
ipcMain.handle('programm', () => `Lua Studio ${app.getVersion()}, ${{ darwin: 'macOS', win32: 'Windows' }[process.platform] ?? process.platform} ${process.getSystemVersion()} ${process.arch}, Electron ${process.versions.electron}`)
app.on('second-instance', () => { if (fenster) { if (fenster.isMinimized()) fenster.restore(); fenster.focus() } })

// Neue Fassung (update.cjs). Vor dem Fenster werden die Projekte gesichert, wenn eine andere Fassung startet
const update = updateDienst({ version: app.getVersion(), arch: app.runningUnderARM64Translation ? 'arm64' : process.arch, holen: (url, o) => net.fetch(url, o), temp: app.getPath('temp'), ordner: app.getPath('userData'), frei: () => app.releaseSingleInstanceLock(), ...(nurTest('LUA_STUDIO_UPDATE') ? { quelle: nurTest('LUA_STUDIO_UPDATE'), probe: true } : {}) })
let vorher = null, gesichert = true
ipcMain.handle('update', async (e, was) => {
  if (!fenster || e.sender !== fenster.webContents || e.senderFrame !== fenster.webContents.mainFrame) return { fehler: 'other' }
  try {
    if (was === 'fassung') return { wert: { version: app.getVersion(), vorher, gesichert } }
    if (was === 'halt') { update.abbrechen(); return { wert: null } }
    if (was === 'suche') return { wert: await update.suche() }
    if (was === 'seite') { await shell.openExternal(`${SEITE}/latest`); return { wert: null } }
    if (was === 'hole') return { wert: await update.hole((x) => { if (!e.sender.isDestroyed()) e.sender.send('update-stand', x) }) }
    // Solange auf die Funke geschrieben wird, bleibt alles, wie es ist
    if (was === 'tausche') { if (funke.beschaeftigt()) return { fehler: 'radio' }; await update.tausche(); setImmediate(() => app.quit()); return { wert: null } }
    return { fehler: 'other' }
  } catch (x) { console.error('Update:', was, x); return { fehler: x.art ?? (was === 'suche' ? 'offline' : 'other') } }
})
app.whenReady().then(() => {
  try { vorher = sicherung(app.getPath('userData'), app.getVersion()) } catch (x) { console.error('Sicherung:', x); vorher = ''; gesichert = false }
  oeffnen(); void update.aufraeumen((x) => shell.trashItem(x))
})
app.on('window-all-closed', () => app.quit())
