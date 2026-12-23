import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { TranslatePipe } from '@ngx-translate/core'
import { GRID, STATS, addPage, addTile, colorsOf, fits, hasColor, hasStats, isFree, libraryGroups, placeTile, removePage, removeTile, TILE_COLORS, screenOf, setScreen, setTileColor, setTitle, setView, toggleStat, tooSmall, valueDef, viewsFor, type Area, type Project, type Screen, type Stat, type Tile, type ValueDef, type ViewKind } from '@lua-builder/core'
import { BuilderState } from './builder-state'
import { ColorPanel } from './color-panel'
import { ScreenBars } from './screen-bars'
import { TileView } from './tile-view'
import { CARD_STYLES } from './styles'

interface Drag { readonly id: string; readonly resize: boolean; readonly px: number; readonly py: number; readonly from: Area; readonly to: Area; readonly ok: boolean }

@Component({
  selector: 'lb-step-build', imports: [TileView, ColorPanel, ScreenBars, TranslatePipe, MatButtonModule], changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [CARD_STYLES, `
    :host { display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(280px, 1fr); gap: 18px; align-items: start; }
    .bar { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
    .display { position: relative; border-radius: 8px; overflow: hidden; } .chip.gap { margin-left: 14px; } .hint.tight { margin: 6px 0 0; }
    .screen { position: absolute; left: 0; right: 0; touch-action: none; user-select: none; outline-offset: 2px; }
    .screen.grid { background-image: linear-gradient(to right, rgba(128, 140, 152, .28) 1px, transparent 1px), linear-gradient(to bottom, rgba(128, 140, 152, .28) 1px, transparent 1px); background-size: calc(100% / 24) calc(100% / 12); }
    .tile { position: absolute; box-sizing: border-box; padding: 3px; border: 0; background: none; cursor: grab; } .tile lb-tile { width: 100%; height: 100%; } .tile.on lb-tile { outline: 2px solid var(--fs-brand-hover, #5FA0F8); border-radius: 6px; } .tile:focus-visible { outline: 2px solid #fff; }
    .tile.bad lb-tile { outline: 2px solid var(--fs-error-fg, #DC2626); opacity: .7; } .tile.drag { z-index: 2; cursor: grabbing; }
    .corner { position: absolute; right: 0; bottom: 0; width: 22px; height: 22px; cursor: nwse-resize; border-right: 4px solid var(--fs-brand-hover, #5FA0F8); border-bottom: 4px solid var(--fs-brand-hover, #5FA0F8); border-radius: 0 0 8px 0; }
    .empty { position: absolute; inset: 0; display: grid; place-items: center; font-size: 15px; pointer-events: none; }
    .load { display: grid; grid-template-columns: auto 1fr auto; gap: 10px; align-items: center; margin: 12px 0 4px; font-size: 14px; } .rail { height: 10px; border-radius: 5px; background: #dfe5ec; overflow: hidden; } .rail div { height: 100%; background: var(--fs-success-fg, #0E8040); } .rail .high { background: var(--fs-warning-fg, #C97700); } .rail .over { background: var(--fs-error-fg, #DC2626); }
    .panel { background: var(--fs-bg-card, #fff); border-radius: 8px; box-shadow: 0 1px 3px rgba(27, 40, 68, .16); padding: 12px; margin-top: 12px; } .panel h3, .lib h3 { border: 0; padding: 0; margin: 0 0 8px; } .row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; } .push { margin-left: auto; } .swatch { width: 24px; height: 24px; padding: 0; border-radius: 50%; border: 1px solid rgba(90, 114, 146, .6); cursor: pointer; } .swatch.on { outline: 2px solid var(--fs-brand, #2563EB); outline-offset: 2px; } .paint { display: flex; align-items: center; gap: 8px; font-size: 13px; margin-left: 8px; cursor: pointer; } input[type=color] { width: 38px; height: 28px; padding: 2px; cursor: pointer; } .more { margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--fs-border-subtle, #f0f0f0); }
    .lib { background: var(--fs-bg-card, #fff); border-radius: 8px; box-shadow: 0 1px 3px rgba(27, 40, 68, .16); padding: 12px; } .lib input { width: 100%; box-sizing: border-box; margin-bottom: 8px; }
    .shelf { display: grid; grid-template-columns: repeat(auto-fill, minmax(112px, 1fr)); gap: 8px; max-height: 430px; overflow: auto; margin-top: 10px; padding: 8px; border-radius: 6px; } .shelf button { border: 0; background: none; padding: 0; cursor: pointer; border-radius: 6px; } .shelf button:hover { outline: 2px solid var(--fs-brand, #2563EB); } .shelf lb-tile { height: 78px; }
    .chip { padding: 7px 11px; font-size: 13px; }
    @media (max-width: 980px) { :host { grid-template-columns: 1fr; } }`],
  template: `
  <div>
    <div class="bar" role="tablist">@for (s of state.project()!.pages; track s.id; let i = $index) { <button type="button" role="tab" class="chip" [class.on]="s.id === state.page()!.id" [attr.aria-selected]="s.id === state.page()!.id" (click)="page(s.id)">{{ 'LuaBuilder.Build.Page' | translate }} {{ i + 1 }}</button> }
      <button type="button" class="chip" (click)="newPage()">+ {{ 'LuaBuilder.Build.AddPage' | translate }}</button>
      @if (state.project()!.pages.length > 1) { <button type="button" class="chip push" (click)="state.page()!.tiles.length ? askDrop.set(true) : dropPage()">{{ 'LuaBuilder.Build.RemovePage' | translate }}</button> }
    </div>
    @if (askDrop()) { <div class="note" role="alert"><span>{{ (state.page()!.tiles.length === 1 ? 'LuaBuilder.Build.RemovePageAskOne' : 'LuaBuilder.Build.RemovePageAsk') | translate: { count: state.page()!.tiles.length } }}</span><button mat-flat-button type="button" (click)="dropPage()">{{ 'LuaBuilder.Yes' | translate }}</button><button mat-button type="button" (click)="askDrop.set(false)">{{ 'LuaBuilder.No' | translate }}</button></div> }
    <div class="bar"><button type="button" class="chip" [class.on]="screenSet().size === 'normal'" [attr.aria-pressed]="screenSet().size === 'normal'" (click)="change({ size: 'normal' })">{{ 'LuaBuilder.Build.Normal' | translate }}</button><button type="button" class="chip" [class.on]="screenSet().size === 'compact'" [attr.aria-pressed]="screenSet().size === 'compact'" (click)="change({ size: 'compact' })">{{ 'LuaBuilder.Build.Compact' | translate }}</button>
      <button type="button" class="chip gap" [class.on]="screenSet().alarmBar" [attr.aria-pressed]="screenSet().alarmBar" (click)="change({ alarmBar: !screenSet().alarmBar })">{{ 'LuaBuilder.Build.AlarmBar' | translate }}</button><button type="button" class="chip" [class.on]="screenSet().phaseBar" [attr.aria-pressed]="screenSet().phaseBar" (click)="change({ phaseBar: !screenSet().phaseBar })">{{ 'LuaBuilder.Build.PhaseBar' | translate }}</button></div>
    <div class="display" [style.aspect-ratio]="state.layout().w / state.layout().h" [style.background-color]="colors().background"><lb-screen-bars [layout]="state.layout()" [title]="state.project()!.name" [colors]="colors()" />
    <div #screen class="screen" [style.top.%]="state.layout().area.y / state.layout().h * 100" [style.height.%]="state.layout().area.h / state.layout().h * 100" [class.grid]="drag()" [style.background-color]="colors().background" (pointerdown)="state.tileId.set(null)" (pointermove)="move($event)" (pointerup)="drop()" (pointercancel)="drag.set(null)">
      @for (t of state.page()!.tiles; track t.id) { @let a = areaOf(t);
        <div class="tile" role="button" tabindex="0" [attr.aria-label]="name(t.value)" [class.on]="t.id === state.tileId()" [class.drag]="drag()?.id === t.id" [class.bad]="drag()?.id === t.id && !drag()!.ok"
          [style.left.%]="a.x / grid.columns * 100" [style.top.%]="a.y / grid.rows * 100" [style.width.%]="a.w / grid.columns * 100" [style.height.%]="a.h / grid.rows * 100"
          (pointerdown)="grab($event, t, false)" (focus)="state.tileId.set(t.id)" (keydown)="key($event, t)">
          <lb-tile [value]="t.value" [view]="t.view" [w]="a.w * cell().w - 6" [h]="a.h * cell().h - 6" [hideTitle]="!!t.hideTitle" [stats]="t.stats ?? []" [color]="t.color" />
          @if (t.id === state.tileId()) { <span class="corner" (pointerdown)="grab($event, t, true)"></span> }
        </div> }
      @if (!state.page()!.tiles.length) { <div class="empty" [style.color]="colors().label">{{ 'LuaBuilder.Build.Empty' | translate }}</div> }
    </div></div>
    @if (!screenSet().alarmBar) { <p class="hint tight">{{ 'LuaBuilder.Build.NoAlarmBar' | translate }}</p> }
    @if (small()) { <p class="hint tight" role="status">{{ (small() === 1 ? 'LuaBuilder.Build.SmallOne' : 'LuaBuilder.Build.Small') | translate: { count: small() } }}</p> }
    @if (state.load(); as l) { <div class="load"><b>{{ 'LuaBuilder.Build.Load' | translate }}</b><div class="rail"><div [class]="l.level" [style.width.%]="l.percent > 100 ? 100 : l.percent"></div></div><span>{{ l.percent }} % · {{ 'LuaBuilder.Build.' + l.level | translate }} ({{ 'LuaBuilder.Build.LoadHint' | translate }})</span></div>
      @if (l.level === 'over') { <p class="hint">{{ 'LuaBuilder.Build.OverHint' | translate }}</p> } }
    @if (state.tile(); as t) { <div class="panel"><h3>{{ name(t.value) }}</h3><div class="row">@for (v of views(t); track v) { <button type="button" class="chip" [class.on]="v === t.view" [attr.aria-pressed]="v === t.view" (click)="view(t, v)">{{ 'LuaBuilder.Build.' + v | translate }}</button> }<button mat-stroked-button type="button" class="push" (click)="remove(t)">{{ 'LuaBuilder.Build.Remove' | translate }}</button></div><div class="row more"><button type="button" class="chip" [class.on]="!t.hideTitle" [attr.aria-pressed]="!t.hideTitle" (click)="title(t)">{{ 'LuaBuilder.Build.ShowTitle' | translate }}</button>@if (canStat(t)) { @for (s of stats; track s) { <button type="button" class="chip" [class.on]="t.stats?.includes(s)" [attr.aria-pressed]="!!t.stats?.includes(s)" (click)="stat(t, s)">{{ 'LuaBuilder.Build.' + s | translate }}</button> } }
      @if (canColor(t)) { <label class="paint"><input type="color" [value]="t.color ?? colors().value" (input)="paint(t, $any($event.target).value)" />{{ 'LuaBuilder.Build.OwnColor' | translate }}</label>@for (c of tileColors; track c) { <button type="button" class="swatch" [class.on]="t.color === c" [style.background]="c" [attr.aria-label]="c" [attr.aria-pressed]="t.color === c" (click)="paint(t, c)"></button> }@if (t.color) { <button type="button" class="chip" (click)="paint(t, null)">{{ 'LuaBuilder.Build.ResetColor' | translate }}</button> } }</div>@if (noRoom()) { <p class="hint" role="status">{{ 'LuaBuilder.Build.ViewNoRoom' | translate }}</p> }</div> }
    @else if (state.page()!.tiles.length) { <p class="hint">{{ 'LuaBuilder.Build.Select' | translate }}</p> }
    <lb-color-panel />
  </div>
  <div class="lib"><h3>{{ 'LuaBuilder.Build.Library' | translate }}</h3>
    <input type="search" [placeholder]="'LuaBuilder.Build.Search' | translate" [attr.aria-label]="'LuaBuilder.Build.Search' | translate" (input)="search.set($any($event.target).value)" />
    @if (!search().trim()) { <div class="row">@for (g of groups(); track g.id) { <button type="button" class="chip" [class.on]="g.id === group().id" [attr.aria-pressed]="g.id === group().id" (click)="groupId.set(g.id)">{{ state.text(g.name) }}</button> }</div> }
    <div class="shelf" [style.background]="colors().background">@for (v of shelf(); track v.id) { <button type="button" [title]="state.text(v.name)" [attr.aria-label]="state.text(v.name)" (click)="add(v)"><lb-tile [value]="v.id" [view]="first(v)" [w]="first(v) === 'ring' ? 150 : 200" [h]="first(v) === 'ring' ? 150 : 112" /></button> } @empty { <p class="hint">{{ 'LuaBuilder.Build.NoHit' | translate }}</p> }</div>
  </div>`,
})
export class StepBuild {
  protected readonly state = inject(BuilderState)
  protected readonly grid = GRID
  protected readonly cell = computed(() => this.state.layout().cell)
  protected readonly screenSet = computed(() => screenOf(this.state.project()))
  protected readonly small = computed(() => { const p = this.state.project(), s = this.state.page(); return p && s ? tooSmall(p, s).length : 0 })
  protected readonly tileColors = TILE_COLORS
  protected change(c: Partial<Screen>): void { this.state.change((p) => setScreen(p, c)) }
  protected readonly colors = computed(() => colorsOf(this.state.project()))
  protected readonly search = signal('')
  protected readonly groupId = signal<string | null>(null)
  protected readonly drag = signal<Drag | null>(null)
  protected readonly noRoom = signal(false)
  private readonly screen = viewChild.required<ElementRef<HTMLElement>>('screen')
  protected readonly groups = computed(() => libraryGroups(this.state.project()?.models ?? [], this.state.project()?.equipment))
  protected readonly group = computed(() => this.groups().find((g) => g.id === this.groupId()) ?? this.groups()[0])
  protected readonly shelf = computed((): readonly ValueDef[] => {
    const s = this.search().trim().toLowerCase()
    if (!s) return this.group().values
    const all = new Map(this.groups().flatMap((g) => g.values).map((v) => [v.id, v]))
    return [...all.values()].filter((v) => v.name.de.toLowerCase().includes(s) || v.name.en.toLowerCase().includes(s))
  })

