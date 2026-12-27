import { footStats, limitAt, limitsOf, linkRows, partsOf, rowHidden, templateById, templateTiles, valueDef, viewsFor, varies, isPlainButton, withEquipment, isSailplane, needsMotor, withAnswer, templateAnswers, SECOND_BATTERY, available } from './catalog'
import { readColors } from './colors'
import { bandHeader, readHeader } from './header'
import { flightCols, readCols } from './flights'
import { readPercent, withPrio, withWait } from './battery'
import { PHOTO_LIMIT, PHOTO_VALUE, readCrop, readPhotos, tidyPhotos } from './photo'
import { closeRows, fillList, readPhases, replaceTiles } from './phase-bar'
import { GRID, barAreas, firstRow, isFlightPage, listArea, overlaps, readScreen, screenLayout, screenOf } from './screen'
import { ALIGNS, cutText } from './text'
import type { AlarmRule, AlarmStep, Align, Area, Crop, FlightCol, LostAlarm, ModelType, Page, Project, ProjectSave, ProjectState, RowLook, Screen, Stat, Tile, TilePart, ViewKind } from './types'

export const MIN_SIZE: Readonly<Record<ViewKind, readonly [number, number]>> = {
  number: [4, 2], ring: [4, 4], bar: [5, 2], column: [4, 4], curve: [6, 3], status: [4, 2], cylinders: [7, 5], battery: [5, 2], segments: [5, 2], cells: [6, 4], tank: [5, 3], link: [6, 3], photo: [2, 2], button: [5, 3], list: [24, 4],
}
/** Ohne Titel reicht weniger Platz */
const MIN_SIZE_PLAIN: Readonly<Record<ViewKind, readonly [number, number]>> = {
  number: [3, 1], ring: [3, 3], bar: [4, 2], column: [3, 4], curve: [6, 2], status: [3, 1], cylinders: [7, 4], battery: [5, 2], segments: [5, 2], cells: [6, 3], tank: [4, 3], link: [6, 3], photo: [2, 2], button: [5, 2], list: [24, 4],
}
/** Vor dem 25.12.2026 durften diese kleiner sein: solche Kacheln bleiben beim Laden erhalten */
const MIN_OLD: Partial<Record<ViewKind, readonly [number, number]>> = { number: [3, 1], column: [3, 3], battery: [4, 2], segments: [4, 2], status: [3, 1], cylinders: [6, 4], button: [5, 2], list: [8, 3] }
/** So breit muss ein Zustand sein, damit sein längster Text in beiden Sprachen ganz dasteht */
const STATE_W: Readonly<Record<string, number>> = { motorState: 5, turbineState: 5, flightPhase: 5, governor: 6, gliderState: 6, engineState: 6, position: 6 }
export type Look = Pick<Tile, 'view' | 'hideTitle' | 'stats'> & Partial<Pick<Tile, 'value' | 'w' | 'h'>>
/** Die Zeile mit Min/Max/Ø braucht den Platz eines Titels, alle drei zusammen mindestens sechs Felder Breite */
export function minSize(t: Look, cell = CELL_H): readonly [number, number] {
  const [w, h] = baseSize(t)
  // Kompakt und mit mehreren Leisten sind die Felder niedriger: dann braucht dieselbe Anzeige mehr Felder
  const need = ['bar', 'column', 'battery', 'segments', 'cells', 'tank', 'link', 'cylinders', 'button', 'list'].includes(t.view) || (t.view === 'status' && t.hideTitle) ? 0.9 : footStats(t).length ? 0.75 : 0.68
  return [w, Math.min(GRID.rows, Math.max(h, Math.ceil((h * CELL_H * need) / cell)))]
}
const CELL_H = 33
const cellOf = (p: Pick<Project, 'screen'>) => screenLayout(screenOf(p)).cell.h
/** Höhe eines Felds im gewählten Fenster */
export const startCell = cellOf
/** Fenster ändern. Die Kacheln bleiben, wo sie sind, nur ihre Höhe in Pixeln ändert sich. */
export function setScreen(project: Project, change: Pick<Screen, 'size'>): Project { return { ...project, screen: { ...screenOf(project), ...change } } }
/** Kacheln, die im gewählten Fenster zu niedrig sind, um gut lesbar zu sein */
export function tooSmall(project: Project, page: Page): readonly Tile[] { const c = cellOf(project); return page.tiles.filter((t) => { const [w, h] = minSize(t, c); return t.w < w || t.h < h }) }
function baseSize(t: Look): readonly [number, number] {
  const n = footStats(t).length, [w, h] = oldSize(t, false), plain = t.hideTitle ?? false
  if (t.view === 'status') return [Math.max(w, STATE_W[t.value ?? ''] ?? 4), t.value === 'position' ? (plain ? 2 : 4) : h] // Breite und Länge brauchen zwei Zeilen
  if (!n) return [w, h]
  // Ab zwei Angaben brauchen Min/Max/Ø auf schmalen Displays eine zweite Zeile. Reicht es auf den kleinsten trotzdem nicht, meldet es der Simulator.
  if (t.view === 'cells' || t.view === 'cylinders') return [Math.max(w, [7, 10, 12][n - 1]), h]
  if (t.view === 'column') return [Math.max(4, w), n > 1 ? 6 : h]
  return [w, n < 2 ? h : t.view === 'ring' ? Math.max(5, h) : ['number', 'bar', 'battery', 'segments'].includes(t.view) ? 3 : h]
}
/** Mindestgrösse bis zum 25.12.2026 (`kept`), zugleich die Grundlage der heutigen */
function oldSize(t: Look, kept: boolean): readonly [number, number] {
  const n = footStats(t).length, now = (t.hideTitle && !n ? MIN_SIZE_PLAIN : MIN_SIZE)[t.view], old = kept ? MIN_OLD[t.view] : undefined, w = Math.min(now[0], old?.[0] ?? now[0]), h = Math.min(now[1], old?.[1] ?? now[1])
  // Balken mit Titel und Fusszeile: drei Zeilen, sonst bleibt für die Zahl nichts übrig
  return [n > 2 && !kept ? Math.max(6, w) : w, !kept && ['number', 'bar', 'battery', 'segments'].includes(t.view) && n && !t.hideTitle ? 3 : h]
}
const VIEWS: readonly ViewKind[] = ['number', 'ring', 'bar', 'column', 'curve', 'status', 'cylinders', 'battery', 'segments', 'cells', 'tank', 'link', 'button', 'list']
export const START_SIZE: Readonly<Record<ViewKind, readonly [number, number]>> = {
  number: [6, 3], ring: [6, 6], bar: [6, 3], column: [6, 6], curve: [12, 6], status: [6, 3], cylinders: [12, 6], battery: [6, 3], segments: [6, 3], cells: [12, 6], tank: [6, 6], link: [12, 4], photo: [6, 6], button: [6, 3], list: [24, 12],
}

