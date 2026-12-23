import type { Page, Photo, Project, Tile } from './types'

/** Kachel mit einem Foto: kein Messwert, `photo` nennt das Bild im Projekt */
export const PHOTO_VALUE = 'photo'
/** Grösstes sinnvolles Mass in Pixeln; mehr zeigt kein Sender mit Ethos an */
export const PHOTO_MAX = { w: 800, h: 480, long: 1000 } as const
/** Obergrenze je Bild und für alle zusammen (Zeichen der Data-URL), damit die Ablage nicht voll läuft */
export const PHOTO_LIMIT = { one: 1_400_000, all: 3_000_000 } as const
const DATA = /^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+=*$/

export function photoOf(p: Pick<Project, 'photos'> | null | undefined, t: Pick<Tile, 'photo'>): Photo | undefined { return p?.photos?.find((x) => x.id === t.photo) }
/** Zielmass: füllt das Display, wird nie vergrössert */
export function photoSize(w: number, h: number): readonly [number, number] {
  const f = Math.min(1, Math.max(PHOTO_MAX.w / w, PHOTO_MAX.h / h), PHOTO_MAX.long / Math.max(w, h))
  return [Math.max(1, Math.round(w * f)), Math.max(1, Math.round(h * f))]
}
export function photoFits(p: Pick<Project, 'photos'>, data: string): boolean { return data.length <= PHOTO_LIMIT.one && (p.photos ?? []).reduce((n, x) => n + x.data.length, data.length) <= PHOTO_LIMIT.all }
export function addPhoto(project: Project, photo: Photo): Project { return valid(photo) && photoFits(project, photo.data) ? { ...project, photos: [...(project.photos ?? []), photo] } : project }
/** Bild ganz entfernen: Fotokacheln verschwinden, andere Kacheln verlieren nur den Hintergrund (auch in den Zwischenständen) */
export function removePhoto(project: Project, id: string): Project {
  const strip = (pages: readonly Page[]) => pages.map((s) => (s.tiles.some((t) => t.photo === id) ? { ...s, tiles: s.tiles.flatMap((t) => { if (t.photo !== id) return [t]; const { photo: _, whole: __, clear: ___, ...rest } = t; return t.view === 'photo' ? [] : [rest] }) } : s))
  const { photos, ...rest } = project, left = (photos ?? []).filter((x) => x.id !== id)
  return { ...rest, pages: strip(project.pages), ...(project.saves ? { saves: project.saves.map((s) => ({ ...s, state: { ...s.state, pages: strip(s.state.pages) } })) } : {}), ...(left.length ? { photos: left } : {}) }
}
function valid(x: unknown): x is Photo {
  const o = x as Partial<Photo> | null, size = (n: unknown) => Number.isInteger(n) && (n as number) > 0 && (n as number) <= 4000
  return !!o && typeof o === 'object' && typeof o.id === 'string' && typeof o.name === 'string' && size(o.w) && size(o.h) && typeof o.data === 'string' && o.data.length <= PHOTO_LIMIT.one && DATA.test(o.data)
}
export function readPhotos(data: unknown): readonly Photo[] { return Array.isArray(data) ? data.filter(valid).map((x) => ({ id: x.id, name: x.name, w: x.w, h: x.h, data: x.data })) : [] }
