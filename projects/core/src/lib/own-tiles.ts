import { findFree, fits, newId, withTile, type AddResult } from './project'
import { GRID, TOP_MAX, screenOf } from './screen'
import { cutText } from './text'
import { addPhoto, photoFits, photoOf, readPhotos } from './photo'
import { readProject } from './project'
import type { OwnTile, Project, Tile } from './types'

/** Gestaltete Kachel für alle Projekte festhalten, samt ihrem Bild */
export function ownTile(project: Project, tile: Tile, name: string): OwnTile {
  const { id: _, x: __, y: ___, ...look } = tile, photo = photoOf(project, tile)
  return { id: newId('m'), name: cutText(name.trim(), 40), look, ...(photo ? { photo } : {}) }
}
/** Eigene Kachel einsetzen; ist die Seite voll, auf eine neue Seite. null = ihr Bild hat keinen Platz mehr im Projekt. */
export function addOwnTile(project: Project, pageId: string, own: OwnTile, cell?: number): AddResult | null {
  let p = project, look = own.look
  if (own.photo) {
    const known = p.photos?.find((x) => x.data === own.photo!.data), photo = known ?? { ...own.photo, id: newId('f') }
    if (!known) { if (!photoFits(p, photo.data)) return null; p = addPhoto(p, photo) }
    look = { ...look, photo: photo.id }
  }
  const page = p.pages.find((s) => s.id === pageId) ?? p.pages[0]
  return withTile(p, page.id, look, findFree(page, look.view, cell, look, screenOf(p)))
}
/** Gespeicherte eigene Kacheln prüfen. Unlesbare Einträge kommen unverändert in `rest`, damit sie beim Speichern erhalten bleiben. */
export function readOwnTiles(data: unknown): { readonly tiles: OwnTile[]; readonly rest: unknown[] } | null {
  if (!Array.isArray(data)) return null
  const tiles: OwnTile[] = [], rest: unknown[] = []
  for (const o of data) { const t = readOwn(o); if (t) tiles.push(t); else rest.push(o) }
  return { tiles, rest }
}
/** Wird wie eine Kachel eines Projekts gelesen */
function readOwn(o: any): OwnTile | null {
  if (!o || typeof o !== 'object' || typeof o.id !== 'string' || typeof o.name !== 'string' || !o.look || typeof o.look !== 'object') return null
  // Mit zusätzlichen Zeilen kann eine Kachel höher sein als die normale Seite
  const photos = readPhotos([o.photo]), y = Math.min(0, GRID.rows - Number(o.look.h)), r = readProject({ schema: 1, id: 'x', name: 'x', screen: { size: 'normal', top: TOP_MAX }, pages: [{ id: 's', tiles: [{ ...o.look, id: 'k', x: 0, y }] }], photos }), t = r?.project.pages[0].tiles[0]
  if (!t || !fits(t, t, undefined, -TOP_MAX) || r!.dropped) return null
  const { id: _, x: __, y: ___, ...look } = t
  return { id: o.id, name: cutText(o.name, 40), look, ...(look.photo && photos[0] ? { photo: photos[0] } : {}) }
}
