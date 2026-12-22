'use strict'
// Ablauftests der echten Oberfläche (unsichtbares Fenster, eigener Datenordner, keine Laufwerke und Anschlüsse).
// Aufruf: node test/oberflaeche-ablauf.js [Teil des Namens]   LUA_STUDIO_SRC = anderer src-Ordner (z. B. eine Vorversion)
const fs = require('fs')
const os = require('os')
const path = require('path')
const assert = require('assert')

if (!process.versions.electron) {
  const env = { ...process.env, LUA_STUDIO_DATEN: fs.mkdtempSync(path.join(os.tmpdir(), 'ls-oberflaeche-')) }
  delete env.ELECTRON_RUN_AS_NODE
  const p = require('child_process').spawn(require('electron'), [__filename, ...process.argv.slice(2)], { env, stdio: 'inherit' })
  p.on('exit', (code) => { fs.rmSync(env.LUA_STUDIO_DATEN, { recursive: true, force: true }); process.exit(code === null ? 1 : code) })
} else {
  const { app, BrowserWindow } = require('electron')
  const SRC = process.env.LUA_STUDIO_SRC || path.join(__dirname, '..', 'src')
  const UD = process.env.LUA_STUDIO_DATEN
  const filter = process.argv.slice(2).filter((a) => !a.startsWith('-') && a !== __filename).pop()
  process.argv.push('--steuerung')
  if (app.dock) app.dock.hide()
  // Fenster nie zeigen
  const electron = require('electron')
  let offen = null
  const Fenster = function (o) { offen = new BrowserWindow({ ...o, show: false, webPreferences: { ...o.webPreferences, backgroundThrottling: false } }); return offen }
  const Modul = require('module'), laden = Modul._load
  // Papierkorb: im Test nur in einen eigenen Ordner
  const shell = { ...electron.shell, trashItem: async (p) => { fs.mkdirSync(path.join(UD, 'papierkorb'), { recursive: true }); fs.renameSync(p, path.join(UD, 'papierkorb', `${Date.now()} ${path.basename(p)}`)) }, openExternal: async (a) => { stoer.geoeffnet.push(a) } }
  Modul._load = function (n, ...r) { return n === 'electron' ? { ...electron, app, shell, BrowserWindow: Fenster } : laden.call(this, n, ...r) }
  // Ziele verlangsamen oder scheitern lassen
  const Z = require(path.join(SRC, 'studio', 'ziel'))
  const stoer = { ms: 0, schreiben: null, geoeffnet: [], dialoge: [], wahl: 0 }
  electron.dialog.showMessageBoxSync = (_f, o) => { stoer.dialoge.push(o); return stoer.wahl }   // Rückfrage beim Schliessen
  Z.laufwerkeSuchen = () => []
  const ordnerZiel = Z.ordnerZiel
  Z.ordnerZiel = (art, w) => {
    const z = ordnerZiel(art, w), alt = z.schreiben
    z.schreiben = async (n, d) => { await schlaf(stoer.ms); if (stoer.schreiben) { const f = stoer.schreiben; stoer.schreiben = null; return f(path.join(w, n), d) } return alt(n, d) }
    return z
  }
  require(path.join(SRC, 'geraet', 'kanal-seriell')).anschluesseSuchen = async () => []
  // Nachgebildete Funke: verbinden({ dateien, stoer }) statt einer echten Verbindung
  require(path.join(SRC, 'geraet', 'kanal-simulator')).simulatorOeffnen = async () => ({ schliessen() {} })
  let nachbau = null
  require(path.join(SRC, 'geraet', 'funke')).Funke = function () { return nachbau }
  const verbinden = async (dateien, st) => {
    nachbau = Object.assign(new (require('events'))(), require('./hilfe-funke')(dateien, st), { getrennt: false, lichtAn: async () => 0, bildschirm: async () => ({ status: 0 }),
      verbinden: async () => ({ board: 'X18RS', firmware: '26.2.0' }), trennen() { this.getrennt = true; this.emit('getrennt', 'getrennt') } })
    await js(`(async () => { await api.verbinden({ art: 'simulator', port: 1 }); await quellenSuchen(); $('quelle').value = '0'; await modelleLaden(); return 0 })()`)
    return nachbau
  }
  const schlaf = (ms) => new Promise((r) => setTimeout(r, ms))
  app.on('window-all-closed', () => {})
  const D = path.join(UD, 'Studio', 'modelle', 'Vorbereitet L')
  const lies = (n) => JSON.parse(fs.readFileSync(path.join(D, n), 'utf8'))
  const fenster = () => offen
  const js = (code) => fenster().webContents.executeJavaScript(code)
  const befehl = async (name, args) => { const r = await js(`window.__steuerung.ausfuehren(${JSON.stringify({ name, args })})`); assert.ok(r.ok, `${name}: ${JSON.stringify(r)}`); return r }
  const neu = (lua, name) => befehl('vorbereiten', { lua, name })
  const oeffne = (k) => js(`modellOeffnen(st.modelle.concat(st.vorbereitete).find((m) => m.kennung === '${k}')).then(() => 0)`)
  const ziel = (name) => { const o = path.join(UD, name); fs.mkdirSync(o, { recursive: true }); return o }
  // Ordner als Quelle mit nachgebildeten Info-Dateien
  const info = (k, x) => ({ format: 1, lua: 'electric', luaVersion: '0.15.0', formate: [1, 2], beiMotorAus: true, modell: k, kennung: k, modellPfad: '/models/a.bin', funke: 'X18RS', ethos: '26.2.0',
    fenster: [{ breite: 800, hoehe: 480 }, { breite: 784, hoehe: 316 }], studioDatei: 'geladen', sensoren: [], ...x })
  const quelle = async (o, infos) => {
    for (const i of infos) fs.writeFileSync(path.join(o, `${i.kennung}.${i.lua}.info.json`), JSON.stringify(i))
    await js(`(async () => { const p = ${JSON.stringify(o)}; await api.studio('ordnerWaehlen', p); await quellenSuchen(); const s = $('quelle'); st.quellen.push({ art: 'ordner', pfad: p, text: 'Test' }); s.appendChild(el('option', { value: st.quellen.length - 1 })); s.value = String(st.quellen.length - 1); await modelleLaden() })()`)
  }

  const TESTS = []
  const test = (name, fn) => TESTS.push([name, fn])
  const u = { js, befehl, neu, oeffne, lies, schlaf, stoer, ziel, info, quelle, verbinden, D, UD, SRC, fenster, fs, path, assert, test }
  for (const n of fs.readdirSync(path.join(__dirname, 'oberflaeche')).sort()) if (n.endsWith('.js')) require(path.join(__dirname, 'oberflaeche', n))(u)

  require(path.join(SRC, 'main', 'main.js'))
  app.removeAllListeners('window-all-closed')
  app.on('window-all-closed', () => {})
  app.whenReady().then(async () => {
    await schlaf(2500)
    if (!offen) { console.log('kein Fenster'); app.exit(2) }
    fenster().webContents.on('console-message', (e) => { if (e.level === 'error') console.log('  Konsole:', e.message) })
    let schlecht = 0
    for (const [name, fn] of TESTS) {
      if (filter && !name.includes(filter)) continue
      stoer.ms = 0; stoer.schreiben = null
      try {
        await js('window.__fragen = []; window.frage = async (s) => { __fragen.push(s); return window.__antwort !== false }; window.__antwort = true; 0')
        await fn(); console.log('ok:', name)
      } catch (e) { schlecht++; console.log('FEHLER:', name, '\n ', String(e && e.stack || e).split('\n').slice(0, 4).join('\n  ')) }
    }
    console.log(schlecht ? `${schlecht} Ablauftests schlecht` : 'alle Ablauftests gut')
    app.exit(schlecht ? 1 : 0)
  })
  setTimeout(() => { console.log('Zeit abgelaufen'); app.exit(3) }, 400000)
}
