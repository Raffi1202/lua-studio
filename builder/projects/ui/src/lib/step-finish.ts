import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, signal } from '@angular/core'
import { MatCheckboxModule } from '@angular/material/checkbox'
import { TranslatePipe } from '@ngx-translate/core'
import { MODEL_TYPES, alarmOrderWrong, alarmRule, alarmValues, WARN_MAX, colorsOf, newStep, setAlarm, unitText, valueDef, type AlarmRule, type AlarmStep, type ValueDef } from '@lua-builder/core'
import { BuilderState } from './builder-state'
import { CARD_STYLES } from './styles'

interface Line { readonly alarm: boolean; readonly i: number; readonly step: AlarmStep | null }
const TABLE = `table { width: 100%; border-collapse: collapse; background: var(--fs-bg-card, #fff); border-radius: 8px; box-shadow: 0 1px 3px rgba(27, 40, 68, .16); font-size: 14px; } th { text-align: left; font-weight: 600; padding: 10px 12px; background: var(--fs-table-header-bg, #fafafa); } td { padding: 6px 12px; border-top: 1px solid var(--fs-border-subtle, #f0f0f0); } td input[type=number] { width: 92px; } .unit { color: var(--fs-text-secondary, #5A7292); } .bad { color: var(--fs-error-fg, #DC2626); font-size: 13px; } .wrap { overflow-x: auto; } .nowrap { white-space: nowrap; } .name { vertical-align: top; padding-top: 14px; } .sub td { border-top-color: transparent; } td input[type=color] { width: 34px; height: 26px; padding: 2px; vertical-align: middle; } td input[type=color]:disabled { opacity: .3; } .x, .more { border: 0; background: none; font: inherit; font-size: 13px; cursor: pointer; color: var(--fs-brand, #2563EB); padding: 3px 5px; } .x { font-size: 16px; color: var(--fs-text-secondary, #5A7292); } .x:focus-visible, .more:focus-visible { outline: 3px solid var(--fs-brand-hover, #5FA0F8); }`

@Component({
  selector: 'lb-step-alarms', imports: [TranslatePipe, MatCheckboxModule], changeDetection: ChangeDetectionStrategy.OnPush, styles: [CARD_STYLES, TABLE],
  template: `<h2>{{ 'LuaBuilder.Alarms.Title' | translate }}</h2>
  @if (rows().length) { <p class="hint">{{ 'LuaBuilder.Alarms.Hint' | translate }}</p><div class="wrap"><table><thead><tr><th>{{ 'LuaBuilder.Alarms.Value' | translate }}</th><th></th><th>{{ 'LuaBuilder.Alarms.Limit' | translate }}</th><th>{{ 'LuaBuilder.Alarms.Color' | translate }}</th>@for (k of kinds; track k.key) { <th>{{ k.label | translate }}</th> }<th></th></tr></thead>
    @for (r of rows(); track r.def.id) { <tbody>@for (l of r.lines; track $index; let first = $first) { @let n = state.text(r.def.name) + ' ' + (l.alarm ? ('LuaBuilder.Alarms.Alarm' | translate) : ('LuaBuilder.Alarms.More' | translate) + ' ' + (l.i + 1)); <tr [class.sub]="!first">
      @if (first) { <td [attr.rowspan]="r.lines.length" class="name">{{ state.text(r.def.name) }} <span class="unit">{{ (r.rule.below ? 'LuaBuilder.Alarms.below' : 'LuaBuilder.Alarms.above') | translate }}</span>@if (r.wrong) { <div class="bad" role="alert">{{ 'LuaBuilder.Alarms.Order' | translate }}</div> }
        @if (r.room) { <div><button type="button" class="more" (click)="open(r.def.id)">+ {{ 'LuaBuilder.Alarms.More' | translate }}</button></div> }</td> }
      <td>{{ (l.alarm ? 'LuaBuilder.Alarms.Alarm' : 'LuaBuilder.Alarms.More') | translate }}{{ l.alarm ? '' : ' ' + (l.i + 1) }}</td>
      <td class="nowrap"><input type="number" step="any" [attr.data-new]="!l.step && extra() === r.def.id && !l.alarm ? '' : null" [attr.aria-label]="n" [value]="l.step?.at ?? ''" (change)="limit(r.rule, l, $event)" /> <span class="unit">{{ unit(r.def) }}</span></td>
      <td class="nowrap"><mat-checkbox [disabled]="!l.step" [checked]="!!l.step?.show" [aria-label]="n + ': ' + ('LuaBuilder.Alarms.Color' | translate)" (change)="edit(r.rule, l, { show: $event.checked })" /><input type="color" [disabled]="!l.step?.show" [attr.aria-label]="n + ': ' + ('LuaBuilder.Alarms.Paint' | translate)" [value]="l.step?.color ?? base(l.alarm)" (input)="paint(r.rule, l, $any($event.target).value)" /></td>
      @for (k of kinds; track k.key) { <td><mat-checkbox [disabled]="!l.step" [checked]="!!l.step?.[k.key]" [aria-label]="n + ': ' + (k.label | translate)" (change)="flip(r.rule, l, k.key, $event.checked)" /></td> }
      <td>@if (!l.alarm && (l.step || l.i > 0)) { <button type="button" class="x" [attr.aria-label]="n + ': ' + ('LuaBuilder.Alarms.Drop' | translate)" (click)="drop(r.rule, l)">×</button> }</td></tr> }</tbody> }
  </table></div> } @else { <p class="hint">{{ 'LuaBuilder.Alarms.None' | translate }}</p> }`,
})
export class StepAlarms {
  protected readonly state = inject(BuilderState)
  protected readonly kinds = [{ key: 'sound', label: 'LuaBuilder.Alarms.Sound' }, { key: 'speech', label: 'LuaBuilder.Alarms.Speech' }, { key: 'vibration', label: 'LuaBuilder.Alarms.Vibration' }] as const
  /** Wert, bei dem gerade eine leere Zeile für eine weitere Warnung offen ist */
  protected readonly extra = signal<string | null>(null)
  protected readonly rows = computed(() => {
    const p = this.state.project(); if (!p) return []
    return alarmValues(p).flatMap((id) => {
      const def = valueDef(id), rule = alarmRule(p, id); if (!def || !rule) return []
      const n = rule.warns.length, open = !n || (this.extra() === id && n < WARN_MAX)
      const lines: Line[] = [...rule.warns.map((step, i) => ({ alarm: false, i, step })), ...(open ? [{ alarm: false, i: n, step: null }] : []), { alarm: true, i: 0, step: rule.alarm }]
      return [{ def, rule, wrong: alarmOrderWrong(rule), lines, room: !open && n < WARN_MAX }]
    })
  })
  protected unit(v: ValueDef): string { return unitText(v, this.state.language()) }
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
  protected drop(rule: AlarmRule, l: Line): void { this.extra.set(null); if (l.step) this.put(rule, l, null) }
  protected limit(rule: AlarmRule, l: Line, e: Event): void {
    const el = e.target as HTMLInputElement, at = el.valueAsNumber, p = this.state.project()!
    // Zweimal dieselbe Zahl wäre eine Warnung weniger: Eingabe zurücknehmen
    if (!l.alarm && rule.warns.some((s, i) => i !== l.i && s.at === at)) { el.value = String(l.step?.at ?? ''); return }
    if (!l.alarm) this.extra.set(null)
    this.put(rule, l, !Number.isFinite(at) ? null : l.step ? { ...l.step, at } : newStep(p, rule.value, at))
    // Beim Ordnen kann die Warnung in eine andere Zeile rücken: dieses Feld zeigt dann wieder seine eigene
    const now = this.rows().find((r) => r.def.id === rule.value)?.lines.find((x) => x.alarm === l.alarm && x.i === l.i); el.value = String(now?.step?.at ?? '')
  }
}

