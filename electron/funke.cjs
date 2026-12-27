'use strict'
// Funke über USB. Im Modus «Ethos Suite» erscheint sie als Laufwerk: «RADIO» (eingebauter Speicher) und die SD-Karte.
// Zugriff nur auf den Ordner scripts/luabuild. `wurzel` ersetzt im Test die echten Laufwerke durch einen Ordner.
const fs = require('fs/promises')
const path = require('path')
const { execFile } = require('child_process')

const TEIL = '[A-Za-z0-9_-]{1,60}'
// Gross und klein ist auf der Karte dasselbe, darum «i»
const ORDNER = new RegExp(`^luabuild(/(?!daten(/|$))${TEIL}){0,3}$`, 'i')
// Am PC gewählte Sensoren: je Layout und Modell eine Textdatei
const WAHL = 'luabuild/wahl/lb-[0-9a-z]{7}_[A-Za-z0-9_-]{1,120}\\.txt'
const DATEI = new RegExp(`^(luabuild/(?!daten/)(${TEIL}/){0,3}${TEIL}\\.(lua|json|png|wav)|${WAHL})$`, 'i')
const WEG = new RegExp(`^(luabuild/(${TEIL}\\.luac|layouts/lb-[0-9a-z]{7}(\\.(lua|luac|json)|-\\d{1,3}\\.png))|${WAHL})$`)
// Reste eines abgebrochenen Ladens
const REST = new RegExp(`^(luabuild/(?!daten/)(${TEIL}/){0,3}${TEIL}\\.(lua|json|png|wav)|${WAHL})\\.neu$`, 'i')
const MAX = { dateien: 1000, eine: 8e6, alle: 40e6 }
// Modelldateien von Ethos: gemessen höchstens rund 4 KB, bis zu 100 Modelle in wenigen Unterordnern
const MODELL = { dateien: 400, eine: 300e3, tiefe: 3 }

const fehler = (art) => Object.assign(new Error(art), { art })
const artVon = (e) => e.art ?? ({ ENOSPC: 'full', EDQUOT: 'full', EPERM: 'denied', EACCES: 'denied', EROFS: 'denied', EBUSY: 'denied', ENOENT: 'gone', ENXIO: 'gone', EIO: 'gone', ENODEV: 'gone', ENOTCONN: 'gone' }[e.code] ?? 'other')
const ausfuehren = (programm, args, ms = 8000) => new Promise((fertig) => execFile(programm, args, { timeout: ms, maxBuffer: 2e7, windowsHide: true }, (e, aus) => fertig(e ? null : String(aus))))

/** Funken in der Ausgabe von ioreg. 1155 ist STMicroelectronics allgemein: Bootloader (DFU), Flugregler und ST-Link sind keine Funken. */
const KEINE_FUNKE = [57105, 22336, 14152, 14154, 14155, 14158, 14159, 14162, 14163]
const funkenAmUsb = (text) => text.split('+-o ').filter((x) => /"USB Vendor Name" = "FrSky"/.test(x) || (/"idVendor" = 1155\b/.test(x) && !KEINE_FUNKE.includes(Number(/"idProduct" = (\d+)/.exec(x)?.[1])))).map((x) => /"USB Product Name" = "FrSky ([A-Za-z0-9 +-]+?)(?: Interface)?"/.exec(x)?.[1] ?? '')
/** Buchstaben der Netzlaufwerke in der Ausgabe von «net use» */
const netzlaufwerke = (text) => new Set([...(text ?? '').matchAll(/\b([A-Z]):\s+\\\\/gi)].map((x) => x[1].toUpperCase()))

