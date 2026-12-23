import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core'
import { GRID, colorsOf, type Area, type Palette, type Stat, type ViewKind } from '@lua-builder/core'
import { BuilderState } from './builder-state'
import { TileView } from './tile-view'

export interface PreviewTile extends Area { readonly value: string; readonly view: string; readonly hideTitle?: boolean; readonly stats?: readonly Stat[]; readonly color?: string }
export const CELL = { w: 33, h: 33 } as const

/** Kleine, nicht bedienbare Vorschau einer Seite */
@Component({
  selector: 'lb-page-preview', imports: [TileView], changeDetection: ChangeDetectionStrategy.OnPush, host: { '[style.background]': 'used().background' },
  template: `@for (t of tiles(); track $index) {
    <lb-tile [value]="t.value" [view]="kind(t.view)" [hideTitle]="!!t.hideTitle" [stats]="t.stats ?? []" [color]="t.color" [colors]="used()" [w]="t.w * cell.w - 6" [h]="t.h * cell.h - 6"
      [style.left.%]="t.x / grid.columns * 100" [style.top.%]="t.y / grid.rows * 100" [style.width.%]="t.w / grid.columns * 100" [style.height.%]="t.h / grid.rows * 100" />
  }`,
  styles: `:host { display: block; position: relative; aspect-ratio: 2 / 1; border-radius: 5px; overflow: hidden; } lb-tile { position: absolute; padding: 1px; box-sizing: border-box; }`,
})
export class PagePreview {
  readonly colors = input<Palette>()
  private readonly state = inject(BuilderState)
  protected readonly used = computed(() => this.colors() ?? colorsOf(this.state.project()))
  readonly tiles = input.required<readonly PreviewTile[]>()
  protected readonly grid = GRID
  protected readonly cell = CELL
  protected kind(v: string): ViewKind { return v as ViewKind }
}
