'use strict'
// Übertragen auf eine nachgebildete Funke
module.exports = ({ js, oeffne, schlaf, info, verbinden, neu, ziel, stoer, fenster, SRC, path, assert, test }) => {
  const de = require(path.join(SRC, 'sprachen', 'de.json'))
  const infos = (...k) => Object.fromEntries(k.map((n) => [`${n}.electric.info.json`, JSON.stringify(info(n))]))
  const start = `document.querySelector('[data-unter="uebertragen"]').click(); schrittSetzen4(); 0`.replace('schrittSetzen4()', `document.querySelector('[data-schritt="4"]').click()`)
  const druecken = async (ms = 900) => { await js(start); await schlaf(300); await js(`__fragen.length = 0; $('uebertragenKnopf').click(); 0`); await schlaf(ms) }
  const schritte = () => js(`[...document.querySelectorAll('#schritte li')].map((x) => x.textContent)`)

  test('Funke: Modell laden nur nach Rückfrage, nicht bei laufender HF', async () => {
    const f = await verbinden(infos('Alpha', 'Gamma'))
    await oeffne('Alpha'); await druecken()
    assert.deepStrictEqual(f.geladen, ['/models/a.bin'])
    assert.ok((await js('__fragen')).some((x) => x === de.modellLadenFrageHf.replace('{modell}', 'Alpha')))
    f.emit('zustand', { flugphase: 0, hfAktiv: false, lichtAn: true }); await js('__antwort = false; 0'); await druecken()
    assert.ok((await js('__fragen')).some((x) => x === de.modellLadenFrage.replace('{modell}', 'Alpha')))
    assert.strictEqual(f.geladen.length, 1); assert.ok((await schritte()).includes(de.f_u_modellSelbstLaden))
    f.emit('zustand', { flugphase: 0, hfAktiv: true, lichtAn: true }); await js('__antwort = true; 0'); await druecken()
    assert.strictEqual(f.geladen.length, 1); assert.ok((await schritte()).includes(de.f_u_modellHfAktiv)); assert.ok(!(await js('__fragen')).length)
  })

  test('Funke: Schreibfehler als Text, Knopf danach wieder frei', async () => {
    await verbinden({ ...infos('Alpha'), 'Alpha.electric.lua': 'return { format = 1 }' }, { schreiben: (p, n) => (n === 1 ? -4 : 0) })
    await oeffne('Alpha'); await druecken()
    const s = await schritte()
    assert.ok(s.some((x) => x.includes(de.f_u_schreibenFehlerAlt))); assert.ok(!s.some((x) => /[a-z]\|/.test(x)), JSON.stringify(s))
    assert.strictEqual(await js(`$('uebertragenKnopf').disabled`), false)
  })

  test('Übertragen läuft: Knopf bleibt gesperrt, kein zweites, Fenster bleibt offen', async () => {
    await neu('electric', 'Sperre'); const o = ziel('u-sperre')
    await js(`(async () => { await api.studio('ordnerWaehlen', ${JSON.stringify(o)}); st.exportSpec = { art: 'ordner', pfad: ${JSON.stringify(o)}, text: 'T' }; return 0 })()`)
    stoer.ms = 1500; await druecken(400)
    await js('pruefen().then(() => 0)'); await js(`document.querySelector('[data-schritt="4"]').click(); 0`); await schlaf(200)
    assert.strictEqual(await js(`$('uebertragenKnopf').disabled`), true)
    await js('uebertragenStart(); 0'); fenster().close(); await schlaf(300)
    assert.ok(!fenster().isDestroyed()); assert.strictEqual(await js(`$('meldezeile').textContent`), de.laeuftNoch)
    await schlaf(1500)
    assert.strictEqual((await schritte()).filter((x) => x.includes(de.f_u_geschrieben)).length, 1); assert.strictEqual(await js(`$('uebertragenKnopf').disabled`), false)
  })
}
