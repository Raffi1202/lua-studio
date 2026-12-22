import { limitsOf, templateById, valueDef, viewsFor } from './catalog'
import type { AlarmRule, Area, ModelType, Page, Project, Tile, ViewKind } from './types'

/** Seitenraster: 24 × 12 Felder unter der Kopfleiste. Eine Viertelspalte ist 6 Felder breit. */
export const GRID = { columns: 24, rows: 12 } as const
export const MIN_SIZE: Readonly<Record<ViewKind, readonly [number, number]>> = {
  number: [4, 2], ring: [4, 4], bar: [5, 2], curve: [6, 3], status: [4, 2], cylinders: [6, 6],
}
export const START_SIZE: Readonly<Record<ViewKind, readonly [number, number]>> = {
  number: [6, 3], ring: [6, 6], bar: [6, 3], curve: [12, 6], status: [6, 3], cylinders: [12, 6],
}

let counter = 0
/** Kurze Kennung, eindeutig innerhalb eines Projekts und über Neustarts hinweg */
export function newId(prefix: string): string { return `${prefix}${Date.now().toString(36)}${(counter++).toString(36)}` }

export function newProject(name: string): Project {
  return { schema: 1, id: newId('p'), name, models: [], equipment: {}, template: null, pages: [emptyPage()], alarms: [] }
}
export function emptyPage(): Page { return { id: newId('s'), name: '', tiles: [] } }

export function overlaps(a: Area, b: Area): boolean { return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h }
export function fits(area: Area, view: ViewKind): boolean {
  const [w, h] = MIN_SIZE[view]
  return [area.x, area.y, area.w, area.h].every(Number.isInteger) && area.x >= 0 && area.y >= 0 && area.w >= w && area.h >= h && area.x + area.w <= GRID.columns && area.y + area.h <= GRID.rows
}
export function isFree(page: Page, area: Area, except?: string): boolean { return page.tiles.every((t) => t.id === except || !overlaps(t, area)) }

/** Erster freier Platz in Leserichtung; passt die Startgrösse nicht mehr, wird die Mindestgrösse versucht */
export function findFree(page: Page, view: ViewKind): Area | null {
  for (const [w, h] of [START_SIZE[view], MIN_SIZE[view]]) {
    for (let y = 0; y + h <= GRID.rows; y++) for (let x = 0; x + w <= GRID.columns; x++) {
      const a = { x, y, w, h }
      if (isFree(page, a)) return a
    }
  }
  return null
}

const withPage = (p: Project, pageId: string, change: (page: Page) => Page): Project => ({ ...p, pages: p.pages.map((s) => (s.id === pageId ? change(s) : s)) })

export interface AddResult { readonly project: Project; readonly pageId: string; readonly tileId: string }
/** Kachel auf den nächsten freien Platz setzen. Ist die Seite voll, kommt sie auf eine neue Seite direkt danach. */
export function addTile(project: Project, pageId: string, value: string, view: ViewKind): AddResult {
  const page = project.pages.find((s) => s.id === pageId) ?? project.pages[0]
  const free = findFree(page, view)
  if (free) {
    const tile: Tile = { id: newId('k'), value, view, ...free }
    return { project: withPage(project, page.id, (s) => ({ ...s, tiles: [...s.tiles, tile] })), pageId: page.id, tileId: tile.id }
  }
  const [w, h] = START_SIZE[view]
  const tile: Tile = { id: newId('k'), value, view, x: 0, y: 0, w, h }
  const next: Page = { ...emptyPage(), tiles: [tile] }
  const i = project.pages.findIndex((s) => s.id === page.id)
  return { project: { ...project, pages: [...project.pages.slice(0, i + 1), next, ...project.pages.slice(i + 1)] }, pageId: next.id, tileId: tile.id }
}
/** Verschieben oder Grösse ändern. Unmögliche Lagen (Rand, Überlappung, zu klein) lassen das Projekt unverändert. */
export function placeTile(project: Project, pageId: string, tileId: string, area: Area): Project {
  const page = project.pages.find((s) => s.id === pageId), tile = page?.tiles.find((t) => t.id === tileId)
  if (!page || !tile || !fits(area, tile.view) || !isFree(page, area, tileId)) return project
  if (tile.x === area.x && tile.y === area.y && tile.w === area.w && tile.h === area.h) return project
  return withPage(project, pageId, (s) => ({ ...s, tiles: s.tiles.map((t) => (t.id === tileId ? { ...t, x: area.x, y: area.y, w: area.w, h: area.h } : t)) }))
}
/** Darstellung wechseln; reicht der Platz nicht, wächst die Kachel nach rechts unten oder das Projekt bleibt gleich */
export function setView(project: Project, pageId: string, tileId: string, view: ViewKind): Project {
  const page = project.pages.find((s) => s.id === pageId), tile = page?.tiles.find((t) => t.id === tileId)
  if (!page || !tile) return project
  const [w, h] = MIN_SIZE[view]
  const nw = Math.max(tile.w, w), nh = Math.max(tile.h, h)
  const area = { x: Math.min(tile.x, GRID.columns - nw), y: Math.min(tile.y, GRID.rows - nh), w: nw, h: nh }
  if (!isFree(page, area, tileId)) return project
  return withPage(project, pageId, (s) => ({ ...s, tiles: s.tiles.map((t) => (t.id === tileId ? { ...t, ...area, view } : t)) }))
}
export function removeTile(project: Project, pageId: string, tileId: string): Project {
  return withPage(project, pageId, (s) => ({ ...s, tiles: s.tiles.filter((t) => t.id !== tileId) }))
}
export function addPage(project: Project): { project: Project; pageId: string } {
  const page = emptyPage()
  return { project: { ...project, pages: [...project.pages, page] }, pageId: page.id }
}
/** Seite löschen; die letzte Seite wird nur geleert */
export function removePage(project: Project, pageId: string): Project {
  const rest = project.pages.filter((s) => s.id !== pageId)
  return { ...project, pages: rest.length ? rest : [emptyPage()] }
}

