'use strict'
// Vorschau wie im Lua (ab 0.6.0): die Zeichenregeln der Luas (ansicht.lua / zeichnen.lua / kopf.lua der veröffentlichten
// Versionen) in SVG nachgebaut. Stand 0.17.0: Electric 0.14.0, Jet 0.11.0, Heli 1.20.0, Glider 0.10.1, DLG 0.6.0,
// Gas Engine ECU 1.17.0 / Carb 0.17.0 (Farben wie Ethos 26.2, gemeinsame Kopfleiste). Masse, Abstände und Farben wie im Lua; die Zeilenhöhen der Ethos-Schriften sind aus Simulatorbildern
// der X18RS abgeleitet (Annäherung, Text kann 1–2 px abweichen). Ohne passenden Stil zeichnet studio.js die einfache Vorschau.
// Schnittstelle: LUA_VORSCHAU.stil(lua) -> null oder { hintergrund, flaeche(svg, a, kontext), platz(svg, b, h, info, kontext) }

;(() => {
  const NS = 'http://www.w3.org/2000/svg'
  // Zeilenhöhe der Ethos-Schriften XXS … XXL am X18RS in px (angenähert)
  const SCHRIFT = [12, 14, 17, 20, 25, 34, 42]
  const FAMILIE = "'Roboto Condensed', 'Arial Narrow', 'Helvetica Neue', sans-serif"
  const messer = document.createElement('canvas').getContext('2d')
  const em = (h) => Math.round(h * 0.95)
  const textBreite = (t, h) => { messer.font = `${em(h)}px ${FAMILIE}`; return messer.measureText(String(t)).width }
  const hex = (c) => '#' + c.map((v) => Math.max(0, Math.min(255, v | 0)).toString(16).padStart(2, '0')).join('')
  const { floor, max, min } = Math

  // Layout wie Z.layout der Luas (Kompaktfenster: Massstab 0,72)
  function layout(W, H, kopfVoll = 56, kopfKompakt = 47) {
    const kompakt = H < W * 0.5 || W < 400 || H < 250
    const s = kompakt ? min(W / 784, H / 316) * 0.72 : min(W / 800, H / 480)
    return { W, H, s, kompakt, kh: floor((kompakt ? kopfKompakt : kopfVoll) * s) }
  }

  // Zeichenwerkzeug auf einem SVG, gleiche Aufrufe wie Z.* in den Luas
  function zeichner(svg, L) {
    const neu = (tag, attr) => { const e = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attr)) e.setAttribute(k, v); svg.appendChild(e); return e }
    const Z = {
      L,
      rechteck(x, y, b, h, f) { if (b < 1 || h < 1) return; neu('rect', { x: floor(x), y: floor(y), width: floor(b + 0.5), height: floor(h + 0.5), fill: f }) },
      rund(x, y, b, h, r, f) {
        x = floor(x); y = floor(y); b = floor(b); h = floor(h); r = floor(r)
        if (b < 1 || h < 1) return
        if (r * 2 + 1 > h) r = floor((h - 1) / 2)
        if (r * 2 + 1 > b) r = floor((b - 1) / 2)
        neu('rect', { x, y, width: b, height: h, rx: max(0, r), fill: f })
      },
      // Winkel in Grad, 0 = oben, im Uhrzeigersinn; Ring zwischen r1 und r2
      bogen(cx, cy, r1, r2, a0, a1, f) {
        if (a1 <= a0) return
        if (a1 - a0 >= 360) a1 = a0 + 359.9
        const p = (r, a) => { const w = (a - 90) * Math.PI / 180; return `${cx + r * Math.cos(w)} ${cy + r * Math.sin(w)}` }
        const gross = a1 - a0 > 180 ? 1 : 0
        neu('path', { d: `M ${p(r2, a0)} A ${r2} ${r2} 0 ${gross} 1 ${p(r2, a1)} L ${p(r1, a1)} A ${r1} ${r1} 0 ${gross} 0 ${p(r1, a0)} Z`, fill: f })
      },
      linie(x1, y1, x2, y2, f) { neu('line', { x1, y1, x2, y2, stroke: f, 'stroke-width': 1 }) },
      // Text mit senkrechter Mitte ym wie Z.text: Schrift nach gr × 1,25 × s, bei Bedarf kleiner bis maxB passt
      text(x, ym, t, gr, f, ausr = 'start', maxB, fett) {
        if (t === null || t === undefined || t === '') return [0, 0]
        t = String(t)
        const ziel = gr * 1.25 * L.s + 0.5
        let i = 0
        for (let k = 1; k < SCHRIFT.length; k++) if (SCHRIFT[k] <= ziel) i = k
        let b = textBreite(t, SCHRIFT[i])
        if (maxB) while (b > maxB && i > 0) { i--; b = textBreite(t, SCHRIFT[i]) }
        const h = SCHRIFT[i]
        const y = floor(ym - h / 2) + h * 0.8
        for (const dx of fett ? [0, 1] : [0]) {
          const e = neu('text', { x: floor(x) + dx, y, fill: f, 'font-size': em(h), 'font-family': FAMILIE, 'text-anchor': ausr })
          e.textContent = t
        }
        return [b, h]
      },
      breite(t, gr) {
        const ziel = gr * 1.25 * L.s + 0.5
        let i = 0
        for (let k = 1; k < SCHRIFT.length; k++) if (SCHRIFT[k] <= ziel) i = k
        return textBreite(t, SCHRIFT[i])
      },
    }
    return Z
  }

  // ---------- Farben wie Ethos 26.2 (alle Luas seit 30.11.2026; im Simulator X18RS 26.2.0 gemessen) ----------
  // Rollen: bg Seite, panel Kachel und Kopfleiste, rand Rand/Linie, text Haupttext, dim Nebentext, grau kein Wert,
  // leer leere Spur, akzent Markierung (Fläche, Rand, Bogen), gruen/orange/rot Flächen, sGruen/sOrange/sRot farbige
  // Schrift (hell dunklere Töne, dunkel = Flächenfarbe), aufRot Schrift auf Rot; Schrift auf Grün/Orange/Akzent schwarz
  const ETHOS_D = {
    bg: [16, 16, 16], panel: [24, 32, 41], rand: [65, 76, 82], text: [255, 255, 255], dim: [180, 178, 180], grau: [148, 145, 148],
    leer: [41, 48, 57], akzent: [255, 178, 57], gruen: [139, 194, 24], orange: [238, 93, 0], rot: [230, 32, 24],
    sGruen: [139, 194, 24], sOrange: [238, 93, 0], sRot: [230, 32, 24], dunkel: [0, 0, 0], aufRot: [0, 0, 0],
  }
  const ETHOS_H = {
    bg: [238, 238, 246], panel: [213, 214, 213], rand: [164, 161, 164], text: [90, 85, 90], dim: [115, 117, 115], grau: [148, 145, 148],
    leer: [205, 202, 205], akzent: [238, 93, 0], gruen: [139, 194, 24], orange: [238, 93, 0], rot: [230, 32, 24],
    sGruen: [22, 101, 52], sOrange: [154, 52, 18], sRot: [153, 27, 27], dunkel: [0, 0, 0], aufRot: [255, 255, 255],
  }
  const tabelle = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, hex(v)]))
  const ED = tabelle(ETHOS_D), EH = tabelle(ETHOS_H)
  const E = { ...ED }   // aktuelle Tabelle (design() tauscht sie)
  // Schlüssel wie zeichnen.lua von Electric, Jet und Heli: kachel = panel, weiss = Haupttext, titel/gelb = Nebentext,
  // spur = leere Spur, hblau = Akzent
  const electricTab = (e) => ({ bg: e.bg, kachel: e.panel, rand: e.rand, linie: e.rand, weiss: e.text, titel: e.dim, grau: e.grau,
    spur: e.leer, gelb: e.dim, hblau: e.akzent, akzent: e.akzent, orange: e.orange, rot: e.rot, gruen: e.gruen, dunkel: e.dunkel,
    titelAlarm: e === EH ? e.sRot : e.text })
  const CD = electricTab(ED), CH = electricTab(EH)
  const C = { ...CD }
  // Flächenfarbe -> Schriftfarbe (Tabelle sf der Luas, Vergleich nach Farbwert): Grün, Orange und Rot als Schrift im
  // hellen Design dunkler. Der Akzent ist im Hellen gleich Orange und wird als Schrift wie im Lua mit umgestellt.
  const sfarbe = (f) => (f === E.gruen ? E.sGruen : f === E.orange ? E.sOrange : f === E.rot ? E.sRot : f)

  function kachel(Z, b, h, hintergrund) {
    const s = Z.L.s
    const r = floor(6 * s)
    Z.rund(0, 0, b, h, r, C.rand)
    const d = max(1, floor(1.5 * s))
    Z.rund(d, d, b - 2 * d, h - 2 * d, r - d, hintergrund || C.kachel)
  }

  // ---------- Gemeinsame Kopfleiste (kopf.lua, Vorlage Glider 0.10.1; in allen Luas wörtlich gleich) ----------
  // Links bis 3 Pillen, rechts bis 3 Felder, ganz rechts der Seitenzähler; darunter bleibt Platz für die Meldezeile.
  // Gezeichnet wird die Werkseinstellung des Luas mit einem Beispielzustand (OK, volle Werte, keine Meldung).
  function pilleK(Z, x, y, b, h, t, farbe, voll, gr, tf) {   // Z.pille
    Z.rund(x, y, b, h, h / 2, farbe)
    if (!voll) Z.rund(x + 2, y + 2, b - 4, h - 4, h / 2 - 2, E.panel)
    Z.text(x + b / 2, y + h / 2, t, gr, voll ? (farbe === E.rot ? E.aufRot : E.dunkel) : sfarbe(tf || farbe), 'middle', b - h * 0.3)
  }
  // Pillentext nie kleiner: passt er nicht, das erste Wort, sonst abgeschnitten mit Punkt (kuerze in kopf.lua)
  function kuerze(Z, t, gr, platz) {
    if (Z.breite(t, gr) <= platz) return t
    const wort = (t.match(/^[^\s-]+/) || [t])[0]
    if (wort !== t && Z.breite(wort, gr) <= platz) return wort
    let e = wort
    while (e.length > 1 && Z.breite(e + '.', gr) > platz) e = e.slice(0, -1)
    return e + '.'
  }
  function senderakku(Z, x, mitte) {   // Feld 5: Rahmen, Kappe, Füllung (Beispiel 80 %)
    const s = Z.L.s, bb = 16 * s, bh = 26 * s, y = mitte - bh / 2 + 3 * s
    Z.rund(x - bb, y, bb, bh - 3 * s, 3 * s, E.gruen)
    Z.rund(x - bb + 2 * s, y + 2 * s, bb - 4 * s, bh - 7 * s, 2 * s, E.panel)
    Z.rechteck(x - bb / 2 - 4 * s, y - 3 * s, 8 * s, 3 * s, E.gruen)
    const fh = (bh - 11 * s) * 0.8
    Z.rechteck(x - bb + 4 * s, y + bh - 7 * s - fh, bb - 8 * s, fh, E.gruen)
    return x - bb
  }
  function empfangsbalken(Z, x, mitte) {   // Feld 6: vier Stufen (Beispiel voll)
    const s = Z.L.s
    for (let i = 4; i >= 1; i--) { const h = (5 + 4 * i) * s; Z.rechteck(x - 6 * s, mitte + 11 * s - h, 5 * s, h, E.gruen); x -= 8 * s }
    return x + 2 * s
  }
  // kopf = { seiten, pillen: [{ t, f, voll, mind, tf, phase }], felder: ['akku' | 'balken' | [Kürzel, Wert]] }
  function kopfleiste(Z, kopf) {
    const { s, W } = Z.L, klein = W < 560
    const sb = floor(44 * s), mitte = sb / 2
    Z.rechteck(0, 0, W, sb, E.panel)
    const ph = max(22, floor(28 * s)), py = floor((sb - ph) / 2), gr = ph * 0.92 / (1.25 * s), ab = max(4, floor(6 * s))
    let x = W - 10 * s
    x -= Z.text(x, mitte, `${kopf.seite || 1}/${kopf.seiten}`, 16, E.dim, 'end')[0] + 14 * s
    const grenze = W * (klein ? 0.5 : 0.42)
    for (const f of [...kopf.felder].reverse()) {
      if (x <= grenze) continue
      if (f === 'akku') x = senderakku(Z, x, mitte) - 14 * s
      else if (f === 'balken') x = empfangsbalken(Z, x, mitte) - 14 * s
      else {
        x -= Z.text(x, mitte, f[1], 16, E.text, 'end', x - grenze)[0]
        if (f[0]) x -= 4 * s + Z.text(x - 4 * s, mitte, f[0], 12, E.dim, 'end')[0]
        x -= 16 * s
      }
    }
    let px = 8 * s
    const rest = x - 8 * s
    for (const p of kopf.pillen) {
      let platz = rest - px
      const hoechst = p.phase ? W * (klein ? 0.3 : 0.24) : 0
      if (hoechst && hoechst < platz) platz = hoechst
      if (platz < ph * 1.5) continue
      const t = kuerze(Z, p.t, gr, floor(platz - ph * 0.8))
      const b = min(platz, max((p.mind || 0) * s, Z.breite(t, gr) + ph * 0.8))
      pilleK(Z, px, py, b, ph, t, E[p.f], p.voll, gr, p.tf && E[p.tf])
      px += b + ab
    }
  }
  // Schmale Leiste der Kompaktansicht (kompakt.lua «leiste», in allen Luas gleich): links die Zeit, rechts der Empfang,
  // dazwischen die Pillen. sb = Höhe der Leiste.
  function kompaktleiste(Z, sb, k, kopf) {
    const { s, W } = Z.L
    Z.rechteck(0, 0, W, sb, E.panel)
    let x = 8 * s
    x += Z.text(x, sb / 2, k.zeit || '4:26', 22, E.text, 'start')[0] + 12 * s
    const rt = (W < 560 ? '' : k.T.empfang + ' ') + kopf.empfang
    const rest = W - 8 * s - Z.text(W - 8 * s, sb / 2, rt, 16, E.text, 'end')[0] - 12 * s
    const ph = max(18, floor(sb - 10 * s)), py = floor((sb - ph) / 2), gr = ph * 0.92 / (1.25 * s), ab = max(4, floor(6 * s))
    for (const p of kopf.kompakt) {
      let b = max((p.mind || 0) * s, Z.breite(p.t, gr) + ph * 0.8)
      if (x + b > rest) b = rest - x
      if (b < ph * 1.5) continue
      pilleK(Z, x, py, b, ph, p.t, E[p.f], p.voll, gr, p.tf && E[p.tf])
      x += b + ab
    }
  }
  // Werkseinstellung der Kopfleiste je Lua (kp1..kp3, kf1..kf3 in felder.lua) mit Beispielzustand. In Lua-Studio nicht
  // einstellbar: die Luas bieten kp/kf in der Beschreibung noch nicht an.
  const pOk = (T, mind) => ({ t: T.ok, f: 'gruen', voll: true, mind })
  const pPhase = (T) => ({ t: T.phase, f: 'akzent', voll: false, tf: 'text', phase: true })
  const VFR = ['VFR', '97 %']
  const KOPF = {
    // Electric: Zustand · Motor (SF) | VFR · Senderakku
    electric: (T) => ({ seiten: 2, pillen: [pOk(T, 112), { t: T.scharf, f: 'akzent', voll: true }], felder: [VFR, 'akku'],
      empfang: '78 dB', kompakt: [pOk(T, 80), { t: T.scharf, f: 'akzent', voll: true }] }),
    // Jet: Zustand · Turbinenstatus | VFR · Empfangsbalken · Senderakku
    jet: (T) => ({ seiten: 2, pillen: [pOk(T, 112), { t: T.scharf, f: 'gruen', voll: true }], felder: [VFR, 'balken', 'akku'],
      empfang: '78 dB', kompakt: [pOk(T, 90), { t: T.scharf, f: 'gruen', voll: true }] }),
    // Jet 0.13.0 nach der Linie (kopf.lua, Werk kp1 Zustand, kp2 Turbinenstatus, kf VFR · Empfangsbalken · Senderakku):
    // Turbinenstatus «LÄUFT» voll im Akzent wie die Simulatorbilder des Luas
    jetLinie: (T) => ({ seiten: 3, pillen: [pOk(T, 112), { t: T.scharf, f: 'akzent', voll: true }], felder: [VFR, 'balken', 'akku'],
      empfang: '78 dB', kompakt: [pOk(T, 90), { t: T.scharf, f: 'akzent', voll: true }] }),
    // Heli: Zustand · Governor · Motor | VFR · Senderakku
    heli: (T) => ({ seiten: 2, pillen: [pOk(T, 112), { t: T.gov, f: 'gruen', voll: false }, { t: T.scharf, f: 'akzent', voll: true }], felder: [VFR, 'akku'],
      empfang: '92 %', kompakt: [pOk(T, 90), { t: T.scharf, f: 'akzent', voll: true }, pPhase(T)] }),
    // Glider: Zustand · Flugphase · Motor | VFR · Flugzeit
    glider: (T, k, W) => ({ seiten: 3, pillen: [pOk(T, 112), pPhase(T), { t: W < 560 ? T.motorAusK : T.motorAus, f: 'gruen', voll: false }], felder: [VFR, ['', k.zeit || '4:26']],
      empfang: '92 %', kompakt: [pOk(T, 90), { t: W < 700 ? T.motorAusK : T.motorAus, f: 'gruen', voll: false }, pPhase(T)] }),
    // DLG: Zustand · Flugphase | VFR · Flugnummer
    dlg: (T) => ({ seiten: 3, pillen: [pOk(T, 112), pPhase(T)], felder: [VFR, ['#', '5']] }),   // ab 0.7.0 mit 4 Seiten (STILE.dlg)
    // Gas Engine ECU / Carb: Zustand · Motor | VFR · Flugzeit
    gas: (T, k, W) => ({ seiten: 3, pillen: [pOk(T, 112), { t: W < 560 && T.motorK ? T.motorK : T.motor, f: 'akzent', voll: true }], felder: [VFR, ['', k.zeit || '4:26']],
      empfang: '92 %', kompakt: [pOk(T, 90), { t: T.motor, f: 'akzent', voll: true }] }),
  }

  // ---------- Electric 0.14.0 (src/electric/ansicht.lua, zeichnen.lua, kopf.lua) ----------
  function electricFlaeche(svg, a, k) {
    const P = k.regeln || {}
    const L = layout(a.breite, a.hoehe, 56, P.kompaktKopf || 47)
    const Z = zeichner(svg, L)
    Z.rechteck(0, 0, a.breite, a.hoehe, C.bg)
    const kopf = KOPF[P.kopf || 'electric'](k.T, k, L.W)
    if (L.kompakt) kompaktleiste(Z, L.kh, k, kopf)
    else kopfleiste(Z, kopf)
    // Feld «Flüge» nur im Vollbild 800 × 480 (A.zeichne)
    if (L.W === 800 && L.H === 480) {
      const g = 8, fh = 40, x = g, y = L.H - g - fh, b = 232
      const s = L.s, r = 6 * s
      Z.rund(x, y, b, fh, r, C.rand)
      const d = max(1, floor(1.5 * s))
      Z.rund(x + d, y + d, b - 2 * d, fh - 2 * d, r - d, C.kachel)
      Z.text(x + b / 2, y + fh / 2, k.T.fluege, 16, C.weiss, 'middle', b - 12, true)
    }
  }

  // Ein Platz wie zeichnePlatz (ansicht.lua) im eigenen Koordinatensystem (0, 0, b, h)
  function electricPlatz(svg, b, h, q, k) {
    const L = layout(k.ansicht.breite, k.ansicht.hoehe)
    const Z = zeichner(svg, L)
    const s = L.s
    const gr = (px) => max(6, px / (1.25 * s))
    const fg = q.farbeWert || C.hblau
    kachel(Z, b, h, q.hintergrund)
    if (q.leer) return
    const P = k.regeln || {}
    // Schrift des Werts: Electric und Heli stellen Grün/Orange/Rot (und im Hellen den Akzent) auf die Schriftfarbe um;
    // Jet schreibt Werte ohne eigene Farbe im Haupttext, nur die Darstellung «zahl» in der Flächenfarbe (ansicht.lua 0.11.0)
    const tf = P.jet ? (q.farbeWert || C.weiss) : sfarbe(fg)
    const stf = P.jet ? (q.statusFarbe || C.gruen) : sfarbe(q.statusFarbe || C.gruen)
    const th = min(18, max(P.thMin || 9, h * 0.2))
    const pad = max(4, floor(6 * s))
    // Symbolfarbe: bei Status die Farbe des Zustands (ansicht.lua: grün bzw. grau), sonst die Farbe des Werts
    // ab Electric 0.7.5: Titel in normaler Grösse, Symbol auf Titelhöhe verkleinert und auf der Titelzeile
    const { ein, amWert } = k.symbol(svg, q, q.darstellung === 'status' ? (q.statusFarbe || C.gruen) : fg, th, pad)
    const eh = amWert ? q.einheit : ''
    const tx = max(pad, ein)
    const tb = max(8, b - tx - pad)
    const tcx = (tx + b - pad) / 2
    const zahl = q.zeit ? q.zeitText : q.zahlText
    const wert = q.zeit ? zahl : (eh ? `${zahl} ${eh}` : zahl)
    const zt = q.zusatz && q.zusatz !== 'keine' ? `${{ min: 'MIN ', max: 'MAX ', mittel: 'Ø ' }[q.zusatz]}${wert}` : null
    const anteil = q.anteil
    const d = q.darstellung
    if (d === 'status') {
      Z.text(tx, pad + th / 2, q.titel, gr(th), C.titel, 'start', tb)
      Z.text(b / 2, (h + th) / 2 + pad / 2, q.statusText, gr(P.heli ? min(h * 0.45, 40) : min(h * 0.4, 34)), stf, 'middle', b - 2 * pad, true)
    } else if (d === 'ring') {
      Z.text(tcx, pad + th / 2, q.titel, gr(th), C.titel, 'middle', tb)
      const zh = zt ? th : 0
      const r = min(b * 0.42, (h - th - zh - 3 * pad) * 0.5)
      const cx = b / 2, cy = pad + th + pad + r
      const ri = max(2, r - max(4, r * 0.22))
      Z.bogen(cx, cy, ri, r, 225, 495, C.spur)
      if (anteil > 0) Z.bogen(cx, cy, ri, r, 225, 225 + anteil * 270, fg)
      Z.text(cx, cy - r * 0.08, zahl, gr(r * 0.62), C.weiss, 'middle', 2 * ri - 4, true)
      if (eh && !q.zeit) {
        if (P.heli) Z.text(cx, cy + r * 0.42, eh, gr(max(10, r * 0.22)), C.titel, 'middle', 2 * ri - 4)
        else Z.text(cx, cy + r * 0.38, eh, gr(max(8, r * 0.2)), C.titel, 'middle', 2 * ri - 4, true)
      }
      if (zt) Z.text(cx, h - pad - th / 2, zt, gr(th), C.gelb, 'middle', b - 2 * pad, true)
    } else if (d === 'balken_w') {
      Z.text(tx, pad + th / 2, q.titel, gr(th), C.titel, 'start', max(8, b * 0.5 - (tx - pad)))
      const bh = max(6, floor(h * 0.22))
      const by = h - pad - bh - (zt ? th : 0)
      const vh = by - (pad + th) - pad
      Z.text(b - pad, pad + th / 2 + max(0, vh - th) / 2, wert, gr(max(th, min(vh + th, 44))), tf, 'end', b * 0.55, true)
      Z.rund(pad, by, b - 2 * pad, bh, 3, C.spur)
      if (anteil > 0) Z.rund(pad, by, max(2, (b - 2 * pad) * anteil), bh, 3, fg)
      if (zt) Z.text(b - pad, h - pad - th / 2, zt, gr(th), C.gelb, 'end', b - 2 * pad)
    } else if (d === 'balken_s') {
      Z.text(tcx, pad + th / 2, q.titel, gr(th), C.titel, 'middle', tb)
      const vh = min(30, max(12, h * 0.16))
      const zh = zt ? th : 0
      const bt = 2 * pad + th
      const bhoch = h - pad - vh - zh - pad - bt
      const bb = min(b * 0.4, 40)
      const bx = (b - bb) / 2
      if (bhoch > 4) {
        Z.rund(bx, bt, bb, bhoch, 3, C.spur)
        if (anteil > 0) { const f = max(2, bhoch * anteil); Z.rund(bx, bt + bhoch - f, bb, f, 3, fg) }
      }
      Z.text(b / 2, h - pad - zh - vh / 2, wert, gr(vh), tf, 'middle', b - 2 * pad, true)
      if (zt) Z.text(b / 2, h - pad - th / 2, zt, gr(th), C.gelb, 'middle', b - 2 * pad)
    } else if (d === 'kurve') {
      Z.text(tx, pad + th / 2, q.titel, gr(th), C.titel, 'start', max(8, b * 0.5 - (tx - pad)))
      Z.text(b - pad, pad + th / 2, wert, gr(th * 1.3), tf, 'end', b * 0.48, true)
      const px = pad, py = 2 * pad + th, pb = b - 2 * pad, ph = h - 3 * pad - th - (zt ? th : 0)
      if (ph > 4) {
        Z.rechteck(px, py + ph, pb, 1, C.linie)
        // Beispielverlauf (auf der Funke: die letzten 120 Werte)
        let vor = null
        for (let j = 0; j <= 60; j++) {
          const sx = px + pb * j / 60
          const sy = py + ph - ph * (0.35 + 0.25 * Math.sin(j / 7) + 0.1 * Math.sin(j / 2.3))
          if (vor) Z.linie(vor[0], vor[1], sx, sy, fg)
          vor = [sx, sy]
        }
      }
      if (zt) Z.text(b - pad, h - pad - th / 2, zt, gr(th), C.gelb, 'end', b - 2 * pad)
    } else {
      Z.text(tx, pad + th / 2, q.titel, gr(th), C.titel, 'start', tb)
      const vy = pad + th + (h - 2 * pad - th - (zt ? th : 0)) / 2
      Z.text(b - pad, vy, wert, gr(min(h * 0.42, 52)), P.jet ? fg : tf, 'end', b - 2 * pad, true)
      if (zt) Z.text(b - pad, h - pad - th / 2, zt, gr(th), C.gelb, 'end', b - 2 * pad)
    }
  }

  // Electric bis 0.14.x (vor der Linie): bleibt für Modelle, auf deren Funke noch ein älteres Electric läuft, und als
  // Grundlage von Jet und Heli, bis diese auf der Linie sind
  const ALT_ELECTRIC = { name: 'Electric 0.14.0', hintergrund: C.bg, flaeche: electricFlaeche, platz: electricPlatz, zahlKomma: true,
    texte: { de: { ok: 'OK', scharf: 'SCHARF', empfang: 'Empfang', fluege: '8 Flüge' }, en: { ok: 'OK', scharf: 'ARMED', empfang: 'Link', fluege: '8 flights' } } }
  const STILE = { electric_alt: ALT_ELECTRIC }

  // Jet 0.11.0: ansicht.lua und zeichnen.lua wie Electric (gleiche Farben, Kacheln); anders sind die Turbinen-Pille
  // (Beispiel: läuft, grün), der Empfangsbalken im Kopf, die Kompaktleiste (36 statt 47) und das Feld «Läufe»
  STILE.jet = { ...ALT_ELECTRIC, name: 'Jet 0.11.0', regeln: { jet: true, kopf: 'jet', kompaktKopf: 36 },
    texte: { de: { ok: 'OK', scharf: 'LÄUFT', empfang: 'Empfang', fluege: '6 Läufe' }, en: { ok: 'OK', scharf: 'RUNNING', empfang: 'Link', fluege: '6 runs' } } }

  // Heli 1.20.0 (src/heli/ansicht.lua, kern.lua, kopf.lua): gleiche Farben und Kacheln; Titel mindestens 10 px, Einheit
  // im Ring tiefer (r·0,42) und nicht fett, Status-Wert grösser. Kopfleiste und Kompaktleiste wie Glider (Massstab
  // der Leisten ohne den Faktor 0,72 der Kompaktansicht).
  STILE.heli = { ...ALT_ELECTRIC, name: 'Heli 1.20.0', regeln: { thMin: 10, heli: true },
    flaeche(svg, a, k) {
      const kompakt = a.hoehe < a.breite * 0.5
      const L = { W: a.breite, H: a.hoehe, kompakt, s: kompakt ? min(a.breite / 784, a.hoehe / 316) : min(a.breite / 800, a.hoehe / 480) }
      const Z = zeichner(svg, L)
      Z.rechteck(0, 0, a.breite, a.hoehe, C.bg)
      const kopf = KOPF.heli(k.T, k, L.W)
      if (kompakt) kompaktleiste(Z, floor(36 * L.s), k, kopf)
      else kopfleiste(Z, kopf)
    },
    texte: { de: { ok: 'OK', scharf: 'SCHARF', gov: 'AKTIV', phase: 'Standard-Flugphase', empfang: 'Empfang' },
      en: { ok: 'OK', scharf: 'ARMED', gov: 'ACTIVE', phase: 'Standard flight mode', empfang: 'RSSI' } } }

  // ---------- Glider 0.10.1 (src/glider/platz.lua, zeichnen.lua, kopf.lua, kompakt.lua): eckige Kacheln, Titel mittig ----------
  // Schlüssel wie zeichnen.lua von Glider, DLG und Gas: blau/hblau = Akzent, leer = leere Balken-/Spurfläche,
  // mark = Markierung und Haupttext
  const gliderTab = (e) => ({ bg: e.bg, panel: e.panel, rand: e.rand, text: e.text, dim: e.dim, grau: e.grau, blau: e.akzent, gruen: e.gruen,
    orange: e.orange, rot: e.rot, dunkel: e.dunkel, hblau: e.akzent, weiss: '#ffffff', leer: e.leer, mark: e.text, aufRot: e.aufRot })
  const GD = gliderTab(ED), GH = gliderTab(EH)
  const G = { ...GD }

  // Kopf von Glider, DLG und Gas: Vollbild = Kopfleiste (44 hoch) mit Platz für die Meldezeile darunter, Kompaktansicht =
  // schmale Leiste (36 hoch). Massstab der Leisten wie Z.layout dieser Luas (ohne den Faktor 0,72).
  function gliderKopf(svg, a, k, art) {
    const kompakt = a.hoehe < a.breite * 0.5
    const L = { W: a.breite, H: a.hoehe, kompakt, s: kompakt ? min(a.breite / 784, a.hoehe / 316) : min(a.breite / 800, a.hoehe / 480) }
    const Z = zeichner(svg, L)
    const kopf = KOPF[art](k.T, k, L.W)
    if (kompakt && kopf.kompakt) kompaktleiste(Z, floor(36 * L.s), k, kopf)
    else kopfleiste(Z, kopf)
  }
  function gliderFlaeche(svg, a, k) {
    const Z = zeichner(svg, layout(a.breite, a.hoehe))
    Z.rechteck(0, 0, a.breite, a.hoehe, G.bg)
    gliderKopf(svg, a, k, 'glider')
  }

  function gliderPlatz(svg, b, h, q, k) {
    const L = layout(k.ansicht.breite, k.ansicht.hoehe)
    const Z = zeichner(svg, L)
    const gr = (px) => px / (1.25 * L.s)
    Z.rechteck(0, 0, b, h, G.rand)
    Z.rechteck(1, 1, b - 2, h - 2, q.hintergrund || G.panel)
    if (q.leer) return
    const fb = q.farbeWert || G.hblau
    const wert = q.zeit ? q.zeitText : (q.einheit ? `${q.zahlText} ${q.einheit}` : q.zahlText)
    const zt = q.zusatz && q.zusatz !== 'keine' ? `${k.T[{ min: 'zMin', max: 'zMax', mittel: 'zMittel' }[q.zusatz]]} ${wert}` : null
    k.symbol(svg, q, q.darstellung === 'status' ? (q.statusFarbe || G.text) : fb)
    const d = q.darstellung
    if (d === 'ring') {
      const tg = min(16, max(11, h * 0.12))
      Z.text(b / 2, tg * 0.75 + 2, q.titel, gr(tg), G.dim, 'middle', b - 8)
      const oben = tg + 6
      const r2 = min(b * 0.4, (h - oben - 4) * 0.56)
      const r1 = r2 - max(5, floor(r2 * 0.16))
      const cx = b / 2, cy = oben + r2 + 2
      Z.bogen(cx, cy, r1, r2, 225, 495, G.rand)
      if (q.anteil > 0) Z.bogen(cx, cy, r1, r2, 225, 225 + 270 * q.anteil, q.farbeWert || G.hblau)
      Z.text(cx, cy - 2, wert, gr(min(34, r1 * 0.55)), G.text, 'middle', r1 * 1.8)
      if (zt) Z.text(cx, cy + r1 * 0.55, zt, gr(12), G.dim, 'middle', r1 * 1.6)
    } else if (d === 'balken_w' || d === 'kurve') {
      const tg = min(16, max(11, h * (d === 'kurve' ? 0.16 : 0.28)))
      Z.text(6, tg * 0.75 + 2, q.titel, gr(tg), G.dim, 'start', b * 0.5)
      Z.text(b - 6, tg * 0.75 + 2, wert, gr(tg * 1.15), G.text, 'end', b * 0.48)
      if (d === 'balken_w') {
        const by = tg + 6, bh = max(6, h - by - 6)
        Z.rechteck(6, by, b - 12, bh, G.rand); Z.rechteck(7, by + 1, b - 14, bh - 2, G.leer)
        if (q.anteil > 0) Z.rechteck(8, by + 2, (b - 16) * q.anteil, bh - 4, fb)
      } else {
        const gx = 6, gy = tg + 8, gb = b - 12, gh = h - gy - 6
        if (gh >= 8) {
          Z.rechteck(gx, gy + gh, gb, 1, G.rand)
          let vor = null
          for (let j = 0; j <= 60; j++) {
            const sx = gx + gb * j / 60, sy = gy + gh - gh * (0.35 + 0.25 * Math.sin(j / 7) + 0.1 * Math.sin(j / 2.3))
            if (vor) Z.linie(vor[0], vor[1], sx, sy, fb)
            vor = [sx, sy]
          }
        }
      }
    } else if (d === 'balken_s') {
      const tg = min(16, max(11, b * 0.14)), vt = tg * 1.2
      Z.text(b / 2, tg * 0.75 + 2, q.titel, gr(tg), G.dim, 'middle', b - 6)
      const by = tg + 6, bh = max(10, h - by - vt - 6), bb = min(b - 12, max(14, b * 0.4)), bx = (b - bb) / 2
      Z.rechteck(bx, by, bb, bh, G.rand); Z.rechteck(bx + 1, by + 1, bb - 2, bh - 2, G.leer)
      if (q.anteil > 0) Z.rechteck(bx + 2, by + 2 + (bh - 4) * (1 - q.anteil), bb - 4, (bh - 4) * q.anteil, fb)
      Z.text(b / 2, h - vt * 0.6 - 2, wert, gr(vt), G.text, 'middle', b - 6)
    } else if (d === 'status') {
      const tg = min(16, max(11, h * 0.22))
      Z.text(b / 2, tg * 0.75 + 2, q.titel, gr(tg), G.dim, 'middle', b - 8)
      Z.text(b / 2, tg + 4 + (h - tg - 4) / 2, q.statusText, gr(min(40, (h - tg) * 0.55)), sfarbe(q.statusFarbe || G.text), 'middle', b - 10)
    } else {
      const tg = min(16, max(11, h * 0.2))
      Z.text(b / 2, tg * 0.75 + 2, q.titel, gr(tg), G.dim, 'middle', b - 8)
      const unten = zt && h >= 70 ? tg : 0
      const vh = min(64, (h - tg - unten) * 0.62)
      Z.text(b / 2, tg + 4 + (h - tg - unten - 4) / 2, wert, gr(vh), sfarbe(q.farbeWert || G.text), 'middle', b - 10)
      if (unten) Z.text(b / 2, h - tg * 0.7, zt, gr(tg * 0.85), G.dim, 'middle', b - 8)
    }
  }
  // Glider bis 0.10.x (vor der Linie): bleibt für Modelle, auf deren Funke noch ein älteres Glider läuft
  STILE.glider_alt = { name: 'Glider 0.10.1', hintergrund: G.bg, flaeche: gliderFlaeche, platz: gliderPlatz, zahlKomma: true,
    texte: { de: { ok: 'OK', phase: 'STANDARD-FLUGPHASE', motorAus: 'MOTOR AUS', motorAusK: 'MOT. AUS', empfang: 'Empfang', zMin: 'Min', zMax: 'Max', zMittel: 'Ø' },
      en: { ok: 'OK', phase: 'STANDARD FLIGHT MODE', motorAus: 'MOTOR OFF', motorAusK: 'MOT. OFF', empfang: 'Link', zMin: 'Min', zMax: 'Max', zMittel: 'Ø' } } }

  // ---------- DLG 0.6.0 (src/dlg/ansicht.lua, zeichnen.lua, kopf.lua): Farben wie Glider, Kacheln ohne Rand, Werte im Akzent ----------
  // Kopfleiste und Meldezeile oben (kopf.lua) und Seitentasten FLUG / F3K / STARTS unten (Z.tasten) zeichnet DLG selbst.
  const DLG_PHASE = hex([196, 181, 253])   // Z.PHASE[5], Beispielphase «Thermik» wie im Simulatorbild
  const dlgL = (W, H) => ({ W, H, s: min(W / 800, H / 480), kompakt: false })
  function dlgFeld(Z, x, y, b, h, r, f, dicke) {   // Z.feld: Rand in Farbe f, innen panel
    Z.rund(x, y, b, h, r, f)
    Z.rund(x + dicke, y + dicke, b - 2 * dicke, h - 2 * dicke, max(0, r - dicke), G.panel)
  }
  function dlgFlaeche(svg, a, k) {
    const L = dlgL(a.breite, a.hoehe), s = L.s
    const Z = zeichner(svg, L)
    const W = a.breite, H = a.hoehe
    Z.rechteck(0, 0, W, H, G.bg)
    gliderKopf(svg, a, k, 'dlg')
    const gp = floor(6 * s)
    // Seitentasten unten, FLUG ist die aktive Seite
    const kh = max(40 * s, 32), kb = (W - 4 * gp) / 3, d = max(1, floor(2 * s))
    k.T.tasten.forEach((t, i) => {
      const x = gp + i * (kb + gp), y = H - gp - kh, f = i === 0 ? G.hblau : G.text
      dlgFeld(Z, x, y, kb, kh, 8 * s, f, d)
      Z.text(x + kb / 2, y + kh / 2, t, 14, G.text, 'middle', kb - 12 * s)   // Z.knopf: Schrift immer Haupttext (0.6.0)
    })
  }

  function dlgPlatz(svg, b, h, q, k) {
    const L = dlgL(k.ansicht.breite, k.ansicht.hoehe), s = L.s
    const Z = zeichner(svg, L)
    const gr = (px) => max(6, px / (1.25 * s))
    Z.rechteck(0, 0, b, h, q.hintergrund || G.panel)
    if (q.leer) return
    const fg = q.farbeWert || G.hblau
    const tf = sfarbe(fg)   // Z.text: farbige Schrift im Hellen dunkler
    const th = min(18, max(9, h * 0.2)), pad = max(4, floor(8 * s)), tb = max(8, b - 2 * pad)
    const vz = q.w === 'lua:vario' && !q.zeit && parseFloat(String(q.zahlText).replace(',', '.')) > 0.05 ? '+' : ''
    const zahl = q.zeit ? q.zeitText : vz + q.zahlText
    const wert = q.einheit && !q.zeit ? `${zahl} ${q.einheit}` : zahl
    const zt = q.zusatz && q.zusatz !== 'keine' ? `${{ min: 'MIN ', max: 'MAX ', mittel: 'Ø ' }[q.zusatz]}${wert}` : null
    const d = q.darstellung
    if (d === 'status') {
      Z.text(pad, pad + th / 2, q.titel, gr(th), G.dim, 'start', tb)
      const phase = q.w === 'lua:flight_phase'
      Z.text(b / 2, (h + th) / 2 + pad / 2, phase ? k.T.phase : q.statusText, gr(min(h * 0.4, 34)), phase ? (k.hell ? hex(hellFarbe([196, 181, 253])) : DLG_PHASE) : (q.statusFarbe || G.grau), 'middle', b - 2 * pad)
    } else if (d === 'ring') {
      Z.text(b / 2, pad + th / 2, q.titel, gr(th), G.dim, 'middle', tb)
      const zh = zt ? th : 0
      const r = min(b * 0.42, (h - th - zh - 3 * pad) * 0.5)
      const cx = b / 2, cy = pad + th + pad + r
      const ri = max(2, r - max(4, r * 0.22))
      Z.bogen(cx, cy, ri, r, 225, 495, G.leer)
      if (q.anteil > 0) Z.bogen(cx, cy, ri, r, 225, 225 + q.anteil * 270, fg)
      Z.text(cx, cy - r * 0.08, zahl, gr(r * 0.62), G.mark, 'middle', 2 * ri - 4)
      if (q.einheit && !q.zeit) Z.text(cx, cy + r * 0.38, q.einheit, gr(max(8, r * 0.2)), G.dim, 'middle', 2 * ri - 4)
      if (zt) Z.text(cx, h - pad - th / 2, zt, gr(th), G.dim, 'middle', b - 2 * pad)
    } else if (d === 'balken_w') {
      Z.text(pad, pad + th / 2, q.titel, gr(th), G.dim, 'start', max(8, b * 0.5))
      const bh = max(6, floor(h * 0.22))
      const by = h - pad - bh - (zt ? th : 0)
      const vh = by - (pad + th) - pad
      Z.text(b - pad, pad + th / 2 + max(0, vh - th) / 2, wert, gr(max(th, min(vh + th, 44))), tf, 'end', b * 0.55)
      Z.rechteck(pad, by, b - 2 * pad, bh, G.leer)
      if (q.anteil > 0) Z.rechteck(pad, by, max(2, (b - 2 * pad) * q.anteil), bh, fg)
      if (zt) Z.text(b - pad, h - pad - th / 2, zt, gr(th), G.dim, 'end', b - 2 * pad)
    } else if (d === 'balken_s') {
      Z.text(b / 2, pad + th / 2, q.titel, gr(th), G.dim, 'middle', tb)
      const vh = min(30, max(12, h * 0.16)), zh = zt ? th : 0
      const bt = 2 * pad + th, bhoch = h - pad - vh - zh - pad - bt
      const bb = min(b * 0.4, 40), bx = (b - bb) / 2
      if (bhoch > 4) {
        Z.rechteck(bx, bt, bb, bhoch, G.leer)
        if (q.anteil > 0) { const f = max(2, bhoch * q.anteil); Z.rechteck(bx, bt + bhoch - f, bb, f, fg) }
      }
      Z.text(b / 2, h - pad - zh - vh / 2, wert, gr(vh), tf, 'middle', b - 2 * pad)
      if (zt) Z.text(b / 2, h - pad - th / 2, zt, gr(th), G.dim, 'middle', b - 2 * pad)
    } else if (d === 'kurve') {
      Z.text(pad, pad + th / 2, q.titel, gr(th), G.dim, 'start', max(8, b * 0.5))
      Z.text(b - pad, pad + th / 2, wert, gr(th * 1.3), tf, 'end', b * 0.48)
      const px = pad, py = 2 * pad + th, pb = b - 2 * pad, ph = h - 3 * pad - th - (zt ? th : 0)
      if (ph > 4) {
        Z.rechteck(px, py + ph, pb, 1, G.rand)
        let vor = null
        for (let j = 0; j <= 60; j++) {
          const sx = px + pb * j / 60, sy = py + ph - ph * (0.35 + 0.25 * Math.sin(j / 7) + 0.1 * Math.sin(j / 2.3))
          if (vor) Z.linie(vor[0], vor[1], sx, sy, fg)
          vor = [sx, sy]
        }
      }
      if (zt) Z.text(b - pad, h - pad - th / 2, zt, gr(th), G.dim, 'end', b - 2 * pad)
    } else {
      Z.text(pad, pad + th / 2, q.titel, gr(th), G.dim, 'start', tb)
      const vy = pad + th + (h - 2 * pad - th - (zt ? th : 0)) / 2
      Z.text(b - pad, vy, wert, gr(min(h * 0.42, 52)), tf, 'end', b - 2 * pad)
      if (zt) Z.text(b - pad, h - pad - th / 2, zt, gr(th), G.dim, 'end', b - 2 * pad)
    }
  }
  STILE.dlg = { name: 'DLG 0.6.0', hintergrund: G.bg, flaeche: dlgFlaeche, platz: dlgPlatz, zahlKomma: true,
    texte: { de: { ok: 'OK', phase: 'Thermik', tasten: ['FLUG', 'F3K', 'STARTS'] },
      en: { ok: 'OK', phase: 'Thermal', tasten: ['FLIGHT', 'F3K', 'LAUNCHES'] } } }

  // ---------- Gas Engine ECU 1.17.0 / Carb 0.17.0 (src/gas_ecu/ansicht.lua, gleich für Carb): Farben wie Glider, runde Kacheln ----------
  function gasPlatz(svg, b, h, q, k) {
    const L = layout(k.ansicht.breite, k.ansicht.hoehe)
    const Z = zeichner(svg, L)
    const s = L.s
    Z.rund(0, 0, b, h, 6 * s, G.rand)
    Z.rund(1, 1, b - 2, h - 2, 6 * s - 1, q.hintergrund || G.panel)
    if (q.leer) return
    const fb = q.farbeWert || G.hblau
    const wf = G.text
    const wert = q.zeit ? q.zeitText : (q.einheit ? `${q.zahlText} ${q.einheit}` : q.zahlText)
    const zl = q.zusatz && q.zusatz !== 'keine' ? `${{ min: 'Min', max: 'Max', mittel: 'Ø' }[q.zusatz]} ${q.zahlText}` : null
    k.symbol(svg, q, q.darstellung === 'status' ? (q.statusFarbe || wf) : fb)
    const sg = sfarbe(G.gruen)   // grüne Schrift (Z.text stellt sie im Hellen um)
    const th = max(15, 16 * s)
    const d = q.darstellung
    // Darstellungen des Luas (ab Gas Engine 1.11.0 / 0.11.0), nach dem Simulatorbild «16 Studio Zylinder und Tank» (Beispielwerte)
    if (d === 'zylinder') {
      Z.text(b / 2, th * 0.6 + 2 * s, (q.p.titel || k.T.zylinder).toUpperCase(), 13, G.dim, 'middle', b - 8 * s)
      // Säulenzahl aus der Einstellung «Zylinder» (zyl_anz, 1–5), Breite und Schrift wie seite1.lua (Gas 1.14.0)
      const n = k.zyl || 2, sb = b * (n === 5 ? 0.12 : n === 4 ? 0.15 : n === 3 ? 0.19 : n === 1 ? 0.30 : 0.24), sh = min(120 * s, h - th - 90 * s)
      const tg = n === 5 ? 17 : n === 4 ? 20 : n === 3 ? 24 : 28
      const top = th + 30 * s
      for (let i = 0; i < n; i++) {
        const cx = b * (i + 0.5) / n, x0 = cx - sb / 2
        Z.text(cx, top - 16 * s, `Z${i + 1}`, 13, G.dim, 'middle')
        Z.rechteck(x0 + 8 * s, top - 8 * s, sb - 16 * s, 4 * s, G.grau); Z.rechteck(cx - 2 * s, top - 12 * s, 4 * s, 6 * s, G.grau)
        Z.rund(x0, top - 2 * s, sb, sh, 3 * s, G.rand); Z.rechteck(x0 + 1, top - 1 * s, sb - 2, sh - 2, G.leer)
        for (let j = 1; j < 10; j++) { Z.rechteck(x0 - 8 * s, top + sh * j / 10, 5 * s, 1, G.grau); Z.rechteck(x0 + sb + 3 * s, top + sh * j / 10, 5 * s, 1, G.grau) }
        const f = 0.62 - i * 0.02
        Z.rechteck(x0 + 2, top + sh * (1 - f), sb - 4, sh * f - 3, G.gruen)
        Z.rechteck(x0 - 2 * s, top + sh * (1 - f) - 4 * s, sb + 4 * s, 2, G.text)
        Z.text(cx, top + sh + 18 * s, `${142 - i * 4}°`, tg, sg, 'middle', sb + 20 * s)
      }
      Z.text(b / 2, h - 14 * s, 'Diff 4°   |   max 151°', 12, G.dim, 'middle', b - 8 * s)
      return
    }
    if (d === 'tank') {
      Z.text(b / 2, th * 0.6 + 2 * s, (q.p.titel || k.T.tank).toUpperCase(), 13, G.dim, 'middle', b - 8 * s)
      const sx = 10 * s, sy = th + 18 * s, sw = min(36 * s, b * 0.2), shh = h - sy - 10 * s
      Z.rund(sx, sy, sw, shh, 3 * s, G.rand); Z.rechteck(sx + 1, sy + 1, sw - 2, shh - 2, G.leer)
      Z.rechteck(sx + 2, sy + shh * 0.28, sw - 4, shh * 0.72 - 2, G.gruen)
      for (let xx = sx - 4 * s; xx < sx + sw + 10 * s; xx += 6 * s) Z.rechteck(xx, sy + shh * 0.85, 3 * s, 1, G.orange)
      const tx = sx + sw + 10 * s
      const z = [['72 %', 20, sg], ['1830 ml', 12, G.text], ['', 6], [k.T.verbr, 12, G.text], [k.T.fluss, 12, G.text], ['', 6], [k.T.restzeit, 12, G.dim], [k.T.restWert, 15, G.text]]
      let y = sy + 10 * s
      for (const [t, g, f] of z) { if (t) Z.text(tx, y, t, g, f, 'start', b - tx - 6 * s); y += (g + 6) * s }
      const kb = min(b - tx - 8 * s, 140 * s), kh = 26 * s
      Z.rund(b - kb - 10 * s, h - kh - 10 * s, kb, kh, 4 * s, G.blau); Z.rund(b - kb - 10 * s + 1, h - kh - 10 * s + 1, kb - 2, kh - 2, 4 * s - 1, G.panel)
      Z.text(b - kb / 2 - 10 * s, h - kh / 2 - 10 * s, k.T.vollgetankt, 12, G.text, 'middle', kb - 6)
      return
    }
    if (d === 'zahl' || d === 'status') {
      Z.text(b / 2, th * 0.6 + 2 * s, q.titel, 13, G.dim, 'middle', b - 8 * s)
      const ym = (h + th) / 2 - (zl ? 6 * s : 0)
      Z.text(b / 2, ym, d === 'status' ? q.statusText : wert, d === 'status' ? 20 : 24, d === 'status' ? sfarbe(q.statusFarbe || wf) : wf, 'middle', b - 8 * s, true)
      if (zl) Z.text(b / 2, h - 9 * s, zl, 12, G.dim, 'middle', b - 8 * s)
    } else if (d === 'ring') {
      Z.text(b / 2, 4 * s + th / 2, q.titel, 13, G.dim, 'middle', b - 10 * s)
      const oben = 6 * s + th
      const r2 = min(b * 0.36, (h - oben - 4 * s) * 0.56)
      const r1 = r2 - max(5, floor(r2 * 0.16))
      const cx = b / 2, cy = oben + r2 + 2 * s
      Z.bogen(cx, cy, r1, r2, 225, 495, G.rand)
      if (q.anteil > 0) Z.bogen(cx, cy, r1, r2, 225, 225 + 270 * q.anteil, fb)
      Z.text(cx, cy - 2 * s, wert, 22, wf, 'middle', r1 * 1.8, true)
      if (zl) Z.text(cx, cy + r1 * 0.55, zl, 12, G.dim, 'middle', r1 * 1.6)
    } else if (d === 'balken_w' || d === 'kurve') {
      Z.text(8 * s, th * 0.6 + 2 * s, q.titel, 13, G.dim, 'start', b * 0.5)
      Z.text(b - 8 * s, th * 0.6 + 2 * s, wert, 16, wf, 'end', b * 0.5, true)
      if (d === 'balken_w') {
        const by = th + 6 * s, bh = max(6, h - th - 12 * s - (zl ? 12 * s : 0))
        Z.rund(8 * s, by, b - 16 * s, bh, 3 * s, G.grau); Z.rund(8 * s + 1, by + 1, b - 16 * s - 2, bh - 2, 3 * s - 1, G.leer)
        if (q.anteil > 0) Z.rechteck(8 * s + 2, by + 2, (b - 16 * s - 4) * q.anteil, bh - 4, fb)
        if (zl) Z.text(b / 2, h - 8 * s, zl, 12, G.dim, 'middle', b - 8 * s)
      } else {
        const gx = 8 * s, gy = th + 6 * s, gb = b - 16 * s, gh = h - th - 12 * s
        let vor = null
        for (let j = 0; j <= 60; j++) {
          const sx = gx + gb * j / 60, sy = gy + gh * (1 - (0.35 + 0.25 * Math.sin(j / 7) + 0.1 * Math.sin(j / 2.3)))
          if (vor) Z.linie(vor[0], vor[1], sx, sy, fb)
          vor = [sx, sy]
        }
      }
    } else if (d === 'balken_s') {
      Z.text(b / 2, th * 0.6 + 2 * s, q.titel, 13, G.dim, 'middle', b - 6 * s)
      const unten = 18 * s + (zl ? 12 * s : 0)
      const bw = min(b * 0.5, 40 * s), by = th + 6 * s, bh = max(6, h - th - 10 * s - unten)
      Z.rund((b - bw) / 2, by, bw, bh, 3 * s, G.grau); Z.rund((b - bw) / 2 + 1, by + 1, bw - 2, bh - 2, 3 * s - 1, G.leer)
      if (q.anteil > 0) Z.rechteck((b - bw) / 2 + 2, by + 2 + (bh - 4) * (1 - q.anteil), bw - 4, (bh - 4) * q.anteil, fb)
      Z.text(b / 2, by + bh + 9 * s, wert, 15, wf, 'middle', b - 6 * s, true)
      if (zl) Z.text(b / 2, h - 7 * s, zl, 12, G.dim, 'middle', b - 6 * s)
    }
  }
  // Kopf wie Glider: Kopfleiste (Zustand, Motor | VFR, Flugzeit) bzw. Kompaktleiste; darunter Platz für die Meldezeile
  function gasFlaeche(svg, a, k) {
    const Z = zeichner(svg, layout(a.breite, a.hoehe))
    Z.rechteck(0, 0, a.breite, a.hoehe, G.bg)
    gliderKopf(svg, a, k, 'gas')
  }
  const GAS_DE = { zylinder: 'Zylinder', tank: 'Kraftstoff', verbr: 'Verbr. 720 ml', fluss: 'Fluss 38 ml/min', restzeit: 'Restzeit', restWert: 'ca. 48 min', vollgetankt: 'VOLLGETANKT' }
  const GAS_EN = { zylinder: 'Cylinders', tank: 'Fuel', verbr: 'Used 720 ml', fluss: 'Flow 38 ml/min', restzeit: 'Time left', restWert: 'approx. 48 min', vollgetankt: 'REFUELLED' }
  // hellText: Ersatz für fast weisse Studio-Farben im hellen Design (Gas 1.17.0: Haupttext R(90, 85, 90))
  const GAS = { hintergrund: G.bg, flaeche: gasFlaeche, platz: gasPlatz, zahlKomma: true, hellText: [90, 85, 90] }
  const GAS_KOPF_DE = { ok: 'LÄUFT', motor: 'MOTOR LÄUFT', empfang: 'Empfang' }, GAS_KOPF_EN = { ok: 'RUNNING', motor: 'ENGINE RUNNING', empfang: 'Empfang' }
  STILE.gas_ecu = { ...GAS, name: 'Gas Engine ECU 1.17.0', texte: { de: { ...GAS_KOPF_DE, ...GAS_DE }, en: { ...GAS_KOPF_EN, ...GAS_EN } } }
  STILE.gas_carb = { ...GAS, name: 'Gas Engine Carb 0.17.0', texte: { de: { ...GAS_KOPF_DE, ...GAS_DE }, en: { ...GAS_KOPF_EN, ...GAS_EN } } }

  // ---------- Einheitliche Linie (ab Lua-Studio 0.18.0): Electric 0.15.0 (linie.lua 1.0.0, ansicht.lua, seite2.lua, seite3.lua) ----------
  // Raster wie Z.layout der Linie (window.LINIE, kein Faktor 0,72 mehr), Kachel Radius 8 / Rand 1, Balken links bzw.
  // Streifen oben in der Zustandsfarbe (überwacht: grün) oder im Akzent, Ring in zwei festen Grössen, Zählertaste.
  // Seiten 2 und 3 nur als Ansicht mit Beispielwerten (wie die Simulatorbilder des Luas).
  const LL = (W, H) => { const L = window.LINIE.layout(W, H); return { ...L, klein: W < 560 } }
  function linieZeichner(svg, L) {
    const Z = zeichner(svg, L)
    const hoehe = (gr) => { const ziel = gr * 1.25 * L.s + 0.5; let i = 0; for (let k = 1; k < SCHRIFT.length; k++) if (SCHRIFT[k] <= ziel) i = k; return SCHRIFT[i] }
    Z.hoehe = hoehe
    // Z.wert: ab Grösse 20 Zahl und Einheit getrennt mit 20 % der Schrifthöhe Abstand; ohne Wert der graue Strich
    Z.wert = (x, ym, t, gr, f, ausr = 'start', maxB, fett) => {
      if (t === null || t === undefined) { const b = floor(gr * 0.7 * L.s + 0.5), d = max(2, floor(gr * 0.09 * L.s + 0.5)); Z.rechteck(ausr === 'middle' ? x - b / 2 : ausr === 'end' ? x - b : x, ym - d / 2, b, d, E.grau); return [b, 0] }
      const m = gr >= 20 ? /^(.*\S) (\S+)$/.exec(String(t)) : null
      if (!m) return Z.text(x, ym, t, gr, f, ausr, maxB, fett)
      const ziel = gr * 1.25 * L.s + 0.5
      let i = 0
      for (let k = 1; k < SCHRIFT.length; k++) if (SCHRIFT[k] <= ziel) i = k
      const mass = () => { const h = SCHRIFT[i]; return [textBreite(m[1], h), textBreite(m[2], h), floor(h * 0.2)] }
      let [ba, be, lz] = mass()
      while (maxB && ba + lz + be > maxB && i > 0) { i--; [ba, be, lz] = mass() }
      const h = SCHRIFT[i], bt = ba + lz + be
      const x0 = floor(ausr === 'end' ? x - bt : ausr === 'middle' ? x - bt / 2 : x)
      const y = floor(ym - h / 2) + h * 0.8
      for (const dx of fett ? [0, 1] : [0]) for (const [xx, tt] of [[x0, m[1]], [x0 + ba + lz, m[2]]]) {
        const e = document.createElementNS(NS, 'text')
        for (const [k, v] of Object.entries({ x: xx + dx, y, fill: f, 'font-size': em(h), 'font-family': FAMILIE })) e.setAttribute(k, v)
        e.textContent = tt; svg.appendChild(e)
      }
      return [bt, h]
    }
    // Kachel: Radius 8, Rand 1 (Alarm 3 in Rot), Innenfläche mit 2 px abgeschrägten Ecken
    Z.kachel = (x, y, b, h, rand, innen) => {
      Z.rund(x, y, b, h, floor(8 * L.s), rand || C.rand)
      const d = rand ? max(2, floor(3 * L.s + 0.5)) : 1
      Z.rund(x + d, y + d, b - 2 * d, h - 2 * d, 2, innen || C.kachel)
    }
    Z.balken = (x, y, b, h, anteil, f) => {
      Z.rund(x, y, b, h, 3 * L.s, C.spur)
      const a = max(0, min(1, anteil || 0))
      if (a > 0) Z.rund(x + 2, y + 2, max(2, (b - 4) * a), h - 4, 2 * L.s, f)
    }
    Z.knopf = (x, y, b, h, t, f, voll, gr, tf) => {
      const r = 8 * L.s
      Z.rund(x, y, b, h, r, f)
      if (!voll) { const d = max(2, floor(2 * L.s + 0.5)); Z.rund(x + d, y + d, b - 2 * d, h - 2 * d, r - d, C.kachel) }
      Z.text(x + b / 2, y + h / 2, t, gr || 15, voll ? E.dunkel : (tf || C.weiss), 'middle', b - 10 * L.s, true)
    }
    return Z
  }

  // Kompaktleiste der Linie (zeichnen.lua leisteB1): 36 hoch, links die Zeit 18 fett, rechts der Empfang 15,
  // dazwischen Zustand (mind. 90), Flugphase und Motor; Pillen 26 hoch
  function linieLeiste(Z, k, kopf) {
    const L = Z.L, s = L.s, W = L.W, sb = L.kh
    Z.rechteck(0, 0, W, sb, C.kachel)
    let x = 8 * s
    const zt = k.zeit || '4:26'
    Z.text(x, sb / 2, zt, 18, C.weiss, 'start', null, true)
    x += Z.breite(zt, 18) + 12 * s
    const rb = Z.text(W - 8 * s, sb / 2, kopf.empfangLeiste, 15, C.weiss, 'end')[0]
    const rest = W - 8 * s - rb - 12 * s
    const ph = max(18, floor(26 * s)), py = floor((sb - ph) / 2), gr = ph * 0.92 / (1.25 * s), ab = max(4, floor(6 * s))
    const pille = (t, f, voll, mind, tf) => {
      let b = max(mind || 0, Z.breite(t, gr) + ph * 0.8)
      if (x + b > rest) b = rest - x
      if (b < ph * 1.5) return
      pilleK(Z, x, py, b, ph, t, f, voll, gr, tf)
      x += b + ab
    }
    if (kopf.leistePillen) {                                  // Glider: Zustand, Motor (grüner Rand), Flugphase (Akzentrand)
      for (const p of kopf.leistePillen) pille(p.t, E[p.f], p.voll, p.mind && p.mind * s, p.tf && E[p.tf])
      return
    }
    pille(k.T.ok, E.gruen, true, 90 * s)
    if (k.phase) pille(k.phase, E.akzent, false, null, E.text)
    pille(k.T.scharf, E.akzent, true)
  }

  // Hintergrund der Seite: Kopfleiste (Seitenzähler n/3) bzw. Kompaktleiste, die Meldezeile bleibt leer (keine Meldung),
  // im Vollbild 800 × 480 die Zählertaste. Seiten 2 und 3 zeichnet das Lua ganz (nur Ansicht).
  function linieFlaeche(svg, a, k) {
    const L = LL(a.breite, a.hoehe)
    const Z = linieZeichner(svg, L)
    const P = k.regeln || {}
    Z.rechteck(0, 0, a.breite, a.hoehe, C.bg)
    const kopf = { ...KOPF[P.kopf || 'electric'](k.T, k, L.W), seiten: P.seiten || 3, seite: k.seite || 1, empfangLeiste: 'VFR 97 %' }
    if (P.leistePillen) kopf.leistePillen = kopf.kompakt
    if (L.kompakt) linieLeiste(Z, k, kopf)
    else kopfleiste(Z, kopf)
    const seite = k.seite || 1
    // Zahlen der Beispielseiten wie Z.zahl: deutsch mit Komma
    const kx = { ...k, zahl: (x, d) => { const t = Number(x).toFixed(d); return k.T.dezKomma || [LINIE_TEXTE.de, GLIDER_LINIE_TEXTE.de, STILE.heli.texte.de, STILE.jet.texte.de, STILE.gas_ecu.texte.de, STILE.gas_carb.texte.de].includes(k.T) ? t.replace('.', ',') : t } }
    if (seite === 2) return (P.seite2 || linieSeite2)(Z, kx)
    if (seite === 3) return (P.seite3 || linieSeite3)(Z, kx)
    if (P.zaehler && L.W === 800 && L.H === 480) {
      Z.rund(6, 434, 192, 40, 8 * L.s, C.spur)
      Z.text(6 + 96, 454, k.T.zaehler, 16, C.weiss, 'middle', 192 - 12 * L.s, true)
    }
  }

  // Farben eines Platzes nach dem Zustand (q.st: 2 Alarm, 1 Warnung, 0 in Ordnung, null nicht überwacht): Grenze vor
  // Farbstufe und Grundfarbe. fg Fläche, tf Schrift, streifen Balken links bzw. Streifen oben, rand Kachelrand bei Alarm
  function zustandFarben(q, fgWerk, tfWerk) {
    const fA = q.farbeAlarm || C.rot
    const fg = q.st === 2 ? fA : q.st === 1 ? (q.farbeWarn || C.orange) : (q.farbeWert || fgWerk)
    const tf = !q.st && !q.farbeWert ? tfWerk : sfarbe(fg)
    return { fg, tf, rand: q.st === 2 ? fA : null, streifen: q.st === null ? C.akzent : [C.gruen, C.orange, C.rot][q.st] }
  }
  // Ring nur in den zwei Grössen der Linie; null: keine passt, der Platz zeigt den Wert als Zahl
  function ringGroesse(s, b, h) {
    for (const r of [[66, 12, 32, 28], [48, 9, 24, 22]]) {
      const ra = r[0] * s
      if (h - (r[2] + r[3]) * s >= ra * 1.71 && b >= 2 * ra + 12 * s) return { ra, sw: r[1] * s, ob: r[2] * s, un: r[3] * s }
    }
    return null
  }
  function streifenLinks(Z, h, f, kompakt) {
    const s = Z.L.s
    if (kompakt) Z.rechteck(3 * s, 8 * s, max(2, floor(3 * s + 0.5)), h - 16 * s, f)
    else Z.rechteck(4 * s, 10 * s, max(2, floor(4 * s + 0.5)), h - 20 * s, f)
  }
  function beispielKurve(Z, px, py, pb, ph, f) {
    let vor = null
    for (let j = 0; j <= 60; j++) {
      const sx = px + pb * j / 60, sy = py + ph - ph * (0.35 + 0.25 * Math.sin(j / 7) + 0.1 * Math.sin(j / 2.3))
      if (vor) Z.linie(vor[0], vor[1], sx, sy, f)
      vor = [sx, sy]
    }
  }

  // Platz der Studio-Datei wie zeichnePlatz/berechne in ansicht.lua. Abweichungen je Lua: regeln.bau (jet, heli, dlg)
  function liniePlatz(svg, b, h, q, k) {
    const L = LL(k.ansicht.breite, k.ansicht.hoehe)
    const Z = linieZeichner(svg, L)
    const R = k.regeln || {}, heli = R.bau === 'heli', dlg = R.bau === 'dlg', jet = R.bau === 'jet'
    const s = L.s, komp = L.kompakt && !heli
    const gr = (px) => max(6, px / (1.25 * s))
    if (q.leer && dlg) { Z.rechteck(0, 0, b, h, q.hintergrund || C.bg); return }
    const F = zustandFarben(q, C.hblau, jet ? C.weiss : sfarbe(C.hblau))
    Z.kachel(0, 0, b, h, q.leer ? null : F.rand, q.hintergrund)
    if (q.leer) return
    const { fg, streifen } = F
    const tf = jet && (q.st === 2 ? q.farbeAlarm : q.st === 1 ? q.farbeWarn : q.farbeWert) ? fg : F.tf   // Jet: eigene Farbe unverändert
    const th = min(18, max(heli ? 10 : 9, h * 0.2)), pad = max(4, floor((dlg ? 8 : 6) * s)), gth = gr(th)
    const tx = heli ? max(pad, floor(16 * s)) : floor((komp ? 12 : 16) * s), tb = max(8, b - tx - pad), tcx = dlg || heli ? b / 2 : (tx + b - pad) / 2
    const eh = k.symbol(svg, q, fg, th, pad).amWert ? q.einheit : ''
    const zahl = q.zeit ? q.zeitText : q.vorzeichen + q.zahlText
    const mitEh = (z) => (!q.zeit && eh ? `${z} ${eh}` : z), wert = mitEh(zahl)
    const zt = q.zusatz && q.zusatz !== 'keine' ? `${{ min: 'MIN ', max: 'MAX ', mittel: 'Ø ' }[q.zusatz]}${mitEh(q.zeit ? zahl : q.zahlText)}` : null
    const ring = q.darstellung === 'ring' ? ringGroesse(s, b, h) : null
    const d = q.darstellung === 'ring' && !ring ? 'zahl' : q.darstellung
    // Titel bei Alarm: Electric und DLG hell (Zahl, Ring), Jet nur im Ring, Heli in der Alarmfarbe (nicht bei Balken und Kurve)
    const tAlarm = q.st !== 2 ? C.titel : heli ? sfarbe(fg) : C.titelAlarm
    if (d !== 'ring' && d !== 'balken_s') streifenLinks(Z, h, heli && F.rand ? F.rand : streifen, komp)
    if (d === 'status') {
      Z.text(tx, pad + th / 2, q.titel, gth, heli ? tAlarm : C.titel, 'start', tb)
      const f = R.statusFarbe && q.zustand !== null ? R.statusFarbe(q) : q.statusFarbe
      Z.wert(b / 2, (h + th) / 2 + pad / 2, q.statusText, gr(heli ? min(h * 0.45, 40) : min(h * 0.4, 34)), sfarbe(f || C.gruen), 'middle', b - 2 * pad, !dlg)
    } else if (d === 'ring') {
      const { ra, sw, ob, un } = ring, gross = ra > 60 * s
      Z.rechteck(10 * s, 3 * s, b - 20 * s, max(2, floor((gross ? 4 : 3) * s + 0.5)), heli && F.rand ? F.rand : streifen)
      Z.text(b / 2, (gross ? 19 : 14) * s, q.titel, gross ? 14 : 12, tAlarm, 'middle', b - 16 * s)
      const cx = b / 2, cy = ob + ra + (h - ob - un - ra * 1.71) / 2
      Z.bogen(cx, cy, ra - sw, ra, 225, 495, C.spur)
      if (q.anteil > 0) Z.bogen(cx, cy, ra - sw, ra, 225, 225 + q.anteil * 270, fg)
      const lang = !heli && String(zahl).length > 3
      const zg = gross ? (lang ? 34 : 42) : (lang ? 20 : 24)
      const vy = cy - 4 * s
      const hw = Z.wert(cx, vy, zahl, zg, q.st > 0 ? tf : C.weiss, 'middle', 2 * (ra - sw) - 6 * s, true)[1]
      if (eh && !q.zeit) Z.text(cx, heli ? cy + ra * 0.42 : vy + max(hw || 0, 16 * s) / 2 + (gross ? 9 : 7) * s, eh, heli ? gr(max(10, 11.25 * s)) : 9, C.titel, 'middle', 2 * (ra - sw) - 10 * s)
      if (zt) Z.text(cx, h - (gross ? 16 : 12) * s, zt, gross ? 12 : 10, C.titel, 'middle', b - 16 * s)
    } else if (d === 'balken_w') {
      Z.text(tx, pad + th / 2, q.titel, gth, C.titel, 'start', max(8, b * 0.5 - (tx - pad)))
      const bh = max(6, floor(h * 0.22))
      const by = h - pad - bh - (zt ? th : 0)
      const vh = by - (pad + th) - pad
      Z.wert(b - pad, pad + th / 2 + max(0, vh - th) / 2, wert, gr(max(th, min(vh + th, 44))), tf, 'end', b * 0.55, true)
      const bx = dlg || heli ? tx : pad                       // DLG und Heli: Balken erst rechts vom Streifen
      Z.balken(bx, by, b - bx - pad, bh, q.anteil, fg)       // wie die Preset-Balken: Spur als Rahmen, Füllung 2 px innen
      if (zt) Z.text(b - pad, h - pad - th / 2, zt, gth, C.gelb, 'end', b - 2 * pad)
    } else if (d === 'balken_s') {
      Z.text(tcx, pad + th / 2, q.titel, gth, C.titel, 'middle', heli ? b - 2 * pad : tb)
      const vh = min(30, max(12, h * 0.16)), zh = zt ? th : 0
      const bt = 2 * pad + th, bhoch = h - pad - vh - zh - pad - bt
      const bb = min(b * 0.4, 40), bx = (b - bb) / 2
      if (bhoch > 4) {
        Z.rund(bx, bt, bb, bhoch, 3, C.spur)                  // Spur als Rahmen, Füllung 2 px innen
        if (q.anteil > 0) { const f = max(2, (bhoch - 4) * q.anteil); Z.rund(bx + 2, bt + bhoch - 2 - f, bb - 4, f, 2, fg) }
      }
      Z.wert(b / 2, h - pad - zh - vh / 2, wert, gr(vh), tf, 'middle', b - 2 * pad, true)
      if (zt) Z.text(b / 2, h - pad - th / 2, zt, gth, C.gelb, 'middle', b - 2 * pad)
    } else if (d === 'kurve') {
      Z.text(tx, pad + th / 2, q.titel, gth, C.titel, 'start', max(8, b * 0.5 - (tx - pad)))
      Z.wert(b - pad, pad + th / 2, heli ? zahl : wert, gr(th * 1.3), tf, 'end', b * 0.48, true)
      const px = dlg || heli ? tx : pad, py = 2 * pad + th, pb = b - px - pad, ph = h - 3 * pad - th - (zt ? th : 0)
      if (ph > 4) {
        Z.rechteck(px, py + ph, pb, 1, C.linie)
        beispielKurve(Z, px, py, pb, ph, fg)
      }
      if (zt) Z.text(b - pad, h - pad - th / 2, zt, gth, C.gelb, 'end', b - 2 * pad)
    } else {
      Z.text(tx, pad + th / 2, q.titel, gth, jet ? C.titel : tAlarm, 'start', tb)
      const vy = pad + th + (h - 2 * pad - th - (zt ? th : 0)) / 2
      Z.wert(b - pad, vy, wert, gr(min(h * 0.42, 52)), jet ? fg : tf, 'end', dlg ? tb : b - 2 * pad, true)
      if (zt) Z.text(b - pad, h - pad - th / 2, zt, gth, C.gelb, 'end', b - 2 * pad)
    }
  }

  // Platz der Studio-Datei wie A.zeichne in ansicht.lua von Gas Engine ECU 1.18.0 / Carb 0.18.0: Titel 13 und Wert 24
  // mittig, Einheit immer am Wert, Zusatzzeile «Min/Max/Ø» ohne Einheit; Platz «leer» wird nicht gezeichnet
  function gasLiniePlatz(svg, b, h, q, k) {
    if (q.leer) return
    const L = LL(k.ansicht.breite, k.ansicht.hoehe)
    if (q.darstellung === 'zylinder' || q.darstellung === 'tank') { gasGruppe(svg, L, b, h, q, k); return }
    const Z = linieZeichner(svg, L)
    const s = L.s
    const F = zustandFarben(q, C.hblau, C.weiss)
    const { fg, streifen } = F, wf = q.st > 0 ? F.tf : C.weiss
    Z.kachel(0, 0, b, h, F.rand, q.hintergrund)
    const zst = q.zustand !== null
    const wert = zst ? q.statusText : (q.einheit ? `${q.zahlText} ${q.einheit}` : q.zahlText)
    const zl = q.zusatz && q.zusatz !== 'keine' ? `${{ min: 'Min', max: 'Max', mittel: 'Ø' }[q.zusatz]} ${zst ? q.zustand : q.zahlText}` : null
    const ring = q.darstellung === 'ring' && !zst ? ringGroesse(s, b, h) : null
    const d = zst ? 'status' : q.darstellung === 'ring' && !ring ? 'zahl' : q.darstellung
    const th = max(15, 16 * s)
    if (d !== 'ring' && d !== 'balken_s') streifenLinks(Z, h, streifen, L.kompakt)
    if (d === 'zahl' || d === 'status') {
      Z.text(b / 2, th * 0.6 + 2 * s, q.titel, 13, C.titel, 'middle', b - 8 * s)
      Z.wert(b / 2, (h + th) / 2 - (zl ? 6 * s : 0), wert, d === 'status' ? 20 : 24, zst ? sfarbe(q.statusFarbe || wf) : wf, 'middle', b - 8 * s)
      if (zl) Z.text(b / 2, h - 9 * s, zl, 12, C.titel, 'middle', b - 8 * s)
    } else if (d === 'ring') {
      const { ra, sw, ob, un } = ring, gross = ra > 60 * s
      Z.rechteck(10 * s, 3 * s, b - 20 * s, max(2, floor((gross ? 4 : 3) * s + 0.5)), streifen)
      Z.text(b / 2, (gross ? 19 : 14) * s, q.titel, gross ? 14 : 12, q.st === 2 ? C.titelAlarm : C.titel, 'middle', b - 16 * s)
      const cx = b / 2, cy = ob + ra + (h - ob - un - ra * 1.71) / 2
      Z.bogen(cx, cy, ra - sw, ra, 225, 495, C.spur)
      if (q.anteil > 0) Z.bogen(cx, cy, ra - sw, ra, 225, 225 + 270 * q.anteil, fg)
      const lang = q.zahlText.length > 3, vy = cy - 4 * s
      const hw = Z.wert(cx, vy, q.zahlText, gross ? (lang ? 34 : 42) : (lang ? 20 : 24), wf, 'middle', 2 * (ra - sw) - 6 * s, true)[1]
      if (q.einheit) Z.text(cx, vy + max(hw || 0, 16 * s) / 2 + (gross ? 9 : 7) * s, q.einheit, 9, C.titel, 'middle', 2 * (ra - sw) - 10 * s)
      if (zl) Z.text(cx, h - (gross ? 16 : 12) * s, zl, gross ? 12 : 10, C.titel, 'middle', b - 16 * s)
    } else if (d === 'balken_s') {
      Z.text(b / 2, th * 0.6 + 2 * s, q.titel, 13, C.titel, 'middle', b - 6 * s)
      const unten = 18 * s + (zl ? 12 * s : 0), bw = min(b * 0.5, 40 * s), by = th + 6 * s, bh = max(6, h - th - 10 * s - unten)
      Z.rund((b - bw) / 2, by, bw, bh, 3 * s, C.spur)
      if (q.anteil > 0) Z.rechteck((b - bw) / 2 + 2, by + 2 + (bh - 4) * (1 - q.anteil), bw - 4, (bh - 4) * q.anteil, fg)
      Z.wert(b / 2, by + bh + 9 * s, wert, 15, wf, 'middle', b - 6 * s)
      if (zl) Z.text(b / 2, h - 7 * s, zl, 12, C.titel, 'middle', b - 6 * s)
    } else {
      Z.text(16 * s, th * 0.6 + 2 * s, q.titel, 13, C.titel, 'start', b * 0.5 - 12 * s)
      Z.wert(b - 8 * s, th * 0.6 + 2 * s, wert, 16, wf, 'end', b * 0.5)
      if (d === 'kurve') beispielKurve(Z, 14 * s, th + 6 * s, b - 22 * s, h - th - 12 * s, fg)
      else {
        Z.balken(12 * s, th + 6 * s, b - 20 * s, max(6, h - th - 12 * s - (zl ? 12 * s : 0)), q.anteil, fg)
        if (zl) Z.text(b / 2, h - 8 * s, zl, 12, C.titel, 'middle', b - 8 * s)
      }
    }
  }
  // Plätze «zylinder» und «tank»: Routinen der Seite 1 (seite1.lua) mit eigenem Massstab (Spalte 247 × 356 bzw. 316)
  function gasGruppe(svg, L0, b, h, q, k) {
    const zyl = q.darstellung === 'zylinder'
    const s = min(1.2 * L0.s, b / 247, h / (zyl ? 356 : 316)), klein = s < 0.7
    const Z = linieZeichner(svg, { ...L0, s })
    Z.kachel(0, 0, b, h)
    Z.text(b / 2, 19 * s, q.p.titel || (zyl ? k.T.zylinder : k.T.tank).toUpperCase(), 14, C.titel, 'middle', b - 12 * s)
    if (zyl) {
      const n = k.zyl || 2, cw = b * (n === 5 ? 0.12 : n === 4 ? 0.15 : n === 3 ? 0.19 : n === 1 ? 0.30 : 0.24), bt = 64 * s, bh = h * 0.46
      const rp = (n === 5 ? 6 : 9) * s, r = max(1, floor(1.5 * s))
      let gz = n === 5 ? 17 : n === 4 ? 20 : n === 3 ? 24 : 28
      while (gz > 12 && Z.breite('888 °C', gz) + 4 * s > b / n) gz -= 2
      const grad = Z.breite('888 °C', gz) + 4 * s <= b / n ? ' °C' : ''
      for (let i = 0; i < n; i++) {
        const cx = b * (n === 2 ? (i ? 0.73 : 0.27) : (i + 0.5) / n), temp = 142 - 4 * i, hoch = 151 - 4 * i
        Z.text(cx, 41 * s, `Z${i + 1}`, 15, C.titel, 'middle')
        Z.rechteck(cx - 4 * s, bt - 14 * s, 8 * s, 10 * s, C.grau)
        Z.rund(cx - cw * 0.42, bt - 5 * s, cw * 0.84, 8 * s, 3 * s, C.grau)
        for (let j = 1; j < 9; j++) Z.rechteck(cx - cw / 2 - rp, bt + 4 * s + bh * j / 9 - 1.5 * s, cw + 2 * rp, max(1, floor(3 * s + 0.5)), C.grau)
        Z.rund(cx - cw / 2, bt + 4 * s, cw, bh, 4 * s, C.grau); Z.rund(cx - cw / 2 + r, bt + 4 * s + r, cw - 2 * r, bh - 2 * r, 4 * s - r, C.spur)
        const fh = (bh - 4) * temp / 250
        Z.rechteck(cx - cw / 2 + 2, bt + 4 * s + 2 + (bh - 4) - fh, cw - 4, fh, C.gruen)
        Z.rechteck(cx - cw / 2 - 3 * s, bt + 4 * s + bh * (1 - hoch / 250) - 1, cw + 6 * s, 2, C.weiss)
        Z.text(cx, bt + bh + 30 * s, `${temp}${grad}`, gz, sfarbe(C.gruen), 'middle', b / n - 4 * s, true)
      }
      Z.text(b / 2, h - 19 * s, ['Diff 4 °C', ...(klein ? [] : ['Max 151 °C'])].slice(n > 1 ? 0 : 1).join(' | '), 13, C.grau, 'middle', b - 12 * s)
      return
    }
    const y = 34 * s, tx = 14 * s, tw = 46 * s, th = h - y - 14 * s, r = max(1, floor(1.5 * s))
    Z.rund(tx, y, tw, th, 6 * s, C.grau); Z.rund(tx + r, y + r, tw - 2 * r, th - 2 * r, 6 * s - r, C.spur)
    const fh = (th - 6) * 0.72
    Z.rechteck(tx + 3, y + 3 + (th - 6) - fh, tw - 6, fh, C.gruen)
    for (let x = floor(tx - 4 * s); x < floor(tx + tw + 4 * s); x += 7) Z.rechteck(x, y + th * 0.85, 4, r, C.orange)
    const lx = 76 * s, lb = b - lx - 10 * s, kh = max(38 * s, L0.tipp || 32)
    Z.wert(lx, y + 17 * s, '72 %', 26, sfarbe(C.gruen), 'start', lb, true)
    Z.wert(lx, y + 44 * s, '1830 ml', 16, C.weiss, 'start', lb)
    Z.text(lx, y + 75 * s, k.T.verbr, 15, C.titel, 'start', lb)
    if (!klein) Z.text(lx, y + 99 * s, k.T.fluss, 15, C.titel, 'start', lb)
    if (y + 167 * s < h - 51 * s) { Z.text(lx, y + 133 * s, k.T.restzeit, 14, C.titel, 'start', lb); Z.wert(lx, y + 155 * s, k.T.restWert, 19, C.weiss, 'start', lb, true) }
    Z.knopf(lx + s, h - 13 * s - kh, b - lx - 14 * s, kh, k.T.vollgetankt, C.grau, false, 14)
  }
  // Plätze, die die Zählertaste (x 6–198, y 434–474) überdecken, kürzt das Lua (ansicht.lua kurz)
  function linieKurz(a, p) {
    if (!(a.breite === 800 && a.hoehe === 480 && p.x < 198 && p.y + p.h > 428 && p.x + p.b > 6)) return p
    if (p.y < 428 - 30) return { ...p, h: 428 - p.y }
    if (p.x + p.b > 240) return { ...p, x: 204, b: p.x + p.b - 204 }
    return p
  }

  // Seite 2 «Elektrik» (seite2.lua) mit Beispielwerten: Antrieb 6S mit Zellensensor, BEC, Empfang mit drei Zeilen
  function linieSeite2(Z, k) {
    const T = k.T
    const zellen = [3.86, 3.85, 3.86, 3.84, 3.85, 3.86]
    linieElektrik(Z, k, [
      { titel: `${T.eAntrieb} 6S`, u: k.zahl(23.1, 1) + ' V', zellen, links: `Δ ${k.zahl(0.02, 2)} V`, rechts: `MIN ${k.zahl(3.84, 2)} V` },
      { titel: 'BEC', u: k.zahl(8.2, 1) + ' V', anteil: 8.2 / 8.4, rechts: `MIN ${k.zahl(8.1, 1)} V` },
    ], [['LQ', '100 %', 1, `MIN 100`], [T.e24, '98 %', 0.98, 'RSSI 78 dB'], ['900 MHz', '91 %', 0.91, 'RSSI 64 dB']])
  }
  // Heli 1.21.0 Seite 2 «Elektrik» wie das Simulatorbild «Heli - Sim 800x480 21 Elektrik»: AKKU 12S (zwei Reihen zu
  // sechs Zellen, eine unter der Warnung orange), BEC-SPANNUNG, Empfang mit einer Zeile VFR
  function heliSeite2(Z, k) {
    const zellen = [3.93, 3.92, 3.94, 3.93, 3.57, 3.92, 3.93, 3.94, 3.92, 3.93, 3.92, 3.93]
    linieElektrik(Z, k, [
      { titel: `${k.T.eAkku} 12S`, u: k.zahl(47.0, 1) + ' V', zellen, reihen: 2, warn: 3.6, links: `Δ ${k.zahl(0.37, 2)} V`, rechts: `MIN ${k.zahl(3.57, 2)} V` },
      { titel: k.T.eBec, u: k.zahl(8.1, 1) + ' V', anteil: 0.96, rechts: `MIN ${k.zahl(7.6, 1)} V` },
    ], [['VFR', '100 %', 1, '']])
  }
  // Oben je Akku eine Spalte (sp), darunter der Empfang über die ganze Breite mit den Zeilen z [Name, Wert, Anteil, rechts]
  function linieElektrik(Z, k, sp, z) {
    const L = Z.L, s = L.s, g = L.gp, W = L.W, H = L.H, komp = L.kompakt, T = k.T
    const hA = floor((komp ? 150 : 240) * s), yE = L.y0 + hA + g, hE = H - g - yE
    const n = sp.length, b = (W - (n + 1) * g) / n
    sp.forEach((x, i) => linieAkku(Z, g + i * (b + g), L.y0, b, hA, x, k))
    const bE = W - 2 * g
    Z.kachel(g, yE, bE, hE)
    Z.text(g + 12 * s, yE + (komp ? 13 : 17) * s, T.empfangT, komp ? 12 : 14, C.titel, 'start', bE * 0.5)
    const r0 = yE + (komp ? 36 : 48) * s
    const rs = min((komp ? 26 : 32) * s, (yE + hE - 10 * s - r0) / max(1, z.length - 1))
    const lg = komp ? 10 : 13, vg = komp ? 13 : 16, kg = komp ? 10 : 12
    const lx = g + 12 * s
    const nb = max(...z.map((r) => Z.breite(r[0], lg))), vb = max(...z.map((r) => Z.breite(r[1], vg))) + 4, kb2 = max(...z.map((r) => (r[3] ? Z.breite(r[3], kg) : 0)))
    const bx = lx + max(nb + 10 * s, (komp ? 78 : 98) * s)
    const rechts = g + bE - 12 * s
    const wx0 = rechts - kb2 - 16 * s
    const bl = min(bE * 0.42, wx0 - vb - 10 * s - bx)
    const wx = bx + bl + 10 * s + vb
    const bh = max(6, floor((komp ? 10 : 14) * s))
    z.forEach((r, i) => {
      const ym = r0 + i * rs
      Z.text(lx, ym, r[0], lg, C.titel, 'start', bx - lx - 6 * s)
      if (bl > 8) Z.balken(bx, ym - bh / 2, bl, bh, r[2], C.gruen)
      Z.wert(wx, ym, r[1], vg, C.weiss, 'end', vb + 4, true)
      if (r[3]) Z.text(rechts, ym, r[3], kg, C.titel, 'end', rechts - wx - 8 * s)
    })
  }
  function linieAkku(Z, x, y, b, h, k, kx) {
    const L = Z.L, s = L.s, komp = L.kompakt
    Z.kachel(x, y, b, h)
    const ty = y + (komp ? 15 : 20) * s
    const ub = Z.wert(x + b - 12 * s, ty, k.u, komp ? 22 : 34, C.weiss, 'end', b * 0.55, true)[0] || 0
    Z.text(x + 12 * s, ty, k.titel, komp ? 12 : 14, C.titel, 'start', b - 30 * s - ub)
    const fy = y + h - (komp ? 11 : 18) * s
    if (k.links) Z.text(x + 12 * s, fy, k.links, komp ? 10 : 13, C.titel, 'start', b * 0.48)
    if (k.rechts) Z.text(x + b - 12 * s, fy, k.rechts, komp ? 10 : 13, C.titel, 'end', b * 0.48)
    const oben = y + (komp ? 30 : 44) * s, unten = fy - (komp ? 10 : 16) * s
    if (k.zellen) {
      // reihen: 2 = Zellen in zwei Reihen (z. B. Heli 12S), warn: Zellen darunter orange
      const R = k.reihen || 1, n = Math.ceil(k.zellen.length / R), fb = (b - 24 * s) / n
      let vg = komp ? 12 : 15
      if (fb < 40 * s) vg = komp ? 10 : 12
      const vh = Z.hoehe(vg), rh = (unten - oben) / R
      const bh = floor(min(rh - vh - 6 * s, (komp ? 70 : 120) * s)), bb = floor(min(44 * s, fb * 0.62))
      const x0 = x + 12 * s + fb / 2 - bb / 2, dy = (rh - bh - vh - 4 * s) / 2, tyz = floor(bh + 3 * s)
      k.zellen.forEach((u, j) => {
        const i = j % n, r = floor(j / n), tief = k.warn && u < k.warn
        const bx = floor(x0 + fb * i), by = floor(oben + r * rh + dy)
        Z.rechteck(bx, by, bb, bh, C.spur)
        const fh = floor((bh - 4) * max(0, min(1, (u - 3.3) / 0.9)))
        if (fh > 0) Z.rechteck(bx + 2, by + bh - 2 - fh, bb - 4, fh, tief ? C.orange : C.gruen)
        Z.text(bx + floor(bb / 2), by + tyz + vh / 2, kx.zahl(u, 2), vg, tief ? C.orange : C.weiss, 'middle')
      })
    } else {
      const bh = (komp ? 22 : 34) * s, my = (oben + unten) / 2
      Z.balken(x + 12 * s, my - bh / 2, b - 24 * s, bh, k.anteil, C.gruen)
      // prozent: Ladestand zentriert unter dem Balken (Jet RX-AKKU 2 «93 %»)
      if (k.prozent) Z.wert(x + b / 2, my + bh / 2 + (komp ? 12 : 18) * s, k.prozent, komp ? 13 : 16, C.weiss, 'middle', b - 24 * s, true)
    }
  }

  // Seite 3 «Flüge» (seite3.lua) mit Beispielflügen: Flug 8 läuft, Flug 6 gewählt
  function linieSeite3(Z, k) {
    const L = Z.L, s = L.s, g = L.gp, W = L.W, H = L.H, komp = L.kompakt, T = k.T, y0 = L.y0
    const kh = max(floor((komp ? 32 : 40) * s), 32)
    const h = H - y0 - kh - 2 * g, bl = (W - 3 * g) / 2, xl = 2 * g + bl, br = W - g - xl
    Z.kachel(g, y0, bl, h); Z.kachel(xl, y0, br, h)
    const tg = komp ? 14 : 17, ty = y0 + (komp ? 17 : 18) * s
    const J = (k.regeln || {}).seite3Daten ? k.regeln.seite3Daten(k) : null
    const nr = J ? J.nr : '6'
    Z.text(g + 12 * s, ty, J && J.titel ? J.titel : T.flug.replace('%s', nr), tg, C.weiss, 'start', bl - 24 * s, true)
    const D = J ? J.D : [[T.dauer, '6:48'], [T.dVerbrauch, '2950 mAh'], [T.dEnergie, k.zahl(66.7, 1) + ' Wh'], [T.dStrom, '92 A'], [T.dLeistung, '2010 W'],
      [T.dTemp, '61 °C'], [T.dHoehe, '98 m'], [T.dSpeed, '142 km/h'], [T.dZelle, k.zahl(3.58, 2) + ' V'], [T.dAkku, '34 %']]
    // J.zeilen: Zeilen im Werteraster (Heli 4), Standard 5
    const oben = (komp ? 32 : 36) * s, zh = (h - oben - 6 * s) / (J && J.zeilen ? J.zeilen : 5)
    const bg = komp ? 10 : 12, wg = komp ? 17 : 22, hb = Z.hoehe(bg), hw = Z.hoehe(wg)
    const eine = zh < hb + hw + 2, sb = bl / 2 - 18 * s, pad = max(0, (zh - hb - hw - 2) / 2)
    D.forEach((d, i) => {
      const cx = g + 12 * s + (i % 2) * (bl / 2), cy = y0 + oben + floor(i / 2) * zh
      if (eine) {
        const vb = Z.wert(cx + sb, cy + zh / 2, d[1], bg, d[2] || C.weiss, 'end', sb * 0.6, true)[0] || 0
        Z.text(cx, cy + zh / 2, d[0], bg, C.titel, 'start', sb - vb - 6 * s)
      } else {
        Z.text(cx, cy + pad + hb / 2, d[0], bg, C.titel, 'start', sb)
        // d[2]: eigene Farbe des Werts (Jet «Temperatur zu tief» rot)
        Z.wert(cx, cy + pad + hb + 2 + hw / 2, d[1], d[2] ? bg + 4 : wg, d[2] || C.weiss, 'start', sb, true)
      }
    })
    Z.text(xl + 12 * s, ty, T.flugListe, tg, C.weiss, 'start', br * 0.5, true)
    // J.rechtsOben: eigener Text rechts oben (Heli «14 gesamt»), sonst «… fertig»
    Z.text(xl + br - 12 * s, ty, J && J.rechtsOben ? J.rechtsOben : T.fertig.replace('%s', J ? J.fertig : '7'), komp ? 11 : 13, C.titel, 'end', br * 0.4)
    const sp = [xl + 14 * s, xl + br * 0.40, xl + br * 0.72, xl + br - 14 * s]
    const yk = y0 + (komp ? 40 : 42) * s, hg = komp ? 10 : 12
    const kopf = J ? J.kopf.slice() : [T.nr, T.dauer, T.dVerbrauch, T.dHoehe]
    if (!J && (Z.breite(kopf[2], hg) > sp[2] - sp[1] - 6 * s || Z.breite(kopf[3], hg) > sp[3] - sp[2] - 6 * s)) { kopf[2] = 'mAh'; kopf[3] = 'Max m' }
    kopf.forEach((t, i) => Z.text(sp[i], yk, t, hg, C.titel, i === 0 ? 'start' : 'end'))
    const yl = y0 + (komp ? 49 : 51) * s
    Z.rechteck(xl + 10 * s, yl, br - 20 * s, 1, C.linie)
    // J.fuss: Zeile unten in der Liste (Gas Engine «Ø … ml pro Flug») mit Trennlinie darüber
    const fussH = J && J.fuss ? (komp ? 22 : 30) * s : 0
    if (fussH) {
      Z.rechteck(xl + 10 * s, y0 + h - fussH, br - 20 * s, 1, C.linie)
      Z.text(xl + 12 * s, y0 + h - fussH / 2, J.fuss, komp ? 12 : 14, C.titel, 'start', br - 24 * s)
    }
    const ys = yl + 4 * s, platz = y0 + h - 4 * s - fussH - ys
    const sicht = max(1, min(6, floor(platz / 32))), rh = platz / sicht
    const e = J ? J.e : [[`8 ${T.laeuft}`, '4:13', '1830', '102 m', 'laeuft'], ['7', '7:02', '3110', '96 m'], ['6', '6:48', '2950', '98 m', 'wahl'],
      ['5', '5:55', '2620', '88 m'], ['4', '7:20', '3240', '105 m'], ['3', '6:10', '2780', '92 m']]
    const zg = komp ? 14 : 17
    e.slice(0, sicht).forEach((r, j) => {
      const yy = ys + j * rh, rx = xl + 6 * s, rb = br - 12 * s
      if (r[4] === 'laeuft') { Z.rund(rx, yy + 1, rb, rh - 2, 6 * s, C.akzent); Z.rund(rx + 2, yy + 3, rb - 4, rh - 6, 6 * s - 2, C.kachel) }
      else if (r[4] === 'wahl') Z.rund(rx, yy + 1, rb, rh - 2, 6 * s, C.spur)
      // r[5]: eigene Farbe der letzten Spalte (Jet «Abschaltung» rot)
      for (let i = 0; i < 4; i++) Z.wert(sp[i], yy + rh / 2, r[i], zg, i === 3 && r[5] ? r[5] : C.weiss, i === 0 ? 'start' : 'end', i === 0 ? br * 0.3 : null, r[4] === 'wahl')
    })
    const kb = (W - 4 * g) / 3, ky = H - g - kh, kg = komp ? 14 : 15
    // J.knoepfe: eigene Knopfreihe [Text, Randfarbe, Textfarbe]
    const kn = J && J.knoepfe ? J.knoepfe : [[T.zurueck, C.titel, C.weiss], [T.flugLoeschen.replace('%s', nr), C.orange, C.weiss], [T.listeLoeschen, C.orange, C.weiss]]
    kn.forEach(([t, f, tf], i) => Z.knopf(g + i * (kb + g), ky, kb, kh, t, f, false, kg, tf))
  }

  const LINIE_TEXTE = {
    de: { ok: 'OK', scharf: 'SCHARF', empfang: 'Empfang', zaehler: '8 Flüge', empfangT: 'EMPFANG', eAntrieb: 'ANTRIEB', e24: '2,4 GHz',
      flug: 'FLUG %s', flugListe: 'FLÜGE', fertig: '%s fertig', laeuft: 'läuft', nr: 'Nr', dauer: 'Dauer', dVerbrauch: 'Verbrauch', dEnergie: 'Energie',
      dStrom: 'Max. Strom', dLeistung: 'Max. Leistung', dTemp: 'Max. Reglertemp.', dZelle: 'Min. Zelle', dHoehe: 'Max. Höhe', dSpeed: 'Max. Speed',
      dAkku: 'Akku am Ende', zurueck: '< ZURÜCK', flugLoeschen: 'FLUG %s LÖSCHEN', listeLoeschen: 'LISTE LÖSCHEN' },
    en: { ok: 'OK', scharf: 'ARMED', empfang: 'Link', zaehler: '8 flights', empfangT: 'SIGNAL', eAntrieb: 'FLIGHT PACK', e24: '2.4 GHz',
      flug: 'FLIGHT %s', flugListe: 'FLIGHTS', fertig: '%s done', laeuft: 'running', nr: 'No', dauer: 'Duration', dVerbrauch: 'Used', dEnergie: 'Energy',
      dStrom: 'Max. current', dLeistung: 'Max. power', dTemp: 'Max. ESC temp', dZelle: 'Min. cell', dHoehe: 'Max. altitude', dSpeed: 'Max. speed',
      dAkku: 'Battery at end', zurueck: '< BACK', flugLoeschen: 'DELETE FLIGHT %s', listeLoeschen: 'CLEAR LIST' },
  }
  STILE.electric = { name: 'Electric 0.15.0', linie: true, hintergrund: C.bg, flaeche: linieFlaeche, platz: liniePlatz, kurz: linieKurz,
    zahlKomma: true, seiten: 3, regeln: { statusFarbe: (q) => (q.zustand === 1 ? C.gruen : C.grau), kopf: 'electric', seiten: 3, zaehler: true }, texte: LINIE_TEXTE }
  // ---------- Glider 0.11.0 nach der Linie (seite1.lua, seite2.lua, seite3.lua, kompakt.lua) ----------
  // Seite 1 «Flug» zeigt in Lua-Studio die Plätze des Presets (drei Kacheln, Verlauf, Leiste unten; linie.js), gezeichnet
  // wie platz.lua mit den Bausteinen der Linie (liniePlatz). Keine Zählertaste, darum kein «kurz». Seiten 2 und 3 nur als
  // Ansicht mit Beispielwerten wie die Simulatorbilder «14 Elektrik» und «16 Fluege».
  // Seite 2 «Elektrik»: Antriebsakku 3S mit Zellenbalken, RX-Akku 2S mit Balken, darunter der Empfang (ein Band)
  function gliderSeite2(Z, k) {
    const L = Z.L, s = L.s, g = L.gp, W = L.W, H = L.H, komp = L.kompakt, T = k.T
    const hA = floor((komp ? 150 : 240) * s), yE = L.y0 + hA + g, hE = H - g - yE
    const sp = [
      { titel: `${T.gAntrieb} 3S LiPo`, u: k.zahl(11.4, 1) + ' V', zellen: [3.81, 3.80, 3.82], proz: '62 %', links: `Δ ${k.zahl(0.02, 2)} V`, rechts: `MIN ${k.zahl(11.4, 1)} V` },
      { titel: `${T.gRx} 2S LiFe`, u: k.zahl(6.6, 1) + ' V', anteil: 0.8, unter: `80 %  Ø ${T.gZelle} ${k.zahl(3.30, 2)} V`, rechts: `MIN ${k.zahl(6.6, 1)} V` },
    ]
    const b = (W - 3 * g) / 2
    sp.forEach((x, i) => {
      linieAkku(Z, g + i * (b + g), L.y0, b, hA, x, k)
      const fy = L.y0 + hA - (komp ? 11 : 18) * s
      if (x.proz) Z.text(g + i * (b + g) + 12 * s, fy - (komp ? 15 : 22) * s, x.proz, komp ? 12 : 15, C.weiss, 'start', b * 0.4, true)
      if (x.unter) Z.text(g + i * (b + g) + b / 2, L.y0 + hA / 2 + (komp ? 22 : 32) * s, x.unter, komp ? 12 : 15, C.weiss, 'middle', b - 24 * s, true)
    })
    const bE = W - 2 * g
    Z.kachel(g, yE, bE, hE)
    Z.text(g + 12 * s, yE + (komp ? 13 : 17) * s, T.empfangT, komp ? 12 : 14, C.titel, 'start', bE * 0.5)
    const ym = yE + (komp ? 36 : 48) * s, lx = g + 12 * s, bx = lx + (komp ? 78 : 98) * s
    const bl = bE * 0.42, bh = max(6, floor((komp ? 10 : 14) * s))
    Z.text(lx, ym, T.e24, komp ? 10 : 13, C.titel, 'start', bx - lx - 6 * s)
    Z.balken(bx, ym - bh / 2, bl, bh, 0.97, C.gruen)
    Z.wert(bx + bl + 14 * s, ym, '97 %', komp ? 13 : 16, C.weiss, 'start', null, true)
    Z.text(g + bE - 12 * s, ym, 'MIN 97 %', komp ? 10 : 12, C.titel, 'end', bE * 0.25)
  }
  // Seite 3 «Flüge»: links GESAMT (8 Werte in zwei Spalten), rechts die Liste (Nr., Dauer, Start, Ausklinkhöhe; neuester
  // Flug oben, der laufende mit Akzentrand), unten GESAMT | FLUG LÖSCHEN (ohne gewählten Flug grau) | ÜBERSICHT ZURÜCKSETZEN
  function gliderSeite3(Z, k) {
    const L = Z.L, s = L.s, g = L.gp, W = L.W, H = L.H, komp = L.kompakt, T = k.T, y0 = L.y0
    const kh = max(floor((komp ? 32 : 40) * s), 32)
    const h = H - y0 - kh - 2 * g, bl = (W - 3 * g) / 2, xl = 2 * g + bl, br = W - g - xl
    Z.kachel(g, y0, bl, h); Z.kachel(xl, y0, br, h)
    const tg = komp ? 14 : 17, ty = y0 + (komp ? 17 : 18) * s
    Z.text(g + 12 * s, ty, T.gesamt, tg, C.weiss, 'start', bl - 24 * s, true)
    const D = [[T.gFluege, '3'], [T.gFlugzeit, '27:38'], [T.gHoehe, '405 m'], [T.gAusklink, '285 m'], [T.gSteigen, `+${k.zahl(4.2, 1)} m/s`],
      [T.gSinken, `-${k.zahl(3.1, 1)} m/s`], [T.gLaengster, '18:20'], [T.gMotor, '1:35']]
    const oben = (komp ? 32 : 36) * s, zh = (h - oben - 6 * s) / 4
    const bg = komp ? 10 : 12, wg = komp ? 17 : 22, hb = Z.hoehe(bg), hw = Z.hoehe(wg)
    const eine = zh < hb + hw + 2, sb = bl / 2 - 18 * s, pad = max(0, (zh - hb - hw - 2) / 2)
    D.forEach((d, i) => {
      const cx = g + 12 * s + (i % 2) * (bl / 2), cy = y0 + oben + floor(i / 2) * zh
      if (eine) {
        const vb = Z.wert(cx + sb, cy + zh / 2, d[1], bg, C.weiss, 'end', sb * 0.6, true)[0] || 0
        Z.text(cx, cy + zh / 2, d[0], bg, C.titel, 'start', sb - vb - 6 * s)
      } else {
        Z.text(cx, cy + pad + hb / 2, d[0], bg, C.titel, 'start', sb)
        Z.wert(cx, cy + pad + hb + 2 + hw / 2, d[1], wg, C.weiss, 'start', sb, true)
      }
    })
    Z.text(xl + 12 * s, ty, T.flugListe, tg, C.weiss, 'start', br * 0.5, true)
    Z.text(xl + br - 12 * s, ty, T.antippen, komp ? 10 : 12, C.titel, 'end', br * 0.45)
    const sp = [xl + 14 * s, xl + br * 0.36, xl + br * 0.68, xl + br - 14 * s]
    const yk = y0 + (komp ? 32 : 40) * s, hg = komp ? 10 : 12
    ;[T.nr, T.dauer, T.start, T.gAusklinkK].forEach((x, i) => Z.text(sp[i], yk, x, hg, C.titel, i === 0 ? 'start' : 'end', i === 3 ? br * 0.3 : null))
    const yl = y0 + (komp ? 41 : 49) * s
    Z.rechteck(xl + 10 * s, yl, br - 20 * s, 1, C.linie)
    const ys = yl + 4 * s, rh = min(42 * s, (y0 + h - 40 * s - ys) / 3)
    const e = [[`3 ${T.laeuft}`, '0:03', '', null, 'laeuft'], ['2', '18:20', T.schlepp, '285 m'], ['1', '9:15', T.eStart, '185 m']]
    const zg = komp ? 14 : 17
    e.forEach((r, j) => {
      const yy = ys + j * rh, rx = xl + 6 * s, rb = br - 12 * s
      if (r[4] === 'laeuft') { Z.rund(rx, yy + 1, rb, rh - 2, 6 * s, C.akzent); Z.rund(rx + 2, yy + 3, rb - 4, rh - 6, 6 * s - 2, C.kachel) }
      Z.wert(sp[0], yy + rh / 2, r[0], zg, C.weiss, 'start', br * 0.3)
      Z.wert(sp[1], yy + rh / 2, r[1], zg, C.weiss, 'end')
      if (r[2]) Z.text(sp[2], yy + rh / 2, r[2], zg, C.titel, 'end')
      Z.wert(sp[3], yy + rh / 2, r[3], zg, C.weiss, 'end')
    })
    Z.text(xl + 12 * s, y0 + h - (komp ? 14 : 20) * s, T.proFlug, komp ? 12 : 15, C.titel, 'start', br - 24 * s)
    const kb = (W - 4 * g) / 3, ky = H - g - kh, kg = komp ? 14 : 15
    Z.knopf(g, ky, kb, kh, T.gesamt, C.titel, false, kg, C.weiss)
    Z.knopf(2 * g + kb, ky, kb, kh, T.flugLoeschenG, C.spur, false, kg, C.grau)
    Z.knopf(3 * g + 2 * kb, ky, kb, kh, T.zuruecksetzen, C.orange, false, kg, C.weiss)
  }
  // Platz der Studio-Datei wie VORB.* in platz.lua von Glider 0.11.0 (andere Masse als ansicht.lua von Electric): Titel
  // 11–16 px, Wert mittig in Weiss (Ring, Säule, Kurve: Bogen bzw. Fläche im Akzent), Einheit am Wert, Zusatzzeile
  // «Min/Max/Ø» unten; Balken links bzw. Streifen oben in der Zustandsfarbe, wenn der Wert überwacht wird, sonst im Akzent.
  function gliderLiniePlatz(svg, b, h, q, k) {
    const L = LL(k.ansicht.breite, k.ansicht.hoehe)
    const Z = linieZeichner(svg, L)
    const s = L.s
    const gr = (px) => max(6, px / (1.25 * s))
    const F = zustandFarben(q, C.akzent, C.weiss)
    Z.kachel(0, 0, b, h, q.leer ? null : F.rand, q.hintergrund)
    if (q.leer) return
    const marke = F.streifen, fb = F.fg                      // fb: Bogen, Säule, Balken, Kurve
    const wf = F.tf                                          // Zahl: eigene Farbe der Datei, sonst Weiss
    const wz = q.st > 0 ? F.tf : C.weiss                     // Ring, Säule, Balken, Kurve: farbig nur bei Warnung und Alarm
    const eh = k.symbol(svg, q, fb, 12, 4).amWert ? q.einheit : ''
    const zahl = q.zeit ? q.zeitText : q.zahlText
    const wert = q.zeit ? zahl : (eh ? `${zahl} ${eh}` : zahl)
    const T = k.T || {}
    const zt = q.zusatz && q.zusatz !== 'keine' ? `${{ min: T.zMin || 'Min', max: T.zMax || 'Max', mittel: T.zMittel || 'Ø' }[q.zusatz]} ${wert}` : null
    const links = () => {
      if (L.kompakt) Z.rechteck(3 * s, 8 * s, max(2, floor(3 * s + 0.5)), h - 16 * s, marke)
      else Z.rechteck(4 * s, 10 * s, max(2, floor(4 * s + 0.5)), h - 20 * s, marke)
    }
    const oben = (gross) => Z.rechteck(10 * s, 3 * s, b - 20 * s, max(2, floor((gross ? 4 : 3) * s + 0.5)), marke)
    let d = q.darstellung
    const ring = d === 'ring' ? ringGroesse(s, b, h) : null
    if (d === 'ring' && !ring) d = 'zahl'                    // keine der zwei Ringgrössen passt: als Zahl
    if (d === 'ring') {
      const { ra, sw, ob, un } = ring, gross = ra > 60 * s
      oben(gross)
      Z.text(b / 2, (gross ? 19 : 14) * s, q.titel, gross ? 14 : 12, q.st === 2 ? C.titelAlarm : C.titel, 'middle', b - 16 * s)
      const cx = b / 2, cy = ob + ra + (h - ob - un - ra * 1.71) / 2
      Z.bogen(cx, cy, ra - sw, ra, 225, 495, C.spur)
      if (q.anteil > 0) Z.bogen(cx, cy, ra - sw, ra, 225, 225 + q.anteil * 270, fb)
      const zg = gross ? (wert.length > 6 ? 34 : 42) : (wert.length > 6 ? 20 : 24)
      Z.text(cx, cy - 4 * s, wert, zg, wz, 'middle', 2 * (ra - sw) - 6 * s)
      if (zt) Z.text(cx, h - (gross ? 16 : 12) * s, zt, gross ? 12 : 10, C.titel, 'middle', b - 16 * s)
    } else if (d === 'balken_w') {
      const tg = min(16, max(11, h * 0.28)), l = 14 * s
      links()
      Z.text(l, tg * 0.75 + 4, q.titel, gr(tg), C.titel, 'start', b * 0.5 - l)
      Z.text(b - 8, tg * 0.75 + 4, wert, gr(tg * 1.15), wz, 'end', b * 0.48)
      const by = tg + 8, bh = max(6, h - by - 8)
      Z.rechteck(l, by, b - l - 8, bh, C.spur)
      if (q.anteil > 0) Z.rechteck(l + 2, by + 2, max(2, (b - l - 12) * q.anteil), bh - 4, fb)
    } else if (d === 'balken_s') {
      const tg = min(16, max(11, b * 0.14)), vt = tg * 1.2
      oben(false)
      Z.text(b / 2, tg * 0.75 + 6, q.titel, gr(tg), C.titel, 'middle', b - 6)
      const by = tg + 10, bh = max(10, h - by - vt - 6), bb = min(b - 12, max(14, b * 0.4)), bx = (b - bb) / 2
      Z.rechteck(bx, by, bb, bh, C.spur)
      if (q.anteil > 0) Z.rechteck(bx + 2, by + 2 + (bh - 4) * (1 - q.anteil), bb - 4, max(2, (bh - 4) * q.anteil), fb)
      Z.text(b / 2, h - vt * 0.6 - 2, wert, gr(vt), wz, 'middle', b - 6)
    } else if (d === 'kurve') {
      const tg = min(16, max(11, h * 0.16)), l = 14 * s
      links()
      Z.text(l, tg * 0.75 + 4, q.titel, gr(tg), C.titel, 'start', b * 0.5 - l)
      Z.text(b - 8, tg * 0.75 + 4, wert, gr(tg * 1.15), wz, 'end', b * 0.48)
      const gx = l, gy = tg + 10, gb = b - l - 8, gh = h - gy - 8
      if (gh >= 8) {
        Z.rechteck(gx, gy + gh, gb, 1, C.linie)
        let vor = null
        for (let j = 0; j <= 60; j++) {
          const sx = gx + gb * j / 60, sy = gy + gh - gh * (0.35 + 0.25 * Math.sin(j / 7) + 0.1 * Math.sin(j / 2.3))
          if (vor) Z.linie(vor[0], vor[1], sx, sy, fb)
          vor = [sx, sy]
        }
      }
    } else if (d === 'status') {
      const tg = min(16, max(11, h * 0.22))
      links()
      Z.text(14 * s, tg * 0.75 + 4, q.titel, gr(tg), C.titel, 'start', b - 22 * s)
      Z.text(b / 2, tg + 4 + (h - tg - 4) / 2, q.statusText, gr(min(40, (h - tg) * 0.55)), sfarbe(q.statusFarbe || C.gruen), 'middle', b - 10)
    } else {
      const tg = min(16, max(11, h * 0.2))
      links()
      Z.text(14 * s, tg * 0.75 + 4, q.titel, gr(tg), C.titel, 'start', b - 22 * s)
      const unten = zt && h >= 70 ? tg : 0
      const vh = min(64, (h - tg - unten) * 0.62)
      Z.text(b / 2, tg + 4 + (h - tg - unten - 4) / 2, wert, gr(vh), wf, 'middle', b - 10)
      if (unten > 0) Z.text(b / 2, h - tg * 0.7, zt, gr(tg * 0.85), C.titel, 'middle', b - 8)
    }
  }
  const GLIDER_LINIE_TEXTE = {
    de: { ok: 'OK', phase: 'STANDARD-FLUGPHASE', motorAus: 'MOTOR AUS', motorAusK: 'MOT. AUS', empfang: 'Empfang', zMin: 'Min', zMax: 'Max', zMittel: 'Ø',
      empfangT: 'EMPFANG', e24: '2,4 GHz', gAntrieb: 'ANTRIEBSAKKU', gRx: 'RX-AKKU', gZelle: 'Zelle', gesamt: 'GESAMT', flugListe: 'FLÜGE',
      gFluege: 'Flüge', gFlugzeit: 'Flugzeit gesamt', gHoehe: 'Max. Höhe', gAusklink: 'Max. Ausklinkhöhe', gSteigen: 'Max. Steigen', gSinken: 'Max. Sinken',
      gLaengster: 'Längster Flug', gMotor: 'Motor gesamt', antippen: 'antippen = Werte', nr: 'Nr.', dauer: 'Dauer', start: 'Start', gAusklinkK: 'Ausklinkhöhe',
      laeuft: 'läuft', schlepp: 'Schlepp', eStart: 'E-Start', proFlug: 'Ø 9:12 pro Flug', flugLoeschenG: 'FLUG LÖSCHEN', zuruecksetzen: 'ÜBERSICHT ZURÜCKSETZEN' },
    en: { ok: 'OK', phase: 'STANDARD FLIGHT MODE', motorAus: 'MOTOR OFF', motorAusK: 'MOT. OFF', empfang: 'Link', zMin: 'Min', zMax: 'Max', zMittel: 'Ø',
      empfangT: 'SIGNAL', e24: '2.4 GHz', gAntrieb: 'MOTOR BATTERY', gRx: 'RX BATTERY', gZelle: 'cell', gesamt: 'TOTAL', flugListe: 'FLIGHTS',
      gFluege: 'Flights', gFlugzeit: 'Total flight time', gHoehe: 'Max. altitude', gAusklink: 'Max. release height', gSteigen: 'Max. climb', gSinken: 'Max. sink',
      gLaengster: 'Longest flight', gMotor: 'Motor total', antippen: 'tap = values', nr: 'No.', dauer: 'Duration', start: 'Launch', gAusklinkK: 'Release height',
      laeuft: 'running', schlepp: 'Aerotow', eStart: 'E-launch', proFlug: 'Ø 9:12 per flight', flugLoeschenG: 'DELETE FLIGHT', zuruecksetzen: 'RESET SUMMARY' },
  }
  // titel: Namen, die das Lua anders zeigt als seine Beschreibung
  STILE.glider = { name: 'Glider 0.11.0', linie: true, titel: { 'lua:hoehe_max': { de: 'Max Höhe', en: 'Max altitude' } }, hintergrund: C.bg, flaeche: linieFlaeche, platz: gliderLiniePlatz,
    zahlKomma: true, seiten: 3, regeln: { kopf: 'glider', seiten: 3, leistePillen: true, seite2: gliderSeite2, seite3: gliderSeite3 }, texte: GLIDER_LINIE_TEXTE }
  // Heli 1.21.0 nach der Linie (ansicht.lua wie Electric 0.15.0): Kopfleiste OK · Governor · SCHARF, keine Zählertaste
  // in Studio-Ansichten (der Zähler ist ein Platz, ansicht.lua kürzt keinen Platz). Seiten 2 und 3 haben denselben Aufbau wie bei Electric (Elektrik,
  // Flüge) und werden mit dessen Beispielseiten gezeigt.
  STILE.heli_alt = STILE.heli
  // Heli Seite 3 «Flüge» (heli-lua seite3.lua) wie das Simulatorbild «Heli - Sim 800x480 20 Flugliste»: Flug 11 gewählt,
  // acht Werte in vier Zeilen, Liste Nr | Dauer | mAh | Max °C, rechts oben «14 gesamt»
  const heliSeite3 = (k) => {
    const T = k.T
    return {
      nr: '11', zeilen: 4, rechtsOben: T.gesamt.replace('%s', '14'),
      D: [[T.dauer, '5:41'], [T.dVerbrauch, '4105 mAh'], [T.dRpm, `2320 ${T.uRpm}`], [T.dStrom, '212 A'],
        [T.dTemp, '91 °C'], [T.dZelle, k.zahl(3.49, 2) + ' V'], [T.dBec, k.zahl(7.6, 1) + ' V'], [T.dAkku, '15 %']],
      kopf: [T.nr, T.dauer, 'mAh', 'Max °C'],
      e: [[`14 ${T.laeuft}`, '2:38', '1730', '72 °C', 'laeuft'], ['13', '5:01', '3760', '85 °C'], ['12', '3:18', '2260', '74 °C'],
        ['11', '5:41', '4105', '91 °C', 'wahl'], ['10', '4:35', '3420', '81 °C'], ['9', '5:12', '3980', '88 °C']],
    }
  }
  STILE.heli = { ...STILE.electric, name: 'Heli 1.21.0', kurz: null, hellText: [90, 85, 90],
    // Status wie govText und «scharf» in ansicht.lua
    regeln: { bau: 'heli', statusFarbe: (q) => (q.w === 'lua:scharf' ? (q.zustand === 1 ? C.akzent : C.gruen) : { 2: C.orange, 3: C.orange, 4: C.gruen, 5: C.titel, 6: C.rot, 7: C.titel, 8: C.orange, 9: C.orange }[q.zustand] || C.grau), kopf: 'heli', seiten: 3, zaehler: false, seite2: heliSeite2, seite3Daten: heliSeite3 },
    texte: { de: { ...LINIE_TEXTE.de, gov: 'AKTIV', eAkku: 'AKKU', eBec: 'BEC-SPANNUNG', dRpm: 'Max. Drehzahl', dBec: 'Min. BEC', uRpm: 'U/min', gesamt: '%s gesamt' },
      en: { ...LINIE_TEXTE.en, gov: 'ACTIVE', eAkku: 'BATTERY', eBec: 'BEC VOLTAGE', dRpm: 'Max. RPM', dBec: 'Min. BEC', uRpm: 'rpm', gesamt: '%s total' } } }
  // Gas Engine Seite 2 «Elektrik» (seite2.lua) wie das Simulatorbild «Gas Engine Carb - Sim 800x480 05 Seite 2 Elektrik»:
  // oben AKKU 1 (4S mit Zellen) und AKKU 2, unten links der Empfang je Empfänger (RX1: VFR und 2,4 GHz), rechts RXBATT
  function gasSeite2(Z, k) {
    const L = Z.L, s = L.s, g = L.gp, W = L.W, H = L.H, komp = L.kompakt, T = k.T
    const hA = floor((komp ? 150 : 240) * s), yE = L.y0 + hA + g, hE = H - g - yE
    const sp = [
      { titel: `${T.eAkku} 1 4S`, u: k.zahl(16.1, 1) + ' V', zellen: [4.02, 4.01, 4.03, 4.02], links: `Δ ${k.zahl(0.02, 2)} V`, rechts: `MIN ${k.zahl(4.01, 2)} V` },
      { titel: `${T.eAkku} 2 2S`, u: k.zahl(8.1, 1) + ' V', anteil: 0.9, rechts: `MIN ${k.zahl(8.0, 1)} V` },
    ]
    const b = (W - 3 * g) / 2
    sp.forEach((x, i) => linieAkku(Z, g + i * (b + g), L.y0, b, hA, x, k))
    // Empfang: RX1 mit VFR und 2,4 GHz nebeneinander
    Z.kachel(g, yE, b, hE)
    Z.text(g + 12 * s, yE + (komp ? 13 : 17) * s, T.empfangT, komp ? 12 : 14, C.titel, 'start', b * 0.5)
    const ym = yE + hE / 2 + (komp ? 6 : 10) * s, lx = g + 12 * s
    const rb = Z.text(lx, ym, 'RX1', komp ? 13 : 16, C.weiss, 'start', b * 0.2, true)[0] || 0
    const x1 = lx + rb + 12 * s, sb = (g + b - 12 * s - x1 - 10 * s) / 2, bh = max(6, floor((komp ? 8 : 10) * s))
    for (const [i, [n, w, a]] of [['VFR', '100 %', 1], [T.e24, '92 dB', 0.92]].entries()) {
      const xs = x1 + i * (sb + 10 * s)
      Z.text(xs, ym - (komp ? 10 : 13) * s, n, komp ? 9 : 11, C.titel, 'start', sb * 0.5)
      Z.wert(xs + sb, ym - (komp ? 10 : 13) * s, w, komp ? 11 : 14, C.weiss, 'end', sb * 0.5, true)
      Z.balken(xs, ym + 2 * s, sb, bh, a, C.gruen)
    }
    // RXBATT wie ein Zahlenfeld: Streifen links in der Zustandsfarbe, Wert rechts
    const xr = 2 * g + b
    Z.kachel(xr, yE, b, hE)
    Z.rechteck(xr + 6 * s, yE + 10 * s, max(2, floor(3 * s)), hE - 20 * s, C.akzent)
    Z.text(xr + 14 * s, yE + (komp ? 13 : 17) * s, 'RXBATT', komp ? 12 : 14, C.titel, 'start', b * 0.5)
    Z.wert(xr + b - 12 * s, yE + hE * 0.58, k.zahl(7.9, 2) + ' V', komp ? 22 : 30, C.weiss, 'end', b * 0.6, true)
  }
  // Gas Engine Seite 3 «Flüge» (seite3.lua) wie das Simulatorbild «… 08 Seite 3 Flugliste»: nichts gewählt = GESAMT,
  // Liste mit Verbrauch in ml und Max. Zylinder, unten «Ø … ml pro Flug», Knöpfe GESAMT, FLUG LÖSCHEN (gesperrt),
  // ÜBERSICHT ZURÜCKSETZEN. Carb ohne ECU-Akku.
  const gasSeite3 = (ecu) => (k) => {
    const T = k.T
    const D = [[T.dVerbrauch, '572 ml'], [T.gDurchfluss, '17 ml/min'], [T.gZylinder, '171 °C'], [T.gDrehzahl, '8240 U/min'],
      [T.gMaxFluss, '101 ml/min'], [T.dHoehe, '410 m'], [T.gSteigen, `+${k.zahl(3.6, 1)} m/s`], [T.gSinken, `-${k.zahl(3.1, 1)} m/s`]]
    D.push(ecu ? [T.gEcu, k.zahl(7.5, 1) + ' V'] : [T.dZelle, k.zahl(3.84, 2) + ' V'])
    return {
      titel: T.gGesamt, nr: '', fertig: '3', D, fuss: T.gSchnitt.replace('%s', '187'),
      kopf: [T.nr, T.dauer, T.dVerbrauch, T.gZylinder],
      e: [['3', '10:10', '174 ml', '165 °C'], ['2', '11:40', '205 ml', '171 °C'], ['1', '10:40', '182 ml', '168 °C']],
      knoepfe: [[T.gGesamt, C.titel, C.weiss], [T.gFlugLoeschen, C.spur, C.titel], [T.gZuruecksetzen, C.orange, C.weiss]],
    }
  }
  const GAS_S_DE = { eAkku: 'AKKU', gGesamt: 'GESAMT', gDurchfluss: 'Ø Durchfluss', gZylinder: 'Max. Zylinder', gDrehzahl: 'Max. Drehzahl',
    gMaxFluss: 'Max. Durchfluss', gSteigen: 'Max. Steigen', gSinken: 'Max. Sinken', gEcu: 'Min. ECU-Akku', gSchnitt: 'Ø %s ml pro Flug',
    gFlugLoeschen: 'FLUG LÖSCHEN', gZuruecksetzen: 'ÜBERSICHT ZURÜCKSETZEN', fertig: '%s fertig' }
  const GAS_S_EN = { eAkku: 'BATTERY', gGesamt: 'TOTAL', gDurchfluss: 'Ø flow', gZylinder: 'Max. cylinder', gDrehzahl: 'Max. RPM',
    gMaxFluss: 'Max. flow', gSteigen: 'Max. climb', gSinken: 'Max. sink', gEcu: 'Min. ECU battery', gSchnitt: 'Ø %s ml per flight',
    gFlugLoeschen: 'DELETE FLIGHT', gZuruecksetzen: 'RESET SUMMARY', fertig: '%s done' }
  // Gas Engine ECU 1.18.0 / Carb 0.18.0 nach der Linie (kopf.lua, kompakt.lua): Zustand OK · «MOTOR LÄUFT» (unter 560 breit «LÄUFT», kopf.lua L.klein), kompakt
  // OK · «LÄUFT», keine Zählertaste; Zylinder- und Tank-Plätze zeichnen die Routinen von Seite 1 (gasGruppe).
  // Muss nach GAS_KOPF_* stehen.
  for (const [lua, name] of [['gas_ecu', 'Gas Engine ECU 1.18.0'], ['gas_carb', 'Gas Engine Carb 0.18.0']]) {
    STILE[lua + '_alt'] = STILE[lua]
    STILE[lua] = { ...STILE.electric, name, kurz: null, regeln: { kopf: 'gas', seiten: 3, zaehler: false, seite2: gasSeite2, seite3Daten: gasSeite3(lua === 'gas_ecu'),
        // Werte mit Grenzfeld im Menü (GRENZ_FELD in studio.lua): Balken immer grün, auch ohne gesetzte Grenze
        grenzFeld: ['cht_max', 'cht_diff', 'rpm', 'druck', 'ecu_v', 'tank_proz', 'restzeit', 'akku1_zelle', 'akku2_zelle', 'akku3_zelle', 'akku_diff', 'kanalstrom_max', 'rx1_rssi'].map((x) => `lua:${x}`) },
      titel: { 'lua:cht_max': { de: 'Zylinder Max', en: 'Cylinder Max' }, 'lua:kanalstrom_max': { de: 'Max Kanalstrom', en: 'Max channel current' } },
      platz: gasLiniePlatz, hellText: [90, 85, 90],
      texte: { de: { ...LINIE_TEXTE.de, ...GAS_DE, ...GAS_S_DE, motor: GAS_KOPF_DE.motor, motorK: GAS_KOPF_DE.ok, scharf: GAS_KOPF_DE.ok }, en: { ...LINIE_TEXTE.en, ...GAS_EN, ...GAS_S_EN, motor: GAS_KOPF_EN.motor, motorK: GAS_KOPF_EN.ok, scharf: GAS_KOPF_EN.ok } } }
  }
  // Jet 0.13.0 nach der Linie (seite1.lua wie Electric 0.15.0 mit Zählertaste «Läufe» 6/434/192/40). Seite 2
  // «Elektrik» (seite2.lua: je Akku eine Spalte, Empfang je Empfänger eine Spalte) und Seite 3 «Läufe» (seite3.lua)
  // mit Beispielwerten wie die Simulatorbilder des Luas; Seite 4 «Turbinen» zeichnet das Lua selbst (keine Vorschau).
  function jetSeite2(Z, k) {
    const L = Z.L, s = L.s, g = L.gp, W = L.W, H = L.H, komp = L.kompakt, T = k.T
    const hA = floor((komp ? 150 : 240) * s), yE = L.y0 + hA + g, hE = H - g - yE
    const sp = [
      { titel: `${T.eEcu} 2S`, u: k.zahl(7.9, 1) + ' V', zellen: [3.95, 3.96], links: `Δ ${k.zahl(0.01, 2)} V`, rechts: `MIN ${k.zahl(3.95, 2)} V` },
      { titel: `${T.eRx} 2S`, u: k.zahl(7.9, 1) + ' V', zellen: [3.95, 3.94], links: `Δ ${k.zahl(0.01, 2)} V`, rechts: `MIN ${k.zahl(3.94, 2)} V` },
      { titel: `${T.eRx} 2`, u: k.zahl(7.8, 1) + ' V', anteil: 0.93, prozent: '93 %', rechts: `MIN ${k.zahl(7.8, 1)} V` },
    ]
    const n = sp.length, b = (W - (n + 1) * g) / n
    sp.forEach((x, i) => linieAkku(Z, g + i * (b + g), L.y0, b, hA, x, k))
    const bE = W - 2 * g
    Z.kachel(g, yE, bE, hE)
    const ty = yE + (komp ? 13 : 17) * s
    Z.text(g + 12 * s, ty, T.empfangT, komp ? 12 : 14, C.titel, 'start', bE * 0.25)
    const rx = [['RX1', [[T.e24, '78 dB', 0.78, 'MIN 78'], ['900 MHz', '88 dB', 0.88, 'MIN 88']]],
      ['RX2', [[T.e24, '92 dB', 0.92, 'MIN 92'], ['900 MHz', '81 dB', 0.81, 'MIN 81']]]]
    const lg = komp ? 10 : 13, vg = komp ? 13 : 16, kg = komp ? 10 : 12, bh = max(6, floor((komp ? 10 : 14) * s))
    const r0 = yE + (komp ? 36 : 48) * s, rs = (komp ? 26 : 32) * s, sb = (bE - 24 * s) / 2
    const tx = Z.breite(T.empfangT, komp ? 12 : 14) + 18 * s
    rx.forEach(([name, z], j) => {
      const x0 = g + 12 * s + j * (sb + 12 * s)
      Z.text(j === 0 ? g + 12 * s + tx : x0, ty, name, komp ? 12 : 14, C.weiss, 'start', sb * 0.4, true)
      const nb = max(...z.map((r) => Z.breite(r[0], lg))), bx = x0 + nb + 12 * s
      const kb2 = max(...z.map((r) => Z.breite(r[3], kg))), re = x0 + sb - 6 * s
      const vb = max(...z.map((r) => Z.breite(r[1], vg))) + 4, wx = re - kb2 - 10 * s
      const bl = wx - vb - 10 * s - bx
      z.forEach((r, i) => {
        const ym = r0 + i * rs
        Z.text(x0, ym, r[0], lg, C.titel, 'start', nb + 4)
        if (bl > 8) Z.balken(bx, ym - bh / 2, bl, bh, r[2], C.gruen)
        Z.wert(wx, ym, r[1], vg, C.weiss, 'end', vb + 4, true)
        Z.text(re, ym, r[3], kg, C.titel, 'end', kb2 + 4)
      })
    })
  }
  const jetSeite3 = (k) => {
    const T = k.T
    return {
      nr: '2', fertig: '5',
      D: [[T.dauer, '2:05'], [T.dVerbrauch, '640 ml'], [T.dTurbinen, '1'], [T.dEnde, T.eTief, C.rot], [T.dEgt, '690 °C'], [T.dRpm, k.zahl(120500, 0).replace(/\B(?=(\d{3})+(?!\d))/g, "'")],
        [T.dHoehe, '95 m'], [T.dSpeed, '240 km/h'], [T.dEcu, k.zahl(7.8, 1) + ' V'], [T.dKraftstoff, '72 %']],
      kopf: [T.nr, T.dauer, T.dVerbrauch, T.dEnde],
      e: [[`6 ${T.laeuft}`, '4:13', '1080', '-', 'laeuft'], ['5', '7:40', '2610', T.eSf], ['4', '7:12', '2480', T.eSf], ['3', '7:55', '2700', T.eSf],
        ['2', '2:05', '640', T.eAbsch, 'wahl', C.rot], ['1', '6:52', '2480', T.eSf]],
    }
  }
  const JET_DE = { scharf: 'LÄUFT', zaehler: '6 Läufe', flug: 'LAUF %s', flugListe: 'LÄUFE', fertig: '%s fertig', laeuft: 'läuft',
    flugLoeschen: 'LAUF %s LÖSCHEN', eEcu: 'ECU-AKKU', eRx: 'RX-AKKU', dTurbinen: 'Turbinen', dEnde: 'Ende', dEgt: 'Max. EGT',
    dRpm: 'Max. Drehzahl', dEcu: 'Min. ECU-Akku', dKraftstoff: 'Kraftstoff am Ende', eTief: 'Temperatur zu tief', eSf: 'SF aus', eAbsch: 'Abschaltung' }
  const JET_EN = { scharf: 'RUNNING', zaehler: '6 runs', flug: 'RUN %s', flugListe: 'RUNS', fertig: '%s done', laeuft: 'running',
    flugLoeschen: 'DELETE RUN %s', eEcu: 'ECU BATT', eRx: 'RX BATT', dTurbinen: 'Turbines', dEnde: 'End', dEgt: 'Max. EGT',
    dRpm: 'Max. RPM', dEcu: 'Min. ECU batt', dKraftstoff: 'Fuel at end', eTief: 'Temperature too low', eSf: 'SF off', eAbsch: 'Shutdown' }
  STILE.jet_alt = STILE.jet
  STILE.jet = { ...STILE.electric, name: 'Jet 0.13.0',
    regeln: { bau: 'jet', statusFarbe: (q) => ({ 2: C.weiss, 3: C.gruen, 4: C.rot }[q.zustand] || C.grau), kopf: 'jetLinie', seiten: 3, zaehler: true, seite2: jetSeite2, seite3Daten: jetSeite3 },
    texte: { de: { ...LINIE_TEXTE.de, ...JET_DE }, en: { ...LINIE_TEXTE.en, ...JET_EN } } }
  // DLG 0.7.0 nach der Linie (seite1.lua, zeichnen.lua Z.tasten): Kopfleiste OK · Flugphase | VFR · Flugnummer, unten die
  // Seitentasten FLUG | ELEKTRIK | STARTS | F3K (Vollbild 40, Kompakt 32 hoch, nie unter 32 px; die offene grün gefüllt).
  // Das Phasenband und die Kacheln sind Plätze der Studio-Datei.
  function dlgTasten(Z, k) {
    const L = Z.L, s = L.s, g = L.gp
    const kh = floor(max((L.kompakt ? 32 : 40) * s, 32)), y = L.H - g - kh
    const seite = k.seite || 1
    k.T.tasten.forEach((t, i) => {
      const x = g + i * (L.spB + g), b = i === 3 ? L.W - g - x : L.spB
      Z.knopf(x, y, b, kh, t, i + 1 === seite ? C.gruen : C.titel, i + 1 === seite, L.kompakt ? 14 : 15, C.weiss)
    })
    return y
  }
  function dlgLinieFlaeche(svg, a, k) {
    const L = LL(a.breite, a.hoehe)
    const Z = linieZeichner(svg, L)
    Z.rechteck(0, 0, a.breite, a.hoehe, C.bg)
    const kopf = { ...KOPF.dlg(k.T, k, L.W), seiten: 4, seite: k.seite || 1, empfangLeiste: 'VFR 97 %' }
    if (L.kompakt) dlgLeiste(Z, k, kopf)
    else kopfleiste(Z, kopf)
    const unten = dlgTasten(Z, k)
    const seite = k.seite || 1
    const kx = { ...k, zahl: (x, d) => { const t = Number(x).toFixed(d); return k.T.dezKomma ? t.replace('.', ',') : t } }
    // Dreieck wie Z.pfeil (seite3.lua: Knöpfe hoch und runter)
    Z.pfeil = (x, y, b, h, hoch, f) => {
      const e = document.createElementNS(NS, 'path')
      e.setAttribute('d', hoch ? `M ${x} ${y + h} L ${x + b} ${y + h} L ${x + b / 2} ${y} Z` : `M ${x} ${y} L ${x + b} ${y} L ${x + b / 2} ${y + h} Z`)
      e.setAttribute('fill', f); svg.appendChild(e)
    }
    if (seite === 2) return dlgSeite2(Z, kx, unten)
    if (seite === 3) return dlgSeite3(Z, kx, unten)
    if (seite === 4) return dlgSeite4(Z, kx, unten)
  }
  // Kompaktleiste (zeichnen.lua Z.kopf): links die Flugzeit, dann der Zustand (mind. 90 breit) und die Flugphase (mit
  // Studio-Datei immer als Pille, kern.lua: mitBand nur ohne Studio-Ansicht); rechts der Empfang, kein Seitenzähler
  function dlgLeiste(Z, k, kopf) {
    const L = Z.L, s = L.s, W = L.W, sb = L.kh
    Z.rechteck(0, 0, W, sb, C.kachel)
    let x = 8 * s
    const zt = k.zeit || '4:26'
    Z.text(x, sb / 2, zt, 18, C.weiss, 'start', null, true)
    x += Z.breite(zt, 18) + 12 * s
    const rb = Z.text(W - 8 * s, sb / 2, kopf.empfangLeiste, 15, C.weiss, 'end')[0]
    const rest = W - 8 * s - rb - 12 * s
    const ph = max(18, floor(26 * s)), py = floor((sb - ph) / 2), gr = ph * 0.92 / (1.25 * s)
    const ab = max(4, floor(6 * s))
    const pille = (t, f, voll, mind, tf) => {
      let b = max(mind || 0, Z.breite(t, gr) + ph * 0.8)
      if (x + b > rest) b = rest - x
      if (b < ph * 1.5) return
      pilleK(Z, x, py, b, ph, t, f, voll, gr, tf)
      x += b + ab
    }
    pille(k.T.ok, E.gruen, true, 90 * s)
    pille(k.T.phase, E.akzent, false, null, E.text)
  }
  const zeitT = (t) => `${floor(t / 60)}:${String(t % 60).padStart(2, '0')}`
  // Seite ELEKTRIK (seite2.lua) mit Beispielwerten: Empfängerakku 2S mit Zellensensor, Empfang VFR und 900 MHz
  function dlgSeite2(Z, k, unten) {
    const L = Z.L, s = L.s, g = L.gp, W = L.W, komp = L.kompakt, T = k.T
    const y0 = L.y0, platz = unten - g - y0
    const hA = floor(platz * (komp ? 150 / 233 : 240 / 346)), yE = y0 + hA + g, hE = unten - g - yE
    // Akku-Spalte wie akku() in seite2.lua
    const b = W - 2 * g, x = g, y = y0, zellen = [4.05, 4.04]
    Z.kachel(x, y, b, hA)
    const ty = y + (komp ? 15 : 20) * s
    const ub = Z.wert(x + b - 12 * s, ty, k.zahl(8.1, 1) + ' V', komp ? 22 : 34, C.weiss, 'end', b * 0.55, true)[0] || 0
    Z.text(x + 12 * s, ty, `${T.eEmpf} 2S`, komp ? 12 : 14, C.titel, 'start', b - 30 * s - ub)
    const fy = y + hA - (komp ? 11 : 18) * s
    Z.text(x + 12 * s, fy, `Δ ${k.zahl(0.01, 2)} V`, komp ? 10 : 13, C.titel, 'start', b * 0.48)
    Z.text(x + b - 12 * s, fy, `${T.tiefst} ${k.zahl(7.9, 1)} V`, komp ? 10 : 13, C.titel, 'end', b * 0.48)
    const oben = y + (komp ? 30 : 44) * s, untenA = fy - (komp ? 10 : 16) * s
    const n = zellen.length, fb = min((b - 24 * s) / n, 61 * s), x0 = x + b / 2 - fb * n / 2
    const vg = komp ? 12 : 15, vh = Z.hoehe(vg), rh = untenA - oben
    const bh = floor(min(rh - vh - 6 * s, (komp ? 70 : 120) * s)), bb = floor(min(44 * s, fb * 0.72))
    const dy = (rh - bh - vh - 4 * s) / 2, tyz = floor(bh + 3 * s)
    zellen.forEach((u, i) => {
      const bx = floor(x0 + fb * i + fb / 2 - bb / 2), by = floor(oben + dy)
      Z.rechteck(bx, by, bb, bh, C.spur)
      const fh = floor((bh - 4) * max(0, min(1, (u - 3.3) / 0.9)))
      if (fh > 0) Z.rechteck(bx + 2, by + bh - 2 - fh, bb - 4, fh, C.gruen)
      Z.text(bx + floor(bb / 2), by + tyz + vh / 2, k.zahl(u, 2), vg, C.weiss, 'middle')
    })
    // Empfang: gesamt (VFR) und 900 MHz; im kleinen Kompaktfenster (unter 600 breit) bei 900 MHz nur der Tiefstwert
    const bE = W - 2 * g
    Z.kachel(g, yE, bE, hE)
    Z.text(g + 12 * s, yE + (komp ? 13 : 17) * s, T.empfangT, komp ? 12 : 14, C.titel, 'start', bE * 0.5)
    const z = [['VFR', '97 %', 0.97, `${T.tiefst} 97`], [T.e900, '91 %', 0.91, (komp && W < 600 ? '' : 'LQ - ') + `${T.tiefst} 85`]]
    const r0 = yE + hE * (komp ? 0.46 : 0.48)
    const rs = min(hE * (komp ? 0.33 : 0.32), (yE + hE - 10 * s - r0) / max(1, z.length - 1))
    const lg = komp ? 10 : 13, vg2 = komp ? 13 : 16, kg = komp ? 10 : 12
    const lx = g + 12 * s
    const nb = max(...z.map((r) => Z.breite(r[0], lg))), vb = max(...z.map((r) => Z.breite(r[1], vg2) + 4)), kb2 = max(...z.map((r) => Z.breite(r[3], kg)))
    const bx = lx + max(nb + 10 * s, (komp ? 78 : 98) * s)
    const rechts = g + bE - 12 * s
    const wx0 = rechts - kb2 - 16 * s
    const bl = min(bE * 0.42, wx0 - vb - 10 * s - bx)
    const wx = bx + bl + 10 * s + vb
    const bh2 = max(6, floor((komp ? 10 : 14) * s))
    z.forEach((r, i) => {
      const ym = r0 + i * rs
      Z.text(lx, ym, r[0], lg, C.titel, 'start', bx - lx - 6 * s)
      if (bl > 8) Z.balken(bx, ym - bh2 / 2, bl, bh2, r[2], C.gruen)
      Z.wert(wx, ym, r[1], vg2, C.weiss, 'end', vb + 4, true)
      Z.text(rechts, ym, r[3], kg, C.titel, 'end', rechts - wx - 8 * s)
    })
  }
  // Seite STARTS (seite3.lua lage/zeichne) mit fünf Beispielstarts wie «DLG - Sim 800x480 12 Seite STARTS» (passend zu «# 5»
  // in der Kopfleiste), neuester oben, Bestwert grün
  function dlgSeite3(Z, k, unten) {
    const L = Z.L, s = L.s, g = L.gp, W = L.W, komp = L.kompakt, T = k.T, tipp = 32
    const y = L.y0, fh = unten - g - y, fb = W - 2 * g
    Z.kachel(g, y, fb, fh)
    const kh = max(floor((komp ? 30 : 36) * s), tipp), ky = y + (komp ? 5 : 8) * s, ag = komp ? 12 : 14
    const ab = max(floor((komp ? 120 : 140) * s), 96, floor(Z.breite(T.alleLoeschen, ag) + 1 + 2 * 14 * s + 0.5))
    const pb = max(floor((komp ? 40 : 46) * s), tipp)
    const xa = g + fb - 8 * s - ab
    Z.knopf(xa, ky, ab, kh, T.alleLoeschen, C.orange, false, ag, C.weiss)
    const xr = xa - pb - 6 * s, xh = xa - 2 * pb - 12 * s
    Z.knopf(xr, ky, pb, kh, '', C.titel, false)
    Z.pfeil(xr + pb * 0.32, ky + kh * 0.36, pb * 0.36, kh * 0.28, false, C.weiss)
    Z.knopf(xh, ky, pb, kh, '', C.titel, false)
    Z.pfeil(xh + pb * 0.32, ky + kh * 0.36, pb * 0.36, kh * 0.28, true, C.weiss)
    const st = [[1, 58, 47], [2, 200, 58], [3, 161, 52], [4, 245, 49], [5, 72, 55]]
    Z.text(g + 12 * s, ky + kh / 2, T.bestwert.replace('%s', '58').replace('%s', '2'), komp ? 14 : 17, sfarbe(C.gruen), 'start', xa - 2 * pb - 24 * s - g - 12 * s, true)
    const xb = max(floor((komp ? 40 : 46) * s), tipp)
    const sp = [g + 16 * s, g + fb * 0.40, g + fb * 0.68]
    const hg = komp ? 10 : 12, yk = ky + kh + (komp ? 9 : 12) * s
    Z.text(sp[0], yk, T.sNr, hg, C.titel, 'start')
    Z.text(sp[1], yk, T.sDauer, hg, C.titel, 'end')
    Z.text(sp[2], yk, T.sWurf, hg, C.titel, 'end')
    const yl = floor(yk + (komp ? 8 : 10) * s)
    Z.rechteck(floor(g + 10 * s), yl, floor(fb - 20 * s + 0.5), 1, C.linie)
    const ys = yl + 3 * s, platz = y + fh - 4 * s - ys
    const sicht = max(1, min(6, floor(platz / tipp))), rh = platz / sicht, zg = komp ? 15 : 20
    for (let j = 0; j < sicht && j < st.length; j++) {
      const e = st[st.length - 1 - j], ym = ys + j * rh + rh / 2, best = e[0] === 2
      Z.text(sp[0], ym, String(e[0]), zg, C.titel, 'start')
      Z.wert(sp[1], ym, zeitT(e[1]), zg, C.weiss, 'end', sp[1] - sp[0] - 30 * s)
      Z.wert(sp[2], ym, `${e[2]} m`, zg, best ? sfarbe(C.gruen) : C.weiss, 'end', sp[2] - sp[1] - 16 * s, best)
      Z.knopf(g + fb - 10 * s - xb, ys + j * rh + 2, xb, rh - 4, 'X', C.orange, false, komp ? 13 : 15, C.weiss)
    }
  }
  // Seite F3K (seite4.lua) mit Beispielrunde: Aufgabe A «Letzter Flug» 7', Arbeitszeit läuft, zwei Flüge und der dritte läuft
  function dlgSeite4(Z, k, unten) {
    const L = Z.L, s = L.s, g = L.gp, W = L.W, komp = L.kompakt, T = k.T, tipp = 32
    const y = L.y0, fh = unten - g - y
    const lb = komp ? floor((W - 3 * g) / 2) : floor(W * 0.45)
    Z.kachel(g, y, lb, fh)
    const kb = max(floor((komp ? 40 : 44) * s), tipp), kh = max(floor((komp ? 30 : 35) * s), tipp)
    const ky = y + (komp ? 4 : 5) * s
    Z.text(g + lb / 2, ky + kh / 2, `A ${T.a1} 7'`, komp ? 14 : 17, C.weiss, 'middle', lb - 2 * kb - 20 * s, true)
    Z.text(g + lb / 2, ky + kh + (komp ? 9 : 18) * s, T.arbeitszeit, komp ? 11 : 13, C.titel, 'middle', lb - 20 * s)
    Z.wert(g + lb / 2, y + fh * (komp ? 0.47 : 0.48), '5:12', komp ? 48 : 64, sfarbe(C.gruen), 'middle', lb - 20 * s, true)
    const klasse = W >= 700 ? 'L' : W >= 560 ? 'M' : 'S'
    const hinweis = !(klasse === 'M' || (komp && W < 560))
    Z.text(g + lb / 2, y + fh - (hinweis ? (komp ? 30 : 46) : (komp ? 16 : 24)) * s, `${T.flugKurz} 0:48`, komp ? 15 : 22, C.titel, 'middle', lb - 20 * s)
    if (hinweis) Z.text(g + lb / 2, y + fh - (komp ? 11 : 16) * s, T.tippStart, komp ? 10 : 11, C.titel, 'middle', lb - 20 * s)
    const x2 = 2 * g + lb, rb = W - x2 - g
    Z.kachel(x2, y, rb, fh)
    Z.text(x2 + 12 * s, y + (komp ? 17 : 18) * s, T.flugeAufgabe, komp ? 14 : 17, C.weiss, 'start', rb - 24 * s, true)
    const zh = (komp ? 26 : 32) * s, oben = (komp ? 40 : 48) * s
    const gn = komp ? 13 : 17, gz = komp ? 15 : 20, gw = komp ? 13 : 17
    const fl = [[72, null], [95, 95], [48, 'laeuft']]
    fl.forEach((f, i) => {
      const yy = y + oben + i * zh
      Z.text(x2 + 14 * s, yy, String(i + 1), gn, C.titel, 'start')
      Z.text(x2 + rb * 0.5, yy, zeitT(f[0]), gz, C.weiss, 'end')
      if (f[1] === 'laeuft') Z.text(x2 + rb - 12 * s, yy, T.laeuft, komp ? 12 : 15, sfarbe(C.gruen), 'end')
      else if (f[1]) Z.text(x2 + rb - 12 * s, yy, zeitT(f[1]), gw, C.titel, 'end')
    })
    Z.text(x2 + 12 * s, y + fh - (komp ? 14 : 18) * s, `${T.wertung} 1:35`, komp ? 13 : 15, C.weiss, 'start', rb - 24 * s, true)
  }
  const DLG_TEXTE = {
    de: { ...LINIE_TEXTE.de, phase: 'Thermik', tasten: ['FLUG', 'ELEKTRIK', 'STARTS', 'F3K'], dezKomma: true, empfangT: 'EMPFANG',
      eEmpf: 'EMPFÄNGER', e900: '900 MHz', tiefst: 'MIN', alleLoeschen: 'ALLE LÖSCHEN', bestwert: 'Bestwert %s m (Start %s)',
      sNr: 'NR.', sDauer: 'DAUER', sWurf: 'WURFHÖHE', a1: 'Letzter Flug', arbeitszeit: 'ARBEITSZEIT', flugKurz: 'Flug',
      tippStart: 'Antippen: Start / Stopp', flugeAufgabe: 'FLÜGE DIESER AUFGABE', laeuft: 'läuft', wertung: 'Wertung' },
    en: { ...LINIE_TEXTE.en, phase: 'Thermal', tasten: ['FLIGHT', 'ELECTRICS', 'LAUNCHES', 'F3K'], dezKomma: false, empfangT: 'LINK',
      eEmpf: 'RECEIVER', e900: '900 MHz', tiefst: 'MIN', alleLoeschen: 'DELETE ALL', bestwert: 'Best %s m (launch %s)',
      sNr: 'NO.', sDauer: 'TIME', sWurf: 'LAUNCH', a1: 'Last flight', arbeitszeit: 'WORKING TIME', flugKurz: 'Flight',
      tippStart: 'Tap: start / stop', flugeAufgabe: 'FLIGHTS OF THIS TASK', laeuft: 'running', wertung: 'Score' },
  }
  STILE.dlg_alt = STILE.dlg
  // Flugphase als Status (ansicht.lua phaseTF): Name der Phase in der Phasenfarbe aus dem Menü, Werk Phase 1 = Grün
  // (PHASE_RGB[2]); im hellen Design nach der Studio-Farbregel des Luas (fast weiss -> R(90, 85, 90))
  const DLG_PHASE_RGB = [34, 197, 94]
  const dlgLiniePlatz = (svg, b, h, q, k) => liniePlatz(svg, b, h, q.w === 'lua:flight_phase' && q.darstellung === 'status'
    ? { ...q, statusText: k.T.phase, statusFarbe: hex(k.hell ? hellFarbe(DLG_PHASE_RGB, [90, 85, 90]) : DLG_PHASE_RGB) } : q, k)
  STILE.dlg = { ...STILE.electric, name: 'DLG 0.7.0', kurz: null, flaeche: dlgLinieFlaeche, platz: dlgLiniePlatz, hellText: [90, 85, 90], seiten: 4,
    regeln: { bau: 'dlg', kopf: 'dlg', seiten: 4, zaehler: false }, texte: DLG_TEXTE }
  // Ab dieser Version zeichnet das Lua nach der Linie; davor gilt die alte Vorschau (Versionsweiche)
  // Ab dieser Version zeichnet das Lua nach der Linie; davor gilt die alte Vorschau (Versionsweiche)
  const LINIE_AB = { electric: '0.15.0', heli: '1.21.0', glider: '0.11.0', gas_ecu: '1.18.0', gas_carb: '0.18.0', jet: '0.13.0', dlg: '0.7.0' }
  const kleiner = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0); return false }
  function stil(lua, version) {
    if (LINIE_AB[lua] && version && kleiner(version, LINIE_AB[lua])) return STILE[lua + '_alt'] || null
    return STILE[lua] || null
  }

  // Studio-Farbregel der Luas, nur im hellen Design: fast weiss oder grau (L >= 0,85, max - min <= 24) -> Text R(24, 29, 36)
  // (ersatz: Gas nimmt den Haupttext R(90, 85, 90)), sonst ab L >= 0,6 gleicher Farbton auf L = 0,45 abgedunkelt;
  // dunklere Farben bleiben
  function hellFarbe(f, ersatz) {
    const [r, g, b] = f, l = (0.299 * r + 0.587 * g + 0.114 * b) / 255
    if (l >= 0.85 && max(r, g, b) - min(r, g, b) <= 24) return ersatz || [24, 29, 36]
    if (l >= 0.6) return [r, g, b].map((v) => floor(v * 0.45 / l + 0.5))
    return [r, g, b]
  }
  const GRUND_G = new Set([gliderFlaeche, dlgFlaeche, gasFlaeche])
  // Design setzen (true = hell): tauscht die Farbtabellen und den Hintergrund der Stile
  function design(hell) {
    Object.assign(E, hell ? EH : ED); Object.assign(C, hell ? CH : CD); Object.assign(G, hell ? GH : GD)
    for (const s of Object.values(STILE)) s.hintergrund = GRUND_G.has(s.flaeche) ? G.bg : C.bg
  }
  window.LUA_VORSCHAU = { stil, layout, design, hellFarbe }
})()
