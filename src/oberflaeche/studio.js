'use strict'
// Oberfläche «Modelle» (Etappe B): Modelle der Funke, Kästchen anordnen, Grenzwerte und Einstellungen, Übertragen.
// Nutzt T, sprache, $ und api aus app.js.

const DARSTELLUNGEN = ['zahl', 'ring', 'balken_w', 'balken_s', 'kurve', 'status']
const MINDEST = { zahl: [90, 50], ring: [110, 110], balken_w: [140, 40], balken_s: [50, 110], kurve: [180, 90], status: [120, 40] }
const RASTER = 4
const ABSTAND = 5      // Standardabstand zwischen Kästchen (wie die eingebauten Belegungen)
const FANG = 8         // Einrasten, wenn näher als so viele Pixel
const MAX_PLAETZE = 16
const SVG = 'http://www.w3.org/2000/svg'

const st = { luas: {}, quellen: [], modelle: [], m: null, projekt: null, ansicht: 0, gewaehlt: -1, gewaehltDeko: -1, funkeDatei: null,
  symbole: null, gruppen: {}, vorbereitete: [], presets: [] }
const PX = [24, 32, 48, 64]
const MAX_DEKO = 24

// ---------- Hilfen ----------
function t(k) { return T[k] || k }
function el(tag, attr = {}, kinder = []) {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(attr)) {
    if (k === 'text') e.textContent = v
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v)
    else if (v !== undefined && v !== null && v !== false) e.setAttribute(k, v === true ? '' : v)
  }
  for (const c of [].concat(kinder)) if (c) e.appendChild(c)
  return e
}
function name(n) { return n && typeof n === 'object' ? (n[sprache] || n.de || n.en || '') : (n || '') }
function rgbHex(f, ersatz) { if (!Array.isArray(f)) return ersatz; return '#' + f.map((v) => Math.max(0, Math.min(255, v | 0)).toString(16).padStart(2, '0')).join('') }
function hexRgb(h) { return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) }
function bytes(s) { return new TextEncoder().encode(s).length }
function hex4(n) { return Number(n).toString(16).toUpperCase().padStart(4, '0') }
let speicherUhr = null, pruefUhr = null

// ---------- Format 2: Symbole (Lua-Studio-Format 2.md, Abschnitte 2–5) ----------
function displayBreite(b) { return b >= 784 ? 800 : b >= 630 ? 640 : 480 }
function kante(px, B) { return Math.round(px * B / 800) }
// Stufe für den Platzkopf (wie symbole.js kopfPx): grösste Kante ≤ Titelhöhe, sonst die kleinste
function kopfPx(th, B) { let px = 12; for (const s of [12, 16, 24, 32, 48, 64]) if (kante(s, B) <= th) px = s; return px }
// ab 0.11.0 keine Symbole mehr (Entscheid User 22.11.)
function symboleAn() { return false }
// Alte Projekte/Vorlagen mit Symbolen: Symbole verwerfen (Layout bleibt), einmal melden
function symboleVerwerfen(projekt) {
  let weg = false
  for (const a of (projekt && projekt.ansichten) || []) {
    for (const p of a.plaetze || []) if (p.symbol !== undefined || p.symbolPx !== undefined) { delete p.symbol; delete p.symbolPx; weg = true }
    if (a.deko && a.deko.some((d) => d.art === 'symbol')) { a.deko = a.deko.filter((d) => d.art !== 'symbol'); weg = true }
  }
  delete projekt.symboleAus
  if (weg) window.melde(t('symboleEntfernt'), 'warnung')
  return weg
}
// Fenstergrössen, in denen das Lua auf der Funke zuletzt lief (Info-Datei «fenster»)
// Info-Datei «fenster» nur mit gültigen Einträgen (eine kaputte Info darf das Öffnen nicht abbrechen)
function fensterListe(info) { const f = info && info.fenster; return Array.isArray(f) ? f.filter((x) => x && Number.isInteger(x.breite) && Number.isInteger(x.hoehe)) : [] }
function aufFunke(a) { if (!st.m || st.m.vorbereitet) return false; return fensterListe(st.m.info).some((x) => x.breite === a.breite && x.hoehe === a.hoehe) }
// Ansicht vorwählen, in der das Lua auf der Funke zuletzt lief, sonst die erste
function ansichtVorwaehlen() { const i = st.projekt.ansichten.findIndex((a) => aufFunke(a)); st.ansicht = i >= 0 ? i : 0 }
// Wird die Studio-Datei Format 2? (wie dateiDatenMitInfo: nur, wenn das Lua es kann und die Gestaltung es braucht)
function format2Wird() {
  if (!kann2() || !st.projekt) return false
  return st.projekt.ansichten.filter((a) => a.plaetze && a.plaetze.length).slice(0, 2)
    .some((a) => (a.deko && a.deko.length) || a.plaetze.some((p) => p.einheitZeigen !== undefined))
}
function kann2() { const f = st.m && st.m.info && st.m.info.formate; return Array.isArray(f) && f.includes(2) }
// Kennung wie Format v1 §2.1 (byteweise)
function kennungAus(n) {
  let k = ''
  for (const b of new TextEncoder().encode(String(n || ''))) { const c = String.fromCharCode(b); k += /[A-Za-z0-9]/.test(c) ? c : '_' }
  return k.slice(0, 32) || 'modell'
}
function gruppeVon(fenster) {
  for (const [k, g] of Object.entries(st.gruppen)) if ((Array.isArray(fenster) ? fenster : []).filter((x) => x).some((f) => g.fenster.some((x) => x.breite === f.breite && x.hoehe === f.hoehe))) return k
  return null
}
// Symbol als <svg> in der Vorschau (Farbe über currentColor)
// Maske für die Funke: SVG schwarz auf weiss in Kante × Kante rechnen, Grauwerte als base64 (schwarz = deckend)
const maskenCache = new Map()

// Sichtbare Namen der Luas (Umbenennung 21.11.2026); unbekannte zeigen ihren Schlüssel
const LUA_NAME = { electric: 'Electric', glider: 'Glider', heli: 'Heli', helirf: 'Heli', gas_ecu: 'Gas Engine ECU', gas_carb: 'Gas Engine Carb', jet: 'Jet', dlg: 'DLG' }
function luaName(k) { return LUA_NAME[k] || k }
// Eigenschaften-Felder: feste Kennung aus dem Textschlüssel der Beschriftung (unabhängig von der Sprache), für Bedienhilfen
// und Automatisierung: id «eig-<schlüssel>», name gleich, aria-label = Beschriftung
function feldKennung(beschriftung, eingabe) {
  if (!eingabe || !eingabe.setAttribute) return
  const k = Object.keys(T).find((x) => T[x] === beschriftung) || String(beschriftung).toLowerCase().replace(/[^a-z0-9]+/g, '-')
  if (!eingabe.id) eingabe.id = `eig-${k}`
  if (!eingabe.getAttribute('name')) eingabe.setAttribute('name', `eig-${k}`)
  eingabe.setAttribute('aria-label', beschriftung)
}
// Mindestgrösse einer Darstellung bei 800 px Breite, auch für Darstellungen des Luas («darstellungenExtra»)
// Darstellungen des Luas, die das Lua auf der Funke kennt (Version aus der Info-Datei; vorbereitete Modelle: Version der Beschreibung)
function extraErlaubt() {
  const b = beschreibung() || {}
  const vorb = !!(st.m && st.m.info && st.m.info.vorbereitet)
  const v = st.m && st.m.info && !vorb ? st.m.info.luaVersion : null
  if (!b.darstellungenExtra) return []
  if (!vorb && !v) return []
  const ab = ({ gas_ecu: '1.11.0', gas_carb: '0.11.0' })[b.lua] || b.luaVersion   // wie EXTRA_AB in src/studio/studio.js
  if (v && ab) {
    const x = String(v).split('.').map(Number), y = String(ab).split('.').map(Number)
    for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) { if ((x[i] || 0) < (y[i] || 0)) return []; break }
  }
  return Object.keys(b.darstellungenExtra).filter((d) => !d.startsWith('_'))
}
function mindestVon(d) {
  if (MINDEST[d]) return MINDEST[d]
  const x = ((beschreibung() || {}).darstellungenExtra || {})[d]
  return x && x.min ? [x.min.b, x.min.h] : MINDEST.zahl
}
function darstellungName(d) {
  const x = ((beschreibung() || {}).darstellungenExtra || {})[d]
  return x ? name(x.name) : t('d_' + d)
}
// «Vorbereitet L» ist der interne Ablagename vorbereiteter Modelle; angezeigt wird er übersetzt mit dem Namen der Displaygruppe
function funkeAnzeige(f) {
  const m = /^Vorbereitet ([LMS])$/.exec(String(f || ''))
  return m ? `${t('vorbereitetKurz')} · ${(st.gruppen[m[1]] || {}).name || m[1]}` : (f || '')
}
// Einheiten aus den Beschreibungen sind deutsch; in der englischen Oberfläche wie das Lua auf Englisch
const EINHEIT_EN = { 'U/min': 'rpm' }
function einheitAnzeige(e) { return sprache === 'en' && EINHEIT_EN[e] ? EINHEIT_EN[e] : e }
function beschreibung() { return st.m ? st.luas[st.m.lua] : null }
// Version des Luas: die auf der Funke (Modell der Funke), sonst die der Beschreibung (vorbereitete Modelle)
function luaVersion() { return (st.m && st.m.info && st.m.info.luaVersion) || (beschreibung() || {}).luaVersion || null }
// Vorschau-Stil passend zur Version (ab Electric 0.15.0 die einheitliche Linie, davor die alte Zeichnung)
function luaStil() { return st.m && window.LUA_VORSCHAU ? LUA_VORSCHAU.stil(st.m.lua, luaVersion()) : null }
// Lua auf der Linie (window.LINIE), aber auf der Funke läuft eine ältere Version: Plätze der Linie passen nicht zum alten Lua
function luaZuAlt() {
  if (!st.m || st.m.vorbereitet || !window.LINIE) return false
  const ab = LINIE.LUAS[st.m.lua] && LINIE.LUAS[st.m.lua].ab, v = st.m.info && st.m.info.luaVersion
  return !!(ab && v && LINIE.versionKleiner(String(v), ab))
}
function ansichtAktuell() { return st.projekt ? st.projekt.ansichten[st.ansicht] : null }

// Werte, die ein Kästchen zeigen kann: Lua-Werte, eigene Sensoren (aus der Info-Datei), Kanäle
function werteListe() {
  const b = beschreibung()
  const liste = []
  for (const w of (b && b.werte) || []) liste.push({ k: `lua:${w.s}`, text: name(w.name), def: w })
  const s0 = st.m && st.m.info && st.m.info.sensoren   // aus der Info-Datei, kann kaputt sein
  const sensoren = Array.isArray(s0) ? s0.filter((s) => s && Number.isInteger(s.appId)) : []
  const zahl = {}
  for (const s of sensoren) { const k = `${s.appId}:${s.sub}`; zahl[k] = (zahl[k] || 0) + 1 }
  for (const s of sensoren) {
    const doppelt = zahl[`${s.appId}:${s.sub}`] > 1
    const k = `sensor:${hex4(s.appId)}:${s.sub}${doppelt ? ':' + s.phys : ''}`
    liste.push({ k, text: `${s.name} (${hex4(s.appId)}${doppelt ? ', ID ' + s.phys : ''})`, sensor: s })
  }
  for (let n = 1; n <= 16; n++) liste.push({ k: `kanal:${n}`, text: `${t('kanal')} ${n}` })
  return liste
}
function wertInfo(k) { return werteListe().find((w) => w.k === k) }
function erlaubteDarstellungen(k) {
  const w = wertInfo(k)
  // Darstellungen des Luas nur, wenn das Lua auf der Funke sie kennt
  if (w && w.def && Array.isArray(w.def.darstellungen)) { const ex = extraErlaubt(); return w.def.darstellungen.filter((d) => DARSTELLUNGEN.includes(d) || ex.includes(d)) }
  return DARSTELLUNGEN.filter((d) => d !== 'status')
}

// ---------- Speichern und Prüfen ----------
function geaendert(ausVerlauf) {
  if (!ausVerlauf && st.projekt) verlaufMerken()
  clearTimeout(speicherUhr)
  if (st.m && st.projekt) {
    speicherPlan = { ...modellZiel(st.m), projekt: st.projekt }
    speicherUhr = setTimeout(speichernJetzt, 400)
  }
  clearTimeout(pruefUhr)
  pruefUhr = setTimeout(pruefen, 250)
}
function funkeName(m = st.m) { return (m && m.info && m.info.funke) || 'ohne Funke' }
// Modell und Projekt gehören beim Planen zusammen: Der Zeitgeber darf nie das inzwischen geöffnete Modell nehmen
let speicherPlan = null
const modellZiel = (m) => ({ funkeName: funkeName(m), lua: m.lua, kennung: m.kennung })
const modellSchluessel = (m) => (m ? `${funkeName(m)}|${m.lua}|${m.kennung}` : '')
// true = gespeichert. Misslingt es, bleibt der Plan stehen und wird alle 5 s neu versucht
let speicherFehler = false
async function speichernJetzt() {
  clearTimeout(speicherUhr)
  const d = speicherPlan
  if (!d) return true
  let ok = false
  try { ok = (await api.studio('speichern', d)).ok } catch { /* wie misslungen */ }
  if (ok) {
    if (speicherPlan === d) speicherPlan = null
    if (speicherFehler) { speicherFehler = false; window.melde(t('wiederGespeichert'), 'hinweis') }
    return true
  }
  if (!speicherPlan) return true   // inzwischen verworfen (Modell gelöscht)
  speicherFehler = true
  window.melde(t('speichernFehler'), 'fehler')
  if (speicherPlan === d) { clearTimeout(speicherUhr); speicherUhr = setTimeout(speichernJetzt, 5000) }
  return false
}
// Offene Änderung eines Modells verwerfen, das gelöscht wird
function planVerwerfen(m) {
  if (speicherPlan && modellSchluessel(m) === `${speicherPlan.funkeName}|${speicherPlan.lua}|${speicherPlan.kennung}`) { clearTimeout(speicherUhr); speicherPlan = null; speicherFehler = false }
  // Nichts mehr offen: Die Meldung «neuer Versuch alle 5 s» stimmt nicht mehr
  if (!speicherPlan && $('meldezeile').textContent === t('speichernFehler')) window.melde('')
}
window.addEventListener('beforeunload', (e) => {
  clearTimeout(speicherUhr)
  if (!speicherPlan) return
  if (api.speichernSofort(speicherPlan).ok) { speicherPlan = null; return }
  // Fenster offen halten; das Hauptprogramm fragt nach (will-prevent-unload)
  speicherFehler = true
  window.melde(t('speichernFehler'), 'fehler')
  speicherUhr = setTimeout(speichernJetzt, 5000)
  e.preventDefault(); e.returnValue = ''
})
function meta() {
  const i = (st.m && st.m.info) || {}
  const immerAlarm = (beschreibung().werte || []).filter((w) => w && w.immerAlarm).map((w) => `lua:${w.s}`)
  const extra = extraErlaubt()
  const werk = Object.fromEntries((beschreibung().einstellungen || []).filter((e) => e && e.s).map((e) => [e.s, e.werk]))
  return { lua: st.m.lua, funke: i.funke, modell: i.modell, luaVersion: i.luaVersion, modellPfad: i.modellPfad, formate: i.formate, immerAlarm, extra, werk }
}
async function pruefen() {
  if (!st.projekt) return
  const r = await api.studio('pruefen', { projekt: st.projekt, meta: meta() })
  const z = $('zaehlung')
  if (!r.ok) { z.textContent = r.fehler; return }
  r.fehler = r.fehler.map((f) => {
    const [code, k] = f.split('|'), satz = { faktorNegativ: 'fFaktorNegativ', grenzeNull: 'fGrenzeNull' }[code]
    return satz ? `${(wertInfo(k) || {}).text || k}: ${t(satz)}` : f
  })
  z.textContent = `${t('angaben')}: ${r.zaehlung.elemente} / ${r.grenze.elemente} · ${Math.round(r.zaehlung.byte / 102.4) / 10} KB · Format ${r.format}`
  z.style.color = r.fehler.length ? 'var(--fehler)' : ''
  z.title = r.fehler.join('\n')
  st.letztePruefung = r
  waechterZeigen(r)
  return r
}

// Grössenwächter: Ampel je Zeile, Rot sperrt das Übertragen
function waechterZeigen(r) {
  const w = $('waechter')
  w.textContent = ''
  w.appendChild(el('strong', { text: t('waechter') }))
  for (const z of r.waechter.zeilen) w.appendChild(el('span', { class: 'w' }, [el('span', { class: 'ampel ' + z.ampel }), el('span', { text: `${t('w_' + z.k)} ${z.anzeige}` })]))
  for (const x of r.wegfall) w.appendChild(el('span', { class: 'hinweis', text: t('wegfall_' + x) }))
  if (r.verworfen.length) w.appendChild(el('span', { class: 'hinweis', text: `${t('verworfen')}: ${[...new Set(r.verworfen)].join(', ')}` }))
  if (r.fehler.length) w.appendChild(el('span', { class: 'hinweis rot', text: `${t('gesperrt')}: ${r.fehler.join(' · ')}` }))
  if (window.schritteAnzeigen) window.schritteAnzeigen()
}

