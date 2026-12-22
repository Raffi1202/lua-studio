'use strict'
// Rechnen mit Projekten, ohne Oberfläche: läuft im Hauptprozess (require) und in der Oberfläche (window.PROJEKT).
;(function () {
  const istObjekt = (o) => !!o && typeof o === 'object' && !Array.isArray(o)
  const gleich = (a, b) => JSON.stringify(a) === JSON.stringify(b)
  const kopie = (o) => (o === undefined ? undefined : JSON.parse(JSON.stringify(o)))

  // Nach dem Übertragen: Das Ergebnis enthält die Änderungen der Funke, «jetzt» vielleicht neuere Eingaben des Users.
  // Je Feld gilt das Ergebnis nur dort, wo es vom gesendeten Stand abweicht und der User seither nichts geändert hat.
  function zusammenfuehren(gesendet, jetzt, ergebnis) {
    const r = kopie(jetzt)
    for (const teil of ['einstellungen', 'grenzen']) {
      const g = gesendet[teil] || {}, j = jetzt[teil] || {}, e = ergebnis[teil] || {}
      r[teil] = r[teil] || {}
      for (const k of new Set([...Object.keys(g), ...Object.keys(e)])) {
        if (gleich(g[k], e[k]) || !gleich(g[k], j[k])) continue
        if (e[k] === undefined) delete r[teil][k]; else r[teil][k] = kopie(e[k])
      }
    }
    return r
  }

  // ---------- Grenzwerte ----------
  // Im Projekt steht nur, was der User selbst gesetzt hat (grenzenStand 2, ab 0.18.1):
  //   warnung/alarm: Zahl = eigene Grenze, false = Stufe aus, fehlt = Werkgrenze des Luas
  //   aus: true = ganz aus, false = eingeschaltet, obwohl ab Werk aus; ansage/vibration/beiMotorAus: fehlt = wie ab Werk
  // In der Studio-Datei heisst eine fehlende Stufe neben einer Zahl «aus» (Format v1 §6.5); grenzenDatei übersetzt.
  const STUFEN = ['warnung', 'alarm']
  const zahl = (v) => typeof v === 'number' && Number.isFinite(v)

  // Was die Beschreibungen nicht sagen (aus felder.lua/kern.lua der Luas, test/grenzen.test.js vergleicht mit den Luas):
  // art: Werkgrenzen je Akkuart, je Wert { Wert, Einstellung der Akkuart, Einstellung der Zellenzahl (Grenze je Zelle), Stufen,
  //   skala: Balkenbereich ohne eigenes Min/Max, wo er im Lua der Akkuart folgt (Zahlen oder Namen der Einstellungen) }
  // nur: Werte, die im Lua nur eine Stufe haben. max: höchste Grenze im Menü (mal Zellenzahl, wo je Zelle)
  // vibration: ohne Eintrag gilt die allgemeine Einstellung «vibration»
  // artAb: Version, ab der Grenzen (und Skala) im Lua der Akkuart der Studio-Datei folgen; davor schreibt das Studio sie aus
  // teiler: So speichert das Lua die Grenze (Rohwert mal Teiler, gerundet). Unter 1 schaltet Gas Engine sie aus, Electric,
  //   Jet und DLG heben sie auf 1. Heli und Glider überwachen dann im angezeigten Wert, darum dort kein Eintrag.
  const ZELLE = { 1: [3.5, 3.3], 2: [3.1, 2.9], 3: [1.15, 1.05] }
  const dreiAkkus = (mehr) => [1, 2, 3].map((i) => ({ wert: `lua:akku${i}_zelle`, art: `a${i}_typ`, stufen: ZELLE, ...mehr }))
  const GAS = {
    teiler: { 'lua:cht_max': 1, 'lua:cht_diff': 1, 'lua:rpm': 1, 'lua:druck': 10, 'lua:ecu_v': 10, 'lua:tank_proz': 1, 'lua:restzeit': 1, 'lua:akku1_zelle': 100,
      'lua:akku2_zelle': 100, 'lua:akku3_zelle': 100, 'lua:akku_diff': 100, 'lua:kanalstrom_max': 10, 'lua:rx1_rssi': 1 },
    art: dreiAkkus({ skala: { 1: ['z_leer', 'z_voll'], 2: [2.8, 3.6], 3: [1, 1.45] } }),
    nur: { 'lua:restzeit': 'alarm', 'lua:cht_diff': 'warnung', 'lua:akku_diff': 'warnung' },
    max: { 'lua:cht_max': 600, 'lua:cht_diff': 300, 'lua:rpm': 30000, 'lua:druck': 999.9, 'lua:ecu_v': 30, 'lua:tank_proz': 100, 'lua:restzeit': 120,
      'lua:akku1_zelle': 5, 'lua:akku2_zelle': 5, 'lua:akku3_zelle': 5, 'lua:akku_diff': 2, 'lua:kanalstrom_max': 50, 'lua:rx1_rssi': 100 },
  }
  const LUA = {
    electric: { vibration: true,
      teiler: { 'lua:akku_proz': 1, 'lua:zelle': 100, 'lua:zelle_diff': 100, 'lua:reglertemp': 1, 'lua:strom': 1, 'lua:verbraucht_proz': 1, 'lua:bec': 10, 'lua:hoehe': 1, 'lua:rssi': 1, 'lua:lq': 1 },
      art: [{ wert: 'lua:zelle', art: 'akkuart', stufen: { 1: [3.5, 3.3], 2: [3.5, 3.3], 3: [3, 2.8], 4: [3.2, 3], 5: [1.1, 1] } }],
      max: { 'lua:akku_proz': 100, 'lua:zelle': 4.5, 'lua:zelle_diff': 1, 'lua:reglertemp': 200, 'lua:strom': 999, 'lua:verbraucht_proz': 100, 'lua:bec': 20, 'lua:hoehe': 5000, 'lua:rssi': 120, 'lua:lq': 100 } },
    heli: { art: [{ wert: 'lua:zelle', art: 'akkutyp', stufen: { 1: [3.6, 3.5], 2: [3.6, 3.5], 3: [3.1, 3] } }] },
    jet: { vibration: true,
      teiler: { 'lua:egt': 1, 'lua:kraftstoff_proz': 1, 'lua:ecu_akku': 100, 'lua:rx_akku': 100, 'lua:rx_akku_2': 100, 'lua:empfang': 1, 'lua:empfang_2': 1, 'lua:hoehe': 1, 'lua:speed': 1 },
      art: [{ wert: 'lua:ecu_akku', art: 'ecu_art', zellen: 'ecu_zellen', stufen: { 1: [3.7, 3.5], 2: [3.1, 3], 3: [3.4, 3.2], 4: [1.15, 1.1] } }],
      max: { 'lua:egt': 1200, 'lua:kraftstoff_proz': 100, 'lua:ecu_akku': 4.5, 'lua:rx_akku': 20, 'lua:rx_akku_2': 20, 'lua:empfang': 120, 'lua:empfang_2': 120, 'lua:hoehe': 5000, 'lua:speed': 1500 } },
    dlg: { vibration: true, teiler: { 'lua:altitude': 1, 'lua:rx_battery': 10, 'lua:signal': 1 }, max: { 'lua:altitude': 2000, 'lua:rx_battery': 20, 'lua:signal': 100 } },
    glider: { artAb: '0.11.1', art: dreiAkkus({ skala: { 1: [3.3, 4.2], 2: [2.8, 3.6], 3: [1, 1.45] } }) },
    gas_ecu: { ...GAS, artAb: '1.18.1' },
    gas_carb: { ...GAS, artAb: '0.18.1' },
  }
  // Kennt das Lua in dieser Version die Grenzen je Akkuart noch nicht? Ohne Version (unbekannt): nein
  function ohneArt(lua, version) {
    const ab = (LUA[lua] || {}).artAb
    if (!ab || !version) return false
    const x = String(version).split('.').map(Number), y = ab.split('.').map(Number)
    for (let i = 0; i < 3; i++) if ((x[i] || 0) !== y[i]) return (x[i] || 0) < y[i]
    return false
  }
  const nurStufe = (lua, k) => ((LUA[lua] || {}).nur || {})[k] || null
  const einstellung = (b, einst, s) => {
    if (einst && einst[s] !== undefined) return einst[s]
    const e = ((b && b.einstellungen) || []).find((x) => x && x.s === s)
    return e ? e.werk : undefined
  }
  // Eintrag der Tabelle art für einen Wert, und Zellenzahl, mit der seine Grenze malgenommen wird
  const artVon = (lua, k) => ((LUA[lua] || {}).art || []).find((a) => a.wert === k)
  const zellen = (b, einst, A) => { if (!A || !A.zellen) return 1; const n = Number(einstellung(b, einst, A.zellen)); return Number.isInteger(n) && n >= 1 ? n : 2 }
  const rund = (x) => Number(x.toFixed(4))
  // Anpassung eines überwachten Werts, wie das Lua sie nimmt (negativer Faktor gilt dort nicht, ausser beim Glider)
  function anpassung(lua, werte, k) {
    const a = werte && werte[k]
    const f = a && zahl(a.faktor) ? a.faktor : 1, v = a && zahl(a.versatz) ? a.versatz : 0
    if (f < 0 && lua !== 'glider') return lua === 'heli' ? { f: 1, v } : { f: 1, v: 0 }
    return { f, v }
  }

  // Werkgrenzen, die im Lua mit diesen Einstellungen wirklich gelten, in der angezeigten Einheit
  function werkGrenzen(b, einst, werte) {
    const lua = b && b.lua, L = LUA[lua] || {}
    const r = kopie((b && b.standard && b.standard.grenzen) || {})
    for (const A of L.art || []) if (r[A.wert]) {
      const s = A.stufen[einstellung(b, einst, A.art)] || A.stufen[1], n = zellen(b, einst, A)
      r[A.wert].warnung = rund(s[0] * n); r[A.wert].alarm = rund(s[1] * n)
    }
    const vib = L.vibration ? einstellung(b, einst, 'vibration') !== false : true
    for (const [k, g] of Object.entries(r)) {
      const { f, v } = anpassung(lua, werte, k)
      for (const x of STUFEN) if (zahl(g[x])) g[x] = rund(g[x] * f + v); else delete g[x]
      const nur = nurStufe(lua, k)
      if (nur) delete g[nur === 'alarm' ? 'warnung' : 'alarm']
      g.ansage = true; g.vibration = vib
    }
    return r
  }

  // Gas Engine rechnet Grenzen mit negativem Faktor auf 0, der Alarm fiele still aus: solche Werte dürfen nicht in die Datei
  const faktorGesperrt = (b, k, faktor) => !!b && String(b.lua).startsWith('gas') && zahl(faktor) && faktor < 0 &&
    (b.werte || []).some((w) => w && `lua:${w.s}` === k && !!w.grenzeRichtung)

  // Eintrag des Projekts und Werkgrenze zusammen: was im Lua gilt. Stufe = Zahl oder false (aus)
  function wirksam(g, werk) {
    g = g || {}; werk = werk || {}
    const eigen = STUFEN.some((x) => zahl(g[x]))
    const aus = g.aus === true || (werk.aus === true && g.aus !== false && !eigen)
    const vonWerk = (x) => (zahl(werk[x]) && (werk.aus !== true || g.aus === false) ? werk[x] : false)
    const r = { aus, warnung: false, alarm: false }
    // Nie ohne «aus» abschalten: Sind beide Stufen leer, nimmt das Lua die Werkgrenze
    const stufe = (x) => (zahl(g[x]) ? g[x] : g[x] === false ? false : vonWerk(x))
    if (STUFEN.some((x) => stufe(x) !== false)) for (const x of STUFEN) r[x] = stufe(x)
    else for (const x of STUFEN) r[x] = vonWerk(x)
    for (const x of ['ansage', 'vibration']) r[x] = typeof g[x] === 'boolean' ? g[x] : werk[x] !== false
    r.beiMotorAus = g.beiMotorAus !== false
    return r
  }

  // Grenzen für die Studio-Datei: nur Werte, die der User gesetzt hat. Steht eine Stufe drin, muss die andere dazu
  // (sonst wäre sie im Lua aus). immer = Werte mit immerAlarm, dort hat beiMotorAus keine Wirkung.
  // version = Lua auf der Funke: Ein älteres nähme sonst bei jeder Akkuart seine festen Werkgrenzen (ohneArt).
  function grenzenDatei(projekt, b, immer = [], version) {
    const werk = werkGrenzen(b, projekt.einstellungen, projekt.werte), r = {}
    for (const [k, g] of Object.entries(projekt.grenzen || {})) {
      if (!g || typeof g !== 'object') continue
      const w = wirksam(g, werk[k]), q = {}
      if (g.richtung) q.richtung = g.richtung
      if (g.aus === true) { q.aus = true; for (const x of STUFEN) if (zahl(g[x])) q[x] = g[x] }
      else if (!w.aus && (STUFEN.some((x) => g[x] === false || zahl(g[x])) || (g.aus === false && werk[k] && werk[k].aus))) for (const x of STUFEN) if (w[x] !== false) q[x] = w[x]
      for (const x of ['ansage', 'vibration']) if (typeof g[x] === 'boolean') q[x] = g[x]
      if (g.beiMotorAus === false && !immer.includes(k)) q.beiMotorAus = false
      if (!Object.keys(q).filter((x) => x !== 'richtung').length) continue
      // Mit Eintrag gilt im Lua «Vibration ein», ohne Eintrag die Einstellung: gleich lassen wie angezeigt
      if (q.vibration === undefined && !w.vibration) q.vibration = false
      r[k] = q
    }
    if (ohneArt(b.lua, version)) for (const { wert: k } of LUA[b.lua].art) {
      const q = r[k] || {}, w = wirksam((projekt.grenzen || {})[k], werk[k])
      if (w.aus || STUFEN.some((x) => zahl(q[x]))) continue
      const stufen = Object.fromEntries(STUFEN.filter((x) => w[x] !== false).map((x) => [x, w[x]]))
      if (Object.keys(stufen).length) r[k] = { ...stufen, ...q }
    }
    return r
  }

  // Eintrag aus einer Datei (fehlende Stufe neben einer Zahl = aus) in die Form des Projekts bringen.
  // vergleich: Werkgrenze, mit der ein nicht geänderter Eintrag übereinstimmt; je Stufe: auch einzelne Stufen vergleichen
  function eintragUebernehmen(lua, k, g, vergleich, jeStufe) {
    const w = vergleich || {}, r = {}, s = {}
    for (const x of STUFEN) s[x] = zahl(g[x]) ? g[x] : false
    // Wert auf der Stufe, die das Lua nicht hat: auf die vorhandene legen, wenn diese leer ist
    const nur = nurStufe(lua, k)
    if (nur) { const x = nur === 'alarm' ? 'warnung' : 'alarm'; if (s[nur] === false) s[nur] = s[x]; s[x] = false }
    const hat = STUFEN.some((x) => s[x] !== false), soll = (x) => (zahl(w[x]) ? w[x] : false)
    if (hat && !STUFEN.every((x) => s[x] === soll(x))) {
      for (const x of STUFEN) if ((!nur || x === nur) && (!jeStufe || s[x] !== soll(x))) r[x] = s[x]
    }
    // Ab 0.18.1 steht «aus» nur in der Datei, wenn der User es gesetzt hat (jeStufe): immer behalten
    if (g.aus === true) { if (jeStufe || !w.aus || STUFEN.some((x) => zahl(r[x]))) r.aus = true } else if (w.aus && hat) r.aus = false
    if (!vergleich && g.richtung) r.richtung = g.richtung
    if ((g.ansage !== false) !== (w.ansage !== false)) r.ansage = g.ansage !== false
    if ((g.vibration !== false) !== (w.vibration !== false)) r.vibration = g.vibration !== false
    if (g.beiMotorAus === false) r.beiMotorAus = false
    // Steht nur die Vibration im Eintrag, hat der User sie gesetzt (auch wenn die allgemeine Einstellung gerade gleich ist)
    if (jeStufe && !Object.keys(r).length && !hat && g.aus === undefined && typeof g.vibration === 'boolean') r.vibration = g.vibration
    return Object.keys(r).length ? r : null
  }

  // Projekte und Vorlagen vor 0.18.1: Dort stand jede Werkgrenze als fester Eintrag. Unveränderte Einträge weg,
  // geänderte bleiben ganz erhalten.
  function umstellen(projekt, b) {
    if (!projekt || projekt.grenzenStand === 2 || !b) return projekt
    const fest = (b.standard && b.standard.grenzen) || {}, r = {}
    for (const [k, g] of Object.entries(projekt.grenzen || {})) {
      if (!g || typeof g !== 'object') continue
      const e = fest[k] ? eintragUebernehmen(b.lua, k, g, fest[k], false) : { ...g }
      if (e) r[k] = e
    }
    return { ...projekt, grenzen: r, grenzenStand: 2 }
  }

  // Änderungen vom Sender (.funke.lua, Format v1 §9) über das Projekt legen. Das Lua schreibt immer beide Stufen;
  // eine Stufe gleich der Werkgrenze hat der User nicht geändert.
  function funkeUebernehmen(projekt, daten, b) {
    const p = kopie(projekt)
    if (!istObjekt(daten)) return p
    if (istObjekt(daten.einstellungen)) Object.assign(p.einstellungen, daten.einstellungen)
    // Allgemeine Vibration am Sender umgestellt: Einträge der Studio-Datei behalten ihre (ohne Angabe «ein»). Nur was
    // allein aus .funke.lua kommt und keine Vibration nennt, folgt der allgemeinen Einstellung.
    if ((LUA[b.lua] || {}).vibration && (einstellung(b, projekt.einstellungen, 'vibration') !== false) !== (einstellung(b, p.einstellungen, 'vibration') !== false)) {
      for (const [k, g] of Object.entries(grenzenDatei(projekt, b))) if (typeof (p.grenzen[k] || {}).vibration !== 'boolean') p.grenzen[k] = { ...p.grenzen[k], vibration: g.vibration !== false }
    }
    const werk = werkGrenzen(b, p.einstellungen, p.werte)
    for (const [k, g] of Object.entries(istObjekt(daten.grenzen) ? daten.grenzen : {})) {
      if (!istObjekt(g)) continue
      const e = { ...(p.grenzen[k] || {}) }, w = werk[k]
      const hat = STUFEN.some((x) => zahl(g[x]))
      for (const x of STUFEN) {
        if (nurStufe(b.lua, k) && nurStufe(b.lua, k) !== x) continue
        if (zahl(g[x])) { if (w && !w.aus && Math.abs(g[x] - w[x]) < 2e-4) delete e[x]; else e[x] = g[x] }
        else if (g[x] === false || (g.aus === false && hat)) e[x] = false
      }
      if (g.aus === true) e.aus = true
      else if (g.aus === false || hat) { if (w && w.aus) e.aus = false; else delete e.aus }
      for (const x of ['ansage', 'vibration']) if (typeof g[x] === 'boolean') e[x] = g[x]
      if (g.beiMotorAus === false) e.beiMotorAus = false; else if (g.beiMotorAus === true) delete e.beiMotorAus
      if (!w && (g.richtung === 'unter' || g.richtung === 'ueber')) e.richtung = g.richtung
      if (Object.keys(e).length) p.grenzen[k] = e; else delete p.grenzen[k]
    }
    return p
  }

  // Ergibt diese Grenze (angezeigte Einheit) im Lua 0 oder weniger? Dann gälte sie dort nicht, wie die Tabelle sie zeigt
  function istNull(b, einst, werte, k, x) {
    const T = (LUA[b && b.lua] || {}).teiler
    if (!T || !T[k] || !zahl(x)) return false
    const { f, v } = anpassung(b.lua, werte, k)
    return Math.floor(((x - v) / f) * (T[k] / zellen(b, einst, artVon(b.lua, k))) + 0.5) < 1
  }
  // Was die Vorschau als wirksam zeigen darf: ohne solche Grenzen
  function nullAus(b, einst, werte, k, g) {
    const r = { ...g }
    for (const x of STUFEN) if (istNull(b, einst, werte, k, r[x])) r[x] = false
    return r
  }
  // Werte, deren eigene Grenzen so nicht in die Datei dürfen
  function grenzenNull(projekt, b) {
    return Object.entries(projekt.grenzen || {}).filter(([k, g]) => g && g.aus !== true && STUFEN.some((x) => istNull(b, projekt.einstellungen, projekt.werte, k, g[x]))).map(([k]) => k)
  }

  // Höchste Grenze, die das Menü des Luas kennt, in der angezeigten Einheit (null = keine Grenze bekannt)
  function hoechst(b, einst, werte, k) {
    const L = LUA[b && b.lua] || {}
    if (!L.max || !zahl(L.max[k])) return null
    const { f, v } = anpassung(b.lua, werte, k)
    return rund(L.max[k] * zellen(b, einst, artVon(b.lua, k)) * f + v)
  }

  // Balkenbereich eines Werts ohne eigenes Min/Max: aus der Akkuart, wo das Lua es so macht, sonst aus der Beschreibung
  function skala(b, einst, k) {
    const A = artVon(b && b.lua, k), s = A && A.skala && (A.skala[einstellung(b, einst, A.art)] || A.skala[1])
    if (s) {
      const [min, max] = s.map((x) => (zahl(x) ? x : einstellung(b, einst, x)))
      if (zahl(min) && zahl(max)) return { min, max: max > min ? max : rund(min + 0.1) }     // voll nicht über leer: wie im Lua leer + 0.1
    }
    const def = ((b && b.werte) || []).find((w) => `lua:${w.s}` === k) || {}
    return { min: zahl(def.min) ? def.min : 0, max: zahl(def.max) ? def.max : 100 }
  }
  // Balkenbereich eines Platzes: Die meisten Luas nehmen min und max nur zusammen. Fehlt eines, gilt das ab Werk,
  // wie die Vorschau es zeigt.
  function bereich(p, b, einst) {
    const s = skala(b, einst, p.w)
    return { min: zahl(p.min) ? p.min : s.min, max: zahl(p.max) ? p.max : s.max }
  }

  // Älteres Lua (ohneArt): Akku-Plätze ohne eigenes Min/Max bekommen den Bereich der Akkuart, den die Vorschau zeigt.
  // Beim Zurücklesen einer solchen Datei fallen sie wieder weg, damit der Balken der Akkuart folgt.
  const skalaWert = (b, k) => !!(artVon(b.lua, k) || {}).skala
  function platzFuerVersion(p, b, einst, version) {
    return ohneArt(b.lua, version) && skalaWert(b, p.w) && !zahl(p.min) && !zahl(p.max) ? { ...p, ...skala(b, einst, p.w) } : p
  }
  function platzAusDatei(p, b, einst, version) {
    if (!p || !ohneArt(b.lua, version) || !skalaWert(b, p.w)) return p
    const s = skala(b, einst, p.w)
    if (p.min !== s.min || p.max !== s.max) return p
    const { min: _a, max: _b, ...q } = p
    return q
  }

  const PROJEKT = { ohneArt, istNull, grenzenNull, platzFuerVersion, platzAusDatei, bereich, skala, faktorGesperrt, zusammenfuehren, STUFEN, nurStufe, werkGrenzen, wirksam, nullAus, grenzenDatei, eintragUebernehmen, umstellen, funkeUebernehmen, hoechst }
  if (typeof module !== 'undefined' && module.exports) module.exports = PROJEKT
  else window.PROJEKT = PROJEKT
})()
