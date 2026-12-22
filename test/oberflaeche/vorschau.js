'use strict'
// Vorschau: Zustand der Werte (Warnung, Alarm) und Vergleich mit dem, was die Luas selbst zeichnen. Der Vergleich braucht
// LUA_STUDIO_LUAS (Ordner mit den Lua-Repos) und lua5.4, sonst wird er übersprungen.
const { spawnSync } = require('child_process')
module.exports = ({ js, befehl, neu, schlaf, ziel, SRC, fs, path, assert, test }) => {
  const S = require(path.join(SRC, 'studio', 'studio'))
  const LUAS = process.env.LUA_STUDIO_LUAS, LUA = [process.env.LUA_STUDIO_LUA, '/opt/homebrew/opt/lua@5.4/bin/lua'].find((p) => p && fs.existsSync(p))
  const ORDNER = { electric: 'elektro-lua/src/electric', heli: 'heli-lua/src/heli', jet: 'jet-lua/src/jet', glider: 'segler-lua/src/glider', dlg: 'dlg/src/dlg', gas_ecu: 'motoren-lua/src/gas_ecu', gas_carb: 'motoren-lua/src/gas_carb' }
  // Je Platz: Wörter mit Farbe und Flächenfarben (ohne Verlaufslinien, die sind Beispiele)
  const svgInhalt = () => js(`(() => { const stil = luaStil(), a = ansichtAktuell(), r = []
    a.plaetze.forEach((p, i) => { const svg = luaPlatz(stil, p, a)
      for (const e of svg.querySelectorAll('*')) { const n = e.tagName, f = (e.getAttribute('fill') || '').toLowerCase().replace('#', '')
        if (n === 'text') r.push([i + 1, 'T', f, e.textContent]); else if (n !== 'line' && f && f !== 'none') r.push([i + 1, 'F', f]) } })
    return r })()`)
  const menge = (zeilen) => { const m = {}; for (const [i, art, f, t] of zeilen) for (const w of art === 'T' ? t.split(' ').filter(Boolean) : ['']) (m[i] = m[i] || new Set()).add(`${art} ${f} ${w}`.trim()); return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, [...v].sort()])) }
  const farben = (r, i) => new Set(r.filter((z) => z[0] === i).map((z) => z[2]))

  test('Vorschau: Warnung und Alarm in den Farben des Luas, Beispielwert ohne Alarm', async () => {
    await neu('electric', 'VorschauZustand')
    await js(`ansichtAktuell().plaetze = [{ x: 210, y: 60, b: 180, h: 100, w: 'lua:akku_proz', darstellung: 'zahl' }]; 0`)
    const lies = async (v) => { await befehl('testwerte', { werte: v === null ? null : { 'lua:akku_proz': v } }); return farben(await svgInhalt(), 1) }
    const { warnung, alarm } = await js(`ueberwacht('lua:akku_proz')`)
    assert.ok((await lies(warnung - 0.5)).has('ee5d00')); assert.ok((await lies(alarm - 0.5)).has('e62018')); assert.ok((await lies(90)).has('8bc218'))
    // Warnung bei 80 %: das Beispiel (sonst 62 %) weicht auf die gute Seite aus
    await befehl('grenze', { wert: 'lua:akku_proz', warnung: 80 })
    const ohne = await lies(null); assert.ok(ohne.has('8bc218') && !ohne.has('ee5d00'))
    await js('st.projekt.grenzen = {}; 0')
  })

  // Je Lua: überwachter Wert u (Grenze «unter»), Wert ohne Grenze o mit eigener Farbe, Zustandswerte z
  const FAELLE = {
    electric: { u: ['lua:akku_proz', [55, 25, 5]], o: ['lua:leistung', 1234], z: [['lua:motor', 1], ['lua:motor', 0]] },
    heli: { u: ['lua:akku_proz', [55, 25, 5]], o: ['lua:drehzahl', 2320], z: [['lua:governor', 4], ['lua:scharf', 1], ['lua:scharf', 0], ['lua:governor', 6]] },
    jet: { u: ['lua:kraftstoff_proz', [55, 25, 5]], o: ['lua:drehzahl', 98500], z: [] },
    glider: { u: ['lua:empfang', [90, 45, 30]], o: ['lua:vario', 1.5], z: [['lua:zustand', 1], ['lua:motor', 2]] },
    dlg: { u: ['lua:signal', [90, 45, 30]], o: ['lua:vario', 1.5], z: [] },
    gas_ecu: { u: ['lua:tank_proz', [55, 25, 5]], o: ['lua:rpm', 8240], z: [['lua:zustand', 2], ['lua:zuendung', 1]] },
    gas_carb: { u: ['lua:tank_proz', [55, 25, 5]], o: ['lua:rpm', 8240], z: [['lua:zustand', 4]] },
  }
  const DAR = ['zahl', 'ring', 'balken_w', 'balken_s', 'kurve']
  if (!LUAS || !LUA) { console.log('übersprungen: Vorschau gegen die Luas (LUA_STUDIO_LUAS nicht gesetzt)'); return }
  for (const [lua, f] of Object.entries(FAELLE)) test(`Vorschau wie das Lua: ${lua}`, async () => {
    await neu(lua, `Vorschau ${lua}`)
    const def = await js(`beschreibung().werte.map((w) => 'lua:' + w.s)`)
    for (const k of [f.u[0], f.o[0], ...f.z.map((z) => z[0])]) assert.ok(def.includes(k), `${k} fehlt: ${def.join(' ')}`)
    const o = ziel('ziel-vorschau'), schlecht = [], b = S.beschreibungenLaden(path.join(SRC, 'luas'))[lua]
    const vergleiche = async (B, H, hell, was, arg, null0) => {   // null0: Grenze 0 steht im Projekt, die Datei wäre gesperrt
      const [projekt, meta, pl] = await js('[st.projekt, meta(), ansichtAktuell().plaetze]')
      const g = S.bauenMitWaechter(projekt, { ...meta, studioVersion: '0', beschreibung: b, immerAlarm: [], werk: Object.fromEntries(b.einstellungen.map((e) => [e.s, e.werk])), extra: S.extraDarstellungen(b, b.luaVersion) })
      const datei = path.join(o, `${lua}.lua`)
      assert.deepStrictEqual(g.fehler.filter((x) => !null0 || !x.startsWith('grenzeNull|')), []); fs.writeFileSync(datei, g.text)
      const r = spawnSync(LUA, [path.join(__dirname, '..', 'luas', 'zeichnet.lua'), path.join(path.resolve(LUAS), ORDNER[lua]), lua, datei, B, H, hell ? 1 : 0, ...arg], { encoding: 'utf8' })
      assert.strictEqual(r.status, 0, r.stderr)
      const soll = menge(r.stdout.trim().split('\n').map((l) => { const [i, a, c, t] = l.split('\t'); return [Number(i), a, c, t] })), ist = menge(await svgInhalt())
      for (let i = 1; i <= pl.length; i++) {
        const l = soll[i] || [], v = ist[i] || [], fehlt = l.filter((y) => !v.includes(y)), zuviel = v.filter((y) => !l.includes(y))
        if (fehlt.length || zuviel.length) schlecht.push(`${B} ${hell ? 'hell' : 'dunkel'} ${was} ${pl[i - 1].w} ${pl[i - 1].darstellung}: Lua ${fehlt.join(', ')} | Vorschau ${zuviel.join(', ')}`)
      }
    }
    for (const [B, H] of [[800, 480], [784, 316]]) {
      await befehl('ansicht', { breite: B, hoehe: H })
      // Preset, mit dem ein neues Modell beginnt: Beispielwerte der Vorschau, so gerundet wie angezeigt
      for (const hell of [false, true]) {
        await befehl('design', { wert: hell ? 'hell' : 'dunkel' }); await befehl('testwerte', { werte: null })
        const q = await js(`ansichtAktuell().plaetze.filter((p) => p.w && p.w !== 'leer').map((p) => { const q = platzInfo(p, luaStil()); return [p.w, q.zustand ?? (q.zeit ? 754 : Number(q.zahlText.replace(',', '.'))), q.st === null ? '-' : q.st, q.zusatz] })`)
        await befehl('testwerte', { werte: Object.fromEntries(q.map(([k, v]) => [k, v])) })
        await vergleiche(B, H, hell, 'Preset', q.map(([k, v, z]) => `${k}=${v}=${z}`))
      }
      // eigenes Projekt: Wert mit Grenze in allen Darstellungen, zweiter Wert mit eigener Farbe und Zusatzzeile
      const y0 = B === 800 ? 60 : 38, ph = B === 800 ? 172 : 127, ph2 = B === 800 ? 172 : 109, plaetze = []   // Kurve breiter (Mindestgrösse)
      DAR.forEach((d, i) => plaetze.push({ x: 4 + i * 146, y: y0, b: i === 4 ? 188 : 143, h: ph, w: f.u[0], darstellung: d, titel: 'AB', zusatz: i % 2 ? 'keine' : 'min' }))
      DAR.forEach((d, i) => plaetze.push({ x: 4 + i * 146, y: y0 + ph + 2, b: i === 4 ? 188 : 143, h: ph2, w: f.o[0], darstellung: d, titel: 'CD', zusatz: i % 2 ? 'max' : 'keine', ...(i > 1 ? { farbe: [230, 200, 40] } : {}) }))
      for (const hell of [false, true]) {
        await befehl('design', { wert: hell ? 'hell' : 'dunkel' })
        for (const st of [0, 1, 2]) {
          const z = f.z[Math.min(st, f.z.length - 1)] || null
          const pl = z ? [...plaetze.slice(0, 9), { ...plaetze[9], w: z[0], darstellung: 'status', farbe: undefined, zusatz: 'keine' }] : plaetze
          await js(`(() => { const p = ${JSON.stringify(pl)}; ansichtAktuell().plaetze = p; st.projekt.grenzen = { '${f.u[0]}': { richtung: beschreibung().werte.find((w) => 'lua:' + w.s === '${f.u[0]}').grenzeRichtung, warnung: 50, alarm: 40 } }; geaendert(); return 0 })()`)
          // Werte so legen, dass 50/40 den gewünschten Zustand gibt
          const x = [f.u[1][0], 45, 5][st]
          const werte = { [f.u[0]]: x, [f.o[0]]: f.o[1], ...(z ? { [z[0]]: z[1] } : {}) }
          await befehl('testwerte', { werte })
          const frei = await js(`ueberwacht('${f.o[0]}')`)
          await vergleiche(B, H, hell, `st${st}`, [`${f.u[0]}=${x}=${st}`, `${f.o[0]}=${f.o[1]}=${frei ? 0 : '-'}`, ...(z ? [`${z[0]}=${z[1]}=-`] : [])])
        }
      }
    }
    // Gas Engine: Balken grün nur mit wirksamer Grenze, sonst Akzent (aus, leerer Eintrag, 0)
    if (lua.startsWith('gas')) {
      await befehl('ansicht', { breite: 800, hoehe: 480 }); await befehl('design', { wert: 'dunkel' })
      const streifen = {}
      for (const [was, g] of [['aus', { aus: true }], ['leer', {}], ['0', { warnung: 0, alarm: 0 }], ['nur Alarm', { warnung: 0, alarm: 5 }]]) {
        await js(`(() => { ansichtAktuell().plaetze = ${JSON.stringify(['lua:tank_proz', 'lua:rpm', 'lua:akku1_zelle'].map((w, i) => ({ x: 8 + i * 210, y: 60, b: 200, h: 170, w, darstellung: 'zahl', titel: 'AB', zusatz: 'keine' })))}; st.projekt.grenzen = { 'lua:tank_proz': ${JSON.stringify(g)}, 'lua:rpm': ${JSON.stringify(was === 'nur Alarm' ? { warnung: 0, alarm: 9000 } : g)}, 'lua:akku1_zelle': ${JSON.stringify(was === 'nur Alarm' ? { warnung: 0, alarm: 3.3 } : g)} }; geaendert(); return 0 })()`)
        const werte = { 'lua:tank_proz': 55, 'lua:rpm': 5000, 'lua:akku1_zelle': 3.9 }
        await befehl('testwerte', { werte })
        streifen[was] = await js(`ansichtAktuell().plaetze.map((p) => platzInfo(p, luaStil()).st)`)
        await vergleiche(800, 480, false, `Grenze ${was}`, Object.entries(werte).map(([k, v]) => `${k}=${v}=0`), was === '0' || was === 'nur Alarm')
      }
      assert.deepStrictEqual([streifen.aus, streifen['0'], streifen['nur Alarm']], [[null, null, null], [null, null, null], [0, 0, 0]])
    }
    await befehl('design', { wert: 'dunkel' }); await befehl('testwerte', { werte: null }); await schlaf(50)
    if (process.env.LUA_STUDIO_ZEIGEN) console.log(schlecht.join('\n'))
    assert.strictEqual(schlecht.length, 0, `${schlecht.length} Abweichungen, erste: ${schlecht[0]}`)
  })
}
