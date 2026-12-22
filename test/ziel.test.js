'use strict'
// Schreiben, Lesen und Löschen im Ziel bei Fehlern der Funke oder der Karte
const test = require('node:test')
const assert = require('node:assert')
const fs = require('fs')
const os = require('os')
const path = require('path')
const S = require('../src/studio/studio')
const { funkenZiel, ordnerZiel } = require('../src/studio/ziel')
const funke = require('./hilfe-funke')

const B = S.beschreibungenLaden(path.join(__dirname, '..', 'src', 'luas'))
const meta = { studioVersion: '0.18.1', luaVersion: '0.15.0', formate: [1], modellPfad: '/models/a.bin' }
const O = '/scripts/studio', NAME = 'M.electric.lua', FUNKE = 'M.electric.funke.lua', FUNKENEU = 'M.electric.funke.neu'

const lauf = async (f, x = {}) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-ziel-')), schritte = []
  const projekt = S.neuesProjekt(B.electric, { fenster: [{ breite: 800, hoehe: 480 }] })
  try {
    let fehler = null
    try { await S.uebertragen({ ziel: funkenZiel(f, 'electric'), ablage: new S.Ablage(tmp), funkeName: 'X', kennung: 'M', lua: 'electric', projekt, meta, beschreibung: B.electric, funkeUebernehmen: true, schritt: (t) => schritte.push(t), ...x }) } catch (e) { fehler = e.message }
    return { fehler, schritte, codes: schritte.map((s) => s.split('|')[0]) }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }) }
}
const da = (f, n = NAME) => (f.d.has(`${O}/${n}`) ? f.d.get(`${O}/${n}`).toString() : null)

test('Schreibfehler: alte Datei wieder da und nachgelesen, ohne alte Datei bleibt keine halbe liegen', async () => {
  let f = funke({ [NAME]: 'ALT' }, { schreiben: (p, n) => (n === 1 ? -4 : 0) })
  let r = await lauf(f)
  assert.strictEqual(da(f), 'ALT'); assert.match(r.fehler, /^schreibenFehlerAlt\|schreiben\|s-4/); assert.deepStrictEqual(f.geladen, [])
  f = funke({}, { schreiben: () => -4 }); r = await lauf(f)
  assert.strictEqual(da(f), null); assert.match(r.fehler, /^schreibenFehlerLeer/)
  // Verbindung ganz weg: klar melden
  f = funke({ [NAME]: 'ALT' }, { schreiben: () => { f.weg = true; return -6 }, lesen: () => (f.weg ? -6 : 0), dateien: () => (f.weg ? -6 : 0) }); r = await lauf(f)
  assert.match(r.fehler, /^schreibenAbgebrochen\|.+M/)
  // Zurückgelesen ungleich und Wiederherstellen misslungen: nicht «wiederhergestellt» melden
  f = funke({ [NAME]: 'ALT' }, { schreiben: (p, n) => (n > 1 ? -4 : 0), lesen: (p, n) => (p.endsWith(NAME) && f.aufrufe.schreiben ? -4 : 0) }); r = await lauf(f)
  assert.match(r.fehler, /^schreibenAbgebrochen/)
})

test('Lesefehler gilt nicht als «keine alte Datei»: nichts überschrieben', async () => {
  for (const s of [-4, -2, -5, -6]) {
    // Lesen und Liste des Studio-Ordners fallen aus, sobald der Ordner gefunden ist
    const f = funke({ [NAME]: 'ALT', 'M.electric.info.json': '{}' }, { lesen: () => s, dateien: (p, n) => (p === O && n > 2 ? s : 0) })
    const r = await lauf(f)
    assert.match(r.fehler, /^lesen\|s/, `Status ${s}`); assert.strictEqual(da(f), 'ALT'); assert.ok(!f.aufrufe.schreiben)
  }
  // Ordner fehlt wirklich: leer, wird angelegt
  const f = funke({}, { ohneOrdner: true }); const r = await lauf(f)
  assert.strictEqual(r.fehler, null); assert.ok(r.codes.includes('nichtsZuSichern')); assert.ok(da(f))
})

test('Änderungsdatei der Funke: misslungenes Löschen wird gemeldet', async () => {
  const f = funke({ [FUNKE]: 'return { format = 1, einstellungen = { kapaz = 3300 } }' }, { loeschen: (p) => (p.endsWith(FUNKE) ? -4 : 0) })
  const r = await lauf(f)
  assert.strictEqual(r.fehler, 'funkeNichtGeloescht'); assert.ok(!r.codes.includes('funkeGeloescht'))
  const g = funke({ [FUNKE]: 'return { format = 1, einstellungen = { kapaz = 3300 } }' })
  assert.ok((await lauf(g)).codes.includes('funkeGeloescht')); assert.strictEqual(da(g, FUNKE), null)
})

