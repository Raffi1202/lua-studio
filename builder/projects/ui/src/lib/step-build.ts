import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, linkedSignal, signal, viewChild } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { TranslatePipe } from '@ngx-translate/core'
import { GRID, PHOTO_VALUE, STATS, addPage, addPhoto, addTile, newId, photoFits, photoOf, removePhoto, setWhole, TITLE_MAX, addOwnTile, ownTile, setClear, setTilePhoto, setTitleText, colorsOf, fits, hasColor, hasStats, isFree, libraryGroups, placeTile, removePage, removeTile, TILE_COLORS, screenOf, setScreen, setTileColor, setTitle, setView, toggleStat, tooSmall, valueDef, viewsFor, type Area, type OwnTile, type Photo, type Project, type Screen, type Stat, type Tile, type ValueDef, type ViewKind } from '@lua-builder/core'
import { BuilderState } from './builder-state'
import { ColorPanel } from './color-panel'
import { HeaderPanel } from './header-panel'
import { loadPhoto } from './load-photo'
import { ScreenBars } from './screen-bars'
import { TileView } from './tile-view'
import { CARD_STYLES } from './styles'

interface Drag { readonly id: string; readonly resize: boolean; readonly px: number; readonly py: number; readonly from: Area; readonly to: Area; readonly ok: boolean }

