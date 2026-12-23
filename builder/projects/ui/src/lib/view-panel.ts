import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core'
import { TranslatePipe } from '@ngx-translate/core'
import { GRID, barSpan, screenOf, setBarSpan, setMarks, setScreen, type BarId, type Screen } from '@lua-builder/core'
import { BuilderState } from './builder-state'
import { CARD_STYLES } from './styles'

/** Anzeige des ganzen Luas: Fenstergrösse, Alarm- und Flugphasenleiste mit Breite und Lage, Striche */
@Component({
  selector: 'lb-view-panel', imports: [TranslatePipe], changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [CARD_STYLES, `:host { display: block; } .line { display: grid; grid-template-columns: 124px 1fr; gap: 8px; align-items: center; padding: 6px 0; font-size: 13px; } .line > span { color: var(--fs-text-secondary, #5A7292); } .row { display: flex; flex-wrap: wrap; gap: 6px; } .chip { padding: 7px 11px; font-size: 13px; } .gap { margin-left: 12px; } .hint { margin: 6px 0 0; }`],
  template: `
    <div class="line" role="group" [attr.aria-label]="'LuaBuilder.View.Size' | translate"><span>{{ 'LuaBuilder.View.Size' | translate }}</span><div class="row">@for (s of sizes; track s.id) { <button type="button" class="chip" [class.on]="screen().size === s.id" [attr.aria-pressed]="screen().size === s.id" (click)="change({ size: s.id })">{{ 'LuaBuilder.View.' + s.name | translate }}</button> }</div></div>
    @for (b of bars(); track b.id) { <div class="line" role="group" [attr.aria-label]="'LuaBuilder.View.' + b.id | translate"><span>{{ 'LuaBuilder.View.' + b.id | translate }}</span><div class="row">
      <button type="button" class="chip" [class.on]="!b.shown" [attr.aria-pressed]="!b.shown" (click)="show(b.id, null)">{{ 'LuaBuilder.View.Off' | translate }}</button>
      @for (w of widths; track w.w) { <button type="button" class="chip" [class.on]="b.shown && b.span.w === w.w" [attr.aria-pressed]="b.shown && b.span.w === w.w" (click)="show(b.id, w.w)">{{ w.name || ('LuaBuilder.View.Full' | translate) }}</button> }
      @if (b.shown && b.span.w < columns) { @for (p of places; track p; let first = $first) { <button type="button" class="chip" [class.gap]="first" [class.on]="b.span.x === placeX(p, b.span.w)" [attr.aria-pressed]="b.span.x === placeX(p, b.span.w)" (click)="put(b.id, placeX(p, b.span.w), b.span.w)">{{ 'LuaBuilder.View.' + p | translate }}</button> } }</div></div> }
    <div class="line" role="group" [attr.aria-label]="'LuaBuilder.View.Marks' | translate"><span>{{ 'LuaBuilder.View.Marks' | translate }}</span><div class="row"><button type="button" class="chip" [class.on]="hidden()" [attr.aria-pressed]="hidden()" (click)="marks(false)">{{ 'LuaBuilder.View.Off' | translate }}</button><button type="button" class="chip" [class.on]="!hidden()" [attr.aria-pressed]="!hidden()" (click)="marks(true)">{{ 'LuaBuilder.View.On' | translate }}</button></div></div>
    @if (!screen().alarmBar) { <p class="hint">{{ 'LuaBuilder.Build.NoAlarmBar' | translate }}</p> }
    @if (screen().alarmBar || screen().phaseBar) { <p class="hint">{{ (screen().alarmBar && screen().phaseBar ? 'LuaBuilder.View.HintBoth' : 'LuaBuilder.View.Hint') | translate }}</p> }`,
})
export class ViewPanel {
  private readonly state = inject(BuilderState)
  protected readonly columns = GRID.columns
  protected readonly sizes = [{ id: 'normal', name: 'Normal' }, { id: 'compact', name: 'Compact' }] as const
  protected readonly widths = [{ w: 6, name: '¼' }, { w: 12, name: '½' }, { w: 18, name: '¾' }, { w: 24, name: '' }] as const
  protected readonly places = ['Left', 'Middle', 'Right'] as const
  protected readonly screen = computed(() => screenOf(this.state.project()))
  protected readonly hidden = computed(() => !!this.state.project()?.hideMarks)
  protected readonly bars = computed(() => { const s = this.screen(); return [{ id: 'alarm' as BarId, shown: s.alarmBar, span: barSpan(s, 'alarm') }, { id: 'phase' as BarId, shown: s.phaseBar, span: barSpan(s, 'phase') }] })
  protected change(c: Partial<Screen>): void { this.state.change((p) => setScreen(p, c)) }
  protected marks(on: boolean): void { this.state.change((p) => setMarks(p, on)) }
  protected placeX(p: 'Left' | 'Middle' | 'Right', w: number): number { const r = GRID.columns - w; return p === 'Left' ? 0 : p === 'Right' ? r : Math.round(r / 2) }
  protected put(id: BarId, x: number, w: number): void { this.state.change((p) => setBarSpan(p, id, { x, w })) }
  /** Ausschalten oder mit dieser Breite zeigen; rechts angelegte Leisten bleiben rechts, mittige in der Mitte */
  protected show(id: BarId, w: number | null): void {
    this.change(id === 'alarm' ? { alarmBar: w !== null } : { phaseBar: w !== null }); if (w === null) return
    const s = barSpan(this.screen(), id); this.put(id, !s.x ? 0 : s.x + s.w === GRID.columns ? GRID.columns - w : Math.round(s.x + (s.w - w) / 2), w)
  }
}
