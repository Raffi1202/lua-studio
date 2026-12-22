'use strict'
// Einfache Bedienung in vier Schritten (ab 0.18.0, Konzept «Lua-Studio – Design und Bedienung», Entscheide 1–7 A):
// 1 Modell, 2 Preset (Bilder), 3 Anpassen (Werte tauschen, Seiten ansehen), 4 Auf die Funke. Dazu Meldezeile,
// Rückfrage wie in den Luas, Verbindung als Pille und der Schalter «Erweitert» für die Profi-Funktionen.
// Nutzt Globale aus app.js ($, api, T, sprache, zustand, info, speicherLesen/-Schreiben) und studio.js (st, el, t, name, …).

;(() => {
  const SVGNS = 'http://www.w3.org/2000/svg'
  const text = (k, w = {}) => String(T[k] || k).replace(/\{(\w+)\}/g, (_, n) => (w[n] !== undefined ? w[n] : ''))
  const erweitert = () => document.body.classList.contains('erweitert')

  // ---------- Meldezeile: Hinweis (Akzent), Warnung (orange), Fehler (rot), immer ein Satz mit Grund ----------
  function melde(satz, art = 'hinweis') {
    st.meldungAuto = false
    const m = $('meldezeile')
    m.textContent = satz || ''
    m.className = 'meldezeile' + (satz ? ' ' + art : '')
  }
  window.melde = melde

  // ---------- Rückfrage wie in den Luas: Titel, ein Satz, links Abbrechen, rechts Ja ----------
  function frage(satz, titel) {
    return new Promise((fertig) => {
      const d = $('rueckfrage')
      $('rfTitel').textContent = titel || text('rfFrage')
      $('rfSatz').textContent = satz
      const zu = (ja) => { d.removeEventListener('cancel', abbruch); $('rfJa').onclick = null; $('rfNein').onclick = null; if (d.open) d.close(); fertig(ja) }
      const abbruch = (e) => { e.preventDefault(); zu(false) }
      d.addEventListener('cancel', abbruch)
      $('rfJa').onclick = () => zu(true)
      $('rfNein').onclick = () => zu(false)
      d.showModal()
      $('rfJa').focus()
    })
  }
  window.frage = frage

  // ---------- Erweitert (Entscheid 2 A): ab Werk aus, Einstellung von Lua-Studio ----------
  function erweitertZeigen() { $('erweitertSchalter').textContent = (erweitert() ? '☑ ' : '☐ ') + text('erweitertSchalter') }
  function erweitertSetzen(an) {
    document.body.classList.toggle('erweitert', !!an)
    speicherSchreiben('erweitert', an ? '1' : '0')
    erweitertZeigen()
    if (st.projekt) { flaecheZeigen(); eigenschaftenZeigen(); grenzenZeigen() }
  }
  window.erweitertSetzen = erweitertSetzen
  document.body.classList.toggle('erweitert', speicherLesen('erweitert') === '1')
  $('erweitertSchalter').addEventListener('click', (e) => { e.stopPropagation(); erweitertSetzen(!erweitert()) })

  // ---------- Verbindung als Pille (grün verbunden, orange freigeben, rot gestört, grau keine Funke) ----------
  function pilleZeigen() {
    const p = $('verbindungPille')
    const z = typeof zustand === 'string' ? zustand : 'getrennt'
    const funke = (typeof info === 'object' && info && (info.board || info.funke)) || ''
    const [farbe, k] = z === 'verbunden' ? ['gruen', 'pilleVerbunden'] : z === 'freigabe' ? ['orange', 'pilleFreigabe']
      : z === 'verbinde' ? ['orange', 'pilleVerbinde'] : z === 'fehler' ? ['rot', 'pilleFehler'] : ['grau', 'pilleKeine']
    p.className = 'pille ' + farbe
    p.textContent = text(k, { funke: String(funke).toUpperCase() }).trim()
    p.title = $('statusText').textContent
  }
  let alterZustand = null
  new MutationObserver(() => {
    pilleZeigen()
    // Funke eben verbunden: «Meine Modelle» mit den Modellen der Funke füllen (Schritt 1)
    if (zustand === 'verbunden' && alterZustand !== 'verbunden' && st.schritt === 1) setTimeout(modelleAutomatisch, 800)
    alterZustand = zustand
  }).observe($('punkt'), { attributes: true, attributeFilter: ['class'] })
  $('verbindungPille').addEventListener('click', (e) => {
    e.stopPropagation()
    const pn = $('verbindungPanel'); pn.hidden = !pn.hidden
    $('verbindungPille').setAttribute('aria-expanded', String(!pn.hidden))
  })
  $('verbindungPanel').addEventListener('click', (e) => e.stopPropagation())
  document.addEventListener('click', () => { $('verbindungPanel').hidden = true; $('verbindungPille').setAttribute('aria-expanded', 'false') })

  // Modelle der Funke automatisch laden, sonst die vorbereiteten
  async function modelleAutomatisch() {
    await quellenSuchen()
    const i = st.quellen.findIndex((q) => q.art === 'funke')
    if (i >= 0) { $('quelle').value = String(i); await modelleLaden(); return }
    if (!st.quelle) { $('quelle').value = String(st.quellen.findIndex((q) => q.art === 'vorbereitet')); await modelleLaden() }
  }

  // ---------- Schritte ----------
  st.schritt = 1
  function luaLinie() { return st.m && window.LINIE && LINIE.LUAS[st.m.lua] && luaStil() && luaStil().linie ? LINIE.LUAS[st.m.lua] : null }

  // Preset erkennen: gleiche Plätze (Lage, Grösse, Anzeigeart) in den Ansichten, die es im Preset gibt
  function presetVon(projekt) {
    if (!projekt) return null
    const form = (a) => JSON.stringify(a.plaetze.map((p) => [p.x, p.y, p.b, p.h]))
    for (const p of st.presets || []) {
      let gleich = 0, anders = 0
      for (const a of projekt.ansichten) {
        const q = p.ansichten.find((x) => x.breite === a.breite && x.hoehe === a.hoehe)
        if (!q) continue
        if (form(q) === form(a)) gleich++; else anders++
      }
      if (gleich && !anders) return p
    }
    return null
  }
  // Stimmt das Projekt ganz mit einem Preset überein (auch die Werte)? Dann geht beim Wechsel nichts verloren.
  function wieDasPreset(projekt, p) {
    if (!p) return false
    // Alle Angaben vergleichen (auch Titel, Farben, Bereich, Stufen, Schmuck); Reihenfolge der Felder zählt nicht
    const flach = (o) => (Array.isArray(o) ? o.map(flach) : o && typeof o === 'object' ? Object.fromEntries(Object.keys(o).sort().map((k) => [k, flach(o[k])])) : o)
    const voll = (a) => { const { plaetze, deko, ...rest } = a || {}; return JSON.stringify([flach(rest), (plaetze || []).map((x) => flach({ ...x, darstellung: x.darstellung || 'zahl' })), flach(deko || [])]) }
    return projekt.ansichten.every((a) => {
      const q = p.ansichten.find((x) => x.breite === a.breite && x.hoehe === a.hoehe)
      return q ? voll(q) === voll(a) : !(a.plaetze.length || (a.deko || []).length)
    })
  }

  function schrittSetzen(n) {
    if (n > 1 && !st.projekt) n = 1
    if ($('bereichStudio').hidden) reiterWechseln('studio')
    st.schritt = n
    $('schritt1').hidden = n !== 1
    $('editor').hidden = n === 1 || !st.projekt
    if (n === 2) {
      document.querySelectorAll('[data-unter]').forEach((b) => b.classList.toggle('aktiv', b.dataset.unter === 'anordnung'))
      for (const id of ['unterAnordnung', 'unterGrenzen', 'unterUebertragen']) $(id).hidden = true
      $('unterGalerie').hidden = false
      galerieZeigen()
      schritteAnzeigen()
    } else if (n === 3) {
      const u = document.querySelector('[data-unter].aktiv')
      unterWechseln(u && u.dataset.unter === 'grenzen' ? 'grenzen' : 'anordnung')
    } else if (n === 4) unterWechseln('uebertragen')
    else schritteAnzeigen()
  }
  window.schrittSetzen = schrittSetzen
  // Ein neu angelegtes Modell beginnt in Schritt 2 (Preset wählen), ein bestehendes in Schritt 3
  window.nachModellOeffnen = (neu) => { const n = neu || st.neuAngelegt; st.neuAngelegt = false; st.seite = 1; schrittSetzen(n ? 2 : 3) }

  // Schrittleiste, Kopf des Modells, Fusszeile und Meldezeile nach dem Stand
  function schritteAnzeigen() {
    const n = st.schritt || 1
    document.querySelectorAll('[data-schritt]').forEach((b) => {
      const k = Number(b.dataset.schritt)
      b.classList.toggle('aktuell', k === n)
      b.classList.toggle('erledigt', k < n && !!st.projekt)
      b.disabled = k > 1 && !st.projekt
    })
    const p = presetVon(st.projekt)
    if (st.m) $('modellUnter').textContent = `${luaName(st.m.lua)} ${luaVersion() || ''}` + (p ? ` · ${text('presetName', { name: name(p.name) })}` : '')
    werkzeugeZeigen()
    fussZeigen()
    meldungStandard()
  }
  window.schritteAnzeigen = schritteAnzeigen

  // Warum Schritt 4 nicht übertragen kann (ein Satz) bzw. was vorher zu tun ist
  window.sperreSatz = () => sperre()
  function sperre() {
    const r = st.letztePruefung
    if (r && r.fehler && r.fehler.length) {
      const rot = (r.waechter && r.waechter.zeilen || []).filter((z) => z.ampel === 'rot').map((z) => z.k)
      return rot.length ? text('zuGross') : text('dateiFalsch', { grund: r.fehler[0] })
    }
    return ''
  }
  function luaAltSatz() {
    if (typeof luaZuAlt !== 'function' || !luaZuAlt()) return ''
    return text('luaZuAlt', { lua: luaName(st.m.lua), v: st.m.info.luaVersion, ab: LINIE.LUAS[st.m.lua].ab })
  }
  // Meldungen aus dem Zustand (Seite nur ansehen, Lua zu alt, Datei zu gross) kommen und gehen von selbst; eine Meldung
  // nach einer Handlung (z. B. «Auf der Funke gespeichert.») bleibt stehen, bis der Schritt wechselt
  function meldungStandard() {
    const n = st.schritt || 1
    const auto = (satz, art) => { melde(satz, art); st.meldungAuto = true; st.meldungSchritt = n }
    if (n === 3 && !$('unterAnordnung').hidden && (st.seite || 1) > 1) return auto(text('seiteNurAnsehen'), 'hinweis')
    if (n === 4 && sperre()) return auto(sperre(), 'warnung')
    if (n === 4 && st.m && st.m.vorbereitet && !zielSpec()) return auto(text('zielFehlt'), 'warnung')
    if (n >= 2 && st.m && luaAltSatz()) return auto(luaAltSatz(), 'warnung')
    if (n >= 2 && st.m && luaNeuerSatz()) return auto(luaNeuerSatz(), 'hinweis')
    if (st.meldungAuto || st.meldungSchritt !== n) auto('', 'hinweis')
  }
  // Probleme der Anordnung (nur bei «Erweitert» möglich) als Fehler in der Meldezeile
  window.meldungAnpassen = (fehler) => {
    if ((st.schritt || 1) !== 3) return
    if (fehler && fehler.length) melde(fehler.join(' · '), 'fehler')
    else if ($('meldezeile').classList.contains('fehler')) melde('')
  }

  function fussZeigen() {
    const n = st.schritt || 1
    const neben = $('fussNeben'), haupt = $('fussHaupt'), ueb = $('uebertragenKnopf')
    const knopf = (b, k, f) => { b.textContent = k ? text(k) : ''; b.onclick = f || null }
    ueb.hidden = n !== 4
    haupt.hidden = n === 4
    if (n > 1 && st.projekt) { $('schritt1').hidden = true; $('editor').hidden = false }
    if (n === 1) { knopf(neben, 'neuesModell', () => vorbereitenStart()); knopf(haupt, st.projekt ? 'weiterPreset' : '', () => schrittSetzen(2)) }
    else if (n === 2) { knopf(neben, 'zurueck', () => schrittSetzen(1)); knopf(haupt, 'weiterAnpassen', () => schrittSetzen(3)) }
    else if (n === 3) { knopf(neben, 'anderesPreset', () => schrittSetzen(2)); knopf(haupt, 'weiterFunke', () => schrittSetzen(4)) }
    else {
      knopf(neben, 'zurueckAnpassen', () => schrittSetzen(3)); knopf(haupt, '')
      // grauer Knopf, wenn die Datei zu gross oder falsch ist (der Satz steht in der Meldezeile)
      ueb.disabled = st.laeuft || !zielSpec() || !!sperre()
    }
  }
  document.querySelectorAll('[data-schritt]').forEach((b) => b.addEventListener('click', () => schrittSetzen(Number(b.dataset.schritt))))

  // ---------- Werkzeuge über der Vorschau: Vollbild/Kompakt (kleines Bild), Seiten, Dunkel/Hell ----------
  function ansichtBild(a) {
    const s = document.createElementNS(SVGNS, 'svg'); s.setAttribute('viewBox', '0 0 20 14')
    const r = document.createElementNS(SVGNS, 'rect')
    const k = a.hoehe < a.breite * 0.5 || a.breite < 400 || a.hoehe < 250
    r.setAttribute('x', 1); r.setAttribute('width', 18); r.setAttribute('y', k ? 4 : 1); r.setAttribute('height', k ? 7 : 12); r.setAttribute('rx', 1.5)
    s.appendChild(r); return s
  }
  function werkzeugeZeigen() {
    const ak = $('ansichtKnoepfe'); ak.textContent = ''
    if (!st.projekt) return
    st.projekt.ansichten.forEach((a, i) => {
      const k = a.hoehe < a.breite * 0.5 || a.breite < 400 || a.hoehe < 250
      const b = el('button', { class: i === st.ansicht ? 'aktiv' : '', title: `${a.breite} × ${a.hoehe}`, onclick: () => { const s = $('ansicht'); s.value = String(i); s.dispatchEvent(new Event('change')); werkzeugeZeigen(); if (st.schritt === 2) galerieZeigen() } })
      b.appendChild(ansichtBild(a)); b.appendChild(document.createTextNode(text(k ? 'kompakt' : 'vollbild')))
      ak.appendChild(b)
    })
    // Seiten wie der Seitenzähler der Funke; nur bei Luas auf der Linie (die anderen zeigen nur die Hauptseite)
    const sk = $('seitenKnoepfe'); sk.textContent = ''
    const l = luaLinie()
    if (l && l.seiten) for (const s of l.seiten) sk.appendChild(el('button', { class: (st.seite || 1) === s.n ? 'aktiv' : '', text: `${s.n} ${name(s.name)}`, onclick: () => seiteSetzen(s.n) }))
    const f = designFest()
    document.querySelectorAll('[data-design]').forEach((b) => {
      b.classList.toggle('aktiv', (designHell() ? 'hell' : 'dunkel') === b.dataset.design)
      b.disabled = !!f; b.title = f ? text('designFest') : ''
    })
  }
  function seiteSetzen(n) {
    st.seite = n; st.gewaehlt = -1; st.gewaehltDeko = -1
    flaecheZeigen(); eigenschaftenZeigen(); werkzeugeZeigen(); meldungStandard()
  }
  window.seiteSetzen = seiteSetzen
  document.querySelectorAll('[data-design]').forEach((b) => b.addEventListener('click', () => {
    const w = $('designWahl'); w.value = b.dataset.design; w.dispatchEvent(new Event('change')); werkzeugeZeigen(); if (st.schritt === 2) galerieZeigen()
  }))

  // ---------- Schritt 2: Presets als Bilder, zwei nebeneinander ----------
  // Bild einer Ansicht so, wie das Lua sie zeichnet (dieselben Bausteine wie die Vorschau)
  function bildSvg(a) {
    const stil = luaStil()
    const svg = document.createElementNS(SVGNS, 'svg')
    svg.setAttribute('viewBox', `0 0 ${a.breite} ${a.hoehe}`)
    if (!stil) {
      const r = document.createElementNS(SVGNS, 'rect'); r.setAttribute('width', a.breite); r.setAttribute('height', a.hoehe); r.setAttribute('fill', '#000'); svg.appendChild(r)
      for (const p of a.plaetze) { const q = document.createElementNS(SVGNS, 'rect'); for (const [k, v] of Object.entries({ x: p.x, y: p.y, width: p.b, height: p.h, rx: 6, fill: '#23282e', stroke: '#3a4047' })) q.setAttribute(k, v); svg.appendChild(q) }
      return svg
    }
    LUA_VORSCHAU.design(designHell())
    const k = { ...luaKontext(stil, a), seite: 1 }
    stil.flaeche(svg, a, k)
    for (const p0 of a.plaetze) {
      const p = stil.kurz ? stil.kurz(a, p0) : p0
      const s = document.createElementNS(SVGNS, 'svg')
      for (const [x, v] of Object.entries({ x: p.x, y: p.y, width: p.b, height: p.h, viewBox: `0 0 ${p.b} ${p.h}` })) s.setAttribute(x, v)
      stil.platz(s, p.b, p.h, platzInfo({ ...p0, ...p }, stil), k)
      svg.appendChild(s)
    }
    return svg
  }
  // «4 Ringe, 4 Grossfelder · 8 Plätze»: Grossfeld = Balken oder mindestens 30 % des Bildes hoch (144 von 480; Kachel 92 von 480)
  function presetText(a) {
    const n = { ring: 0, gross: 0, kachel: 0, status: 0 }
    for (const p of a.plaetze) {
      if (p.darstellung === 'ring') n.ring++
      else if (p.darstellung === 'status') n.status++
      else if (p.h >= a.hoehe * 0.3 || p.darstellung === 'balken_w') n.gross++
      else n.kachel++
    }
    const teile = Object.entries(n).filter(([, z]) => z).map(([k, z]) => text(`z_${k}${z === 1 ? '1' : ''}`, { n: z }))
    return `${teile.join(', ')} · ${text('presetPlaetze', { n: a.plaetze.length })}`
  }
  function galerieZeigen() {
    const g = $('galerie'); g.textContent = ''
    // Die Presets unterscheiden sich im Vollbild (Kompakt ist bei allen gleich): Bilder im Vollbild des Modells
    const a0 = st.projekt && (st.projekt.ansichten.find((a) => !(a.hoehe < a.breite * 0.5 || a.breite < 400 || a.hoehe < 250)) || ansichtAktuell())
    if (!a0) return
    const jetzt = presetVon(st.projekt)
    for (const p of st.presets || []) {
      const a = p.ansichten.find((x) => x.breite === a0.breite && x.hoehe === a0.hoehe)
      if (!a) continue
      const gewaehlt = jetzt && jetzt.s === p.s
      const karte = el('button', { class: 'preset-karte' + (gewaehlt ? ' gewaehlt' : ''), 'data-preset': p.s, onclick: () => presetWaehlen(p) })
      karte.appendChild(bildSvg(a))
      karte.appendChild(el('div', { class: 'kopfzeile' }, [el('strong', { text: name(p.name) }), gewaehlt ? el('span', { class: 'pille-klein', text: text('gewaehltPille') }) : null]))
      karte.appendChild(el('span', { class: 'leise', text: presetText(a) }))
      g.appendChild(karte)
    }
  }
  window.galerieZeigen = galerieZeigen
  // Design hell/dunkel gilt auch für die Bilder der Galerie
  $('designWahl').addEventListener('change', () => { werkzeugeZeigen(); if (st.schritt === 2) galerieZeigen() })
  // Ansicht auch über die (versteckte) Auswahl, Tasten oder die Steuerung gewechselt: Knöpfe nachführen
  $('ansicht').addEventListener('change', () => werkzeugeZeigen())
  async function presetWaehlen(p) {
    const jetzt = presetVon(st.projekt)
    if (jetzt && jetzt.s === p.s && wieDasPreset(st.projekt, jetzt)) return
    $('presetWahl').value = 'p:' + p.s
    // Rückfrage nur, wenn etwas verloren ginge (eigene Werte auf den Plätzen)
    await presetAnwenden(wieDasPreset(st.projekt, jetzt))
    galerieZeigen(); schritteAnzeigen()
  }

  // ---------- Schritt 3: Werte tauschen (Entscheid 1 A: die Plätze bleiben, die Werte wandern) ----------
  // Was zum Wert gehört und mit ihm wandert; Lage, Grösse und Anzeigeart bleiben am Platz
  const WERT_FELDER = ['w', 'titel', 'zusatz', 'min', 'max', 'farbe', 'farbeWarn', 'farbeAlarm', 'stufen', 'einheitZeigen', 'hintergrund']
  // Anzeigeart, die der Platz im Preset hat (ein Ring-Platz bleibt ein Ring-Platz, auch wenn gerade eine Zahl darauf steht)
  function platzArt(a, p) {
    const reihe = [presetVon(st.projekt), ...(st.presets || [])].filter(Boolean)
    for (const pr of reihe) {
      const q = pr.ansichten.find((x) => x.breite === a.breite && x.hoehe === a.hoehe)
      const z = q && q.plaetze.find((x) => x.x === p.x && x.y === p.y && x.b === p.b && x.h === p.h)
      if (z) return z.darstellung || 'zahl'
    }
    return p.darstellung || 'zahl'
  }
  // Passt der Wert auf den Platz? Status-Plätze nur Status-Werte; Zylinder/Tank nur ihr eigener Wert;
  // sonst jeder Wert, der als Zahl gehen kann (ein Ring-Platz zeigt ihn dann als grosse Zahl)
  function wertPasst(a, p, w) {
    if (!w || w === 'leer') return true
    const art = platzArt(a, p), erlaubt = erlaubteDarstellungen(w)
    if (art === 'status') return erlaubt.includes('status')
    if (!DARSTELLUNGEN.includes(art)) return erlaubt.includes(art)
    if (erlaubt.length === 1 && erlaubt[0] === 'status') return false
    return erlaubt.includes(art) || erlaubt.includes('zahl')
  }
  function darstellungAnpassen(a, p) {
    const art = platzArt(a, p)
    if (!p.w || p.w === 'leer') { p.darstellung = art; return }
    const erlaubt = erlaubteDarstellungen(p.w)
    p.darstellung = erlaubt.includes(art) ? art : erlaubt.includes('zahl') ? 'zahl' : erlaubt[0]
  }
  function wertName(w) { if (!w || w === 'leer') return text('platzLeerKurz'); const i = wertInfo(w); return i ? i.text : w }
  function werteTauschen(i, j) {
    const a = ansichtAktuell(), p = a.plaetze[i], q = a.plaetze[j]
    if (!p || !q || i === j) return false
    if (!wertPasst(a, q, p.w) || !wertPasst(a, p, q.w)) { melde(text('tauschenNicht', { wert: wertName(!wertPasst(a, q, p.w) ? p.w : q.w) }), 'warnung'); return false }
    const pv = {}, qv = {}
    for (const f of WERT_FELDER) { pv[f] = p[f]; qv[f] = q[f]; delete p[f]; delete q[f] }
    for (const f of WERT_FELDER) { if (qv[f] !== undefined) p[f] = qv[f]; if (pv[f] !== undefined) q[f] = pv[f] }
    if (!p.w) p.w = 'leer'
    if (!q.w) q.w = 'leer'
    darstellungAnpassen(a, p); darstellungAnpassen(a, q)
    st.gewaehlt = j; st.gewaehltDeko = -1
    flaecheZeigen(); eigenschaftenZeigen(); geaendert(); melde('')
    return true
  }
  // Wert auf einen Platz legen; steht er schon auf einem anderen Platz dieser Ansicht, tauschen die beiden
  function wertSetzen(i, w) {
    const a = ansichtAktuell(), p = a && a.plaetze[i]
    if (!p) return false
    const j = w && w !== 'leer' ? a.plaetze.findIndex((x, n) => n !== i && x.w === w) : -1
    if (p.w === w) return true
    if (j >= 0) return werteTauschen(j, i)
    if (!wertPasst(a, p, w)) { melde(text('tauschenNicht', { wert: wertName(w) }), 'warnung'); return false }
    for (const f of WERT_FELDER) delete p[f]
    p.w = w || 'leer'
    const l = luaLinie(), art = l && l.wertArt && l.wertArt[p.w]
    if (art) for (const f of ['zusatz', 'min', 'max', 'farbe']) if (art[f] !== undefined) p[f] = Array.isArray(art[f]) ? [...art[f]] : art[f]
    darstellungAnpassen(a, p)
    st.gewaehlt = i; st.gewaehltDeko = -1
    flaecheZeigen(); eigenschaftenZeigen(); geaendert(); melde('')
    return true
  }
  window.werteTauschen = werteTauschen
  window.wertSetzen = wertSetzen

  // Ziehen mit Geist; Ziel ist das Kästchen unter dem Zeiger. Ohne Bewegung ist es ein Klick.
  function ziehen(ev, beschriftung, klick, ablegen) {
    ev.preventDefault()
    const x0 = ev.clientX, y0 = ev.clientY
    let geist = null, ziel = -1
    const bewegen = (e) => {
      if (!geist && Math.hypot(e.clientX - x0, e.clientY - y0) < 5) return
      if (!geist) { geist = el('div', { class: 'zieh-geist', text: beschriftung }); document.body.appendChild(geist) }
      geist.style.left = e.clientX + 12 + 'px'; geist.style.top = e.clientY + 8 + 'px'
      const k = document.elementsFromPoint(e.clientX, e.clientY).find((x) => x.classList && x.classList.contains('kasten'))
      const neu = k ? Number(k.dataset.index) : -1
      if (neu !== ziel) { document.querySelectorAll('.kasten.ziel').forEach((x) => x.classList.remove('ziel')); if (k) k.classList.add('ziel'); ziel = neu }
    }
    const los = () => {
      window.removeEventListener('pointermove', bewegen); window.removeEventListener('pointerup', los)
      document.querySelectorAll('.kasten.ziel').forEach((x) => x.classList.remove('ziel'))
      if (!geist) { klick(); return }
      geist.remove()
      if (ziel >= 0) ablegen(ziel)
    }
    window.addEventListener('pointermove', bewegen); window.addEventListener('pointerup', los)
  }
  window.tauschenStart = (ev, i) => {
    const p = ansichtAktuell().plaetze[i]
    ziehen(ev, wertName(p && p.w), () => { st.gewaehlt = i; st.gewaehltDeko = -1; flaecheZeigen(); eigenschaftenZeigen() }, (j) => werteTauschen(i, j))
  }

  // Werteliste nach Gruppen; «auf der Anzeige» zeigt, was schon auf einem Platz steht
  const ART_NAME = { ring: 'art_ring', zahl: 'art_zahl', balken_w: 'art_balken_w', balken_s: 'art_balken_s', kurve: 'art_kurve', status: 'art_status' }
  function platzTitel(a, i) {
    const art = platzArt(a, a.plaetze[i])
    const nr = a.plaetze.slice(0, i + 1).filter((q) => platzArt(a, q) === art).length
    return `${text(ART_NAME[art] || 'art_zahl')} ${nr}`
  }
  function werteGruppen() {
    const alle = werteListe(), l = luaLinie(), gruppen = [], drin = new Set()
    if (l && l.gruppen) for (const g of l.gruppen) {
      const werte = g.werte.map((s) => alle.find((w) => w.k === 'lua:' + s)).filter(Boolean)
      werte.forEach((w) => drin.add(w.k)); gruppen.push({ name: name(g.name), werte })
    }
    const rest = alle.filter((w) => w.k.startsWith('lua:') && !drin.has(w.k))
    if (rest.length) gruppen.push({ name: text(gruppen.length ? 'weitere' : 'werteDesLuas'), werte: rest })
    const sensoren = alle.filter((w) => w.k.startsWith('sensor:'))
    if (sensoren.length) gruppen.push({ name: text('sensoren'), werte: sensoren, zu: true })
    gruppen.push({ name: text('kanaele'), werte: alle.filter((w) => w.k.startsWith('kanal:')), zu: true })
    return gruppen
  }
  function werteListeZeigen() {
    const box = $('eigenschaften')
    box.textContent = ''
    box.className = 'eigenschaften werteliste'
    const a = ansichtAktuell()
    if (!a) return
    const i = st.gewaehlt, p = a.plaetze[i]
    box.appendChild(el('p', { class: 'gewaehlt-titel', text: text('gewaehlterPlatz') }))
    box.appendChild(el('p', { class: 'gewaehlt-wert', text: p ? `${platzTitel(a, i)} · ${wertName(p.w)}` : text('platzAnklicken') }))
    const auf = new Set(a.plaetze.map((x) => x.w))
    const knopf = (w, beschriftung, klasse) => {
      const b = el('button', { class: 'wert' + (klasse ? ' ' + klasse : '') + (p && p.w === w ? ' gewaehlt' : ''), 'data-wert': w }, [el('span', { text: beschriftung }), auf.has(w) && w !== 'leer' ? el('span', { class: 'auf', text: text('aufAnzeige') }) : null])
      b.addEventListener('pointerdown', (ev) => ziehen(ev, beschriftung, () => { if (p) wertSetzen(i, w) }, (j) => wertSetzen(j, w)))
      return b
    }
    for (const g of werteGruppen()) {
      const werte = g.werte.filter((w) => !p || wertPasst(a, p, w.k))
      if (!werte.length) continue
      const ziel = g.zu ? el('details', {}, [el('summary', { text: g.name })]) : box
      if (!g.zu) box.appendChild(el('h3', { text: g.name }))
      for (const w of werte) ziel.appendChild(knopf(w.k, w.text))
      if (g.zu) box.appendChild(ziel)
    }
    box.appendChild(el('h3', { text: '' }))
    box.appendChild(knopf('leer', text('platzLeer'), 'leer'))
    box.appendChild(el('p', { class: 'tipp', text: text('tippTauschen') }))
  }
  window.werteListeZeigen = () => { if ($('eigenschaften').className !== 'eigenschaften werteliste') $('eigenschaften').className = 'eigenschaften werteliste'; werteListeZeigen() }
  // Bei «Erweitert» wieder die volle Eigenschaften-Ansicht
  const altEig = window.eigenschaftenZeigen
  window.eigenschaftenZeigen = function () { if (erweitert()) $('eigenschaften').className = 'eigenschaften'; return altEig.apply(this, arguments) }

  // ---------- Reiter «Grenzen und Einstellungen»: Gruppen in Reihenfolge und mit Namen wie im Menü der Funke ----------
  function grenzenGruppen() {
    const b = beschreibung()
    const box = $('grenzenGruppen')
    // offene Gruppen merken (beim Neuzeichnen nach einer Änderung bleibt alles, wie es war)
    const offen = st.gruppenOffen || new Set(['grenzen'])
    box.querySelectorAll('details').forEach((d) => { if (d.open) offen.add(d.dataset.g); else offen.delete(d.dataset.g) })
    st.gruppenOffen = offen
    // Grenzwerte und Werte-Tabelle zuerst zurück an ihren Platz, sonst gingen sie mit den alten Gruppen verloren
    for (const id of ['grenzenTeil', 'werteTeil']) $('unterGrenzen').appendChild($(id))
    box.textContent = ''
    const zeilen = [...$('tabEinstellungen').querySelectorAll('tr[data-s]')]
    const gruppeVonEinst = new Map((b.einstellungen || []).map((e) => [e.s, e.gruppe ? name(e.gruppe) : '']))
    const schluessel = new Map((b.einstellungen || []).map((e) => [e.s, e.gruppe ? (e.gruppe.de || name(e.gruppe)) : '']))
    const l = window.LINIE && LINIE.LUAS[st.m.lua]
    const reihe = l && l.menue ? [...l.menue] : ['grenzen']
    for (const e of b.einstellungen || []) { const k = schluessel.get(e.s) || ''; if (!reihe.includes(k)) reihe.push(k) }
    const gruppe = (k, titel, inhalt, nurErweitert) => {
      const d = el('details', { 'data-g': k, class: nurErweitert ? 'nur-erweitert' : '' }, [el('summary', { text: titel })])
      d.open = offen.has(k)
      for (const x of [].concat(inhalt)) d.appendChild(x)
      box.appendChild(d)
    }
    for (const k of reihe) {
      if (k === 'grenzen') { $('grenzenTeil').classList.add('eingebaut'); gruppe('grenzen', text('grenzenGruppe'), $('grenzenTeil')); continue }
      const tr = zeilen.filter((z) => (schluessel.get(z.dataset.s) || '') === k)
      if (!tr.length) continue
      const titel = k ? gruppeVonEinst.get(tr[0].dataset.s) : text('weitereEinstellungen')
      gruppe('e:' + k, titel, el('table', { class: 'tabelle' }, tr))
    }
    // Faktor, Versatz und Stellen nur bei «Erweitert» (Entscheid 4 A)
    $('werteTeil').classList.add('eingebaut')
    gruppe('werte', text('werteGruppe'), $('werteTeil'), true)
  }
  window.grenzenGruppen = grenzenGruppen

  // ---------- Start ----------
  window.addEventListener('spracheGewechselt', () => { erweitertZeigen(); pilleZeigen(); schritteAnzeigen(); if (st.schritt === 2) galerieZeigen() })
  setTimeout(() => {
    erweitertZeigen(); pilleZeigen(); schritteAnzeigen()
    reiterWechseln('studio')
    modelleAutomatisch()
  }, 300)
})()
