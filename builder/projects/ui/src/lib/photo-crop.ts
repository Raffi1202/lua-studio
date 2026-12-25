import { ChangeDetectionStrategy, Component, ElementRef, computed, input, output, viewChild } from '@angular/core'
import { TranslatePipe } from '@ngx-translate/core'
import { ZOOM_MAX, cropArea, tidyCrop, type Area, type Crop, type Photo } from '@lua-builder/core'
import { CARD_STYLES } from './styles'

/** Ausschnitt wählen: das ganze Bild, darauf ein Rahmen in der Form der Kachel. Was ausserhalb liegt, ist abgedunkelt. */
@Component({
  selector: 'lb-photo-crop', imports: [TranslatePipe], changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [CARD_STYLES, `:host { display: block; } .stage { position: relative; overflow: hidden; border-radius: 6px; margin: 3px; touch-action: none; user-select: none; } .stage img { display: block; width: 100%; height: 100%; } .frame { position: absolute; box-sizing: border-box; border: 2px solid #fff; box-shadow: 0 0 0 2000px rgba(10, 16, 28, .62); cursor: move; } .frame:focus-visible { outline: 3px solid var(--fs-brand-hover, #5FA0F8); outline-offset: -1px; } .corner { position: absolute; right: -2px; bottom: -2px; width: 22px; height: 22px; box-sizing: border-box; border-right: 5px solid var(--fs-brand-hover, #5FA0F8); border-bottom: 5px solid var(--fs-brand-hover, #5FA0F8); cursor: nwse-resize; } .acts { display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; margin-top: 8px; } .acts label { display: flex; align-items: center; gap: 8px; } input { width: 150px; margin: 0; } .chip { padding: 7px 11px; font-size: 13px; } .hint { margin: 6px 0 0; }`],
  template: `<div #stage class="stage" [style.width.px]="size().w" [style.max-width.%]="100" [style.aspect-ratio]="photo().w / photo().h"><img [src]="photo().data" alt="" draggable="false" />
      @let a = area(); <div class="frame" tabindex="0" role="group" [attr.aria-label]="'LuaBuilder.Photo.Crop' | translate" [style.left.%]="a.x * 100" [style.top.%]="a.y * 100" [style.width.%]="a.w * 100" [style.height.%]="a.h * 100" (pointerdown)="grab($event, false)" (pointermove)="move($event)" (pointerup)="pull = null" (pointercancel)="pull = null" (keydown)="key($event)"><i class="corner" (pointerdown)="grab($event, true)"></i></div></div>
    <div class="acts"><label>{{ 'LuaBuilder.Photo.Zoom' | translate }}<input type="range" min="1" [max]="zoomMax" step="0.05" [value]="crop()?.zoom ?? 1" (input)="zoom(+$any($event.target).value)" /></label>
      @if (crop()) { <button type="button" class="chip" (click)="changed.emit(undefined)">{{ 'LuaBuilder.Photo.CropReset' | translate }}</button> }</div>
    <p class="hint">{{ 'LuaBuilder.Photo.CropHint' | translate }}</p>`,
})
export class PhotoCrop {
  readonly photo = input.required<Photo>()
  /** Masse der Kachel in Pixeln */
  readonly w = input.required<number>()
  readonly h = input.required<number>()
  readonly crop = input<Crop>()
  readonly changed = output<Crop | undefined>()
  protected readonly zoomMax = ZOOM_MAX
  protected readonly area = computed(() => cropArea(this.photo(), this.w(), this.h(), this.crop()))
  protected readonly size = computed(() => { const p = this.photo(), f = Math.min(320 / p.w, 220 / p.h); return { w: Math.round(p.w * f) } })
  private readonly stage = viewChild.required<ElementRef<HTMLElement>>('stage')
  protected pull: { readonly corner: boolean; readonly px: number; readonly py: number; readonly from: Area } | null = null
  protected grab(e: PointerEvent, corner: boolean): void {
    if (e.button) return
    e.stopPropagation(); const frame = (e.currentTarget as HTMLElement).closest<HTMLElement>('.frame')!; frame.setPointerCapture(e.pointerId); frame.focus({ preventScroll: true }); e.preventDefault()
    this.pull = { corner, px: e.clientX, py: e.clientY, from: this.area() }
  }
  protected move(e: PointerEvent): void {
    const d = this.pull; if (!d) return
    const box = this.stage().nativeElement.getBoundingClientRect(), dx = (e.clientX - d.px) / box.width, dy = (e.clientY - d.py) / box.height
    if (!d.corner) { this.put({ zoom: this.crop()?.zoom ?? 1, x: d.from.x + d.from.w / 2 + dx, y: d.from.y + d.from.h / 2 + dy }); return }
    // An der Ecke gezogen bleibt links oben stehen, die Form der Kachel bleibt
    const full = cropArea(this.photo(), this.w(), this.h()), grow = Math.max((d.from.w + dx) / full.w, (d.from.h + dy) / full.h), most = Math.min((1 - d.from.x) / full.w, (1 - d.from.y) / full.h, 1), part = Math.max(1 / ZOOM_MAX, Math.min(grow, most))
    this.put({ zoom: 1 / part, x: d.from.x + (full.w * part) / 2, y: d.from.y + (full.h * part) / 2 })
  }
  protected zoom(z: number): void { const a = this.area(); this.put({ zoom: z, x: a.x + a.w / 2, y: a.y + a.h / 2 }) }
  protected key(e: KeyboardEvent): void {
    const way = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, readonly number[]>)[e.key]; if (!way) return
    e.preventDefault(); const a = this.area(); this.put({ zoom: this.crop()?.zoom ?? 1, x: a.x + a.w / 2 + way[0] * 0.02, y: a.y + a.h / 2 + way[1] * 0.02 })
  }
  private put(c: Crop): void { this.changed.emit(tidyCrop(this.photo(), this.w(), this.h(), c)) }
}