export function toggleModel(project: Project, model: ModelType): Project {
  const on = project.models.includes(model)
  if (model === 'free') return { ...project, models: on ? [] : ['free'] }
  const models = on ? project.models.filter((m) => m !== model) : [...project.models.filter((m) => m !== 'free'), model]
  return { ...project, models }
}
/** Vorlage auf die erste Seite legen; null = leer starten. Weitere Seiten bleiben. */
export function applyTemplate(project: Project, id: string | null): Project {
  const template = id === null ? undefined : templateById(id)
  if (id !== null && !template) return project
  const tiles: Tile[] = (template?.tiles ?? []).map((t) => ({ id: newId('k'), value: t.value, view: t.view as ViewKind, x: t.x, y: t.y, w: t.w, h: t.h }))
  return { ...project, template: id, pages: project.pages.map((s, i) => (i === 0 ? { ...s, tiles } : s)) }
}

/** Werte aller Seiten, die eine Grenze haben können, in der Reihenfolge der Seiten */
export function alarmValues(project: Project): string[] {
  const ids = project.pages.flatMap((s) => s.tiles.map((t) => t.value))
  return [...new Set(ids)].filter((id) => { const v = valueDef(id); return !!v && !!limitsOf(v, project.models) })
}
/** Alarmregel eines Werts: die eigene, sonst die Voreinstellung aus dem heutigen Lua */
export function alarmRule(project: Project, value: string): AlarmRule | undefined {
  const own = project.alarms.find((a) => a.value === value)
  if (own) return own
  const v = valueDef(value), l = v && limitsOf(v, project.models)
  return l && { value, below: l.below, warn: l.warn, alarm: l.alarm, color: true, sound: true, speech: true, vibration: false }
}
export function setAlarm(project: Project, rule: AlarmRule): Project {
  return { ...project, alarms: [...project.alarms.filter((a) => a.value !== rule.value), rule] }
}
/** true, wenn Orange nach Rot käme (z. B. «unter»: Orange 20, Rot 30) */
export function alarmOrderWrong(rule: AlarmRule): boolean {
  return rule.warn !== null && rule.alarm !== null && (rule.below ? rule.warn < rule.alarm : rule.warn > rule.alarm)
}

/** Projektdatei prüfen und übernehmen. Unbekannte Werte und unmögliche Kacheln fallen weg und werden gezählt. */
export function readProject(data: unknown): { project: Project; dropped: number } | null {
  const o = data as Partial<Project> | null
  if (!o || typeof o !== 'object' || o.schema !== 1 || typeof o.id !== 'string' || typeof o.name !== 'string' || !Array.isArray(o.pages)) return null
  let dropped = 0
  const pages: Page[] = []
  for (const s of o.pages) {
    if (!s || typeof s.id !== 'string' || !Array.isArray(s.tiles)) { dropped++; continue }
    let page: Page = { id: s.id, name: typeof s.name === 'string' ? s.name : '', tiles: [] }
    for (const t of s.tiles) {
      const v = t && valueDef(t.value)
      if (!v || typeof t.id !== 'string' || !viewsFor(v).includes(t.view) || !fits(t, t.view) || !isFree(page, t)) { dropped++; continue }
      page = { ...page, tiles: [...page.tiles, { id: t.id, value: t.value, view: t.view, x: t.x, y: t.y, w: t.w, h: t.h }] }
    }
    pages.push(page)
  }
  const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : null)
  const known: readonly string[] = ['electric', 'heli', 'jet', 'glider', 'dlg', 'gas', 'free']
  const alarms = (Array.isArray(o.alarms) ? o.alarms : []).filter((a) => a && valueDef(a.value)).map((a) => ({ value: a.value, below: !!a.below, warn: num(a.warn), alarm: num(a.alarm), color: a.color !== false, sound: a.sound !== false, speech: a.speech !== false, vibration: !!a.vibration }))
  const equipment = Object.fromEntries(Object.entries(o.equipment && typeof o.equipment === 'object' ? o.equipment : {}).filter(([, x]) => typeof x === 'string' || num(x) !== null))
  return {
    project: { schema: 1, id: o.id, name: o.name, models: (Array.isArray(o.models) ? o.models : []).filter((m) => known.includes(m)), equipment, template: typeof o.template === 'string' && templateById(o.template) ? o.template : null, pages: pages.length ? pages : [emptyPage()], alarms },
    dropped,
  }
}
