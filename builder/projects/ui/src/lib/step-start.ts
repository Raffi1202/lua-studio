import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { TranslatePipe } from '@ngx-translate/core'
import { MODEL_TYPES, applyTemplate, equipmentGroups, equipmentValue, screenOf, templatesFor, toggleModel, type EquipmentQuestion, type ModelType, type Project } from '@lua-builder/core'
import { BuilderState } from './builder-state'
import { PagePreview } from './page-preview'
import { TileView } from './tile-view'
import { CARD_STYLES } from './styles'

const SHOW: Readonly<Record<string, readonly [string, 'ring' | 'bar' | 'number' | 'status']>> = { electric: ['batteryPct', 'bar'], heli: ['governor', 'status'], jet: ['egt', 'ring'], glider: ['altitude', 'ring'], dlg: ['launchHeight', 'number'], gas: ['cylinderMax', 'ring'] }

@Component({
  selector: 'lb-step-model', imports: [TileView, TranslatePipe], changeDetection: ChangeDetectionStrategy.OnPush, styles: CARD_STYLES,
  template: `<h2>{{ 'LuaBuilder.Model.Title' | translate }}</h2><p class="hint">{{ 'LuaBuilder.Model.Hint' | translate }}</p>
  <div class="cards">@for (m of types; track m.id) {
    <button type="button" class="card" [class.on]="has(m.id)" [attr.aria-pressed]="has(m.id)" (click)="toggle(m.id)">
      <span class="pic">@if (show[m.id]; as s) { <lb-tile [value]="s[0]" [view]="s[1]" [w]="s[1] === 'ring' ? 170 : 220" [h]="s[1] === 'ring' ? 170 : 110" /> } @else { <span class="plus" aria-hidden="true">+</span> }</span>
      <span class="name">{{ state.text(m.name) }}</span>
    </button> }</div>`,
})
export class StepModel {
  protected readonly state = inject(BuilderState)
  protected readonly types = MODEL_TYPES
  protected readonly show = SHOW
  protected has(m: ModelType): boolean { return this.state.project()?.models.includes(m) ?? false }
  protected toggle(m: ModelType): void { this.state.change((p) => toggleModel(p, m)) }
}

@Component({
  selector: 'lb-step-equipment', imports: [TranslatePipe], changeDetection: ChangeDetectionStrategy.OnPush, styles: CARD_STYLES,
  template: `<h2 class="gap">{{ 'LuaBuilder.Equipment.Title' | translate }}</h2>
  @for (g of groups(); track g.id) { @if (groups().length > 1) { <h3>{{ state.text(g.name) }}</h3> } <div class="group">@for (q of g.questions; track q.id) {
    <fieldset [class.compact]="q.compact"><legend>{{ state.text(q.name) }}</legend>
      @if (q.compact) { <select [attr.aria-label]="state.text(q.name)" (change)="set(q, $any($event.target).value)">@for (o of q.options; track o.value) { <option [value]="o.value" [selected]="value(q) === o.value">{{ state.text(o.name) }}</option> }</select> }
      @else if (q.options) { <div class="chips">@for (o of q.options; track o.value) { <button type="button" class="chip" [class.on]="value(q) === o.value" [attr.aria-pressed]="value(q) === o.value" (click)="set(q, o.value)">{{ state.text(o.name) }}</button> }</div> }
      @else { <label class="num"><input type="number" [attr.aria-label]="state.text(q.name)" [min]="q.min ?? 0" [max]="q.max ?? 99999" [step]="q.step ?? 1" [value]="value(q)" (change)="number(q, $event)" /> {{ q.unit }}</label> }
    </fieldset>
  }</div> }`,
})
export class StepEquipment {
  protected readonly state = inject(BuilderState)
  protected readonly groups = computed(() => { const p = this.state.project(); return p ? equipmentGroups(p) : [] })
  protected value(q: EquipmentQuestion): string { return String(equipmentValue(q, this.state.project()?.equipment[q.id])) }
  protected set(q: EquipmentQuestion, v: string | number): void { this.state.change((p) => ({ ...p, equipment: { ...p.equipment, [q.id]: v } })) }
  protected number(q: EquipmentQuestion, e: Event): void {
    const el = e.target as HTMLInputElement, v = equipmentValue(q, el.value)
    el.value = String(v); this.set(q, v)
  }
}

@Component({
  selector: 'lb-step-template', imports: [PagePreview, TranslatePipe, MatButtonModule], changeDetection: ChangeDetectionStrategy.OnPush, styles: CARD_STYLES,
  template: `<h2>{{ 'LuaBuilder.Template.Title' | translate }}</h2><p class="hint">{{ 'LuaBuilder.Template.Hint' | translate }}</p>
  @if (ask() !== undefined) { <div class="note" role="alert"><span>{{ 'LuaBuilder.Template.Replace' | translate }}</span><button mat-flat-button type="button" (click)="apply(ask()!)">{{ 'LuaBuilder.Template.ReplaceYes' | translate }}</button><button mat-button type="button" (click)="ask.set(undefined)">{{ 'LuaBuilder.No' | translate }}</button></div> }
  <div class="cards wide">
    <button type="button" class="card" [class.on]="chosen('')" [attr.aria-pressed]="chosen('')" (click)="choose('')"><lb-page-preview [tiles]="[]" /><span class="name">{{ 'LuaBuilder.Template.Empty' | translate }}</span></button>
    @for (t of templates(); track t.id) { <button type="button" class="card" [class.on]="chosen(t.id)" [attr.aria-pressed]="chosen(t.id)" (click)="choose(t.id)">@let q = with(t.id); <lb-page-preview [tiles]="q.pages[0].tiles" [screen]="screen(q)" [project]="q" /><span class="name">{{ label(t.model) }}{{ state.text(t.name) }}</span></button> }
  </div>`,
})
export class StepTemplate {
  protected readonly state = inject(BuilderState)
  protected readonly ask = signal<string | undefined>(undefined)
  protected readonly templates = computed(() => templatesFor(this.state.project()?.models ?? []))
  protected readonly screen = screenOf
  private readonly shown = computed(() => { const p = this.state.project()!; return new Map(this.templates().map((t) => [t.id, applyTemplate(p, t.id)])) })
  protected with(id: string): Project { return this.shown().get(id)! }
  protected label(model: string): string { const m = this.state.project()?.models ?? []; return m.length === 1 && m[0] !== 'free' ? '' : `${MODEL_TYPES.find((t) => t.id === model)?.name.de ?? ''} · ` }
  protected chosen(id: string): boolean { return (this.state.project()?.template ?? '') === id }
  /** Nachfragen, sobald auf Seite 1 schon etwas liegt */
  protected choose(id: string): void { if (this.state.project()?.pages[0].tiles.length) this.ask.set(id); else this.apply(id) }
  protected apply(id: string): void { this.ask.set(undefined); this.state.tileId.set(null); this.state.change((p) => applyTemplate(p, id || null)) }
}
