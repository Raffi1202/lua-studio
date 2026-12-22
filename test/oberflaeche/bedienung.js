'use strict'
module.exports = ({ js, neu, oeffne, schlaf, ziel, info, quelle, befehl, stoer, fenster, UD, assert, test }) => {
  test('«Für alle Modelle» gilt nach dem Modellwechsel nicht mehr', async () => {
    await quelle(ziel('b-alle'), [info('Eins'), info('Zwei')])
    await oeffne('Eins'); await js(`$('fuerAlle').value = 'alle'; $('fuerAlle').dispatchEvent(new Event('change')); 0`)
    assert.strictEqual(await js('zielKennung()'), 'Standard')
    await oeffne('Zwei'); assert.strictEqual(await js('zielKennung()'), 'Zwei')
  })

  test('Vorlage ersetzen nur nach Rückfrage', async () => {
    await neu('electric', 'Vorlagen')
    const speichere = (n, w) => js(`(async () => { st.projekt.einstellungen.kapaz = ${w}; $('vorlageName').value = ${JSON.stringify(n)}; await vorlageSpeichern(); return (await api.studio('vorlageLaden', { lua: 'electric', name: ${JSON.stringify(n)} })).daten.einstellungen.kapaz })()`)
    assert.strictEqual(await speichere('Höhe', 1111), 1111); assert.strictEqual((await js('__fragen')).length, 0)
    await js('__antwort = false; 0'); assert.strictEqual(await speichere('Höhe', 2222), 1111)
    await js('__antwort = true; 0'); assert.strictEqual(await speichere('Höhe', 3333), 3333); assert.strictEqual((await js('__fragen')).length, 2)
  })

  test('Presetwechsel fragt, wenn eigene Titel, Farben oder Schmuck verloren gingen, sonst nicht', async () => {
    await neu('electric', 'Presets')
    const waehle = async (s) => { await js(`__fragen.length = 0; schrittSetzen(2); document.querySelector('[data-preset="${s}"]').click(); 0`); await schlaf(500); return (await js('__fragen')).length }
    for (const s of ['gross', 'viele', 'original']) assert.strictEqual(await waehle(s), 0, s)
    for (const aendern of [`ansichtAktuell().plaetze[0].titel = 'X'`, `ansichtAktuell().plaetze[1].farbe = [1, 2, 3]`, `ansichtAktuell().plaetze[1].max = 77`, `ansichtAktuell().plaetze[1].stufen = [{ ab: 1, farbe: [1, 2, 3] }]`, `ansichtAktuell().deko = [{ art: 'linie', x: 10, y: 90, b: 20, h: 0 }]`]) {
      await js(`${aendern}; geaendert(); 0`)
      assert.strictEqual(await waehle('gross'), 1, aendern); assert.strictEqual(await waehle('original'), 0)
    }
    // auch bei den übrigen Luas ohne Eigenes keine Frage
    for (const lua of ['heli', 'jet', 'glider', 'dlg']) {
      await neu(lua, `P ${lua}`)
      for (const s of await js('st.presets.map((p) => p.s).reverse()')) assert.strictEqual(await waehle(s), 0, `${lua} ${s}`)
    }
  })

  test('480 × 272: Presets, Plätze und «Neues Modell»', async () => {
    await quelle(ziel('b-272'), [info('Klein', { funke: 'X10', fenster: [{ breite: 480, hoehe: 272 }] })])
    await oeffne('Klein')
    assert.ok(await js('ansichtAktuell().breite === 480 && ansichtAktuell().hoehe === 272 && ansichtAktuell().plaetze.length > 8'))
    await js('schrittSetzen(2); 0'); assert.strictEqual(await js(`document.querySelectorAll('[data-preset]').length`), 3)
    assert.strictEqual(await js('anordnungPruefen(ansichtAktuell()).size'), 0)
    const r = await js(`api.studio('vorbereitetNeu', { gruppe: 'XS', lua: 'jet', modellname: 'Klein 2' })`)
    assert.ok(r.ok); assert.deepStrictEqual(r.modell.info.fenster, [{ breite: 480, hoehe: 272 }])
  })

  test('kaputte Sensorliste in der Info-Datei: Modell öffnet trotzdem', async () => {
    await quelle(ziel('b-sensoren'), [info('Objekt', { sensoren: { a: 1 } }), info('Null', { sensoren: [null, { appId: 256, sub: 0, name: 'Alt', phys: 1 }] })])
    for (const k of ['Objekt', 'Null']) { await oeffne(k); assert.strictEqual(await js('st.m.kennung'), k) }
    assert.strictEqual(await js(`werteListe().filter((w) => w.sensor).length`), 1)
  })

  test('Links: nur http(s) im Browser, das Fenster bleibt auf der Oberfläche', async () => {
    const url = fenster().webContents.getURL()
    stoer.geoeffnet.length = 0
    await js(`window.open('https://example.com/'); window.open('file:///etc/hosts'); window.open('smb://example.com/x'); location.href = 'https://example.com/weg'; 0`)
    await schlaf(500)
    assert.deepStrictEqual(stoer.geoeffnet, ['https://example.com/']); assert.strictEqual(fenster().webContents.getURL(), url)
  })

  test('zweiter Programmstart mit demselben Datenordner beendet sich', async () => {
    const env = { ...process.env, LUA_STUDIO_DATEN: UD }; delete env.ELECTRON_RUN_AS_NODE
    const p = require('child_process').spawn(process.execPath, [require('path').join(__dirname, 'zweiter-start.cjs'), process.env.LUA_STUDIO_SRC || ''], { env })
    let aus = ''; p.stdout.on('data', (d) => { aus += d })
    const code = await Promise.race([new Promise((r) => p.on('exit', r)), schlaf(8000).then(() => { p.kill(); return 'lief weiter' })])
    assert.strictEqual(code, 0); assert.ok(aus.includes('Lua-Studio läuft schon'))
  })
}
