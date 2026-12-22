import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core'
import { MatCheckboxModule } from '@angular/material/checkbox'
import { TranslatePipe } from '@ngx-translate/core'
import { MODEL_TYPES, alarmOrderWrong, alarmRule, alarmValues, setAlarm, unitText, valueDef, type AlarmRule, type ValueDef } from '@lua-builder/core'
import { BuilderState } from './builder-state'
import { CARD_STYLES } from './styles'

const TABLE = `table { width: 100%; border-collapse: collapse; background: var(--fs-bg-card, #fff); border-radius: 8px; box-shadow: 0 1px 3px rgba(27, 40, 68, .16); font-size: 14px; } th { text-align: left; font-weight: 600; padding: 10px 12px; background: var(--fs-table-header-bg, #fafafa); } td { padding: 6px 12px; border-top: 1px solid var(--fs-border-subtle, #f0f0f0); } td input[type=number] { width: 92px; } .unit { color: var(--fs-text-secondary, #5A7292); } .bad { color: var(--fs-error-fg, #DC2626); font-size: 13px; } .wrap { overflow-x: auto; }`

@Component({
  selector: 'lb-step-alarms', imports: [TranslatePipe, MatCheckboxModule], changeDetection: ChangeDetectionStrategy.OnPush, styles: [CARD_STYLES, TABLE],
  template: `<h2>{{ 'LuaBuilder.Alarms.Title' | translate }}</h2>
  @if (rows().length) { <p class="hint">{{ 'LuaBuilder.Alarms.Hint' | translate }}</p><div class="wrap"><table><thead><tr><th>{{ 'LuaBuilder.Alarms.Value' | translate }}</th><th></th><th>{{ 'LuaBuilder.Alarms.Orange' | translate }}</th><th>{{ 'LuaBuilder.Alarms.Red' | translate }}</th>@for (k of kinds; track k.key) { <th>{{ k.label | translate }}</th> }</tr></thead><tbody>
    @for (r of rows(); track r.def.id) { <tr><td>{{ state.text(r.def.name) }}@if (r.wrong) { <div class="bad" role="alert">{{ 'LuaBuilder.Alarms.Order' | translate }}</div> }</td><td class="unit">{{ (r.rule.below ? 'LuaBuilder.Alarms.below' : 'LuaBuilder.Alarms.above') | translate }}</td>
      <td><input type="number" step="any" [attr.aria-label]="state.text(r.def.name) + ' ' + ('LuaBuilder.Alarms.Orange' | translate)" [value]="r.rule.warn ?? ''" (change)="limit(r.rule, 'warn', $event)" /> <span class="unit">{{ unit(r.def) }}</span></td>
      <td><input type="number" step="any" [attr.aria-label]="state.text(r.def.name) + ' ' + ('LuaBuilder.Alarms.Red' | translate)" [value]="r.rule.alarm ?? ''" (change)="limit(r.rule, 'alarm', $event)" /> <span class="unit">{{ unit(r.def) }}</span></td>
      @for (k of kinds; track k.key) { <td><mat-checkbox [checked]="r.rule[k.key]" [aria-label]="k.label | translate" (change)="toggle(r.rule, k.key, $event.checked)" /></td> }</tr> }
  </tbody></table></div> } @else { <p class="hint">{{ 'LuaBuilder.Alarms.None' | translate }}</p> }`,
})
export class StepAlarms {
  protected readonly state = inject(BuilderState)
  protected readonly kinds = [{ key: 'color', label: 'LuaBuilder.Alarms.Color' }, { key: 'sound', label: 'LuaBuilder.Alarms.Sound' }, { key: 'speech', label: 'LuaBuilder.Alarms.Speech' }, { key: 'vibration', label: 'LuaBuilder.Alarms.Vibration' }] as const
  protected readonly rows = computed(() => {
    const p = this.state.project(); if (!p) return []
    return alarmValues(p).flatMap((id) => { const def = valueDef(id), rule = alarmRule(p, id); return def && rule ? [{ def, rule, wrong: alarmOrderWrong(rule) }] : [] })
  })
  protected unit(v: ValueDef): string { return unitText(v, this.state.language()) }
  protected set(rule: AlarmRule): void { this.state.change((p) => setAlarm(p, rule)) }
  protected toggle(rule: AlarmRule, key: 'color' | 'sound' | 'speech' | 'vibration', on: boolean): void { this.set({ ...rule, [key]: on }) }
  protected limit(rule: AlarmRule, key: 'warn' | 'alarm', e: Event): void { const x = (e.target as HTMLInputElement).valueAsNumber; this.set({ ...rule, [key]: Number.isFinite(x) ? x : null }) }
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
  protected readonly alarms = computed(() => { const p = this.state.project(); return p ? alarmValues(p).filter((id) => { const r = alarmRule(p, id); return r && (r.warn !== null || r.alarm !== null) }).length : 0 })
}
