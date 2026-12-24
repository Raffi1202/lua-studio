import { footStats } from './catalog'
import { SCREEN, screenOf } from './screen'
import type { Page, Project, ViewKind, Screen } from './types'

/** Ethos bricht ein Lua nach so vielen Befehlen je Zeichenaufruf ab. */
export const INSTRUCTION_LIMIT = 20000
/** Gemessen am Lua der Funke (lua/luabuild): Befehle je Bild, für jede Darstellung der höchste Wert aus 400 zufälligen Layouts */
export const COST: Readonly<Record<'page' | ViewKind, number>> = { page: 500, number: 145, status: 125, bar: 255, column: 265, ring: 270, curve: 1000, cylinders: 1650, battery: 280, segments: 340, cells: 500, tank: 420, link: 560, photo: 20, button: 240, list: 2200 }
const TITLE_COST = 12, STAT_COST = 12, BAR_COST = 100
export const LOAD_LEVELS = { orange: 50, red: 70 } as const

export type LoadLevel = 'ok' | 'high' | 'over'
export interface PageLoad { readonly pageId: string; readonly percent: number; readonly level: LoadLevel }

export function pageLoad(page: Page, screen: Screen = SCREEN, cost = COST): PageLoad {
  const sum = page.tiles.reduce((n, t) => n + cost[t.view] - (t.hideTitle ? TITLE_COST : 0) + footStats(t).length * STAT_COST, cost.page + (screen.phase ? BAR_COST : 0))
  const percent = Math.round((sum / INSTRUCTION_LIMIT) * 100)
  return { pageId: page.id, percent, level: percent > LOAD_LEVELS.red ? 'over' : percent > LOAD_LEVELS.orange ? 'high' : 'ok' }
}
/** Gezeichnet wird nur die sichtbare Seite: massgebend ist die schwerste Seite. */
export function heaviestPage(project: Project, cost = COST): PageLoad {
  return project.pages.map((s) => pageLoad(s, screenOf(project), cost)).reduce((a, b) => (b.percent > a.percent ? b : a))
}