// ---------- Quellen und Modelle ----------
async function quellenSuchen() {
  const z = await api.studio('ziele')
  const sel = $('quelle')
  sel.textContent = ''
  st.quellen = []
  if (z.funke) st.quellen.push({ art: 'funke', text: `${t('quelleFunke')} (${z.funkeName || ''})` })
  for (const w of z.laufwerke) st.quellen.push({ art: 'laufwerk', wurzel: w, text: `${t('quelleLaufwerk')} ${w}` })
  st.quellen.push({ art: 'ordner', text: t('quelleOrdner') })
  st.quellen.push({ art: 'vorbereitet', text: t('quelleVorbereitet') })
  st.quellen.forEach((q, i) => sel.appendChild(el('option', { value: i, text: q.text })))
  // Neu aufgebaut (z. B. nach Sprachwechsel): die geladene Quelle bleibt gewählt
  const jetzt = st.quelle ? st.quellen.findIndex((q) => q.art === st.quelle.art && (q.wurzel || '') === (st.quelle.wurzel || '')) : -1
  if (jetzt >= 0) sel.value = String(jetzt)
  $('quelleMeldung').textContent = z.funke ? '' : t('quelleHinweis')
  st.vorbereitete = await api.studio('vorbereitete')
  startSeiteZeigen()
}

async function modelleLaden() {
  const q = st.quellen[Number($('quelle').value)]
  if (!q) return
  if (q.art === 'ordner' && !q.pfad) {
    const p = await api.studio('ordnerWaehlen')
    if (!p) return
    q.pfad = p
    q.text = `${t('quelleOrdner')}: ${p}`
    $('quelle').options[$('quelle').selectedIndex].textContent = q.text
  }
  st.quelle = q
  st.vorbereitete = await api.studio('vorbereitete')
  startSeiteZeigen()
  $('vorbereitenBlock').hidden = q.art !== 'vorbereitet'
  if (q.art === 'vorbereitet') { $('quelleMeldung').textContent = ''; st.modelle = st.vorbereitete; modellListeZeigen(); return }
  $('quelleMeldung').textContent = t('lade')
  const r = await api.studio('modelle', q)
  if (!r.ok) { $('quelleMeldung').textContent = `${t('fehler')}: ${fehlerText(r.fehler)}`; return }
  // Keine Info-Datei gefunden: klar sagen, was zu tun ist (Befund 0.8.1, X20 Pro)
  $('quelleMeldung').textContent = r.modelle.length || q.art !== 'funke' ? '' : t('keineInfoDateien')
  st.modelle = r.modelle
  modellListeZeigen()
}

function modellListeZeigen() {
  const ul = $('modellListe')
  ul.textContent = ''
  // «Meine Modelle» (0.18.0): die Modelle der Quelle (z. B. der Funke) und dazu die vorbereiteten
  const liste = [...st.modelle]
  if (!st.quelle || st.quelle.art !== 'vorbereitet') for (const v of st.vorbereitete || []) if (!liste.some((m) => m.vorbereitet && m.kennung === v.kennung && m.lua === v.lua && m.info.funke === v.info.funke)) liste.push(v)
  $('keineModelle').hidden = liste.length > 0
  for (const m of liste) {
    const titel = (m.info && m.info.modell) || m.kennung
    const vb = !m.vorbereitet && passendeVorbereitete(m).some((v) => v.kennung.toLowerCase() === m.kennung.toLowerCase())
    const li = el('li', { onclick: () => modellOeffnen(m) }, [
      m.vorbereitet ? el('span', { class: 'weg', text: '×', title: t('vorbereitetLoeschen'), onclick: (ev) => { ev.stopPropagation(); vorbereitetLoeschen(m) } }) : null,
      el('span', { class: 'zeichen' + (m.vorbereitet ? '' : ' funke'), text: m.vorbereitet ? '○ ' : '● ', title: t(m.vorbereitet ? 'zeichenVorbereitet' : 'zeichenFunke') }),
      el('span', { text: titel }),
      el('span', { class: 'marke-klein', text: ` · ${luaName(m.lua)}${m.vorbereitet ? ' · ' + (st.gruppen[gruppeVon(m.info.fenster)] || {}).name : ''}${m.studioDatei || m.alteStudioDatei ? ' · ' + t('mitStudio') : ''}${m.funkeDatei ? ' · ' + t('mitFunkeAenderung') : ''}${m.bekannt ? '' : ' · ' + t('luaUnbekannt')}${m.altLua ? ' · ⚠ ' + t('altesLua').replace('{alt}', m.altLua) : ''}${m.doppelt ? ' · ⚠ ' + t('doppelt') : ''}${vb ? ' · ' + t('vorbereitungDa') : ''}` }),
    ])
    if (st.m && st.m.kennung === m.kennung && st.m.lua === m.lua) li.classList.add('aktiv')
    ul.appendChild(li)
  }
}

// Vorbereitete Modelle desselben Luas und derselben Displaygruppe (Konzept Abschnitt 5: Zuordnen)
function passendeVorbereitete(m) {
  const g = gruppeVon(m.info && m.info.fenster)
  return st.vorbereitete.filter((v) => v.lua === m.lua && g && gruppeVon(v.info.fenster) === g)
}
async function vorbereitetLoeschen(m) {
  if (!(await window.frage(t('vorbereitetLoeschenFrage'), t('rfLoeschen')))) return
  planVerwerfen(m)
  await api.studio('vorbereitetLoeschen', { gruppe: gruppeVon(m.info.fenster), lua: m.lua, kennung: m.kennung })
  verlaeufe.delete(modellSchluessel(m))
  if (modellSchluessel(st.m) === modellSchluessel(m)) { st.m = null; st.projekt = null; $('editor').hidden = true }
  modelleLaden()
}

async function modellOeffnen(m) {
  if (!m.bekannt) { $('quelleMeldung').textContent = t('luaUnbekanntLang'); return }
  // Erst alles laden, dann Modell und Projekt miteinander wechseln; bis dahin gilt das bisherige Modell
  const nummer = st.oeffnen = (st.oeffnen || 0) + 1
  let r, presets
  do {
    if (!(await speichernJetzt())) return   // bisheriges Modell bleibt offen, sonst ginge die Änderung verloren
    r = await api.studio('projekt', { ...modellZiel(m), info: m.info, spec: m.vorbereitet ? undefined : st.quelle })
    if (nummer !== st.oeffnen) return
    if (!r.ok) { const f = fehlerText(r.fehler); $('quelleMeldung').textContent = f; window.melde(f, 'fehler'); return }
    presets = await api.studio('presets', { lua: m.lua, version: m.vorbereitet ? null : (m.info && m.info.luaVersion) || null })
    if (nummer !== st.oeffnen) return
  } while (speicherPlan)
  st.m = m
  $('fuerAlle').value = 'modell'   // «Für alle Modelle» gilt nur für das Modell, bei dem es gewählt wurde
  if (st.neuAngelegt) verlaeufe.delete(modellSchluessel(m))
  // Ansicht vorwählen, die das Lua auf der Funke zeigt (M6, 21.11.: der User gestaltete die kompakte, die Funke zeigte Vollbild)
  st.projekt = r.projekt
  symboleVerwerfen(st.projekt)   // ab 0.11.0: alte Symbole verwerfen, einmal melden
  ansichtVorwaehlen()
  st.gewaehlt = -1
  st.gewaehltDeko = -1
  st.ansichtenStand = JSON.stringify(r.projekt.ansichten)
  st.presets = presets
  $('editor').hidden = false
  $('modellName').textContent = (m.info && m.info.modell) || m.kennung
  $('modellUnter').textContent = `${luaName(m.lua)} ${(m.info && m.info.luaVersion) || ''} · ${funkeAnzeige(m.info && m.info.funke)}`
  const b = beschreibung()
  $('luaHinweis').textContent = b && b.hinweis ? name(b.hinweis) : ''
  modellListeZeigen()
  allesZeigen()
  verlauf(); verlaufKnoepfe()
  pruefen()
  if (r.neu || r.uebernommen) geaendert(true)
  st.seite = 1
  if (window.nachModellOeffnen) window.nachModellOeffnen(!!r.neu)
  const hinweise = []
  if (r.kaputt || m.kaputt) { m.kaputt = false; hinweise.push(t(r.uebernommen ? 'projektKaputtKopie' : 'projektKaputt')) }
  if (r.uebernommen) hinweise.push(t('dateiUebernommen'))
  if (r.dateiKaputt) hinweise.push(t('dateiKaputt'))
  if (hinweise.length) window.melde(hinweise.join(' '), hinweise.length === 1 && r.uebernommen ? 'hinweis' : 'warnung')
  // Konzept Abschnitt 5: Modell der Funke ohne eigene Gestaltung, Vorbereitung mit derselben Kennung vorhanden -> gleich anbieten
  if (r.neu && !m.vorbereitet) {
    const v = passendeVorbereitete(m).find((x) => x.kennung.toLowerCase() === m.kennung.toLowerCase())
    if (v && (await window.frage(`${t('vorbereitetAngebot')}\n${v.info.modell}`, t('rfUebernehmen')))) await vonVorbereitetKopieren(true, v.kennung)
  }
}

function allesZeigen() {
  vergessen()
  abstandAnzeigen()
  presetsZeigen()
  ansichtenZeigen()
  flaecheZeigen()
  eigenschaftenZeigen()
  grenzenZeigen()
  uebertragenZeigen()
}

// ---------- Anordnung ----------
function ansichtenZeigen() {
  const sel = $('ansicht')
  sel.textContent = ''
  st.projekt.ansichten.forEach((a, i) => sel.appendChild(el('option', { value: i, text: `${aufFunke(a) ? '● ' : ''}${a.breite} × ${a.hoehe}${a.breite === 784 && a.hoehe === 316 ? ' (' + t('kompakt') + ')' : a.hoehe >= 450 ? ' (' + t('vollbild') + ')' : ''}${aufFunke(a) ? ' – ' + t('aufFunke') : ''}` })))
  sel.value = String(st.ansicht)
}

function massstab() {
  const a = ansichtAktuell()
  const breite = $('flaecheRahmen').clientWidth || 800
  return Math.min(1.25, breite / a.breite)
}

function flaecheZeigen() {
  const a = ansichtAktuell()
  const f = $('flaeche')
  f.textContent = ''
  if (!a) return
  const s = massstab()
  f.style.width = a.breite * s + 'px'
  f.style.height = a.hoehe * s + 'px'
  const probleme = anordnungPruefen(a)
  // Vorschau wie im Lua: Hintergrund, Kopfzeile und feste Felder echt gezeichnet (statt schraffiert)
  const stil = luaStil()
  if (stil) LUA_VORSCHAU.design(designHell())
  designWahlZeigen()
  f.style.background = stil ? stil.hintergrund : ''
  if (stil) {
    const g = document.createElementNS(SVG, 'svg')
    g.setAttribute('viewBox', `0 0 ${a.breite} ${a.hoehe}`)
    g.setAttribute('class', 'lua-grund')
    stil.flaeche(g, a, luaKontext(stil, a))
    f.appendChild(g)
  }
  // Seiten, die das Lua ganz selbst zeichnet (Electric: 2 Elektrik, 3 Flüge): nur ansehen, keine Plätze
  const nurAnsehen = !!(stil && stil.seiten && (st.seite || 1) > 1)
  $('flaecheRahmen').classList.toggle('nur-ansehen', nurAnsehen)
  if (nurAnsehen) { anordnungMeldungZeigen([], a); return }
  for (const r of reserviert(a)) {
    const z = el('div', { class: 'reserviert' + (stil ? ' lua' : ''), text: name(r.name), title: name(r.was || r.name) || undefined })
    z.style.left = r.x * s + 'px'; z.style.top = r.y * s + 'px'; z.style.width = r.b * s + 'px'; z.style.height = r.h * s + 'px'
    f.appendChild(z)
  }
  if (kann2()) (a.deko || []).forEach((d, i) => f.appendChild(dekoElement(d, i, a, s)))
  a.plaetze.forEach((p0, i) => {
    // Plätze über der Zählertaste kürzt das Lua (ansicht.lua kurz); die Vorschau zeigt sie gleich
    const p = stil && stil.kurz ? stil.kurz(a, p0) : p0
    const k = el('div', { class: 'kasten' + (i === st.gewaehlt ? ' gewaehlt' : '') + (probleme.has(i) ? ' fehler' : ''), title: probleme.get(i) || '' })
    k.dataset.index = i
    k.style.left = p.x * s + 'px'; k.style.top = p.y * s + 'px'; k.style.width = p.b * s + 'px'; k.style.height = p.h * s + 'px'
    if (stil) { k.classList.add('lua'); k.appendChild(luaPlatz(stil, p === p0 ? p : { ...p0, ...p }, a)) } else {
      k.style.background = rgbHex(p.hintergrund, '#1d2026')
      k.appendChild(vorschau(p))
    }
    const griff = el('div', { class: 'griff' })
    k.appendChild(griff)
    k.addEventListener('pointerdown', (ev) => (window.tauschenStart && !document.body.classList.contains('erweitert') ? window.tauschenStart(ev, i) : ziehenStart(ev, i, ev.target === griff)))
    f.appendChild(k)
  })
  $('platzWeg').disabled = st.gewaehlt < 0 && st.gewaehltDeko < 0
  $('dekoWerkzeuge').hidden = !kann2()
  for (const id of ['dekoText', 'dekoLinie', 'dekoRahmen']) $(id).disabled = (a.deko || []).length >= MAX_DEKO
  $('format2Hinweis').textContent = kann2() ? `${(a.deko || []).length} / ${MAX_DEKO} ${t('schmuckElemente')}` : t('symboleNurFormat2')
  $('zentrieren').disabled = st.gewaehlt < 0
  $('platzNeu').disabled = a.plaetze.length >= MAX_PLAETZE
  anordnungMeldungZeigen([...new Set(probleme.values())], a)
}
function anordnungMeldungZeigen(fehler, a) {
  $('anordnungMeldung').textContent = `${a.plaetze.length} / ${MAX_PLAETZE} ${t('plaetze')}` + (fehler.length ? ` · ${fehler.join(' · ')}` : '')
  $('anordnungMeldung').style.color = fehler.length ? 'var(--fehler)' : ''
  if (typeof meldungAnpassen === 'function') meldungAnpassen(fehler)
}

// Prüfungen des Studios (Format v1, 6.3 und 7): Rand, Mindestgrösse, Überlappung, Kurven
function reserviert(a) {
  const b = beschreibung()
  return LINIE.reserviertVon(b, a.breite, a.hoehe)
}
function ueberlappt(p, q) { return p.x < q.x + q.b && q.x < p.x + p.b && p.y < q.y + q.h && q.y < p.y + p.h }

function anordnungPruefen(a) {
  const m = new Map()
  const res = reserviert(a)
  const f = a.breite / 800
  let kurven = 0
  a.plaetze.forEach((p, i) => {
    const d = p.darstellung || 'zahl'
    const [mb, mh] = mindestVon(d)
    if (p.x < 0 || p.y < 0 || p.x + p.b > a.breite || p.y + p.h > a.hoehe) m.set(i, t('pRand'))
    else if (p.b < Math.round(mb * f) || p.h < Math.round(mh * f)) m.set(i, `${t('pKlein')} (${Math.round(mb * f)} × ${Math.round(mh * f)})`)
    if (d === 'kurve' && ++kurven > 2) m.set(i, t('pKurven'))
    // Darstellungen des Luas (zylinder, tank) höchstens einmal je Ansicht
    if (!MINDEST[d] && a.plaetze.filter((q) => q.darstellung === d).length > 1) m.set(i, `${darstellungName(d)}: ${t('pEinmal')}`)
    if (res.some((r) => ueberlappt(p, r))) m.set(i, t('pReserviert'))
    a.plaetze.forEach((q, j) => {
      if (j <= i) return
      if (p.x < q.x + q.b && q.x < p.x + p.b && p.y < q.y + q.h && q.y < p.y + p.h) { m.set(i, t('pUeberlappung')); m.set(j, t('pUeberlappung')) }
    })
  })
  return m
}

