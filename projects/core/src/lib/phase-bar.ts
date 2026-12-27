import { cutText } from './text'
import { BAR_MIN, GRID, PHASE_FILL, PHASE_MAX, TOP_MAX, barAreas, barSpan, boxOf, firstRow, isFlightPage, listArea, overlaps, phaseLetters, screenLayout, screenOf, type BarId } from './screen'
import { equipmentQuestions, equipmentValue, withEquipment } from './catalog'
import { colorsOf } from './colors'
import { headerOf } from './header'
import { SIM_PHASES } from './simulate'
import type { RadioModel } from './ports'
import type { Area, FlightPhase, Language, LocalText, Page, PhaseBar, Project, Screen, Span, ValueDef } from './types'

/*
 * Die Flugphasenleiste liegt im selben Raster wie die Kacheln, auf allen Seiten gleich. Ist an der gewünschten Stelle
 * kein Platz, werden Zeilen eingeschoben: Alles darüber rückt nach oben (negative Zeilen), nichts geht verloren.
 */
/** Gehört die Seite allein der Flugliste, füllt sie den ganzen Platz */
export function fillList(page: Page, screen: Screen): Page {
  if (!isFlightPage(page)) return page
  const t = page.tiles[0], a = listArea(screen); return t.x === a.x && t.y === a.y && t.h === a.h ? page : { ...page, tiles: [{ ...t, ...a }] }
}
const between = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(n)))
/** Alles, was im Weg stehen kann. Die Flugliste hat ihre eigene Seite und passt sich den Leisten an. */
const tilesOf = (p: Project) => p.pages.flatMap((s) => (isFlightPage(s) ? [] : s.tiles))
function withScreen(p: Project, change: { readonly top?: number; readonly phase?: PhaseBar | null; readonly alarmSpan?: Span | null }): Project {
  const s = screenOf(p), top = change.top ?? s.top ?? 0, phase = change.phase === undefined ? s.phase : change.phase, alarm = change.alarmSpan === undefined ? s.alarmSpan : change.alarmSpan
  const screen: Screen = { size: s.size, ...(alarm && alarm.w < GRID.columns ? { alarmSpan: alarm } : {}), ...(phase ? { phase } : {}), ...(top ? { top } : {}) }
  return { ...p, screen, pages: p.pages.map((x) => fillList(x, screen)) }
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
  const s = screenOf(p), pages = p.pages.map((x) => fillList(x, s)); return pages.some((x, i) => x !== p.pages[i]) ? { ...p, pages } : p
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
  // Ragt eine Kachel neben ihr über die Unterkante, kommen die Zeilen weiter oben dazu
  const tiles = withScreen(project, { phase: null })
  for (let r = end; r >= old.y; r--) { const open = openRows(tiles, r, h - old.h); if (open) return withScreen(open, { phase: { ...old, y: end - h, h } }) }
  return project
}
/** Einsetzen: über die ganze Breite unter der Alarmleiste. Entfernen: die Kacheln bekommen den Platz zurück. */
export function showPhase(project: Project, on: boolean): Project {
  const s = screenOf(project); if (!!s.phase === on) return project
  if (!on) return closeRows(withScreen(project, { phase: null }), s.phase)
  // Mit weniger Höhe, falls die zusätzlichen Zeilen ausgehen
  for (let h = 2; h > 0; h--) { const p = insertNear(project, { x: 0, w: GRID.columns, y: 0, h }, screenLayout(s).area.y); if (p) return p }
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
/** Kacheln durch eine Vorlage ersetzen. Es entsteht genau das Bild der Vorschau: Alarmleiste ganz, Flugphasenleiste aus. */
export function replaceTiles(project: Project, change: (p: Project) => Project): Project {
  return closeRows(setBarSpan(closeRows(change(showPhase(project, false))), 'alarm', { x: 0, w: GRID.columns }))
}

export const PHASES_MAX = 20, PHASE_NAME = 24
/** Flugphasen mit ihren Farben; ohne eigene Liste die Beispiele */
export function phasesOf(project: Partial<Pick<Project, 'phases'>> | null | undefined, language: Language): readonly FlightPhase[] { return project?.phases ?? SIM_PHASES.map((p) => ({ name: p[language] })) }
/** Weitere Ansagen nach Themen. Ihre Nummern laufen ab 9 weiter wie PHASEN in alarm.lua: nur ganz hinten anfügen, sonst ändern sich gespeicherte Projekte. */
const VOICE_GROUPS: readonly { readonly name: LocalText; readonly voices: readonly LocalText[] }[] = [
  { name: { de: 'Start und Landung', en: 'Launch and landing' }, voices: [{ de: 'Durchstarten', en: 'Go around' }, { de: 'Handstart', en: 'Hand launch' }, { de: 'Windenstart', en: 'Winch launch' }, { de: 'Gummistart', en: 'Bungee launch' }, { de: 'Katapultstart', en: 'Catapult launch' }, { de: 'Schleppflug', en: 'Aerotow' }, { de: 'Landeanflug', en: 'Approach' }, { de: 'Rollen am Boden', en: 'Taxi' }, { de: 'Fahrwerk', en: 'Landing gear' }] },
  { name: { de: 'Klappen und Bremsen', en: 'Flaps and brakes' }, voices: [{ de: 'Butterfly', en: 'Butterfly' }, { de: 'Bremsen', en: 'Brakes' }, { de: 'Klappen', en: 'Flaps' }, { de: 'Startklappen', en: 'Takeoff flaps' }, { de: 'Landeklappen', en: 'Landing flaps' }, { de: 'Wölbklappen', en: 'Camber' }, { de: 'Reflex', en: 'Reflex' }] },
  { name: { de: 'Segelflug', en: 'Gliding' }, voices: [{ de: 'Steigen', en: 'Climb' }, { de: 'Sinken', en: 'Descent' }, { de: 'Gleiten', en: 'Glide' }, { de: 'Segeln', en: 'Soaring' }, { de: 'Kreisen', en: 'Circling' }, { de: 'Thermik links', en: 'Thermal left' }, { de: 'Thermik rechts', en: 'Thermal right' }, { de: 'Suche', en: 'Search' }, { de: 'Hangflug', en: 'Slope soaring' }, { de: 'Ping', en: 'Ping' }, { de: 'Wind', en: 'Wind' }, { de: 'Langsamflug', en: 'Slow flight' }, { de: 'Sparflug', en: 'Economy' }, { de: 'Wettbewerb', en: 'Competition' }] },
  { name: { de: 'Motorflug', en: 'Powered flight' }, voices: [{ de: 'Motor', en: 'Motor' }, { de: 'Motor aus', en: 'Motor off' }, { de: 'Vollgas', en: 'Full throttle' }, { de: 'Nachbrenner', en: 'Afterburner' }, { de: 'Rennen', en: 'Race' }, { de: 'Rundflug', en: 'Circuit' }, { de: 'Sport', en: 'Sport' }, { de: 'Scale', en: 'Scale' }, { de: 'Schulung', en: 'Training' }, { de: 'Trimmflug', en: 'Trim flight' }, { de: 'Testflug', en: 'Test flight' }] },
  { name: { de: 'Kunstflug', en: 'Aerobatics' }, voices: [{ de: 'Kunstflug', en: 'Aerobatics' }, { de: '3D', en: '3D' }, { de: 'Messerflug', en: 'Knife edge' }, { de: 'Rückenflug', en: 'Inverted' }, { de: 'Torque', en: 'Torque roll' }, { de: 'Snap', en: 'Snap' }] },
  { name: { de: 'Heli und Multicopter', en: 'Heli and multicopter' }, voices: [{ de: 'Schwebeflug', en: 'Hover' }, { de: 'Autorotation', en: 'Autorotation' }, { de: 'Gas halten', en: 'Throttle hold' }, { de: 'Drehzahl 1', en: 'Idle up 1' }, { de: 'Drehzahl 2', en: 'Idle up 2' }, { de: 'Drehzahl 3', en: 'Idle up 3' }, { de: 'Stabilisiert', en: 'Stabilized' }, { de: 'Horizont', en: 'Horizon' }, { de: 'Winkel', en: 'Angle' }, { de: 'Manuell', en: 'Manual' }, { de: 'Automatik', en: 'Automatic' }, { de: 'Position halten', en: 'Position hold' }, { de: 'Höhe halten', en: 'Altitude hold' }, { de: 'Heimkehr', en: 'Return to home' }, { de: 'Übergang', en: 'Transition' }, { de: 'Notfall', en: 'Emergency' }] },
]
/** Feste Ansagen der Flugphasen in der Reihenfolge ihrer Nummern (0 = nach dem Namen), dazu «aus» */
export const PHASE_VOICES: readonly LocalText[] = [{ de: 'automatisch', en: 'automatic' }, { de: 'Start', en: 'Launch' }, { de: 'Zoom', en: 'Zoom' }, { de: 'Speed', en: 'Speed' }, { de: 'Thermik', en: 'Thermal' }, { de: 'Strecke', en: 'Cruise' }, { de: 'Landung', en: 'Landing' }, { de: 'Normal', en: 'Normal' }, { de: 'aus', en: 'off' }, ...VOICE_GROUPS.flatMap((g) => g.voices)]
/** Die Ansagen für die Auswahl: zuerst die ersten neun, dann nach Themen, je mit ihrer Nummer */
export const PHASE_VOICE_CHOICES: readonly { readonly name?: LocalText; readonly voices: readonly { readonly id: number; readonly name: LocalText }[] }[] = (() => {
  let id = PHASE_VOICES.length - VOICE_GROUPS.reduce((n, g) => n + g.voices.length, 0)
  return [{ voices: PHASE_VOICES.slice(0, id).map((name, i) => ({ id: i, name })) }, ...VOICE_GROUPS.map((g) => ({ name: g.name, voices: g.voices.map((name) => ({ id: id++, name })) }))]
})()
/** Sagt das Lua die Flugphasen an? */
export function phasesSpoken(project: Pick<Project, 'models' | 'equipment'> | null | undefined): boolean { const q = project && equipmentQuestions(project).find((x) => x.id === 'phaseCall'); return !!q && equipmentValue(q, project!.equipment['phaseCall']) === 'yes' }
/** Wert, wie ihn dieses Projekt zeigt: eigene Flugphasen, Akku und Tank nach der Ausrüstung */
export function forProject(value: ValueDef, project: Partial<Project> | null | undefined): ValueDef { return withEquipment(withPhases(value, project), project) }
/** Die Flugphase zeigt als Kachel die Phasen des Projekts in ihren Farben, wie die Leiste */
export function withPhases(value: ValueDef, project: Partial<Pick<Project, 'phases' | 'colors'>> | null | undefined): ValueDef {
  if (value.id !== 'flightPhase') return value
  const de = phasesOf(project, 'de'), en = phasesOf(project, 'en'), ok = colorsOf(project).ok
  return { ...value, sample: Math.min(value.sample, de.length), states: de.map((p, i) => ({ value: i + 1, name: { de: p.name, en: en[i].name }, color: p.color ?? ok })) }
}
const phaseKey = (s: string) => s.trim().toLowerCase()
const sameNames = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((x, i) => phaseKey(x) === phaseKey(b[i]))
export function setPhases(project: Project, phases: readonly FlightPhase[]): Project {
  const { phasesFromRadio: _, ...rest } = project, keeps = project.phasesFromRadio && sameNames((project.phases ?? []).map((p) => p.name), phases.map((p) => p.name))
  return { ...rest, phases: phases.slice(0, PHASES_MAX), ...(keeps ? { phasesFromRadio: true } : {}) }
}
/** null-sichere Prüfung der gespeicherten Liste; ohne brauchbaren Eintrag gelten wieder die Beispiele */
export function readPhases(data: unknown): FlightPhase[] | undefined {
  const list = (Array.isArray(data) ? data : []).filter((p) => p && typeof p.name === 'string').slice(0, PHASES_MAX).map((p): FlightPhase => ({ name: cutText(p.name, PHASE_NAME), ...(typeof p.color === 'string' && /^#[0-9a-f]{6}$/.test(p.color) ? { color: p.color } : {}), ...(Number.isInteger(p.voice) && p.voice > 0 && p.voice < PHASE_VOICES.length ? { voice: p.voice } : {}) }))
  return list.length ? list : undefined
}

/** Namen, wie sie hier stehen können: ohne Doppelte, nicht zu lang, nicht zu viele */
function tidyNames(names: readonly string[]): readonly string[] {
  const out: string[] = []
  for (const n of names) { const name = cutText(n.trim(), PHASE_NAME); if (name && out.length < PHASES_MAX && !out.some((x) => phaseKey(x) === phaseKey(name))) out.push(name) }
  return out
}
/** Namen der Flugphasen von der Funke übernehmen. Farbe und Ansage bleiben bei jenen, die es hier schon gibt, auch wenn sie nur umbenannt sind. */
export function takePhases(project: Project, names: readonly string[], language: Language): Project {
  const list = tidyNames(names), old = phasesOf(project, language), known = new Map(old.map((p) => [phaseKey(p.name), p])); if (!list.length) return project
  // Umbenannt: gleich viele Phasen, und an dieser Stelle fehlt der alte Name jetzt überall
  const renamed = (i: number) => (project.phases && old.length === list.length && !list.some((n) => phaseKey(n) === phaseKey(old[i].name)) ? old[i] : undefined)
  return { ...setPhases(project, list.map((name, i) => ({ ...(known.get(phaseKey(name)) ?? renamed(i)), name }))), phasesFromRadio: true }
}
/** Zeigt dieses Projekt irgendwo die Flugphase? Der Wurfgleiter braucht ihre Namen auch für die Ansage. */
export function usesPhases(project: Project): boolean { return !!screenOf(project).phase || headerOf(project).some((f) => f?.source === 'flightPhase') || project.pages.some((s) => s.tiles.some((t) => t.value === 'flightPhase')) || (project.models.includes('dlg') && phasesSpoken(project)) }
/** «take»: von selbst übernehmen; «differs»: eigene Liste, die Funke hat andere Namen; «choose»: unklar, welches Modell gemeint ist */
export interface PhaseMatch { readonly state: 'same' | 'take' | 'differs' | 'choose' | 'none'; readonly names: readonly string[]; readonly models: readonly string[] }
/**
 * Passende Flugphasen auf der Funke. Es zählen die Modelle, die dieses Layout zeigen; bei mehreren gelten alle ihre Phasen.
 * Zeigt es noch keins, wählt der User. Nur wo noch gar keine Namen stehen, gilt das einzige Modell von selbst.
 */
export function matchPhases(project: Project, layout: string, models: readonly RadioModel[]): PhaseMatch {
  const own = models.filter((m) => m.layout === layout), only = models.length === 1 ? models : [], from = own.length ? own : only
  if (!from.length) return { state: models.length ? 'choose' : 'none', names: [], models: [] }
  const names = tidyNames(from.flatMap((m) => m.phases)), match = { names, models: from.map((m) => m.name) }
  if (!names.length) return { ...match, state: 'none' }
  if (project.phases && sameNames(names, project.phases.map((p) => p.name))) return { ...match, state: 'same' }
  if (!own.length && project.phases) return { state: 'choose', names: [], models: [] }
  return { ...match, state: !project.phases || project.phasesFromRadio ? 'take' : 'differs' }
}
