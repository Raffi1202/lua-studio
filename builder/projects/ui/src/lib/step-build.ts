import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, linkedSignal, signal, viewChild } from '@angular/core'
import { MatButtonModule } from '@angular/material/button'
import { TranslatePipe } from '@ngx-translate/core'
import { ALIGNS, alignOf, setAlign, type Align, type DrawInput, forProject, hasMark, isFlightPage, missingStats, isPlainButton, ONLY_TEXT, resetOf, BUTTON_TOPIC, buttonPresets, searchButtons, COLS_MAX, COL_NAME, FLIGHT_EXTRAS, colName, colStats, flightCols, setCols, type FlightCol, type FlightStat, CYLINDERS_MAX, TANK_MAX, cylinderCount, setCylinders, setTank, tankSize, tileParts, togglePart, type TilePart, CELLS_MAX, SENSOR_CELLS, chosenCells, setCells, ROW_NAME, inkOn, phasesOf, showPhase, linkRows, rowHidden, partsOf, setRow, type RowLook, BAR_MIN, GRID, barSpan, boxOf, movePhase, placeOf, placePhase, rowAt, screenLayout, setBarSpan, setPhaseHeight, type Bar, type BarId, type Span, addPreset, presetsOf, tileName, type Preset, savedOnlyPhotos, searchShelves, shelves, PHOTO_VALUE, STATS, addPage, addPhoto, addTile, newId, photoFits, photoOf, setMark, tidyPhotos, setWhole, setCrop, type Crop, TITLE_MAX, addOwnTile, ownTile, setClear, setTilePhoto, setTitleText, colorsOf, fits, hasColor, hasStats, isFree, libraryGroups, placeTile, removePage, removeTile, TILE_COLORS, screenOf, setTileColor, setTitle, setView, toggleStat, tooSmall, valueDef, viewsFor, type Area, type ModelType, type OwnTile, type Photo, type Project, type Stat, type Tile, type ValueDef, type ViewKind, tileHelp, madeByLua, valuesWithoutSensor } from '@lua-builder/core'
import { BuilderState } from './builder-state'
import { RadioModels } from './radio-models'
import { ColorPanel } from './color-panel'
import { HeaderPanel } from './header-panel'
import { loadPhoto } from './load-photo'
import { PhotoCrop } from './photo-crop'
import { ScreenBars } from './screen-bars'
import { TileView } from './tile-view'
import { ViewPanel } from './view-panel'
import { PhasePanel } from './phase-panel'
import { CARD_STYLES } from './styles'

type Tab = 'tiles' | 'mine'
/** Einstellungen unter dem Display; eine angeklickte Leiste gehört zum Reiter «Anzeige» */
type Panel = 'view' | 'header' | 'colors' | BarId
interface Pull { readonly id: BarId; readonly part: 'move' | 'left' | 'right' | 'low'; readonly px: number; readonly py: number; readonly from: Project; readonly ghost: Bar | null }
interface Drag { readonly id: string; readonly resize: boolean; readonly px: number; readonly py: number; readonly from: Area; readonly to: Area; readonly ok: boolean }