@Component({
  selector: 'lb-step-build', imports: [TileView, ColorPanel, HeaderPanel, ScreenBars, TranslatePipe, MatButtonModule], changeDetection: ChangeDetectionStrategy.OnPush,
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
    .chip { padding: 7px 11px; font-size: 13px; } .headhit { position: absolute; left: 0; right: 0; top: 0; width: 100%; padding: 0; border: 0; background: none; cursor: pointer; } .tools { display: flex; gap: 6px; margin-left: auto; } .headhit:hover, .headhit.on { box-shadow: inset 0 0 0 2px var(--fs-brand-hover, #5FA0F8); }
    .photos { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 10px; } .pick { position: relative; overflow: hidden; } .pick input[type=file] { position: absolute; inset: 0; opacity: 0; width: 100%; margin: 0; padding: 0; cursor: pointer; } .pick:focus-within { outline: 3px solid var(--fs-brand-hover, #5FA0F8); } .photo { position: relative; } .photo button { padding: 0; border: 0; background: none; cursor: pointer; } .photo img { display: block; width: 66px; height: 42px; object-fit: cover; border-radius: 5px; } .photo .x { position: absolute; top: -6px; right: -6px; width: 20px; height: 20px; border-radius: 50%; background: #1B2844; color: #fff; line-height: 18px; } .thumb { padding: 0; border: 2px solid transparent; border-radius: 6px; background: none; cursor: pointer; } .thumb.on { border-color: var(--fs-brand, #2563EB); } .thumb img { display: block; width: 46px; height: 30px; object-fit: cover; border-radius: 4px; } .words { width: 170px; padding: 6px 8px; font-size: 13px; }
    .mine { position: relative; display: block; } .shelf .mine > button:first-child { width: 100%; } .shelf .mine small { display: block; padding: 3px; font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .shelf .mine .x { position: absolute; top: 0; right: 0; width: 20px; height: 20px; border-radius: 50%; background: #1B2844; color: #fff; }
    @media (max-width: 980px) { :host { grid-template-columns: 1fr; } }`],
  template: `
  <div>
    <div class="bar" role="tablist">@for (s of state.project()!.pages; track s.id; let i = $index) { <button type="button" role="tab" class="chip" [class.on]="s.id === state.page()!.id" [attr.aria-selected]="s.id === state.page()!.id" (click)="page(s.id)">{{ 'LuaBuilder.Build.Page' | translate }} {{ i + 1 }}</button> }
      <button type="button" class="chip" (click)="newPage()">+ {{ 'LuaBuilder.Build.AddPage' | translate }}</button>
      @if (state.project()!.pages.length > 1) { <button type="button" class="chip push" (click)="state.page()!.tiles.length ? askDrop.set(true) : dropPage()">{{ 'LuaBuilder.Build.RemovePage' | translate }}</button> }
    </div>
    @if (askDrop()) { <div class="note" role="alert"><span>{{ (state.page()!.tiles.length === 1 ? 'LuaBuilder.Build.RemovePageAskOne' : 'LuaBuilder.Build.RemovePageAsk') | translate: { count: state.page()!.tiles.length } }}</span><button mat-flat-button type="button" (click)="dropPage()">{{ 'LuaBuilder.Yes' | translate }}</button><button mat-button type="button" (click)="askDrop.set(false)">{{ 'LuaBuilder.No' | translate }}</button></div> }
    <div class="bar"><button type="button" class="chip" [class.on]="screenSet().size === 'normal'" [attr.aria-pressed]="screenSet().size === 'normal'" (click)="change({ size: 'normal' })">{{ 'LuaBuilder.Build.Normal' | translate }}</button><button type="button" class="chip" [class.on]="screenSet().size === 'compact'" [attr.aria-pressed]="screenSet().size === 'compact'" (click)="change({ size: 'compact' })">{{ 'LuaBuilder.Build.Compact' | translate }}</button>
      <button type="button" class="chip gap" [class.on]="screenSet().alarmBar" [attr.aria-pressed]="screenSet().alarmBar" (click)="change({ alarmBar: !screenSet().alarmBar })">{{ 'LuaBuilder.Build.AlarmBar' | translate }}</button><button type="button" class="chip" [class.on]="screenSet().phaseBar" [attr.aria-pressed]="screenSet().phaseBar" (click)="change({ phaseBar: !screenSet().phaseBar })">{{ 'LuaBuilder.Build.PhaseBar' | translate }}</button>
      <span class="tools"><button type="button" class="chip" [class.on]="panel() === 'header'" [attr.aria-expanded]="panel() === 'header'" (click)="toggle('header')">{{ 'LuaBuilder.Header.Title' | translate }} …</button><button type="button" class="chip" [class.on]="panel() === 'colors'" [attr.aria-expanded]="panel() === 'colors'" (click)="toggle('colors')">{{ 'LuaBuilder.Colors.Title' | translate }} …</button></span></div>
    <div class="display" [style.aspect-ratio]="state.layout().w / state.layout().h" [style.background-color]="colors().background"><lb-screen-bars [layout]="state.layout()" [title]="state.project()!.name" [colors]="colors()" [page]="pageNumber()" />
    <button type="button" class="headhit" [style.height.%]="state.layout().header.h / state.layout().h * 100" [title]="'LuaBuilder.Header.Edit' | translate" [attr.aria-label]="'LuaBuilder.Header.Edit' | translate" [attr.aria-expanded]="panel() === 'header'" [class.on]="panel() === 'header'" (click)="toggle('header')"></button>
    <div #screen class="screen" [style.top.%]="state.layout().area.y / state.layout().h * 100" [style.height.%]="state.layout().area.h / state.layout().h * 100" [class.grid]="drag()" [style.background-color]="colors().background" (pointerdown)="state.tileId.set(null); panel.set(null)" (pointermove)="move($event)" (pointerup)="drop()" (pointercancel)="drag.set(null)">
      @for (t of state.page()!.tiles; track t.id) { @let a = areaOf(t);
        <div class="tile" role="button" tabindex="0" [attr.aria-label]="label(t)" [class.on]="t.id === state.tileId()" [class.drag]="drag()?.id === t.id" [class.bad]="drag()?.id === t.id && !drag()!.ok"
          [style.left.%]="a.x / grid.columns * 100" [style.top.%]="a.y / grid.rows * 100" [style.width.%]="a.w / grid.columns * 100" [style.height.%]="a.h / grid.rows * 100"
          (pointerdown)="grab($event, t, false)" (focus)="state.tileId.set(t.id)" (keydown)="key($event, t)">
          <lb-tile [value]="t.value" [view]="t.view" [w]="a.w * cell().w - 6" [h]="a.h * cell().h - 6" [hideTitle]="!!t.hideTitle" [stats]="t.stats ?? []" [color]="t.color" [photo]="photoOf(state.project(), t)" [whole]="!!t.whole" [clear]="!!t.clear" [title]="t.title" />
          @if (t.id === state.tileId()) { <span class="corner" (pointerdown)="grab($event, t, true)"></span> }
        </div> }
      @if (!state.page()!.tiles.length) { <div class="empty" [style.color]="colors().label">{{ 'LuaBuilder.Build.Empty' | translate }}</div> }
    </div></div>
    @if (!screenSet().alarmBar) { <p class="hint tight">{{ 'LuaBuilder.Build.NoAlarmBar' | translate }}</p> }
    @if (small()) { <p class="hint tight" role="status">{{ (small() === 1 ? 'LuaBuilder.Build.SmallOne' : 'LuaBuilder.Build.Small') | translate: { count: small() } }}</p> }
    @if (state.load(); as l) { <div class="load"><b>{{ 'LuaBuilder.Build.Load' | translate }}</b><div class="rail"><div [class]="l.level" [style.width.%]="l.percent > 100 ? 100 : l.percent"></div></div><span>{{ l.percent }} % · {{ 'LuaBuilder.Build.' + l.level | translate }} ({{ 'LuaBuilder.Build.LoadHint' | translate }})</span></div>
      @if (l.level === 'over') { <p class="hint">{{ 'LuaBuilder.Build.OverHint' | translate }}</p> } }
    @if (state.tile(); as t) { <div class="panel"><h3>{{ label(t) }}</h3><div class="row">@if (t.view === 'photo') { <button type="button" class="chip" [class.on]="!t.whole" [attr.aria-pressed]="!t.whole" (click)="whole(t, false)">{{ 'LuaBuilder.Photo.Fill' | translate }}</button><button type="button" class="chip" [class.on]="t.whole" [attr.aria-pressed]="!!t.whole" (click)="whole(t, true)">{{ 'LuaBuilder.Photo.Whole' | translate }}</button> }@for (v of views(t); track v) { <button type="button" class="chip" [class.on]="v === t.view" [attr.aria-pressed]="v === t.view" (click)="view(t, v)">{{ 'LuaBuilder.Build.' + v | translate }}</button> }<button mat-stroked-button type="button" class="push" (click)="remove(t)">{{ 'LuaBuilder.Build.Remove' | translate }}</button></div>@if (t.view !== 'photo') { <div class="row more"><button type="button" class="chip" [class.on]="!t.hideTitle" [attr.aria-pressed]="!t.hideTitle" (click)="title(t)">{{ 'LuaBuilder.Build.ShowTitle' | translate }}</button>@if (!t.hideTitle) { <input class="words" [value]="t.title ?? ''" [placeholder]="name(t.value)" [attr.maxlength]="titleMax" [attr.aria-label]="'LuaBuilder.Build.OwnTitle' | translate" (input)="words(t, $any($event.target).value)" /> }@if (canStat(t)) { @for (s of stats; track s) { <button type="button" class="chip" [class.on]="t.stats?.includes(s)" [attr.aria-pressed]="!!t.stats?.includes(s)" (click)="stat(t, s)">{{ 'LuaBuilder.Build.' + s | translate }}</button> } }
      @if (canColor(t)) { <label class="paint"><input type="color" [value]="t.color ?? colors().value" (input)="paint(t, $any($event.target).value)" />{{ 'LuaBuilder.Build.OwnColor' | translate }}</label>@for (c of tileColors; track c) { <button type="button" class="swatch" [class.on]="t.color === c" [style.background]="c" [attr.aria-label]="c" [attr.aria-pressed]="t.color === c" (click)="paint(t, c)"></button> }@if (t.color) { <button type="button" class="chip" (click)="paint(t, null)">{{ 'LuaBuilder.Build.ResetColor' | translate }}</button> } }</div> }
      <div class="row more"><label class="chip pick"><input type="file" accept="image/*" (change)="pick($event, t)" />{{ (t.photo ? 'LuaBuilder.Photo.Change' : 'LuaBuilder.Photo.Load') | translate }}</label>
        @for (f of state.project()!.photos ?? []; track f.id) { <button type="button" class="thumb" [class.on]="t.photo === f.id" [attr.aria-pressed]="t.photo === f.id" [title]="f.name" [attr.aria-label]="f.name" (click)="setPhoto(t, f.id)"><img [src]="f.data" alt="" /></button> }
        @if (t.photo && t.view !== 'photo') { <button type="button" class="chip" [class.on]="!t.clear" [attr.aria-pressed]="!t.clear" (click)="clear(t, !t.clear)">{{ 'LuaBuilder.Photo.Dim' | translate }}</button><button type="button" class="chip" (click)="setPhoto(t, null)">{{ 'LuaBuilder.Photo.None' | translate }}</button> }</div>
      @if (state.ownTiles()) { <div class="row more">@if (naming() === t.id) { <input #own class="words" [value]="t.title || label(t)" maxlength="40" [attr.aria-label]="'LuaBuilder.Own.Name' | translate" (keydown.enter)="keep(t, own.value)" /><button mat-flat-button type="button" (click)="keep(t, own.value)">{{ 'LuaBuilder.Own.Yes' | translate }}</button><button mat-button type="button" (click)="naming.set(null)">{{ 'LuaBuilder.Own.Cancel' | translate }}</button> } @else { <button type="button" class="chip" (click)="naming.set(t.id)">{{ 'LuaBuilder.Own.Save' | translate }}</button> }</div> }
      @if (noRoom()) { <p class="hint" role="status">{{ 'LuaBuilder.Build.ViewNoRoom' | translate }}</p> }</div> }
    @else if (!panel() && state.page()!.tiles.length) { <p class="hint">{{ 'LuaBuilder.Build.Select' | translate }}</p> }
    @switch (panel()) { @case ('header') { <lb-header-panel /> } @case ('colors') { <lb-color-panel /> } }
  </div>
  <div class="lib"><h3>{{ 'LuaBuilder.Build.Library' | translate }}</h3>
    <input type="search" [placeholder]="'LuaBuilder.Build.Search' | translate" [attr.aria-label]="'LuaBuilder.Build.Search' | translate" (input)="search.set($any($event.target).value)" />
    <div class="photos"><label class="chip pick"><input type="file" accept="image/*" multiple (change)="pick($event)" />+ {{ 'LuaBuilder.Photo.Add' | translate }}</label>
      @for (f of state.project()!.photos ?? []; track f.id) { <span class="photo"><button type="button" [title]="f.name" [attr.aria-label]="('LuaBuilder.Photo.Use' | translate) + ': ' + f.name" (click)="usePhoto(f)"><img [src]="f.data" alt="" /></button><button type="button" class="x" [attr.aria-label]="('LuaBuilder.Photo.Remove' | translate) + ': ' + f.name" (click)="askPhoto.set(f)">×</button></span> }</div>
    @if (ownError()) { <p class="hint" role="alert">{{ 'LuaBuilder.Own.Full' | translate }}</p> }
    @if (askOwn(); as o) { <div class="note" role="alert"><span>{{ 'LuaBuilder.Own.RemoveAsk' | translate: { name: o.name } }}</span><button mat-flat-button type="button" (click)="dropOwn(o)">{{ 'LuaBuilder.Yes' | translate }}</button><button mat-button type="button" (click)="askOwn.set(null)">{{ 'LuaBuilder.No' | translate }}</button></div> }
    @for (e of photoError(); track $index) { <p class="hint" role="alert">{{ e.name }}: {{ 'LuaBuilder.Photo.' + e.why | translate }}</p> }
    @if (askPhoto(); as f) { <div class="note" role="alert"><span>{{ 'LuaBuilder.Photo.RemoveAsk' | translate: { name: f.name } }}</span><button mat-flat-button type="button" (click)="dropPhoto(f)">{{ 'LuaBuilder.Yes' | translate }}</button><button mat-button type="button" (click)="askPhoto.set(null)">{{ 'LuaBuilder.No' | translate }}</button></div> }
    @if (!search().trim()) { <div class="row">@if (state.ownTiles()) { <button type="button" class="chip" [class.on]="mine()" [attr.aria-pressed]="mine()" (click)="groupId.set('mine')">{{ 'LuaBuilder.Own.Group' | translate }}</button> }@for (g of groups(); track g.id) { <button type="button" class="chip" [class.on]="!mine() && g.id === group().id" [attr.aria-pressed]="!mine() && g.id === group().id" (click)="groupId.set(g.id)">{{ state.text(g.name) }}</button> }</div> }
    <div class="shelf" [style.background]="colors().background">@for (o of ownShelf(); track o.id) { <span class="mine"><button type="button" [title]="o.name" [attr.aria-label]="o.name" (click)="useOwn(o)"><lb-tile [value]="o.look.value" [view]="o.look.view" [w]="o.look.w * cell().w - 6" [h]="o.look.h * cell().h - 6" [hideTitle]="!!o.look.hideTitle" [stats]="o.look.stats ?? []" [color]="o.look.color" [photo]="o.photo" [whole]="!!o.look.whole" [clear]="!!o.look.clear" [title]="o.look.title" /><small [style.color]="colors().label">{{ o.name }}</small></button><button type="button" class="x" [attr.aria-label]="('LuaBuilder.Own.Remove' | translate) + ': ' + o.name" (click)="askOwn.set(o)">×</button></span> }@for (v of shelf(); track v.id) { <button type="button" [title]="state.text(v.name)" [attr.aria-label]="state.text(v.name)" (click)="add(v)"><lb-tile [value]="v.id" [view]="first(v)" [w]="first(v) === 'ring' ? 150 : 200" [h]="first(v) === 'ring' ? 150 : 112" /></button> } @empty { @if (!ownShelf().length) { <p class="hint" [style.color]="colors().label">{{ (mine() ? 'LuaBuilder.Own.Empty' : 'LuaBuilder.Build.NoHit') | translate }}</p> } }</div>
  </div>`,
})
export class StepBuild {
  protected readonly state = inject(BuilderState)
  protected readonly grid = GRID
  protected readonly cell = computed(() => this.state.layout().cell)
  protected readonly screenSet = computed(() => screenOf(this.state.project()))
  protected readonly small = computed(() => { const p = this.state.project(), s = this.state.page(); return p && s ? tooSmall(p, s).length : 0 })
  protected readonly tileColors = TILE_COLORS
  /** Einstellungen unter dem Display nur auf Wunsch; eine angeklickte Kachel löst sie ab */
  protected readonly panel = linkedSignal<string | null, 'header' | 'colors' | null>({ source: this.state.tileId, computation: (id, old) => (id ? null : old?.value ?? null) })
  protected toggle(p: 'header' | 'colors'): void { const open = this.panel() === p; this.state.tileId.set(null); this.panel.set(open ? null : p) }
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
    if (!s) return this.mine() ? [] : this.group().values
    const all = new Map(this.groups().flatMap((g) => g.values).map((v) => [v.id, v]))
    return [...all.values()].filter((v) => v.name.de.toLowerCase().includes(s) || v.name.en.toLowerCase().includes(s))
  })

  protected readonly mine = computed(() => this.groupId() === 'mine' && !!this.state.ownTiles())
  protected readonly ownShelf = computed(() => { const s = this.search().trim().toLowerCase(), l = this.state.ownTiles() ?? []; return s ? l.filter((o) => o.name.toLowerCase().includes(s)) : this.mine() ? l : [] })
  protected readonly naming = signal<string | null>(null)
  protected readonly askOwn = signal<OwnTile | null>(null)
  protected readonly ownError = signal(false)
  protected async keep(t: Tile, name: string): Promise<void> {
    const own = ownTile(this.state.project()!, t, name.trim() || this.label(t)), ok = await this.state.setOwnTiles([own, ...(this.state.ownTiles() ?? [])])
    this.ownError.set(!ok); this.naming.set(null); if (ok) this.groupId.set('mine')
  }
  protected useOwn(o: OwnTile): void {
    const r = addOwnTile(this.state.project()!, this.state.page()!.id, o, this.cell().h)
    this.photoError.set(r ? [] : [{ name: o.name, why: 'TooBig' }]); if (r) this.place(() => r)
  }
  protected async dropOwn(o: OwnTile): Promise<void> { this.askOwn.set(null); this.ownError.set(!(await this.state.setOwnTiles((this.state.ownTiles() ?? []).filter((x) => x.id !== o.id)))) }
  protected readonly titleMax = TITLE_MAX
  protected words(t: Tile, text: string): void { this.state.change((p) => setTitleText(p, this.state.page()!.id, t.id, text)) }
  protected setPhoto(t: Tile, id: string | null): void { this.state.change((p) => setTilePhoto(p, this.state.page()!.id, t.id, id)) }
  protected clear(t: Tile, on: boolean): void { this.state.change((p) => setClear(p, this.state.page()!.id, t.id, on)) }
  protected name(id: string): string { const v = valueDef(id); return v ? this.state.text(v.name) : id }
  protected label(t: Tile): string { return t.title || t.view !== 'photo' ? t.title || this.name(t.value) : photoOf(this.state.project(), t)?.name ?? '' }
  protected readonly photoOf = photoOf
  protected readonly pageNumber = computed(() => (this.state.project()?.pages.findIndex((s) => s.id === this.state.page()?.id) ?? 0) + 1)
  protected readonly photoError = signal<readonly { readonly name: string; readonly why: 'BadFile' | 'TooBig' }[]>([])
  protected readonly askPhoto = signal<Photo | null>(null)
  protected whole(t: Tile, on: boolean): void { this.state.change((p) => setWhole(p, this.state.page()!.id, t.id, on)) }
  protected async pick(e: Event, target?: Tile): Promise<void> {
    const el = e.target as HTMLInputElement, files = [...(el.files ?? [])], id = this.state.openId(), page = this.state.page()!.id; el.value = ''; this.photoError.set([])
    const refuse = (name: string, why: 'BadFile' | 'TooBig') => this.photoError.update((l) => [...l, { name, why }])
    for (const file of files) {
      const r = await loadPhoto(file).catch(() => null)
      if (this.state.openId() !== id) return // inzwischen ein anderes Projekt offen
      if (!r) { refuse(file.name, 'BadFile'); continue }
      if (!photoFits(this.state.project()!, r.data)) { refuse(file.name, 'TooBig'); continue }
      const photo: Photo = { ...r, id: newId('f') }
      this.state.change((p) => addPhoto(p, photo))
      if (target) this.state.change((p) => setTilePhoto(p, page, target.id, photo.id)); else this.usePhoto(photo)
    }
  }
  protected usePhoto(f: Photo): void { this.place((p) => addTile(p, this.state.page()!.id, PHOTO_VALUE, 'photo', f.id)) }
  protected dropPhoto(f: Photo): void { this.askPhoto.set(null); this.state.tileId.set(null); this.state.change((p) => removePhoto(p, f.id)) }
  protected first(v: ValueDef): ViewKind { return viewsFor(v)[0] }
  protected views(t: Tile): ViewKind[] { const v = valueDef(t.value); return v ? viewsFor(v) : [] }
  protected areaOf(t: Tile): Area { const d = this.drag(); return d && d.id === t.id ? d.to : t }

  protected readonly askDrop = signal(false)
  protected page(id: string): void { this.askDrop.set(false); this.state.pageId.set(id); this.state.tileId.set(null) }
  protected newPage(): void { let id = ''; this.state.change((p) => { const r = addPage(p); id = r.pageId; return r.project }); this.page(id) }
  protected dropPage(): void { const p = this.state.project()!, id = this.state.page()!.id, i = p.pages.findIndex((s) => s.id === id); this.state.change((x) => removePage(x, id)); this.page(p.pages[i ? i - 1 : 1].id) }
  protected add(v: ValueDef): void { this.place((p) => addTile(p, this.state.page()!.id, v.id, this.first(v))) }
  private place(f: (p: Project) => ReturnType<typeof addTile>): void {
    let page = '', tile = ''
    this.state.change((p) => { const r = f(p); page = r.pageId; tile = r.tileId; return r.project })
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
