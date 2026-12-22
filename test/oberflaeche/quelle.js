'use strict'
// Modelle einer Quelle (Ordner mit Info-Dateien)
module.exports = ({ js, befehl, neu, oeffne, schlaf, ziel, info, quelle, UD, SRC, fs, path, assert, test }) => {
  const S = require(path.join(SRC, 'studio', 'studio')), F = require(path.join(SRC, 'format', 'format'))
  const b = S.beschreibungenLaden(path.join(SRC, 'luas')).electric
  const datei = (o, k, d) => fs.writeFileSync(path.join(o, `${k}.electric.lua`), typeof d === 'string' ? d : F.dateiText(d))

  test('älteres Lua auf der Funke: Grenzen der Akkuart in der Datei, Hinweis auf die neuere Version', async () => {
    const o = ziel('q-alt')
    await quelle(o, [info('AltGl', { lua: 'glider', luaVersion: '0.11.0', formate: [1] }), info('AltGas', { lua: 'gas_ecu', luaVersion: '1.18.0', formate: [1] }), info('NeuGl', { lua: 'glider', luaVersion: '0.11.1', formate: [1] }), info('OhneV', { luaVersion: undefined })])
    for (const [k, lua, v] of [['AltGl', 'glider', '0.11.0'], ['AltGas', 'gas_ecu', '1.18.0'], ['NeuGl', 'glider', '0.11.1']]) {
      await oeffne(k); await schlaf(300); await js(`st.projekt.einstellungen.a1_typ = 3; grenzenZeigen(); geaendert(); schrittSetzen(4); 0`); await schlaf(400)
      const alt = k !== 'NeuGl', satz = await js(`$('meldezeile').textContent`)
      assert.strictEqual(satz === await js('luaNeuerSatz()') && satz.includes(v), alt, satz)
      const tabelle = await js(`(() => { const g = werkGrenzen()['lua:akku1_zelle']; return [g.warnung, g.alarm] })()`)
      await js('uebertragenStart().then(() => 0)')
      const g = F.lesen(fs.readFileSync(path.join(o, `${k}.${lua}.lua`), 'utf8')).grenzen || {}
      assert.deepStrictEqual(g['lua:akku1_zelle'], alt ? { warnung: 1.15, alarm: 1.05 } : undefined); assert.deepStrictEqual(tabelle, [1.15, 1.05])
      assert.ok(!(await js(`$('schritte').textContent`)).includes((await js(`t('versionUnbekannt')`)).split('{')[0]))
      assert.deepStrictEqual(await js('st.projekt.grenzen'), {})
    }
    // Version unbekannt: Hinweis beim Übertragen und beim Speichern als Datei
    const hinweis = async () => (await js(`$('schritte').textContent`)).includes((await js(`t('versionUnbekannt')`)).split('{')[0])
    await oeffne('OhneV'); await schlaf(300); await js('schrittSetzen(4); uebertragenStart().then(() => 0)'); assert.ok(await hinweis())
    await neu('gas_ecu', 'OhneFunke'); await befehl('speichernDatei', { pfad: path.join(o, 'x.lua') }); assert.ok(await hinweis())
  })

  test('vorhandene Studio-Datei im Ziel wird übernommen statt überschrieben', async () => {
    const o = ziel('q-uebernehmen')
    datei(o, 'Fremd', { format: 1, studio: '0.18.0', einstellungen: { kapaz: 3300 }, grenzen: { 'lua:strom': { richtung: 'ueber', warnung: 45, alarm: 55 } }, ansichten: [] })
    datei(o, 'Defekt', 'return { format = ')
    await quelle(o, [info('Fremd'), info('Defekt'), info('Leer')])
    await oeffne('Fremd'); await schlaf(600)
    assert.deepStrictEqual(await js(`[st.projekt.einstellungen.kapaz, st.projekt.grenzen['lua:strom'].alarm, st.schritt, $('meldezeile').textContent === t('dateiUebernommen')]`), [3300, 55, 3, true])
    assert.strictEqual(JSON.parse(fs.readFileSync(path.join(UD, 'Studio', 'modelle', 'X18RS', 'Fremd.electric.json'), 'utf8')).einstellungen.kapaz, 3300)
    await oeffne('Defekt'); await schlaf(600); assert.ok(await js(`$('meldezeile').textContent === t('dateiKaputt')`))
    // Projekt am PC kaputt und Datei im Ziel übernommen bzw. auch kaputt: beide Meldungen
    const pc = (k) => path.join(UD, 'Studio', 'modelle', 'X18RS', `${k}.electric.json`)
    await oeffne('Defekt'); await schlaf(500)
    fs.writeFileSync(pc('Fremd'), '{'); await oeffne('Fremd'); await schlaf(500)
    assert.ok(await js(`['projektKaputtKopie', 'dateiUebernommen'].every((k) => $('meldezeile').textContent.includes(t(k)))`))
    assert.strictEqual(await js('st.projekt.einstellungen.kapaz'), 3300)
    fs.writeFileSync(pc('Defekt'), '{'); await oeffne('Defekt'); await schlaf(500)
    assert.ok(await js(`['projektKaputt', 'dateiKaputt'].every((k) => $('meldezeile').textContent.includes(t(k)))`))
    // Ziel nicht lesbar: Modell nicht mit Werkwerten öffnen
    fs.mkdirSync(path.join(o, 'Leer.electric.lua'))
    await oeffne('Leer'); assert.strictEqual(await js('st.m.kennung'), 'Defekt')
  })
}