  protected name(id: string): string { const v = valueDef(id); return v ? this.state.text(v.name) : id }
  protected first(v: ValueDef): ViewKind { return viewsFor(v)[0] }
  protected views(t: Tile): ViewKind[] { const v = valueDef(t.value); return v ? viewsFor(v) : [] }
  protected areaOf(t: Tile): Area { const d = this.drag(); return d && d.id === t.id ? d.to : t }

  protected readonly askDrop = signal(false)
  protected page(id: string): void { this.askDrop.set(false); this.state.pageId.set(id); this.state.tileId.set(null) }
  protected newPage(): void { let id = ''; this.state.change((p) => { const r = addPage(p); id = r.pageId; return r.project }); this.page(id) }
  protected dropPage(): void { const p = this.state.project()!, id = this.state.page()!.id, i = p.pages.findIndex((s) => s.id === id); this.state.change((x) => removePage(x, id)); this.page(p.pages[i ? i - 1 : 1].id) }
  protected add(v: ValueDef): void {
    let page = '', tile = ''
    this.state.change((p) => { const r = addTile(p, this.state.page()!.id, v.id, this.first(v)); page = r.pageId; tile = r.tileId; return r.project })
    this.state.pageId.set(page); this.state.tileId.set(tile); this.noRoom.set(false)
  }
  protected view(t: Tile, v: ViewKind): void { if (v !== t.view) this.restyle((p) => setView(p, this.state.page()!.id, t.id, v)) }
  protected title(t: Tile): void { this.restyle((p) => setTitle(p, this.state.page()!.id, t.id, !!t.hideTitle)) }
  protected canColor(t: Tile): boolean { return hasColor(t.view) }
  protected paint(t: Tile, c: string | null): void { this.state.change((p) => setTileColor(p, this.state.page()!.id, t.id, c)) }
  protected readonly stats = STATS
  protected canStat(t: Tile): boolean { return hasStats(t.value, t.view) }
  protected stat(t: Tile, s: Stat): void { this.restyle((p) => toggleStat(p, this.state.page()!.id, t.id, s)) }
  private restyle(f: (p: Project) => Project): void { const before = this.state.project(); this.state.change(f); this.noRoom.set(this.state.project() === before) }
  protected remove(t: Tile): void { this.state.change((p) => removeTile(p, this.state.page()!.id, t.id)); this.state.tileId.set(null) }

