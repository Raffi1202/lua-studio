import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal, signal } from '@angular/core'
import { TranslatePipe } from '@ngx-translate/core'
import { CURVE_MAX, addCurveRow, chosenCells, curveOf, dropCurveRow, editCurve, hasFlightBattery, ownCurve, percentFrom, setCurve, setPercentFrom, type PercentFrom } from '@lua-builder/core'
import { BuilderState } from './builder-state'
import { CARD_STYLES } from './styles'

/** Ausrüstung: woraus Akku % kommt und welche Zellenspannung wie viel Prozent ist */
@Component({
  selector: 'lb-percent', imports: [TranslatePipe], changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [CARD_STYLES, `:host { display: block; } fieldset .hint { margin: 8px 0 12px; } table { border-collapse: collapse; font-size: 14px; } th { text-align: left; font-weight: 600; padding: 4px 14px 6px 0; } td { padding: 3px 14px 3px 0; } td input { width: 84px; box-sizing: border-box; padding: 6px 8px; } .fixed { color: var(--fs-text-secondary, #5A7292); } .row { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; } .chip { padding: 7px 11px; font-size: 13px; } .x { border: 0; background: none; font-size: 16px; cursor: pointer; color: var(--fs-text-secondary, #5A7292); padding: 3px 6px; } .x:focus-visible { outline: 3px solid var(--fs-brand-hover, #5FA0F8); } .bad { color: var(--fs-error-fg, #DC2626); font-size: 13px; margin: 8px 0 0; }`],
  template: `@if (has()) { <h3>{{ 'LuaBuilder.Percent.Title' | translate }}</h3>
    <fieldset data-help="eq:percent"><legend>{{ 'LuaBuilder.Percent.From' | translate }}</legend><div class="chips">@for (f of ways; track f.id) { <button type="button" class="chip" [class.on]="from() === f.id" [attr.aria-pressed]="from() === f.id" (click)="choose(f.id)">{{ 'LuaBuilder.Percent.' + f.key | translate }}</button> }</div>
      <p class="hint">{{ 'LuaBuilder.Percent.' + ways[from() - 1].key + 'Hint' | translate }}</p>
      @if (from() !== 2) { <button type="button" class="chip" data-help="eq:curve" [class.on]="open()" [attr.aria-expanded]="open()" (click)="open.set(!open())">{{ 'LuaBuilder.Percent.Table' | translate }}</button> }</fieldset>
    @if (from() !== 2 && open()) { <div data-help="eq:curve"><table><thead><tr><th>{{ 'LuaBuilder.Percent.Cell' | translate }}</th>@if (cells() > 1) { <th>{{ 'LuaBuilder.Percent.Pack' | translate: { cells: cells() } }}</th> }<th>%</th><th></th></tr></thead><tbody>
      @for (r of curve(); track $index; let i = $index; let first = $first; let last = $last) { <tr><td><input type="number" step="0.01" [value]="r[0].toFixed(2)" [attr.aria-label]="('LuaBuilder.Percent.Cell' | translate) + ' ' + (i + 1)" (change)="edit(i, 'volt', $event)" /></td>@if (cells() > 1) { <td class="fixed">{{ (r[0] * cells()).toFixed(2) }} V</td> }
        <td>@if (first || last) { <span class="fixed">{{ r[1] }} · {{ (first ? 'LuaBuilder.Percent.Empty' : 'LuaBuilder.Percent.Full') | translate }}</span> } @else { <input type="number" step="1" min="0" max="100" [value]="r[1]" [attr.aria-label]="'% ' + (i + 1)" (change)="edit(i, 'percent', $event)" /> }</td>
        <td>@if (!first && !last) { <button type="button" class="x" [attr.aria-label]="('LuaBuilder.Percent.Drop' | translate) + ' ' + (i + 1)" (click)="drop(i)">×</button> }</td></tr> }</tbody></table>
      @if (bad()) { <p class="bad" role="alert">{{ 'LuaBuilder.Percent.Bad' | translate }}</p> }
      <div class="row">@if (curve().length < max) { <button type="button" class="chip" (click)="add()">+ {{ 'LuaBuilder.Percent.Row' | translate }}</button> }@if (own()) { <button type="button" class="chip" (click)="reset()">{{ 'LuaBuilder.Percent.Reset' | translate }}</button> }</div></div> } }`,
})
export class PercentPanel {
  private readonly state = inject(BuilderState)
  protected readonly ways = [{ id: 1, key: 'Auto' }, { id: 2, key: 'Sensor' }, { id: 3, key: 'Used' }, { id: 4, key: 'Volt' }] as const
  protected readonly max = CURVE_MAX
  protected readonly has = computed(() => { const p = this.state.project(); return !!p && hasFlightBattery(p) })
  protected readonly from = computed(() => { const p = this.state.project(); return p ? percentFrom(p) : 1 })
  protected readonly curve = computed(() => { const p = this.state.project(); return p ? curveOf(p) : [] })
  protected readonly own = computed(() => { const p = this.state.project(); return !!p && !!ownCurve(p) })
  /** Offen, wenn sie zählt oder schon geändert ist */
  protected readonly open = linkedSignal({ source: () => ({ id: this.state.openId(), volt: this.from() === 4 }), computation: (s) => s.volt || this.own() })
  protected readonly cells = computed(() => { const p = this.state.project(); return (p && chosenCells(p, 'cellVoltage')) || 0 })
  protected readonly bad = signal(false)
  protected choose(f: PercentFrom): void { this.state.change((p) => setPercentFrom(p, f)) }
  protected edit(i: number, what: 'volt' | 'percent', e: Event): void {
    const el = e.target as HTMLInputElement, next = editCurve(this.curve(), i, { [what]: el.valueAsNumber }); this.bad.set(!next)
    if (next) this.state.change((p) => setCurve(p, next))
    const r = this.curve()[i]; el.value = what === 'volt' ? r[0].toFixed(2) : String(r[1])
  }
  protected add(): void { this.bad.set(false); this.state.change((p) => { const c = addCurveRow(curveOf(p)); return c ? setCurve(p, c) : p }) }
  protected drop(i: number): void { this.bad.set(false); this.state.change((p) => setCurve(p, dropCurveRow(curveOf(p), i))) }
  protected reset(): void { this.bad.set(false); this.state.change((p) => setCurve(p, null)) }
}
