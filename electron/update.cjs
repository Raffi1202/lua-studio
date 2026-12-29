'use strict'
// Neue Fassung von GitHub: suchen, laden, prüfen, einsetzen. Gesendet wird nur die Anfrage selbst.
// Das Programm ist nicht signiert, darum geht der Weg von Electron (autoUpdater) nicht. Projekte liegen im Datenordner und werden hier nie berührt.
const fs = require('fs'), fsp = require('fs/promises'), path = require('path'), { createHash } = require('crypto'), { execFile, spawn } = require('child_process')
const SEITE = 'https://github.com/Raffi1202/lua-studio/releases', QUELLE = 'https://api.github.com/repos/Raffi1202/lua-studio/releases?per_page=30'
const teile = (v) => String(v ?? '').replace(/^v/, '').split('.').map((x) => parseInt(x, 10) || 0)
const neuer = (a, b) => { const x = teile(a), y = teile(b); for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0); return false }
const endung = (plattform, arch) => (plattform === 'darwin' ? `-mac-${arch}.dmg` : plattform === 'win32' ? '-win-x64.exe' : null)

/** Neueste Fassung aus der Liste der Releases samt den Texten aller neueren, oder null */
function auswahl(liste, aktuell, ende) {
  const neu = (Array.isArray(liste) ? liste : []).filter((r) => r && !r.draft && !r.prerelease && /^v\d+\.\d+\.\d+$/.test(r.tag_name) && neuer(r.tag_name, aktuell)).sort((a, b) => (neuer(a.tag_name, b.tag_name) ? -1 : 1))
  if (!neu.length) return null
  const d = ende && (neu[0].assets ?? []).find((x) => String(x.name).endsWith(ende)), summe = /^sha256:([0-9a-f]{64})$/.exec(d?.digest ?? '')?.[1]
  return { version: neu[0].tag_name.slice(1), texte: neu.map((r) => ({ version: r.tag_name.slice(1), text: String(r.body ?? '') })), datei: d && summe ? { url: String(d.browser_download_url), groesse: Number(d.size) || 0, summe } : null }
}
const lauf = (programm, args, ms = 120000) => new Promise((ok, nein) => execFile(programm, args, { timeout: ms, windowsHide: true }, (e, aus) => (e ? nein(e) : ok(String(aus)))))
const mit = (art) => Object.assign(new Error(art), { art })

/** Wo das laufende Programm liegt und ob es sich dort selbst ersetzen kann */
async function platz(plattform, programm, umgebung) {
  const ziel = plattform === 'darwin' ? /^(.+?\.app)\/Contents\/MacOS\//.exec(programm)?.[1] : plattform === 'win32' ? umgebung.PORTABLE_EXECUTABLE_FILE : null
  if (!ziel || (plattform === 'darwin' && (ziel.startsWith('/Volumes/') || ziel.includes('/AppTranslocation/')))) return null
  // access sagt unter Windows nichts über die Rechte des Ordners: eine Probedatei schon
  const probe = path.join(path.dirname(ziel), `.lua-studio-probe-${process.pid}`)
  try { await fsp.writeFile(probe, ''); await fsp.unlink(probe); return ziel } catch { return null }
}
/** Namen neben dem Programm: neue Fassung, alte Fassung, endgültiger Ort. Windows hält die laufende EXE gesperrt, darum bekommt die neue dort immer einen eigenen Namen. */
function namen(plattform, ziel, von, nach) {
  const o = path.dirname(ziel), n = path.basename(ziel)
  if (plattform === 'darwin') return { neu: path.join(o, '.Lua Studio neu.app'), alt: path.join(o, '.Lua Studio alt.app'), ziel }
  const neuer = von && n.includes(von) ? n.replace(von, nach) : n.replace(/(\.exe)?$/i, ` ${nach}.exe`)
  return { neu: path.join(o, 'Lua Studio neu.exe.teil'), alt: ziel, ziel: path.join(o, neuer) }
}