@Component({
  selector: 'lb-step-radio', imports: [TranslatePipe], changeDetection: ChangeDetectionStrategy.OnPush, styles: [CARD_STYLES, TABLE, `table { max-width: 620px; margin-bottom: 14px; } td:first-child { font-weight: 500; width: 40%; } td { padding: 10px 12px; } .info { background: var(--fs-info-bg, #e6f7ff); border: 1px solid var(--fs-info-border, #91caff); border-radius: 8px; padding: 12px 14px; max-width: 592px; font-size: 14px; }`],
  template: `<h2>{{ 'LuaBuilder.Radio.Title' | translate }}</h2><table><tbody>
    <tr><td>{{ 'LuaBuilder.Radio.Model' | translate }}</td><td>{{ models() }}</td></tr><tr><td>{{ 'LuaBuilder.Radio.Pages' | translate }}</td><td>{{ state.project()!.pages.length }}</td></tr>
    <tr><td>{{ 'LuaBuilder.Radio.Tiles' | translate }}</td><td>{{ tiles() }}</td></tr><tr><td>{{ 'LuaBuilder.Radio.Alarms' | translate }}</td><td>{{ alarms() }}</td></tr>
    <tr><td>{{ 'LuaBuilder.Radio.Heaviest' | translate }}</td><td>{{ state.heaviest()!.percent }} % · {{ 'LuaBuilder.Build.' + state.heaviest()!.level | translate }} ({{ 'LuaBuilder.Build.LoadHint' | translate }})</td></tr></tbody></table>
    <p class="info">{{ 'LuaBuilder.Radio.NotYet' | translate }}</p>`,
})
export class StepRadio {
  protected readonly state = inject(BuilderState)
  protected readonly models = computed(() => this.state.project()?.models.map((m) => this.state.text(MODEL_TYPES.find((t) => t.id === m)!.name)).join(', ') || '–')
  protected readonly tiles = computed(() => this.state.project()?.pages.reduce((n, s) => n + s.tiles.length, 0) ?? 0)
  protected readonly alarms = computed(() => { const p = this.state.project(); return p ? alarmValues(p).filter((id) => { const r = alarmRule(p, id); return r && (r.warns.length || r.alarm) }).length : 0 })
}
