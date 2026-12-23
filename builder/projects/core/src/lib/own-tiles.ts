import { findFree, fits, newId, withTile, type AddResult } from './project'
import { addPhoto, photoFits, photoOf, readPhotos } from './photo'
import { readProject } from './project'
import type { OwnTile, Project, Tile } from './types'

/** Gestaltete Kachel für alle Projekte festhalten, samt ihrem Bild */
export function ownTile(project: Project, tile: Tile, name: string): OwnTile {
  const { id: _, x: __, y: ___, ...look } = tile, photo = photoOf(project, tile)
  return { id: newId('m'), name: name.trim().slice(0, 40), look, ...(photo ? { photo } : {}) }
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
  return withTile(p, page.id, look, findFree(page, look.view, cell, look))
}
/** Gespeicherte eigene Kacheln prüfen; jede wird wie eine Kachel eines Projekts gelesen */
export function readOwnTiles(data: unknown): OwnTile[] {
  return (Array.isArray(data) ? data : []).flatMap((o): OwnTile[] => {
    if (!o || typeof o !== 'object' || typeof o.id !== 'string' || typeof o.name !== 'string' || !o.look || typeof o.look !== 'object') return []
    const photos = readPhotos([o.photo]), r = readProject({ schema: 1, id: 'x', name: 'x', pages: [{ id: 's', tiles: [{ ...o.look, id: 'k', x: 0, y: 0 }] }], photos }), t = r?.project.pages[0].tiles[0]
    if (!t || !fits(t, t)) return []
    const { id: _, x: __, y: ___, ...look } = t
    return [{ id: o.id, name: o.name.slice(0, 40), look, ...(look.photo && photos[0] ? { photo: photos[0] } : {}) }]
  })
}