  protected grab(e: PointerEvent, t: Tile, resize: boolean): void {
    if (e.button) return
    e.stopPropagation()
    this.state.tileId.set(t.id); this.noRoom.set(false)
    this.screen().nativeElement.setPointerCapture(e.pointerId)
    this.drag.set({ id: t.id, resize, px: e.clientX, py: e.clientY, from: t, to: { x: t.x, y: t.y, w: t.w, h: t.h }, ok: true })
  }
  protected move(e: PointerEvent): void {
    const d = this.drag(), t = d && this.state.page()!.tiles.find((x) => x.id === d.id); if (!d || !t) return
    const box = this.screen().nativeElement.getBoundingClientRect()
    const dx = Math.round(((e.clientX - d.px) / box.width) * GRID.columns), dy = Math.round(((e.clientY - d.py) / box.height) * GRID.rows)
    const f = d.from, to = this.limit(t, d.resize ? { x: f.x, y: f.y, w: f.w + dx, h: f.h + dy } : { x: f.x + dx, y: f.y + dy, w: f.w, h: f.h }, d.resize)
    this.drag.set({ ...d, to, ok: fits(to, t, to.h < t.h || to.w < t.w ? this.cell().h : undefined) && isFree(this.state.page()!, to, t.id) })
  }
  private limit(t: Tile, a: Area, resize: boolean): Area {
    const c = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
    return resize ? { ...a, w: c(a.w, 1, GRID.columns - a.x), h: c(a.h, 1, GRID.rows - a.y) } : { ...a, x: c(a.x, 0, GRID.columns - t.w), y: c(a.y, 0, GRID.rows - t.h) }
  }
  protected drop(): void { const d = this.drag(); this.drag.set(null); if (d) this.state.change((p) => placeTile(p, this.state.page()!.id, d.id, d.to)) }
  protected key(e: KeyboardEvent, t: Tile): void {
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); this.remove(t); return }
    const s = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key]; if (!s) return
    e.preventDefault()
    const a = this.state.page()!.tiles.find((x) => x.id === t.id) ?? t // der neueste Stand, auch bei schnellen Tasten
    this.state.change((p) => placeTile(p, this.state.page()!.id, a.id, e.shiftKey ? { x: a.x, y: a.y, w: a.w + s[0], h: a.h + s[1] } : { x: a.x + s[0], y: a.y + s[1], w: a.w, h: a.h }))
  }
}
