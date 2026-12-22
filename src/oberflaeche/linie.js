'use strict'
// Einheitliche Linie in Lua-Studio (ab 0.18.0): Raster und Presets mit denselben Zahlen wie linie.lua 1.0.0 der Luas
// (Konzept «Ethos-Luas – einheitliche Linie», Abschnitte 3 und 4; Konzept «Lua-Studio – Design und Bedienung», Abschnitt 6).
// Läuft im Hauptprozess (require) und in der Oberfläche (window.LINIE). Rechnet nur Zahlen, zeichnet nichts.
;(function () {
  const { floor, max, min, round } = Math
  const GRUEN = [139, 194, 24]               // Grün der Linie (Ethos 26.2), gleich in Hell und Dunkel

  // Raster wie Z.layout in linie.lua: Vollbild 800 × 480 (Faktor = kleiner von B/800 und H/480), Kompakt 784 × 316
  // (Faktor = kleiner von B/784 und H/316, kein Zusatzfaktor 0,72 mehr). Die Ringreihe bleibt fest, die unteren
  // Reihen füllen den Rest.
  function layout(W, H) {
    const kompakt = H < W * 0.5 || W < 400 || H < 250
    const s = kompakt ? min(W / 784, H / 316) : min(W / 800, H / 480)
    const L = { W, H, s, kompakt, klein: W < 560, tipp: 32 }
    if (kompakt) {
      L.gp = max(2, floor(5 * s + 0.5))
      L.kh = floor(36 * s)                 // Leiste
      L.y0 = L.kh + L.gp                   // Ringreihe ab y 41
      L.ringH = floor(144 * s)
    } else {
      L.gp = max(3, floor(6 * s + 0.5))
      L.kh = floor(56 * s)                 // Grenze, über der das Lua Studio-Plätze nach unten schiebt
      L.sb = floor(44 * s)                 // Kopfleiste
      L.top = floor(50 * s)                // Oberkante der Meldezeile
      L.mh = floor(26 * s)                 // Höhe der Meldezeile
      L.y0 = L.top + L.mh + L.gp           // Inhalt ab y 82
      L.ringH = floor(196 * s)
    }
    L.spB = (W - 5 * L.gp) / 4             // Spaltenbreite (Vollbild 192,5, Kompakt 189,75)
    return L
  }
  // linke Kante der Spalte i (1 … 4)
  const spalte = (L, i) => L.gp + (i - 1) * (L.spB + L.gp)
  // Fläche wie Z.rund im Lua: x, y, b und h je für sich abgerundet
  const flaeche = (x, y, b, h) => ({ x: floor(x), y: floor(y), b: floor(b), h: floor(h) })

  // Fenstergrössen, in denen die Presets gelten (wie «Original» bisher: X18RS/X20, X14, X18/Twin X Lite)
  const VOLLBILD = [[800, 480], [640, 360], [480, 320]]
  const KOMPAKT = [[784, 316], [630, 258], [472, 210]]
  const WEITERE = [[480, 272]]   // X10 / X12S: Vollbild, das die Beschreibungen (ausser Glider) nicht nennen
  // Mindestgrössen der Darstellungen bei 800 px Breite (Format v1 §7); das Lua verwirft kleinere Plätze
  const MINDEST = { zahl: [90, 50], ring: [110, 110], balken_w: [140, 40], balken_s: [50, 110], kurve: [180, 90], status: [120, 40] }
  const mindestH = (d, W) => round((MINDEST[d] || MINDEST.zahl)[1] * W / 800)

  // Reservierte Flächen nach der Linie (das Lua zeichnet sie selbst): Vollbild Kopfleiste und Meldezeile (y 0 bis
  // Unterkante der Meldezeile), Kompakt die Leiste; dazu im Vollbild 800 × 480 die Zählertaste unten links.
  function reserviert(lua, zaehler) {
    const r = []
    for (const [W, H] of VOLLBILD) {
      const L = layout(W, H)
      r.push({ breite: W, hoehe: H, x: 0, y: 0, b: W, h: L.top + L.mh, was: { de: 'Kopfleiste und Meldezeile', en: 'Top bar and message line' } })
    }
    for (const [W, H] of KOMPAKT) {
      const L = layout(W, H)
      r.push({ breite: W, hoehe: H, x: 0, y: 0, b: W, h: L.kh, was: { de: 'Leiste', en: 'Bar' } })
    }
    if (zaehler) {
      const L = layout(800, 480)
      const fh = max(floor(40 * L.s), L.tipp)
      r.push({ breite: 800, hoehe: 480, ...flaeche(L.gp, L.H - L.gp - fh, L.spB, fh), was: zaehler })
    }
    return r
  }

  // ---------- Presets auf dem Raster (Entscheid 3 A) ----------
  // Ein Platz: Fläche, Wert, Anzeigeart des Platzes, dazu, was zum Wert gehört (Zusatzzeile, Bereich).
  function platz(f, w, d, wertArt) {
    const p = { ...f, w, darstellung: d }
    const a = wertArt && wertArt[w]
    if (a) for (const k of ['zusatz', 'min', 'max', 'farbe']) if (a[k] !== undefined) p[k] = Array.isArray(a[k]) ? [...a[k]] : a[k]
    return p
  }

  // Luas mit Ringreihe (Electric, Heli; Jet, sobald es gemeldet ist). Vollbild nach seite1.lua: Ringreihe,
  // darunter Spalte 1 Grossfeld und Zählertaste, Spalten 2–4 zwei Kachelreihen. Kompakt: vier Ringe, zwei Reihen
  // mit je vier Feldern, das letzte Feld ist der Zähler.
  // art: 'original' | 'gross' | 'viele'; d: { ringe[4], gross, kacheln[6], grosse[3] (für «gross»), oben[8] (für
  // «viele»), kompakt[8], zaehler, wertArt }
  function vollbild(W, H, art, d) {
    const L = layout(W, H), g = L.gp, s = L.s
    const pl = []
    const y2 = L.y0 + L.ringH + g
    const h2 = H - y2 - g
    const fh = max(floor(40 * s), L.tipp)
    // die Zählertaste zeichnet das Lua nur im Vollbild 800 × 480 selbst (Electric); Heli zeichnet in Studio-Ansichten
    // keine, dort ist der Zähler immer ein Platz
    const mitTaste = W === 800 && H === 480 && d.zaehlerTaste !== false
    const zH = mitTaste ? fh : max(fh, mindestH('zahl', W))
    // Grossfeld und Zähler über 1 Spalte (Electric) oder 2 Spalten (Heli: Governor), rechts davon die Kacheln
    const nG = d.grossSpalten || 1, bG = nG * L.spB + (nG - 1) * g
    const rechts = []
    for (let i = nG + 1; i <= 4; i++) rechts.push(i)
    if (art === 'viele') {
      // statt der Ringe zwei Kachelreihen so hoch wie die Kacheln darunter (800 × 480: 92, Abstand 6, y 88 und 186 wie
      // die Skizze im Konzept), an die Reihe darunter angelehnt; höchstens so hoch, dass sie in die Ringreihe passen
      const hf = min((h2 - g) / 2, (L.ringH - g) / 2)
      for (let r = 0; r < 2; r++) for (let i = 1; i <= 4; i++) {
        const y = y2 - (2 - r) * (hf + g)
        pl.push(platz(flaeche(spalte(L, i), y, L.spB, hf), d.oben[r * 4 + i - 1], 'zahl', d.wertArt))
      }
    } else {
      for (let i = 1; i <= 4; i++) pl.push(platz(flaeche(spalte(L, i), L.y0, L.spB, L.ringH), d.ringe[i - 1], 'ring', d.wertArt))
    }
    // Spalte 1: Grossfeld, darunter die Zählertaste (800 × 480 reserviert, sonst ein Platz mit dem Zähler)
    pl.push(platz(flaeche(g, y2, bG, h2 - zH - g), d.gross, d.grossArt || 'balken_w', d.wertArt))
    if (!mitTaste) pl.push(platz(flaeche(g, H - g - zH, bG, zH), d.zaehler, 'zahl', d.wertArt))
    if (art === 'gross') {
      rechts.forEach((c, j) => pl.push(platz(flaeche(spalte(L, c), y2, L.spB, h2 - zH - g), d.grosse[j], 'zahl', d.wertArt)))
    } else {
      const hf = (h2 - g) / 2, n = rechts.length
      for (let i = 1; i <= 2 * n; i++) {
        const col = (i - 1) % n, row = floor((i - 1) / n)
        pl.push(platz(flaeche(spalte(L, rechts[col]), y2 + row * (hf + g), L.spB, hf), d.kacheln[i - 1], 'zahl', d.wertArt))
      }
    }
    return { breite: W, hoehe: H, plaetze: pl }
  }
  function kompakt(W, H, d) {
    const L = layout(W, H), g = L.gp
    const pl = []
    for (let i = 1; i <= 4; i++) pl.push(platz(flaeche(spalte(L, i), L.y0, L.spB, L.ringH), d.ringe[i - 1], 'ring', d.wertArt))
    const y2 = L.y0 + L.ringH + g
    const hf = (H - y2 - 2 * g) / 2
    for (let i = 1; i <= 8; i++) {
      const x = spalte(L, ((i - 1) % 4) + 1), y = y2 + floor((i - 1) / 4) * (hf + g)
      pl.push(platz(flaeche(x, y, L.spB, hf), d.kompakt[i - 1], i === 1 ? (d.kompaktErste || 'balken_w') : 'zahl', d.wertArt))
    }
    return { breite: W, hoehe: H, plaetze: pl }
  }
  // Reservierte Flächen einer Ansicht: aus der Beschreibung, für WEITERE nach denselben Regeln gerechnet
  function reserviertVon(b, W, H) {
    const r = ((b && b.reserviert) || []).filter((x) => x.breite === W && x.hoehe === H)
    if (r.length || !b || !WEITERE.some((g) => g[0] === W && g[1] === H) || !istLinie(b.lua, b.luaVersion)) return r
    const L = layout(W, H), was = { de: 'Kopfleiste und Meldezeile', en: 'Top bar and message line' }
    const band = (y, h, x) => ({ breite: W, hoehe: H, x: 0, y, b: W, h, was: x })
    if (b.lua === 'dlg') { const u = dlgRaster(W, H).unten - L.gp; return [band(0, L.y0, was), band(u, H - u, { de: 'Seitentasten', en: 'Page buttons' })] }
    return [band(0, b.lua.startsWith('gas_') ? gasOben(W, H) : L.top + L.mh, was)]
  }
  function ringPresets(d, eigene) {
    const NAMEN = {
      original: { de: 'Original', en: 'Original' },
      gross: { de: 'Gross', en: 'Large' },
      viele: { de: 'Viele Werte', en: 'Many values' },
    }
    const HINWEIS = {
      original: { de: 'Die Hauptseite des Luas: vier Ringe, darunter Grossfeld und Kacheln.', en: 'The main page of the Lua: four rings, below them the large field and tiles.' },
      gross: { de: 'Vier Ringe, darunter in jeder Spalte ein Grossfeld; grosse Werte.', en: 'Four rings, below them one large field per column; large values.' },
      viele: { de: 'Statt der Ringe zwei Kachelreihen, darunter wie «Original».', en: 'Two rows of tiles instead of the rings, below them like «Original».' },
    }
    return ['original', 'gross', 'viele'].map((art) => ({
      s: art, name: NAMEN[art], hinweis: (eigene && eigene[art]) || HINWEIS[art],
      // Reihenfolge wie die bisherige Vorlage «Original»: 784 × 316, 800 × 480, dann die umgerechneten Grössen
      ansichten: [kompakt(...KOMPAKT[0], d), ...VOLLBILD.map(([W, H]) => vollbild(W, H, art, d)), ...KOMPAKT.slice(1).map(([W, H]) => kompakt(W, H, d)), ...WEITERE.map(([W, H]) => vollbild(W, H, art, d))],
    }))
  }

  // Gas Engine ECU / Carb (seite1.lua, kompakt.lua der Linie). Vollbild: drei Kästen ZYLINDER, DREHZAHL, KRAFTSTOFF
  // (247 / 282 / 247 von 776), darunter die Fusszeile Höhe, Steigen, Speed (56 hoch). Die freie Fläche beginnt bei Gas
  // unter der eigenen Kopfzeile (ansicht.lua «oben»: Vollbild 80 bzw. mindestens 52, Kompakt 36 bzw. mindestens 23).
  // Kompakt: vier Ringe, zwei Reihen mit je vier Feldern wie kompakt.lua.
  function gasOben(W, H) {
    if (H < W * 0.5) return max(23, floor(36 * min(W / 784, H / 316) + 0.5))
    return max(52, floor(80 * min(W / 800, H / 480)))
  }
  function gasVollbild(W, H, d) {
    const L = layout(W, H), g = L.gp, s = L.s
    const top = max(L.y0, gasOben(W, H))
    const fh = floor(56 * s), fy = H - g - fh, h = fy - g - top
    const frei = W - 4 * g, b1 = floor(frei * 247 / 776), b2 = frei - 2 * b1
    const x2 = g + b1 + g, x3 = x2 + b2 + g
    const pl = [
      platz(flaeche(g, top, b1, h), 'lua:cht_max', 'zylinder', d.wertArt),
      platz(flaeche(x2, top, b2, h), 'lua:rpm', 'ring', d.wertArt),
      platz(flaeche(x3, top, b1, h), 'lua:tank_proz', 'tank', d.wertArt),
    ]
    const fb = (W - 4 * g) / 3
    d.fuss.forEach((w, i) => pl.push(platz(flaeche(g + i * (fb + g), fy, fb, fh), w, 'zahl', d.wertArt)))
    return { breite: W, hoehe: H, plaetze: pl }
  }
  function gasPresets(d) {
    return [{ s: 'original', name: { de: 'Original', en: 'Original' },
      hinweis: { de: 'Die Seite «Motor» des Luas: Zylinder, Drehzahl und Kraftstoff, darunter Höhe, Steigen und Speed; kompakt vier Ringe und acht Felder.',
        en: 'The «Engine» page of the Lua: cylinders, RPM and fuel, below them altitude, climb and speed; compact four rings and eight fields.' },
      ansichten: [kompakt(...KOMPAKT[0], { ...d, kompaktErste: 'zahl' }), ...VOLLBILD.map(([W, H]) => gasVollbild(W, H, d)),
        ...KOMPAKT.slice(1).map(([W, H]) => kompakt(W, H, { ...d, kompaktErste: 'zahl' })), ...WEITERE.map(([W, H]) => gasVollbild(W, H, d))] }]
  }

  // Glider (ohne Ringreihe, eigene Aufteilung der Seite 1, Konzept der Linie Abschnitt 5 «Glider»; seite1.lua S.zeichne):
  // oben drei Kacheln 38 / 31 / 31 %, darunter der Verlauf (60 % / 40 % der freien Höhe), unten die Leiste 52 hoch mit
  // bis zu drei Werten. Die Leiste zeichnet das Lua als eine Kachel mit Trennlinien; als Studio-Plätze sind es getrennte
  // Kacheln mit dem Abstand der Linie. Ist die Leiste niedriger als die Mindestgrösse «zahl» (640 × 360: 39 statt 40),
  // nimmt sie die fehlende Höhe vom Verlauf (wie die Zählertaste bei Electric). Kompakt: das Raster der Linie (vier
  // Ringe, zwei Reihen mit je vier Feldern) wie die Kompaktansicht von Glider (kompakt.lua), Feld 1 als Zahl.
  // d: { kacheln[3], verlauf, leiste[1–3], ringe[4], kompakt[8], wertArt }
  function gliderVollbild(W, H, d) {
    const L = layout(W, H), g = L.gp, s = L.s
    const hu = max(max(floor(52 * s), 30), mindestH('zahl', W))
    const yu = H - g - hu
    const frei = yu - L.y0 - 2 * g
    const ha = floor(frei * 0.6), hv = frei - ha
    const b1 = (W - 4 * g) * 0.38, b2 = (W - 4 * g) * 0.31
    const pl = [
      platz(flaeche(g, L.y0, b1, ha), d.kacheln[0], 'zahl', d.wertArt),
      platz(flaeche(2 * g + b1, L.y0, b2, ha), d.kacheln[1], 'zahl', d.wertArt),
      platz(flaeche(3 * g + b1 + b2, L.y0, b2, ha), d.kacheln[2], 'zahl', d.wertArt),
      platz(flaeche(g, L.y0 + ha + g, W - 2 * g, hv), d.verlauf, 'kurve', d.wertArt),
    ]
    const n = d.leiste.length, cb = (W - 2 * g - (n - 1) * g) / n
    d.leiste.forEach((w, i) => pl.push(platz(flaeche(g + i * (cb + g), yu, cb, hu), w, 'zahl', d.wertArt)))
    return { breite: W, hoehe: H, plaetze: pl }
  }
  function gliderPresets(d) {
    const ansichten = (x) => [kompakt(...KOMPAKT[0], x), ...VOLLBILD.map(([W, H]) => gliderVollbild(W, H, x)), ...KOMPAKT.slice(1).map(([W, H]) => kompakt(W, H, x)), ...WEITERE.map(([W, H]) => gliderVollbild(W, H, x))]
    const n = { ...d, kompaktErste: 'zahl' }
    // «Reiner Segler» (Studio-Konzept Abschnitt 6): an Stelle von «Antriebsakku %» steht «Empfang» (dritter Ring); die
    // Leiste unten zeigt wie das Lua ohne Antriebsakku nur RX-Akku und Empfang
    const seg = { ...n, ringe: n.ringe.map((w) => (w === 'lua:antrieb_proz' ? 'lua:empfang' : w)), leiste: n.leiste.filter((w) => w !== 'lua:antrieb_proz') }
    return [
      { s: 'original', name: { de: 'Original', en: 'Original' },
        hinweis: { de: 'Die Hauptseite des Luas: drei Kacheln, darunter der Vario-Verlauf und die Leiste mit RX-Akku, Antrieb und Empfang.', en: 'The main page of the Lua: three tiles, below them the vario history and the bar with RX battery, motor and signal.' },
        ansichten: ansichten(n) },
      { s: 'original_segler', name: { de: 'Reiner Segler', en: 'Pure glider' },
        hinweis: { de: 'Wie «Original», für Segler ohne Motor: «Empfang» statt «Antriebsakku %», die Leiste unten ohne Antrieb.', en: 'Like «Original», for gliders without a motor: «signal» instead of «motor battery %», the bottom bar without the motor.' },
        ansichten: ansichten(seg) },
    ]
  }

  // DLG 0.7.0 (seite1.lua, zeichnen.lua): keine Ringreihe. Oben das Phasenband (Vollbild 48, Kompakt 33), unten die
  // Seitentasten FLUG | ELEKTRIK | STARTS | F3K (Vollbild 40, Kompakt 32, nie unter 32 px). Dazwischen Vollbild 3 × 2
  // Kacheln, Kompakt 2 Reihen mit je 4 Feldern, die zwei letzten frei für das Studio.
  function dlgRaster(W, H) {
    const L = layout(W, H), s = L.s, g = L.gp
    // Phasenband 48 bzw. kompakt 33 hoch (seite1.lua); als Studio-Platz (Status) nie unter der Mindestgrösse, die
    // studio.lua von DLG prüft (40 × Breite / 800, sonst verwirft das Lua den Platz): kompakt 784 × 316 also 39
    const ph = max(floor((L.kompakt ? 33 : 48) * s), mindestH('status', W))
    const unten = H - g - floor(max((L.kompakt ? 32 : 40) * s, L.tipp))   // Oberkante der Seitentasten
    return { L, s, g, ph, unten }
  }
  function dlgOriginal(W, H, d) {
    const { L, g, ph, unten } = dlgRaster(W, H)
    const pl = [platz(flaeche(g, L.y0, W - 2 * g, ph), 'lua:flight_phase', 'status', d.wertArt)]
    const y = L.y0 + ph + g, h = floor((unten - g - y - g) / 2)
    const art = (w) => (w === 'lua:vario' ? 'balken_w' : 'zahl')
    if (L.kompakt) {
      d.kompakt.forEach((w, i) => {
        const sp = (i % 4) + 1, x = floor(spalte(L, sp))
        pl.push(platz({ x, y: y + floor(i / 4) * (h + g), b: sp === 4 ? W - g - x : floor(L.spB), h }, w, art(w), d.wertArt))
      })
    } else {
      const b = floor((W - 4 * g) / 3)
      d.kacheln.forEach((w, i) => pl.push(platz({ x: g + (i % 3) * (b + g), y: y + floor(i / 3) * (h + g), b, h }, w, art(w), d.wertArt)))
    }
    return { breite: W, hoehe: H, plaetze: pl }
  }
  // «F3K-Wettbewerb» (Vorlage der Beschreibung 0.7.0): links die Arbeitszeit als Ring über die ganze Höhe, rechts oben
  // Flugzeit und Wurfhöhe, darunter die Höhenkurve, unten Starts und Flugphase
  function dlgF3k(W, H, d) {
    const { L, s, g, unten } = dlgRaster(W, H)
    const y0 = L.y0, hGes = unten - g - y0
    const b1 = L.kompakt ? floor(252 * s) : floor((W - 4 * g) / 3)
    const b = L.kompakt ? floor((W - 4 * g - b1) / 2) : b1
    const x2 = g + b1 + g, x3 = x2 + b + g
    const h1 = floor((L.kompakt ? 75 : 110) * s), h3 = floor((L.kompakt ? 58 : 84) * s), h2 = hGes - h1 - h3 - 2 * g
    const w3 = b
    // die Höhenkurve ohne Zusatzzeile (wie die Vorlage der Beschreibung)
    const P = (f, w, art) => platz(f, w, art, art === 'kurve' ? null : d.wertArt)
    return { breite: W, hoehe: H, plaetze: [
      P({ x: g, y: y0, b: b1, h: hGes }, 'lua:f3k_working_time', 'ring'),
      P({ x: x2, y: y0, b, h: h1 }, 'lua:flight_time', 'zahl'),
      P({ x: x3, y: y0, b: w3, h: h1 }, 'lua:launch_height', 'zahl'),
      P({ x: x2, y: y0 + h1 + g, b: 2 * b + g, h: h2 }, 'lua:altitude', 'kurve'),
      P({ x: x2, y: y0 + h1 + h2 + 2 * g, b, h: h3 }, 'lua:launches', 'zahl'),
      P({ x: x3, y: y0 + h1 + h2 + 2 * g, b: w3, h: h3 }, 'lua:flight_phase', 'status'),
    ] }
  }
  function dlgPresets(d) {
    const groessen = (f) => [f(...KOMPAKT[0], d), ...VOLLBILD.map(([W, H]) => f(W, H, d)), ...[...KOMPAKT.slice(1), ...WEITERE].map(([W, H]) => f(W, H, d))]
    return [
      { s: 'original', name: { de: 'Original', en: 'Original' },
        hinweis: { de: 'Die Seite FLUG des Luas: Phasenband, darunter sechs Kacheln (Flugzeit, Wurfhöhe, Vario, Höhe, Empfänger-Akku, Empfang); kompakt bleiben zwei Felder frei.',
          en: 'The FLIGHT page of the Lua: flight mode band, below it six tiles (flight time, launch height, vario, altitude, receiver battery, signal); compact leaves two fields free.' },
        ansichten: groessen(dlgOriginal) },
      { s: 'f3k', name: { de: 'F3K-Wettbewerb', en: 'F3K contest' },
        hinweis: { de: 'Grosse Arbeitszeit, Höhenkurve, Flugzeit und Wurfhöhe.', en: 'Large working time, altitude curve, flight time and launch height.' },
        ansichten: groessen(dlgF3k) },
    ]
  }

  // ---------- Je Lua ----------
  // ab: Version, ab der das Lua nach der Linie zeichnet (Vorschau, Presets, reservierte Flächen gelten ab dort)
  // seiten: Seitenfolge wie der Seitenzähler der Funke (1 Hauptseite, 2 Elektrik, 3 Flüge, dann eigene Seiten)
  // gruppen: Wertegruppen der Liste «Wert wählen» (Schlüssel ohne «lua:»); Werte ohne Gruppe kommen unter «Weitere»
  const LUAS = {
    electric: {
      ab: '0.15.0',
      seiten: [
        { n: 1, name: { de: 'Hauptseite', en: 'Main page' } },
        { n: 2, name: { de: 'Elektrik', en: 'Electrics' } },
        { n: 3, name: { de: 'Flüge', en: 'Flights' } },
      ],
      zaehler: { de: 'Zählertaste «Flüge», öffnet die Flüge-Seite', en: 'Counter button «Flights», opens the flights page' },
      // Gruppen im Reiter «Grenzen und Einstellungen» in der Reihenfolge des Funkenmenüs (felder.lua 0.15.0); «grenzen»
      // steht für die Tabelle der Grenzwerte, die übrigen sind die Gruppen der Einstellungen (beschreibung «gruppe»)
      menue: ['Akku', 'Flug', 'grenzen', 'Warnungen', 'Schalter', 'Ansagen', 'Anzeige'],
      gruppen: [
        { name: { de: 'Akku', en: 'Battery' }, werte: ['akku_proz', 'zelle', 'zelle_diff', 'spannung', 'verbraucht', 'verbraucht_proz', 'energie', 'akku2_proz', 'zelle_2', 'spannung_2'] },
        { name: { de: 'Antrieb', en: 'Drive' }, werte: ['strom', 'drehzahl', 'reglertemp', 'leistung', 'gas_proz', 'motor'] },
        { name: { de: 'Flug', en: 'Flight' }, werte: ['hoehe', 'vario', 'speed', 'flugzeit', 'fluege'] },
        { name: { de: 'Empfang', en: 'Signal' }, werte: ['rssi', 'lq', 'vfr_24', 'vfr_900', 'rx_vfr', 'rssi_24', 'rssi_900', 'bec', 'bec_2'] },
      ],
      // Was zum Wert gehört (wandert beim Tauschen mit): Zusatzzeile MIN/MAX, Bereich der Ringe und die Farbe wie auf
      // der eingebauten Hauptseite (seite1.lua: Akku, Reglertemp., Zelle, Empfang und BEC grün; ohne Farbe = Akzent)
      wertArt: {
        'lua:akku_proz': { zusatz: 'keine', min: 0, max: 100, farbe: GRUEN }, 'lua:strom': { zusatz: 'max', min: 0, max: 120 },
        'lua:drehzahl': { zusatz: 'max', min: 0, max: 12000 }, 'lua:reglertemp': { zusatz: 'max', min: 0, max: 100, farbe: GRUEN },
        'lua:gas_proz': { zusatz: 'keine' }, 'lua:zelle': { zusatz: 'min', farbe: GRUEN }, 'lua:zelle_diff': { zusatz: 'max' },
        'lua:verbraucht': { zusatz: 'keine' }, 'lua:leistung': { zusatz: 'max' }, 'lua:hoehe': { zusatz: 'max' },
        'lua:speed': { zusatz: 'max' }, 'lua:rssi': { zusatz: 'min', farbe: GRUEN }, 'lua:bec': { zusatz: 'min', farbe: GRUEN },
        'lua:vario': { zusatz: 'keine' }, 'lua:flugzeit': { zusatz: 'keine' }, 'lua:fluege': { zusatz: 'keine' },
      },
      presets: {
        ringe: ['lua:akku_proz', 'lua:strom', 'lua:drehzahl', 'lua:reglertemp'],
        gross: 'lua:gas_proz',
        kacheln: ['lua:zelle', 'lua:verbraucht', 'lua:leistung', 'lua:hoehe', 'lua:speed', 'lua:rssi'],
        grosse: ['lua:zelle', 'lua:verbraucht', 'lua:flugzeit'],
        oben: ['lua:akku_proz', 'lua:strom', 'lua:drehzahl', 'lua:reglertemp', 'lua:zelle_diff', 'lua:bec', 'lua:vario', 'lua:flugzeit'],
        kompakt: ['lua:gas_proz', 'lua:zelle', 'lua:verbraucht', 'lua:leistung', 'lua:hoehe', 'lua:speed', 'lua:rssi', 'lua:fluege'],
        zaehler: 'lua:fluege',
      },
    },
    glider: {
      ab: '0.11.0',
      seiten: [
        { n: 1, name: { de: 'Flug', en: 'Flight' } },
        { n: 2, name: { de: 'Elektrik', en: 'Electrics' } },
        { n: 3, name: { de: 'Flüge', en: 'Flights' } },
      ],
      // Gruppen in der Reihenfolge des Funkenmenüs (felder.lua 0.11.0); «grenzen» steht für die Tabelle der Grenzwerte
      // (Höhe, Antrieb %, Empfang, Zellen) vor der Menügruppe «Grenzwerte (0 = aus)» mit den VFR-Grenzen
      menue: ['Modell', 'Akkus', 'Startart und Ausklinkhöhe', 'Flug erkennen', 'Thermik', 'grenzen', 'Grenzwerte (0 = aus)', 'Warnungen',
        'Alarm auch bei Motor aus', 'Schalter', 'Ansagen', 'Felder und Skalen', 'Anzeige'],
      gruppen: [
        { name: { de: 'Flug', en: 'Flight' }, werte: ['vario', 'hoehe', 'hoehe_max', 'ausklinkhoehe', 'vario_mittel', 'speed', 'flugzeit', 'phase_zeit', 'motorzeit', 'zustand'] },
        { name: { de: 'Thermik', en: 'Thermal' }, werte: ['thermik_gewinn', 'thermik_dauer'] },
        { name: { de: 'Akkus', en: 'Batteries' }, werte: ['antrieb_proz', 'antrieb_u', 'strom', 'verbrauch', 'motor', 'empf_u', 'empf_proz', 'akku1_zelle', 'akku2_zelle', 'akku3_zelle'] },
        { name: { de: 'Empfang', en: 'Signal' }, werte: ['empfang', 'rssi_24', 'rssi_900', 'vfr_24', 'vfr_900', 'rx_vfr'] },
      ],
      // Zusatzzeile wie auf Seite 1 und in der Kompaktansicht des Luas: Höhe und Speed MAX, RX-Akku und Empfang MIN
      // (Tiefstwert); Glider hat keine eigenen Farben je Wert (ohne Farbe = Akzent bzw. Zustandsfarbe)
      wertArt: {
        'lua:vario': { zusatz: 'keine' }, 'lua:hoehe': { zusatz: 'max' }, 'lua:flugzeit': { zusatz: 'keine' },
        'lua:antrieb_proz': { zusatz: 'keine' }, 'lua:empf_u': { zusatz: 'min' }, 'lua:empfang': { zusatz: 'min' },
        'lua:speed': { zusatz: 'max' }, 'lua:phase_zeit': { zusatz: 'keine' }, 'lua:ausklinkhoehe': { zusatz: 'keine' },
        'lua:hoehe_max': { zusatz: 'keine' }, 'lua:vario_mittel': { zusatz: 'keine' }, 'lua:strom': { zusatz: 'keine' },
        'lua:verbrauch': { zusatz: 'keine' }, 'lua:thermik_gewinn': { zusatz: 'keine' },
      },
      presets: {
        art: 'glider',
        kacheln: ['lua:vario', 'lua:hoehe', 'lua:flugzeit'],
        verlauf: 'lua:vario',
        leiste: ['lua:empf_u', 'lua:antrieb_proz', 'lua:empfang'],
        ringe: ['lua:vario', 'lua:hoehe', 'lua:antrieb_proz', 'lua:empf_u'],
        kompakt: ['lua:phase_zeit', 'lua:ausklinkhoehe', 'lua:hoehe_max', 'lua:vario_mittel', 'lua:speed', 'lua:strom', 'lua:verbrauch', 'lua:thermik_gewinn'],
      },
    },
    // Heli 1.21.0 (seite1.lua): Ringe Akku, Drehzahl, Strom, Reglertemp.; darunter Spalte 1–2 Governor und Zähler,
    // Spalten 3–4 vier Kacheln. Flugmodus und Empfang sind auf der eingebauten Seite, der Flugmodus ist aber kein
    // Studio-Wert: dort steht im Preset Empfang (Vollbild) bzw. Spannung (Kompakt, wie die bisherige Vorgabe).
    heli: {
      ab: '1.21.0',
      seiten: [
        { n: 1, name: { de: 'Hauptseite', en: 'Main page' } },
        { n: 2, name: { de: 'Elektrik', en: 'Electrics' } },
        { n: 3, name: { de: 'Flüge', en: 'Flights' } },
      ],
      // kern.lua 1.21.0: Akku, Flug und Motorschalter, Drehzahlansage, je Alarm eine Gruppe (Grenze und «Wiederholen
      // alle»), Felder und Skalen, Anzeige und Flugzähler
      menue: ['Akku', 'Flug und Motorschalter', 'Drehzahlansage', 'grenzen', 'Alarme', 'Felder und Skalen', 'Anzeige und Flugzähler'],
      gruppen: [
        { name: { de: 'Akku', en: 'Battery' }, werte: ['akku_proz', 'zelle', 'spannung', 'verbraucht'] },
        { name: { de: 'Antrieb', en: 'Drive' }, werte: ['drehzahl', 'strom', 'reglertemp', 'leistung', 'gas_proz', 'governor'] },
        { name: { de: 'Flug', en: 'Flight' }, werte: ['flugzeit', 'fluege', 'scharf', 'pid_profil', 'rate_profil'] },
        { name: { de: 'Empfang', en: 'Signal' }, werte: ['rssi', 'bec'] },
      ],
      // seite1.lua: Akku und Reglertemp. in der Zustandsfarbe (grün), Drehzahl und Strom im Akzent; Bereiche wie die
      // Werkseinstellungen «Felder und Skalen» (2400 U/min, 250 A, 100 °C)
      wertArt: {
        'lua:akku_proz': { zusatz: 'keine', min: 0, max: 100, farbe: GRUEN }, 'lua:drehzahl': { zusatz: 'max', min: 0, max: 2400 },
        'lua:strom': { zusatz: 'max', min: 0, max: 250 }, 'lua:reglertemp': { zusatz: 'max', min: 0, max: 100, farbe: GRUEN },
        'lua:zelle': { zusatz: 'min', farbe: GRUEN }, 'lua:bec': { zusatz: 'min', farbe: GRUEN }, 'lua:verbraucht': { zusatz: 'keine' },
        'lua:spannung': { zusatz: 'min' }, 'lua:leistung': { zusatz: 'max' }, 'lua:rssi': { zusatz: 'keine' },
        'lua:gas_proz': { zusatz: 'keine' }, 'lua:flugzeit': { zusatz: 'keine' }, 'lua:fluege': { zusatz: 'keine' },
      },
      hinweise: {
        original: { de: 'Die Hauptseite des Luas: vier Ringe, darunter Governor und Flüge, rechts vier Kacheln.', en: 'The main page of the Lua: four rings, below them governor and flights, four tiles on the right.' },
        gross: { de: 'Vier Ringe, darunter Governor und zwei Grossfelder; grosse Werte.', en: 'Four rings, below them governor and two large fields; large values.' },
        viele: { de: 'Statt der Ringe zwei Kachelreihen, darunter wie «Original».', en: 'Two rows of tiles instead of the rings, below them like «Original».' },
      },
      presets: {
        ringe: ['lua:akku_proz', 'lua:drehzahl', 'lua:strom', 'lua:reglertemp'],
        gross: 'lua:governor', grossArt: 'status', grossSpalten: 2, zaehlerTaste: false,
        kacheln: ['lua:rssi', 'lua:bec', 'lua:zelle', 'lua:verbraucht'],
        grosse: ['lua:zelle', 'lua:verbraucht'],
        oben: ['lua:akku_proz', 'lua:drehzahl', 'lua:strom', 'lua:reglertemp', 'lua:spannung', 'lua:leistung', 'lua:gas_proz', 'lua:flugzeit'],
        kompakt: ['lua:governor', 'lua:zelle', 'lua:verbraucht', 'lua:bec', 'lua:spannung', 'lua:rssi', 'lua:leistung', 'lua:fluege'],
        kompaktErste: 'status',
        zaehler: 'lua:fluege',
      },
    },
    // Jet 0.13.0 (seite1.lua): Ringe Drehzahl, EGT, Kraftstoff %, ECU-Akku; darunter Spalte 1 STATUS und die
    // Zählertaste «Läufe» (800 × 480: 6/434/192/40 wie Electric), Spalten 2–4 sechs Kacheln (Werk: Feld 1–6).
    // Kompakt: vier Ringe, STATUS als erstes Feld, das letzte Feld sind die Läufe. Seite 4 «Turbinen» zeichnet das Lua
    // selbst (keine Vorschau).
    jet: {
      ab: '0.13.0',
      seiten: [
        { n: 1, name: { de: 'Hauptseite', en: 'Main page' } },
        { n: 2, name: { de: 'Elektrik', en: 'Electrics' } },
        { n: 3, name: { de: 'Läufe', en: 'Runs' } },
      ],
      zaehler: { de: 'Zählertaste «Läufe», öffnet die Läufe-Seite', en: 'Counter button «Runs», opens the runs page' },
      // felder.lua 0.13.0: Sensoren, Hersteller, Turbine, Grenzwerte, Warnungen, Alarm auch bei Turbine aus, Schalter,
      // Ansagen, Felder und Skalen, Anzeige. Sensoren, Grenzwerte, «Alarm auch bei Turbine aus» und Felder setzt
      // Lua-Studio nicht als Einstellung (Grenzwerte über die Tabelle «grenzen», Felder über die Ansichten).
      menue: ['Hersteller', 'Turbine', 'grenzen', 'Warnungen', 'Schalter', 'Ansagen', 'Anzeige'],
      gruppen: [
        { name: { de: 'Turbine', en: 'Turbine' }, werte: ['drehzahl', 'egt', 'status', 'pumpe', 'fluss', 'schub', 'welle', 'gas_proz'] },
        { name: { de: 'Kraftstoff', en: 'Fuel' }, werte: ['kraftstoff_proz', 'kraftstoff_ml'] },
        { name: { de: 'Elektrik', en: 'Electrics' }, werte: ['ecu_akku', 'ecu_strom', 'rx_akku', 'rx_akku_2'] },
        { name: { de: 'Flug', en: 'Flight' }, werte: ['hoehe', 'speed', 'laufzeit', 'laeufe'] },
        { name: { de: 'Empfang', en: 'Signal' }, werte: ['empfang', 'empfang_2'] },
      ],
      // seite1.lua 0.13.0: EGT, Kraftstoff, ECU-Akku, Empfang und RX-Akku in der Zustandsfarbe (grün), die übrigen im
      // Akzent; Zusatzzeile wie dort (Höchstwert, Tiefstwert oder keine); Bereiche der Ringe wie die bisherige Vorgabe
      wertArt: {
        'lua:drehzahl': { zusatz: 'max', min: 0, max: 130000 }, 'lua:egt': { zusatz: 'max', min: 350, max: 800, farbe: GRUEN },
        'lua:kraftstoff_proz': { zusatz: 'keine', min: 0, max: 100, farbe: GRUEN },
        'lua:ecu_akku': { zusatz: 'min', min: 6.6, max: 8.4, farbe: GRUEN },
        'lua:fluss': { zusatz: 'keine' }, 'lua:pumpe': { zusatz: 'max' }, 'lua:schub': { zusatz: 'max' }, 'lua:hoehe': { zusatz: 'max' },
        'lua:speed': { zusatz: 'max' }, 'lua:empfang': { zusatz: 'min', farbe: GRUEN }, 'lua:welle': { zusatz: 'max' },
        'lua:rx_akku': { zusatz: 'min', farbe: GRUEN }, 'lua:empfang_2': { zusatz: 'keine', farbe: GRUEN },
        'lua:rx_akku_2': { zusatz: 'keine', farbe: GRUEN }, 'lua:kraftstoff_ml': { zusatz: 'keine', farbe: GRUEN },
        'lua:gas_proz': { zusatz: 'keine' }, 'lua:laufzeit': { zusatz: 'keine' }, 'lua:laeufe': { zusatz: 'keine' },
      },
      hinweise: {
        original: { de: 'Die Hauptseite des Luas: vier Ringe, darunter Status und Läufe, rechts sechs Kacheln.', en: 'The main page of the Lua: four rings, below them status and runs, six tiles on the right.' },
        gross: { de: 'Vier Ringe, darunter Status und drei Grossfelder; grosse Werte.', en: 'Four rings, below them status and three large fields; large values.' },
        viele: { de: 'Statt der Ringe zwei Kachelreihen, darunter wie «Original».', en: 'Two rows of tiles instead of the rings, below them like «Original».' },
      },
      presets: {
        ringe: ['lua:drehzahl', 'lua:egt', 'lua:kraftstoff_proz', 'lua:ecu_akku'],
        gross: 'lua:status', grossArt: 'status',
        kacheln: ['lua:fluss', 'lua:pumpe', 'lua:schub', 'lua:hoehe', 'lua:speed', 'lua:empfang'],
        grosse: ['lua:fluss', 'lua:schub', 'lua:empfang'],
        oben: ['lua:drehzahl', 'lua:egt', 'lua:kraftstoff_proz', 'lua:ecu_akku', 'lua:gas_proz', 'lua:rx_akku', 'lua:kraftstoff_ml', 'lua:laufzeit'],
        kompakt: ['lua:status', 'lua:fluss', 'lua:pumpe', 'lua:schub', 'lua:hoehe', 'lua:speed', 'lua:empfang', 'lua:laeufe'],
        kompaktErste: 'status',
        zaehler: 'lua:laeufe',
      },
    },
  }

  // Gas Engine ECU 1.18.0 / Carb 0.18.0: nur das Preset «Original» (Seite «Motor»). Die Seiten 2 «Elektrik» und
  // 3 «Flüge» zeichnet das Lua selbst; Lua-Studio zeigt sie als Beispielseiten. Gruppen wie felder.lua M.gruppen.
  function gasEintrag(ab, kompaktFelder, ohne) {
    const e = {
      ab,
      // Seiten 2 «Elektrik» und 3 «Flüge» (seite2.lua, seite3.lua) zeichnet das Lua selbst; Lua-Studio zeigt sie wie bei
      // Heli als Beispielseiten, nur zum Ansehen
      seiten: [
        { n: 1, name: { de: 'Motor', en: 'Engine' } },
        { n: 2, name: { de: 'Elektrik', en: 'Electrics' } },
        { n: 3, name: { de: 'Flüge', en: 'Flights' } },
      ],
      menue: ['Motor', 'Kraftstoff', 'Akkus (Zellen- oder Spannungssensor)', 'Motor: Grenzwerte (0 = aus)', 'grenzen', 'Warnungen', 'Schalter', 'Felder und Skalen', 'Anzeige'],
      gruppen: [
        { name: { de: 'Motor', en: 'Engine' }, werte: ['rpm', 'cht1', 'cht2', 'cht3', 'cht4', 'cht5', 'cht_max', 'cht_diff', 'druck', 'ecu_v', 'gas', 'laufzeit', 'zustand', 'zuendung'] },
        { name: { de: 'Kraftstoff', en: 'Fuel' }, werte: ['tank_proz', 'tank_ml', 'restzeit', 'fluss', 'verbrauch'] },
        { name: { de: 'Flug und Empfang', en: 'Flight and reception' }, werte: ['hoehe', 'vario', 'speed', 'rssi', 'rx1_rssi', 'rx2_rssi', 'rx_batt'] },
        { name: { de: 'Akkus', en: 'Batteries' }, werte: ['akku1_zelle', 'akku1_v', 'akku2_zelle', 'akku2_v', 'akku3_zelle', 'akku3_v', 'akku_diff', 'kanalstrom_max'] },
      ],
      wertArt: {},
      presets: { art: 'gas', ringe: ['lua:rpm', 'lua:cht_max', 'lua:tank_proz', 'lua:akku1_zelle'], kompakt: kompaktFelder,
        fuss: ['lua:hoehe', 'lua:vario', 'lua:speed'] },
    }
    // Werte, die das Lua nicht kennt (Carb: kein Kraftstoffdruck, keine ECU-Spannung), aus den Gruppen nehmen
    for (const g of e.gruppen) g.werte = g.werte.filter((w) => !(ohne || []).includes(w))
    return e
  }
  // DLG 0.7.0: Seiten wie die Tasten des Luas, Gruppen wie felder.lua M.gruppen (Sensoren sind keine Studio-Einstellungen)
  LUAS.dlg = {
    ab: '0.7.0',
    seiten: [
      { n: 1, name: { de: 'Flug', en: 'Flight' } },
      { n: 2, name: { de: 'Elektrik', en: 'Electrics' } },
      { n: 3, name: { de: 'Starts', en: 'Launches' } },
      { n: 4, name: { de: 'F3K', en: 'F3K' } },
    ],
    menue: ['Start und Landung', 'Wurfhöhe', 'F3K', 'Flugphasen', 'grenzen', 'Warnungen', 'Ansagen', 'Anzeige'],
    gruppen: [
      { name: { de: 'Flug', en: 'Flight' }, werte: ['flight_phase', 'flight_time', 'launch_height', 'best', 'altitude', 'vario'] },
      { name: { de: 'F3K', en: 'F3K' }, werte: ['f3k_working_time', 'launches'] },
      { name: { de: 'Empfang', en: 'Signal' }, werte: ['rx_battery', 'signal'] },
    ],
    // Zusatzzeile wie die Seite FLUG (seite1.lua): Höhe mit Höchstwert, Empfänger-Akku und Empfang mit Tiefstwert
    wertArt: { 'lua:altitude': { zusatz: 'max' }, 'lua:rx_battery': { zusatz: 'min' }, 'lua:signal': { zusatz: 'min' } },
    presets: { art: 'dlg',
      kacheln: ['lua:flight_time', 'lua:launch_height', 'lua:vario', 'lua:altitude', 'lua:rx_battery', 'lua:signal'],
      kompakt: ['lua:flight_time', 'lua:launch_height', 'lua:vario', 'lua:altitude', 'lua:rx_battery', 'lua:signal'] },
  }
  LUAS.gas_ecu = gasEintrag('1.18.0', ['lua:druck', 'lua:ecu_v', 'lua:cht_diff', 'lua:fluss', 'lua:verbrauch', 'lua:gas', 'lua:hoehe', 'lua:vario'])
  LUAS.gas_carb = gasEintrag('0.18.0', ['lua:cht_diff', 'lua:fluss', 'lua:verbrauch', 'lua:gas', 'lua:hoehe', 'lua:vario', 'lua:speed', 'lua:rx_batt'], ['druck', 'ecu_v'])

  function versionKleiner(a, b) {
    const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number)
    for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0)
    return false
  }
  // Zeichnet das Lua in dieser Version nach der Linie? (ohne Version: ja, z. B. vorbereitete Modelle)
  function istLinie(lua, version) {
    const l = LUAS[lua]
    return !!l && (!version || !versionKleiner(version, l.ab))
  }
  // Presets der Linie für ein Lua (null = das Lua ist noch nicht auf der Linie, das Studio nimmt die bisherigen)
  function presets(lua) {
    const l = LUAS[lua]
    if (!l || !l.presets) return null
    if (l.presets.art === 'gas') return gasPresets({ ...l.presets, wertArt: l.wertArt })
    if (l.presets.art === 'glider') return gliderPresets({ ...l.presets, wertArt: l.wertArt })
    if (l.presets.art === 'dlg') return dlgPresets({ ...l.presets, wertArt: l.wertArt })
    return ringPresets({ ...l.presets, wertArt: l.wertArt }, l.hinweise)
  }

  const LINIE = { layout, spalte, flaeche, reserviert, reserviertVon, WEITERE, presets, istLinie, versionKleiner, LUAS, VOLLBILD, KOMPAKT, MINDEST }
  if (typeof module !== 'undefined' && module.exports) module.exports = LINIE
  else window.LINIE = LINIE
})()
