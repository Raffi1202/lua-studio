import { NgTemplateOutlet } from '@angular/common'
import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, signal } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { MatCheckboxModule } from '@angular/material/checkbox'
import { TranslatePipe } from '@ngx-translate/core'
import { MODEL_TYPES, WAIT_MAX, alarmPrio, alarmWait, withPrio, withWait, forProject, alarmOrderWrong, alarmRule, alarmValues, WARN_MAX, limitAt, colorsOf, lostAlarm, setLost, missingOnRadio, newStep, packageName, radioFiles, suitePackage, setAlarm, setBelow, formatValue, unitText, valueDef, type AlarmRule, type AlarmStep, type Project, type RadioFile, type ValueDef } from '@lua-studio/core'
import { StudioState } from './studio-state'
import { LoadCheck } from './load-check'
import { radioPhotos } from './load-photo'
import { LUA_STUDIO_RUNTIME } from './providers'
import { RadioList } from './radio-list'
import { RadioLua } from './radio-lua'
import { RadioLoad } from './radio-load'
import { logError } from './report-log'
import { RadioModels } from './radio-models'
import { RadioState } from './radio-state'
import { CARD_STYLES } from './styles'

interface Line { readonly alarm: boolean; readonly i: number; readonly step: AlarmStep | null }
const TABLE = `table { width: 100%; border-collapse: collapse; background: var(--fs-bg-card, #fff); border-radius: 8px; box-shadow: 0 1px 3px rgba(27, 40, 68, .16); font-size: 14px; } th { text-align: left; font-weight: 600; padding: 10px 12px; background: var(--fs-table-header-bg, #fafafa); } td { padding: 6px 12px; border-top: 1px solid var(--fs-border-subtle, #f0f0f0); } td .nr { width: 92px; box-sizing: border-box; } td select { width: auto; min-width: 74px; margin-top: 3px; padding: 4px 6px; font: inherit; font-size: 13px; } .unit { color: var(--fs-text-secondary, #5A7292); } .bad { color: var(--fs-error-fg, #DC2626); font-size: 13px; } .after { display: flex; align-items: center; gap: 6px; margin-top: 4px; font-size: 13px; color: var(--fs-text-secondary, #5A7292); } .after input { width: 58px; box-sizing: border-box; padding: 4px 6px; font-size: 13px; } .wrap { overflow-x: auto; } .nowrap { white-space: nowrap; } .name { vertical-align: top; padding-top: 14px; } @media (max-width: 960px) { th { padding: 8px 3px; } td { padding: 6px 3px; } td .nr { width: 68px; } .name select { display: block; } } .sub td { border-top-color: transparent; } td input[type=color] { width: 34px; height: 26px; padding: 2px; vertical-align: middle; } td input[type=color]:disabled { opacity: .3; } .x, .more { border: 0; background: none; font: inherit; font-size: 13px; cursor: pointer; color: var(--fs-brand, #2563EB); padding: 3px 5px; } .x { font-size: 16px; color: var(--fs-text-secondary, #5A7292); } .x:focus-visible, .more:focus-visible { outline: 3px solid var(--fs-brand-hover, #5FA0F8); }`

/** Unsinnige Grenzen sind Tippfehler: Prozent nur 0 bis 100, eine Zelle höchstens 5 V, Spannung nie unter 0 */
const highest = (v: ValueDef): number => (v.unit === '%' ? 100 : /^cell/.test(v.id) && v.unit === 'V' ? 5 : 1e6)
const lowest = (v: ValueDef): number => (v.unit === '%' || v.unit === 'V' ? 0 : -1e6)