// ---------- Vorschau wie im Lua (lua-vorschau.js) ----------
// Flugphase in der Kopfzeile (Electric Issue #1): ab dieser Version, Beispielphase wie bei einem Modell mit mehreren Phasen.
// PHASE_SCHALTER: Kennung der Einstellung «Flugphase anzeigen» (Kennung kommt aus Electric; null = immer ein)
const PHASE_AB = { electric: '0.10.0' }
const PHASE_SCHALTER = { electric: 'phase' }
function phaseZeigen() {
  const lua = st.m && st.m.lua, ab = PHASE_AB[lua]
  const v = (st.m && st.m.info && st.m.info.luaVersion) || (beschreibung() || {}).luaVersion
  if (!ab || !v || versionKleinerUI(String(v), ab)) return null
  const k = PHASE_SCHALTER[lua], e = st.projekt && st.projekt.einstellungen
  if (k && e && (e[k] === false || e[k] === 0 || e[k] === 'aus')) return null
  return sprache === 'de' ? 'Thermik' : 'Thermal'
}
// Einstellung «Zylinder» der Gas-Luas (zyl_anz 1–5, Werk aus der Beschreibung) für die Säulen der Darstellung «zylinder»
function zylAnzahl() {
  const e = st.projekt && st.projekt.einstellungen, v = e && Number(e.zyl_anz)
  if (v >= 1 && v <= 5) return Math.floor(v)
  const d = ((beschreibung() || {}).einstellungen || []).find((x) => x.s === 'zyl_anz')
  return (d && d.werk) || 2
}
// Design der Vorschau: Einstellung «design» des Luas (Auswahl in der Reihenfolge Wie Funke / Hell / Dunkel; Electric
// 1/2/3, sonst 0/1/2). Bei «Wie Funke» oder ohne Feld gilt der Umschalter Hell/Dunkel der Vorschau.
function designFest() {
  const d = ((beschreibung() || {}).einstellungen || []).find((x) => x.s === 'design')
  if (!d || !Array.isArray(d.auswahl) || d.auswahl.length < 3) return null
  const e = st.projekt && st.projekt.einstellungen
  const v = e && e.design !== undefined ? e.design : d.werk
  const i = d.auswahl.findIndex((x) => x.wert === v)
  return i === 1 ? 'hell' : i === 2 ? 'dunkel' : null
}
function designHell() { const f = designFest(); return f ? f === 'hell' : st.vorschauHell === true }
function designWahlZeigen() {
  const w = $('designWahl'), f = designFest()
  if (!w) return
  w.value = f || (st.vorschauHell ? 'hell' : 'dunkel'); w.disabled = !!f; w.title = f ? t('designFest') : ''
}
// Helligkeit wie im Lua: L = (0,299 R + 0,587 G + 0,114 B) / 255
const helligkeit = (f) => (0.299 * f[0] + 0.587 * f[1] + 0.114 * f[2]) / 255
function luaKontext(stil, a) {
  const T = (stil.texte && (stil.texte[sprache] || stil.texte.en)) || {}
  return { ansicht: a, T, regeln: stil.regeln, seite: st.seite || 1, reserviert: reserviert(a), modell: String((st.m && st.m.info && st.m.info.modell) || 'DEMO').toUpperCase(), phase: phaseZeigen(), zyl: zylAnzahl(), hell: designHell(), zeit: st.testWerte && st.testWerte.zeit,
    symbol: (svg, q, farbe, th, pad) => symbolUndEinheit(svg, q.p, farbe, q.einheit, q.zeit || q.darstellung === 'status', q.titel, th, pad) }
}
// Einheit doppelt? Steht sie schon als eigenes Wort im Titel (z. B. «Akku %», «Strom (A)»), dann nicht am Wert.
// Gleiche Regel wie Electric 0.7.4 (imTitel) und Heli 1.14.3 (einheitImTitel): davor Anfang, Leerzeichen, «(» oder «[»,
// danach Ende, Leerzeichen, «)», «]» oder «%». «A» in «Akku» zählt also nicht.
function einheitImTitel(einheit, titel) {
  if (!einheit || typeof titel !== 'string') return false
  for (let i = titel.indexOf(einheit); i >= 0; i = titel.indexOf(einheit, i + 1)) {
    const v = titel[i - 1], n = titel[i + einheit.length]
    if ((v === undefined || /[\s([]/.test(v)) && (n === undefined || /[\s)\]%]/.test(n))) return true
  }
  return false
}
// Symbol oben links (Format 2 §5, wie ansicht.lua ab Electric 0.7.3); Rückgabe Einzug des Titels und ob die Einheit am Wert steht.
// «fett» (grosse Einheit im Kopf) gibt es ab 0.10.4 nicht mehr: gilt wie «am Wert».
// Ab 0.10.6 («Symbole gleich gross wie der Text»): mit th (Titelhöhe) und pad das Symbol in der grössten Stufe ≤ th
// (sonst 12), auf der Titelzeile zentriert; der Titel behält seine normale Grösse.
function symbolUndEinheit(svg, p, farbe, einheit, zeitOderStatus, titel, th, pad) {
  if (!kann2()) return { ein: 0, amWert: true }
  // Luas auf der Linie: «Einheit im Titel» gilt nur in Format 2 (ansicht.lua berechne); Format 1 zeigt die Einheit immer
  const ls = luaStil()
  if (ls && ls.linie && !format2Wird()) return { ein: 0, amWert: !zeitOderStatus }
  const B = displayBreite(ansichtAktuell().breite)
  const r = Math.round(4 * B / 800)
  let x = r, da = false
  return { ein: da ? x : 0, amWert: !(p.einheitZeigen === false || zeitOderStatus || einheitImTitel(einheit, titel)) }
}
// Werkgrenzen, die mit den Einstellungen dieses Projekts im Lua gelten (Akkuart, Zellenzahl, Wert-Anpassung)
function werkGrenzen() { return PROJEKT.werkGrenzen(beschreibung(), st.projekt.einstellungen, st.projekt.werte) }
// Wert mit Warn- oder Alarmgrenze (wie das Lua: Zustand st vorhanden) -> Balken links bzw. Streifen grün statt Akzent
function ueberwacht(k) {
  if (!k || k === 'leer' || !st.projekt) return null
  const e = st.projekt.grenzen[k], g = PROJEKT.nullAus(beschreibung(), st.projekt.einstellungen, st.projekt.werte, k, PROJEKT.wirksam(e, werkGrenzen()[k]))
  if (g.aus || (g.warnung === false && g.alarm === false)) return null
  const w = wertInfo(k)
  return { warnung: g.warnung, alarm: g.alarm, richtung: (w && w.def && w.def.grenzeRichtung) || (e && e.richtung) || 'unter' }
}
// Zustand wie im Lua: 0 in Ordnung, 1 Warnung, 2 Alarm, null nicht überwacht. Gas Engine meldet «über» schon beim Erreichen
function zustandVon(g, x) {
  if (!g) return null
  const gleich = beschreibung().lua.startsWith('gas')
  const ab = (gw) => gw !== false && (g.richtung === 'unter' ? x < gw : gleich ? x >= gw : x > gw)
  return ab(g.alarm) ? 2 : ab(g.warnung) ? 1 : 0
}
// Werte mit Gas % in Prozent (Electric/Jet: gas_proz, Gas ECU/Carb: gas)
const GAS_WERT = ['lua:gas_proz', 'lua:gas']
// Beispielwerte der Zähler, passend zur Kopfleiste der Vorschau
const ZAEHLER_BEISPIEL = { 'lua:fluege': 8, 'lua:laeufe': 6, 'lua:launches': 5 }
// Angaben eines Platzes für die Vorschau (Beispielwert 62 % des Bereichs)
function platzInfo(p, stil) {
  const w = wertInfo(p.w)
  const def = (w && w.def) || {}
  const bereich = PROJEKT.bereich(p, beschreibung(), st.projekt.einstellungen), lo = bereich.min
  let hi = bereich.max
  if (hi <= lo) hi = lo + 1
  // Beispielwert 62 % des Bereichs; für Vergleichsbilder mit dem Simulator feste Testwerte (nur über die Steuerschnittstelle)
  // Zähler: Beispiel wie im Text der Kopfleiste (Electric/Heli «8 Flüge», Jet «6 Läufe», DLG «# 5»), nicht 62 % des Bereichs
  const zb = ZAEHLER_BEISPIEL[p.w]
  let wert = st.testWerte && typeof st.testWerte[p.w] === 'number' ? st.testWerte[p.w] : (zb !== undefined ? Math.min(hi, Math.max(lo, zb)) : lo + (hi - lo) * 0.62)
  // Einstellung «Gas umkehren» (gas_inv): das Lua rechnet Gas % = 100 − Gas %
  const ein = st.projekt && st.projekt.einstellungen
  if (ein && (ein.gas_inv === true || ein.gas_inv === 1) && GAS_WERT.includes(p.w)) wert = 100 - wert
  // Der Beispielwert liegt im erlaubten Bereich der Grenze, sonst stünde die Vorschau dauernd im Alarm
  const grenze = ueberwacht(p.w), testwert = !!(st.testWerte && typeof st.testWerte[p.w] === 'number')
  let zst = zustandVon(grenze, wert)
  if (zst && !testwert) {
    const gz = [grenze.warnung, grenze.alarm].filter((x) => x !== false)
    const ok = grenze.richtung === 'unter' ? (Math.max(...gz) + hi) / 2 : (lo + Math.min(...gz)) / 2
    if (ok >= lo && ok <= hi && zustandVon(grenze, ok) === 0) { wert = ok; zst = 0 }
  }
  const einheit = (st.projekt.werte[p.w] && st.projekt.werte[p.w].einheit) || einheitAnzeige(def.einheit) || (w && w.sensor && w.sensor.einheit) || (p.w && p.w.startsWith('kanal') ? '%' : '')
  const stellen = (st.projekt.werte[p.w] && st.projekt.werte[p.w].stellen) ?? def.stellen ?? 0
  let zahlText = wert.toFixed(stellen)
  if (stil && stil.zahlKomma && sprache === 'de' && stellen > 0) zahlText = zahlText.replace('.', ',')
  const mmss = (s) => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}` }
  // Helles Design: Farben aus der Studio-Datei nach der Regel der Luas; ein Platz mit eigenem Hintergrund behält sie
  const sf = (f) => (stil && Array.isArray(f) && !Array.isArray(p.hintergrund) && designHell() ? LUA_VORSCHAU.hellFarbe(f, stil.hellText) : f)
  let farbeWert = p.farbe ? rgbHex(sf(p.farbe)) : null
  for (const z of p.stufen || []) if (wert >= z.ab) farbeWert = rgbHex(sf(z.farbe))
  const T = (stil && stil.texte && (stil.texte[sprache] || stil.texte.en)) || {}
  // Zustand als Text: Beispiel ist der zweite Eintrag; ohne Zustände zeichnet das Lua (Linie) den grauen Strich
  const linie = !!(stil && stil.linie)
  const zs = def.zustaende ? (testwert && def.zustaende.find((z) => z.wert === Math.round(wert))) || def.zustaende[1] : null
  let statusText = zs ? name({ de: zs.de, en: zs.en }) : linie ? null : t('status')
  let statusFarbe = zs && zs.farbe ? rgbHex(linie ? sf(zs.farbe) : zs.farbe) : null
  if ((p.w === 'lua:motor' || p.w === 'lua:scharf') && T.scharf && !beschreibung().lua.match(/^g/) && zs && zs.wert === 1) { statusText = T.scharf; statusFarbe = null }
  // Heli: «Drehzahl verloren» ist im Lua ein Alarm
  if (linie && p.w === 'lua:governor' && zs && zs.wert === 6) zst = 2
  return { p, w: p.w, leer: !p.w || p.w === 'leer', ueberwacht: !!grenze, st: zst, zustand: zs ? zs.wert : null,
    vorzeichen: linie && p.w === 'lua:vario' && beschreibung().lua === 'dlg' && wert > 0.05 ? '+' : '',   // DLG: Steigen mit «+»
    farbeWarn: p.farbeWarn ? rgbHex(sf(p.farbeWarn)) : null, farbeAlarm: p.farbeAlarm ? rgbHex(sf(p.farbeAlarm)) : null, darstellung: p.darstellung || 'zahl', titel: p.titel || (stil && stil.titel && stil.titel[p.w] ? name(stil.titel[p.w]) : def.titelLaufend ? name(def.titelLaufend) : (w ? w.text : '—')),
    einheit, zeit: !!def.zeit || !!(stil && stil.linie && p.w === 'lua:flugzeit'), zahlText, zeitText: mmss(wert), anteil: Math.max(0, Math.min(1, (wert - lo) / (hi - lo))),
    farbeWert, hintergrund: p.hintergrund ? rgbHex(p.hintergrund) : null, zusatz: p.zusatz, statusText, statusFarbe }
}
function luaPlatz(stil, p, a) {
  const svg = document.createElementNS(SVG, 'svg')
  svg.setAttribute('viewBox', `0 0 ${p.b} ${p.h}`)
  const hell = designHell(), dunklerGrund = hell && Array.isArray(p.hintergrund) && helligkeit(p.hintergrund) < 0.5
  if (dunklerGrund) LUA_VORSCHAU.design(false)
  try { stil.platz(svg, p.b, p.h, platzInfo(p, stil), luaKontext(stil, a)) } finally { if (dunklerGrund) LUA_VORSCHAU.design(true) }
  return svg
}

// Vorschau eines Kästchens (Annäherung; die genaue Darstellung zeigt die Funke)
function vorschau(p) {
  const w = wertInfo(p.w)
  const def = (w && w.def) || {}
  const { min, max } = PROJEKT.bereich(p, beschreibung(), st.projekt.einstellungen)
  const wert = min + (max - min) * 0.62
  const einheit = (st.projekt.werte[p.w] && st.projekt.werte[p.w].einheit) || einheitAnzeige(def.einheit) || (w && w.sensor && w.sensor.einheit) || (p.w && p.w.startsWith('kanal') ? '%' : '')
  const stellen = (st.projekt.werte[p.w] && st.projekt.werte[p.w].stellen) ?? def.stellen ?? 0
  const titel = p.titel || (def.titelLaufend ? name(def.titelLaufend) : (w ? w.text : '—'))
  const farbe = rgbHex(p.farbe, '#30c060')
  const svg = document.createElementNS(SVG, 'svg')
  svg.setAttribute('viewBox', `0 0 ${p.b} ${p.h}`)
  svg.setAttribute('preserveAspectRatio', 'none')
  const txt = (x, y, s, inhalt, anker = 'middle', fill = '#e8eaee') => {
    const e = document.createElementNS(SVG, 'text')
    e.setAttribute('x', x); e.setAttribute('y', y); e.setAttribute('font-size', s); e.setAttribute('text-anchor', anker); e.setAttribute('fill', fill)
    e.setAttribute('font-family', 'sans-serif')
    e.textContent = inhalt
    svg.appendChild(e)
  }
  const rect = (x, y, b, h, fill) => { const e = document.createElementNS(SVG, 'rect'); e.setAttribute('x', x); e.setAttribute('y', y); e.setAttribute('width', Math.max(0, b)); e.setAttribute('height', Math.max(0, h)); e.setAttribute('fill', fill); svg.appendChild(e) }
  const mmss = (s) => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}` }
  const d = p.darstellung || 'zahl'
  const einheitNeben = kann2() && (p.einheitZeigen === false || einheitImTitel(einheit, titel)) ? '' : einheit
  const zahl = def.zeit ? mmss(wert) : `${wert.toFixed(stellen)}${einheitNeben ? ' ' + einheitNeben : ''}`
  const klein = Math.max(10, Math.min(16, p.h * 0.18))
  // Format 2 §5: Symbol oben links, Titel rückt ein
  let einzug = 6
  if (kann2()) {
    const B = displayBreite(ansichtAktuell().breite)
    const r = Math.round(4 * B / 800)
    let x = r
    if (x > r) einzug = x
  }
  txt(einzug, klein + 2, klein, titel, 'start', '#9aa1ad')
  const anteil = (wert - min) / (max - min || 1)
  if (d === 'zahl' || d === 'status') {
    const inhalt = d === 'status' ? (def.zustaende && def.zustaende[1] ? name({ de: def.zustaende[1].de, en: def.zustaende[1].en }) : t('status')) : zahl
    txt(p.b / 2, p.h * 0.65, Math.min(p.h * 0.42, p.b / Math.max(4, inhalt.length) * 1.6), inhalt, 'middle', d === 'status' && def.zustaende && def.zustaende[1] ? rgbHex(def.zustaende[1].farbe, farbe) : farbe)
  } else if (d === 'ring') {
    const r = Math.min(p.b, p.h - klein) * 0.38, cx = p.b / 2, cy = klein + (p.h - klein) / 2
    const bogen = (a0, a1, f, breite) => {
      const pt = (a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)]
      const [x0, y0] = pt(a0), [x1, y1] = pt(a1)
      const e = document.createElementNS(SVG, 'path')
      e.setAttribute('d', `M ${x0} ${y0} A ${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1} ${y1}`)
      e.setAttribute('stroke', f); e.setAttribute('stroke-width', breite); e.setAttribute('fill', 'none')
      svg.appendChild(e)
    }
    const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25
    bogen(a0, a1, '#343944', r * 0.22)
    bogen(a0, a0 + (a1 - a0) * anteil, farbe, r * 0.22)
    txt(cx, cy + r * 0.15, r * 0.42, zahl)
  } else if (d === 'balken_w') {
    const y = klein + 6, h = p.h - y - 6
    rect(6, y, p.b - 12, h, '#343944'); rect(8, y + 2, Math.max(2, (p.b - 16) * anteil), h - 4, farbe)
    txt(p.b / 2, y + h * 0.7, Math.min(h * 0.7, 22), zahl)
  } else if (d === 'balken_s') {
    const x = p.b * 0.3, b = p.b * 0.4, y = klein + 6, h = p.h - y - 22
    rect(x, y, b, h, '#343944'); rect(x + 2, y + 2 + (h - 4) * (1 - anteil), b - 4, Math.max(2, (h - 4) * anteil), farbe)
    txt(p.b / 2, p.h - 6, 14, zahl)
  } else if (d === 'kurve') {
    const e = document.createElementNS(SVG, 'polyline')
    const pts = []
    for (let i = 0; i <= 30; i++) pts.push(`${6 + (p.b - 12) * i / 30},${p.h - 8 - (p.h - klein - 16) * (0.5 + 0.35 * Math.sin(i / 4))}`)
    e.setAttribute('points', pts.join(' ')); e.setAttribute('stroke', farbe); e.setAttribute('fill', 'none'); e.setAttribute('stroke-width', 2)
    svg.appendChild(e)
    txt(p.b - 6, klein + 2, klein, zahl, 'end')
  }
  return svg
}