/** Datei laden und mit der Prüfsumme von GitHub vergleichen */
async function laden(holen, datei, nach, stand, signal) {
  if (signal?.aborted) throw mit('stopped')
  if (!datei.url.startsWith(`${SEITE}/download/`) && !datei.probe) throw mit('source')
  const r = await holen(datei.url, { signal }); if (!r.ok || !r.body) throw mit('offline')
  const f = await fsp.open(nach, 'w'), h = createHash('sha256'); let da = 0
  try { for await (const x of r.body) { const b = Buffer.from(x); h.update(b); da += b.length; if (da > (datei.groesse || 1e9)) throw mit('damaged'); await f.writeFile(b); stand?.(datei.groesse ? Math.min(1, da / datei.groesse) : 0) } } finally { await f.close() }
  if (h.digest('hex') !== datei.summe) throw mit('damaged')
}

/** Wartet auf das Ende des Programms, tauscht und startet neu. Geht der Tausch nicht, läuft wieder die alte Fassung. */
const TAUSCH = `i=0
while kill -0 "$1" 2>/dev/null; do i=$((i+1)); [ $i -gt 300 ] && { rm -rf "$2"; exit 1; }; sleep 0.2; done
rm -rf "$3"
if mv "$4" "$3"; then mv "$2" "$4" || mv "$3" "$4"; fi
rm -rf "$2"
/usr/bin/open "$4"
`
async function mac(dmg, n, version) {
  const ort = `${dmg}-inhalt`; await fsp.mkdir(ort, { recursive: true })
  await lauf('/usr/bin/hdiutil', ['attach', '-nobrowse', '-readonly', '-noautoopen', '-mountpoint', ort, dmg])
  try {
    const name = (await fsp.readdir(ort)).find((x) => x.endsWith('.app')); if (!name) throw mit('damaged')
    await lauf('/bin/rm', ['-rf', n.neu]); await lauf('/usr/bin/ditto', [path.join(ort, name), n.neu])
  } finally { await lauf('/usr/bin/hdiutil', ['detach', '-force', ort]).catch(() => undefined) }
  await lauf('/usr/bin/codesign', ['--verify', '--deep', '--strict', n.neu]).catch(() => { throw mit('damaged') })
  if ((await lauf('/usr/bin/defaults', ['read', path.join(n.neu, 'Contents/Info'), 'CFBundleShortVersionString'])).trim() !== version) throw mit('damaged')
}

function updateDienst({ version, arch = process.arch, plattform = process.platform, programm = process.execPath, umgebung = process.env, holen, temp, ordner: daten, frei = () => {}, quelle = QUELLE, probe = false }) {
  let gefunden = null, bereit = null, laeuft = null, halt = null, tauscht = null
  const merk = path.join(daten, 'ersetzt.txt') // unter Windows: die alte EXE, die das neue Programm wegräumt
  /** null: nichts Neues. selbst: das Programm kann sich hier selbst ersetzen */
  async function suche() {
    const r = await holen(quelle, { headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(10000) }); if (!r.ok) throw mit([403, 429].includes(r.status) ? 'limit' : 'offline')
    gefunden = auswahl(await r.json(), version, endung(plattform, arch)); if (!gefunden) return null
    if (probe && gefunden.datei) gefunden.datei.probe = true
    return { version: gefunden.version, texte: gefunden.texte, groesse: gefunden.datei?.groesse ?? 0, selbst: !!gefunden.datei && !!(await platz(plattform, programm, umgebung)) }
  }
  /** Lädt und prüft; ersetzt wird erst mit `tausche` */
  const hole = (stand) => (laeuft ??= (async () => {
    const g = gefunden, ziel = await platz(plattform, programm, umgebung); if (!g?.datei || !ziel) throw mit('place')
    const n = namen(plattform, ziel, version, g.version), ordner = await fsp.mkdtemp(path.join(temp, 'lua-studio-')); bereit = null
    try {
      const datei = plattform === 'darwin' ? path.join(ordner, 'neu.dmg') : n.neu
      halt = new AbortController()
      await laden(holen, g.datei, datei, stand, AbortSignal.any([halt.signal, AbortSignal.timeout(30 * 60000)])).catch((e) => { throw halt.signal.aborted ? mit('stopped') : e.art || /^E[A-Z]+$/.test(e.code) ? e : mit('offline') })
      if (plattform === 'darwin') await mac(datei, n, g.version)
      bereit = { ...n, von: ziel }
    } catch (e) { await fsp.rm(n.neu, { recursive: true, force: true }).catch(() => undefined); throw e } finally { await fsp.rm(ordner, { recursive: true, force: true }).catch(() => undefined) }
  })().finally(() => { laeuft = null }))
  /** Direkt vor dem Beenden: danach läuft die neue Fassung */
  const tausche = () => (tauscht ??= wechsle().catch((e) => { tauscht = null; throw e }))
  async function wechsle() {
    if (!bereit) throw mit('place')
    const b = bereit, rein = Object.fromEntries(Object.entries(umgebung).filter(([k]) => !/^(PORTABLE_|ELECTRON_)/.test(k)))
    if (plattform === 'darwin') { spawn('/bin/sh', ['-c', TAUSCH, 'sh', String(process.pid), b.neu, b.alt, b.von], { detached: true, stdio: 'ignore', env: rein, cwd: '/' }).unref(); return }
    // Die laufende EXE bleibt, bis die neue läuft. Startet die neue nicht (Virenschutz), geht es mit der alten weiter
    await fsp.rename(b.neu, b.ziel); bereit = { ...b, neu: b.ziel }; await fsp.writeFile(merk, b.von)
    await new Promise((ok, nein) => { const k = spawn(b.ziel, [], { detached: true, stdio: 'ignore', env: rein, cwd: path.dirname(b.ziel) }); k.once('error', nein); k.once('spawn', () => { k.unref(); ok() }) })
    frei()
  }
  /** Nach dem Start: die ersetzte Fassung in den Papierkorb */
  async function aufraeumen(papierkorb) {
    const ziel = await platz(plattform, programm, umgebung); if (!ziel) return
    const n = namen(plattform, ziel, '', ''); let alt = n.alt
    if (!laeuft && !bereit) await fsp.rm(n.neu, { recursive: true, force: true }).catch(() => undefined) // Rest eines abgebrochenen Ladens
    if (plattform === 'win32') {
      alt = await fsp.readFile(merk, 'utf8').catch(() => '')
      if (!/\.exe$/i.test(alt) || path.dirname(alt) !== path.dirname(ziel) || alt === ziel) { await fsp.rm(merk, { force: true }); return }
    }
    for (let i = 0; i < 30 && fs.existsSync(alt); i++) { try { await papierkorb(alt); break } catch { await new Promise((r) => setTimeout(r, 2000)) } }
    if (!fs.existsSync(alt)) await fsp.rm(merk, { force: true }).catch(() => undefined)
  }
  return { suche, hole, tausche, aufraeumen, abbrechen: () => halt?.abort() }
}