@Component({
  selector: 'lb-step-alarms', imports: [TranslatePipe, MatCheckboxModule], changeDetection: ChangeDetectionStrategy.OnPush, styles: [CARD_STYLES, TABLE],
  template: `<h2>{{ 'LuaStudio.Alarms.Title' | translate }}</h2>
  <p class="hint">{{ (rows().length ? 'LuaStudio.Alarms.Hint' : 'LuaStudio.Alarms.None') | translate }}</p>@if (dbm()) { <p class="hint">{{ 'LuaStudio.Alarms.Dbm' | translate }}</p> }<div class="wrap"><table><thead><tr><th>{{ 'LuaStudio.Alarms.Value' | translate }}</th><th></th><th data-help="alarm:limit">{{ 'LuaStudio.Alarms.Limit' | translate }}</th><th data-help="alarm:show">{{ 'LuaStudio.Alarms.Color' | translate }}</th>@for (k of kinds; track k.key) { <th [attr.data-help]="'alarm:' + k.key">{{ k.label | translate }}</th> }<th></th></tr></thead>
    @for (r of rows(); track r.def.id) { <tbody>@for (l of r.lines; track $index; let first = $first) { @let n = state.text(r.def.name) + ' ' + (l.alarm ? ('LuaStudio.Alarms.Alarm' | translate) : ('LuaStudio.Alarms.More' | translate) + ' ' + (l.i + 1)); <tr [class.sub]="!first">
      @if (first) { <td [attr.rowspan]="r.lines.length" class="name" [attr.data-help]="'v:' + r.def.id">{{ state.text(r.def.name) }} <select data-help="alarm:side" [attr.aria-label]="state.text(r.def.name) + ': ' + ('LuaStudio.Alarms.When' | translate)" (change)="side(r.def.id, $any($event.target).value === 'below')"><option value="below" [selected]="r.rule.below">{{ 'LuaStudio.Alarms.below' | translate }}</option><option value="above" [selected]="!r.rule.below">{{ 'LuaStudio.Alarms.above' | translate }}</option></select><label class="after" data-help="alarm:wait">{{ 'LuaStudio.Alarms.After' | translate }} <input type="number" min="0" [max]="waitMax" step="1" [value]="wait(r.rule)" [attr.aria-label]="state.text(r.def.name) + ': ' + ('LuaStudio.Alarms.Wait' | translate)" (change)="setWait(r.rule, $event)" /> s</label><label class="after" data-help="alarm:prio">{{ 'LuaStudio.Alarms.Prio' | translate }} <select [attr.aria-label]="state.text(r.def.name) + ': ' + ('LuaStudio.Alarms.Prio' | translate)" (change)="setPrio(r.rule, +$any($event.target).value)">@for (x of prios; track x) { <option [value]="x" [selected]="prio(r.rule) === x">{{ 'LuaStudio.Alarms.Prio' + x | translate }}</option> }</select></label>@if (r.wrong) { <div class="bad" role="alert">{{ 'LuaStudio.Alarms.Order' | translate }}</div> }
        @if (r.room) { <div><button type="button" class="more" data-help="alarm:more" (click)="open(r.def.id)">+ {{ 'LuaStudio.Alarms.More' | translate }}</button></div> }</td> }
      <td data-help="alarm:more">{{ (l.alarm ? 'LuaStudio.Alarms.Alarm' : 'LuaStudio.Alarms.More') | translate }}{{ l.alarm ? '' : ' ' + (l.i + 1) }}</td>
      <td class="nowrap" data-help="alarm:limit"><input class="nr" [type]="r.def.time ? 'text' : 'number'" step="any" [attr.placeholder]="r.def.time ? 'min:s' : null" [attr.data-new]="!l.step && extra() === r.def.id && !l.alarm ? '' : null" [attr.aria-label]="n" [value]="shown(r.def, l.step)" (change)="limit(r.rule, l, $event)" /> <span class="unit">{{ unit(r.def) }}</span></td>
      <td class="nowrap" data-help="alarm:show"><mat-checkbox [disabled]="!l.step" [checked]="!!l.step?.show" [aria-label]="n + ': ' + ('LuaStudio.Alarms.Color' | translate)" (change)="edit(r.rule, l, { show: $event.checked })" /><input type="color" [disabled]="!l.step?.show" [attr.aria-label]="n + ': ' + ('LuaStudio.Alarms.Paint' | translate)" [value]="l.step?.color ?? base(l.alarm)" (input)="paint(r.rule, l, $any($event.target).value)" #own />@if (l.step?.color) { <button type="button" class="x" [attr.aria-label]="n + ': ' + ('LuaStudio.Build.ResetColor' | translate)" (click)="own.focus(); paint(r.rule, l, base(l.alarm))">↺</button> }</td>
      @for (k of kinds; track k.key) { <td [attr.data-help]="'alarm:' + k.key"><mat-checkbox [disabled]="!l.step" [checked]="!!l.step?.[k.key]" [aria-label]="n + ': ' + (k.label | translate)" (change)="flip(r.rule, l, k.key, $event.checked)" /></td> }
      <td>@if (l.step || (!l.alarm && l.i > 0)) { <button type="button" class="x" data-help="alarm:drop" [attr.aria-label]="n + ': ' + ((l.alarm ? 'LuaStudio.Alarms.DropAlarm' : 'LuaStudio.Alarms.Drop') | translate)" (click)="drop(r.rule, l, $event)">×</button> }</td></tr> }</tbody> }
    <tbody>@let lostName = (jet() ? 'LuaStudio.Alarms.LostEcu' : 'LuaStudio.Alarms.Lost') | translate; <tr><td class="name" data-help="alarm:lost">{{ lostName }}</td><td>{{ 'LuaStudio.Alarms.Alarm' | translate }}</td><td class="unit" data-help="alarm:lost">{{ 'LuaStudio.Alarms.InFlight' | translate }}</td><td></td>
      @for (k of kinds; track k.key) { <td [attr.data-help]="'alarm:' + k.key"><mat-checkbox [checked]="lost()[k.key]" [aria-label]="lostName + ': ' + (k.label | translate)" (change)="setLost(k.key, $event.checked)" /></td> }<td></td></tr></tbody>
  </table></div>`,
})
export class StepAlarms {
  protected readonly state = inject(StudioState)
  protected readonly kinds = [{ key: 'sound', label: 'LuaStudio.Alarms.Sound' }, { key: 'speech', label: 'LuaStudio.Alarms.Speech' }, { key: 'vibration', label: 'LuaStudio.Alarms.Vibration' }] as const
  /** Wert, bei dem gerade eine leere Zeile für eine weitere Warnung offen ist */
  protected readonly extra = signal<string | null>(null)
  protected readonly rows = computed(() => {
    const p = this.state.project(); if (!p) return []
    return alarmValues(p).flatMap((id) => {
      const own = valueDef(id), rule = alarmRule(p, id); if (!own || !rule) return []
      const def = forProject(own, p)
      const n = rule.warns.length, open = !n || (this.extra() === id && n < WARN_MAX)
      const lines: Line[] = [...rule.warns.map((step, i) => ({ alarm: false, i, step })), ...(open ? [{ alarm: false, i: n, step: null }] : []), { alarm: true, i: 0, step: rule.alarm }]
      return [{ def, rule, wrong: alarmOrderWrong(rule), lines, room: !open && n < WARN_MAX }]
    })
  })
  protected readonly dbm = computed(() => this.rows().some((r) => r.def.unit === 'dB'))
  protected readonly lost = computed(() => lostAlarm(this.state.project()))
  protected readonly jet = computed(() => this.state.project()?.models.includes('jet') ?? false)
  protected setLost(key: 'sound' | 'speech' | 'vibration', on: boolean): void { this.state.change((p) => setLost(p, { [key]: on })) }
  protected unit(v: ValueDef): string { return v.time ? 'min:s' : unitText(v, this.state.language()) }
  /** Zeiten stehen als Minuten:Sekunden da, gespeichert sind Sekunden */
  protected shown(v: ValueDef, s: AlarmStep | null): string { return !s ? '' : v.time ? formatValue(v, s.at, this.state.language()) : String(s.at) }
  private read(v: ValueDef, el: HTMLInputElement): number {
    if (!v.time) return el.valueAsNumber
    const m = /^\s*(\d+)(?::([0-5]?\d))?\s*$/.exec(el.value); return m ? +m[1] * 60 + +(m[2] ?? 0) : NaN
  }
  protected side(id: string, below: boolean): void { this.state.change((p) => setBelow(p, id, below)) }
  protected readonly waitMax = WAIT_MAX
  protected readonly wait = alarmWait
  protected readonly prio = alarmPrio
  protected readonly prios = [1, 2, 3] as const
  protected setPrio(rule: AlarmRule, prio: number): void { this.state.change((p) => setAlarm(p, withPrio(rule, prio))) }
  protected setWait(rule: AlarmRule, e: Event): void { const el = e.target as HTMLInputElement, n = el.valueAsNumber; if (Number.isFinite(n) || !el.validity.badInput) this.state.change((p) => setAlarm(p, withWait(rule, n))); el.value = String(alarmWait(alarmRule(this.state.project()!, rule.value)!)) }
  protected base(alarm: boolean): string { const c = colorsOf(this.state.project()); return alarm ? c.alarm : c.warn }
  private put(rule: AlarmRule, l: Line, step: AlarmStep | null): void {
    const warns = l.alarm ? rule.warns : [...rule.warns.slice(0, l.i), ...(step ? [step] : []), ...rule.warns.slice(l.i + 1)]
    this.state.change((p) => setAlarm(p, { ...rule, warns, alarm: l.alarm ? step : rule.alarm }))
  }
  protected edit(rule: AlarmRule, l: Line, change: Partial<AlarmStep>): void { if (l.step) this.put(rule, l, { ...l.step, ...change }) }
  protected flip(rule: AlarmRule, l: Line, key: 'sound' | 'speech' | 'vibration', on: boolean): void { this.edit(rule, l, { [key]: on }) }
  protected paint(rule: AlarmRule, l: Line, color: string): void { if (!l.step) return; const { color: _, ...rest } = l.step; this.put(rule, l, color === this.base(l.alarm) ? rest : { ...rest, color }) }
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef)
  private readonly injector = inject(Injector)
  protected open(id: string): void { this.extra.set(id); afterNextRender(() => this.host.nativeElement.querySelector<HTMLInputElement>('[data-new]')?.focus(), { injector: this.injector }) }
  protected drop(rule: AlarmRule, l: Line, e: Event): void {
    const body = (e.currentTarget as HTMLElement).closest('tbody')!
    this.extra.set(null); if (l.step) this.put(rule, l, null)
    afterNextRender(() => { const all = body.querySelectorAll<HTMLInputElement>('.nr'); all[l.alarm ? all.length - 1 : Math.min(l.i, all.length - 1)]?.focus() }, { injector: this.injector })
  }
  protected limit(rule: AlarmRule, l: Line, e: Event): void {
    const el = e.target as HTMLInputElement, v = valueDef(rule.value)!, at = this.read(v, el), p = this.state.project()!
    // Unlesbares löscht nichts, nur ein leeres Feld
    if (el.validity.badInput || Math.abs(at) > 1e6 || at < lowest(v) || at > highest(v) || (v.time && el.value.trim() && !Number.isFinite(at))) { el.value = this.shown(v, l.step); return }
    // Zweimal dieselbe Zahl wäre eine Warnung weniger: Eingabe zurücknehmen
    if (!l.alarm && rule.warns.some((s, i) => i !== l.i && limitAt(v.id, s.at) === limitAt(v.id, at))) { el.value = this.shown(v, l.step); return }
    if (!l.alarm) this.extra.set(null)
    this.put(rule, l, !Number.isFinite(at) ? null : l.step ? { ...l.step, at, own: undefined } : newStep(p, rule.value, at))
    // Beim Ordnen kann die Warnung in eine andere Zeile rücken: dieses Feld zeigt dann wieder seine eigene
    const now = this.rows().find((r) => r.def.id === rule.value)?.lines.find((x) => x.alarm === l.alarm && x.i === l.i); el.value = this.shown(v, now?.step ?? null)
  }
}

