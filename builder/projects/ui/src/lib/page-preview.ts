import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core'
import { colorsOf, photoOf, placeOf, screenLayout, screenOf, type Area, type Palette, type Project, type ProjectState, type Screen, type Stat, type Tile, type ViewKind } from '@lua-builder/core'
import { BuilderState } from './builder-state'
import { ScreenBars } from './screen-bars'
import { TileView } from './tile-view'

export interface PreviewTile extends Area { readonly value: string; readonly view: string; readonly hideTitle?: boolean; readonly stats?: readonly Stat[]; readonly color?: string; readonly photo?: string; readonly whole?: boolean; readonly crop?: Tile['crop']; readonly clear?: boolean; readonly title?: string; readonly hideMark?: boolean; readonly titleAlign?: Tile['titleAlign']; readonly valueAlign?: Tile['valueAlign']; readonly rows?: Tile['rows']; readonly off?: Tile['off']; readonly cols?: Tile['cols'] }

/** Kleine, nicht bedienbare Vorschau einer Seite */
@Component({
  selector: 'lb-page-preview', imports: [TileView, ScreenBars], changeDetection: ChangeDetectionStrategy.OnPush, host: { '[style.background]': 'used().background', '[style.aspect-ratio]': 'layout().w / layout().h' },
  template: `<lb-screen-bars [layout]="layout()" [title]="title()" [colors]="used()" [project]="project()" /><div class="area" [style.top.%]="layout().area.y / layout().h * 100" [style.height.%]="layout().area.h / layout().h * 100">@for (t of tiles(); track $index) { @let b = place(layout(), t);
    <lb-tile [project]="project()" [value]="t.value" [view]="kind(t.view)" [hideTitle]="!!t.hideTitle" [stats]="t.stats ?? []" [color]="t.color" [photo]="photoOf(photos(), t)" [whole]="!!t.whole" [crop]="t.crop" [clear]="!!t.clear" [title]="t.title" [aligned]="t" [hideMark]="!!t.hideMark || !!marks()" [rows]="t.rows" [off]="t.off" [cols]="t.cols" [back]="false" [colors]="used()" [w]="b.w" [h]="b.h" [style.left.%]="b.left" [style.top.%]="b.top" [style.width.%]="b.width" [style.height.%]="b.height" />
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
  readonly project = input<ProjectState>()
  protected readonly marks = computed(() => (this.project() ?? this.state.project())?.hideMarks)
  readonly source = input<Pick<Project, 'photos'>>()
  protected readonly photoOf = photoOf
  protected readonly photos = computed(() => this.source() ?? this.state.project())
  readonly title = input('')
  protected readonly layout = computed(() => screenLayout(this.screen() ?? screenOf(this.state.project())))
  readonly tiles = input.required<readonly PreviewTile[]>()
  protected readonly place = placeOf
  protected kind(v: string): ViewKind { return v as ViewKind }
}