// Ziehen und Grösse ändern, mit Raster
function ziehenStart(ev, i, groesse) {
  ev.preventDefault()
  st.gewaehlt = i
  st.gewaehltDeko = -1
  const a = ansichtAktuell()
  const p = a.plaetze[i]
  const s = massstab()
  const start = { x: ev.clientX, y: ev.clientY, px: p.x, py: p.y, pb: p.b, ph: p.h }
  const raster = (v) => Math.round(v / RASTER) * RASTER
  const andere = a.plaetze.filter((_, j) => j !== i).concat(reserviert(a))
  // Fangstellen: Rand, Kanten der Nachbarn, Nachbarkante plus Standardabstand
  const fangX = [0, a.breite], fangY = [0, a.hoehe]
  for (const q of andere) {
    fangX.push(q.x, q.x + q.b, q.x + q.b + ABSTAND, q.x - ABSTAND)
    fangY.push(q.y, q.y + q.h, q.y + q.h + ABSTAND, q.y - ABSTAND)
  }
  const fangen = (werte, kandidaten) => {
    // werte: [Kante, Versatz zur Position]; liefert die beste Position und die Hilfslinie
    let best = null
    for (const [kante, versatz] of werte) for (const k of kandidaten) {
      const d = Math.abs(k - kante)
      if (d <= FANG && (!best || d < best.d)) best = { d, pos: k - versatz, linie: k }
    }
    return best
  }
  const bewegen = (e) => {
    const dx = (e.clientX - start.x) / s, dy = (e.clientY - start.y) / s
    const linien = []
    if (groesse) {
      let r = start.px + start.pb + dx, u = start.py + start.ph + dy
      const fx = fangen([[r, 0]], fangX), fy = fangen([[u, 0]], fangY)
      r = fx ? fx.pos : raster(r); u = fy ? fy.pos : raster(u)
      if (fx) linien.push(['v', fx.linie]); if (fy) linien.push(['h', fy.linie])
      p.b = Math.max(RASTER * 5, Math.min(a.breite - p.x, Math.round(r - p.x)))
      p.h = Math.max(RASTER * 5, Math.min(a.hoehe - p.y, Math.round(u - p.y)))
    } else {
      let x = start.px + dx, y = start.py + dy
      const fx = fangen([[x, 0], [x + p.b, p.b]], fangX), fy = fangen([[y, 0], [y + p.h, p.h]], fangY)
      x = fx ? fx.pos : raster(x); y = fy ? fy.pos : raster(y)
      if (fx) linien.push(['v', fx.linie]); if (fy) linien.push(['h', fy.linie])
      p.x = Math.max(0, Math.min(a.breite - p.b, Math.round(x)))
      p.y = Math.max(0, Math.min(a.hoehe - p.h, Math.round(y)))
    }
    flaecheZeigen()
    hilfslinien(linien)
  }
  const los = () => { window.removeEventListener('pointermove', bewegen); window.removeEventListener('pointerup', los); flaecheZeigen(); eigenschaftenZeigen(); geaendert() }
  window.addEventListener('pointermove', bewegen)
  window.addEventListener('pointerup', los)
  flaecheZeigen()
  eigenschaftenZeigen()
}

function hilfslinien(linien) {
  const s = massstab()
  for (const [art, wert] of linien) {
    const l = el('div', { class: 'hilfslinie ' + art })
    if (art === 'v') { l.style.left = wert * s + 'px' } else { l.style.top = wert * s + 'px' }
    $('flaeche').appendChild(l)
  }
}

// ---------- Ausrichten ----------
// Rückgängig / Wiederholen (0.13.0): Verlauf je Modell, mindestens 50 Schritte. Jeder Aufruf von geaendert() nach einer
// Änderung am Projekt ist ein Schritt (Ziehen ruft es erst beim Loslassen auf); Tippen im selben Feld kurz hintereinander
// zählt als ein Schritt. Der Verlauf bleibt beim Übertragen erhalten.
const VERLAUF_MAX = 100
const verlaeufe = new Map()
const verlaufSchluessel = () => modellSchluessel(st.m)
const projektStand = () => JSON.stringify({ ansichten: st.projekt.ansichten, grenzen: st.projekt.grenzen, werte: st.projekt.werte, einstellungen: st.projekt.einstellungen })
function verlauf() {
  const k = verlaufSchluessel()
  if (!k || !st.projekt) return null
  if (!verlaeufe.has(k)) verlaeufe.set(k, { stand: projektStand(), ansicht: st.ansicht, zurueck: [], vor: [], zeit: 0, art: '' })
  return verlaeufe.get(k)
}
// Art der Änderung für den Tooltip («Rückgängig: Platz verschoben»)
function aenderungsArt(alt, neu) {
  const a = JSON.parse(alt), b = JSON.parse(neu)
  if (JSON.stringify(a.ansichten) === JSON.stringify(b.ansichten)) return JSON.stringify(a.grenzen) !== JSON.stringify(b.grenzen) ? 'v_grenzen' : 'v_einstellungen'
  for (let i = 0; i < b.ansichten.length; i++) {
    const pa = (a.ansichten[i] || {}).plaetze || [], pb = (b.ansichten[i] || {}).plaetze || []
    if (pb.length > pa.length) return 'v_neu'
    if (pb.length < pa.length) return 'v_weg'
    const da = (a.ansichten[i] || {}).deko || [], db = (b.ansichten[i] || {}).deko || []
    if (da.length !== db.length) return 'v_schmuck'
    const anders = pb.map((p, j) => [pa[j], p]).filter(([x, y]) => JSON.stringify(x) !== JSON.stringify(y))
    if (!anders.length) { if (JSON.stringify(da) !== JSON.stringify(db)) return 'v_schmuck'; continue }
    if (anders.length > 1) return 'v_mehrere'
    const [x, y] = anders[0], felder = Object.keys({ ...x, ...y }).filter((f) => JSON.stringify(x[f]) !== JSON.stringify(y[f]))
    if (felder.every((f) => f === 'x' || f === 'y')) return 'v_verschoben'
    if (felder.every((f) => ['x', 'y', 'b', 'h'].includes(f))) return 'v_groesse'
    return 'v_platz'
  }
  return 'v_mehrere'
}
function verlaufMerken() {
  const v = verlauf()
  if (!v) return
  const jetzt = projektStand()
  if (jetzt === v.stand) return
  const art = aenderungsArt(v.stand, jetzt)
  const zusammen = (art === 'v_platz' || art === 'v_grenzen' || art === 'v_einstellungen') && art === v.art && Date.now() - v.zeit < 1500 && v.zurueck.length
  if (!zusammen) { v.zurueck.push({ stand: v.stand, ansicht: v.ansicht, art }); if (v.zurueck.length > VERLAUF_MAX) v.zurueck.shift() }
  v.vor = []; v.stand = jetzt; v.ansicht = st.ansicht; v.zeit = Date.now(); v.art = art
  verlaufKnoepfe()
}
function verlaufSchritt(richtung) {
  const v = verlauf()
  if (!v) return
  const von = richtung < 0 ? v.zurueck : v.vor, nach = richtung < 0 ? v.vor : v.zurueck
  const e = von.pop()
  if (!e) return
  nach.push({ stand: v.stand, ansicht: v.ansicht, art: e.art })
  const d = JSON.parse(e.stand)
  Object.assign(st.projekt, d)
  v.stand = e.stand; v.art = ''; v.zeit = 0
  st.ansicht = Math.min(e.ansicht, st.projekt.ansichten.length - 1)
  st.gewaehlt = -1; st.gewaehltDeko = -1
  ansichtenZeigen(); $('ansicht').value = String(st.ansicht)
  flaecheZeigen(); eigenschaftenZeigen(); grenzenZeigen(); uebertragenZeigen()
  geaendert(true)
  verlaufKnoepfe()
}
function verlaufKnoepfe() {
  const v = verlauf()
  const z = $('rueckgaengig'), w = $('wiederholen')
  const a = v && v.zurueck[v.zurueck.length - 1], b = v && v.vor[v.vor.length - 1]
  z.disabled = !a; w.disabled = !b
  z.title = a ? `${t('rueckgaengig')}: ${t(a.art)}` : t('rueckgaengig')
  w.title = b ? `${t('wiederholen')}: ${t(b.art)}` : t('wiederholen')
}
// Alte Aufrufe (Ausrichten/Anordnen merkten sich vorher den Stand): jetzt übernimmt der Verlauf das
function merken() {}
function vergessen() { if (document.getElementById('wiederholen')) verlaufKnoepfe() }
const rueckgaengig = () => verlaufSchritt(-1)
const wiederholen = () => verlaufSchritt(1)
// Tasten: Cmd/Ctrl+Z, Shift+Cmd/Ctrl+Z, Ctrl+Y; in Textfeldern bleibt das normale Rückgängig des Felds
function textFeldAktiv() { const a = document.activeElement; return a && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && !['checkbox', 'radio', 'button', 'color', 'range'].includes(a.type))) }
function bearbeiten(art) {
  if (textFeldAktiv()) { document.execCommand(art === 'undo' ? 'undo' : 'redo'); return }
  if ($('editor').hidden || $('bereichStudio').hidden) return
  if (art === 'undo') rueckgaengig(); else wiederholen()
}
document.addEventListener('keydown', (e) => {
  if (!(e.metaKey || e.ctrlKey) || e.altKey) return
  const k = e.key.toLowerCase()
  const art = k === 'z' ? (e.shiftKey ? 'redo' : 'undo') : (k === 'y' && !e.metaKey ? 'redo' : null)
  if (!art || textFeldAktiv()) return
  e.preventDefault(); bearbeiten(art)
})
if (api.beiBearbeiten) api.beiBearbeiten(bearbeiten)

// Automatisch anordnen (0.4.0): Zerlegung in Zeilen und Spalten, gleiche Abstände G, Fläche füllen; Rechnung im Hauptprozess
// (src/studio/anordnen.js). Standardabstand: 8 px im Vollbild, sonst 5 px. Schmuck bleibt, wo er ist.
const VOLLBILD = [[800, 480], [640, 360], [480, 320], [480, 272]]
function abstandStandard(a) {
  // Luas auf der Linie: Abstand gp der Linie (800 × 480: 6, 784 × 316: 5)
  const s = luaStil()
  if (a && s && s.linie && window.LINIE) return LINIE.layout(a.breite, a.hoehe).gp
  return a && VOLLBILD.some(([b, h]) => b === a.breite && h === a.hoehe) ? 8 : 5
}
function abstandAnzeigen() {
  const o = $('abstandG').querySelector('option[value=auto]')
  if (o) o.textContent = t('abstandAuto').replace('{g}', st.projekt ? abstandStandard(ansichtAktuell()) : '5/8')
}
async function anordnenStart() {
  const a = ansichtAktuell()
  const meldung = (text, fehler) => { $('anordnungMeldung').textContent = text; $('anordnungMeldung').style.color = fehler ? 'var(--fehler)' : '' }
  const art = $('anordnenArt').value
  const G = $('abstandG').value === 'auto' ? abstandStandard(a) : Number($('abstandG').value)
  const f = a.breite / 800
  const mindest = Object.fromEntries(Object.entries({ ...MINDEST, ...Object.fromEntries(Object.keys((beschreibung() || {}).darstellungenExtra || {}).filter((d) => !d.startsWith('_')).map((d) => [d, mindestVon(d)])) }).map(([k, [b, h]]) => [k, [Math.round(b * f), Math.round(h * f)]]))
  const ansicht = { breite: a.breite, hoehe: a.hoehe, plaetze: a.plaetze.map((p) => ({ x: p.x, y: p.y, b: p.b, h: p.h, darstellung: p.darstellung || 'zahl' })) }
  const r = await api.studio('anordnen', { ansicht, reserviert: reserviert(a).map((x) => ({ x: x.x, y: x.y, b: x.b, h: x.h })), G, art, mindest })
  if (!r.ok) {
    const m = r.mindest || [0, 0]
    if (r.index !== undefined) { st.gewaehlt = r.index; st.gewaehltDeko = -1; flaecheZeigen(); eigenschaftenZeigen() }
    meldung(t('anordnen_' + r.grund).replace('{n}', (r.index || 0) + 1).replace('{m}', (r.index2 || 0) + 1).replace('{mb}', m[0]).replace('{mh}', m[1]), true)
    return
  }
  merken()
  r.plaetze.forEach((q, i) => Object.assign(a.plaetze[i], { x: q.x, y: q.y, b: q.b, h: q.h }))
  flaecheZeigen(); eigenschaftenZeigen(); geaendert()
  const name = $('anordnenArt').selectedOptions[0].textContent
  const g = r.abstand !== undefined ? r.abstand : G
  meldung((art === 'verteilen' ? t('anordnenOkVerteilen').replace('{g}', g) : t('anordnenOk').replace('{art}', name).replace('{g}', g)) +
    (r.hinweise.includes('abstandKleiner') ? ' ' + t('anordnenAbstandKleiner').replace('{g}', g).replace('{G}', G) : '') +
    (r.hinweise.includes('festeSpalte') ? ' ' + t('anordnenFesteSpalte') : ''))
}

// Gewähltes Kästchen waagrecht in den freien Bereich seiner Zeile setzen (zwischen den Nachbarn bzw. dem Rand)
function zentrieren() {
  const a = ansichtAktuell()
  const p = a.plaetze[st.gewaehlt]
  if (!p) return
  merken()
  const nachbarn = a.plaetze.concat(reserviert(a)).filter((q) => q !== p && q.y < p.y + p.h && q.y + q.h > p.y)
  const links = Math.max(0, ...nachbarn.filter((q) => q.x + q.b <= p.x + p.b / 2).map((q) => q.x + q.b))
  const rechts = Math.min(a.breite, ...nachbarn.filter((q) => q.x >= p.x + p.b / 2).map((q) => q.x))
  p.x = Math.round(links + (rechts - links - p.b) / 2)
  flaecheZeigen(); eigenschaftenZeigen(); geaendert()
}

function platzNeu() {
  const a = ansichtAktuell()
  if (a.plaetze.length >= MAX_PLAETZE) return
  const f = a.breite / 800
  const b = Math.round(160 * f / RASTER) * RASTER, h = Math.round(80 * f / RASTER) * RASTER
  // freie Stelle suchen
  let platz = null
  suche: for (let y = 0; y + h <= a.hoehe; y += RASTER * 2) {
    for (let x = 0; x + b <= a.breite; x += RASTER * 2) {
      const k = { x, y, b, h }
      if (!a.plaetze.some((q) => ueberlappt(k, q)) && !reserviert(a).some((r) => ueberlappt(k, r))) { platz = { x, y }; break suche }
    }
  }
  if (!platz) { $('anordnungMeldung').textContent = t('keinPlatz'); $('anordnungMeldung').style.color = 'var(--fehler)'; return }
  const erster = werteListe()[0]
  a.plaetze.push({ x: platz.x, y: platz.y, b, h, w: erster ? erster.k : 'leer', darstellung: 'zahl' })
  st.gewaehlt = a.plaetze.length - 1
  flaecheZeigen(); eigenschaftenZeigen(); geaendert()
}

function platzWeg() {
  const a = ansichtAktuell()
  if (st.gewaehltDeko >= 0) { a.deko.splice(st.gewaehltDeko, 1); if (!a.deko.length) delete a.deko; st.gewaehltDeko = -1; flaecheZeigen(); eigenschaftenZeigen(); geaendert(); return }
  if (st.gewaehlt < 0) return
  a.plaetze.splice(st.gewaehlt, 1)
  st.gewaehlt = -1
  flaecheZeigen(); eigenschaftenZeigen(); geaendert()
}

