import { SCREEN, screenOf } from './screen'
import type { Page, Project, ViewKind, Screen } from './types'

/** Ethos bricht ein Lua nach so vielen Befehlen je Zeichenaufruf ab. */
export const INSTRUCTION_LIMIT = 20000
/** Gemessen am Lua der Funke (lua/luabuild, Zeichnen mit paint): Befehle je Bild, höchster Wert aus allen Bildschirmen und vollen Seiten */
export const COST: Readonly<Record<'page' | ViewKind, number>> = { page: 645, number: 165, status: 145, bar: 310, column: 310, ring: 325, curve: 1050, cylinders: 1720, battery: 340, segments: 375, cells: 650, tank: 415, link: 485, photo: 20, button: 225, list: 500 }
/** Grosse Flugliste mit dem gewählten Flug daneben */
const LIST_WIDE = 1600
const TITLE_COST = 12, BAR_COST = 85
/** Ab hier zeichnet das Lua die Kurven gröber (kern.lua: GRENZE_BILD), damit das Bild unter der Grenze bleibt */
const CURVE_LIMIT = 15000, CURVE_FIXED = 130
export const LOAD_LEVELS = { orange: 50, red: 70 } as const

export type LoadLevel = 'ok' | 'high' | 'over'
export interface PageLoad { readonly pageId: string; readonly percent: number; readonly level: LoadLevel }

export function pageLoad(page: Page, screen: Screen = SCREEN, cost = COST): PageLoad {
  const of = (t: Page['tiles'][number]) => (t.view === 'list' && t.w >= 12 && t.h >= 4 ? LIST_WIDE : cost[t.view]) - (t.hideTitle ? TITLE_COST : 0)
  const add = (curves: boolean) => page.tiles.reduce((n, t) => n + (t.view !== 'curve' ? (curves ? 0 : of(t)) : curves ? of(t) - CURVE_FIXED : CURVE_FIXED), 0)
  const rest = add(false) + cost.page + (screen.phase ? BAR_COST : 0), curves = add(true)
  let step = 1; while (step < 8 && rest + curves / step > CURVE_LIMIT) step *= 2
  const sum = rest + curves / step
  const percent = Math.round((sum / INSTRUCTION_LIMIT) * 100)
  return { pageId: page.id, percent, level: percent > LOAD_LEVELS.red ? 'over' : percent > LOAD_LEVELS.orange ? 'high' : 'ok' }
}
/** Gezeichnet wird nur die sichtbare Seite: massgebend ist die schwerste Seite. */
export function heaviestPage(project: Project, cost = COST): PageLoad {
  return project.pages.map((s) => pageLoad(s, screenOf(project), cost)).reduce((a, b) => (b.percent > a.percent ? b : a))
}
