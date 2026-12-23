import { BAR_MIN, GRID, PHASE_FILL, PHASE_MAX, TOP_MAX, barAreas, barSpan, boxOf, firstRow, overlaps, phaseLetters, rowAt, screenLayout, screenOf, type BarId } from './screen'
import { SIM_PHASES } from './simulate'
import type { Area, FlightPhase, Language, LastBar, PhaseBar, Project, Screen, Span } from './types'

/*
 * Die Flugphasenleiste liegt im selben Raster wie die Kacheln, auf allen Seiten gleich. Ist an der gewünschten Stelle
 * kein Platz, werden Zeilen eingeschoben: Alles darüber rückt nach oben (negative Zeilen), nichts geht verloren.
 */
const between = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n)))
const tilesOf = (p: Project) => p.pages.flatMap((s) => s.tiles)
function withScreen(p: Project, change: { readonly top?: number; readonly phase?: PhaseBar | null; readonly alarmSpan?: Span | null }): Project {
  const s = screenOf(p), top = change.top ?? s.top ?? 0, phase = change.phase === undefined ? s.phase : change.phase, alarm = change.alarmSpan === undefined ? s.alarmSpan : change.alarmSpan
  const screen: Screen = { size: s.size, ...(alarm && alarm.w < GRID.columns ? { alarmSpan: alarm } : {}), ...(phase ? { phase } : {}), ...(top ? { top } : {}), ...(!phase && s.last ? { last: s.last } : {}) }
  return { ...p, screen }
}
/** Zeilen einschieben (n > 0) oder entfernen (n < 0): alles oberhalb von r rückt mit */
function shift(p: Project, r: number, n: number): Project {
  const up = <T extends Area>(a: T): T => (a.y < r ? { ...a, y: a.y - n } : a), s = screenOf(p)
  return withScreen({ ...p, pages: p.pages.map((x) => ({ ...x, tiles: x.tiles.map(up) })) }, { top: (s.top ?? 0) + n, ...(s.phase ? { phase: up(s.phase) } : {}) })
}
const crossed = (p: Project, r: number) => [...tilesOf(p), ...(screenOf(p).phase ? [screenOf(p).phase!] : [])].some((a) => a.y < r && a.y + a.h > r)
function openRows(p: Project, r: number, n: number): Project | null { return (screenOf(p).top ?? 0) + n > TOP_MAX || crossed(p, r) ? null : shift(p, r, n) }
/** Leere Zeilen schliessen: die zusätzlichen oben und jene, welche die Leiste bis jetzt belegt hat */
export function closeRows(p: Project, was?: Area): Project {
  let r = GRID.rows - 1, closed = 0
  while (r > firstRow(screenOf(p))) {
    const old = r - closed, s = screenOf(p), empty = [...tilesOf(p), ...(s.phase ? [s.phase] : [])].every((a) => a.y > r || a.y + a.h <= r)
    if (empty && (s.top ?? 0) > 0 && (old < 0 || (was && old >= was.y && old < was.y + was.h))) { p = shift(p, r, -1); closed++ } else r--
  }
  return p
}
const freeFor = (p: Project, a: Area) => { const s = screenOf(p); return a.y >= firstRow(s) && a.y + a.h <= GRID.rows && !overlaps(a, barAreas(s)[0]) && !tilesOf(p).some((t) => overlaps(t, a)) }
/** Leiste so nah wie möglich an dieser Höhe (Pixel) einschieben */
function insertNear(base: Project, phase: PhaseBar, y: number): Project | null {
  let best: Project | null = null, off = Infinity
  for (let r = firstRow(screenOf(base)) + 1; r <= GRID.rows; r++) {
    const open = openRows(base, r, phase.h), next = open && withScreen(open, { phase: { ...phase, y: r - phase.h } }); if (!next) continue
    const d = Math.abs(boxOf(screenLayout(screenOf(next)), screenOf(next).phase!).y - y); if (d < off) { best = next; off = d }
  }
  return best
}
/** Flugphasenleiste an diese Stelle setzen. Auf besetzten Feldern machen die Kacheln Platz. */
export function placePhase(project: Project, to: Area): Project {
  const s = screenOf(project), old = s.phase; if (!old) return project
  const w = between(to.w, BAR_MIN, GRID.columns), h = between(to.h, 1, PHASE_MAX), next: PhaseBar = { ...old, w, h, x: between(to.x, 0, GRID.columns - w), y: between(to.y, firstRow(s), GRID.rows - h) }
  if (next.x === old.x && next.y === old.y && next.w === old.w && next.h === old.h) return project
  if (freeFor(project, next)) return closeRows(withScreen(project, { phase: next }), old)
  const placed = insertNear(closeRows(withScreen(project, { phase: null }), old), next, boxOf(screenLayout(s), next).y)
  return !placed ? project : next.y === firstRow(s) ? beside(placed) : placed
}
/** Um einen Platz nach oben (-1) oder unten (1): eine Zeile weit, über Kacheln hinweg bis zur nächsten Lücke */
export function movePhase(project: Project, way: number): Project {
  const s = screenOf(project), old = s.phase; if (!old) return project
  const y = (p: Project) => { const q = screenOf(p); return boxOf(screenLayout(q), q.phase!).y }, now = y(project)
  for (let n = 1; n <= GRID.rows + TOP_MAX; n++) { const p = placePhase(project, { ...old, y: old.y + way * n }); if (p !== project && (y(p) - now) * way > 1) return p }
  return project
}
/** Höhe in Zeilen. Beim Wachsen nimmt sie freien Platz, sonst rückt alles darüber nach oben. */
export function setPhaseHeight(project: Project, rows: number): Project {
  const old = screenOf(project).phase, h = between(rows, 1, PHASE_MAX); if (!old || h === old.h) return project
  const end = old.y + old.h, beside = old.y === firstRow(screenOf(project))
  if (h < old.h) return closeRows(withScreen(project, { phase: { ...old, h, y: beside || old.y >= 0 ? old.y : end - h } }), old)
  for (const y of [old.y, end - h]) if (freeFor(project, { ...old, y, h })) return withScreen(project, { phase: { ...old, y, h } })
  const open = openRows(project, end, h - old.h); return open ? withScreen(open, { phase: { ...old, y: end - h, h } }) : project
}
/** Einschalten: wo und wie sie zuletzt war, sonst über die ganze Breite unter der Alarmleiste. Ausschalten: die Kacheln bekommen den Platz zurück. */
export function showPhase(project: Project, on: boolean): Project {
  const s = screenOf(project); if (!!s.phase === on) return project
  if (!on) { const { x, w, h, text } = s.phase!, l = screenLayout(s), p = closeRows(withScreen(project, { phase: null }), s.phase); return { ...p, screen: { ...screenOf(p), last: { x, w, h, at: Math.min(1, boxOf(l, s.phase!).y / l.h), ...((screenOf(p).top ?? 0) === (s.top ?? 0) ? { free: true } : {}), ...(text ? { text } : {}) } } } }
  const l = screenLayout(s), { at, free, ...old }: LastBar = s.last ?? { x: 0, w: GRID.columns, h: 2, at: l.area.y / l.h }
  // Lag sie auf freiem Platz und ist er noch frei, muss nichts rücken
  const there: PhaseBar = { ...old, y: Math.min(rowAt(l, at * l.h), GRID.rows - old.h) }
  if (free && freeFor(project, there)) return withScreen(project, { phase: there })
  // Mit weniger Höhe, falls die zusätzlichen Zeilen ausgehen
  for (let h = old.h; h > 0; h--) { const p = insertNear(project, { ...old, y: 0, h }, at * l.h); if (p) return beside(p) }
  return project
}
/** Schriftgrösse der Phase; ist die Leiste dafür zu niedrig, wächst sie mit */
export function setPhaseText(project: Project, text: number): Project {
  const s = screenOf(project), p = s.phase; if (!p) return project
  const { text: _, ...rest } = p; let next = withScreen(project, { phase: text === 1 ? rest : { ...rest, text } })
  const low = (q: Project) => { const l = screenLayout(screenOf(q)); return l.phase!.h * PHASE_FILL < phaseLetters(l) * text - 0.5 }
  while (low(next)) { const higher = setPhaseHeight(next, screenOf(next).phase!.h + 1); if (higher === next) break; next = higher }
  return next
}
/** Breite und Lage einer Leiste. Die Alarmleiste bleibt in der obersten Zeile. */
export function setBarSpan(project: Project, bar: BarId, span: Span): Project {
  const w = between(span.w, BAR_MIN, GRID.columns), x = between(span.x, 0, GRID.columns - w), s = screenOf(project), was = barSpan(s, bar)
  if (was.x === x && was.w === w) return project
  if (bar === 'phase') return s.phase ? beside(placePhase(project, { ...s.phase, x, w })) : project
  const next = withScreen(project, { alarmSpan: { x, w } }), alarm = barAreas(screenOf(next))[0], hit = [...tilesOf(project), ...(s.phase ? [s.phase] : [])].some((a) => overlaps(a, alarm))
  // Steht dort schon etwas, bekommt die Alarmleiste eine eigene Zeile darüber
  return !hit ? beside(next) : (s.top ?? 0) < TOP_MAX ? closeRows(withScreen(next, { top: (s.top ?? 0) + 1 })) : project
}
/** Steht die Flugphasenleiste direkt darunter und ist neben der Alarmleiste Platz, teilen sie sich die oberste Zeile */
function beside(p: Project): Project { const s = screenOf(p), a = s.phase, up = a && { ...a, y: a.y - 1 }; return up && up.y === firstRow(s) && freeFor(p, up) ? closeRows(withScreen(p, { phase: up }), a) : p }
/** Kacheln einer Seite durch eine Vorlage ersetzen; die Flugphasenleiste kommt nach oben zur Alarmleiste, nicht mitten hinein */
export function replaceTiles(project: Project, change: (p: Project) => Project): Project {
  const s = screenOf(project), old = s.phase; if (!old) return closeRows(change(project))
  const base = closeRows(change(closeRows(withScreen(project, { phase: null }), old))), y = screenLayout(s).area.y
  for (let h = old.h; h > 0; h--) { const p = insertNear(base, { ...old, h }, y); if (p) return beside(p) }
  return base
}

export const PHASES_MAX = 20, PHASE_NAME = 24
/** Flugphasen mit ihren Farben; ohne eigene Liste die Beispiele */
export function phasesOf(project: Pick<Project, 'phases'> | null | undefined, language: Language): readonly FlightPhase[] { return project?.phases ?? SIM_PHASES.map((p) => ({ name: p[language] })) }
export function setPhases(project: Project, phases: readonly FlightPhase[]): Project { return { ...project, phases: phases.slice(0, PHASES_MAX) } }
/** null-sichere Prüfung der gespeicherten Liste; ohne brauchbaren Eintrag gelten wieder die Beispiele */
export function readPhases(data: unknown): FlightPhase[] | undefined {
  const list = (Array.isArray(data) ? data : []).filter((p) => p && typeof p.name === 'string').slice(0, PHASES_MAX).map((p): FlightPhase => ({ name: p.name.slice(0, PHASE_NAME), ...(typeof p.color === 'string' && /^#[0-9a-f]{6}$/.test(p.color) ? { color: p.color } : {}) }))
  return list.length ? list : undefined
}
