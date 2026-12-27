import { layoutName } from './export'
import { EQUIPMENT, RECEIVER_EQUIPMENT, VOICE_EQUIPMENT } from './catalog.data'
import { tidyPhotos } from './photo'
import { newId, photosFit, readProject } from './project'
import { cutText } from './text'
import type { OwnTemplate, Project } from './types'

/** Grösste Datei, die als Vorlage gelesen wird: etwas mehr, als ein Layout mit allen Bildern braucht */
export const TEMPLATE_FILE_MAX = 6_000_000
const KIND = 'lua-builder-vorlage'

const QUESTIONS = new Set([...Object.values(EQUIPMENT).flat(), ...RECEIVER_EQUIPMENT, ...VOICE_EQUIPMENT].map((q) => q.id).concat('gliderKindAuto', 'gliderCells'))
/** Nur das Layout: ohne Modellname, ältere Fassungen, Funke und die Dateinamen der Bilder */
function bare(p: Project): Project {
  const { saves: _, synced: __, ...rest } = p, q = tidyPhotos(rest)
  const equipment = Object.fromEntries(Object.entries(q.equipment).filter(([k]) => QUESTIONS.has(k)))
  return { ...q, id: 'v', name: 'Layout', equipment, ...(q.photos ? { photos: q.photos.map((f, i) => ({ ...f, name: `Bild ${i + 1}` })) } : {}) }
}
/** Ganzes Projekt als eigene Vorlage festhalten: Seiten, Ausrüstung, Alarme, Leisten und Farben */
export function ownTemplate(project: Project, name: string): OwnTemplate { return { id: newId('t'), name: cutText(name.trim(), 40), project: bare(project) } }

/** Heisst schon eine so, bekommt die neue eine Nummer: «Jet (2)» */
export function freeName(own: OwnTemplate, all: readonly OwnTemplate[]): OwnTemplate {
  const used = new Set(all.map((o) => o.name)); if (!used.has(own.name)) return own
  const base = own.name.replace(/ \(\d+\)$/, ''); for (let n = 2; ; n++) { const end = ` (${n})`, name = cutText(base, 40 - end.length) + end; if (!used.has(name)) return { ...own, name } }
}
/** Von der Funke gelesene Flugphasen gehören zum Modell und bleiben. Farbe und Ansage kommen aus der Vorlage, wo sie den Namen kennt. */
function keptPhases(project: Project, look: Pick<Project, 'phases'>): Pick<Project, 'phases' | 'phasesFromRadio'> {
  if (!project.phases || !project.phasesFromRadio) return {}
  const key = (s: string) => s.trim().toLowerCase(), known = new Map((look.phases ?? []).map((p) => [key(p.name), p]))
  return { phases: project.phases.map((p) => ({ ...(known.get(key(p.name)) ?? p), name: p.name })), phasesFromRadio: true }
}
/** Vorlage einsetzen, genau so, wie sie gespeichert ist. Name, ältere Fassungen, Funke und deren Flugphasen bleiben. null = die Bilder haben keinen Platz mehr. */
export function useTemplate(project: Project, own: OwnTemplate): Project | null {
  const { id: _, name: __, photos, ...look } = own.project, known = project.photos ?? [], ids = new Map<string, string>(), added = [...known]
  for (const f of photos ?? []) {
    const same = known.find((x) => x.data === f.data), id = same?.id ?? newId('f')
    ids.set(f.id, id); if (!same) added.push({ ...f, id })
  }
  const pages = look.pages.map((s) => ({ ...s, id: newId('s'), tiles: s.tiles.map((t) => { const { photo, ...rest } = t, id = photo && ids.get(photo); return { ...rest, id: newId('k'), ...(id ? { photo: id } : {}) } }) }))
  const next: Project = { ...look, ...keptPhases(project, look), pages, id: project.id, name: project.name, ...(project.saves ? { saves: project.saves } : {}), ...(project.synced ? { synced: project.synced } : {}), ...(added.length ? { photos: added } : {}) }
  if (photosFit(next)) return next
  const tidy = tidyPhotos(next); return photosFit(tidy) ? tidy : null
}

function read(o: any): { readonly own: OwnTemplate; readonly dropped: number } | null {
  if (!o || typeof o !== 'object' || typeof o.name !== 'string' || !o.project || typeof o.project !== 'object') return null
  const r = readProject({ ...o.project, saves: undefined, synced: undefined }); if (!r || !r.project.pages.some((s) => s.tiles.length)) return null
  return { own: { id: typeof o.id === 'string' ? o.id : newId('t'), name: cutText(o.name.trim(), 40) || 'Layout', project: bare(r.project) }, dropped: r.dropped }
}
/** Gespeicherte Vorlagen prüfen. Unlesbare Einträge kommen unverändert in `rest`, damit sie beim Speichern erhalten bleiben. */
export function readOwnTemplates(data: unknown): { readonly templates: OwnTemplate[]; readonly rest: unknown[] } | null {
  if (!Array.isArray(data)) return null
  const templates: OwnTemplate[] = [], rest: unknown[] = []
  for (const o of data) { const r = read(o); if (r) templates.push(r.own); else rest.push(o) }
  return { templates, rest }
}
/** Datei zum Weitergeben */
export function templateFile(own: OwnTemplate): string { return JSON.stringify({ kind: KIND, name: own.name, project: own.project }) }
export function templateFileName(own: OwnTemplate): string { return `Lua Studio V2 Vorlage - ${layoutName(own.name)}.json` }
/** Fremde Datei lesen, sie bekommt eine neue Kennung; null = keine Vorlage. `dropped`: so viele Angaben waren ungültig und fehlen. */
export function readTemplateFile(text: string): { readonly own: OwnTemplate; readonly dropped: number } | null {
  if (text.length > TEMPLATE_FILE_MAX) return null
  try { const o = JSON.parse(text), r = o?.kind === KIND ? read({ ...o, id: undefined }) : null; return r } catch { return null }
}