// Eigenschaften des gewählten Kästchens
function eigenschaftenZeigen() {
  if (window.werteListeZeigen && !document.body.classList.contains('erweitert')) return window.werteListeZeigen()
  const box = $('eigenschaften')
  box.textContent = ''
  const a = ansichtAktuell()
  if (a && st.gewaehltDeko >= 0 && a.deko && a.deko[st.gewaehltDeko]) { dekoEigenschaften(box, a, a.deko[st.gewaehltDeko]); return }
  const p = a && a.plaetze[st.gewaehlt]
  if (!p) { box.appendChild(el('p', { class: 'leise klein', text: t('platzWaehlen') })); return }
  const neu = () => { flaecheZeigen(); geaendert() }
  const feld = (beschriftung, eingabe) => { feldKennung(beschriftung, eingabe); box.appendChild(el('label', { text: beschriftung, for: eingabe.id || undefined })); box.appendChild(eingabe) }

  const wSel = el('select', { onchange: (e) => { p.w = e.target.value; if (!erlaubteDarstellungen(p.w).includes(p.darstellung || 'zahl')) p.darstellung = erlaubteDarstellungen(p.w)[0]; eigenschaftenZeigen(); neu() } })
  for (const w of werteListe()) wSel.appendChild(el('option', { value: w.k, text: w.text, selected: w.k === p.w }))
  feld(t('wert'), wSel)

  const dSel = el('select', { onchange: (e) => { p.darstellung = e.target.value; neu() } })
  for (const d of erlaubteDarstellungen(p.w)) dSel.appendChild(el('option', { value: d, text: darstellungName(d), selected: d === (p.darstellung || 'zahl') }))
  feld(t('darstellung'), dSel)

  const titel = el('input', { type: 'text', value: p.titel || '', placeholder: (wertInfo(p.w) || {}).text || '', oninput: (e) => {
    let v = e.target.value
    while (bytes(v) > 24) v = v.slice(0, -1)
    if (v !== e.target.value) e.target.value = v
    if (v) p.titel = v; else delete p.titel
    neu()
  } })
  feld(t('titel'), titel)

  // Format 2: Einheit (Symbole entfallen ab 0.11.0)
  if (kann2()) {
    const eSel = el('select', { onchange: (e) => { if (e.target.value === 'true') delete p.einheitZeigen; else p.einheitZeigen = false; neu() } })
    const jetzt = p.einheitZeigen === false ? 'false' : 'true'   // altes «fett» gilt wie «am Wert»
    for (const [v, k] of [['true', 'einheitNeben'], ['false', 'einheitKeine']]) eSel.appendChild(el('option', { value: v, text: t(k), selected: v === jetzt }))
    feld(t('einheit'), eSel)
  }

  const zahlFeld = (k, ph) => el('input', { type: 'number', value: p[k] ?? '', placeholder: ph, oninput: (e) => { if (e.target.value === '') delete p[k]; else p[k] = Number(e.target.value); neu() } })
  const skala = PROJEKT.skala(beschreibung(), st.projekt.einstellungen, p.w)
  box.appendChild(el('label', { text: t('bereich') }))
  box.appendChild(el('div', { class: 'paar' }, [zahlFeld('min', String(skala.min)), zahlFeld('max', String(skala.max))]))

  const farbe = (k, ersatz) => el('input', { type: 'color', value: rgbHex(p[k], ersatz), onchange: (e) => { p[k] = hexRgb(e.target.value); neu() } })
  const zurueck = (k) => el('button', { class: 'neben klein', text: '↺', title: t('standardFarbe'), onclick: () => { delete p[k]; eigenschaftenZeigen(); neu() } })
  box.appendChild(el('label', { text: t('farben') }))
  box.appendChild(el('div', { class: 'paar' }, [farbe('farbe', '#30c060'), zurueck('farbe'), farbe('farbeWarn', '#ffa000'), zurueck('farbeWarn'), farbe('farbeAlarm', '#e62828'), zurueck('farbeAlarm')]))
  box.appendChild(el('div', { class: 'paar' }, [el('span', { class: 'leise klein', text: `${t('normal')} · ${t('warnung')} · ${t('alarm')}` })]))
  box.appendChild(el('label', { text: t('hintergrund') }))
  box.appendChild(el('div', { class: 'paar' }, [farbe('hintergrund', '#1d2026'), zurueck('hintergrund')]))

  const zSel = el('select', { onchange: (e) => { if (e.target.value === 'keine') delete p.zusatz; else p.zusatz = e.target.value; neu() } })
  for (const z of ['keine', 'min', 'max', 'mittel']) zSel.appendChild(el('option', { value: z, text: t('z_' + z), selected: z === (p.zusatz || 'keine') }))
  feld(t('zusatz'), zSel)

  if ((p.darstellung || 'zahl') === 'kurve') feld(t('kurveS'), el('input', { type: 'number', min: 30, max: 600, value: p.kurveS || 120, oninput: (e) => { p.kurveS = Math.max(30, Math.min(600, Math.round(Number(e.target.value) || 120))); geaendert() } }))

  // Farbstufen (höchstens 3, aufsteigend)
  box.appendChild(el('label', { text: t('stufen') }))
  const stufen = p.stufen || []
  stufen.forEach((s, n) => {
    box.appendChild(el('div', { class: 'paar' }, [
      el('input', { type: 'number', value: s.ab, oninput: (e) => { if (e.target.value === '') return; s.ab = Number(e.target.value); stufen.sort((x, y) => x.ab - y.ab); neu() } }),
      el('input', { type: 'color', value: rgbHex(s.farbe, '#ffff00'), onchange: (e) => { s.farbe = hexRgb(e.target.value); neu() } }),
      el('button', { class: 'neben klein', text: '×', onclick: () => { stufen.splice(n, 1); if (!stufen.length) delete p.stufen; eigenschaftenZeigen(); neu() } }),
    ]))
  })
  if (stufen.length < 3) box.appendChild(el('button', { class: 'neben klein', text: t('stufeNeu'), onclick: () => { p.stufen = stufen; stufen.push({ ab: Math.round((p.max ?? skala.max) * 0.5), farbe: [255, 255, 0] }); eigenschaftenZeigen(); neu() } }))

  box.appendChild(el('p', { class: 'leise klein', text: `x ${p.x} · y ${p.y} · ${p.b} × ${p.h} px` }))
}

// ---------- Grenzwerte, Wert-Anpassung, Einstellungen ----------
function benutzteWerte() {
  const s = new Set()
  for (const a of st.projekt.ansichten) for (const p of a.plaetze) if (p.w && p.w !== 'leer') s.add(p.w)
  for (const w of (beschreibung().werte || [])) if (w.grenzeRichtung) s.add(`lua:${w.s}`)
  for (const k of Object.keys(st.projekt.grenzen)) s.add(k)
  return [...s]
}

// Warnband über der Grenzen-Tabelle: welche Alarme bei Motor aus schweigen; Hinweis, wenn das Lua es (noch) nicht kennt
function motorAusBand(mitMotor, zeilen, alleHaken) {
  const band = $('motorAusBand')
  const frei = zeilen.filter((z) => !z.gesperrt)
  if (alleHaken) {
    const an = frei.filter((z) => z.an).length
    alleHaken.checked = frei.length > 0 && an === frei.length
    alleHaken.indeterminate = an > 0 && an < frei.length
    alleHaken.disabled = !frei.length
  }
  const stumm = zeilen.filter((z) => z.stumm)
  if (!mitMotor || !stumm.length) { band.hidden = true; band.textContent = ''; return }
  const info = st.m && st.m.info
  const b = beschreibung()
  const kenntNicht = !b.beiMotorAus || (info && !info.vorbereitet && info.beiMotorAus !== true)
  band.textContent = ''
  band.appendChild(el('strong', { text: '⚠ ' + t('motorAusBand') }))
  band.appendChild(el('span', { text: ' ' + stumm.map((z) => z.text).join(', ') }))
  if (kenntNicht) band.appendChild(el('div', { class: 'klein', text: t('motorAusLuaKenntNicht') }))
  band.hidden = false
}

function grenzTabelleZeigen() {
  const b = beschreibung()
  const tab = $('tabGrenzen')
  tab.textContent = ''
  // «auch bei Motor aus» (Format 2 §3.5): Spalte nur, wenn das Lua es kennt oder das Projekt schon ein false hat
  const immer = new Set((b.werte || []).filter((w) => w && w.immerAlarm).map((w) => `lua:${w.s}`))
  const mitMotor = !!b.beiMotorAus || Object.entries(st.projekt.grenzen).some(([k, g]) => g && g.beiMotorAus === false && !immer.has(k))
  const kopf = el('tr', {}, ['wert', 'richtung', 'warnung', 'alarm', 'ansage', 'vibration', 'aus'].map((k) => el('th', { text: t('g_' + k) })))
  const motorZeilen = []
  let alleHaken = null
  const alleWerk = werkGrenzen()
  if (mitMotor) {
    alleHaken = el('input', { type: 'checkbox', title: t('motorAusAlle'), onchange: (e) => {
      for (const z of motorZeilen) if (!z.gesperrt && z.an !== e.target.checked) z.setze('beiMotorAus', e.target.checked ? undefined : false)
      grenzenZeigen()
    } })
    kopf.appendChild(el('th', { title: t('motorAusErklaerung') }, [el('span', { text: t('g_beiMotorAus') }), el('label', { class: 'alle' }, [alleHaken, el('span', { text: t('alle') })])]))
  }
  tab.appendChild(kopf)
  for (const k of benutzteWerte()) {
    const w = wertInfo(k)
    if (w && w.def && !w.def.grenzeRichtung && !st.projekt.grenzen[k]) continue
    if (w && w.def && Array.isArray(w.def.darstellungen) && w.def.darstellungen.length === 1 && w.def.darstellungen[0] === 'status') continue
    const g = st.projekt.grenzen[k] || {}
    const werk = alleWerk[k] || {}
    const gilt = PROJEKT.wirksam(g, werk)
    // Nur speichern, was der User selbst setzt; alles andere nimmt das Lua ab Werk (projekt.js)
    const setze = (f, v) => {
      const neu = { ...(st.projekt.grenzen[k] || {}) }
      if (v === undefined) delete neu[f]; else neu[f] = v
      // Alle Stufen leer: Das Lua nimmt die Werkgrenze, ganz aus nur mit «Aus» (Format v1 §6.5)
      if (!PROJEKT.STUFEN.some((x) => typeof neu[x] === 'number' || (neu[x] !== false && typeof werk[x] === 'number'))) for (const x of PROJEKT.STUFEN) delete neu[x]
      if (Object.keys(neu).length) st.projekt.grenzen[k] = neu; else delete st.projekt.grenzen[k]
      geaendert()
    }
    const standardRichtung = (w && w.def && w.def.grenzeRichtung) || ''
    const rSel = el('select', { onchange: (e) => setze('richtung', e.target.value || undefined) })
    rSel.appendChild(el('option', { value: '', text: standardRichtung ? `${t('r_' + standardRichtung)} (${t('standard')})` : '—' }))
    // Lua-Werte mit Standardrichtung: nur diese Richtung (Format 6.5, sonst setzt die Funke die Werkgrenze ein)
    for (const r of standardRichtung ? [] : ['unter', 'ueber']) rSel.appendChild(el('option', { value: r, text: t('r_' + r), selected: g.richtung === r }))
    const nur = PROJEKT.nurStufe(b.lua, k), hoechst = PROJEKT.hoechst(b, st.projekt.einstellungen, st.projekt.werte, k)
    const felder = {}
    const auffrischen = () => {
      const w2 = PROJEKT.wirksam(st.projekt.grenzen[k], werk)
      for (const [f, i] of Object.entries(felder)) {
        const eigen = typeof (st.projekt.grenzen[k] || {})[f] === 'number', da = !w2.aus && w2[f] !== false
        if (i !== document.activeElement) i.value = da ? w2[f] : ''
        i.placeholder = da ? `${t('werk')} ${w2[f]}` : t('aus')
        const zuHoch = eigen && hoechst !== null && Math.abs(w2[f]) > Math.abs(hoechst)
        const zuTief = eigen && da && PROJEKT.istNull(b, st.projekt.einstellungen, st.projekt.werte, k, w2[f])
        i.style.color = zuHoch || zuTief ? 'var(--fehler)' : ''
        i.title = zuTief ? t('fGrenzeNull') : zuHoch ? t('fHoechst').replace('{max}', hoechst) : da && !eigen ? `${t('werk')} ${w2[f]}` : ''
      }
    }
    const zahl = (f) => {
      // Stufe, die das Lua nicht kennt (z. B. Gas Engine «Restzeit»: nur Alarm)
      if (nur && nur !== f) return el('input', { type: 'number', disabled: true, placeholder: '—', title: t('stufeNichtImLua') })
      felder[f] = el('input', { type: 'number', step: 'any', disabled: gilt.aus, oninput: (e) => { setze(f, e.target.value === '' ? false : Number(e.target.value)); auffrischen() } })
      return felder[f]
    }
    // Ohne eingestellte Stufe gibt es keinen Alarm: Haken sperren, sonst entstünde ein Eintrag ohne Stufen
    const keinAlarm = gilt.aus || PROJEKT.STUFEN.every((f) => gilt[f] === false)
    // ohne Alarm gesperrt; ein schon gesetztes false bleibt zum Zurücksetzen bedienbar
    const hakenGesperrt = (f) => keinAlarm && g[f] !== false
    const haken = (f) => el('input', { type: 'checkbox', checked: gilt[f], disabled: hakenGesperrt(f), title: hakenGesperrt(f) ? t('keinAlarmEingestellt') : undefined, onchange: (e) => setze(f, e.target.checked === (werk[f] !== false) ? undefined : e.target.checked) })
    const ausHaken = el('input', { type: 'checkbox', checked: gilt.aus, title: t('alarmAus'), onchange: (e) => { const eigen = PROJEKT.STUFEN.some((x) => typeof g[x] === 'number'); setze('aus', e.target.checked ? (werk.aus && !eigen ? undefined : true) : werk.aus ? false : undefined); grenzTabelleZeigen() } })
    const wertHinweis = w && w.def && w.def.hinweis ? name(w.def.hinweis) : null
    const zellen = [el('td', { text: (w ? w.text : k) + (wertHinweis ? ' ⓘ' : ''), title: wertHinweis || undefined }), el('td', {}, [rSel]), el('td', {}, [zahl('warnung')]), el('td', {}, [zahl('alarm')]), el('td', {}, [haken('ansage')]), el('td', {}, [haken('vibration')]), el('td', {}, [ausHaken])]
    let stumm = false
    if (mitMotor) {
      // Abschaltgründe (immerAlarm) kommen immer, dort gibt es keinen Haken
      if (w && w.def && w.def.immerAlarm) zellen.push(el('td', { class: 'leise', text: '—', title: t('motorAusImmer') }))
      else {
        stumm = g.beiMotorAus === false && !keinAlarm
        // Haken nur, wo ein Alarm eingestellt ist; ein schon gesetztes false bleibt zum Zurücksetzen bedienbar
        const gesperrt = keinAlarm && g.beiMotorAus !== false
        motorZeilen.push({ setze, gesperrt, an: g.beiMotorAus !== false, text: w ? w.text : k, stumm })
        zellen.push(el('td', { class: stumm ? 'motor-aus-stumm' : undefined }, [el('input', { type: 'checkbox', checked: g.beiMotorAus !== false, disabled: gesperrt, title: gesperrt ? t('keinAlarmEingestellt') : stumm ? t('motorAusZeile') : t('motorAusErklaerung'), onchange: (e) => { setze('beiMotorAus', e.target.checked ? undefined : false); grenzenZeigen() } })]))
      }
    }
    tab.appendChild(el('tr', { class: stumm ? 'motor-aus-stumm' : undefined, 'data-k': k }, zellen))
    auffrischen()
  }
  motorAusBand(mitMotor, motorZeilen, alleHaken)
}

