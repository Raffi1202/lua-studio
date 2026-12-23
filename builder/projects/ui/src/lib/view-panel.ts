import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core'
import { TranslatePipe } from '@ngx-translate/core'
import { GRID, barSpan, screenOf, setBarSpan, setMarks, setScreen, type Screen } from '@lua-builder/core'
import { BuilderState } from './builder-state'
import { CARD_STYLES } from './styles'

/** Anzeige des ganzen Luas: Fenstergrösse, Breite und Lage der Alarmleiste, Striche */
@Component({
  selector: 'lb-view-panel', imports: [TranslatePipe], changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [CARD_STYLES, `:host { display: block; } .line { display: grid; grid-template-columns: 124px 1fr; gap: 8px; align-items: center; padding: 6px 0; font-size: 13px; } .line > span { color: var(--fs-text-secondary, #5A7292); } .row { display: flex; flex-wrap: wrap; gap: 6px; } .chip { padding: 7px 11px; font-size: 13px; } .gap { margin-left: 12px; } .hint { margin: 6px 0 0; }`],
  template: `
    <div class="line" role="group" data-help="view:size" [attr.aria-label]="'LuaBuilder.View.Size' | translate"><span>{{ 'LuaBuilder.View.Size' | translate }}</span><div class="row">@for (s of sizes; track s.id) { <button type="button" class="chip" [class.on]="screen().size === s.id" [attr.aria-pressed]="screen().size === s.id" (click)="change({ size: s.id })">{{ 'LuaBuilder.View.' + s.name | translate }}</button> }</div></div>
    <div class="line" role="group" data-help="bar:alarm" [attr.aria-label]="'LuaBuilder.View.alarm' | translate"><span>{{ 'LuaBuilder.View.alarm' | translate }}</span><div class="row">
      @for (w of widths; track w.w) { <button type="button" class="chip" [class.on]="alarm().w === w.w" [attr.aria-pressed]="alarm().w === w.w" (click)="width(w.w)">{{ w.name || ('LuaBuilder.View.Full' | translate) }}</button> }
      @if (alarm().w < columns) { @for (p of places; track p; let first = $first) { <button type="button" class="chip" [class.gap]="first" [class.on]="alarm().x === placeX(p)" [attr.aria-pressed]="alarm().x === placeX(p)" (click)="put(placeX(p), alarm().w)">{{ 'LuaBuilder.View.' + p | translate }}</button> } }</div></div>
    <div class="line" role="group" data-help="view:marks" [attr.aria-label]="'LuaBuilder.View.Marks' | translate"><span>{{ 'LuaBuilder.View.Marks' | translate }}</span><div class="row"><button type="button" class="chip" [class.on]="hidden()" [attr.aria-pressed]="hidden()" (click)="marks(false)">{{ 'LuaBuilder.View.Off' | translate }}</button><button type="button" class="chip" [class.on]="!hidden()" [attr.aria-pressed]="!hidden()" (click)="marks(true)">{{ 'LuaBuilder.View.On' | translate }}</button></div></div>
    <p class="hint">{{ 'LuaBuilder.View.Hint' | translate }}</p>`,
})
export class ViewPanel {
  private readonly state = inject(BuilderState)
  protected readonly columns = GRID.columns
  protected readonly sizes = [{ id: 'normal', name: 'Normal' }, { id: 'compact', name: 'Compact' }] as const
  protected readonly widths = [{ w: 6, name: '¼' }, { w: 12, name: '½' }, { w: 18, name: '¾' }, { w: 24, name: '' }] as const
  protected readonly places = ['Left', 'Middle', 'Right'] as const
  protected readonly screen = computed(() => screenOf(this.state.project()))
  protected readonly hidden = computed(() => !!this.state.project()?.hideMarks)
  protected readonly alarm = computed(() => barSpan(this.screen(), 'alarm'))
  protected change(c: Pick<Screen, 'size'>): void { this.state.change((p) => setScreen(p, c)) }
  protected marks(on: boolean): void { this.state.change((p) => setMarks(p, on)) }
  protected placeX(p: 'Left' | 'Middle' | 'Right', w = this.alarm().w): number { const r = GRID.columns - w; return p === 'Left' ? 0 : p === 'Right' ? r : Math.round(r / 2) }
  protected put(x: number, w: number): void { this.state.change((p) => setBarSpan(p, 'alarm', { x, w })) }
  /** Rechts angelegt bleibt rechts, mittig in der Mitte */
  protected width(w: number): void { const s = this.alarm(); this.put(!s.x ? 0 : s.x + s.w === GRID.columns ? GRID.columns - w : Math.round(s.x + (s.w - w) / 2), w) }
}
