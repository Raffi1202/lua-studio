import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core'
import { TranslatePipe } from '@ngx-translate/core'
import { GRID, PHASES_MAX, PHASE_MAX, PHASE_NAME, barSpan, colorsOf, movePhase, phasesOf, screenOf, setBarSpan, setMarks, setPhaseHeight, setPhaseText, setPhases, setScreen, showPhase, type BarId, type FlightPhase, type Screen } from '@lua-builder/core'
import { BuilderState } from './builder-state'
import { CARD_STYLES } from './styles'

/** Anzeige des ganzen Luas: Fenstergrösse, Alarm- und Flugphasenleiste mit Breite und Lage, Striche */
@Component({
  selector: 'lb-view-panel', imports: [TranslatePipe], changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [CARD_STYLES, `:host { display: block; } .line { display: grid; grid-template-columns: 124px 1fr; gap: 8px; align-items: center; padding: 6px 0; font-size: 13px; } .line > span { color: var(--fs-text-secondary, #5A7292); } .row { display: flex; flex-wrap: wrap; gap: 6px; } .chip { padding: 7px 11px; font-size: 13px; } .gap { margin-left: 12px; } .hint { margin: 6px 0 0; } .sub { padding-left: 12px; } .line.top { align-items: start; } .line.top > span { padding-top: 8px; } .list { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 6px 10px; margin-bottom: 8px; } .phase { display: flex; gap: 6px; align-items: center; min-width: 0; } .phase input[type=color] { width: 38px; height: 30px; padding: 2px; cursor: pointer; } .phase input[type=text] { flex: 1; min-width: 0; width: 100px; padding: 6px 8px; font-size: 13px; } .x { border: 0; background: none; font-size: 16px; cursor: pointer; color: inherit; padding: 4px 8px; }`],
  template: `
    <div class="line" role="group" [attr.aria-label]="'LuaBuilder.View.Size' | translate"><span>{{ 'LuaBuilder.View.Size' | translate }}</span><div class="row">@for (s of sizes; track s.id) { <button type="button" class="chip" [class.on]="screen().size === s.id" [attr.aria-pressed]="screen().size === s.id" (click)="change({ size: s.id })">{{ 'LuaBuilder.View.' + s.name | translate }}</button> }</div></div>
    @for (b of bars(); track b.id) { <div class="line" role="group" [attr.aria-label]="'LuaBuilder.View.' + b.id | translate"><span>{{ 'LuaBuilder.View.' + b.id | translate }}</span><div class="row">
      @if (b.id === 'phase') { <button type="button" class="chip" [class.on]="!b.shown" [attr.aria-pressed]="!b.shown" (click)="show(b.id, null)">{{ 'LuaBuilder.View.Off' | translate }}</button> }
      @for (w of widths; track w.w) { <button type="button" class="chip" [class.on]="b.shown && b.span.w === w.w" [attr.aria-pressed]="b.shown && b.span.w === w.w" (click)="show(b.id, w.w)">{{ w.name || ('LuaBuilder.View.Full' | translate) }}</button> }
      @if (b.shown && b.span.w < columns) { @for (p of places; track p; let first = $first) { <button type="button" class="chip" [class.gap]="first" [class.on]="b.span.x === placeX(p, b.span.w)" [attr.aria-pressed]="b.span.x === placeX(p, b.span.w)" (click)="put(b.id, placeX(p, b.span.w), b.span.w)">{{ 'LuaBuilder.View.' + p | translate }}</button> } }</div></div> }
    @if (screen().phase; as f) {
      <div class="line" role="group" [attr.aria-label]="'LuaBuilder.View.Place' | translate"><span class="sub">{{ 'LuaBuilder.View.Place' | translate }}</span><div class="row"><button type="button" class="chip" (click)="move(-1)">↑ {{ 'LuaBuilder.View.Up' | translate }}</button><button type="button" class="chip" (click)="move(1)">↓ {{ 'LuaBuilder.View.Down' | translate }}</button></div></div>
      <div class="line" role="group" [attr.aria-label]="'LuaBuilder.View.Height' | translate"><span class="sub">{{ 'LuaBuilder.View.Height' | translate }}</span><div class="row">@for (h of heights; track h) { <button type="button" class="chip" [class.on]="f.h === h" [attr.aria-pressed]="f.h === h" (click)="height(h)">{{ h }}</button> }</div></div>
      <div class="line" role="group" [attr.aria-label]="'LuaBuilder.View.Text' | translate"><span class="sub">{{ 'LuaBuilder.View.Text' | translate }}</span><div class="row">@for (t of texts; track t.x) { <button type="button" class="chip" [class.on]="(f.text ?? 1) === t.x" [attr.aria-pressed]="(f.text ?? 1) === t.x" (click)="text(t.x)">{{ 'LuaBuilder.View.' + t.name | translate }}</button> }</div></div>
      <div class="line top" role="group" [attr.aria-label]="'LuaBuilder.View.Phases' | translate"><span class="sub">{{ 'LuaBuilder.View.Phases' | translate }}</span><div><div class="list">
        @for (p of phases(); track $index; let i = $index) { <div class="phase"><input type="color" [attr.aria-label]="p.name + ': ' + ('LuaBuilder.Alarms.Color' | translate)" [value]="p.color ?? green()" (input)="phase(i, { color: $any($event.target).value })" /><input type="text" [attr.aria-label]="('LuaBuilder.View.PhaseName' | translate) + ' ' + (i + 1)" [attr.maxlength]="nameMax" [value]="p.name" (change)="rename(i, $event)" />@if (phases().length > 1) { <button type="button" class="x" [attr.aria-label]="p.name + ': ' + ('LuaBuilder.View.DropPhase' | translate)" (click)="drop(i)">×</button> }</div> }</div>
        @if (phases().length < phasesMax) { <button type="button" class="chip" (click)="add()">+ {{ 'LuaBuilder.View.AddPhase' | translate }}</button> }<p class="hint">{{ 'LuaBuilder.View.PhaseHint' | translate }}</p></div></div>
    }
    <div class="line" role="group" [attr.aria-label]="'LuaBuilder.View.Marks' | translate"><span>{{ 'LuaBuilder.View.Marks' | translate }}</span><div class="row"><button type="button" class="chip" [class.on]="hidden()" [attr.aria-pressed]="hidden()" (click)="marks(false)">{{ 'LuaBuilder.View.Off' | translate }}</button><button type="button" class="chip" [class.on]="!hidden()" [attr.aria-pressed]="!hidden()" (click)="marks(true)">{{ 'LuaBuilder.View.On' | translate }}</button></div></div>
    <p class="hint">{{ (screen().phase ? 'LuaBuilder.View.HintBoth' : 'LuaBuilder.View.Hint') | translate }}</p>`,
})
export class ViewPanel {
  private readonly state = inject(BuilderState)
  protected readonly columns = GRID.columns
  protected readonly sizes = [{ id: 'normal', name: 'Normal' }, { id: 'compact', name: 'Compact' }] as const
  protected readonly widths = [{ w: 6, name: '¼' }, { w: 12, name: '½' }, { w: 18, name: '¾' }, { w: 24, name: '' }] as const
  protected readonly places = ['Left', 'Middle', 'Right'] as const
  protected readonly screen = computed(() => screenOf(this.state.project()))
  protected readonly hidden = computed(() => !!this.state.project()?.hideMarks)
  protected readonly bars = computed(() => { const s = this.screen(); return [{ id: 'alarm' as BarId, shown: true, span: barSpan(s, 'alarm') }, { id: 'phase' as BarId, shown: !!s.phase, span: barSpan(s, 'phase') }] })
  protected readonly heights = [1, 2, 3, 4, 5, 6].slice(0, PHASE_MAX)
  protected readonly texts = [{ x: 0.7, name: 'Small' }, { x: 1, name: 'Middling' }, { x: 1.5, name: 'Large' }, { x: 2.2, name: 'Huge' }] as const
  protected readonly nameMax = PHASE_NAME
  protected readonly phasesMax = PHASES_MAX
  protected readonly phases = computed(() => phasesOf(this.state.project(), this.state.language()))
  protected readonly green = computed(() => colorsOf(this.state.project()).ok)
  protected move(way: number): void { this.state.change((p) => movePhase(p, way)) }
  protected height(h: number): void { this.state.change((p) => setPhaseHeight(p, h)) }
  protected text(x: number): void { this.state.change((p) => setPhaseText(p, x)) }
  protected phase(i: number, c: Partial<FlightPhase>): void { const list = this.phases(); this.state.change((p) => setPhases(p, list.map((x, k) => (k === i ? { ...x, ...c } : x)))) }
  protected rename(i: number, e: Event): void { const el = e.target as HTMLInputElement, name = el.value.trim(); if (name) this.phase(i, { name }); else el.value = this.phases()[i].name }
  protected drop(i: number): void { const list = this.phases(); this.state.change((p) => setPhases(p, list.filter((_, k) => k !== i))) }
  protected add(): void { const list = this.phases(); this.state.change((p) => setPhases(p, [...list, { name: `${this.state.text({ de: 'Phase', en: 'Mode' })} ${list.length + 1}` }])) }
  protected change(c: Pick<Screen, 'size'>): void { this.state.change((p) => setScreen(p, c)) }
  protected marks(on: boolean): void { this.state.change((p) => setMarks(p, on)) }
  protected placeX(p: 'Left' | 'Middle' | 'Right', w: number): number { const r = GRID.columns - w; return p === 'Left' ? 0 : p === 'Right' ? r : Math.round(r / 2) }
  protected put(id: BarId, x: number, w: number): void { this.state.change((p) => setBarSpan(p, id, { x, w })) }
  /** Die Alarmleiste ist Pflicht. Flugphasenleiste ausschalten oder mit dieser Breite zeigen; rechts angelegte Leisten bleiben rechts, mittige in der Mitte */
  protected show(id: BarId, w: number | null): void {
    if (id === 'phase') this.state.change((p) => showPhase(p, w !== null)); if (w === null) return
    const s = barSpan(this.screen(), id); this.put(id, !s.x ? 0 : s.x + s.w === GRID.columns ? GRID.columns - w : Math.round(s.x + (s.w - w) / 2), w)
  }
}