function funkenZugriff({ wurzel = null, plattform = process.platform, starte = ausfuehren } = {}) {
  // Ein totes Netzlaufwerk darf nichts aufhalten: Solange die letzte Frage offen ist, warten alle auf dieselbe Antwort, höchstens 1,5 s
  const offen = new Map()
  const rechtzeitig = (ort, f) => {
    let p = offen.get(ort); if (!p) { p = f().catch((e) => ({ fehler: artVon(e) })); offen.set(ort, p); void p.then(() => offen.delete(ort)) }
    return Promise.race([p, new Promise((r) => setTimeout(r, 1500, null))])
  }
  /** Auf dem Mac zuerst am USB nachsehen: ohne Funke werden fremde Laufwerke gar nicht erst angefasst (macOS fragt sonst nach der Erlaubnis) */
  async function amUsb() {
    if (wurzel || plattform !== 'darwin') return ['']
    const text = await starte('/usr/sbin/ioreg', ['-p', 'IOUSB', '-l', '-w0'], 3000); if (text === null) return ['']
    return funkenAmUsb(text)
  }
  let netz = new Set(), netzUm = -Infinity
  async function orte() {
    if (!wurzel && plattform === 'win32') {
      // Netzlaufwerke gar nicht erst anfassen: vier, die nicht antworten, hielten sonst jeden Dateizugriff auf. Gesucht wird alle 2 s, danach gefragt alle 30 s, ohne Antwort nach 10 s wieder.
      if (performance.now() - netzUm > 30000) { const text = await starte('net.exe', ['use'], 3000); netzUm = performance.now() - (text === null ? 20000 : 0); if (text !== null) netz = netzlaufwerke(text) }
      return Array.from({ length: 23 }, (_, i) => String.fromCharCode(68 + i)).filter((b) => !netz.has(b)).map((b) => `${b}:\\`)
    }
    const w = wurzel ?? '/Volumes'
    return (await fs.readdir(w).catch(() => [])).map((n) => path.join(w, n))
  }
  const kennung = async (datei) => { try { const d = await fs.readFile(datei); return d.length && d.length <= 64 ? d.toString('hex') : null } catch (e) { if (['EPERM', 'EACCES'].includes(e.code)) throw e; return null } }
  const da = (x) => fs.stat(x).then(() => true, () => false)

  /** Kennung → Laufwerke der Funke und der Ordner «scripts», den ihr Ethos benutzt */
  let laeuft = null, zuletzt = new Map()
  const suchen = () => (laeuft ??= suche().then((r) => { zuletzt = r.funken; return r }).finally(() => { laeuft = null }))
  async function suche() {
    const namen = await amUsb(), funken = new Map(); let verboten = false
    if (!namen.length) return { funken, verboten }
    await Promise.all((await orte()).map(async (ort) => {
      const r = await rechtzeitig(ort, async () => ({ sd: await kennung(path.join(ort, 'sdcard.cpuid')), radio: await kennung(path.join(ort, 'radio.cpuid')) }))
      if (r?.fehler === 'denied') verboten = true
      const id = r?.radio ?? r?.sd; if (!id) return
      const art = r.radio && (!r.sd || (await da(path.join(ort, 'radio.bin')))) ? 'radio' : 'sd', f = funken.get(id) ?? {}
      if (f[art]) f.doppelt = true; else f[art] = ort
      funken.set(id, f)
    }))
    for (const f of funken.values()) {
      f.name = funken.size === 1 && namen.length === 1 ? namen[0] : ''
      let aufSd = true
      if (f.radio) {
        // Wie die FrSky Suite: ab Fassung 2.19 der Einstellungsdatei (Byte 5 bis 7) steht der Speicherort der Skripte in ihrem letzten Byte
        const e = await fs.readFile(path.join(f.radio, 'radio.bin')).catch(() => null)
        if (e && e.length > 8) aufSd = (e[5] > 0 || e[6] > 2 || (e[6] === 2 && e[7] >= 19)) && (e[e.length - 1] & 32) !== 0
        else aufSd = !!f.sd && ((await da(path.join(f.sd, 'scripts', 'luabuild'))) || !(await da(path.join(f.radio, 'scripts', 'luabuild'))))
      }
      f.ort = aufSd ? f.sd : f.radio
      if (!f.ort) f.problem = 'noCard'
      // Kopierte Karte derselben Funke im Kartenleser: nicht raten, welche gemeint ist
      if (f.doppelt) { f.ort = null; f.problem = 'twice' }
    }
    return { funken, verboten }
  }
  /** Laufwerk der Funke. Das zuletzt gefundene gilt weiter, wenn dort noch dieselbe Kennung liegt */
  const nochDa = async (id, f) => { for (const n of ['sdcard.cpuid', 'radio.cpuid']) if ((await kennung(path.join(f.ort, n)).catch(() => null)) === id) return true; return false }
  async function funke(id) {
    const alt = zuletzt.get(id); if (alt?.ort && (await nochDa(id, alt))) return alt
    const f = (await suchen()).funken.get(id); if (!f?.ort) throw fehler('gone'); return f
  }
  /** Ein Verweis statt eines Ordners führte aus der Funke hinaus */
  const keinVerweis = async (f, ordner) => {
    const orte = new Set(['', 'luabuild', 'luabuild/layouts', 'luabuild/audio', 'luabuild/daten'])
    for (let o of ordner) for (; o !== '.'; o = path.posix.dirname(o)) orte.add(o)
    for (const o of orte) if ((await fs.lstat(path.join(f.ort, 'scripts', ...o.split('/'))).catch(() => null))?.isSymbolicLink()) throw fehler('denied')
  }
  /** Geht etwas schief, weil die Funke weg ist, soll es auch so heissen; steckt sie noch, ist es ein Fehler der Karte */
  const mit = async (id, f, ordner = []) => { const x = await funke(id); try { await keinVerweis(x, ordner); return await f(x) } catch (e) { if (e.art === 'other' || e.art === 'cut') throw e; if (!(await nochDa(id, x))) throw fehler('gone'); throw artVon(e) === 'gone' ? Object.assign(e, { art: 'other' }) : e } }
  /** Virenscanner und Explorer halten Dateien unter Windows manchmal kurz fest */
  const beharrlich = async (f) => { for (let i = 0; ; i++) try { return await f() } catch (e) { if (i > 9 || !['EPERM', 'EACCES', 'EBUSY'].includes(e.code) || plattform !== 'win32') throw e; await new Promise((r) => setTimeout(r, 100)) } }
  const voll = (f, rel) => path.join(f.ort, 'scripts', ...rel.split('/'))
  const pruefe = (x, muster) => { if (typeof x !== 'string' || !muster.test(x)) throw fehler('other'); return x }
  /** macOS legt auf der Karte manchmal eine Begleitdatei «._…» daneben */
  const loesche = async (x) => { await beharrlich(() => fs.rm(x, { force: true })); await fs.rm(path.join(path.dirname(x), `._${path.basename(x)}`), { force: true }) }

  // Schreiben, Löschen und Trennen laufen nie gleichzeitig
  let reihe = Promise.resolve()
  let arbeit = 0
  const nacheinander = (f) => { arbeit++; const p = reihe.then(f).finally(() => arbeit--); reihe = p.catch(() => undefined); return p }

  return {
    async find() {
      const { funken, verboten } = await suchen()
      return funken.size ? [...funken].map(([id, f]) => ({ id, name: f.name, drive: path.basename(f.ort ?? f.sd ?? f.radio) || (f.ort ?? f.sd ?? f.radio).slice(0, 2), ...(f.problem ? { problem: f.problem } : {}) })) : verboten ? [{ id: '', name: '', problem: 'denied' }] : []
    },
    async list(id, ordner) {
      pruefe(ordner, ORDNER)
      return mit(id, async (f) => {
        const o = voll(f, ordner), namen = await fs.readdir(o, { withFileTypes: true }).catch(async (e) => { if (e.code === 'ENOENT' && (await nochDa(id, f))) return []; throw e })
        return Promise.all(namen.filter((n) => n.isFile() && !n.name.startsWith('.')).map(async (n) => ({ name: n.name, size: (await fs.stat(path.join(o, n.name))).size })))
      }, [ordner])
    },
    async read(id, datei) { pruefe(datei, DATEI); return mit(id, async (f) => { const x = voll(f, datei); if ((await fs.stat(x)).size > MAX.eine) throw fehler('other'); return new Uint8Array(await fs.readFile(x).catch(async (e) => { throw e.code === 'EIO' && (await nochDa(id, f)) ? fehler('other') : e })) }, [path.posix.dirname(datei)]) },   // eine beschädigte Datei heisst nicht, dass die Funke weg ist
    /** Für den Fehlerbericht, nur lesend: Angaben zur Funke, die Fehler des Luas und je Modell seine Einstellungen (nicht die Flüge) */
    diagnose: (id) => mit(id, async (f) => {
      const o = voll(f, 'luabuild'), e = f.radio ? await fs.readFile(path.join(f.radio, 'radio.bin')).catch(() => null) : null, texts = [], GROSS = 20000
      // «daten/<Modell>.txt» sind die Einstellungen, «daten/<Modell>-fluege.txt» die Flüge
      const da = await fs.readdir(path.join(o, 'daten')).catch(() => []), daten = da.filter((n) => (n.endsWith('.txt') || (/\.txt\.(neu|sof)$/.test(n) && !da.includes(n.slice(0, -4)))) && !/-fluege\.txt(\.(neu|sof))?$/.test(n) && !n.startsWith('.')).sort()   // «.neu» liest das Lua, wenn die fertige Datei fehlt
      for (const n of ['fehler.txt', ...daten.slice(0, 100).map((x) => `daten/${x}`)]) {
        const x = path.join(o, n), s = await fs.lstat(x).catch(() => null); if (!s?.isFile()) continue
        try {
          const h = await fs.open(x, 'r'), b = Buffer.alloc(Math.min(s.size, GROSS)); try { await h.read(b, 0, b.length, 0) } finally { await h.close() }
          texts.push({ name: path.basename(n), text: b.toString('utf8') + (s.size > GROSS ? '\n… (+)' : '') })
        } catch (e) { texts.push({ name: path.basename(n), text: `? ${e?.code ?? 'EIO'}` }) }   // eine unlesbare Datei hält die übrigen nicht auf
      }
      if (daten.length > 100) texts.push({ name: '…', text: `+ ${daten.length - 100}` })
      const platz = await fs.statfs(f.ort).catch(() => null)
      return { settings: e && e.length > 8 ? [...e.subarray(5, 8)].join('.') : '', onCard: f.ort === f.sd, free: platz ? platz.bavail * platz.bsize : null, texts }
    }),
    /** Je Modell sein Name und die Namen seiner Flugphasen, die das Lua dort notiert hat; nur lesend, sonst kommt nichts aus diesen Dateien */
    models: (id) => mit(id, async (f) => {
      const o = path.join(voll(f, 'luabuild'), 'daten'), namen = (await fs.readdir(o, { withFileTypes: true }).catch(async (e) => { if (e.code === 'ENOENT' && (await nochDa(id, f))) return []; throw e })).filter((n) => n.isFile() && /^[A-Za-z0-9_-]{1,120}\.txt$/.test(n.name) && !/-(fluege|frueher|weg)\.txt$/.test(n.name)).map((n) => n.name).sort()
      const alle = await Promise.all(namen.slice(0, 200).map(async (n) => {
        const x = path.join(o, n), s = await fs.stat(x).catch(() => null); if (!s || s.size > 200000) return null
        const t = await fs.readFile(x, 'utf8').catch(() => ''), zeile = (k) => new RegExp(`^${k}=([^\\r\\n]*)`, 'm').exec(t)?.[1] ?? '', phasen = zeile('phasen').split('\t').map((p) => p.trim()).filter(Boolean)
        return phasen.length ? { name: (zeile('modell').trim() || n.slice(0, -4)).slice(0, 60), phases: phasen.slice(0, 20).map((p) => p.slice(0, 60)), layout: zeile('layout').trim().slice(0, 60) } : null
      }))
      return alle.filter(Boolean)
    }),
    /** Modelldateien von Ethos aus «models», nur lesend: geschrieben oder gelöscht wird dort nie etwas (DATEI und WEG lassen es nicht zu) */
    modelFiles: (id) => mit(id, async (f) => {
      const alle = []
      const geh = async (ort, rel, tiefe) => {
        const da = await fs.readdir(path.join(ort, ...rel), { withFileTypes: true }).catch(async (e) => { if (e.code === 'ENOENT' && (await nochDa(id, f))) return []; throw e })
        for (const n of da.sort((a, b) => (a.name < b.name ? -1 : 1))) {
          if (n.name.startsWith('.') || alle.length >= MODELL.dateien) continue
          // Verweise sind weder Ordner noch Datei und bleiben aussen vor
          if (n.isDirectory() && tiefe < MODELL.tiefe) await geh(ort, [...rel, n.name], tiefe + 1)
          else if (n.isFile() && /\.bin$/i.test(n.name)) alle.push([ort, [...rel, n.name]])
        }
      }
      for (const ort of [f.radio, f.sd].filter(Boolean)) if (!(await fs.lstat(path.join(ort, 'models')).catch(() => null))?.isSymbolicLink()) await geh(ort, ['models'], 0)
      const gelesen = await Promise.all(alle.map(async ([ort, rel]) => {
        const x = path.join(ort, ...rel), s = await fs.stat(x).catch(() => null); if (!s || s.size > MODELL.eine) return null
        const data = await fs.readFile(x).catch(() => null); return data && { path: rel.slice(1).join('/'), time: s.mtimeMs, data: new Uint8Array(data) }
      }))
      // Dazu die Notizen des Luas über Sensoren, die Ethos nicht kennt
      const o = path.join(voll(f, 'luabuild'), 'wahl'), da = (await fs.readdir(o, { withFileTypes: true }).catch(() => [])).filter((n) => n.isFile() && /^fremd_[A-Za-z0-9_-]{1,120}\.txt$/.test(n.name)).slice(0, MODELL.dateien)
      const notizen = await Promise.all(da.map(async (n) => { const x = path.join(o, n.name), s = await fs.stat(x).catch(() => null), d = s && s.size <= 8000 ? await fs.readFile(x).catch(() => null) : null; return d && { path: `luabuild/wahl/${n.name}`, time: s.mtimeMs, data: new Uint8Array(d) } }))
      return [...gelesen, ...notizen].filter(Boolean)
    }),
    /** Läuft gerade etwas, das nicht unterbrochen werden darf? */
    beschaeftigt: () => arbeit > 0, fertig: () => reihe,
    write: (id, dateien, stand) => nacheinander(async () => {
      if (!Array.isArray(dateien) || dateien.length > MAX.dateien) throw fehler('other')
      let alle = 0; for (const d of dateien) { pruefe(d?.path, DATEI); if (!(d.data instanceof Uint8Array) || d.data.length > MAX.eine) throw fehler('other'); alle += d.data.length }
      if (alle > MAX.alle) throw fehler('other')
      return mit(id, async (f) => {
      const neu = dateien.map((d) => ({ ziel: voll(f, d.path), daten: d.data })), vorher = new Set(); let fertig = 0
      try {
        for (const o of new Set(neu.map((n) => path.dirname(n.ziel)))) {
          await fs.mkdir(o, { recursive: true })
          // Reste eines abgebrochenen Ladens zeigen, dass Teile gemischt sind: sie bleiben, bis nochmals geladen ist
          for (const rest of await fs.readdir(o, { withFileTypes: true })) if (rest.name.endsWith('.neu')) { vorher.add(path.join(o, rest.name)); if (rest.isSymbolicLink()) throw fehler('denied') }
        }
        for (const n of neu) {
          const h = await beharrlich(() => fs.open(`${n.ziel}.neu`, 'w')); try { await h.writeFile(n.daten); await h.sync() } finally { await h.close() }
          if (!(await beharrlich(() => fs.readFile(`${n.ziel}.neu`))).equals(n.daten)) throw fehler('verify')
          fertig += n.daten.length; stand?.(alle ? (0.9 * fertig) / alle : 0.9)
        }
      } catch (e) { for (const n of neu) if (!vorher.has(`${n.ziel}.neu`)) await loesche(`${n.ziel}.neu`).catch(() => undefined); throw e }
      // Ab hier liegt alles geprüft bereit; bricht das Tauschen ab, sind alte und neue Teile gemischt
      try { let da = 0; for (const n of neu) { await beharrlich(() => fs.rename(`${n.ziel}.neu`, n.ziel)); stand?.(++da === neu.length ? 1 : 0.9 + (0.1 * da) / neu.length) } } catch (e) { console.error('Funke: Tauschen abgebrochen', e); throw fehler('cut') }
      for (const n of neu) for (const x of [n.ziel, `${n.ziel}.neu`]) await fs.rm(path.join(path.dirname(x), `._${path.basename(x)}`), { force: true }).catch(() => undefined)
      // Begleitdateien eines früheren Abbruchs
      for (const o of new Set(neu.map((n) => path.dirname(n.ziel)))) { const da = await fs.readdir(o).catch(() => []); for (const n of da) if (/^\._.+\.neu$/.test(n) && !da.includes(n.slice(2))) await fs.rm(path.join(o, n), { force: true }).catch(() => undefined) }
      }, dateien.map((d) => path.posix.dirname(d.path)))
    }),
    remove: (id, dateien) => nacheinander(async () => {
      if (!Array.isArray(dateien) || dateien.length > MAX.dateien) throw fehler('other')
      dateien.forEach((d) => { if (typeof d !== 'string' || !REST.test(d)) pruefe(d, WEG) }); return mit(id, async (f) => { for (const d of dateien) await loesche(voll(f, d)) }, dateien.map((d) => path.posix.dirname(d)))
    }),
    eject: (id) => nacheinander(async () => {
      const f = (await suchen()).funken.get(id); if (!f) return true
      for (const ort of [f.sd, f.radio].filter(Boolean)) {
        if (wurzel && starte === ausfuehren) continue
        if (plattform === 'darwin') { await starte('/usr/sbin/diskutil', ['eject', ort], 20000) } // mit dem ersten kann das zweite schon weg sein: am Schluss zählt, ob sie noch da ist
        else if (plattform === 'win32') await starte('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', `(New-Object -ComObject Shell.Application).NameSpace(17).ParseName('${ort.slice(0, 2)}').InvokeVerb('Eject'); Start-Sleep -Seconds 3`], 15000)
        else return false
      }
      return wurzel && starte === ausfuehren ? true : !(await suchen()).funken.has(id)
    }),
  }
}
/** Ist das Gerät ein FrSky-Sender mit Ethos? Unter Windows nennt Electron bei seriellen Anschlüssen keine Nummern, nur die Gerätekennung «USB\VID_0483&PID_5750…». */
const istFunke = (g) => (Number(g?.vendorId ?? g?.vendor_id) === 0x0483 && Number(g?.productId ?? g?.product_id) === 0x5750) || /^USB\\VID_0483&PID_5750(?![0-9A-F])/i.test(g?.device_instance_id ?? '')
module.exports = { funkenZugriff, artVon, istFunke, funkenAmUsb, netzlaufwerke }
