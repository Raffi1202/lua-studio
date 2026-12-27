import { chosenCells, setCells, equipmentQuestions, equipmentValue, isPlainButton, libraryGroups, measuredViews, savedAnswer, templatesFor, valueDef } from './catalog'
import { percentFrom } from './battery'
import { presetOf } from './presets'
import { alarmRule, alarmValues, applyTemplate, minSize, newId, setEquipment, cellOf } from './project'
import { layoutData } from './export'
import { madeByLua, matchSensors, valuesWithoutSensor, type SensorChoice } from './sensors'
import type { ModelSensor } from './model-file'
import type { AlarmRule, Project, Tile } from './types'

/** Modell der Funke mit seinen Sensoren und der Wahl am PC */
export interface KnownModel { readonly sensors: readonly ModelSensor[]; readonly choice: SensorChoice }

/**
 * Was vor dem Laden auffällt.
 * cellsHeli: Rotorflight ist nur vorgewählt, ein anderes System nennt keine Zellenzahl. device: ebenso, aber für Werte, die nur Rotorflight liefert. cells, cells2: Zellenzahl fehlt und kein Zellensensor da, laden erst danach. none: das Modell hat noch keine Sensoren. sensor: Kacheln ohne Sensor.
 * alarm: ausgeschaltete Alarme. motor: Verbrenner ohne Höhensensor braucht den Motorschalter. flight: ohne Strom, Drehzahl und Höhe erkennt das Lua den Flug nicht und meldet Ausfälle nicht. flightTile: ebenso, aber der Sensor ist da und nur seine Kachel fehlt. several: zwei Zellensensoren, der falsche könnte gelten.
 */
export interface LoadIssue { readonly kind: 'cells' | 'cellsHeli' | 'device' | 'cells2' | 'none' | 'sensor' | 'alarm' | 'motor' | 'flight' | 'flightTile' | 'several'; readonly values: readonly string[]; readonly block: boolean; /** Frage der Ausrüstung, die es löst */ readonly question?: string }
const PACK = ['batteryPct', 'cellVoltage', 'packVoltage'], PACK2 = ['battery2Pct', 'cell2Voltage', 'pack2Voltage'], CELL_QUESTIONS = ['cells', 'heliCells', 'gliderCells']
/** Die Gesamtspannung selbst stimmt immer, nur ihre Alarmgrenze braucht die Zellenzahl: nennen, wenn nichts anderes betroffen ist */
const named = (l: readonly string[], shown: readonly string[]): readonly string[] => { const s = l.filter((x) => shown.includes(x)), o = s.filter((x) => !x.startsWith('pack')); return o.length ? o : s }
const empty = (r: AlarmRule | undefined): boolean => !r || (!r.warns.length && !r.alarm)
const tileValues = (p: Project): string[] => [...new Set(p.pages.flatMap((s) => s.tiles.filter((t) => t.view !== 'photo' && !isPlainButton(t)).map((t) => t.value)))]

export function checkBeforeLoad(p: Project, model: KnownModel | null): readonly LoadIssue[] {
  const out: LoadIssue[] = [], shown = [...new Set([...tileValues(p), ...alarmValues(p)])], ask = equipmentQuestions(p), device = ask.find((q) => q.id === 'device')
  if (model && !model.sensors.length) out.push({ kind: 'none', values: [], block: false })
  else if (model) {
    const m = matchSensors(p, model.sensors, model.choice), has = (f: string) => m.some((x) => x.field === f && x.sensor), cells = m.find((x) => x.field === 'zellen')
    // Rotorflight nennt dem Lua die Zellenzahl selbst
    const told = !!device && String(equipmentValue(device, savedAnswer(p.equipment, 'device'))) === '1'
    const need = (values: readonly string[], field: string) => values.some((id) => shown.includes(id) && (!id.endsWith('Pct') || !(percentFrom(p) === 2 || (percentFrom(p) === 1 && id === 'batteryPct' && has('proz'))))) && !has(field)
    const first = ask.find((q) => CELL_QUESTIONS.includes(q.id)), second = ask.find((q) => q.id === 'cells2')
    const sure = savedAnswer(p.equipment, 'device') !== undefined, can = !!first || chosenCells(setCells(p, 'cellVoltage', 6), 'cellVoltage') === 6   // ohne eigene Frage gilt die Zahl an der Kachel
    if (can && !(told && sure) && chosenCells(p, 'cellVoltage') === null && need(PACK, 'zellen') && has('uGes')) out.push({ kind: told ? 'cellsHeli' : 'cells', values: named(PACK, shown), block: !told, question: first?.id })
    if (second && chosenCells(p, 'cell2Voltage') === null && need(PACK2, 'zellen2')) out.push({ kind: 'cells2', values: named(PACK2, shown), block: false, question: second.id })
    if (first && chosenCells(p, 'cellVoltage') === null && cells?.sensor && !cells.byHand && cells.others.length && !second) out.push({ kind: 'several', values: [], block: false, question: first.id })
    const made = madeByLua(p), lacking = valuesWithoutSensor(p, tileValues(p), model.sensors, model.choice), l = tileValues(p).filter((id) => lacking.has(id) && !made.has(id))
    if (l.length) out.push({ kind: 'sensor', values: l, block: false })
    const only = told && !sure ? tileValues(p).filter((id) => lacking.has(id) && made.has(id)) : []
    if (only.length && !out.some((i) => i.kind === 'cellsHeli')) out.push({ kind: 'device', values: only, block: false })
    if (p.models.includes('gas') && shown.includes('fuelPressure') && !has('hoehe') && !has('rpm')) out.push({ kind: 'motor', values: ['fuelPressure'], block: false })
    const own = (layoutData(p) as { readonly equipment: Readonly<Record<string, unknown>> }).equipment   // «Alles frei» kann aus einer Vorlage die Flugerkennung eines Seglers haben
    if (p.models.some((m) => ['electric', 'heli', 'free'].includes(m)) && !p.models.some((m) => ['glider', 'dlg', 'jet', 'gas'].includes(m)) && !['glider', 'dlg', 'gas', 'turbine'].some((x) => own[x]) && !told && PACK.some((id) => shown.includes(id)) && (has('uGes') || has('zellen')) && !has('strom') && !has('rpm') && !has('hoehe')) out.push({ kind: valuesWithoutSensor(p, ['rpm', 'altitude'], model.sensors, model.choice).size < 2 ? 'flightTile' : 'flight', values: [], block: false })
  }
  const off = alarmValues(p).filter((id) => p.alarms.some((a) => a.value === id) && empty(alarmRule(p, id)) && !empty(alarmRule({ ...p, alarms: [] }, id)))
  if (off.length) out.push({ kind: 'alarm', values: off, block: false })
  return out
}
/** Zellenzahl aus der Kontrolle eintragen */
export function answerCells(p: Project, issue: LoadIssue, n: number): Project { if (!Number.isInteger(n) || n < 1) return p
  return issue.question ? setEquipment(p, issue.question, n) : issue.kind === 'cells' || issue.kind === 'cellsHeli' ? setCells(p, 'cellVoltage', n) : p }

