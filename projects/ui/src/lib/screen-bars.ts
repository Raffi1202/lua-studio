import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core'
import { alarmRule, drawBars, headerOf, phasesOf, calmSample, valueDef, withPhases, type BarsNow, type Palette, type ProjectState, type ScreenLayout } from '@lua-studio/core'
import { StudioState } from './studio-state'

/** Kopfleiste und wahlweise Alarm- und Flugphasenleiste, liegt hinter den Kacheln über das ganze Display */
@Component({
  selector: 'lb-screen-bars', changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg [attr.viewBox]="'0 0 ' + layout().w + ' ' + layout().h" aria-hidden="true">
    @for (i of items(); track $index) {
      @if (i.t === 'rect') { <svg:rect [attr.x]="i.x" [attr.y]="i.y" [attr.width]="i.w" [attr.height]="i.h" [attr.rx]="i.r" [attr.fill]="i.fill" /> }
      @else if (i.t === 'text') { <svg:text [attr.x]="i.x" [attr.y]="i.y" [attr.fill]="i.fill" [attr.font-size]="i.size" [attr.text-anchor]="i.anchor" [attr.textLength]="i.width || null" lengthAdjust="spacingAndGlyphs">{{ i.text }}</svg:text> }
    }</svg>`,
  styles: `:host { position: absolute; inset: 0; pointer-events: none; } svg { display: block; width: 100%; height: 100%; font-family: Roboto, Arial, sans-serif; }`,
})
export class ScreenBars {
  private readonly state = inject(StudioState)
  readonly layout = input.required<ScreenLayout>()
  readonly title = input('')
  /** Ohne Angabe die Kopfleiste des offenen Projekts */
  readonly project = input<ProjectState>()
  readonly page = input(1)
  readonly live = input<ReadonlyMap<string, { readonly x: number; readonly text?: string }>>()
  readonly now = input<BarsNow>()
  readonly shown = input<number>()
  readonly colors = input.required<Palette>()
  protected readonly items = computed(() => {
    const open = this.state.project(), p = this.project() ?? open, live = this.live()
    return drawBars(this.layout(), { title: this.title(), language: this.state.language(), colors: this.colors(), now: this.now(), shown: this.shown(), fields: headerOf(p), models: p?.models ?? [], equipment: p?.equipment, page: this.page(), pages: p?.pages?.length ?? 1,
      phases: phasesOf(p, this.state.language()), rule: p ? (v) => alarmRule(p, v) : undefined, liveText: (id) => live?.get(id)?.text, live: (id) => { const v = valueDef(id); return live?.get(id)?.x ?? (v && calmSample(p, withPhases(v, p))) } })
  })
}
