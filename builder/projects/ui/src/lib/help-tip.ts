import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterRenderEffect, computed, inject, signal, viewChild } from '@angular/core'
import { helpFor } from '@lua-builder/core'
import { BuilderState } from './builder-state'

/** So lange bleibt die Maus stehen oder der Finger liegen, bis die Erklärung kommt (Millisekunden) */
const WAIT = 700, SLACK = 6
/** Bei diesen Feldern gehört das Drücken der Maus dem Feld selbst */
const FIELDS = 'select, input, label, textarea'

/** Erklärung beim langen Draufbleiben: gilt für alles mit «data-help» auf der Seite, mit Maus, Finger und Stift */
@Component({
  selector: 'lb-help-tip', changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `.tip { position: fixed; z-index: 1000; left: 0; top: 0; max-width: 340px; box-sizing: border-box; padding: 10px 13px; border-radius: 8px; background: #1B2844; color: #fff; font-size: 14px; line-height: 1.4; box-shadow: 0 6px 22px rgba(15, 22, 36, .4); pointer-events: none; } b { display: block; font-weight: 600; } p { margin: 2px 0 0; } p + b { margin-top: 8px; }`,
  template: `@if (entries().length) { <div #tip class="tip" role="tooltip">@for (e of entries(); track e.id) { <b>{{ state.text(e.title) }}</b><p>{{ state.text(e.text) }}</p> }</div> }`,
})
export class HelpTip {
  protected readonly state = inject(BuilderState)
  private readonly shown = signal<{ readonly ids: string; readonly x: number; readonly y: number } | null>(null)
  protected readonly entries = computed(() => { const s = this.shown(); return s ? helpFor(s.ids) : [] })
  private readonly tip = viewChild<ElementRef<HTMLElement>>('tip')
  private timer?: ReturnType<typeof setTimeout>
  /** Element unter dem Zeiger, Ort beim Stillstehen, Taste oder Finger unten */
  private over: Element | null = null
  private x = 0
  private y = 0
  private down = false
  /** Nach einem Klick ruhig bleiben, bis der Zeiger woanders ist */
  private quiet: Element | null = null
  /** Erklärung kam durch langes Drücken: das Loslassen löst dann nichts aus */
  private eat = false

  constructor() {
    const on = <K extends keyof DocumentEventMap>(k: K, f: (e: DocumentEventMap[K]) => void) => { document.addEventListener(k, f, true); undo.push(() => document.removeEventListener(k, f, true)) }, undo: (() => void)[] = []
    on('pointermove', (e) => this.move(e))
    on('pointerdown', (e) => this.press(e))
    on('pointerup', (e) => { this.down = false; clearTimeout(this.timer); if (e.pointerType !== 'mouse') { this.hide(); this.over = null } if (this.eat) setTimeout(() => (this.eat = false), 300) })
    on('pointercancel', () => { this.down = this.eat = false; this.over = null; this.hide() })
    on('click', (e) => { if (!this.eat) return; this.eat = false; e.preventDefault(); e.stopPropagation() })
    on('contextmenu', (e) => { if (this.eat) e.preventDefault() })
    on('keydown', () => this.hide()); on('wheel', () => this.hide()); on('scroll', () => this.hide())
    const leave = () => { this.over = null; this.hide() }
    document.documentElement.addEventListener('pointerleave', leave); addEventListener('blur', leave)
    inject(DestroyRef).onDestroy(() => { clearTimeout(this.timer); undo.forEach((f) => f()); document.documentElement.removeEventListener('pointerleave', leave); removeEventListener('blur', leave) })
    // Neben den Zeiger setzen, ganz im Fenster
    afterRenderEffect(() => {
      const s = this.shown(), el = this.tip()?.nativeElement; if (!s || !el) return
      const w = el.offsetWidth, h = el.offsetHeight, below = s.y + 20 + h <= innerHeight - 8
      el.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, s.x + 8))}px`; el.style.top = `${Math.max(8, below ? s.y + 20 : s.y - h - 12)}px`
    })
  }
  private find(e: Event): Element | null { return e.target instanceof Element ? e.target.closest('[data-help]') : null }
  private hide(): void { clearTimeout(this.timer); if (this.shown()) this.shown.set(null) }
  private wait(press: boolean): void {
    clearTimeout(this.timer); const el = this.over; if (!el) return
    this.timer = setTimeout(() => { const ids = el.isConnected && el.getAttribute('data-help'); if (!ids || !helpFor(ids).length) return; this.eat = press; this.shown.set({ ids, x: this.x, y: this.y }) }, WAIT)
  }
  private move(e: PointerEvent): void {
    const el = this.down ? this.over : this.find(e), far = Math.hypot(e.clientX - this.x, e.clientY - this.y) > SLACK
    if (el === this.over && !far) return
    this.x = e.clientX; this.y = e.clientY
    if (this.down) { this.hide(); return }
    if (e.pointerType !== 'mouse') return
    if (el !== this.quiet) this.quiet = null
    // Steht die Erklärung schon, bleibt sie, solange der Zeiger auf demselben Teil ist
    if (el === this.over && this.shown()) return
    this.hide(); this.over = el; if (el && !this.quiet) this.wait(false)
  }
  private press(e: PointerEvent): void {
    this.hide(); this.eat = false; this.down = true; this.over = this.quiet = this.find(e); this.x = e.clientX; this.y = e.clientY
    if (e.button || (e.pointerType === 'mouse' && e.target instanceof Element && e.target.closest(FIELDS))) return
    this.wait(true)
  }
}