function grenzenZeigen() {
  const b = beschreibung()
  grenzTabelleZeigen()

  // Wert-Anpassung (6.4) für benutzte Sensoren und Lua-Werte
  const tw = $('tabWerte')
  tw.textContent = ''
  tw.appendChild(el('tr', {}, ['wert', 'faktor', 'versatz', 'einheit', 'stellen'].map((k) => el('th', { text: t('a_' + k) }))))
  for (const k of benutzteWerte().filter((x) => !x.startsWith('kanal'))) {
    const w = wertInfo(k)
    const a = st.projekt.werte[k] || {}
    const setze = (f, v) => {
      const neu = { ...(st.projekt.werte[k] || {}) }
      if (v === undefined || v === '' || (typeof v === 'number' && !Number.isFinite(v))) delete neu[f]; else neu[f] = v
      if (Object.keys(neu).length) st.projekt.werte[k] = neu; else delete st.projekt.werte[k]
      grenzTabelleZeigen(); flaecheZeigen(); geaendert()
    }
    // Letzter gültiger Faktor: gilt weiter, wenn die Eingabe abgelehnt wird (auch wenn das Feld dazwischen leer war), und
    // steht nach der Eingabe wieder im Feld
    let gut = a.faktor
    const zahl = (f, ph, opt = {}) => el('input', { type: 'number', step: 'any', value: a[f] ?? '', placeholder: ph, ...opt, onchange: (e) => {
      if (f !== 'faktor') return
      if (e.target.style.color || e.target.validity.badInput) { e.target.value = gut ?? ''; e.target.style.color = ''; e.target.title = ''; if ((st.projekt.werte[k] || {}).faktor !== gut) setze(f, gut) }
      else gut = (st.projekt.werte[k] || {}).faktor
    }, oninput: (e) => {
      let v = e.target.value === '' ? undefined : Number(e.target.value)
      if (f === 'faktor' && e.target.validity.badInput) return   // angefangene Eingabe, z. B. «-»
      const gesperrt = f === 'faktor' && PROJEKT.faktorGesperrt(b, k, v)
      if (f === 'faktor' && v !== undefined && (gesperrt || Math.abs(v) < 0.0001 || Math.abs(v) > 10000) && (st.projekt.werte[k] || {}).faktor !== gut) setze(f, gut)
      if (f === 'faktor' && v !== undefined && (Math.abs(v) < 0.0001 || Math.abs(v) > 10000)) { e.target.style.color = 'var(--fehler)'; return }
      e.target.style.color = gesperrt ? 'var(--fehler)' : ''
      e.target.title = gesperrt ? t('fFaktorNegativ') : ''
      if (gesperrt) { window.melde(`${w ? w.text : k}: ${t('fFaktorNegativ')}`, 'fehler'); return }
      if (f === 'stellen' && v !== undefined) v = Math.max(0, Math.min(3, Math.round(v)))
      if (f === 'faktor' && v !== undefined) gut = v
      setze(f, v)
    } })
    const einheit = el('input', { type: 'text', value: a.einheit || '', placeholder: einheitAnzeige(w && w.def && w.def.einheit) || (w && w.sensor && w.sensor.einheit) || '', oninput: (e) => {
      let v = e.target.value; while (bytes(v) > 8) v = v.slice(0, -1); if (v !== e.target.value) e.target.value = v; setze('einheit', v || undefined)
    } })
    tw.appendChild(el('tr', {}, [el('td', { text: w ? w.text : k }), el('td', {}, [zahl('faktor', '1')]), el('td', {}, [zahl('versatz', '0')]), el('td', {}, [einheit]), el('td', {}, [zahl('stellen', String((w && w.def && w.def.stellen) ?? 0), { min: 0, max: 3 })])]))
  }

  // Einstellungen des Luas
  const te = $('tabEinstellungen')
  te.textContent = ''
  for (const e of b.einstellungen || []) {
    const v = st.projekt.einstellungen[e.s] ?? e.werk
    let eingabe
    // Akkuart, Zellenzahl und Vibration ändern auch die Werkgrenzen, Akkuart und «Zellenbalken leer/voll» den Balkenbereich
    const setze = (x) => { st.projekt.einstellungen[e.s] = x; grenzTabelleZeigen(); if (e.art === 'w' || e.s === 'z_leer' || e.s === 'z_voll') eigenschaftenZeigen(); geaendert() }
    if (e.art === 'b') eingabe = el('input', { type: 'checkbox', checked: !!v, onchange: (x) => setze(x.target.checked) })
    else if (e.art === 'w') {
      eingabe = el('select', { onchange: (x) => setze(Number(x.target.value)) })
      for (const o of e.auswahl || []) eingabe.appendChild(el('option', { value: o.wert, text: o.name ? name(o.name) : name({ de: o.de, en: o.en }), selected: o.wert === v }))
    } else if (e.art === 't') eingabe = el('input', { type: 'text', value: v ?? '', maxlength: e.max || 12, oninput: (x) => setze(x.target.value) })
    else {
      // Leer = Werkwert; mehr Stellen, als das Lua kennt, runden (sonst verwirft es den Wert)
      const rund = (x) => Number(x.toFixed(e.stellen || 0))
      eingabe = el('input', { type: 'number', value: v, min: e.min, max: e.max, step: e.stellen ? 10 ** -e.stellen : 1, placeholder: `${t('werk')} ${e.werk}`, onchange: (x) => { if (x.target.value !== '' && !x.target.style.color) x.target.value = st.projekt.einstellungen[e.s] }, oninput: (x) => {
        const n = x.target.value === '' ? (x.target.validity.badInput ? NaN : e.werk) : rund(Number(x.target.value))
        const gut = Number.isFinite(n) && n >= e.min && n <= e.max
        x.target.style.color = gut ? '' : 'var(--fehler)'
        if (gut) setze(n)
      } })
    }
    te.appendChild(el('tr', { 'data-s': e.s }, [el('td', { text: name(e.name) }), el('td', {}, [eingabe]), el('td', { class: 'leise', text: e.einheit || '' })]))
  }
  if (window.grenzenGruppen) window.grenzenGruppen()
  vorlagenZeigen()
}

async function vorlagenZeigen() {
  const sel = $('vorlage')
  sel.textContent = ''
  sel.appendChild(el('option', { value: '', text: t('vorlageStandard') }))
  for (const n of await api.studio('vorlagen', st.m.lua)) sel.appendChild(el('option', { value: n, text: n }))
  const vm = $('vonModell')
  vm.textContent = ''
  for (const p of await api.studio('projekte', funkeName())) {
    if (p.lua !== st.m.lua || p.kennung === st.m.kennung) continue
    vm.appendChild(el('option', { value: p.kennung, text: p.kennung }))
  }
  $('vonModellKopieren').disabled = !vm.options.length
  // Zuordnen: Vorbereitung (ohne Funke) für dieses Modell übernehmen, passende Kennung zuerst
  const vv = $('vonVorbereitet')
  vv.textContent = ''
  const liste = st.m.vorbereitet ? [] : passendeVorbereitete(st.m)
  liste.sort((x, y) => (y.kennung.toLowerCase() === st.m.kennung.toLowerCase()) - (x.kennung.toLowerCase() === st.m.kennung.toLowerCase()))
  for (const v of liste) vv.appendChild(el('option', { value: v.kennung, text: `${v.info.modell} (${v.kennung})` }))
  $('vorbereitungZeile').hidden = !liste.length
}

async function vonVorbereitetKopieren(schonGefragt, kennung) {
  const k = kennung || $('vonVorbereitet').value
  const v = st.vorbereitete.find((x) => x.kennung === k && x.lua === st.m.lua)
  if (!v || (schonGefragt !== true && !(await window.frage(t('vorbereitetFrage'), t('rfUebernehmen'))))) return
  const p = await api.studio('projektLesen', { funkeName: v.info.funke, lua: v.lua, kennung: v.kennung })
  if (!p) return
  const { vorbereitetInfo, ...rest } = p
  st.projekt = JSON.parse(JSON.stringify(rest))
  symboleVerwerfen(st.projekt)
  // eigene Sensoren und Grössen des Modells bleiben die der Funke; Ansichten mit fremden Grössen fallen weg
  const fenster = (st.m.info && st.m.info.fenster) || []
  if (fenster.length) st.projekt.ansichten = st.projekt.ansichten.filter((a) => fenster.some((f) => f.breite === a.breite && f.hoehe === a.hoehe))
  st.gewaehlt = -1; st.gewaehltDeko = -1; ansichtVorwaehlen()
  allesZeigen(); geaendert()
}

// ---------- Presets (Format 2 §8) ----------
function presetsZeigen() {
  const sel = $('presetWahl')
  sel.textContent = ''
  for (const p of st.presets) sel.appendChild(el('option', { value: 'p:' + p.s, text: name(p.name) }))
  presetHinweis()
}
function presetHinweis() {
  const p = st.presets.find((x) => 'p:' + x.s === $('presetWahl').value)
  const teile = []
  if (p && p.hinweis) teile.push(name(p.hinweis))
  if (p && p.verworfen && p.verworfen.length) teile.push(`${t('presetVerworfen')}: ${p.verworfen.join(', ')}`)
  $('presetWahl').title = teile.join(' · ')
  $('presetInfo').textContent = teile.join(' · ')
}
async function presetAnwenden(ohneFrage) {
  const v = $('presetWahl').value
  if (!v || (ohneFrage !== true && !(await window.frage(t('presetFrage'), t('rfPreset'))))) return
  const fenster = (st.m.info && st.m.info.fenster) || []
  const r = await api.studio('presetAnwenden', { lua: st.m.lua, version: st.m.vorbereitet ? null : (st.m.info && st.m.info.luaVersion) || null, s: v.slice(2), projekt: st.projekt, fenster })
  if (!r.ok) return
  st.projekt = r.projekt
  st.gewaehlt = -1; st.gewaehltDeko = -1; ansichtVorwaehlen()
  allesZeigen(); geaendert()
}

// ---------- Schmuck (Format 2 §3.4) ----------
function dekoGrenzen(d, a) {
  const B = displayBreite(a.breite)
  if (d.art === 'symbol') { const k = kante(d.px, B); return { x: d.x, y: d.y, b: k, h: k } }
  if (d.art === 'linie') return { x: Math.min(d.x, d.x + d.b), y: Math.min(d.y, d.y + d.h), b: Math.abs(d.b) + 1, h: Math.abs(d.h) + 1 }
  return { x: d.x, y: d.y, b: d.b, h: d.h }
}
function dekoFehler(d, a) {
  const g = dekoGrenzen(d, a)
  if (d.x < 0 || d.y < 0 || d.x >= a.breite || d.y >= a.hoehe || g.x < 0 || g.y < 0 || g.x + g.b > a.breite || g.y + g.h > a.hoehe) return t('pRand')
  if (d.art === 'linie' && d.b === 0 && d.h === 0) return t('dekoLinieLeer')
  if (d.art === 'text' && !d.text) return t('dekoTextLeer')
  return ''
}
function dekoElement(d, i, a, s) {
  const g = dekoGrenzen(d, a)
  const lv = luaStil()
  const farbe = rgbHex(lv && Array.isArray(d.farbe) && designHell() ? LUA_VORSCHAU.hellFarbe(d.farbe, lv.hellText) : d.farbe, '#c8ccd4')
  const fehler = dekoFehler(d, a)
  const e = el('div', { class: `deko ${d.art}${i === st.gewaehltDeko ? ' gewaehlt' : ''}${fehler ? ' fehler' : ''}`, title: fehler || t('deko_' + d.art) })
  e.style.left = g.x * s + 'px'; e.style.top = g.y * s + 'px'; e.style.width = g.b * s + 'px'; e.style.height = g.h * s + 'px'; e.style.color = farbe
  if (d.art === 'text') {
    e.textContent = d.text || ''
    e.style.fontSize = Math.max(8, d.h * 0.75 * s) + 'px'
  } else if (d.art === 'linie') {
    const q = document.createElementNS(SVG, 'svg'); q.setAttribute('viewBox', `0 0 ${g.b} ${g.h}`); q.setAttribute('preserveAspectRatio', 'none')
    const l = document.createElementNS(SVG, 'line')
    l.setAttribute('x1', d.x - g.x + 0.5); l.setAttribute('y1', d.y - g.y + 0.5); l.setAttribute('x2', d.x + d.b - g.x + 0.5); l.setAttribute('y2', d.y + d.h - g.y + 0.5)
    l.setAttribute('stroke', farbe); l.setAttribute('stroke-width', 1); l.setAttribute('vector-effect', 'non-scaling-stroke')
    q.appendChild(l); e.appendChild(q)
  }
  e.addEventListener('pointerdown', (ev) => dekoZiehen(ev, i))
  return e
}
function dekoZiehen(ev, i) {
  ev.preventDefault()
  st.gewaehltDeko = i; st.gewaehlt = -1
  const a = ansichtAktuell()
  const d = a.deko[i]
  const s = massstab()
  const start = { x: ev.clientX, y: ev.clientY, dx: d.x, dy: d.y }
  const bewegen = (e) => {
    const g = dekoGrenzen(d, a)
    const versatzX = d.x - g.x, versatzY = d.y - g.y
    const nx = Math.round((start.dx + (e.clientX - start.x) / s) / RASTER) * RASTER
    const ny = Math.round((start.dy + (e.clientY - start.y) / s) / RASTER) * RASTER
    d.x = Math.max(versatzX, Math.min(a.breite - g.b + versatzX, nx))
    d.y = Math.max(versatzY, Math.min(a.hoehe - g.h + versatzY, ny))
    flaecheZeigen()
  }
  const los = () => { window.removeEventListener('pointermove', bewegen); window.removeEventListener('pointerup', los); flaecheZeigen(); eigenschaftenZeigen(); geaendert() }
  window.addEventListener('pointermove', bewegen)
  window.addEventListener('pointerup', los)
  flaecheZeigen(); eigenschaftenZeigen()
}
function dekoNeu(art) {
  const a = ansichtAktuell()
  a.deko = a.deko || []
  if (a.deko.length >= MAX_DEKO) return
  const f = a.breite / 800
  const x = Math.round(10 * f), y = Math.round(10 * f)
  const d = art === 'text' ? { art, x, y, b: Math.round(160 * f), h: Math.round(24 * f), text: 'Text' }
      : art === 'linie' ? { art, x, y, b: Math.round(120 * f), h: 0 }
        : { art, x, y, b: Math.round(200 * f), h: Math.round(100 * f) }
  a.deko.push(d)
  st.gewaehltDeko = a.deko.length - 1; st.gewaehlt = -1
  flaecheZeigen(); eigenschaftenZeigen(); geaendert()
}
function dekoEigenschaften(box, a, d) {
  const neu = () => { flaecheZeigen(); geaendert() }
  const feld = (beschriftung, eingabe) => { feldKennung(beschriftung, eingabe); box.appendChild(el('label', { text: beschriftung, for: eingabe.id || undefined })); box.appendChild(eingabe) }
  box.appendChild(el('p', { class: 'klein', text: t('deko_' + d.art) }))
  const ganz = (k, min) => el('input', { type: 'number', step: 1, value: d[k], oninput: (e) => {
    const v = Math.round(Number(e.target.value))
    if (e.target.value === '' || !Number.isFinite(v) || (min !== undefined && v < min)) { e.target.style.color = 'var(--fehler)'; return }
    e.target.style.color = ''; d[k] = v; neu()
  } })
  if (d.art === 'text') {
    feld(t('text'), el('input', { type: 'text', value: d.text || '', oninput: (e) => {
      let v = e.target.value
      while (bytes(v) > 24) v = v.slice(0, -1)
      if (v !== e.target.value) e.target.value = v
      d.text = v; neu()
    } }))
  }
  box.appendChild(el('label', { text: 'x · y' }))
  box.appendChild(el('div', { class: 'paar' }, [ganz('x', 0), ganz('y', 0)]))
  if (d.art !== 'symbol') {
    box.appendChild(el('label', { text: d.art === 'linie' ? t('dekoRichtung') : t('dekoGroesse') }))
    box.appendChild(el('div', { class: 'paar' }, [ganz('b', d.art === 'linie' ? undefined : 1), ganz('h', d.art === 'linie' ? undefined : 1)]))
  }
  box.appendChild(el('label', { text: t('farbe') }))
  box.appendChild(el('div', { class: 'paar' }, [
    el('input', { type: 'color', value: rgbHex(d.farbe, '#c8ccd4'), onchange: (e) => { d.farbe = hexRgb(e.target.value); neu() } }),
    el('button', { class: 'neben klein', text: '↺', title: t('standardFarbe'), onclick: () => { delete d.farbe; eigenschaftenZeigen(); neu() } }),
  ]))
  const f = dekoFehler(d, a)
  if (f) { const m = el('p', { class: 'klein', text: f }); m.style.color = 'var(--fehler)'; box.appendChild(m) }
}

async function vorlageLaden() {
  const n = $('vorlage').value
  if (!(await window.frage(t('vorlageFrage'), t('rfUebernehmen')))) return
  if (!n) {
    const vi = st.projekt.vorbereitetInfo
    st.projekt = (await api.studio('projekt', { funkeName: '__neu__', lua: st.m.lua, kennung: '__neu__', info: st.m.info })).projekt
    if (vi) st.projekt.vorbereitetInfo = vi
  }
  else {
    const r = await api.studio('vorlageLaden', { lua: st.m.lua, name: n })
    if (!r.ok) return
    st.projekt = { ...st.projekt, ...r.daten }
    st.projekt.ansichten = (st.projekt.ansichten || []).slice(0, 2)
  }
  st.gewaehlt = -1; st.gewaehltDeko = -1; ansichtVorwaehlen()
  allesZeigen(); geaendert()
}

async function vorlageSpeichern() {
  const n = $('vorlageName').value.trim()
  if (!n) { $('vorlageName').focus(); return }
  const da = (await api.studio('vorlagen', st.m.lua)).find((x) => x.toLowerCase() === n.toLowerCase())
  if (da && !(await window.frage(t('vorlageErsetzen').replace('{name}', da)))) return
  const r = await api.studio('vorlageSpeichern', { lua: st.m.lua, name: n, projekt: st.projekt })
  if (!r.ok) { window.melde(fehlerText(r.fehler), 'fehler'); return }
  $('vorlageName').value = ''
  vorlagenZeigen()
}

async function vonModellKopieren() {
  const k = $('vonModell').value
  if (!k || !(await window.frage(t('kopierenFrage'), t('rfUebernehmen')))) return
  const p = await api.studio('projektLesen', { funkeName: funkeName(), lua: st.m.lua, kennung: k })
  if (!p) return
  const { vorbereitetInfo: _fremd, ...rest } = JSON.parse(JSON.stringify(p))
  st.projekt = { ...rest, vorbereitetInfo: st.projekt.vorbereitetInfo }
  if (!st.projekt.vorbereitetInfo) delete st.projekt.vorbereitetInfo
  st.gewaehlt = -1; st.gewaehltDeko = -1; ansichtVorwaehlen()
  allesZeigen(); geaendert()
}