/** Was bei jeder Modellart zuerst auf eine Seite gehört; danach gilt die Reihenfolge der Bibliothek */
const FIRST = ['batteryPct', 'fuelPct', 'cellVoltage', 'flightTime', 'current', 'usedMah', 'rpm', 'turbineRpm', 'egt', 'altitude', 'vario', 'escTemp', 'linkQuality', 'signalPct', 'signalDb', 'rxBattery', 'bec', 'speed', 'packVoltage', 'power', 'ecuBattery', 'engineTime']
/** Eine Seite aus dem, was dieses Modell messen kann: die am besten passende Vorlage, Kacheln ohne Sensor ersetzt oder durch die Nachbarn gefüllt. null: es gibt nichts zu zeigen */
export function suggestPage(before: Project, model: KnownModel): Project | null {
  const made = madeByLua(before), can = (p: Project, ids: readonly string[]) => { const no = valuesWithoutSensor(p, ids, model.sensors, model.choice); return ids.filter((id) => !no.has(id) || made.has(id)) }
  let best: { readonly p: Project; readonly n: number } | null = null
  for (const t of templatesFor(before.models)) { const p = applyTemplate(before, t.id), ids = p.pages[0].tiles.map((x) => x.value), n = can(p, ids).length / ids.length; if (!best || n > best.n) best = { p, n } }
  if (!best || !model.sensors.length) return null
  const p = best.p, cell = cellOf(p), groups = libraryGroups(p.models, p.equipment).filter((g) => g.id === 'receiver' || (p.models as readonly string[]).includes(g.id)), pool = [...new Set(groups.flatMap((g) => g.values.map((v) => v.id)))].filter((id) => id !== 'flights' && presetOf(id).view !== 'status')
  const good = new Set(can(p, [...new Set([...p.pages[0].tiles.map((t) => t.value), ...pool])])), used = new Set(p.pages[0].tiles.filter((t) => good.has(t.value)).map((t) => t.value))
  // Ohne Funkwert läuft auch die Stoppuhr oder der Schalter: Ersatz ist aber nur, was einen Sensor hat
  const real = new Set(valuesWithoutSensor(p, pool, [], {})), spare = [...FIRST.filter((id) => pool.includes(id)), ...pool.filter((id) => !FIRST.includes(id))].filter((id) => good.has(id) && real.has(id) && !used.has(id))
  let tiles: Tile[] = []; const gaps: Tile[] = []
  for (const t of p.pages[0].tiles) {
    if (good.has(t.value)) { tiles.push(t); continue }
    const fits = (id: string, view: Tile['view']) => { const [w, h] = minSize({ view, value: id }, cell); return measuredViews(valueDef(id)!).includes(view) && w <= t.w && h <= t.h }
    const id = spare.find((x) => fits(x, t.view) || fits(x, 'number')); if (!id) { gaps.push(t); continue }
    spare.splice(spare.indexOf(id), 1); tiles.push({ id: newId('k'), value: id, view: fits(id, t.view) ? t.view : 'number', x: t.x, y: t.y, w: t.w, h: t.h })
  }
  for (const g of gaps) {
    const beside = tiles.find((t) => t.y === g.y && t.h === g.h && (t.x + t.w === g.x || g.x + g.w === t.x)) ?? tiles.find((t) => t.x === g.x && t.w === g.w && (t.y + t.h === g.y || g.y + g.h === t.y)); if (!beside) continue
    tiles = tiles.map((t) => (t === beside ? { ...t, x: Math.min(t.x, g.x), y: Math.min(t.y, g.y), w: t.y === g.y ? t.w + g.w : t.w, h: t.y === g.y ? t.h : t.h + g.h } : t))
  }
  return tiles.length ? { ...p, template: null, pages: p.pages.map((s, i) => (i ? s : { ...s, tiles })) } : null
}