let counter = 0
/** Kurze Kennung, eindeutig innerhalb eines Projekts und über Neustarts hinweg */
export function newId(prefix: string): string { return `${prefix}${Date.now().toString(36)}${(counter++).toString(36)}` }

export function newProject(name: string): Project {
  return { schema: 1, id: newId('p'), name, models: [], equipment: {}, template: null, pages: [emptyPage()], alarms: [] }
}
export function emptyPage(): Page { return { id: newId('s'), name: '', tiles: [] } }

/** `first`: oberste Zeile, siehe firstRow */
/** Eine Kachel, die schon kleiner ist als heute erlaubt, darf so bleiben und verschoben werden. `kept`: aus einer Datei gelesen */
export function fits(area: Area, look: Look, cell = CELL_H, first = 0, kept = false): boolean {
  const [a, b] = minSize(look, cell), old = kept ? oldSize(look, true) : [a, b], w = Math.min(a, look.w ?? a, old[0]), h = Math.min(b, look.h ?? b, old[1])
  return [area.x, area.y, area.w, area.h].every(Number.isInteger) && area.x >= 0 && area.y >= first && area.w >= w && area.h >= h && area.x + area.w <= GRID.columns && area.y + area.h <= GRID.rows
}
/** Frei von anderen Kacheln und, mit `screen`, von den Leisten */
export function isFree(page: Page, area: Area, except?: string, screen?: Screen): boolean { return page.tiles.every((t) => t.id === except || !overlaps(t, area)) && !(screen && barAreas(screen).some((b) => overlaps(b, area))) }

const startSize = (look: Look, cell: number): readonly [number, number] => [START_SIZE[look.view][0], Math.max(START_SIZE[look.view][1], minSize(look, cell)[1])]
/** Erster freier Platz in Leserichtung; passt die Startgrösse nicht mehr, wird die Mindestgrösse versucht */
export function findFree(page: Page, view: ViewKind, cell = CELL_H, size?: { readonly w: number; readonly h: number } | null, screen?: Screen): Area | null {
  // Die Flugliste hat eine Seite für sich allein
  if (view === 'list') return page.tiles.length ? null : listArea(screen ?? screenOf(null))
  if (page.tiles.some((t) => t.view === 'list')) return null
  for (const [w, h] of size ? [[size.w, size.h]] : [startSize({ view }, cell), minSize({ view }, cell)]) {
    for (let y = screen ? firstRow(screen) : 0; y + h <= GRID.rows; y++) for (let x = 0; x + w <= GRID.columns; x++) {
      const a = { x, y, w, h }
      if (isFree(page, a, undefined, screen)) return a
    }
  }
  return null
}

const withPage = (p: Project, pageId: string, change: (page: Page) => Page): Project => ({ ...p, pages: p.pages.map((s) => (s.id === pageId ? change(s) : s)) })