test('.funke.neu der Funke: Liste, Übernehmen, Löschen und Löschfehler', async () => {
  const gut = 'return { format = 1, einstellungen = { kapaz = 3300 } }', anders = 'return { format = 1, einstellungen = { kapaz = 4400 } }', info = { 'M.electric.info.json': '{}' }
  const liste = async (d) => (await S.modelleLesen(funkenZiel(funke({ ...info, ...d }), 'electric')))[0].funkeDatei
  assert.strictEqual(await liste({ [FUNKENEU]: gut }), true); assert.strictEqual(await liste({ [FUNKENEU]: gut.slice(0, 40) }), false); assert.strictEqual(await liste({}), false)
  // nur .neu: übernommen und gelöscht; beide: .funke.lua gilt, beide weg
  let f = funke({ [FUNKENEU]: gut }), r = await lauf(f)
  assert.match(da(f), /kapaz = 3300/); assert.strictEqual(da(f, FUNKENEU), null); assert.ok(r.codes.includes('funkeGeloescht') && r.codes.includes('gesichert'))
  f = funke({ [FUNKENEU]: gut, [FUNKE]: anders }); r = await lauf(f)
  assert.match(da(f), /kapaz = 4400/); assert.strictEqual(da(f, FUNKENEU), null); assert.strictEqual(da(f, FUNKE), null)
  // ohne Haken: .funke.lua bleibt, die überflüssige .neu geht; nur .neu bleibt und gilt weiter
  f = funke({ [FUNKENEU]: gut, [FUNKE]: anders }); r = await lauf(f, { funkeUebernehmen: false })
  assert.strictEqual(r.fehler, null); assert.strictEqual(da(f, FUNKE), anders); assert.strictEqual(da(f, FUNKENEU), null); assert.doesNotMatch(da(f), /kapaz = [34][34]00/)
  f = funke({ [FUNKENEU]: gut }); r = await lauf(f, { funkeUebernehmen: false }); assert.strictEqual(da(f, FUNKENEU), gut)
  // kaputte .neu: auch ohne Haken gesichert und gelöscht
  f = funke({ [FUNKENEU]: gut.slice(0, 40) }); r = await lauf(f, { funkeUebernehmen: false })
  assert.strictEqual(da(f, FUNKENEU), null); assert.ok(r.codes.includes('gesichert') && r.codes.includes('funkeKaputtGeloescht'))
  // .neu nicht löschbar: gemeldet, .funke.lua bleibt da (sonst gälte die alte .neu)
  f = funke({ [FUNKENEU]: gut, [FUNKE]: anders }, { loeschen: (p) => (p.endsWith(FUNKENEU) ? -4 : 0) }); r = await lauf(f)
  assert.strictEqual(r.fehler, 'funkeNichtGeloescht'); assert.strictEqual(da(f, FUNKE), anders)
  // .neu nicht lesbar: Abbruch, nichts überschrieben
  f = funke({ [NAME]: 'ALT', [FUNKENEU]: gut }, { lesen: (p) => (p.endsWith(FUNKENEU) ? -4 : 0) }); r = await lauf(f)
  assert.match(r.fehler, /^lesen/); assert.strictEqual(da(f), 'ALT')
})

test('Modell laden: nur nach Rückfrage, nie bei laufender HF (Stand unmittelbar vor dem Laden)', async () => {
  let f = funke(), r = await lauf(f, { modellLaden: false })
  assert.deepStrictEqual(f.geladen, []); assert.ok(r.codes.includes('modellSelbstLaden'))
  f = funke(); r = await lauf(f, { hfAktiv: () => !!da(f) })   // HF geht während des Übertragens an
  assert.deepStrictEqual(f.geladen, []); assert.ok(r.codes.includes('modellHfAktiv')); assert.ok(da(f))
  f = funke(); r = await lauf(f, { modellLaden: 'hf', hfAktiv: () => false })   // HF war beim Start an: nicht gefragt, also nie laden
  assert.deepStrictEqual(f.geladen, []); assert.ok(r.codes.includes('modellHfAktiv'))
  f = funke(); r = await lauf(f, { hfAktiv: () => false })
  assert.deepStrictEqual(f.geladen, ['/models/a.bin']); assert.ok(r.codes.includes('modellGeladen'))
})

test('Laufwerk und Ordner: volle Karte lässt die alte Datei ganz und keine Reste', async () => {
  const o = fs.mkdtempSync(path.join(os.tmpdir(), 'ls-voll-')), alt = fs.writeFileSync
  try {
    fs.writeFileSync(path.join(o, NAME), 'ALT')
    // schreibt nur einen Teil und meldet dann «voll»
    fs.writeFileSync = (p, d, ...r) => { alt(p, d.subarray(0, 3), ...r); throw Object.assign(new Error('voll'), { code: 'ENOSPC' }) }
    await assert.rejects(ordnerZiel('ordner', o).schreiben(NAME, Buffer.from('NEUER INHALT')), /voll/)
    fs.writeFileSync = alt
    assert.strictEqual(fs.readFileSync(path.join(o, NAME), 'utf8'), 'ALT'); assert.deepStrictEqual(fs.readdirSync(o), [NAME])
    await ordnerZiel('ordner', o).schreiben(NAME, Buffer.from('NEU')); assert.strictEqual(fs.readFileSync(path.join(o, NAME), 'utf8'), 'NEU')
  } finally { fs.writeFileSync = alt; fs.rmSync(o, { recursive: true, force: true }) }
})
