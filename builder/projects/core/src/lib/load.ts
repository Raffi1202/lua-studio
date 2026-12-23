import { footStats } from './catalog'
import { SCREEN, screenOf } from './screen'
import type { Page, Project, ViewKind, Screen } from './types'

/** Ethos bricht ein Lua nach so vielen Befehlen je Zeichenaufruf ab. */
export const INSTRUCTION_LIMIT = 20000
/** Schätzwerte, abgeleitet aus der Last der heutigen Luas (volle Seite rund 9'200 Befehle). Werden durch Messungen ersetzt. */
export const COST: Readonly<Record<'page' | ViewKind, number>> = { page: 2500, number: 450, status: 450, bar: 550, ring: 800, curve: 1100, cylinders: 1900, battery: 600, segments: 750, cells: 1300, tank: 750, link: 1200, photo: 150 }
const TITLE_COST = 60, STAT_COST = 90, BAR_COST = 200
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
