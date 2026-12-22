'use strict'
// Reiter «Grenzen und Einstellungen»: Tabelle zeigt, was im Lua gilt; gespeichert wird nur, was der User setzt
module.exports = ({ js, befehl, neu, oeffne, lies, schlaf, ziel, D, SRC, fs, path, assert, test }) => {
  // Feld einer Grenze: Spalte 0 Warnung, 1 Alarm
  const feld = (k, i) => js(`(() => { const e = document.querySelector('#tabGrenzen tr[data-k="${k}"]').querySelectorAll('input[type=number]')[${i}]; return { v: e.value, ph: e.placeholder, zu: e.disabled, titel: e.title } })()`)
  const tippe = (sel, i, wert) => js(`(() => { const e = document.querySelectorAll('${sel} input')[${i}]; e.value = '${wert}'; e.dispatchEvent(new Event('input')); e.dispatchEvent(new Event('change')); return { v: e.value, rot: !!e.style.color } })()`)
  const grenze = (k, i, wert) => tippe(`#tabGrenzen tr[data-k="${k}"]`, i, wert)
  const einst = (s, wert) => tippe(`tr[data-s=${s}]`, 0, wert)
  const waehle = (s, wert) => js(`(() => { const e = document.querySelector('tr[data-s=${s}] select'); e.value = '${wert}'; e.dispatchEvent(new Event('change')) })()`)
  const grenzen = () => js('st.projekt.grenzen')
  const auf = async (lua, name) => { await neu(lua, name); await js(`schrittSetzen(3); unterWechseln('grenzen'); 0`) }

  test('Grenzen folgen Akkuart und Zellenzahl, eigene Werte bleiben', async () => {
    await auf('jet', 'GrenzJet')
    assert.deepStrictEqual([(await feld('lua:ecu_akku', 0)).v, (await feld('lua:ecu_akku', 1)).v], ['7.4', '7'])
    await einst('ecu_zellen', 3); assert.strictEqual((await feld('lua:ecu_akku', 0)).v, '11.1')
    await waehle('ecu_art', 2); assert.strictEqual((await feld('lua:ecu_akku', 1)).v, '9')
    assert.deepStrictEqual(await grenzen(), {})
    await grenze('lua:ecu_akku', 0, '9.6'); await waehle('ecu_art', 1)
    assert.deepStrictEqual([(await feld('lua:ecu_akku', 0)).v, (await feld('lua:ecu_akku', 1)).v], ['9.6', '10.5'])
    // eigene Warnung und Werkgrenze des Alarms passen nicht zusammen: melden
    assert.strictEqual((await js('wertePruefen()')).length, 1)
    // Stufe leeren = diese Stufe aus, beide leer = Werkgrenze
    await grenze('lua:ecu_akku', 1, ''); assert.deepStrictEqual(await grenzen(), { 'lua:ecu_akku': { warnung: 9.6, alarm: false } })
    await grenze('lua:ecu_akku', 0, ''); assert.deepStrictEqual(await grenzen(), {})
    assert.strictEqual((await feld('lua:ecu_akku', 1)).v, '10.5')
    // über dem Menü des Luas: 4,5 V je Zelle
    await grenze('lua:ecu_akku', 0, '14'); assert.strictEqual((await js('wertePruefen()')).length, 1); assert.match((await js('wertePruefen()'))[0], /13[.,]5/)
  })

  test('ab Werk ausgeschaltete Grenze ein- und ausschalten', async () => {
    await auf('heli', 'GrenzHeli')
    const aus = (an) => js(`(() => { const z = document.querySelectorAll('#tabGrenzen tr[data-k="lua:bec"] input[type=checkbox]')[2]; const vor = z.checked; z.checked = ${an}; z.dispatchEvent(new Event('change')); return vor })()`)
    assert.strictEqual(await aus(false), true)
    assert.deepStrictEqual(await grenzen(), { 'lua:bec': { aus: false } }); assert.strictEqual((await feld('lua:bec', 0)).v, '7.2')
    await aus(true); assert.deepStrictEqual(await grenzen(), {})
  })

  test('Gas Engine: Stufe, die das Lua nicht hat, ist gesperrt', async () => {
    await auf('gas_ecu', 'GrenzGas')
    assert.ok((await feld('lua:restzeit', 0)).zu); assert.ok((await feld('lua:cht_diff', 1)).zu); assert.ok(!(await feld('lua:cht_diff', 0)).zu)
    await js(`document.querySelectorAll('#tabGrenzen tr[data-k="lua:restzeit"] input[type=checkbox]')[2].click(); 0`)
    await grenze('lua:restzeit', 1, 5)
    assert.deepStrictEqual(await grenzen(), { 'lua:restzeit': { aus: false, alarm: 5 } })
    await assert.rejects(befehl('grenze', { wert: 'lua:restzeit', warnung: 5 }))
  })

  test('Gas Engine: negativer Faktor wird gemeldet und nicht übernommen', async () => {
    await auf('gas_ecu', 'FaktorGas')
    const faktor = (v) => js(`(() => { const z = [...document.querySelectorAll('#tabWerte tr')].find((r) => r.textContent.startsWith(wertInfo('lua:cht_max').text)), e = z.querySelector('input'); e.value = '${v}'; e.dispatchEvent(new Event('input')); return [!!e.style.color, st.projekt.werte['lua:cht_max'] || null] })()`)
    assert.deepStrictEqual(await faktor(2), [false, { faktor: 2 }]); assert.deepStrictEqual(await faktor(-1), [true, { faktor: 2 }])
    assert.ok((await js(`$('meldezeile').textContent`)).includes(await js(`t('fFaktorNegativ')`)))
    // Feld dazwischen leer: Der letzte gültige Faktor gilt weiter und steht nach der Eingabe wieder im Feld
    await faktor(''); assert.deepStrictEqual(await faktor(-1), [true, { faktor: 2 }])
    const verlassen = () => js(`(() => { const e = [...document.querySelectorAll('#tabWerte tr')].find((r) => r.textContent.startsWith(wertInfo('lua:cht_max').text)).querySelector('input'); e.dispatchEvent(new Event('change')); return [e.value, !!e.style.color] })()`)
    assert.deepStrictEqual(await verlassen(), ['2', false])
    await faktor(''); await verlassen(); assert.deepStrictEqual(await faktor(-1), [true, null]); assert.deepStrictEqual(await verlassen(), ['', false])   // bewusst geleert
    // aus einem bestehenden Projekt: Übertragen gesperrt, mit Grund
    await js(`st.projekt.werte['lua:cht_max'] = { faktor: -1 }; pruefen().then(() => 0)`)
    assert.ok((await js('sperreSatz()')).includes(await js(`t('fFaktorNegativ')`)))
  })

  test('Grenze, die im Lua 0 ergibt: Feld rot, Übertragen gesperrt mit Grund, Balken nicht als überwacht', async () => {
    for (const [lua, k, werte] of [['gas_ecu', 'lua:cht_max', { faktor: 1.8, versatz: 32 }], ['electric', 'lua:strom', null]]) {
      await auf(lua, `Null_${lua}`)
      await js(`st.projekt.werte = ${JSON.stringify(werte ? { [k]: werte } : {})}; grenzenZeigen(); 0`)
      await grenze(k, 0, werte ? 20 : 0); await grenze(k, 1, werte ? 30 : 0); await js('pruefen().then(() => 0)')
      assert.deepStrictEqual(await js(`[...document.querySelectorAll('#tabGrenzen tr[data-k="${k}"] input[type=number]')].map((e) => [!!e.style.color, e.title === t('fGrenzeNull')])`), [[true, true], [true, true]])
      assert.ok((await js('sperreSatz()')).includes(await js(`t('fGrenzeNull')`))); assert.strictEqual(await js(`ueberwacht('${k}')`), null)
      await js(`schrittSetzen(4); 0`); assert.ok(await js(`$('uebertragenKnopf').disabled`)); await js(`schrittSetzen(3); 0`)
    }
  })

  test('Glider: Akkuart ändert Grenzen, Balkenbereich und Platzhalter', async () => {
    await auf('glider', 'ArtGlider'); await js('erweitertSetzen(true); 0')
    const stand = () => js(`(() => { const a = ansichtAktuell(), p = { x: 8, y: 60, b: 200, h: 200, w: 'lua:akku1_zelle', darstellung: 'ring' }; a.plaetze = [p]; st.gewaehlt = 0; eigenschaftenZeigen()
      const f = [...document.querySelectorAll('#eigenschaften input[type=number]')].slice(0, 2).map((e) => e.placeholder); return [...f, platzInfo(p, luaStil()).zahlText] })()`)
    assert.deepStrictEqual(await stand(), ['2.8', '3.6', '3,30'])
    await js(`unterWechseln('grenzen'); 0`); await waehle('a1_typ', 1)
    // Platzhalter gleich nach der Umstellung, ohne neuen Klick
    assert.deepStrictEqual(await js(`[...document.querySelectorAll('#eigenschaften input[type=number]')].slice(0, 2).map((e) => e.placeholder)`), ['3.3', '4.2'])
    assert.deepStrictEqual([(await feld('lua:akku1_zelle', 0)).v, (await feld('lua:akku1_zelle', 1)).v], ['3.5', '3.3'])
    assert.deepStrictEqual((await stand()).slice(0, 2), ['3.3', '4.2']); await js('erweitertSetzen(false); 0')
  })

  for (const lua of ['gas_ecu', 'gas_carb']) test(`${lua}: Balkenbereich folgt Akkuart und «Zellenbalken leer/voll bei»`, async () => {
    await auf(lua, `Art_${lua}`); await js('erweitertSetzen(true); 0')
    await js(`(() => { ansichtAktuell().plaetze = [{ x: 8, y: 60, b: 200, h: 200, w: 'lua:akku1_zelle', darstellung: 'ring' }]; st.gewaehlt = 0; eigenschaftenZeigen(); unterWechseln('grenzen'); return 0 })()`)
    // Platzhalter ohne neuen Klick, dazu Anteil des Balkens beim selben Wert
    const stand = () => js(`(() => { st.testWerte = { 'lua:akku1_zelle': 3.4 }; const r = [...document.querySelectorAll('#eigenschaften input[type=number]')].slice(0, 2).map((e) => e.placeholder), q = platzInfo(ansichtAktuell().plaetze[0], luaStil()); st.testWerte = null; return [...r, q.anteil.toFixed(2)] })()`)
    await waehle('a1_typ', 1); assert.deepStrictEqual(await stand(), ['3', '4.2', '0.33'])
    await einst('z_leer', '3.2'); await einst('z_voll', '4.0'); assert.deepStrictEqual(await stand(), ['3.2', '4', '0.25'])
    await waehle('a1_typ', 2); assert.deepStrictEqual(await stand(), ['2.8', '3.6', '0.75'])
    await waehle('a1_typ', 3); assert.deepStrictEqual((await stand()).slice(0, 2), ['1', '1.45'])
    assert.deepStrictEqual(await js(`['min', 'max'].filter((k) => k in ansichtAktuell().plaetze[0])`), []); await js('erweitertSetzen(false); 0')
  })

  test('Einstellungen: leer = Werkwert, Kommastellen wie im Lua', async () => {
    await auf('electric', 'EinstEl')
    await einst('kapaz', 6000); await einst('kapaz', ''); assert.strictEqual(await js('st.projekt.einstellungen.kapaz'), 4500)
    assert.deepStrictEqual(await einst('kapaz', '6000.5'), { v: '6001', rot: false }); assert.strictEqual(await js('st.projekt.einstellungen.kapaz'), 6001)
    await auf('glider', 'EinstGl')
    const werk = await js(`['vfr_w', 'vfr_a'].map((s) => beschreibung().einstellungen.find((e) => e.s === s).werk)`)
    await einst('vfr_w', ''); await einst('vfr_a', '')
    assert.deepStrictEqual(await js('[st.projekt.einstellungen.vfr_w, st.projekt.einstellungen.vfr_a]'), werk)
  })

  test('bestehendes Projekt: beim Öffnen umgestellt, eigene Grenze bleibt', async () => {
    await neu('electric', 'Bestand'); await neu('electric', 'Anderes')
    const p = path.join(D, 'Bestand.electric.json'), d = lies('Bestand.electric.json')
    d.grenzen = JSON.parse(fs.readFileSync(path.join(SRC, 'luas', 'electric.json'), 'utf8')).standard.grenzen
    d.grenzen['lua:strom'].alarm = 111; delete d.grenzenStand
    fs.writeFileSync(p, JSON.stringify(d))
    await oeffne('Bestand')
    assert.deepStrictEqual(await grenzen(), { 'lua:strom': { warnung: 80, alarm: 111 } })
    // Vorlage aus einer älteren Version
    fs.mkdirSync(path.join(D, '..', '..', 'vorlagen', 'electric'), { recursive: true })
    fs.writeFileSync(path.join(D, '..', '..', 'vorlagen', 'electric', 'Alt.json'), JSON.stringify({ einstellungen: d.einstellungen, werte: {}, grenzen: d.grenzen, ansichten: d.ansichten }))
    await oeffne('Anderes'); await js(`vorlagenZeigen().then(() => { $('vorlage').value = 'Alt'; return vorlageLaden() }).then(() => 0)`)
    assert.deepStrictEqual(await grenzen(), { 'lua:strom': { warnung: 80, alarm: 111 } })
    // der Name der Vorlage kommt nicht ins Projekt
    await js(`(async () => { await api.studio('vorlageSpeichern', { lua: 'electric', name: 'Mit Name', projekt: st.projekt }); await vorlagenZeigen(); $('vorlage').value = 'Mit Name'; await vorlageLaden(); await speichernJetzt() })().then(() => 0)`)
    assert.ok(!('name' in await js('st.projekt'))); assert.ok(!('name' in lies('Anderes.electric.json')))
  })
}
