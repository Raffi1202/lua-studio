import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core'
import { cellScale, forProject, flightCols, sampleFlights, cropBox, type Area, type Crop, FONT, textItem, type FontSet, alarmRule, colorsOf, cellCount, cellSlots, cylinderCount, drawTile, partsOf, calmSample, valueDef, type DrawItem, type Palette, type Photo, type ProjectState, type Stat, type Tile, type ViewKind } from '@lua-studio/core'
import { StudioState } from './studio-state'
import { arcPath, linePath } from './paths'

export interface LiveValue { readonly x: number; readonly text?: string; readonly history: readonly number[]; readonly measured: Readonly<Record<Stat, number>> }

@Component({
  selector: 'lb-tile', changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[style.display]': '"block"' },
  template: `<svg [attr.viewBox]="'0 0 ' + w() + ' ' + h()" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
    @for (i of items(); track $index) {
      @switch (i.t) {
        @case ('rect') { <svg:rect [attr.x]="i.x" [attr.y]="i.y" [attr.width]="i.w" [attr.height]="i.h" [attr.rx]="i.r" [attr.fill]="i.fill" [attr.fill-opacity]="i.opacity" /> }
        @case ('image') { @if (i.box; as b) { <svg:image [style.clip-path]="inset(b, i)" [attr.x]="b.x" [attr.y]="b.y" [attr.width]="b.w" [attr.height]="b.h" [attr.href]="i.data" preserveAspectRatio="none" /> } @else { <svg:image style="clip-path: inset(0 round 6px)" [attr.x]="i.x" [attr.y]="i.y" [attr.width]="i.w" [attr.height]="i.h" [attr.href]="i.data" [attr.preserveAspectRatio]="i.whole ? 'xMidYMid meet' : 'xMidYMid slice'" /> } }
        @case ('arc') { <svg:path [attr.d]="arcPath(i)" fill="none" [attr.stroke]="i.stroke" [attr.stroke-width]="i.width" /> }
        @case ('line') { <svg:path [attr.d]="linePath(i)" fill="none" [attr.stroke]="i.stroke" [attr.stroke-width]="i.width" /> }
        @case ('text') { <svg:text [attr.x]="i.x" [attr.y]="i.y" [attr.fill]="i.fill" [attr.font-size]="i.size" [attr.text-anchor]="i.anchor" [attr.textLength]="i.width || null" lengthAdjust="spacingAndGlyphs">{{ i.text }}</svg:text> }
      }
    }
  </svg>`,
  styles: `svg { display: block; width: 100%; height: 100%; font-family: Roboto, Arial, sans-serif; }`,
})
export class TileView {
  private readonly state = inject(StudioState)
  readonly value = input.required<string>()
  readonly view = input.required<ViewKind>()
  /** Ohne Angabe das offene Projekt */
  readonly project = input<ProjectState>()
  readonly w = input(196)
  readonly h = input(98)
  readonly hideTitle = input(false)
  readonly stats = input<readonly Stat[]>([])
  /** Simulator: laufender Wert statt des Beispielwerts */
  readonly live = input<LiveValue>()
  /** Simulator: alle laufenden Werte, für Anzeigen mit mehreren Werten */
  readonly others = input<ReadonlyMap<string, { readonly x: number; readonly measured?: Readonly<Record<Stat, number>> }>>()
  readonly color = input<string>()
  readonly photo = input<Photo>()
  readonly whole = input(false)
  readonly crop = input<Crop>()
  readonly clear = input(false)
  readonly title = input<string>()
  /** Ohne Angabe die Farben des offenen Projekts */
  readonly colors = input<Palette>()
  readonly hideMark = input(false)
  /** Ausrichtung von Titel und Wert, meist die Kachel selbst */
  readonly aligned = input<Pick<Tile, 'titleAlign' | 'valueAlign'>>()
  readonly rows = input<Tile['rows']>()
  readonly off = input<Tile['off']>()
  readonly cols = input<Tile['cols']>()
  /** Flüge-Seite: Knopf «Zurück», auf der ersten Seite nicht */
  readonly back = input(true)
  /** Im Editor zeigt eine leere Kachel, dass ein Bild hineinkommt */
  readonly hintText = input('')
  readonly fonts = input<FontSet>(FONT)
  protected readonly arcPath = arcPath
  protected readonly linePath = linePath
  /** Vom Bild nur die Fläche der Kachel zeigen */
  protected inset(b: Area, i: { readonly w: number; readonly h: number }): string { return `inset(${-b.y}px ${b.x + b.w - i.w}px ${b.y + b.h - i.h}px ${-b.x}px round 6px)` }
  private blank(): DrawItem[] {
    const C = this.colors() ?? colorsOf(this.state.project()), w = this.w(), h = this.h(), s = Math.min(16, h * 0.2), box: DrawItem = { t: 'rect', x: 0, y: 0, w, h, r: 6, fill: C.tile }
    return this.hintText() ? [box, { t: 'line', points: [[w / 2 - s, h * 0.4], [w / 2 + s, h * 0.4]], stroke: C.label, width: 2.5 }, { t: 'line', points: [[w / 2, h * 0.4 - s], [w / 2, h * 0.4 + s]], stroke: C.label, width: 2.5 }, textItem(this.fonts(), w / 2, h * 0.4 + 2.1 * s, this.hintText(), s, C.label, 'middle', w - 8)] : [box]
  }
  protected readonly items = computed((): DrawItem[] => {
    const photo = this.photo()
    if (this.view() === 'photo') return !photo ? this.blank() : [{ t: 'image', x: 0, y: 0, w: this.w(), h: this.h(), data: photo.data, whole: this.whole(), ...(this.crop() && !this.whole() ? { box: cropBox(photo, this.w(), this.h(), this.crop()) } : {}) }]
    const p = this.project() ?? this.state.project(), own = valueDef(this.value()), v = own && forProject(own, p)
    if (!v) return []
    return drawTile({ fonts: this.fonts(), value: v, view: this.view(), w: this.w(), h: this.h(), x: this.live()?.x ?? calmSample(p, v), history: this.live()?.history, measured: this.live()?.measured, text: this.live()?.text, models: p?.models ?? [], rule: p ? alarmRule(p, v.id) : undefined, language: this.state.language(), hideTitle: this.hideTitle(), hideMark: this.hideMark(), titleAlign: this.aligned()?.titleAlign, valueAlign: this.aligned()?.valueAlign, rows: this.rows(), off: this.off(), back: this.back(), cols: this.view() === 'list' ? flightCols(p, this.cols()) : undefined, flights: this.view() === 'list' ? sampleFlights(p, flightCols(p, this.cols())) : undefined, title: this.title(), photo, whole: this.whole(), clear: this.clear(), stats: this.stats(), color: this.color(), colors: this.colors() ?? colorsOf(p), cylinders: cylinderCount(p), cells: cellCount(p, v.id), slots: cellSlots(p, v.id), scale: cellScale(p, v.id),
      parts: partsOf(p, v.id, this.view()).map((id) => ({ id, x: this.others()?.get(id)?.x ?? calmSample(p, valueDef(id)!), measured: this.others()?.get(id)?.measured, rule: p ? alarmRule(p, id) : undefined })) })
  })
}
