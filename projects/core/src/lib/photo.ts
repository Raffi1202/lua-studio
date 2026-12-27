import type { Area, Crop, Photo, Project, Tile } from './types'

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
export const ZOOM_MAX = 8
const round = (n: number) => Math.round(n * 1e4) / 1e4
const within = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
/** Sichtbarer Teil eines Bilds in einer Kachel, die es füllt, in Anteilen des Bilds (0 bis 1) */
export function cropArea(photo: Pick<Photo, 'w' | 'h'>, w: number, h: number, crop?: Crop): Area {
  const f = Math.max(w / photo.w, h / photo.h) * (crop?.zoom ?? 1), vw = Math.min(1, w / (photo.w * f)), vh = Math.min(1, h / (photo.h * f))
  return { x: within((crop?.x ?? 0.5) - vw / 2, 0, 1 - vw), y: within((crop?.y ?? 0.5) - vh / 2, 0, 1 - vh), w: vw, h: vh }
}
/** Wohin das ganze Bild gezeichnet wird, damit der Ausschnitt genau die Kachel füllt */
export function cropBox(photo: Pick<Photo, 'w' | 'h'>, w: number, h: number, crop?: Crop): Area { const a = cropArea(photo, w, h, crop), iw = w / a.w, ih = h / a.h; return { x: -a.x * iw, y: -a.y * ih, w: iw, h: ih } }
/** Ausschnitt mit seiner Mitte innerhalb des Bilds; der grösste in der Mitte heisst: keine Angabe */
export function tidyCrop(photo: Pick<Photo, 'w' | 'h'>, w: number, h: number, crop: Crop): Crop | undefined {
  const zoom = round(within(crop.zoom, 1, ZOOM_MAX)), a = cropArea(photo, w, h, { ...crop, zoom }), next = { zoom, x: round(a.x + a.w / 2), y: round(a.y + a.h / 2) }
  return next.zoom === 1 && Math.abs(next.x - 0.5) < 0.002 && Math.abs(next.y - 0.5) < 0.002 ? undefined : next
}
export function readCrop(data: unknown): Crop | undefined {
  const o = data as Partial<Crop> | null; if (!o || typeof o !== 'object') return undefined
  const { zoom, x, y } = o, ok = (n: unknown, lo: number, hi: number): n is number => typeof n === 'number' && n >= lo && n <= hi
  return ok(zoom, 1, ZOOM_MAX) && ok(x, 0, 1) && ok(y, 0, 1) ? { zoom: round(zoom), x: round(x), y: round(y) } : undefined
}
export function photoFits(p: Pick<Project, 'photos'>, data: string): boolean { return data.length <= PHOTO_LIMIT.one && (p.photos ?? []).reduce((n, x) => n + x.data.length, data.length) <= PHOTO_LIMIT.all }
export function addPhoto(project: Project, photo: Photo): Project { return valid(photo) && photoFits(project, photo.data) ? { ...project, photos: [...(project.photos ?? []), photo] } : project }
/** Bilder weglassen, die weder eine Seite noch eine ältere Fassung zeigt. Nur aufrufen, wenn der Platz gebraucht wird: bis dahin bleiben sie auswählbar */
export function tidyPhotos(project: Project): Project {
  if (!project.photos) return project
  const used = new Set([project.pages, ...(project.saves ?? []).map((s) => s.state.pages)].flatMap((l) => l.flatMap((s) => s.tiles.map((t) => t.photo))))
  const left = project.photos.filter((x) => used.has(x.id)); if (left.length === project.photos.length) return project
  const { photos: _, ...rest } = project
  return left.length ? { ...rest, photos: left } : rest
}
/** Halten nur noch ältere Fassungen ein Bild fest? */
export function savedOnlyPhotos(project: Project): boolean { return tidyPhotos({ ...project, saves: [] }).photos?.length !== tidyPhotos(project).photos?.length }
function valid(x: unknown): x is Photo {
  const o = x as Partial<Photo> | null, size = (n: unknown) => Number.isInteger(n) && (n as number) > 0 && (n as number) <= 4000
  return !!o && typeof o === 'object' && typeof o.id === 'string' && typeof o.name === 'string' && size(o.w) && size(o.h) && typeof o.data === 'string' && o.data.length <= PHOTO_LIMIT.one && DATA.test(o.data)
}
export function readPhotos(data: unknown): readonly Photo[] { return Array.isArray(data) ? data.filter((x, i) => valid(x) && data.findIndex((y) => y?.id === x.id) === i).map((x) => ({ id: x.id, name: x.name, w: x.w, h: x.h, data: x.data })) : [] }
