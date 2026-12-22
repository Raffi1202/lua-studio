import { ChangeDetectionStrategy, Component, input } from '@angular/core'
import { GRID, type Area, type Stat, type ViewKind } from '@lua-builder/core'
import { TileView } from './tile-view'

export interface PreviewTile extends Area { readonly value: string; readonly view: string; readonly hideTitle?: boolean; readonly stats?: readonly Stat[] }
export const CELL = { w: 33, h: 33 } as const

/** Kleine, nicht bedienbare Vorschau einer Seite */
@Component({
  selector: 'lb-page-preview', imports: [TileView], changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@for (t of tiles(); track $index) {
    <lb-tile [value]="t.value" [view]="kind(t.view)" [hideTitle]="!!t.hideTitle" [stats]="t.stats ?? []" [w]="t.w * cell.w - 6" [h]="t.h * cell.h - 6"
      [style.left.%]="t.x / grid.columns * 100" [style.top.%]="t.y / grid.rows * 100" [style.width.%]="t.w / grid.columns * 100" [style.height.%]="t.h / grid.rows * 100" />
  }`,
  styles: `:host { display: block; position: relative; aspect-ratio: 2 / 1; background: #0f151b; border-radius: 5px; overflow: hidden; } lb-tile { position: absolute; padding: 1px; box-sizing: border-box; }`,
})
export class PagePreview {
  readonly tiles = input.required<readonly PreviewTile[]>()
  protected readonly grid = GRID
  protected readonly cell = CELL
  protected kind(v: string): ViewKind { return v as ViewKind }
}