export interface AddResult { readonly project: Project; readonly pageId: string; readonly tileId: string }
/** Kachel auf den nächsten freien Platz setzen. Ist die Seite voll, kommt sie auf eine neue Seite direkt danach. */
export function addTile(project: Project, pageId: string, value: string, view: ViewKind, photo?: string): AddResult {
  const page = project.pages.find((s) => s.id === pageId) ?? project.pages[0]
  const cell = cellOf(project), [w, h] = startSize({ value, view }, cell), [mw, mh] = minSize({ value, view }, cell), at = (w: number, h: number) => findFree(page, view, cell, { w, h }, screenOf(project))
  return withTile(project, page.id, { value, view, ...(photo ? { photo } : {}), w, h }, at(w, h) ?? at(mw, mh))
}
/** Kachel an die freie Stelle setzen; ohne Platz auf eine neue Seite direkt nach dieser. Passt sie auch dort nicht, bleibt alles gleich und tileId ist leer. */
export function withTile(project: Project, pageId: string, look: Omit<Tile, 'id' | 'x' | 'y'>, free: Area | null): AddResult {
  if (free) {
    const tile: Tile = { ...look, id: newId('k'), ...free }
    return { project: withPage(project, pageId, (s) => ({ ...s, tiles: [...s.tiles, tile] })), pageId, tileId: tile.id }
  }
  // Eine Flugphasenleiste mitten auf der Seite lässt vielleicht weniger Höhe übrig
  let at: Area | null = null; for (let h = look.h; h >= Math.min(look.h, minSize(look, cellOf(project))[1]) && !at; h--) at = findFree(emptyPage(), look.view, CELL_H, { w: look.w, h }, screenOf(project))
  if (!at) return { project, pageId, tileId: '' }
  const tile: Tile = { ...look, id: newId('k'), ...at }, next: Page = { ...emptyPage(), tiles: [tile] }, i = project.pages.findIndex((s) => s.id === pageId)
  return { project: { ...project, pages: [...project.pages.slice(0, i + 1), next, ...project.pages.slice(i + 1)] }, pageId: next.id, tileId: tile.id }
}
/** Verschieben oder Grösse ändern. Unmögliche Lagen (Rand, Überlappung, zu klein) lassen das Projekt unverändert. */
export function placeTile(project: Project, pageId: string, tileId: string, area: Area): Project {
  const page = project.pages.find((s) => s.id === pageId), tile = page?.tiles.find((t) => t.id === tileId)
  if (!page || !tile || isFlightPage(page) || !fits(area, tile, area.h < tile.h || area.w < tile.w ? cellOf(project) : CELL_H, firstRow(screenOf(project))) || !isFree(page, area, tileId, screenOf(project))) return project
  if (tile.x === area.x && tile.y === area.y && tile.w === area.w && tile.h === area.h) return project
  // Eine schmale Liste aus einem älteren Projekt, auf die ganze Breite gezogen: ab jetzt füllt sie die Seite
  if (tile.view === 'list' && page.tiles.length === 1 && area.w === GRID.columns) return closeRows(withPage(project, pageId, (s) => ({ ...s, tiles: [{ ...tile, ...listArea(screenOf(project)) }] })))
  return closeRows(withPage(project, pageId, (s) => ({ ...s, tiles: s.tiles.map((t) => (t.id === tileId ? { ...t, x: area.x, y: area.y, w: area.w, h: area.h } : t)) })))
}
/** Darstellung wechseln; reicht der Platz nicht, wächst die Kachel nach rechts unten oder das Projekt bleibt gleich */
export function setView(project: Project, pageId: string, tileId: string, view: ViewKind): Project { return restyle(project, pageId, tileId, { view }) }
/** Titel ein- oder ausblenden; beim Einblenden wächst die Kachel, wenn sie dafür zu klein ist */
export function setTitle(project: Project, pageId: string, tileId: string, show: boolean): Project { return restyle(project, pageId, tileId, { hideTitle: !show }) }
/** Der Status hat seine eigenen Farben, beim Empfang wählt man sie je Zeile */
export function hasColor(view: ViewKind): boolean { return !['status', 'link', 'photo', 'list'].includes(view) }
/** Foto ganz zeigen oder die Kachel füllen */
export function setWhole(project: Project, pageId: string, tileId: string, whole: boolean): Project { return decorate(project, pageId, tileId, { whole }) }
/** Bild einer Kachel setzen oder wegnehmen */
export function setTilePhoto(project: Project, pageId: string, tileId: string, photo: string | null): Project {
  // Ohne Bild ist eine Fotokachel leer
  if (photo !== null && !project.photos?.some((x) => x.id === photo)) return project
  return decorate(project, pageId, tileId, photo === null ? { photo: undefined, whole: false, clear: false, crop: undefined } : { photo, ...(tileOf(project, pageId, tileId)?.photo === photo ? {} : { crop: undefined }) })
}
const tileOf = (p: Project, pageId: string, tileId: string) => p.pages.find((s) => s.id === pageId)?.tiles.find((t) => t.id === tileId)
/** Sichtbarer Ausschnitt des Bilds; ohne Angabe wieder die Mitte */
export function setCrop(project: Project, pageId: string, tileId: string, crop: Crop | undefined): Project { return decorate(project, pageId, tileId, { crop }) }
export function setClear(project: Project, pageId: string, tileId: string, clear: boolean): Project { return decorate(project, pageId, tileId, { clear }) }
/** Farbiger Strich am Rand: für eine Kachel oder, mit setMarks, für alle */
/** Titel oder Wert ausrichten; null = wie die Darstellung es vorsieht */
export function setAlign(project: Project, pageId: string, tileId: string, what: 'titleAlign' | 'valueAlign', align: Align | null): Project { return decorate(project, pageId, tileId, { [what]: align ?? undefined }) }
export function setMark(project: Project, pageId: string, tileId: string, show: boolean): Project { return decorate(project, pageId, tileId, { hideMark: !show }) }
export function setMarks(project: Project, show: boolean): Project { const { hideMarks: _, ...rest } = project; return show ? rest : { ...rest, hideMarks: true } }
export const TITLE_MAX = 24
export function setTitleText(project: Project, pageId: string, tileId: string, title: string): Project { return decorate(project, pageId, tileId, { title: title.trim() ? cutText(title, TITLE_MAX) : undefined }) }
/** Angaben ohne Einfluss auf die Grösse. Leere Angaben verschwinden, damit «aus und wieder ein» denselben Stand ergibt. */
function decorate(project: Project, pageId: string, tileId: string, change: Partial<Pick<Tile, 'photo' | 'whole' | 'clear' | 'crop' | 'title' | 'hideMark' | 'titleAlign' | 'valueAlign'>> & { readonly color?: string | null }): Project {
  return withPage(project, pageId, (s) => ({ ...s, tiles: s.tiles.map((t) => {
    if (t.id !== tileId) return t
    const { photo, whole, clear, crop, title, hideMark, titleAlign, valueAlign, color, ...rest } = { ...t, ...change }
    return { ...rest, ...(photo ? { photo } : {}), ...(whole ? { whole } : {}), ...(clear ? { clear } : {}), ...(crop ? { crop } : {}), ...(title ? { title } : {}), ...(hideMark ? { hideMark } : {}), ...(titleAlign ? { titleAlign } : {}), ...(valueAlign ? { valueAlign } : {}), ...(color ? { color } : {}) }
  }) }))
}
export const ROW_NAME = 12
/** Eine Zeile der Empfangsanzeige anpassen; die letzte sichtbare Zeile bleibt */
export function setRow(project: Project, pageId: string, tileId: string, row: string, change: RowLook): Project {
  return withPage(project, pageId, (s) => ({ ...s, tiles: s.tiles.map((t) => {
    const v = valueDef(t.value); if (t.id !== tileId || t.view !== 'link' || !v) return t
    // Sind alle ausgeblendet und darum doch zu sehen, gilt das Ausblenden nicht mehr
    const list = linkRows(v, partsOf(project, t.value, t.view), 'de'), all = list.every((r) => t.rows?.[r.id]?.hide), was = all ? { ...t.rows, ...Object.fromEntries(list.map((r) => [r.id, { ...t.rows![r.id], hide: false }])) } : t.rows
    const next = readRows({ ...was, [row]: { ...was?.[row], ...change } }), { rows: _, ...rest } = t
    if (list.every((r) => next?.[r.id]?.hide)) return t
    return { ...rest, ...(next ? { rows: next } : {}) }
  }) }))
}
/** Teil einer gezeichneten Anzeige weglassen oder wieder zeigen */
export function togglePart(project: Project, pageId: string, tileId: string, part: TilePart): Project {
  return withPage(project, pageId, (s) => ({ ...s, tiles: s.tiles.map((t) => {
    if (t.id !== tileId) return t
    const { off = [], ...rest } = t, next = PARTS.filter((p) => off.includes(p) !== (p === part)); return { ...rest, ...(next.length ? { off: next } : {}) }
  }) }))
}
/** Spalten der Flugliste setzen; ohne Angabe wieder die Vorgabe */
export function setCols(project: Project, pageId: string, tileId: string, cols: readonly FlightCol[]): Project {
  const next = readCols(cols); return withPage(project, pageId, (s) => ({ ...s, tiles: s.tiles.map((t) => { if (t.id !== tileId || t.view !== 'list') return t; const { cols: _, ...rest } = t; return { ...rest, ...(next ? { cols: next } : {}) } }) }))
}
/** Alle Werte, welche die Fluglisten des Projekts festhalten */
export function flightValues(project: Project): readonly string[] { return [...new Set(project.pages.flatMap((s) => s.tiles.flatMap((t) => (t.view === 'list' ? flightCols(project, t.cols).map((c) => c.value) : []))))].filter((id) => valueDef(id)) }
const PARTS: readonly TilePart[] = ['total', 'values', 'diff', 'names', 'amount', 'value']
/** Nur wirkliche Angaben behalten */
function readRows(data: unknown): Tile['rows'] {
  const rows = Object.entries(data && typeof data === 'object' ? (data as Record<string, RowLook | null>) : {}).flatMap(([id, r]): [string, RowLook][] => {
    if (!r || typeof r !== 'object' || (id !== 'main' && !valueDef(id))) return []
    const look: RowLook = { ...(r.hide === true ? { hide: true } : {}), ...(typeof r.name === 'string' && r.name.trim() ? { name: cutText(r.name, ROW_NAME) } : {}), ...(typeof r.color === 'string' && /^#[0-9a-f]{6}$/.test(r.color) ? { color: r.color } : {}), ...(['none', 'rssi', ...STATS].includes(r.side!) ? { side: r.side } : {}) }
    return Object.keys(look).length ? [[id, look]] : []
  })
  return rows.length ? Object.fromEntries(rows) : undefined
}
/** Eigene Farbe einer Kachel; null = wieder die Farbe des ganzen Luas */
export function setTileColor(project: Project, pageId: string, tileId: string, color: string | null): Project {
  const c = color?.toLowerCase() ?? null
  return c === null || /^#[0-9a-f]{6}$/.test(c) ? decorate(project, pageId, tileId, { color: c }) : project
}
export const STATS: readonly Stat[] = ['min', 'max', 'avg']
/** Min/Max/Ø gibt es für alle Messwerte, nicht für Zustände und Zeiten; beim Empfang wählt man es je Zeile */
export function hasStats(value: string, view: ViewKind): boolean { const v = valueDef(value); return !!v && !v.states && !v.time && varies(value) && !['status', 'link', 'button', 'list'].includes(view) }
export function toggleStat(project: Project, pageId: string, tileId: string, stat: Stat): Project {
  const tile = project.pages.find((s) => s.id === pageId)?.tiles.find((t) => t.id === tileId)
  if (!tile || !hasStats(tile.value, tile.view)) return project
  const on = tile.stats ?? []
  return restyle(project, pageId, tileId, { stats: STATS.filter((s) => on.includes(s) !== (s === stat)) })
}
function restyle(project: Project, pageId: string, tileId: string, change: { readonly view?: ViewKind; readonly hideTitle?: boolean; readonly stats?: readonly Stat[] }): Project {
  const page = project.pages.find((s) => s.id === pageId), tile = page?.tiles.find((t) => t.id === tileId)
  if (!page || !tile) return project
  const merged = { ...tile, ...change }
  // Nur wirkliche Angaben behalten, damit «aus und wieder ein» denselben Stand ergibt
  const { hideTitle, stats, ...rest } = merged
  const next: Tile = { ...rest, ...(hideTitle ? { hideTitle } : {}), ...(stats?.length ? { stats } : {}) }
  if (next.view === 'list' && tile.view !== 'list') { // eigene Seite: diese, wenn sonst nichts darauf ist, sonst eine neue gleich danach
    const list: Tile = { ...next, ...listArea(screenOf(project)) }, i = project.pages.indexOf(page), rest = page.tiles.filter((t) => t.id !== tileId)
    return closeRows({ ...project, pages: rest.length ? [...project.pages.slice(0, i), { ...page, tiles: rest }, { ...emptyPage(), tiles: [list] }, ...project.pages.slice(i + 1)] : project.pages.map((s) => (s === page ? { ...s, tiles: [list] } : s)) })
  }
  if (tile.view === 'list' && next.view === 'list') return withPage(project, pageId, (s) => ({ ...s, tiles: s.tiles.map((t) => (t.id === tileId ? next : t)) })) // auch eine schmale aus einem älteren Projekt bleibt, wo sie ist
  if (tile.view === 'list' && next.view !== 'list' && isFlightPage(page)) { const [w, h] = startSize(next, cellOf(project)); return withPage(project, pageId, (s) => ({ ...s, tiles: [{ ...next, x: 0, y: tile.y, w, h: Math.min(h, tile.h) }] })) }
  // Anzeigen mit mehreren Werten bekommen beim Umschalten ihre volle Grösse, wenn daneben Platz ist, sonst die kleinste lesbare
  const min = minSize(next, cellOf(project)), wide = change.view && change.view !== tile.view && ['cells', 'cylinders', 'link'].includes(change.view)
  for (const [w, h] of wide ? [START_SIZE[change.view!], min] : [min]) {
    const nw = Math.max(tile.w, w, min[0]), nh = Math.max(tile.h, h, min[1]), area = { x: Math.min(tile.x, GRID.columns - nw), y: Math.min(tile.y, GRID.rows - nh), w: nw, h: nh }
    if (area.y >= firstRow(screenOf(project)) && isFree(page, area, tileId, screenOf(project))) return withPage(project, pageId, (s) => ({ ...s, tiles: s.tiles.map((t) => (t.id === tileId ? { ...next, ...area } : t)) }))
  }
  // Kein Platz zum Wachsen, die Änderung braucht aber auch keinen: die kleine Kachel bleibt, wie sie ist
  const was = minSize(tile, cellOf(project)); if (min[0] <= was[0] && min[1] <= was[1] && fits(tile, { view: next.view, hideTitle: next.hideTitle, stats: next.stats }, CELL_H, firstRow(screenOf(project)), true)) return withPage(project, pageId, (s) => ({ ...s, tiles: s.tiles.map((t) => (t.id === tileId ? next : t)) }))
  return project
}
export function removeTile(project: Project, pageId: string, tileId: string): Project {
  return closeRows(withPage(project, pageId, (s) => ({ ...s, tiles: s.tiles.filter((t) => t.id !== tileId) })))
}
/** Kacheln, die nicht zu Modellart und Ausrüstung passen, etwa nach einem Wechsel. Empfang, Flugliste und Bilder passen immer. */
const misfit = (p: Project, t: Tile): boolean => { const v = valueDef(t.value); return !!v && !['flights', 'flightTime'].includes(v.id) && (v.receiver || v.models.length > 0) && !available(v.id, p) }
export function misfits(project: Project): Tile[] { return !project.models.length || project.models.includes('free') ? [] : project.pages.flatMap((s) => s.tiles.filter((t) => misfit(project, t))) }
export function removeMisfits(project: Project): Project { return project.pages.reduce((p, s) => s.tiles.reduce((q, t) => (misfit(project, t) ? removeTile(q, s.id, t.id) : q), p), project) }
export function addPage(project: Project): { project: Project; pageId: string } {
  const page = emptyPage()
  return { project: { ...project, pages: [...project.pages, page] }, pageId: page.id }
}
/** Seite löschen; die letzte Seite wird nur geleert */
export function removePage(project: Project, pageId: string): Project {
  const rest = project.pages.filter((s) => s.id !== pageId)
  return closeRows({ ...project, pages: rest.length ? rest : [emptyPage()] })
}

export function toggleModel(project: Project, model: ModelType): Project {
  const on = project.models.includes(model)
  if (model === 'free') return carryAlarms(project, withDrive({ ...project, models: on ? [] : ['free'] }))
  const models = on ? project.models.filter((m) => m !== model) : [...project.models.filter((m) => m !== 'free'), model]
  return carryAlarms(project, withDrive({ ...project, models }))
}
/** Antwort zur Ausrüstung eintragen */
/** Alarm eines Werts wieder wie vorgegeben */
export function resetAlarm(p: Project, id: string): Project { return { ...p, alarms: p.alarms.filter((a) => a.value !== id) } }
export function setEquipment(project: Project, id: string, value: string | number): Project { const header = id === 'band' ? bandHeader(project.header, String(value)) : project.header; return carryAlarms(project, { ...project, ...(header ? { header } : {}), equipment: withAnswer(project.equipment, id, value) }) }
/** Grenzen der Vorgabe zu einem Wert: Zahlen der Warnungen, dann der Alarm */
const factory = (p: Project, id: string): AlarmRule | undefined => alarmRule({ ...p, alarms: [] }, id)
/** Wer bei einem Alarm nur Ton, Farbe oder Vibration umstellt, hat die Zahl nicht gewählt: Sie folgt weiter der Akkuart und der Zellenzahl. */
export function carryAlarms(before: Project, after: Project): Project {
  let moved = false
  const alarms = after.alarms.map((rule) => {
    const a = factory(before, rule.value), b = factory(after, rule.value); if (!a || !b) return rule
    // Mit einer neuen Vorgabe wird festgehalten, was selbst gewählt ist: Später kann dieselbe Zahl auch die Vorgabe sein
    const list = (r: AlarmRule) => JSON.stringify([r.warns.map((s) => s.at), r.alarm?.at]); if (list(a) === list(b)) return rule
    const mark = (s: AlarmStep, known: boolean): AlarmStep => (s.own || known ? s : { ...s, own: true })
    const to = new Map<number, number>()
    a.warns.forEach((s, i) => { const x = b.warns[i]; if (x && x.at !== s.at) to.set(s.at, x.at) })
    const top = a.alarm && b.alarm && a.alarm.at !== b.alarm.at ? [a.alarm.at, b.alarm.at] : null
    const warns = rule.warns.map((s) => (!s.own && to.has(s.at) ? { ...s, at: to.get(s.at)! } : mark(s, a.warns.some((x) => x.at === s.at)))), alarm = rule.alarm && (!rule.alarm.own && top && rule.alarm.at === top[0] ? { ...rule.alarm, at: top[1] } : mark(rule.alarm, rule.alarm.at === a.alarm?.at))
    if (alarm === rule.alarm && warns.every((s, i) => s === rule.warns[i])) return rule
    moved = true; return { ...rule, warns: ordered(warns, rule.below, rule.value), alarm }
  })
  return moved ? { ...after, alarms } : after
}
/** Hat der Nutzer die Zahlen selbst gewählt? Nur andere Schalter zählen nicht. */
export function ownLimits(project: Project, id: string): boolean {
  const r = project.alarms.find((a) => a.value === id), f = r && factory(project, id); if (!r || !f) return !!r
  return r.below !== f.below || !!r.alarm?.own || r.warns.some((s) => s.own) || r.alarm?.at !== f.alarm?.at || r.warns.length !== f.warns.length || r.warns.some((s, i) => s.at !== f.warns[i].at)
}
/** Segler und Electric zusammen (FES, auch mit Turbine): der Segler hat einen Motor, solange nichts anderes angegeben ist */
export function withDrive(project: Project): Project {
  const both = project.models.includes('glider') && project.models.includes('electric')
  if (both && project.equipment['gliderKind'] === undefined) return { ...project, equipment: { ...project.equipment, gliderKind: '2', gliderKindAuto: 'yes' } }
  if (both || project.equipment['gliderKindAuto'] === undefined) return project
  const { gliderKind: _, gliderKindAuto: __, ...equipment } = project.equipment // ohne Electric wieder offen; eine eigene Antwort bleibt
  return { ...project, equipment }
}
/** Jede Vorlage bringt die Flugliste als eigene Seite am Schluss mit, ausser das Projekt hat schon eine */
function withFlightPage(p: Project): Project {
  if (p.pages.some((s) => s.tiles.some((t) => t.view === 'list'))) return p
  return { ...p, pages: [...p.pages, { ...emptyPage(), tiles: [{ id: newId('k'), value: 'flights', view: 'list', ...listArea(screenOf(p)) }] }] }
}
/** Was die letzte Vorlage zur Ausrüstung eingetragen hat, zurücknehmen; eigene Antworten bleiben, ebenso was Kacheln der weiteren Seiten brauchen */
function withoutTemplate(project: Project): Project {
  return templateAnswers(project.equipment).reduce((p, id) => {
    const { [id]: _, templateAuto: __, ...equipment } = p.equipment, left = templateAnswers(p.equipment).filter((k) => k !== id)
    const next = withDrive({ ...p, equipment: { ...equipment, ...(left.length ? { templateAuto: left.join('+') } : {}) } })
    return p.pages.slice(1).some((s) => s.tiles.some((t) => misfit(next, t) && !misfit(p, t))) ? p : next
  }, project)
}
/** Vorlage auf die erste Seite legen; null = leer starten. Weitere Seiten bleiben. */
export function applyTemplate(before: Project, id: string | null): Project {
  const template = id === null ? undefined : templateById(id)
  if (id !== null && !template) return before
  const project = withoutTemplate(before)
  const tiles: Tile[] = (template ? templateTiles(template, project.equipment) : []).map((t) => ({ id: newId('k'), value: t.value, view: t.view as ViewKind, x: t.x, y: t.y, w: t.w, h: t.h }))
  // Eine Vorlage mit «Aktiver Empfänger» setzt mehrere Empfänger voraus
  const several = tiles.some((t) => ['activeReceiver', 'rxBattery2'].includes(t.value)) && String(project.equipment['receivers'] ?? '1') === '1'
  // Eine Vorlage für den E-Segler setzt einen Motor voraus
  const motor = !!template && needsMotor(template) && isSailplane(project.equipment)
  // Eine Vorlage mit den Werten des zweiten Antriebsakkus setzt zwei Akkus voraus
  const twin = project.models.includes('electric') && String(project.equipment['batteries'] ?? '1') === '1' && tiles.some((t) => SECOND_BATTERY.includes(t.value))
  const next = replaceTiles(project, (p) => ({ ...p, pages: p.pages.map((s, i) => (i === 0 ? { ...s, tiles } : s)) }))
  const set = { ...(several ? { receivers: '2' } : {}), ...(motor ? { gliderKind: '2' } : {}), ...(twin ? { batteries: '2' } : {}) }, auto = [...new Set([...templateAnswers(project.equipment), ...Object.keys(set)])]
  return carryAlarms(before, { ...(template ? withFlightPage(next) : next), ...(auto.length ? { equipment: { ...project.equipment, ...set, templateAuto: auto.join('+') } } : {}), template: id })
}

/** Werte aller Seiten, auch jene innerhalb einer Anzeige (Zelle, VFR je Band), und der selbst belegten Kopfleiste, die eine Grenze haben können, in der Reihenfolge der Seiten */
export function alarmValues(project: Project): string[] {
  const ids = [...project.pages.flatMap((s) => s.tiles.flatMap((t) => [...(isPlainButton(t) || t.view === 'link' && rowHidden(t.rows, partsOf(project, t.value, t.view), 'main') ? [] : [t.value]), ...partsOf(project, t.value, t.view).filter((id) => !(t.view === 'link' && rowHidden(t.rows, partsOf(project, t.value, t.view), id.replace('rssi', 'vfr'))))])), ...(project.header ?? []).flatMap((f) => (f ? [f.source] : []))]
  return [...new Set(ids)].filter((id) => { const v = valueDef(id); return !!v && !!limitsOf(v, project.models) })
}
/** Alarmregel eines Werts: die eigene, sonst die Voreinstellung aus dem heutigen Lua */
export function alarmRule(project: Pick<Project, 'alarms' | 'models'> & Partial<Pick<Project, 'equipment'>>, value: string): AlarmRule | undefined {
  const own = project.alarms.find((a) => a.value === value)
  const v = valueDef(value), l = v && limitsOf(withEquipment(v, project), project.models)
  if (own && l) return { ...own, warns: sorted(own.warns, own.below, value) }
  return l && readRule({ value, ...l })
}
/** Neue Grenze mit der Voreinstellung: alles an, Vibration wie im heutigen Lua */
export function newStep(project: Project, value: string, at: number): AlarmStep { const v = valueDef(value); return { at, show: true, sound: true, speech: true, vibration: !!(v && limitsOf(v, project.models)?.vibration) } }
/** Unter oder über der Grenze warnen; die Zahlen bleiben */
export function setBelow(project: Project, value: string, below: boolean): Project { const r = alarmRule(project, value); return !r || r.below === below ? project : setAlarm(project, { ...r, below }) }
const LOST: LostAlarm = { sound: true, speech: true, vibration: false }
/** Meldung bei Ausfall der Telemetrie; die Alarmleiste zeigt ihn immer */
export function lostAlarm(p: Partial<Pick<Project, 'lost'>> | null | undefined): LostAlarm { return p?.lost ?? LOST }
export function setLost(p: Project, change: Partial<LostAlarm>): Project {
  const { lost: _, ...rest } = p, now = { ...lostAlarm(p), ...change }; return now.sound === LOST.sound && now.speech === LOST.speech && now.vibration === LOST.vibration ? rest : { ...rest, lost: now }
}
/** So viele Warnungen sind je Wert möglich, dazu der Alarm */
export const WARN_MAX = 5
/** Regel eintragen: Warnungen geordnet, je Zahl nur eine */
export function setAlarm(project: Project, rule: AlarmRule): Project {
  return { ...project, alarms: [...project.alarms.filter((a) => a.value !== rule.value), { ...rule, warns: sorted(rule.warns, rule.below, rule.value) }] }
}
function sorted(list: readonly AlarmStep[], below: boolean, value: string): AlarmStep[] { const n = (s: AlarmStep) => limitAt(value, s.at); return ordered(list.filter((s, i) => list.findIndex((x) => n(x) === n(s)) === i), below, value) }
/** Gespeichert bleiben auch zwei gleiche Zahlen: Die Vorgabe kann auf eine eigene fallen und später wieder davon weg */
function ordered(list: readonly AlarmStep[], below: boolean, value: string): AlarmStep[] { const n = (s: AlarmStep) => limitAt(value, s.at); return [...list].sort((a, b) => (below ? n(b) - n(a) : n(a) - n(b))).slice(0, WARN_MAX) }
/** true, wenn eine Warnung erst nach dem Alarm käme (z. B. «unter»: Orange 20, Rot 30) */
export function alarmOrderWrong(rule: AlarmRule): boolean { const n = (s: AlarmStep) => limitAt(rule.value, s.at), a = rule.alarm; return a !== null && rule.warns.some((w) => (rule.below ? n(w) <= n(a) : n(w) >= n(a))) }
/** Regel lesen. Bis 23.12.2026 gab es eine Warnung und einen Alarm als Zahl mit gemeinsamen Schaltern. */
/** Grössere Zahlen kommen nur aus kaputten Dateien */
const NUMBER_MAX = 1e6
export function readRule(data: unknown): AlarmRule {
  const o = data as Record<string, unknown>, num = (x: unknown): x is number => typeof x === 'number' && Math.abs(x) <= NUMBER_MAX, below = !!o['below']
  const step = (x: unknown): AlarmStep[] => {
    if (num(x)) return [{ at: x, show: o['color'] !== false, sound: o['sound'] !== false, speech: o['speech'] !== false, vibration: !!o['vibration'] }]
    const s = x as Partial<AlarmStep> | null; if (!s || typeof s !== 'object' || !num(s.at)) return []
    return [{ at: s.at, show: s.show !== false, ...(typeof s.color === 'string' && /^#[0-9a-f]{6}$/.test(s.color) ? { color: s.color } : {}), sound: s.sound !== false, speech: s.speech !== false, vibration: !!s.vibration, ...(s.own === true ? { own: true } : {}) }]
  }
  return withPrio(withWait({ value: String(o['value']), below, warns: ordered((Array.isArray(o['warns']) ? o['warns'] : [o['warn']]).flatMap(step), below, String(o['value'])), alarm: step(o['alarm'])[0] ?? null }, o['wait']), o['prio'])
}

export const MAX_SAVES = 20
const stateOf = (p: Project): ProjectState => { const { saves: _, photos: __, synced: ___, ...state } = p; return state }
const same = (a: ProjectState, b: ProjectState) => JSON.stringify(a) === JSON.stringify(b)
/** Jetzigen Stand festhalten. Ist er schon der neueste Zwischenstand, bleibt alles gleich. Mehr als 20 werden nicht behalten. */
export function saveState(project: Project, at: number): Project {
  const state = stateOf(project), saves = project.saves ?? []
  if (saves[0] && same(saves[0].state, state)) return project
  return { ...project, saves: [{ id: newId('z'), at, state }, ...saves].slice(0, MAX_SAVES) }
}
/** Zwischenstand zurückholen. Der jetzige Stand wird vorher selbst festgehalten, damit nichts verloren geht. */
export function restoreState(project: Project, saveId: string, at: number): Project {
  const save = project.saves?.find((s) => s.id === saveId)
  if (!save || same(save.state, stateOf(project))) return project
  const known = project.saves!.some((s) => same(s.state, stateOf(project)))
  let saves = known ? project.saves! : saveState(project, at).saves!
  // Der gewählte Stand bleibt in der Liste, auch wenn er der älteste war
  if (!saves.includes(save)) saves = [...saves.slice(0, MAX_SAVES - 1), save]
  return { ...save.state, name: project.name, saves, ...(project.synced ? { synced: project.synced } : {}), ...(project.photos ? { photos: project.photos } : {}) }
}
/** Längster Projektname */
export const NAME_MAX = 40
/** Mehr Seiten nimmt eine fremde Datei nicht mit */
const PAGES_MAX = 1000
/** Kopie als eigenes Projekt, auf der Funke also ein eigenes Layout. Zwischenstände bleiben beim Original. */
export function copyProject(project: Project, name: string, taken: readonly string[] = []): Project {
  const { saves: _, synced: __, ...rest } = project, cut = (end: string) => cutText(name, NAME_MAX - end.length).trimEnd() + end
  let free = cut(''); for (let i = 2; taken.includes(free); i++) free = cut(` ${i}`)
  return tidyPhotos({ ...rest, id: newId('p'), name: free })
}
/** Zusammen haben beide Stände vielleicht mehr Bilder, als die Ablage fasst: dann gehen die ältesten Zwischenstände, nie der neueste */
function shed(p: Project): Project {
  let q = p; const over = (x: Project) => !photosFit(x)
  if (over(q)) q = tidyPhotos(q)
  while (over(q) && (q.saves?.length ?? 0) > 1) q = tidyPhotos({ ...q, saves: q.saves!.slice(0, -1) })
  return q
}
const allPhotos = (a: Project, b: Project) => { const l = [...(a.photos ?? []), ...(b.photos ?? []).filter((x) => !a.photos?.some((y) => y.id === x.id))]; return l.length ? { photos: l } : {} }
/** Stand von der Funke übernehmen. Der Stand vom PC bleibt als Zwischenstand, samt allen Bildern. */
export function replaceProject(old: Project, next: Project, at: number): Project {
  const { saves: _, ...rest } = next
  return shed({ ...rest, id: old.id, saves: saveState(old, at).saves!, ...allPhotos(next, old) })
}
/** Fremden Stand desselben Projekts als Zwischenstand aufheben, bevor er auf der Funke überschrieben wird */
export function keepOther(project: Project, other: Project, at: number): Project {
  const state = { ...stateOf(other), id: project.id }
  if (project.saves?.some((s) => same(s.state, state))) return project
  return shed({ ...project, saves: [{ id: newId('z'), at, state }, ...(project.saves ?? [])].slice(0, MAX_SAVES), ...allPhotos(project, other) })
}
/** Rückgängig: der frühere Inhalt gilt wieder. Zwischenstände und die Kennzahl der Funke gehören nicht dazu, sie bleiben von jetzt. null = die Bilder haben zusammen keinen Platz. */
export function undoTo(now: Project, old: Project): Project | null {
  const p: Project = { ...stateOf(old), id: now.id, ...(now.saves ? { saves: now.saves } : {}), ...(now.synced ? { synced: now.synced } : {}), ...allPhotos(old, now) }
  if (photosFit(p)) return p
  const tidy = tidyPhotos(p); return photosFit(tidy) ? tidy : null
}
export function photosFit(p: Project): boolean { return (p.photos ?? []).reduce((n, f) => n + f.data.length, 0) <= PHOTO_LIMIT.all }
/** Hat sich am Inhalt etwas geändert, nicht nur an den Zwischenständen? */
export function changedContent(a: Project, b: Project): boolean { return !same(stateOf(a), stateOf(b)) }
export function removeSave(project: Project, saveId: string): Project { return { ...project, saves: (project.saves ?? []).filter((s) => s.id !== saveId) } }

/** Projektdatei prüfen und übernehmen. Unbekannte Werte und unmögliche Kacheln fallen weg und werden gezählt. */
export function readProject(data: unknown): { project: Project; dropped: number } | null {
  const o = data as Partial<Project> | null
  if (!o || typeof o !== 'object' || o.schema !== 1 || typeof o.id !== 'string' || typeof o.name !== 'string' || !Array.isArray(o.pages)) return null
  let dropped = 0
  const raw = o.pages.flatMap((s) => (Array.isArray(s?.tiles) ? s.tiles : [])).filter((t) => t && [t.x, t.y, t.w, t.h].every(Number.isInteger))
  const photos = readPhotos(o.photos), screen = readScreen(o.screen, raw), first = firstRow(screen ?? screenOf(null))
  const pages: Page[] = [], ids = new Set<string>()
  // Doppelte Kennungen gibt es nur in fremden Dateien: die zweite Kachel oder Seite bekommt eine neue
  const own = (id: string, prefix: string) => { const x = ids.has(id) ? newId(prefix) : id; ids.add(x); return x }
  for (const s of o.pages) {
    if (!s || typeof s.id !== 'string' || !Array.isArray(s.tiles) || pages.length >= PAGES_MAX) { dropped++; continue }
    let page: Page = { id: own(s.id, 's'), name: typeof s.name === 'string' ? cutText(s.name, NAME_MAX) : '', tiles: [] }
    for (let t of s.tiles) {
      if (t && typeof t.id === 'string') t = { ...t, id: own(t.id, 'k') }
      if (t && t.view === 'photo') {
        if (typeof t.id !== 'string' || !fits(t, { view: 'photo' }, CELL_H, first) || !isFree(page, t, undefined, screenOf({ screen }))) { dropped++; continue }
        const known = photos.some((x) => x.id === t.photo)
        if (t.photo !== undefined && !known) dropped++ // die Kachel bleibt, leer
        page = { ...page, tiles: [...page.tiles, { id: t.id, value: PHOTO_VALUE, view: 'photo', x: t.x, y: t.y, w: t.w, h: t.h, ...(known ? { photo: t.photo! } : {}), ...(t.whole === true ? { whole: true } : {}), ...(known && readCrop(t.crop) ? { crop: readCrop(t.crop)! } : {}) }] }
        continue
      }
      const v = t && valueDef(t.value)
      if (v && t.photo !== undefined && !photos.some((x) => x.id === t.photo)) dropped++ // nur der Hintergrund geht verloren
      const off = v && Array.isArray(t.off) ? PARTS.filter((x) => t.off!.includes(x)) : []
      const stats = v && Array.isArray(t.stats) && !v.states && !v.time && varies(v.id) ? STATS.filter((x) => t.stats!.includes(x)) : []
      // Darstellung, die es für diesen Wert nicht mehr gibt: die Kachel bleibt, mit der ersten passenden
      if (v && VIEWS.includes(t.view) && !viewsFor(v).includes(t.view)) t = { ...t, view: viewsFor(v).find((view) => fits(t, { view, hideTitle: t.hideTitle === true, stats: [] }, CELL_H, first, true)) ?? 'number' }
      if (!v || typeof t.id !== 'string' || !viewsFor(v).includes(t.view) || !fits(t, { view: t.view, hideTitle: t.hideTitle === true, stats }, CELL_H, first, true) || !isFree(page, t, undefined, screenOf({ screen }))) { dropped++; continue }
      page = { ...page, tiles: [...page.tiles, { id: t.id, value: t.value, view: t.view, x: t.x, y: t.y, w: t.w, h: t.h, ...(t.hideTitle === true ? { hideTitle: true } : {}), ...(t.hideMark === true ? { hideMark: true } : {}), ...(ALIGNS.includes(t.titleAlign!) ? { titleAlign: t.titleAlign! } : {}), ...(ALIGNS.includes(t.valueAlign!) ? { valueAlign: t.valueAlign! } : {}), ...(typeof t.title === 'string' && t.title.trim() ? { title: cutText(t.title, TITLE_MAX) } : {}), ...(photos.some((x) => x.id === t.photo) ? { photo: t.photo!, ...(t.whole === true ? { whole: true } : {}), ...(t.clear === true ? { clear: true } : {}) } : {}), ...(stats.length ? { stats } : {}), ...(off.length ? { off } : {}), ...(viewsFor(v).includes('link') && readRows(t.rows) ? { rows: readRows(t.rows) } : {}), ...(typeof t.color === 'string' && /^#[0-9a-f]{6}$/.test(t.color) ? { color: t.color } : {}), ...(v.id === 'flights' && readCols(t.cols) ? { cols: readCols(t.cols)! } : {}) }] }
    }
    pages.push(fillList(page, screenOf({ screen })))
  }
  const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null)
  const known: readonly string[] = ['electric', 'heli', 'jet', 'glider', 'dlg', 'gas', 'free']
  const rules = Array.isArray(o.alarms) ? o.alarms : [], kept = rules.filter((a, i, l) => a && valueDef(a.value) && l.findIndex((b) => b?.value === a.value) === i), alarms = kept.map(readRule)
  // Auch weggefallene Alarme und Stufen zählen, sonst fehlt ein Alarm ohne Hinweis
  const badStep = (x: unknown) => x !== null && x !== undefined && !readRule({ value: '', alarm: x }).alarm
  dropped += rules.length - kept.length + kept.flatMap((a) => [a.warns ?? (a as { warn?: unknown }).warn, a.alarm].flat()).filter(badStep).length
  const models = Array.isArray(o.models) ? o.models : []
  dropped += models.filter((m) => !known.includes(m)).length
  const equipment = Object.fromEntries(Object.entries(o.equipment && typeof o.equipment === 'object' ? o.equipment : {}).filter(([, x]) => (typeof x === 'string' && x.length <= 60) || (num(x) !== null && Math.abs(x as number) <= NUMBER_MAX)))
  // Bis 23.12.2026 gab es nur eine Empfangsfrage «link»
  const { link, ...answers } = equipment
  if (link === '24+900') answers['band'] ??= link
  if (link === 'two') answers['receivers'] ??= '2'
  const colors = readColors(o.colors), phases = readPhases(o.phases), percent = readPercent(o.percent), header = readHeader(o.header)
  if (header) dropped += (o.header as readonly unknown[]).slice(0, header.length).filter((f, i) => f && !header[i]).length
  const saves: ProjectSave[] = []
  for (const s of Array.isArray(o.saves) ? o.saves.slice(0, MAX_SAVES) : []) {
    const r = s && typeof s.id === 'string' && num(s.at) !== null && Math.abs(s.at) < 8.64e15 ? readProject({ ...s.state, photos, saves: undefined }) : null
    if (r) { saves.push({ id: own(s.id, 'z'), at: s.at, state: { ...stateOf(r.project), id: o.id } }); dropped += r.dropped } else dropped++
  }
  return {
    project: withDrive({ schema: 1, id: o.id, name: cutText(o.name, NAME_MAX), models: models.filter((m, i, l) => known.includes(m) && l.indexOf(m) === i), equipment: answers, template: typeof o.template === 'string' && templateById(o.template) ? o.template : null, pages: pages.length ? pages : [emptyPage()], alarms, ...(screen ? { screen } : {}), ...(o.hideMarks === true ? { hideMarks: true } : {}), ...(o.lost && typeof o.lost === 'object' ? { lost: { sound: o.lost.sound === true, speech: o.lost.speech === true, vibration: o.lost.vibration === true } } : {}), ...(phases ? { phases, ...(o.phasesFromRadio === true ? { phasesFromRadio: true } : {}) } : {}), ...(percent ? { percent } : {}), ...(header ? { header } : {}), ...(photos.length ? { photos } : {}), ...(colors ? { colors } : {}), ...(typeof o.synced === 'string' && /^[0-9a-z.]{1,60}$/.test(o.synced) ? { synced: o.synced } : {}), ...(saves.length ? { saves } : {}) }),
    dropped,
  }
}
