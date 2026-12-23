import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core'
import { GRID, colorsOf, photoOf, screenLayout, screenOf, type Area, type Palette, type Project, type Screen, type Stat, type ViewKind } from '@lua-builder/core'
import { BuilderState } from './builder-state'
import { ScreenBars } from './screen-bars'
import { TileView } from './tile-view'

export interface PreviewTile extends Area { readonly value: string; readonly view: string; readonly hideTitle?: boolean; readonly stats?: readonly Stat[]; readonly color?: string; readonly photo?: string; readonly whole?: boolean; readonly clear?: boolean; readonly title?: string; readonly hideMark?: boolean }

/** Kleine, nicht bedienbare Vorschau einer Seite */
@Component({
  selector: 'lb-page-preview', imports: [TileView, ScreenBars], changeDetection: ChangeDetectionStrategy.OnPush, host: { '[style.background]': 'used().background', '[style.aspect-ratio]': 'layout().w / layout().h' },
  template: `<lb-screen-bars [layout]="layout()" [title]="title()" [colors]="used()" [project]="project()" /><div class="area" [style.top.%]="layout().area.y / layout().h * 100" [style.height.%]="layout().area.h / layout().h * 100">@for (t of tiles(); track $index) {
    <lb-tile [value]="t.value" [view]="kind(t.view)" [hideTitle]="!!t.hideTitle" [stats]="t.stats ?? []" [color]="t.color" [photo]="photoOf(photos(), t)" [whole]="!!t.whole" [clear]="!!t.clear" [title]="t.title" [hideMark]="!!t.hideMark || !!marks()" [colors]="used()" [w]="t.w * layout().cell.w - 6" [h]="t.h * layout().cell.h - 6"
      [style.left.%]="t.x / grid.columns * 100" [style.top.%]="t.y / grid.rows * 100" [style.width.%]="t.w / grid.columns * 100" [style.height.%]="t.h / grid.rows * 100" />
  }</div>`,
  styles: `:host { display: block; position: relative; border-radius: 5px; overflow: hidden; } .area { position: absolute; left: 0; right: 0; } lb-tile { position: absolute; padding: 1px; box-sizing: border-box; }`,
})
export class PagePreview {
  readonly colors = input<Palette>()
  private readonly state = inject(BuilderState)
  protected readonly used = computed(() => this.colors() ?? colorsOf(this.state.project()))
  /** Ohne Angabe Fenster und Leisten des offenen Projekts */
  readonly screen = input<Screen>()
  /** Kopfleiste und Fotos eines anderen als des offenen Projekts */
  readonly project = input<Partial<Pick<Project, 'header' | 'models' | 'pages' | 'hideMarks'>>>()
  protected readonly marks = computed(() => (this.project() ?? this.state.project())?.hideMarks)
  readonly source = input<Pick<Project, 'photos'>>()
  protected readonly photoOf = photoOf
  protected readonly photos = computed(() => this.source() ?? this.state.project())
  readonly title = input('')
  protected readonly layout = computed(() => screenLayout(this.screen() ?? screenOf(this.state.project())))
  readonly tiles = input.required<readonly PreviewTile[]>()
  protected readonly grid = GRID
  protected kind(v: string): ViewKind { return v as ViewKind }
}