// ---------- Übertragen ----------
// Ziel beim Übertragen: die Quelle; bei vorbereiteten Modellen ein SD-Laufwerk oder ein Ordner (Export)
function zielSpec() { return st.m && st.m.vorbereitet ? st.exportSpec : st.quelle }
async function exportZieleZeigen() {
  const z = await api.studio('ziele')
  const sel = $('exportZiel')
  const alt = st.exportSpec
  sel.textContent = ''
  st.exportZiele = z.laufwerke.map((w) => ({ art: 'laufwerk', wurzel: w, text: `${t('quelleLaufwerk')} ${w}` }))
  if (alt && alt.art === 'ordner') st.exportZiele.push(alt)
  st.exportZiele.push({ art: 'ordnerWaehlen', text: t('ordnerWaehlen') })
  // Platzhalter zuerst: sonst ist «Ordner wählen …» schon gewählt und ein Klick darauf löst nichts aus (Befund 0.8.1)
  // nur ohne erkanntes Laufwerk; sonst ist wie bisher das erste Laufwerk vorgewählt
  const ohneLaufwerk = !z.laufwerke.length
  if (ohneLaufwerk) sel.appendChild(el('option', { value: '', text: t('zielWaehlen'), selected: !alt }))
  // Vergleich über Art und Pfad, nicht über den Text (der wechselt mit der Sprache)
  st.exportZiele.forEach((q, i) => sel.appendChild(el('option', { value: i, text: q.text, selected: alt && q.art === alt.art && (q.wurzel || q.pfad) === (alt.wurzel || alt.pfad) })))
  st.exportSpec = sel.value === '' ? null : st.exportZiele[Number(sel.value)]
  if (st.exportSpec && st.exportSpec.art === 'ordnerWaehlen') st.exportSpec = null
}
$('exportZiel').addEventListener('change', async (e) => {
  if (e.target.value === '') { st.exportSpec = null; uebertragenZeigen(); return }
  const q = st.exportZiele[Number(e.target.value)]
  if (q.art === 'ordnerWaehlen') {
    const p = await api.studio('ordnerWaehlen')
    st.exportSpec = p ? { art: 'ordner', pfad: p, text: `${t('quelleOrdner')}: ${p}` } : null
    await exportZieleZeigen()
  } else st.exportSpec = q
  uebertragenZeigen()
})

// Notlösung: Studio-Datei als Datei speichern (Speichern-Dialog), danach von Hand auf die SD-Karte kopieren
// Wie NEUE_WAHL in src/studio/studio.js: ab diesen Versionen findet das Lua sein Studio-Layout überall (Menü «Studio layout»)
const NEUE_WAHL = { electric: '0.7.0', heli: '1.14.0', jet: '0.5.0', glider: '0.6.0', gas_ecu: '1.12.0', gas_carb: '0.12.0', dlg: '0.2.0' }
function versionKleinerUI(a, b) {
  const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number)
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0)
  return false
}
// Kennung aus dem Modellnamen wie im Lua (Format v1 §2.1): jedes Byte ausser A–Z, a–z, 0–9 wird «_», höchstens 32 Byte
function kennungVon(name) {
  const k = Array.from(new TextEncoder().encode(String(name || '')), (b) => (/[A-Za-z0-9]/.test(String.fromCharCode(b)) && b < 128 ? String.fromCharCode(b) : '_')).join('').slice(0, 32)
  return k || 'modell'
}
// Vorbereitete Modelle mit Darstellungen des Luas (z. B. Zylinder/Tank): Version auf der Funke unbekannt, darum warnen
async function extraWarnungOk() {
  if (!st.m || !st.m.vorbereitet) return true
  const b = beschreibung() || {}
  const ex = Object.keys(b.darstellungenExtra || {}).filter((d) => !d.startsWith('_'))
  const benutzt = [...new Set(st.projekt.ansichten.flatMap((a) => a.plaetze.map((p) => p.darstellung)).filter((d) => ex.includes(d)))]
  if (!benutzt.length) return true
  return window.frage(t('extraWarnung').replace('{was}', benutzt.map(darstellungName).join(', ')).replace('{lua}', luaName(st.m.lua)).replace('{version}', b.luaVersion || t('neueVersion')))
}
// Neuere Lua-Version da, mit der die Grenzen der Akkuart folgen ('' = nichts zu melden)
function luaNeuerSatz() {
  const v = st.m && !st.m.vorbereitet && st.m.info && st.m.info.luaVersion, b = beschreibung()
  return v && b && PROJEKT.ohneArt(b.lua, String(v)) ? t('luaNeuer').replace('{lua}', luaName(b.lua)).replace('{v}', v).replace('{ab}', b.luaVersion) : ''
}
// Version auf der Funke unbekannt (ohne Funke vorbereitet, alte Info-Datei): Studio und Lua müssen zusammenpassen
function versionHinweis() {
  if (!st.m || (!st.m.vorbereitet && st.m.info && st.m.info.luaVersion)) return
  const b = beschreibung() || {}
  $('schritte').appendChild(el('li', { class: 'warn', text: t('versionUnbekannt').replace('{lua}', luaName(st.m.lua)).replace('{ab}', b.luaVersion || t('neueVersion')) }))
}
// pfad: nur über die Steuerschnittstelle (ohne Dialog); beim Klick kommt hier das Ereignis an
async function exportDatei(pfad) {
  if (!st.m || !st.projekt) return
  if (typeof pfad !== 'string') pfad = undefined
  if (!(await extraWarnungOk())) return
  const r = await api.studio('exportDatei', { lua: st.m.lua, kennung: zielKennung(), projekt: st.projekt, meta: meta(), pfad })
  if (r.abgebrochen) return
  $('schritte').textContent = ''
  if (!r.ok) { const f = `${t('fehler')}: ${fehlerText(String(r.fehler).startsWith('pruefen|') ? r.fehler : 'u_' + r.fehler)}`; $('schritte').appendChild(el('li', { class: 'fehler', text: f })); window.melde(f, 'fehler'); return }
  window.melde(t('gespeichertDatei'), 'hinweis')
  versionHinweis()
  const bb = beschreibung() || {}
  const neueWahl = NEUE_WAHL[st.m.lua] && bb.luaVersion && !versionKleinerUI(bb.luaVersion, NEUE_WAHL[st.m.lua])
  $('schritte').appendChild(el('li', { class: 'gut', text: neueWahl ? t('exportDateiGespeichert').replace('{pfad}', r.pfad) : t('exportDateiOk').replace('{pfad}', r.pfad).replace('{datei}', `${st.m.kennung}.${st.m.lua}.lua`) }))
  // Hinweise, damit die Datei auf der Funke wirkt (Issue #1): Name aus dem Modellnamen, Fenstergrössen, Modell wechseln
  const groessen = st.projekt.ansichten.filter((a) => a.plaetze.length).map((a) => `${a.breite} × ${a.hoehe}`).join(', ')
  // Luas ab der Version mit «Studio-Layout sicher finden» (R1–R4): Ort und Name sind nicht mehr zwingend, kurzer Hinweis
  if (neueWahl) {
    $('schritte').appendChild(el('li', { class: 'warn', text: t('exportDateiNeu') }))
    return
  }
  const modell = st.m.info && st.m.info.modell
  // Vorbereitet: der Name ist der frei gewählte Layoutname, nicht der Modellname auf der Funke
  if (st.m.vorbereitet) $('schritte').appendChild(el('li', { class: 'warn', text: t('exportDateiNameAlt') }))
  else if (modell) $('schritte').appendChild(el('li', { class: 'warn', text: t('exportDateiName').replace('{modell}', modell).replace('{kennung}', kennungVon(modell)) }))
  if (groessen) $('schritte').appendChild(el('li', { class: 'warn', text: t('exportDateiGroessen').replace('{groessen}', groessen) }))
  if (r.symbole) $('schritte').appendChild(el('li', { class: 'warn', text: t('exportDateiSymbole') }))
}
$('exportDateiKnopf').addEventListener('click', exportDatei)

// Für alle Modelle (0.14.0): Datei «Standard.<lua>.lua»; die Luas lesen sie, wenn das Modell keine eigene Datei hat
// (Reihenfolge: Wahl im Menü, <Kennung>.<lua>.lua, Standard.<lua>.lua, eingebaute Anzeige). Änderungen am Sender bleiben je Modell.
// Mindestversion je Lua, ab der es Standard.<lua>.lua kennt (null = noch nicht bekannt, keine Warnung)
const STANDARD_AB = { electric: '0.9.0', heli: '1.16.0', jet: '0.7.0', glider: '0.7.0', gas_ecu: '1.13.0', gas_carb: '0.13.0', dlg: '0.3.0' }
const istStandardModell = () => !!(st.m && String(st.m.kennung).toLowerCase() === 'standard')
const fuerAlle = () => istStandardModell() || $('fuerAlle').value === 'alle'
const zielKennung = () => (fuerAlle() ? 'Standard' : st.m.kennung)
function fuerAlleZeigen() {
  const sel = $('fuerAlle')
  if (istStandardModell()) sel.value = 'alle'
  sel.disabled = istStandardModell()
  const ab = st.m && STANDARD_AB[st.m.lua], v = st.m && st.m.info && st.m.info.luaVersion
  const h = []
  if (fuerAlle()) h.push(t('alleHinweis').replace('{datei}', `Standard.${st.m.lua}.lua`))
  if (fuerAlle() && ab && v && versionKleinerUI(String(v), ab)) h.push(t('standardZuAlt').replace('{v}', v).replace('{ab}', ab))
  if (fuerAlle() && !ab) h.push(t('standardOffen'))
  $('fuerAlleHinweis').textContent = h.join(' ')
  $('fuerAlleHinweis').style.color = fuerAlle() && ab && v && versionKleinerUI(String(v), ab) ? 'var(--fehler)' : ''
}
$('fuerAlle').addEventListener('change', () => { fuerAlleZeigen(); uebertragenZeigen() })
$('vStandard').addEventListener('click', () => { $('vName').value = 'Standard'; $('vName').dispatchEvent(new Event('input')) })

async function uebertragenZeigen() {
  if (st.m) fuerAlleZeigen()
  const vorbereitet = st.m && st.m.vorbereitet
  $('exportZeile').hidden = !vorbereitet
  if (vorbereitet && !st.exportZiele) await exportZieleZeigen()
  const q = zielSpec()
  $('zielText').textContent = vorbereitet ? t('exportHinweis') : q ? `${t('ziel')}: ${q.text}` : ''
  $('uebertragenKnopf').disabled = st.laeuft || !q || !!(window.sperreSatz && window.sperreSatz())
  $('uebertragenKnopf').textContent = t(vorbereitet ? 'exportKnopf' : 'uebertragenKnopf')
  if (window.schritteAnzeigen && st.schritt === 4) window.schritteAnzeigen()
  $('schnelltestKnopf').hidden = vorbereitet || !q || q.art !== 'funke'
  $('schnelltestKnopf').nextElementSibling.hidden = $('schnelltestKnopf').hidden
  $('funkeUebernehmenZeile').hidden = true
  symboleAnkuendigen(q)
  $('funkeHinweis').textContent = ''
  st.funkeHinweisText = ''
  if (!q || !st.m || vorbereitet) return
  const r = await api.studio('funkeDatei', { spec: q, lua: st.m.lua, kennung: st.m.kennung })
  if (r.ok && (r.daten || r.kaputt)) {
    $('funkeUebernehmenZeile').hidden = !!r.kaputt
    const teile = []
    if (r.daten) {
      for (const [k, v] of Object.entries(r.daten.einstellungen || {})) teile.push(`${k} = ${v}`)
      for (const [k, g] of Object.entries(r.daten.grenzen || {})) teile.push(`${(wertInfo(k) || {}).text || k}: ${Object.entries(g).map(([a, b]) => `${a} ${b}`).join(', ')}`)
    }
    st.funkeHinweisText = r.kaputt ? t('funkeKaputt') : `${t('funkeAenderungen')}: ${teile.join(' · ')}`
    funkeHinweisZeigen()
  }
  if (st.m && st.m.doppelt) $('funkeHinweis').textContent = t('doppeltLang')
}

// Vor dem Übertragen ankündigen, welche nicht mehr benutzten Symbole auf der Funke gelöscht würden (Sendertest 21.11.2026).
// Gelöscht wird nur mit Haken, und nur Dateien, die hier angezeigt wurden.
async function symboleAnkuendigen(q) {
  const zeile = $('symboleLoeschenZeile')
  zeile.hidden = true
  $('symboleListe').hidden = true
  $('symboleListe').open = false
  $('symboleLoeschen').checked = false
  st.symboleAngekuendigt = []
  const modell = st.m
  if (!q || !st.m || q.art === 'ordner') return
  const r = await api.studio('symboleUnbenutzt', { spec: q, lua: st.m.lua, kennung: st.m.kennung, projekt: st.projekt, meta: meta() })
  if (!r || !r.ok || !Array.isArray(r.namen) || !r.namen.length || zielSpec() !== q) return
  if (st.m !== modell) return
  st.symboleAngekuendigt = r.namen
  $('symboleLoeschenText').textContent = t('symboleLoeschen').replace('{n}', r.namen.length)
  // alle Namen sichtbar (aufklappbar), gelöscht werden nur diese
  $('symboleNamen').textContent = r.namen.join(', ')
  $('symboleListe').hidden = false
  zeile.hidden = false
}

function funkeHinweisZeigen() {
  if (!st.funkeHinweisText) return
  const ohne = !$('funkeUebernehmenZeile').hidden && !$('funkeUebernehmen').checked
  $('funkeHinweis').textContent = st.funkeHinweisText + (ohne ? ` — ${t('funkeGiltWeiter')}` : '')
}
$('funkeUebernehmen').addEventListener('change', funkeHinweisZeigen)

api.beiSchritt(({ t: s, ok }) => {
  if (s === 'modellGeladen') st.modellNeuGeladen = true
  const li = el('li', { class: ok ? 'gut' : 'fehler', text: fehlerText(s.startsWith('pruefen|') ? s : 'u_' + s) })
  $('schritte').appendChild(li)
})

// Fehler, die die Funke still durch den Standard ersetzen würde (Format 6.3 und 6.5)
function wertePruefen() {
  const f = []
  const b = beschreibung(), alleWerk = werkGrenzen()
  for (const [k, eintrag] of Object.entries(st.projekt.grenzen)) {
    const w = wertInfo(k), titel = (w || {}).text || k
    const std = w && w.def && w.def.grenzeRichtung
    // Geprüft wird, was im Lua gilt: eigene Stufe zusammen mit der Werkgrenze der anderen
    const g = PROJEKT.wirksam(eintrag, alleWerk[k])
    if (std && eintrag.richtung && eintrag.richtung !== std) f.push(`${titel}: ${t('fRichtungLua')}`)
    if (g.aus) continue
    let richtung = eintrag.richtung || std
    if (!richtung && (g.warnung !== false || g.alarm !== false)) f.push(`${titel}: ${t('fRichtung')}`)
    if (std && ((st.projekt.werte[k] || {}).faktor < 0) && b.lua === 'glider') richtung = richtung === 'unter' ? 'ueber' : 'unter'
    if (g.warnung !== false && g.alarm !== false && richtung) {
      if ((richtung === 'unter' && !(g.alarm < g.warnung)) || (richtung === 'ueber' && !(g.alarm > g.warnung))) f.push(`${titel} (${t('g_warnung')} ${g.warnung}, ${t('g_alarm')} ${g.alarm}): ${t('fReihenfolge')}`)
    }
    const hoechst = PROJEKT.hoechst(b, st.projekt.einstellungen, st.projekt.werte, k)
    if (hoechst !== null && PROJEKT.STUFEN.some((x) => typeof eintrag[x] === 'number' && Math.abs(eintrag[x]) > Math.abs(hoechst))) f.push(`${titel}: ${t('fHoechst').replace('{max}', hoechst)}`)
  }
  for (const [k, a] of Object.entries(st.projekt.werte)) if (typeof a.versatz === 'number' && Math.abs(a.versatz) > 100000) f.push(`${k}: ${t('fVersatz')}`)
  st.projekt.ansichten.forEach((a) => a.plaetze.forEach((p, i) => {
    const titel = `${a.breite}×${a.hoehe} #${i + 1}`
    const r = PROJEKT.bereich(p, b, st.projekt.einstellungen)
    if ((typeof p.min === 'number' || typeof p.max === 'number') && !(r.max > r.min)) f.push(`${titel}: ${t('fBereich')}`)
    const s = p.stufen || []
    if (s.some((x) => typeof x.ab !== 'number' || !Number.isFinite(x.ab)) || s.some((x, n) => n > 0 && !(x.ab > s[n - 1].ab))) f.push(`${titel}: ${t('fStufen')}`)
  }))
  return f
}