@Component({
  selector: 'lb-step-radio', imports: [NgTemplateOutlet, TranslatePipe, MatButtonModule, LoadCheck, RadioList, RadioLoad, RadioLua], changeDetection: ChangeDetectionStrategy.OnPush, styles: [CARD_STYLES, TABLE, `table { max-width: 620px; margin-bottom: 14px; } td:first-child { font-weight: 500; width: 40%; } td { padding: 10px 12px; } .info { background: var(--fs-info-bg, #e6f7ff); border: 1px solid var(--fs-info-border, #91caff); border-radius: 8px; padding: 12px 14px; max-width: 592px; font-size: 14px; } .err { color: var(--fs-error-fg, #DC2626); } .hint { max-width: 620px; } lb-radio-load { max-width: 620px; } .acts { display: flex; flex-wrap: wrap; gap: 8px 12px; } .radio { margin-top: 32px; }`],
  template: `<h2>{{ 'LuaStudio.Radio.Title' | translate }}</h2><table><tbody>
    <tr><td>{{ 'LuaStudio.Radio.Model' | translate }}</td><td>{{ types() }}</td></tr><tr><td>{{ 'LuaStudio.Radio.Pages' | translate }}</td><td>{{ state.project()!.pages.length }}</td></tr>
    <tr><td>{{ 'LuaStudio.Radio.Tiles' | translate }}</td><td>{{ tiles() }}</td></tr><tr><td>{{ 'LuaStudio.Radio.Alarms' | translate }}</td><td>{{ alarms() }}</td></tr>
    <tr data-help="build:load"><td>{{ 'LuaStudio.Radio.Heaviest' | translate }}</td><td>{{ state.heaviest()!.percent }} % · {{ 'LuaStudio.Build.' + state.heaviest()!.level | translate }} ({{ 'LuaStudio.Build.LoadHint' | translate }})</td></tr></tbody></table>
    @if (missing()) { <p class="info">{{ 'LuaStudio.Radio.Missing' | translate: { names: missing() } }}</p> }
    @if (tiles()) { <lb-load-check /> }
    @if (radio.possible) { <lb-radio-lua /> }
    @if (radio.possible) { <lb-radio-load [project]="state.project()!"><ng-container [ngTemplateOutlet]="zip" /></lb-radio-load> } @else { <p class="acts"><ng-container [ngTemplateOutlet]="zip" /></p> }
    <ng-template #zip><button [matButton]="radio.possible ? 'outlined' : 'filled'" type="button" data-help="radio:save" [disabled]="working() || !tiles()" (click)="save()">{{ (asked() && full() ? 'LuaStudio.Radio.SaveAnyway' : radio.possible ? 'LuaStudio.Radio.Zip' : 'LuaStudio.Radio.Save') | translate }}</button></ng-template>
    @if (radio.possible && tiles() && models.blocked(state.project()!)) { <p class="hint">{{ 'LuaStudio.Check.ZipOpen' | translate }}</p> }
    @if (asked() && full()) { <p class="err" role="alert">{{ 'LuaStudio.Radio.Full' | translate: { percent: state.heaviest()!.percent } }}</p> }
    @if (failed()) { <p class="err" role="alert">{{ 'LuaStudio.Radio.Failed' | translate }}</p> }
    @if (!tiles()) { @if (!radio.possible) { <p class="hint" role="status">{{ 'LuaStudio.Radio.Empty' | translate }}</p> } } @else if (saved() || !radio.possible) { <p class="hint" role="status">{{ 'LuaStudio.Radio.How' | translate }}</p> }
    @if (saved() && models.files(state.project()!).length) { <p class="hint">{{ 'LuaStudio.Radio.NoChoice' | translate }}</p> }
    @if (radio.possible) { <lb-radio-list class="radio" /> }`,
})
export class StepRadio {
  protected readonly state = inject(StudioState)
  protected readonly models = inject(RadioModels)
  protected readonly types = computed(() => this.state.project()?.models.map((m) => this.state.text(MODEL_TYPES.find((t) => t.id === m)!.name)).join(', ') || '–')
  protected readonly tiles = computed(() => this.state.project()?.pages.reduce((n, s) => n + s.tiles.length, 0) ?? 0)
  protected readonly alarms = computed(() => { const p = this.state.project(); return p ? alarmValues(p).filter((id) => { const r = alarmRule(p, id); return r && (r.warns.length || r.alarm) }).length : 0 })
  /** Werte, die es auf der Funke noch nicht gibt */
  protected readonly missing = computed(() => { const p = this.state.project(); return p ? missingOnRadio(p).map((v) => this.state.text(v.name)).join(', ') : '' })
  private readonly runtime = inject(LUA_STUDIO_RUNTIME)
  protected readonly busy = signal(false)
  protected readonly failed = signal(false)
  /** Eine Seite über der Grenze von Ethos: erst nach Rückfrage speichern */
  protected readonly full = computed(() => (this.state.heaviest()?.percent ?? 0) >= 100)
  protected readonly asked = signal(false)
  protected readonly radio = inject(RadioState)
  protected readonly saved = signal(false)
  protected readonly working = computed(() => this.busy() || !!this.radio.busy())
  private async files(p: Project): Promise<readonly RadioFile[]> { return radioFiles(await this.runtime(), p, await radioPhotos(p)) }
  /** Paket für die FrSky Suite als ZIP speichern */
  protected async save(): Promise<void> {
    const p = this.state.project(); if (!p || this.working()) return
    if (this.full() && !this.asked()) { this.asked.set(true); return }
    this.busy.set(true); this.failed.set(false)
    try {
      const data = suitePackage(await this.files(p), p), url = URL.createObjectURL(new Blob([data as BlobPart], { type: 'application/zip' })), a = document.createElement('a')
      a.href = url; a.download = packageName(p); a.click(); setTimeout(() => URL.revokeObjectURL(url), 60_000); this.saved.set(true)
    } catch (e) { logError(e, 'ZIP'); this.failed.set(true) } finally { this.busy.set(false) }
  }
}
