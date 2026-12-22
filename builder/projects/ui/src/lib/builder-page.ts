import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { TranslatePipe } from '@ngx-translate/core'
import type { Project } from '@lua-builder/core'
import { BuilderState, STEPS, type Step } from './builder-state'
import { PagePreview } from './page-preview'
import { StepEquipment, StepModel, StepTemplate } from './step-start'
import { StepBuild } from './step-build'
import { StepAlarms, StepRadio } from './step-finish'
import { CARD_STYLES } from './styles'

/** Ganze Seite «Lua Builder»: Projektliste und Assistent. Braucht nur provideLuaBuilder(…) und ngx-translate. */
@Component({
  selector: 'lb-builder-page', providers: [BuilderState], changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatButtonModule, TranslatePipe, PagePreview, StepModel, StepEquipment, StepTemplate, StepBuild, StepAlarms, StepRadio],
  styles: [CARD_STYLES, `
    :host { display: block; padding: 20px; color: var(--fs-text-primary, #1B2844); font-family: Roboto, Helvetica, Arial, sans-serif; font-size: 15px; }
    .head { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-bottom: 16px; } .head h2 { margin: 0; } .head input { font-weight: 500; font-size: 16px; width: 240px; } .push { margin-left: auto; }
    .steps { display: flex; gap: 6px; margin: 0 0 20px; padding: 0; list-style: none; flex-wrap: wrap; } .steps li { flex: 1; min-width: 84px; }
    .steps button { width: 100%; font: 500 14px/1.3 inherit; font-family: inherit; font-size: clamp(12px, 1.6vw, 14px); padding: 8px 2px; border: 0; border-bottom: 3px solid #d3dbe5; background: none; color: var(--fs-text-secondary, #5A7292); cursor: pointer; } .steps .past { border-color: var(--fs-success-fg, #0E8040); } .steps .now { border-color: var(--fs-brand, #2563EB); color: var(--fs-text-primary, #1B2844); }
    .foot { display: flex; justify-content: space-between; margin-top: 22px; } .err { color: var(--fs-error-fg, #DC2626); font-size: 14px; } .item { position: relative; display: grid; } .count { color: var(--fs-text-secondary, #5A7292); font-size: 13px; font-weight: 400; }`],
  template: `
  @if (state.saveError()) { <p class="err" role="alert">{{ 'LuaBuilder.SaveError' | translate }}</p> }
  @if (state.dropped()) { <div class="note" role="status">{{ 'LuaBuilder.Dropped' | translate: { count: state.dropped() } }}</div> }
  @if (state.project(); as p) {
    <div class="head"><button mat-stroked-button type="button" (click)="state.open(null)">{{ 'LuaBuilder.Projects' | translate }}</button>
      <input [value]="p.name" maxlength="40" [attr.aria-label]="'LuaBuilder.ProjectName' | translate" (change)="rename($event)" />
      <button mat-button type="button" class="push" (click)="ask.set(p.id)">{{ 'LuaBuilder.DeleteProject' | translate }}</button></div>
    @if (ask() === p.id) { <div class="note" role="alert"><span>{{ 'LuaBuilder.DeleteAsk' | translate: { name: p.name } }}</span><button mat-flat-button type="button" (click)="remove(p)">{{ 'LuaBuilder.Yes' | translate }}</button><button mat-button type="button" (click)="ask.set(null)">{{ 'LuaBuilder.No' | translate }}</button></div> }
    <ol class="steps">@for (s of steps; track s; let i = $index) { <li><button type="button" [class.now]="s === state.step()" [class.past]="i < index()" [attr.aria-current]="s === state.step() ? 'step' : null" (click)="go(s)">{{ i + 1 }}. {{ 'LuaBuilder.Steps.' + s | translate }}</button></li> }</ol>
    @switch (state.step()) { @case ('model') { <lb-step-model /> } @case ('equipment') { <lb-step-equipment /> } @case ('template') { <lb-step-template /> } @case ('build') { <lb-step-build /> } @case ('alarms') { <lb-step-alarms /> } @case ('radio') { <lb-step-radio /> } }
    <div class="foot"><button mat-stroked-button type="button" [disabled]="index() === 0" (click)="go(steps[index() - 1])">{{ 'LuaBuilder.Back' | translate }}</button>@if (index() < steps.length - 1) { <button mat-flat-button type="button" (click)="go(steps[index() + 1])">{{ 'LuaBuilder.Next' | translate }}</button> }</div>
  } @else {
    <div class="head"><h2>{{ 'LuaBuilder.Projects' | translate }}</h2><button mat-flat-button type="button" class="push" (click)="state.create()">+ {{ 'LuaBuilder.NewProject' | translate }}</button></div>
    @if (state.projects().length) { <div class="cards wide">@for (p of state.projects(); track p.id) { <button type="button" class="card" (click)="state.open(p.id)"><lb-page-preview [tiles]="p.pages[0].tiles" /><span class="name">{{ p.name }} <span class="count">· {{ p.pages.length }} {{ (p.pages.length === 1 ? 'LuaBuilder.Build.Page' : 'LuaBuilder.Radio.Pages') | translate }}</span></span></button> }</div> }
    @else { <p class="hint">{{ 'LuaBuilder.NoProjects' | translate }}</p> }
  }`,
})
export class BuilderPage {
  protected readonly state = inject(BuilderState)
  protected readonly steps = STEPS
  protected readonly ask = signal<string | null>(null)
  constructor() {
    void this.state.start()
    const save = () => this.state.flush()
    addEventListener('pagehide', save)
    inject(DestroyRef).onDestroy(() => { removeEventListener('pagehide', save); save() })
  }
  protected index(): number { return STEPS.indexOf(this.state.step()) }
  protected go(s: Step): void { this.state.tileId.set(null); this.state.step.set(s) }
  protected rename(e: Event): void { const el = e.target as HTMLInputElement, name = el.value.trim(); if (name) this.state.change((p) => ({ ...p, name })); else el.value = this.state.project()!.name }
  protected remove(p: Project): void { this.ask.set(null); void this.state.delete(p.id) }
}