api.beiLaeuft(() => window.melde(t('laeuftNoch'), 'fehler'))
// st.laeuft: während des Übertragens kein zweites starten, auch wenn die Anzeige inzwischen neu aufgebaut wird
async function uebertragenStart() {
  if (st.laeuft) return
  st.laeuft = true
  $('uebertragenKnopf').disabled = true
  try { await uebertragenLauf() } finally { st.laeuft = false; $('uebertragenKnopf').disabled = !zielSpec() || !!(window.sperreSatz && window.sperreSatz()) }
}
async function uebertragenLauf() {
  const ziel = zielSpec(), m0 = st.m
  if (!ziel || !st.projekt) return
  if (st.m.doppelt) { window.melde(t('doppeltLang'), 'fehler'); return }
  if (!(await extraWarnungOk())) return
  const pr = await pruefen()
  if (!pr || !pr.ok) return
  if (pr.fehler.length) { window.melde(pr.fehler.join(' · '), 'fehler'); return }
  // Nur Ansichten geändert, die die Funke gerade nicht zeigt? Dann sähe der User keine Änderung
  if (!st.m.vorbereitet && st.ansichtenStand) {
    const alt = JSON.parse(st.ansichtenStand)
    const geaendert = st.projekt.ansichten.filter((a) => JSON.stringify(a) !== JSON.stringify(alt.find((x) => x.breite === a.breite && x.hoehe === a.hoehe)))
    const fenster = fensterListe(st.m.info)
    st.geaendertGroessen = geaendert.map((a) => ({ breite: a.breite, hoehe: a.hoehe }))
    if (geaendert.length && fenster.length && !geaendert.some(aufFunke) &&
      !(await window.frage(`${t('nichtSichtbarFrage')}\n${t('geaendert')}: ${geaendert.map((a) => `${a.breite} × ${a.hoehe}`).join(', ')}\n${t('aufFunke')}: ${fenster.map((f) => `${f.breite} × ${f.hoehe}`).join(', ')}`))) return
  }
  if (pr.wegfall.length && !(await window.frage(pr.wegfall.map((x) => t('wegfall_' + x)).join('\n') + '\n\n' + t('trotzdemFrage')))) return
  const wf = wertePruefen()
  if (wf.length) { window.melde(`${t('fTitel')} ${wf.join(' · ')}`, 'fehler'); return }
  const probleme = st.projekt.ansichten.map(anordnungPruefen).reduce((n, m) => n + m.size, 0)
  if (probleme && !(await window.frage(t('anordnungFehlerFrage')))) return
  $('schritte').textContent = ''
  versionHinweis()
  $('schnelltestListe').textContent = ''
  // Modell laden schaltet die Funke auf dieses Modell um: vorher fragen, bei laufender HF gar nicht
  const hf = ziel.art === 'funke' && st.m.info && st.m.info.modellPfad ? await api.studio('hf') : undefined
  const laden = hf === true ? 'hf' : (hf !== undefined && await window.frage(t(hf === null ? 'modellLadenFrageHf' : 'modellLadenFrage').replace('{modell}', st.m.info.modell || st.m.kennung)))
  // Info-Datei vor dem Übertragen merken (Schnelltest erkennt so eine noch nicht neu geschriebene)
  st.infoVorher = await api.studio('infoText', { spec: ziel, lua: st.m.lua, kennung: st.m.kennung })
  if (st.m !== m0) return   // inzwischen ein anderes Modell geöffnet
  st.uebertragenSeit = Date.now()
  st.uebertragenFuer = st.m
  st.modellNeuGeladen = false
  // ab 0.11.0 keine Symbolbilder mehr
  const symbole = {}
  // Symbole löschen nur mit Haken und nur die angekündigten
  const symboleLoeschen = !$('symboleLoeschenZeile').hidden && $('symboleLoeschen').checked ? st.symboleAngekuendigt || [] : []
  // Stand beim Start festhalten: Danach darf der User weiterarbeiten oder ein anderes Modell öffnen
  const gesendet = JSON.parse(JSON.stringify(st.projekt))
  const r = await api.studio('uebertragen', { spec: ziel, funkeName: funkeName(), lua: st.m.lua, kennung: zielKennung(), projekt: gesendet, meta: meta(), funkeUebernehmen: !fuerAlle() && !$('funkeUebernehmenZeile').hidden && $('funkeUebernehmen').checked, symbole, symboleLoeschen, modellLaden: laden })
  if (!r.ok) {
    const f = `${t('fehler')}: ${fehlerText(T['f_u_' + r.fehler.split('|')[0]] ? 'u_' + r.fehler : r.fehler)}`
    $('schritte').appendChild(el('li', { class: 'fehler', text: f }))
    window.melde(f, 'fehler')
  } else {
    window.melde(t(ziel.art === 'funke' ? 'gespeichertFunke' : 'gespeichertKarte'), 'hinweis')
    $('schritte').appendChild(el('li', { class: 'gut', text: t('uebertragenFertig') }))
    if (modellSchluessel(st.m) !== modellSchluessel(m0)) { if (!m0.vorbereitet) modelleLaden(); return }
    if (r.projekt) {
      const vorher = projektStand()
      st.projekt = PROJEKT.zusammenfuehren(gesendet, st.projekt, r.projekt)
      if (projektStand() !== vorher) { geaendert(); grenzenZeigen() }
    }
    st.ansichtenStand = JSON.stringify(gesendet.ansichten)
    if (!st.m.vorbereitet) modelleLaden().then(() => uebertragenZeigen())
    // Bei verbundener Funke nach dem Neuladen des Modells automatisch prüfen (das Lua schreibt seine Info-Datei neu)
    // nur wenn die Funke das Modell neu geladen hat; sonst liest das Lua die neue Datei erst nach einem Modellwechsel
    if (ziel.art === 'funke' && st.modellNeuGeladen) setTimeout(() => { if (modellSchluessel(st.m) === modellSchluessel(m0)) schnelltest(pr.format, 4) }, 6000)
    else if (ziel.art === 'funke') $('schnelltestListe').appendChild(el('li', { class: 'warn', text: t('schnelltestNachWechsel') }))
  }
}

// ---------- Funken-Schnelltest ----------
// wiederholen: so oft erneut lesen, solange das Lua die neue Datei noch nicht gelesen hat (Widget-Seite nicht sichtbar o. ä.)
async function schnelltest(format, wiederholen = 0) {
  const ziel = zielSpec()
  if (!ziel || !st.m || st.m.vorbereitet) return
  const m0 = st.m
  const ul = $('schnelltestListe')
  ul.textContent = ''
  ul.appendChild(el('li', { text: t('lade') }))
  // Vergleichsstand nur vom Übertragen dieses Modells; sonst Log der letzten 30 s
  const diesesModell = st.uebertragenFuer === st.m
  const r = await api.studio('schnelltest', { spec: ziel, lua: st.m.lua, kennung: st.m.kennung, format: format || (st.letztePruefung && st.letztePruefung.format),
    vorher: diesesModell ? st.infoVorher : null, seit: diesesModell ? st.uebertragenSeit : Date.now() - 30000,
    // geänderte Ansichten des letzten Übertragens; sonst alle gestalteten
    groessen: diesesModell && st.geaendertGroessen && st.geaendertGroessen.length ? st.geaendertGroessen
      : st.projekt.ansichten.filter((a) => a.plaetze && a.plaetze.length).map((a) => ({ breite: a.breite, hoehe: a.hoehe })) })
  ul.textContent = ''
  if (!r.ok && !r.punkte) { ul.appendChild(el('li', { class: 'fehler', text: fehlerText(r.fehler) })); return }
  for (const x of r.punkte) ul.appendChild(el('li', { class: x.stufe === 'gut' ? 'gut' : x.stufe === 'fehler' ? 'fehler' : 'warn', text: `${t('st_' + x.k)}${x.wert ? ': ' + x.wert : ''}` }))
  if (r.punkte.some((x) => x.k === 'infoAlt')) {
    if (wiederholen > 0) {
      ul.appendChild(el('li', { class: 'warn', text: t('st_wartetWidget').replace('{n}', wiederholen) }))
      setTimeout(() => { if (st.m === m0) schnelltest(format, wiederholen - 1) }, 8000)
    } else ul.appendChild(el('li', { class: 'warn', text: t('st_widgetZeigen') }))
  }
  ul.appendChild(el('li', { class: !r.ok ? 'fehler' : r.unsicher ? 'warn' : 'gut', text: t(!r.ok ? 'schnelltestFehler' : r.unsicher ? 'schnelltestUnsicher' : 'schnelltestOk') }))
}

// ---------- Reiter und Start ----------
function reiterWechseln(r) {
  document.querySelectorAll('[data-reiter]').forEach((b) => b.classList.toggle('aktiv', b.dataset.reiter === r))
  $('bereichLive').hidden = r !== 'live'
  $('bereichStudio').hidden = r !== 'studio'
  if (r === 'studio') { quellenSuchen(); if (st.projekt) flaecheZeigen() }
}

// Startseite (0.4.0): zwei Einstiege, solange kein Modell offen ist (CSS blendet sie aus, sobald der Editor sichtbar ist)
function startSeiteZeigen() {
  const funke = st.quellen.some((q) => q.art === 'funke')
  $('startFunkeText').textContent = t(funke ? 'startFunkeVerbunden' : 'startFunkeGetrennt')
  $('startFunke').textContent = t(funke ? 'startFunkeLaden' : 'startFunkeVerbinden')
  // Liste der vorbereiteten Modelle (anklickbar, höchstens 8)
  const box = $('startVorbereitete'); box.textContent = ''
  const v = st.vorbereitete || []
  if (v.length) {
    box.appendChild(el('span', { text: t('startVorbereitete').replace('{liste}', '') }))
    v.slice(0, 8).forEach((m, i) => {
      if (i) box.appendChild(document.createTextNode(' · '))
      box.appendChild(el('a', { href: '#', text: (m.info && m.info.modell) || m.kennung, onclick: (ev) => { ev.preventDefault(); vorbereitetOeffnen(m) } }))
    })
    if (v.length > 8) box.appendChild(document.createTextNode(` · +${v.length - 8}`))
  }
}
async function vorbereitetOeffnen(m) {
  await quellenSuchen()
  $('quelle').value = String(st.quellen.findIndex((q) => q.art === 'vorbereitet'))
  await modelleLaden()
  const x = st.modelle.find((y) => y.kennung === m.kennung && y.lua === m.lua && y.info.funke === m.info.funke)
  if (x) modellOeffnen(x)
}
async function startFunke() {
  // ohne Funke: die Verbindung (Pille oben rechts) aufklappen
  if (!st.quellen.some((q) => q.art === 'funke')) { setTimeout(() => { $('verbindungPanel').hidden = false; $('ziel').focus() }, 0); return }
  $('quelle').value = String(st.quellen.findIndex((q) => q.art === 'funke'))
  await modelleLaden()
}
// «+ Vorbereiten» (oben und Startseite): Reiter Modelle, Quelle «Vorbereitet», Formular öffnen
async function vorbereitenStart() {
  if ($('bereichStudio').hidden) reiterWechseln('studio')
  await quellenSuchen()
  // Modelle der Funke bleiben in der Liste; ohne Quelle die vorbereiteten laden
  if (!st.quelle) { $('quelle').value = String(st.quellen.findIndex((q) => q.art === 'vorbereitet')); await modelleLaden() }
  else $('quelle').value = String(Math.max(0, st.quellen.findIndex((q) => q.art === st.quelle.art && (q.wurzel || '') === (st.quelle.wurzel || ''))))
  if (window.schrittSetzen && st.schritt !== 1) window.schrittSetzen(1)
  vorbereitenFormZeigen()
  // Formular links kurz hervorheben, damit man sieht, wo es aufgeht
  const f = $('vorbereitenBlock'); f.classList.remove('hervor'); void f.offsetWidth; f.classList.add('hervor')
}

function unterWechseln(u) {
  if (u === 'uebertragen') $('schritte').textContent = ''
  if ($('unterGalerie')) $('unterGalerie').hidden = true
  st.schritt = u === 'uebertragen' ? 4 : 3
  document.querySelectorAll('[data-unter]').forEach((b) => b.classList.toggle('aktiv', b.dataset.unter === u))
  $('unterAnordnung').hidden = u !== 'anordnung'
  $('unterGrenzen').hidden = u !== 'grenzen'
  $('unterUebertragen').hidden = u !== 'uebertragen'
  if (!st.projekt) return
  if (u === 'grenzen') grenzenZeigen()
  if (u === 'uebertragen') uebertragenZeigen()
  if (u === 'anordnung') flaecheZeigen()
  if (window.schritteAnzeigen) window.schritteAnzeigen()
}

document.querySelectorAll('[data-reiter]').forEach((b) => b.addEventListener('click', () => reiterWechseln(b.dataset.reiter)))
document.querySelectorAll('[data-unter]').forEach((b) => b.addEventListener('click', () => unterWechseln(b.dataset.unter)))
$('quelleSuchen').addEventListener('click', quellenSuchen)
$('startFunke').addEventListener('click', startFunke)
$('startVorbereiten').addEventListener('click', vorbereitenStart)
$('modelleLaden').addEventListener('click', modelleLaden)
$('ansicht').addEventListener('change', (e) => { st.ansicht = Number(e.target.value); st.gewaehlt = -1; st.gewaehltDeko = -1; vergessen(); flaecheZeigen(); eigenschaftenZeigen(); abstandAnzeigen() })
$('platzNeu').addEventListener('click', platzNeu)
$('platzWeg').addEventListener('click', platzWeg)
$('anordnenKnopf').addEventListener('click', anordnenStart)
$('zentrieren').addEventListener('click', zentrieren)
$('designWahl').addEventListener('change', (e) => { st.vorschauHell = e.target.value === 'hell'; flaecheZeigen() })
$('rueckgaengig').addEventListener('click', rueckgaengig)
$('wiederholen').addEventListener('click', wiederholen)
$('vorlageLaden').addEventListener('click', vorlageLaden)
$('vorlageSpeichern').addEventListener('click', vorlageSpeichern)
$('vonModellKopieren').addEventListener('click', vonModellKopieren)
$('vonVorbereitetKopieren').addEventListener('click', vonVorbereitetKopieren)
$('presetAnwenden').addEventListener('click', presetAnwenden)
$('presetWahl').addEventListener('change', presetHinweis)
for (const art of ['text', 'linie', 'rahmen']) $('deko' + art[0].toUpperCase() + art.slice(1)).addEventListener('click', () => dekoNeu(art))

// Ohne Funke vorbereiten: Formular
function vorbereitenFormZeigen() {
  $('vorbereitenForm').hidden = false
  const g = $('vGruppe'); g.textContent = ''
  for (const [k, x] of Object.entries(st.gruppen)) g.appendChild(el('option', { value: k, text: x.name }))
  // Funke angeschlossen: ihre Displaygruppe gilt, die Auswahl «Funke» entfällt (Konzept Abschnitt 7)
  const fm = st.quelle && st.quelle.art === 'funke' && st.modelle.find((m) => !m.vorbereitet && m.info && fensterListe(m.info).length)
  const gk = fm && gruppeVon(fm.info.fenster)
  if (gk && st.gruppen[gk]) g.value = gk
  $('vGruppeZeile').hidden = !!(gk && st.gruppen[gk])
  const l = $('vLua'); l.textContent = ''
  for (const [k, b] of Object.entries(st.luas)) l.appendChild(el('option', { value: k, text: `${luaName(k)} ${b.luaVersion || ''}` }))
  $('vName').value = ''; $('vKennung').textContent = ''; $('vMeldung').textContent = ''
  $('vName').focus()
}
$('vorbereitenAuf').addEventListener('click', vorbereitenFormZeigen)
$('vAbbrechen').addEventListener('click', () => { $('vorbereitenForm').hidden = true })
$('vName').addEventListener('input', () => { $('vKennung').textContent = $('vName').value.trim() ? kennungAus($('vName').value.trim()) : '' })
$('vAnlegen').addEventListener('click', async () => {
  const r = await api.studio('vorbereitetNeu', { gruppe: $('vGruppe').value, lua: $('vLua').value, modellname: $('vName').value })
  if (!r.ok) { $('vMeldung').textContent = fehlerText(r.fehler); return }
  $('vorbereitenForm').hidden = true
  st.neuAngelegt = true
  await modelleLaden()
  const m = st.modelle.concat(st.vorbereitete || []).find((x) => x.kennung === r.modell.kennung && x.lua === r.modell.lua && x.info.funke === r.modell.info.funke)
  if (m) modellOeffnen(m)
})
$('uebertragenKnopf').addEventListener('click', uebertragenStart)
$('schnelltestKnopf').addEventListener('click', () => schnelltest())
window.addEventListener('resize', () => { if (st.projekt && !$('bereichStudio').hidden) flaecheZeigen() })
document.addEventListener('keydown', (ev) => {
  if ($('bereichStudio').hidden || (st.gewaehlt < 0 && st.gewaehltDeko < 0) || ['INPUT', 'SELECT'].includes(ev.target.tagName) || !document.body.classList.contains('erweitert')) return
  if (ev.key === 'Delete' || ev.key === 'Backspace') { ev.preventDefault(); platzWeg() }
})
window.addEventListener('spracheGewechselt', () => {
  abstandAnzeigen(); if (st.projekt) allesZeigen(); if (!$('bereichStudio').hidden) quellenSuchen(); modellListeZeigen()
  // Auswahl «Ziel» (Schritt 4, vorbereitete Modelle) in der neuen Sprache neu aufbauen
  if (st.exportZiele) exportZieleZeigen().then(() => { if (st.projekt) uebertragenZeigen() })
})
api.studio('beschreibungen').then((b) => { st.luas = b })
api.studio('gruppen').then((g) => { st.gruppen = g })
