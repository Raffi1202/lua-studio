import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { TranslatePipe } from '@ngx-translate/core'
import { answerCells, checkBeforeLoad, forProject, resetAlarm, setEquipment, valueDef, type LoadIssue } from '@lua-builder/core'
import { BuilderState, type Step } from './builder-state'
import { RadioModels } from './radio-models'
import { CARD_STYLES } from './styles'

/** Kontrolle vor dem Laden: was am gewählten Modell fehlt, mit dem Weg zur Lösung. Rot sperrt das Laden, der Rest sind Hinweise. */
@Component({
  selector: 'lb-load-check', imports: [TranslatePipe, MatButtonModule], changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [CARD_STYLES, `:host { display: block; max-width: 620px; margin-bottom: 14px; } .item { display: flex; flex-wrap: wrap; gap: 8px 12px; align-items: center; padding: 10px 14px; border: 1px solid var(--fs-warning-border, #ffd591); border-left-width: 5px; border-radius: 8px; background: var(--fs-warning-bg, #fff7e6); font-size: 14px; margin-bottom: 8px; } .item > span { flex: 1 1 300px; } .item.stop { border-color: var(--fs-error-fg, #DC2626); background: var(--fs-error-bg, #fff1f0); } .item input { width: 70px; padding: 6px 8px; } .good { color: var(--fs-success-fg, #0E8040); font-size: 14px; margin: 0; } label { display: flex; gap: 6px; align-items: center; }`],
  template: `<div data-help="radio:before"><h3>{{ 'LuaBuilder.Check.Title' | translate }}</h3>
  @for (i of issues(); track i.kind) { <div class="item" [class.stop]="i.block" [attr.data-kind]="i.kind" [attr.role]="i.block ? 'alert' : null"><span>{{ 'LuaBuilder.Check.' + i.kind | translate: { names: names(i) } }}</span>
    @if (i.kind === 'cellsHeli' || i.kind === 'device') { <button mat-stroked-button type="button" (click)="device('1')">{{ 'LuaBuilder.Check.Rotorflight' | translate }}</button> }
    @if (i.kind === 'device') { <button mat-stroked-button type="button" (click)="device('0')">{{ 'LuaBuilder.Check.OtherSystem' | translate }}</button> }
    @if (i.kind.startsWith('cells')) { <label>{{ 'LuaBuilder.Check.Cells' | translate }} <input type="number" min="1" max="24" step="1" [attr.aria-label]="'LuaBuilder.Check.Cells' | translate" (change)="cells(i, $any($event.target))" /></label> }
    @else if (i.kind === 'alarm') { <button mat-stroked-button type="button" (click)="again(i)">{{ 'LuaBuilder.Check.AlarmOn' | translate }}</button><button mat-button type="button" (click)="state.step.set('alarms')">{{ 'LuaBuilder.Check.Show' | translate }}</button> }
    @else if (way(i); as s) { <button mat-stroked-button type="button" (click)="state.step.set(s)">{{ 'LuaBuilder.Check.Show' | translate }}</button> }</div> }
  @empty { <p class="good" role="status">{{ (models.model() ? 'LuaBuilder.Check.Good' : 'LuaBuilder.Check.GoodPlain') | translate }}</p> }
  @if (!models.model() && models.possible) { <p class="hint">{{ 'LuaBuilder.Check.NoModel' | translate }}</p> }</div>`,
})
export class LoadCheck {
  protected readonly state = inject(BuilderState)
  protected readonly models = inject(RadioModels)
  protected readonly issues = computed(() => { const p = this.state.project(); return p ? checkBeforeLoad(p, this.models.known(p.id)) : [] })
  protected names(i: LoadIssue): string { const p = this.state.project()!; return i.values.flatMap((id) => { const v = valueDef(id); return v ? [this.state.text(forProject(v, p).name)] : [] }).join(', ') }
  protected way(i: LoadIssue): Step | null { return i.kind === 'sensor' || i.kind === 'several' ? 'equipment' : null }
  protected cells(i: LoadIssue, el: HTMLInputElement): void { const n = el.valueAsNumber; if (n >= 1 && n <= 24 && Number.isInteger(n)) this.state.change((p) => answerCells(p, i, n)); else el.value = '' }
  protected device(value: string): void { this.state.change((p) => setEquipment(p, 'device', value)) }
  protected again(i: LoadIssue): void { this.state.change((p) => i.values.reduce(resetAlarm, p)) }
}