@Component({
  selector: 'lb-step-build', imports: [TileView, ColorPanel, HeaderPanel, ViewPanel, PhasePanel, PhotoCrop, ScreenBars, TranslatePipe, MatButtonModule], changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [CARD_STYLES, `
    :host { display: grid; grid-template-columns: minmax(0, 1.55fr) minmax(280px, 1fr); gap: 18px; align-items: start; }
    .head { display: flex; align-items: center; gap: 6px; margin-bottom: 10px; } .pages { display: flex; flex-wrap: wrap; border: 1px solid var(--fs-border, #d9d9d9); border-radius: 6px; overflow: hidden; background: var(--fs-bg-card, #fff); } .pages button { font: 13px/1.2 inherit; font-family: inherit; padding: 8px 13px; border: 0; background: none; color: inherit; cursor: pointer; } .pages button + button { border-left: 1px solid var(--fs-border, #d9d9d9); } .pages .on { background: var(--fs-brand, #2563EB); color: #fff; } .pages button:focus-visible { outline: 3px solid var(--fs-brand-hover, #5FA0F8); outline-offset: -3px; } .chip.plain { border-color: transparent; background: none; }
    .display { position: relative; border-radius: 8px; overflow: hidden; } .hint.tight { margin: 6px 0 0; }
    .screen { position: absolute; left: 0; right: 0; touch-action: none; user-select: none; outline-offset: 2px; } .screen:focus { outline: none; }
    .screen.grid { background-image: linear-gradient(to right, rgba(128, 140, 152, .28) 1px, transparent 1px), linear-gradient(to bottom, rgba(128, 140, 152, .28) 1px, transparent 1px); }
    .tile { position: absolute; box-sizing: border-box; padding: 3px; border: 0; background: none; cursor: grab; } .tile lb-tile { width: 100%; height: 100%; } .tile.on lb-tile { outline: 2px solid var(--fs-brand-hover, #5FA0F8); border-radius: 6px; } .tile:focus-visible { outline: 2px solid #fff; }
    .tile.bad lb-tile { outline: 2px solid var(--fs-error-fg, #DC2626); opacity: .7; } .tile.drag { z-index: 2; cursor: grabbing; }
    .corner { position: absolute; right: 0; bottom: 0; width: 22px; height: 22px; cursor: nwse-resize; border-right: 4px solid var(--fs-brand-hover, #5FA0F8); border-bottom: 4px solid var(--fs-brand-hover, #5FA0F8); border-radius: 0 0 8px 0; }
    .empty { position: absolute; inset: 0; display: grid; place-items: center; font-size: 15px; pointer-events: none; }
    .load { display: grid; grid-template-columns: auto 1fr auto; gap: 10px; align-items: center; margin: 12px 0 4px; font-size: 14px; } .rail { height: 10px; border-radius: 5px; background: #dfe5ec; overflow: hidden; } .rail div { height: 100%; background: var(--fs-success-fg, #0E8040); } .rail .high { background: var(--fs-warning-fg, #C97700); } .rail .over { background: var(--fs-error-fg, #DC2626); }
    .panel { background: var(--fs-bg-card, #fff); border-radius: 8px; box-shadow: 0 1px 3px rgba(27, 40, 68, .16); padding: 12px; margin-top: 12px; } .panel h3, .lib h3 { border: 0; padding: 0; margin: 0 0 8px; } .row { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; } .swatch { width: 24px; height: 24px; padding: 0; border-radius: 50%; border: 1px solid rgba(90, 114, 146, .6); cursor: pointer; } .swatch.on { outline: 2px solid var(--fs-brand, #2563EB); outline-offset: 2px; } input[type=color] { width: 38px; height: 28px; padding: 2px; cursor: pointer; }
    .lib { background: var(--fs-bg-card, #fff); border-radius: 8px; box-shadow: 0 1px 3px rgba(27, 40, 68, .16); padding: 12px; } .lib input { width: 100%; box-sizing: border-box; margin-bottom: 8px; }
    .shelf { display: grid; grid-template-columns: repeat(auto-fill, minmax(112px, 1fr)); gap: 8px; max-height: 560px; overflow: auto; margin-top: 10px; padding: 8px; border-radius: 6px; } .shelf button { border: 0; background: none; padding: 0; cursor: pointer; border-radius: 6px; } .shelf button:hover { outline: 2px solid var(--fs-brand, #2563EB); } .shelf lb-tile { height: 78px; }
    .chip { padding: 7px 11px; font-size: 13px; } .fit { display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; margin-top: 10px; font-size: 13px; color: var(--fs-text-secondary, #5A7292); }
    .top { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; } .panel .top h3 { margin: 0 auto 0 0; } .line { display: grid; grid-template-columns: 104px 1fr; gap: 8px; align-items: center; padding: 6px 0; font-size: 13px; } .line > span { color: var(--fs-text-secondary, #5A7292); }
    .tabs { display: flex; margin: -12px -12px 12px; border-bottom: 1px solid var(--fs-border, #d9d9d9); } .tabs button { flex: 1; font: 500 14px/1.2 inherit; font-family: inherit; padding: 12px 6px; border: 0; border-bottom: 3px solid transparent; background: none; color: var(--fs-text-secondary, #5A7292); cursor: pointer; } .tabs .on { border-color: var(--fs-brand, #2563EB); color: var(--fs-text-primary, #1B2844); }
    .shelf h4 { grid-column: 1 / -1; margin: 6px 2px 0; font-size: 12px; font-weight: 500; } .shelf h4:first-child { margin-top: 0; } .shelf .wide { grid-column: 1 / -1; margin: 4px; } .headhit { position: absolute; left: 0; right: 0; top: 0; width: 100%; padding: 0; border: 0; background: none; cursor: pointer; } .tools { display: flex; gap: 6px; margin-left: auto; } .headhit:hover, .headhit.on { box-shadow: inset 0 0 0 2px var(--fs-brand-hover, #5FA0F8); }
    .barhit { position: absolute; cursor: grab; touch-action: none; user-select: none; border-radius: 5px; } .barhit:hover, .barhit.on { box-shadow: 0 0 0 2px var(--fs-brand-hover, #5FA0F8); } .barhit:focus-visible { outline: 2px solid #fff; } .barhit.fixed { cursor: pointer; } .barhit.drag { z-index: 3; cursor: grabbing; background: rgba(95, 160, 248, .45); } .low { position: absolute; left: calc(50% - 28px); width: 56px; top: max(75%, calc(100% - 6px)); height: 14px; cursor: ns-resize; } .low::after { content: ''; position: absolute; left: 6px; right: 6px; top: 3px; height: 6px; border-radius: 3px; background: var(--fs-brand-hover, #5FA0F8); } .end { position: absolute; top: 0; bottom: 0; width: 16px; cursor: ew-resize; } .end::after { content: ''; position: absolute; top: 15%; bottom: 15%; width: 6px; border-radius: 3px; background: var(--fs-brand-hover, #5FA0F8); } .end.left { left: -3px; } .end.left::after { left: 0; } .end.right { right: -3px; } .end.right::after { right: 0; }
    .photos { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 10px; } .pick { position: relative; overflow: hidden; } .pick input[type=file] { position: absolute; inset: 0; opacity: 0; width: 100%; margin: 0; padding: 0; cursor: pointer; } .pick:focus-within { outline: 3px solid var(--fs-brand-hover, #5FA0F8); } .thumb { padding: 0; border: 2px solid transparent; border-radius: 6px; background: none; cursor: pointer; } .thumb.on { border-color: var(--fs-brand, #2563EB); } .thumb img { display: block; width: 46px; height: 30px; object-fit: cover; border-radius: 4px; } .rows { align-items: start; } .rows > span { padding-top: 8px; } .linkrow { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-bottom: 6px; } .linkrow .chip:first-child { min-width: 78px; } .linkrow .words { width: 110px; } .line select { width: 240px; max-width: 100%; } .words { width: 170px; padding: 6px 8px; font-size: 13px; }
    .shelf .flight { display: flex; flex-direction: column; justify-content: space-between; height: 78px; padding: 8px; font: 12px/1.2 inherit; font-family: inherit; text-align: left; } .flight b { display: block; padding: 7px 4px; border-radius: 5px; font-size: 14px; text-align: center; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .mine { position: relative; display: block; } .shelf .mine > button:first-child { width: 100%; } .mine img { display: block; width: 100%; height: 78px; object-fit: cover; border-radius: 5px; } .shelf .mine small { display: block; padding: 3px; font-size: 11px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .shelf .mine .x { position: absolute; top: 0; right: 0; width: 20px; height: 20px; border-radius: 50%; background: #1B2844; color: #fff; }
    @media (max-width: 980px) { :host { grid-template-columns: 1fr; } }`],
  template: `
  <div>
    <div class="head"><div class="pages" role="tablist" data-help="build:page">@for (s of state.project()!.pages; track s.id; let i = $index) { <button type="button" role="tab" [class.on]="s.id === state.page()!.id" [attr.aria-selected]="s.id === state.page()!.id" (click)="page(s.id)">{{ 'LuaBuilder.Build.Page' | translate }} {{ i + 1 }}</button> }</div>
      <button type="button" class="chip" data-help="build:addPage" [attr.aria-label]="'LuaBuilder.Build.AddPage' | translate" (click)="newPage()">+</button>
      <span class="tools">@if (state.project()!.pages.length > 1) { <button type="button" class="chip plain" data-help="build:removePage" (click)="state.page()?.tiles?.length ? askDrop.set(state.page()!.id) : dropPage()">{{ 'LuaBuilder.Build.RemovePage' | translate }}</button> }<button type="button" class="chip" data-help="build:settings" [class.on]="settingsOpen()" [attr.aria-expanded]="settingsOpen()" (click)="toggle(settingsOpen() ? panel()! : 'view')">{{ 'LuaBuilder.View.Title' | translate }}</button></span></div>
    @if (askDrop() === state.page()?.id && state.project()!.pages.length > 1) { <div class="note" role="alert"><span>{{ (state.page()!.tiles.length === 1 ? 'LuaBuilder.Build.RemovePageAskOne' : 'LuaBuilder.Build.RemovePageAsk') | translate: { count: state.page()!.tiles.length } }}</span><button mat-flat-button type="button" (click)="dropPage()">{{ 'LuaBuilder.Yes' | translate }}</button><button mat-button type="button" (click)="askDrop.set(null)">{{ 'LuaBuilder.No' | translate }}</button></div> }
    <div class="display" [style.aspect-ratio]="state.layout().w / state.layout().h" [style.background-color]="colors().background"><lb-screen-bars [layout]="state.layout()" [shown]="state.phaseShown()" [title]="state.project()!.name" [colors]="colors()" [page]="pageNumber()" />
    <button type="button" class="headhit" [style.height.%]="state.layout().header.h / state.layout().h * 100" data-help="bar:header" [attr.aria-label]="'LuaBuilder.Header.Edit' | translate" [attr.aria-expanded]="panel() === 'header'" [class.on]="panel() === 'header'" (click)="toggle('header')"></button>
    <div #screen class="screen" tabindex="-1" [style.top.%]="state.layout().area.y / state.layout().h * 100" [style.height.%]="state.layout().area.h / state.layout().h * 100" [class.grid]="drag()" [style.background-size]="'calc(100% / 24) calc(100% / ' + state.layout().rows + ')'" (pointerdown)="state.tileId.set(null); panel.set(null)" (pointermove)="move($event)" (pointerup)="drop()" (pointercancel)="drag.set(null)">
      @for (t of state.page()!.tiles; track t.id) { @let a = areaOf(t); @let b = at(state.layout(), a);
        <div class="tile" role="button" [attr.data-help]="help(t.value, t.view)" tabindex="0" [attr.aria-label]="label(t)" [class.on]="t.id === state.tileId()" [class.drag]="drag()?.id === t.id" [class.bad]="drag()?.id === t.id && !drag()!.ok"
          [style.left.%]="b.left" [style.top.%]="b.top" [style.width.%]="b.width" [style.height.%]="b.height"
          (pointerdown)="grab($event, t, false)" (focus)="panel() || state.tileId.set(t.id)" (keydown)="key($event, t)">
          <lb-tile [value]="t.value" [view]="t.view" [w]="b.w" [h]="b.h" [hideTitle]="!!t.hideTitle" [stats]="t.stats ?? []" [color]="t.color" [photo]="photoOf(state.project(), t)" [whole]="!!t.whole" [crop]="t.crop" [clear]="!!t.clear" [title]="t.title" [aligned]="t" [hideMark]="!!t.hideMark || !!state.project()!.hideMarks" [rows]="t.rows" [off]="t.off" [cols]="t.cols" [back]="pageNumber() > 1" [hintText]="'LuaBuilder.Photo.Blank' | translate" />
          @if (t.id === state.tileId() && !flightPage()) { <span class="corner" data-help="tile:move" (pointerdown)="grab($event, t, true)"></span> }
        </div> }
      @if (!state.page()!.tiles.length) { <div class="empty" [style.color]="colors().label">{{ 'LuaBuilder.Build.Empty' | translate }}</div> }
    </div>
    @for (b of bars(); track b.id) { <div class="barhit" role="button" tabindex="0" [class.fixed]="b.id === 'alarm'" [class.on]="panel() === b.id" [class.drag]="b.moving" [style.left.%]="b.at.x / state.layout().w * 100" [style.width.%]="b.at.w / state.layout().w * 100" [style.top.%]="b.at.y / state.layout().h * 100" [style.height.%]="b.at.h / state.layout().h * 100" [attr.data-help]="'bar:' + b.id" [attr.aria-label]="(b.id === 'alarm' ? 'LuaBuilder.View.alarm' : 'LuaBuilder.View.phase') | translate" [attr.aria-expanded]="panel() === b.id"
        (pointerdown)="grabBar($event, b.id, 'move')" (pointermove)="moveBar($event)" (pointerup)="dropBar()" (pointercancel)="pull.set(null)" (keydown)="barKey($event, b.id)">@if (panel() === b.id) { <i class="end left" (pointerdown)="grabBar($event, b.id, 'left')"></i><i class="end right" (pointerdown)="grabBar($event, b.id, 'right')"></i>@if (b.id === 'phase') { <i class="low" (pointerdown)="grabBar($event, b.id, 'low')"></i> } }</div> }
    </div>
    @if (small()) { <p class="hint tight" role="status">{{ (small() === 1 ? 'LuaBuilder.Build.SmallOne' : 'LuaBuilder.Build.Small') | translate: { count: small() } }}</p> }
    @if (state.load(); as l) { <div class="load" data-help="build:load"><b>{{ 'LuaBuilder.Build.Load' | translate }}</b><div class="rail"><div [class]="l.level" [style.width.%]="l.percent > 100 ? 100 : l.percent"></div></div><span>{{ l.percent }} % · {{ 'LuaBuilder.Build.' + l.level | translate }} ({{ 'LuaBuilder.Build.LoadHint' | translate }})</span></div>
      @if (l.level === 'over') { <p class="hint">{{ 'LuaBuilder.Build.OverHint' | translate }}</p> } }
    @if (noRoom()) { <p class="hint" role="status">{{ 'LuaBuilder.Build.ViewNoRoom' | translate }}</p> }
    @if (state.tile(); as t) { <div class="panel"><div class="top"><h3 [attr.data-help]="help(t.value, t.view)">{{ label(t) }}</h3>
        @if (state.ownTiles() && naming() !== t.id) { <button mat-stroked-button type="button" data-help="tile:own" (click)="startNaming(t.id)">{{ 'LuaBuilder.Own.Save' | translate }}</button> }<button mat-stroked-button type="button" data-help="tile:remove" (click)="remove(t)">{{ 'LuaBuilder.Build.Remove' | translate }}</button></div>
      @if (naming() === t.id) { <div class="line" data-help="tile:own"><span>{{ 'LuaBuilder.Own.Name' | translate }}</span><div class="row"><input #own class="words" [value]="t.title || label(t)" maxlength="40" [attr.aria-label]="'LuaBuilder.Own.Name' | translate" (keydown.enter)="keep(t, own.value)" /><button mat-flat-button type="button" (click)="keep(t, own.value)">{{ 'LuaBuilder.Own.Yes' | translate }}</button><button mat-button type="button" (click)="naming.set(null)">{{ 'LuaBuilder.Own.Cancel' | translate }}</button></div></div> }
      @if (t.photo && t.view === 'photo' || views(t).length > 1) { <div class="line" data-help="tile:view"><span>{{ 'LuaBuilder.Build.View' | translate }}</span><div class="row">@if (t.view === 'photo') { <button type="button" class="chip" [class.on]="!t.whole" [attr.aria-pressed]="!t.whole" (click)="whole(t, false)">{{ 'LuaBuilder.Photo.Fill' | translate }}</button><button type="button" class="chip" [class.on]="t.whole" [attr.aria-pressed]="!!t.whole" (click)="whole(t, true)">{{ 'LuaBuilder.Photo.Whole' | translate }}</button> }@for (v of views(t); track v) { <button type="button" class="chip" [attr.data-help]="'view:' + v" [class.on]="v === t.view" [attr.aria-pressed]="v === t.view" (click)="view(t, v)">{{ 'LuaBuilder.Build.' + v | translate }}</button> }</div></div> }
      @if (t.view !== 'photo') { <div class="line" data-help="tile:title"><span>{{ 'LuaBuilder.Build.ShowTitle' | translate }}</span><div class="row"><button type="button" class="chip" [class.on]="t.hideTitle" [attr.aria-pressed]="!!t.hideTitle" (click)="t.hideTitle || title(t)">{{ 'LuaBuilder.View.Off' | translate }}</button><button type="button" class="chip" [class.on]="!t.hideTitle" [attr.aria-pressed]="!t.hideTitle" (click)="t.hideTitle && title(t)">{{ 'LuaBuilder.View.On' | translate }}</button>@if (!t.hideTitle) { <input class="words" [value]="t.title ?? ''" [placeholder]="name(t)" [attr.maxlength]="titleMax" [attr.aria-label]="'LuaBuilder.Build.OwnTitle' | translate" (input)="words(t, $any($event.target).value)" /> }</div></div> }
      @for (what of alignParts; track what) { @if (aligned(t, what); as now) { <div class="line" role="group" data-help="tile:align" [attr.aria-label]="'LuaBuilder.Build.' + what | translate"><span>{{ 'LuaBuilder.Build.' + what | translate }}</span><div class="row">@for (a of aligns; track a) { <button type="button" class="chip" [class.on]="a === now" [attr.aria-pressed]="a === now" (click)="align(t, what, a)">{{ 'LuaBuilder.Build.' + a | translate }}</button> }</div></div> } }
      @if (t.view === 'cells') { <div class="line" data-help="tile:cells"><span>{{ 'LuaBuilder.Cells.Label' | translate }}</span><div class="row"><select [attr.aria-label]="'LuaBuilder.Cells.Label' | translate" (change)="cells(t, +$any($event.target).value)"><option value="0" [selected]="!chosen(t)">{{ 'LuaBuilder.Cells.Auto' | translate: { count: sensorCells } }}</option>@for (n of cellList; track n) { <option [value]="n" [selected]="chosen(t) === n">{{ n }}S</option> }</select></div></div> }
      @if (t.view === 'cylinders') { <div class="line" data-help="tile:cylinders"><span>{{ 'LuaBuilder.Cells.Cylinders' | translate }}</span><div class="row"><select [attr.aria-label]="'LuaBuilder.Cells.Cylinders' | translate" (change)="cylinders(+$any($event.target).value)">@for (n of cylinderList; track n) { <option [value]="n" [selected]="cylinderNow() === n">{{ n }}</option> }</select></div></div> }
      @if (pieces(t); as list) { @if (list.length) { <div class="line" role="group" data-help="tile:parts" [attr.aria-label]="'LuaBuilder.Parts.Title' | translate"><span>{{ 'LuaBuilder.Parts.Title' | translate }}</span><div class="row">@for (x of list; track x) { <button type="button" class="chip" [class.on]="!t.off?.includes(x)" [attr.aria-pressed]="!t.off?.includes(x)" (click)="togglePart(t, x)">{{ 'LuaBuilder.Parts.' + x | translate }}</button> }</div></div> } }
      @if (t.view === 'tank' && pieces(t).length) { <div class="line" data-help="tile:tank"><span>{{ 'LuaBuilder.Cells.Tank' | translate }}</span><div class="row"><input class="words" type="number" min="0" [max]="tankMax" step="100" [value]="tank() || ''" [placeholder]="'LuaBuilder.Cells.NoTank' | translate" [attr.aria-label]="'LuaBuilder.Cells.Tank' | translate" (change)="setTank(+$any($event.target).value)" /> ml</div></div> }
      @if (canStat(t)) { <div class="line" data-help="tile:stats"><span>{{ 'LuaBuilder.Build.Below' | translate }}</span><div class="row">@for (s of stats; track s) { <button type="button" class="chip" [class.on]="t.stats?.includes(s)" [attr.aria-pressed]="!!t.stats?.includes(s)" (click)="stat(t, s)">{{ 'LuaBuilder.Build.' + s | translate }}</button> }</div></div>@if (statsCut(t)) { <p class="hint tight" role="status">{{ 'LuaBuilder.Build.StatsCut' | translate }}</p> } }
      @if (canColor(t)) { <div class="line paint" data-help="tile:color"><span>{{ 'LuaBuilder.Build.Color' | translate }}</span><div class="row"><input #colorHit type="color" [value]="t.color ?? (['battery', 'segments', 'tank', 'cells', 'cylinders'].includes(t.view) ? colors().ok : colors().value)" [attr.aria-label]="'LuaBuilder.Build.OwnColor' | translate" (input)="paint(t, $any($event.target).value)" />@for (c of tileColors; track c) { <button type="button" class="swatch" [class.on]="t.color === c" [style.background]="c" [attr.aria-label]="c" [attr.aria-pressed]="t.color === c" (click)="paint(t, c)"></button> }@if (t.color) { <button type="button" class="chip" [attr.aria-label]="'LuaBuilder.Build.ResetColor' | translate" (click)="colorHit.focus(); paint(t, null)">↺</button> }</div></div> }
      @if (t.view === 'link') { <div class="line rows" data-help="tile:rows"><span>{{ 'LuaBuilder.Rows.Title' | translate }}</span><div>@for (r of linkRows(t); track r.id) { <div class="linkrow" role="group" [attr.aria-label]="r.name"><button type="button" class="chip" [class.on]="!r.look.hide" [attr.aria-pressed]="!r.look.hide" [disabled]="r.last" (click)="row(t, r.id, { hide: !r.look.hide })">{{ r.name }}</button>
        @if (!r.look.hide) { <input class="words" [value]="r.look.name ?? ''" [placeholder]="r.name" [attr.maxlength]="rowMax" [attr.aria-label]="r.name + ': ' + ('LuaBuilder.Rows.Name' | translate)" (input)="row(t, r.id, { name: $any($event.target).value })" /><input #rowColor type="color" [value]="r.look.color ?? colors().ok" [attr.aria-label]="r.name + ': ' + ('LuaBuilder.Build.OwnColor' | translate)" (input)="row(t, r.id, { color: $any($event.target).value })" />@if (r.look.color) { <button type="button" class="chip" [attr.aria-label]="r.name + ': ' + ('LuaBuilder.Build.ResetColor' | translate)" (click)="rowColor.focus(); row(t, r.id, { color: undefined })">↺</button> }
          @for (s of r.sides; track s) { <button type="button" class="chip" [class.on]="r.side === s" [attr.aria-pressed]="r.side === s" [attr.aria-label]="r.name + ': ' + ('LuaBuilder.Rows.' + s | translate)" (click)="row(t, r.id, { side: s })">{{ 'LuaBuilder.Rows.' + s | translate }}</button> } }</div> }
        <p class="hint tight">{{ 'LuaBuilder.Rows.Hint' | translate }}</p></div></div> }
      @if (t.view === 'list') { <div class="line rows" data-help="tile:cols"><span>{{ 'LuaBuilder.Cols.Title' | translate }}</span><div>@for (c of cols(t); track $index; let i = $index) { <div class="linkrow" role="group" [attr.aria-label]="colLabel(c)">
          <select [attr.aria-label]="'LuaBuilder.Cols.Value' | translate" (change)="col(t, i, { value: $any($event.target).value })">@for (x of extras; track x.id) { <option [value]="x.id" [selected]="x.id === c.value">{{ state.text(x.name) }}</option> }@for (g of colGroups(); track g.id) { <optgroup [label]="state.text(g.name)">@for (v of g.values; track v.id) { <option [value]="v.id" [selected]="v.id === c.value && g.id === colGroup(c)">{{ state.text(v.name) }}</option> }</optgroup> }</select>
          @if (stats4(c).length > 1) { @for (s of stats4(c); track s) { <button type="button" class="chip" [class.on]="c.stat === s" [attr.aria-pressed]="c.stat === s" [attr.aria-label]="colLabel(c) + ': ' + ('LuaBuilder.Cols.' + s | translate)" (click)="col(t, i, { stat: s })">{{ 'LuaBuilder.Cols.' + s | translate }}</button> } }
          <input class="words" [value]="c.name ?? ''" [placeholder]="colLabel({ value: c.value, stat: c.stat, shown: c.shown })" [attr.maxlength]="colMax" [attr.aria-label]="colLabel(c) + ': ' + ('LuaBuilder.Build.OwnTitle' | translate)" (input)="col(t, i, { name: $any($event.target).value })" />
          @if (cols(t).length > 1) { <button type="button" class="chip" [attr.aria-label]="colLabel(c) + ': ' + ('LuaBuilder.Build.Remove' | translate)" (click)="dropCol(t, i)">{{ 'LuaBuilder.Build.Remove' | translate }}</button> }</div> }
        @if (cols(t).length < colsMax) { <button type="button" class="chip" (click)="addCol(t)">+ {{ 'LuaBuilder.Cols.Add' | translate }}</button> }
        <p class="hint tight">{{ 'LuaBuilder.Cols.Hint' | translate }}</p></div></div> }
      @if (t.view === 'button') { <p class="hint tight">{{ 'LuaBuilder.Reset.' + resetOf(t.value) | translate }}</p> }
      @if (marked(t) && !state.project()!.hideMarks) { <div class="line" data-help="tile:mark"><span>{{ 'LuaBuilder.Build.Mark' | translate }}</span><div class="row"><button type="button" class="chip" [class.on]="t.hideMark" [attr.aria-pressed]="!!t.hideMark" (click)="t.hideMark || mark(t)">{{ 'LuaBuilder.View.Off' | translate }}</button><button type="button" class="chip" [class.on]="!t.hideMark" [attr.aria-pressed]="!t.hideMark" (click)="t.hideMark && mark(t)">{{ 'LuaBuilder.View.On' | translate }}</button></div></div> }
      @if (t.view === 'photo') { <div class="line" data-help="tile:photo"><span>{{ 'LuaBuilder.Photo.Label' | translate }}</span><div class="row"><label class="chip pick" [class.on]="!t.photo"><input type="file" accept="image/*" (change)="pick($event, t)" />{{ (t.photo ? 'LuaBuilder.Photo.Change' : 'LuaBuilder.Photo.Load') | translate }}</label>
        @for (f of state.project()!.photos ?? []; track f.id) { <button type="button" class="thumb" [class.on]="t.photo === f.id" [attr.aria-pressed]="t.photo === f.id" [attr.aria-label]="f.name" (click)="setPhoto(t, f.id)"><img [src]="f.data" alt="" /></button> }
        @if (t.photo) { <button type="button" class="chip" (click)="setPhoto(t, null)">{{ 'LuaBuilder.Photo.None' | translate }}</button> }</div></div>
        @if (!t.whole && photoOf(state.project(), t); as f) { @let c = at(state.layout(), areaOf(t)); <div class="line rows" data-help="tile:crop"><span>{{ 'LuaBuilder.Photo.Crop' | translate }}</span><lb-photo-crop [photo]="f" [w]="c.w" [h]="c.h" [crop]="t.crop" (changed)="crop(t, $event)" /></div> }
        @if (photoError(); as e) { @if (e.tile === t.id) { <p class="hint" role="alert">{{ e.name }}: {{ 'LuaBuilder.Photo.' + e.why | translate }}</p> } } }
      @else if (t.photo) { <div class="line" data-help="tile:photo"><span>{{ 'LuaBuilder.Photo.Label' | translate }}</span><div class="row"><button type="button" class="chip" [class.on]="!t.clear" [attr.aria-pressed]="!t.clear" (click)="clear(t, !t.clear)">{{ 'LuaBuilder.Photo.Dim' | translate }}</button><button type="button" class="chip" (click)="setPhoto(t, null)">{{ 'LuaBuilder.Photo.None' | translate }}</button></div></div> }
      </div> }
    @else if (!panel() && state.page()!.tiles.length) { <p class="hint">{{ 'LuaBuilder.Build.Select' | translate }}</p> }
    <div #settings>@if (panel() === 'phase') { <div class="panel"><lb-phase-panel (removed)="flight(false)" /></div> } @else if (panel()) { <div class="panel"><div class="tabs" role="tablist">@for (x of parts; track x.id) { <button type="button" role="tab" [attr.data-help]="x.help" [class.on]="part() === x.id" [attr.aria-selected]="part() === x.id" (click)="panel.set(x.id)">{{ x.name | translate }}</button> }</div>
      @switch (part()) { @case ('header') { <lb-header-panel /> } @case ('colors') { <lb-color-panel /> } @default { <lb-view-panel /> } }</div> }</div>
  </div>
  <div class="lib"><div class="tabs" role="tablist">@for (x of tabs(); track x) { <button type="button" role="tab" [attr.data-help]="x === 'mine' ? 'build:mine' : 'build:library'" [class.on]="tab() === x" [attr.aria-selected]="tab() === x" (click)="tab.set(x)">{{ 'LuaBuilder.' + tabName[x] | translate }}</button> }</div>
    @if (ownError()) { <p class="hint" role="alert">{{ 'LuaBuilder.Own.Full' | translate }}</p> }
    @if (tab() === 'mine' && photoError(); as e) { @if (!e.tile) { <p class="hint" role="alert">{{ e.name }}: {{ 'LuaBuilder.Photo.' + e.why | translate }}</p> } }
    @switch (tab()) {
      @case ('tiles') {
        <input type="search" data-help="build:search" [value]="search()" [placeholder]="'LuaBuilder.Build.Search' | translate" [attr.aria-label]="'LuaBuilder.Build.Search' | translate" (input)="search.set($any($event.target).value)" />
        @if (!search().trim()) { <div class="row" data-help="build:library">@for (g of shownGroups(); track g.id) { <button type="button" class="chip" [class.on]="g.id === group().id" [attr.aria-pressed]="g.id === group().id" (click)="groupId.set(g.id)">{{ state.text(g.name) }}</button> }@if (shownGroups().length < groups().length || more()) { <button type="button" class="chip" [attr.aria-expanded]="more()" (click)="more.set(!more())">{{ (more() ? 'LuaBuilder.Build.Less' : 'LuaBuilder.Build.More') | translate }}</button> }</div> }
        @if (hidden() || models.everything()) { <div class="fit" data-help="build:fit"><span role="status">{{ (models.everything() ? 'LuaBuilder.Fit.All' : hidden() === 1 ? 'LuaBuilder.Fit.One' : 'LuaBuilder.Fit.Some') | translate: { count: hidden() } }}</span><button type="button" class="chip" (click)="models.showAll(!models.everything())">{{ (models.everything() ? 'LuaBuilder.Fit.Only' : 'LuaBuilder.Fit.Show') | translate }}</button></div> }
        <div class="shelf" [style.background]="colors().background">@if (phaseHit()) { <button type="button" class="flight" data-help="bar:phase" [style.background]="colors().tile" [style.color]="colors().label" (click)="flight(true)">{{ 'LuaBuilder.View.phase' | translate }}<b [style.background]="phaseLook().color" [style.color]="phaseLook().ink">{{ phaseLook().name }}</b></button> }
          @for (x of shelf(); track x.id) { <h4 [style.color]="colors().label">{{ state.text(x.name) }}</h4>@for (v of x.values; track v.id) { @for (p of presets(v.id); track p.view; let first = $first) { @let n = state.text(nameOf(v, p.view)) + (first ? '' : ', ' + ('LuaBuilder.Build.' + p.view | translate)); <button type="button" [attr.data-help]="help(v.id, p.view)" [attr.aria-label]="n" (click)="add(v, p)"><lb-tile [value]="v.id" [view]="p.view" [stats]="p.stats" [hideMark]="!!state.project()!.hideMarks" [w]="190" [h]="124" /></button> } } }
          @if (buttons().length) { <h4 [style.color]="colors().label">{{ state.text(buttonTopic) }}</h4>@for (b of buttons(); track b.value) { <button type="button" [attr.data-help]="help(b.value, 'button')" [attr.aria-label]="state.text(b.name)" (click)="addButton(b.value, b.preset)"><lb-tile [value]="b.value" view="button" [off]="b.preset.off" [hideTitle]="true" [hideMark]="!!state.project()!.hideMarks" [w]="190" [h]="124" /></button> } }
          @if (!shelf().length && !buttons().length && !blankHit() && !phaseHit() && !hidden()) { <p class="hint wide" [style.color]="colors().label">{{ 'LuaBuilder.Build.NoHit' | translate }}</p> }
          @if (blankHit()) { <h4 [style.color]="colors().label">{{ 'LuaBuilder.Photo.Label' | translate }}</h4><button type="button" data-help="view:photo" [attr.aria-label]="'LuaBuilder.Photo.BlankHint' | translate" (click)="blank()"><lb-tile value="photo" view="photo" [w]="190" [h]="124" [hintText]="'LuaBuilder.Photo.Blank' | translate" /></button> }</div> }
      @case ('mine') {
        @if (askOwn(); as o) { <div class="note" role="alert"><span>{{ 'LuaBuilder.Own.RemoveAsk' | translate: { name: o.name } }}</span><button mat-flat-button type="button" (click)="dropOwn(o)">{{ 'LuaBuilder.Yes' | translate }}</button><button mat-button type="button" (click)="askOwn.set(null)">{{ 'LuaBuilder.No' | translate }}</button></div> }
        <div class="shelf" [style.background]="colors().background">@for (o of state.ownTiles(); track o.id) { <span class="mine"><button type="button" [attr.data-help]="help(o.look.value, o.look.view)" [attr.aria-label]="o.name" (click)="useOwn(o)"><lb-tile [value]="o.look.value" [view]="o.look.view" [w]="o.look.w * cell().w - 6" [h]="o.look.h * cell().h - 6" [hideTitle]="!!o.look.hideTitle" [stats]="o.look.stats ?? []" [color]="o.look.color" [photo]="o.photo" [whole]="!!o.look.whole" [crop]="o.look.crop" [clear]="!!o.look.clear" [title]="o.look.title" [aligned]="o.look" [hideMark]="!!o.look.hideMark || !!state.project()!.hideMarks" [rows]="o.look.rows" [off]="o.look.off" [cols]="o.look.cols" [hintText]="'LuaBuilder.Photo.Blank' | translate" /><small [style.color]="colors().label">{{ o.name }}</small></button><button type="button" class="x" [attr.aria-label]="('LuaBuilder.Own.Remove' | translate) + ': ' + o.name" (click)="askOwn.set(o)">×</button></span> } @empty { <p class="hint wide" [style.color]="colors().label">{{ 'LuaBuilder.Own.Empty' | translate }}</p> }</div> }
    }
  </div>`,
})
export class StepBuild {
  protected readonly state = inject(BuilderState)
  protected readonly help = tileHelp
  protected readonly at = placeOf
  protected readonly cell = computed(() => this.state.layout().cell)
  protected readonly screenSet = computed(() => screenOf(this.state.project()))
  protected readonly small = computed(() => { const p = this.state.project(), s = this.state.page(); return p && s ? tooSmall(p, s).length : 0 })
  protected readonly tileColors = TILE_COLORS
  /** Einstellungen unter dem Display nur auf Wunsch; eine angeklickte Kachel löst sie ab */
  protected readonly panel = linkedSignal<string | null, Panel | null>({ source: this.state.tileId, computation: (id, old) => (id ? null : old?.value ?? null) })
  protected toggle(p: Panel): void { const open = this.panel() === p; this.state.tileId.set(null); this.panel.set(open ? null : p); if (!open) afterNextRender(() => this.settings().nativeElement.scrollIntoView({ block: 'nearest' }), { injector: this.injector }) }
  private readonly injector = inject(Injector)
  private readonly settings = viewChild.required<ElementRef<HTMLElement>>('settings')
  protected readonly parts = [{ id: 'view', name: 'LuaBuilder.View.Tab', help: 'build:settings' }, { id: 'header', name: 'LuaBuilder.Header.Title', help: 'bar:header' }, { id: 'colors', name: 'LuaBuilder.Colors.Title', help: 'colors' }] as const
  protected readonly settingsOpen = computed(() => !!this.panel() && this.panel() !== 'phase')
  protected readonly part = computed(() => { const p = this.panel(); return p === 'header' || p === 'colors' ? p : 'view' })
  /** Leisten: anklicken und an den Enden ziehen; die Flugphasenleiste lässt sich auch verschieben und unten höher ziehen */
  protected readonly bars = computed(() => { const l = this.state.layout(), d = this.pull(); return (['alarm', 'phase'] as const).flatMap((id) => (l[id] ? [{ id, at: d?.ghost && d.id === id ? d.ghost : l[id], moving: !!d?.ghost && d.id === id }] : [])) })
  protected readonly pull = signal<Pull | null>(null)
  protected grabBar(e: PointerEvent, id: BarId, part: Pull['part']): void {
    if (e.button) return
    e.stopPropagation(); this.state.tileId.set(null); this.panel.set(id)
    const el = e.currentTarget as HTMLElement; (part === 'move' ? el : el.parentElement!).setPointerCapture(e.pointerId)
    if (part !== 'move' || id === 'phase') this.pull.set({ id, part, px: e.clientX, py: e.clientY, from: this.state.project()!, ghost: null })
  }
  protected moveBar(e: PointerEvent): void {
    const d = this.pull(); if (!d) return
    // Immer vom Stand beim Anfassen aus rechnen, sonst schaukelt sich das Raster beim Ziehen auf
    const s = screenOf(d.from), l = screenLayout(s), zoom = l.w / this.screen().nativeElement.getBoundingClientRect().width, dx = (e.clientX - d.px) * zoom, dy = (e.clientY - d.py) * zoom, n = Math.round(dx / l.cell.w), f = barSpan(s, d.id)
    if (d.part === 'move') { const b = l.phase!; if (d.ghost || Math.abs(dx) + Math.abs(dy) > 5) this.pull.set({ ...d, ghost: { ...b, x: Math.min(l.w - b.w, Math.max(0, b.x + dx)), y: Math.min(l.h - b.h, Math.max(l.alarm.y, b.y + dy)) } }) }
    else if (d.part === 'low') this.state.change(() => setPhaseHeight(d.from, s.phase!.h + Math.round(dy / l.cell.h)), d.from)
    else this.state.change(() => this.widen(d.from, d.id, d.part === 'left', f, n), d.from)
  }
  protected dropBar(): void {
    const d = this.pull(); this.pull.set(null); if (!d?.ghost) return
    const l = this.state.layout(), g = d.ghost
    this.state.change((p) => { const a = screenOf(p).phase!; return placePhase(p, { x: Math.round(g.x / l.cell.w), w: a.w, h: a.h, y: rowAt(l, g.y - 3) }) })
  }
  private widen(p: Project, id: BarId, left: boolean, f: Span, n: number): Project {
    const end = f.x + f.w, x = Math.min(end - BAR_MIN, Math.max(0, f.x + n))
    return setBarSpan(p, id, left ? { x, w: end - x } : { x: f.x, w: Math.min(GRID.columns - f.x, Math.max(BAR_MIN, f.w + n)) })
  }
  protected barKey(e: KeyboardEvent, id: BarId): void {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.toggle(id); return }
    if (id === 'phase' && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); this.flight(false); return }
    const [x, y] = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key] ?? [0, 0]; if (!x && !y) return
    e.preventDefault(); this.state.tileId.set(null); this.panel.set(id)
    this.state.change((p) => { const s = screenOf(p), f = barSpan(s, id), a = s.phase
      if (e.shiftKey) return x ? this.widen(p, id, false, f, x) : id === 'phase' ? setPhaseHeight(p, a!.h + y) : p
      return id === 'alarm' ? p : x ? setBarSpan(p, id, { x: f.x + x, w: f.w }) : movePhase(p, y) })
  }
  protected readonly colors = computed(() => colorsOf(this.state.project()))
  protected readonly search = signal('')
  protected readonly groupId = signal<string | null>(null)
  protected readonly drag = signal<Drag | null>(null)
  protected readonly noRoom = signal(false)
  private readonly screen = viewChild.required<ElementRef<HTMLElement>>('screen')
  protected readonly groups = computed(() => libraryGroups(this.state.project()?.models ?? [], this.state.project()?.equipment))
  protected readonly group = computed(() => this.groups().find((g) => g.id === this.groupId()) ?? this.groups()[0])
  /** Erst die eigenen Modellarten und Receiver, der Rest auf Wunsch; bei «Alles frei» alle */
  protected readonly more = signal(false)
  protected readonly shownGroups = computed(() => { const m = this.state.project()?.models ?? []; return this.more() || !m.length || m.includes('free') ? this.groups() : this.groups().filter((g) => g.id === 'receiver' || m.includes(g.id as ModelType) || g.id === this.groupId()) })
  protected readonly models = inject(RadioModels)
  private readonly found = computed(() => (this.search().trim() ? searchShelves(this.search(), this.state.project()) : shelves(this.group().values, this.group().id)))
  private readonly foundButtons = computed(() => (this.search().trim() ? searchButtons(this.search()) : buttonPresets(this.group().values)))
  /** Werte, die das gewählte Modell nicht messen kann */
  private readonly lacking = computed((): ReadonlySet<string> => {
    const p = this.state.project(); if (!p || !this.models.sensors()?.length) return new Set()
    const made = madeByLua(p); return new Set([...valuesWithoutSensor(p, [...new Set([...this.found().flatMap((x) => x.values.map((v) => v.id)), ...this.foundButtons().map((b) => b.value)])], this.models.sensors()!, this.models.choice())].filter((id) => !made.has(id)))
  })
  private readonly out = computed((): ReadonlySet<string> => (this.models.filters() ? this.lacking() : new Set()))
  protected readonly hidden = computed(() => this.found().reduce((n, x) => n + x.values.filter((v) => this.out().has(v.id)).reduce((k, v) => k + presetsOf(v.id).length, 0), 0) + this.foundButtons().filter((b) => this.out().has(b.value)).length)
  protected readonly shelf = computed(() => this.found().map((x) => ({ ...x, values: x.values.filter((v) => !this.out().has(v.id)) })).filter((x) => x.values.length))
  /** Die Flugphasenleiste steht in der Auswahl und wird wie jede Kachel eingesetzt, angewählt und entfernt; es gibt sie nur einmal */
  protected readonly phaseHit = computed(() => { const s = this.search().trim().toLowerCase(); return ['flugphasenleiste', 'leiste', 'phase', 'flight mode bar', 'mode', 'bar'].some((w) => w.includes(s)) })
  protected readonly phaseLook = computed(() => { const l = phasesOf(this.state.project(), this.state.language()), p = l[this.state.phaseShown()] ?? l[1] ?? l[0], color = p?.color ?? this.colors().ok; return { name: p?.name ?? '', color, ink: inkOn(color) } })
  protected flight(on: boolean): void { this.state.tileId.set(null); this.state.change((p) => showPhase(p, on)); const shown = !!this.screenSet().phase; this.noRoom.set(on && !shown); this.panel.set(shown ? 'phase' : null); if (!on) this.screen().nativeElement.focus() }
  /** Leere Bildkachel: ohne Suche immer, sonst bei passendem Wort */
  protected readonly blankHit = computed(() => { const s = this.search().trim().toLowerCase(); return ['bild', 'foto', 'leere kachel', 'picture', 'photo', 'image', 'empty tile'].some((w) => w.includes(s)) })
  protected readonly buttons = computed(() => this.foundButtons().filter((b) => !this.out().has(b.value)))
  protected readonly buttonTopic = BUTTON_TOPIC
  protected readonly presets = presetsOf
  protected nameOf(v: ValueDef, view: ViewKind) { return tileName(forProject(v, this.state.project()), view) }
  protected readonly tab = signal<Tab>('tiles')
  protected readonly tabs = computed((): readonly Tab[] => (this.state.ownTiles() ? ['tiles', 'mine'] : ['tiles']))
  protected readonly tabName: Readonly<Record<Tab, string>> = { tiles: 'Build.Library', mine: 'Own.Group' }
  protected readonly naming = signal<string | null>(null)
  private readonly own = viewChild<ElementRef<HTMLInputElement>>('own')
  protected startNaming(id: string): void { this.naming.set(id); afterNextRender(() => this.own()?.nativeElement.select(), { injector: this.injector }) }
  protected readonly askOwn = signal<OwnTile | null>(null)
  protected readonly ownError = signal(false)
  protected async keep(t: Tile, name: string): Promise<void> {
    const own = ownTile(this.state.project()!, t, name.trim() || this.label(t)), ok = await this.state.setOwnTiles([own, ...(this.state.ownTiles() ?? [])])
    this.ownError.set(!ok); this.naming.set(null); if (ok) this.tab.set('mine'); this.screen().nativeElement.focus()
  }
  protected useOwn(o: OwnTile): void {
    const p = this.state.project()!, page = this.state.page()!.id, full = addOwnTile(p, page, o, this.cell().h), r = full ?? addOwnTile(tidyPhotos(p), page, o, this.cell().h)
    if (r) this.place(() => r)
    this.photoError.set(full ? null : { tile: null, name: o.name, why: r ? 'Freed' : this.tooBig(p) })
  }
  protected async dropOwn(o: OwnTile): Promise<void> { this.askOwn.set(null); this.ownError.set(!(await this.state.setOwnTiles((this.state.ownTiles() ?? []).filter((x) => x.id !== o.id)))) }
  protected readonly titleMax = TITLE_MAX
  protected words(t: Tile, text: string): void { this.state.change((p) => setTitleText(p, this.state.page()!.id, t.id, text)) }
  protected setPhoto(t: Tile, id: string | null): void { this.photoError.set(null); this.state.change((p) => setTilePhoto(p, this.state.page()!.id, t.id, id)) }
  protected clear(t: Tile, on: boolean): void { this.state.change((p) => setClear(p, this.state.page()!.id, t.id, on)) }
  protected name(t: Tile): string { const v = valueDef(t.value); return v ? this.state.text(this.nameOf(v, t.view)) : t.value }
  protected label(t: Tile): string { return !t.title && isPlainButton(t) ? this.state.text(ONLY_TEXT[resetOf(t.value) ?? 'mah']) : t.title || t.view !== 'photo' ? t.title || this.name(t) : photoOf(this.state.project(), t)?.name ?? this.state.text({ de: 'Bild', en: 'Picture' }) }
  protected readonly photoOf = photoOf
  protected readonly pageNumber = computed(() => (this.state.project()?.pages.findIndex((s) => s.id === this.state.page()?.id) ?? 0) + 1)
  protected readonly photoError = signal<{ readonly tile: string | null; readonly name: string; readonly why: 'BadFile' | 'TooBig' | 'SavedBig' | 'Freed' } | null>(null)
  /** Halten Zwischenstände Bilder fest, hilft es nicht, eine Kachel zu leeren */
  private tooBig(p: Project): 'TooBig' | 'SavedBig' { return savedOnlyPhotos(p) ? 'SavedBig' : 'TooBig' }
  protected readonly rowMax = ROW_NAME
  protected readonly sensorCells = SENSOR_CELLS
  protected readonly cellList = Array.from({ length: CELLS_MAX }, (_, i) => i + 1)
  protected readonly cylinderList = Array.from({ length: CYLINDERS_MAX }, (_, i) => i + 1)
  protected readonly cylinderNow = computed(() => cylinderCount(this.state.project()))
  protected readonly tankMax = TANK_MAX
  protected readonly tank = computed(() => tankSize(this.state.project()))
  protected cylinders(n: number): void { this.state.change((p) => setCylinders(p, n)) }
  protected setTank(ml: number): void { this.state.change((p) => setTank(p, ml)) }
  protected marked(t: Tile): boolean { const b = placeOf(this.state.layout(), t); return hasMark(t, b.w, b.h) }
  /** Knopf mit oder ohne Zahl sind zwei Kacheln der Auswahl, kein Schalter */
  protected pieces(t: Tile): readonly TilePart[] { return t.view === 'button' ? [] : tileParts(this.state.project(), t.value, t.view) }
  protected togglePart(t: Tile, x: TilePart): void { this.state.change((p) => togglePart(p, this.state.page()!.id, t.id, x)) }
  protected chosen(t: Tile): number | null { return chosenCells(this.state.project(), t.value) }
  protected cells(t: Tile, n: number): void { this.state.change((p) => setCells(p, t.value, n || null)) }
  protected linkRows(t: Tile) {
    const p = this.state.project(), v = valueDef(t.value)!, parts = partsOf(p, t.value, t.view), list = linkRows(v, parts, this.state.language()), shown = list.filter((r) => !rowHidden(t.rows, parts, r.id)).length
    return list.map((r) => { const look: RowLook = { ...t.rows?.[r.id], hide: rowHidden(t.rows, parts, r.id) }; return { ...r, look, side: look.side ?? r.sides[0], last: shown === 1 && !look.hide } })
  }
  protected row(t: Tile, id: string, look: RowLook): void { this.state.change((p) => setRow(p, this.state.page()!.id, t.id, id, look)) }
  protected readonly colsMax = COLS_MAX
  protected readonly colMax = COL_NAME
  protected readonly extras = FLIGHT_EXTRAS
  protected cols(t: Tile): readonly FlightCol[] { return flightCols(this.state.project(), t.cols) }
  protected colLabel(c: FlightCol): string { return colName(c, this.state.language()) }
  protected stats4(c: FlightCol): readonly FlightStat[] { return colStats(c.value) }
  protected readonly colGroups = computed(() => this.groups().map((g) => ({ ...g, values: g.values.filter((v) => colStats(v.id).length) })).filter((g) => g.values.length))
  /** Derselbe Wert steht bei mehreren Modellarten: gewählt ist er nur in der ersten */
  protected colGroup(c: FlightCol): string | undefined { return this.colGroups().find((g) => g.values.some((v) => v.id === c.value))?.id }
  protected col(t: Tile, i: number, change: Partial<FlightCol>): void { this.putCols(t, this.cols(t).map((c, k) => (k === i ? { ...(change.value ? { stat: c.stat } : c), ...change } as FlightCol : c))) }
  protected dropCol(t: Tile, i: number): void { this.putCols(t, this.cols(t).filter((_, k) => k !== i)) }
  protected addCol(t: Tile): void { const used = this.cols(t).map((c) => c.value), next = this.colGroups().flatMap((g) => g.values).find((v) => !used.includes(v.id)); this.putCols(t, [...this.cols(t), { value: next?.id ?? 'clock', stat: 'last' }]) }
  private putCols(t: Tile, cols: readonly FlightCol[]): void { this.state.change((p) => setCols(p, this.state.page()!.id, t.id, cols)) }
  protected mark(t: Tile): void { this.state.change((p) => setMark(p, this.state.page()!.id, t.id, !!t.hideMark)) }
  protected whole(t: Tile, on: boolean): void { this.state.change((p) => setWhole(p, this.state.page()!.id, t.id, on)) }
  protected crop(t: Tile, c: Crop | undefined): void { this.state.change((p) => setCrop(p, this.state.page()!.id, t.id, c)) }
  protected blank(): void { this.place((p) => addTile(p, this.state.page()!.id, PHOTO_VALUE, 'photo')) }
  protected async pick(e: Event, t: Tile): Promise<void> {
    const el = e.target as HTMLInputElement, file = el.files?.[0], id = this.state.openId(), page = this.state.page()!.id; el.value = ''; this.photoError.set(null)
    if (!file) return
    const r = await loadPhoto(file).catch(() => null)
    if (this.state.openId() !== id) return // inzwischen ein anderes Projekt offen
    if (!r) { this.photoError.set({ tile: t.id, name: file.name, why: 'BadFile' }); return }
    const p = this.state.project()!, now = p.pages.find((s) => s.id === page)?.tiles.find((x) => x.id === t.id); if (!now) return // Kachel inzwischen entfernt
    const same = p.photos?.find((x) => x.data === r.data); if (same) { this.state.change((x) => setTilePhoto(x, page, t.id, same.id)); return }
    // Erst wenn es eng wird, machen das bisherige und die nicht mehr benutzten Bilder Platz
    const photo: Photo = { ...r, id: newId('f') }, room = photoFits(p, r.data), base = room ? p : tidyPhotos(setTilePhoto(p, page, t.id, null))
    if (!photoFits(base, r.data)) { this.photoError.set({ tile: t.id, name: file.name, why: this.tooBig(p) }); return }
    this.state.change(() => setWhole(setTilePhoto(addPhoto(base, photo), page, t.id, photo.id), page, t.id, !!now.whole))
    if (!room) this.photoError.set({ tile: t.id, name: file.name, why: 'Freed' })
  }
  protected views(t: Tile): ViewKind[] { const v = valueDef(t.value); return v ? isPlainButton(t) ? [] : viewsFor(v) : [] }
  protected areaOf(t: Tile): Area { const d = this.drag(); return d && d.id === t.id ? d.to : t }

  protected readonly askDrop = signal<string | null>(null)
  protected page(id: string): void { this.askDrop.set(null); this.noRoom.set(false); this.state.pageId.set(id); this.state.tileId.set(null) }
  protected newPage(): void { let id = ''; this.state.change((p) => { const r = addPage(p); id = r.pageId; return r.project }); this.page(id) }
  protected dropPage(): void { const p = this.state.project()!, id = this.state.page()!.id, i = p.pages.findIndex((s) => s.id === id); this.askDrop.set(null); if (p.pages.length < 2) return; this.state.change((x) => removePage(x, id)); this.page(p.pages[i ? i - 1 : 1].id) }
  protected addButton(value: string, preset: Preset): void { this.place((p) => addPreset(p, this.state.page()!.id, value, preset)) }
  protected add(v: ValueDef, preset: Preset): void { this.place((p) => addPreset(p, this.state.page()!.id, v.id, preset)) }
  private place(f: (p: Project) => ReturnType<typeof addTile>): void {
    let page = '', tile = ''
    this.state.change((p) => { const r = f(p); page = r.pageId; tile = r.tileId; return r.project })
    this.noRoom.set(!tile); this.photoError.set(null); if (tile) { this.state.pageId.set(page); this.state.tileId.set(tile) }
  }
  protected readonly flightPage = computed(() => { const s = this.state.page(); return !!s && isFlightPage(s) })
  protected view(t: Tile, v: ViewKind): void {
    if (v === t.view) return
    this.restyle((p) => setView(p, this.state.page()!.id, t.id, v))
    const s = this.state.project()!.pages.find((x) => x.tiles.some((y) => y.id === t.id)); if (s && s.id !== this.state.page()!.id) { this.state.pageId.set(s.id); this.state.tileId.set(t.id) } // die Flugliste zieht auf ihre eigene Seite
  }
  protected title(t: Tile): void { this.restyle((p) => setTitle(p, this.state.page()!.id, t.id, !!t.hideTitle)) }
  protected readonly resetOf = resetOf
  protected canColor(t: Tile): boolean { return hasColor(t.view) && !isPlainButton(t) }
  protected paint(t: Tile, c: string | null): void { this.state.change((p) => setTileColor(p, this.state.page()!.id, t.id, c)) }
  protected readonly stats = STATS
  /** Haben nicht alle gewählten Min/Max/Ø Platz? */
  protected statsCut(t: Tile): boolean { const i = this.drawn(t); return !!i && missingStats(i).length > 0 }
  private drawn(t: Tile): DrawInput | null { const p = this.state.project(), own = valueDef(t.value), v = own && forProject(own, p), l = this.state.layout(), b = placeOf(l, t); return v ? { value: v, view: t.view, w: b.w, h: b.h, x: v.sample, models: p?.models ?? [], language: this.state.language(), hideTitle: t.hideTitle, title: t.title, stats: t.stats, off: t.off, fonts: l.fonts, titleAlign: t.titleAlign, valueAlign: t.valueAlign } : null }
  protected readonly aligns = ALIGNS
  protected readonly alignParts = ['titleAlign', 'valueAlign'] as const
  /** Wie Titel oder Wert jetzt stehen; null = hier lässt sich nichts verschieben, dann fehlt die Zeile */
  protected aligned(t: Tile, what: 'titleAlign' | 'valueAlign'): Align | null { const i = t.view === 'photo' ? null : this.drawn(t); return i && alignOf(i, what) }
  protected align(t: Tile, what: 'titleAlign' | 'valueAlign', a: Align): void { const i = this.drawn(t); this.state.change((p) => setAlign(p, this.state.page()!.id, t.id, what, i && alignOf({ ...i, [what]: undefined }, what) === a ? null : a)) }
  protected canStat(t: Tile): boolean { return hasStats(t.value, t.view) }
  protected stat(t: Tile, s: Stat): void { this.restyle((p) => toggleStat(p, this.state.page()!.id, t.id, s)) }
  private restyle(f: (p: Project) => Project): void { const before = this.state.project(); this.state.change(f); this.noRoom.set(this.state.project() === before) }
  protected remove(t: Tile): void { this.state.change((p) => removeTile(p, this.state.page()!.id, t.id)); this.state.tileId.set(null); this.noRoom.set(false); this.screen().nativeElement.focus() }

  protected grab(e: PointerEvent, t: Tile, resize: boolean): void {
    if (e.button) return
    e.stopPropagation()
    this.state.tileId.set(t.id); this.noRoom.set(false)
    if (this.flightPage()) return // die Flugliste füllt ihre Seite immer ganz
    this.screen().nativeElement.setPointerCapture(e.pointerId)
    this.drag.set({ id: t.id, resize, px: e.clientX, py: e.clientY, from: t, to: { x: t.x, y: t.y, w: t.w, h: t.h }, ok: true })
  }
  protected move(e: PointerEvent): void {
    const d = this.drag(), t = d && this.state.page()!.tiles.find((x) => x.id === d.id); if (!d || !t) return
    const box = this.screen().nativeElement.getBoundingClientRect()
    const dx = Math.round(((e.clientX - d.px) / box.width) * GRID.columns), l = this.state.layout(), up = ((e.clientY - d.py) / box.height) * l.area.h, dy = Math.round(up / l.cell.h)
    const f = d.from, to = this.limit(t, d.resize ? { x: f.x, y: f.y, w: f.w + dx, h: f.h + dy } : { x: f.x + dx, y: rowAt(l, boxOf(l, f).y + up), w: f.w, h: f.h }, d.resize)
    this.drag.set({ ...d, to, ok: fits(to, t, to.h < t.h || to.w < t.w ? this.cell().h : undefined, this.state.layout().first) && isFree(this.state.page()!, to, t.id, this.screenSet()) })
  }
  private limit(t: Tile, a: Area, resize: boolean): Area {
    const c = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v))
    return resize ? { ...a, w: c(a.w, 1, GRID.columns - a.x), h: c(a.h, 1, GRID.rows - a.y) } : { ...a, x: c(a.x, 0, GRID.columns - t.w), y: c(a.y, this.state.layout().first, GRID.rows - t.h) }
  }
  protected drop(): void { const d = this.drag(); this.drag.set(null); if (d && (['x', 'y', 'w', 'h'] as const).some((k) => d.to[k] !== d.from[k])) this.restyle((p) => placeTile(p, this.state.page()!.id, d.id, d.to)) }
  protected key(e: KeyboardEvent, t: Tile): void {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.state.tileId.set(t.id); return }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); this.remove(t); return }
    const s = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key]; if (!s) return
    e.preventDefault(); this.state.tileId.set(t.id); if (this.flightPage()) return
    const a = this.state.page()!.tiles.find((x) => x.id === t.id) ?? t // der neueste Stand, auch bei schnellen Tasten
    this.restyle((p) => placeTile(p, this.state.page()!.id, a.id, e.shiftKey ? { x: a.x, y: a.y, w: a.w + s[0], h: a.h + s[1] } : { x: a.x + s[0], y: a.y + s[1], w: a.w, h: a.h }))
  }
}
