import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core'
import { drawBars, type BarsNow, type Palette, type ScreenLayout } from '@lua-builder/core'
import { BuilderState } from './builder-state'

/** Kopfleiste und wahlweise Alarm- und Flugphasenleiste, liegt hinter den Kacheln über das ganze Display */
@Component({
  selector: 'lb-screen-bars', changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg [attr.viewBox]="'0 0 ' + layout().w + ' ' + layout().h" aria-hidden="true">
    @for (i of items(); track $index) {
      @if (i.t === 'rect') { <svg:rect [attr.x]="i.x" [attr.y]="i.y" [attr.width]="i.w" [attr.height]="i.h" [attr.rx]="i.r" [attr.fill]="i.fill" /> }
      @else if (i.t === 'text') { <svg:text [attr.x]="i.x" [attr.y]="i.y" [attr.fill]="i.fill" [attr.font-size]="i.size" [attr.text-anchor]="i.anchor">{{ i.text }}</svg:text> }
    }</svg>`,
  styles: `:host { position: absolute; inset: 0; pointer-events: none; } svg { display: block; width: 100%; height: 100%; font-family: 'Roboto Condensed', Roboto, 'Arial Narrow', sans-serif; }`,
})
export class ScreenBars {
  private readonly state = inject(BuilderState)
  readonly layout = input.required<ScreenLayout>()
  readonly title = input('')
  readonly now = input<BarsNow>()
  readonly colors = input.required<Palette>()
  protected readonly items = computed(() => drawBars(this.layout(), this.title(), this.state.language(), this.colors(), this.now()))
}