/** Beim ersten Start einer anderen Fassung, bevor das Fenster aufgeht: Projekte kopieren. Die letzten drei Kopien bleiben.
 *  Rückgabe: die Fassung davor, «» wenn sie unbekannt ist, null ohne Wechsel. */
function sicherung(ordner, version, jetzt = new Date()) {
  const marke = path.join(ordner, 'fassung.txt'), ablage = path.join(ordner, 'Sicherungen'), was = ['IndexedDB', 'Local Storage']
  let vor = ''; try { vor = fs.readFileSync(marke, 'utf8').trim() } catch {}
  if (vor === version) return null
  const da = was.filter((x) => fs.existsSync(path.join(ordner, x)))
  if (da.length) {
    const z = (n) => String(n).padStart(2, '0'), name = `${jetzt.getFullYear()}-${z(jetzt.getMonth() + 1)}-${z(jetzt.getDate())} ${z(jetzt.getHours())}-${z(jetzt.getMinutes())}-${z(jetzt.getSeconds())} vor ${version}`, halb = path.join(ablage, 'unfertig')
    // Erst fertig bekommt die Kopie ihren Namen: eine halbe verdrängt keine gute
    fs.rmSync(halb, { recursive: true, force: true })
    try { for (const x of da) fs.cpSync(path.join(ordner, x), path.join(halb, x), { recursive: true }); fs.renameSync(halb, path.join(ablage, name)) } catch (e) { fs.rmSync(halb, { recursive: true, force: true }); try { fs.writeFileSync(marke, version) } catch {} throw e }
    for (const x of fs.readdirSync(ablage).filter((x) => /^\d{4}-\d\d-\d\d .* vor /.test(x)).sort().slice(0, -3)) fs.rmSync(path.join(ablage, x), { recursive: true, force: true })
  }
  fs.mkdirSync(ordner, { recursive: true }); fs.writeFileSync(marke, version)
  return da.length ? vor : null
}
module.exports = { updateDienst, auswahl, neuer, namen, platz, laden, sicherung, SEITE, TAUSCH }
