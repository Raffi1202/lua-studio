import type { Photo, Project, Tile } from './types'

/** Leere Kachel für ein Bild: kein Messwert, `photo` nennt das Bild im Projekt */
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
/** Bilder weglassen, die weder eine Seite noch ein Zwischenstand zeigt. Nur aufrufen, wenn der Platz gebraucht wird: bis dahin bleiben sie auswählbar */
export function tidyPhotos(project: Project): Project {
  if (!project.photos) return project
  const used = new Set([project.pages, ...(project.saves ?? []).map((s) => s.state.pages)].flatMap((l) => l.flatMap((s) => s.tiles.map((t) => t.photo))))
  const left = project.photos.filter((x) => used.has(x.id)); if (left.length === project.photos.length) return project
  const { photos: _, ...rest } = project
  return left.length ? { ...rest, photos: left } : rest
}
/** Halten nur noch Zwischenstände ein Bild fest? */
export function savedOnlyPhotos(project: Project): boolean { return tidyPhotos({ ...project, saves: [] }).photos?.length !== tidyPhotos(project).photos?.length }
function valid(x: unknown): x is Photo {
  const o = x as Partial<Photo> | null, size = (n: unknown) => Number.isInteger(n) && (n as number) > 0 && (n as number) <= 4000
  return !!o && typeof o === 'object' && typeof o.id === 'string' && typeof o.name === 'string' && size(o.w) && size(o.h) && typeof o.data === 'string' && o.data.length <= PHOTO_LIMIT.one && DATA.test(o.data)
}
export function readPhotos(data: unknown): readonly Photo[] { return Array.isArray(data) ? data.filter((x, i) => valid(x) && data.findIndex((y) => y?.id === x.id) === i).map((x) => ({ id: x.id, name: x.name, w: x.w, h: x.h, data: x.data })) : [] }
