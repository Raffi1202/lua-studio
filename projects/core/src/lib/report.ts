import { layoutId, utf8, type RadioFile } from './export'
import type { RadioDiagnosis, RadioInfo } from './ports'
import type { Language, Project } from './types'

/** Alles, was im Fehlerbericht steht. Nichts davon wird verschickt; es landet nur in der Datei. */
export interface ReportInput {
  readonly at: Date
  readonly language: Language
  /** Programm, Fassung und Betriebssystem */
  readonly about: string
  readonly said: string
  readonly radios: readonly Omit<RadioInfo, 'id'>[]
  readonly diagnosis: RadioDiagnosis | null
  /** Vergleich des Luas auf der Funke mit dem dieses Programms */
  readonly files: { readonly same: number; readonly other: readonly string[]; readonly missing: readonly string[] } | null
  readonly layouts: readonly { readonly name: string; readonly id: string; readonly editable: boolean }[]
  readonly interrupted: readonly string[]
  readonly project: Project | null
  readonly projects: number
  readonly log: readonly string[]
}
const two = (n: number) => String(n).padStart(2, '0')
/** Ortszeit, damit sie zu dem passt, was jemand erzählt */
export function stamp(d: Date): string { return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}` }
export function reportName(d: Date, language: Language): string { return `Lua Studio V2 - ${language === 'de' ? 'Fehlerbericht' : 'Problem report'} ${stamp(d).slice(0, 16).replace(':', '')}.zip` }

export function reportText(r: ReportInput): string {
  const t = (de: string, en: string) => (r.language === 'de' ? de : en), none = t('nichts', 'nothing'), out: string[] = []
  const part = (title: string, lines: readonly string[]) => out.push('', `== ${title} ==`, ...(lines.length ? lines : [none]))
  out.push(t('Fehlerbericht Lua Studio V2', 'Lua Studio V2 problem report'), stamp(r.at), r.about)
  part(t('Was ist passiert', 'What happened'), r.said.trim() ? r.said.trim().split(/\r?\n/) : [])
  const d = r.diagnosis
  part(t('Funke', 'Radio'), r.radios.length ? [
    ...r.radios.map((x) => [x.name || t('unbekannt', 'unknown'), x.drive, x.problem].filter(Boolean).join(', ')),
    ...(d ? [`${t('Skripte auf', 'Scripts on')}: ${d.onCard ? t('SD-Karte', 'SD card') : t('internem Speicher', 'internal storage')}`, `${t('Einstellungen der Funke, Fassung', 'Radio settings, version')}: ${d.settings || '?'}`, `${t('Frei', 'Free')}: ${d.free === null ? '?' : Math.round(d.free / 1e6) + ' MB'}`] : []),
    ...(r.files ? [`${t('Lua-Dateien gleich wie im Programm', 'Lua files same as in the program')}: ${r.files.same}`, ...(r.files.other.length ? [`${t('Anders', 'Different')}: ${r.files.other.join(', ')}`] : []), ...(r.files.missing.length ? [`${t('Fehlen', 'Missing')}: ${r.files.missing.join(', ')}`] : [])] : []),
    ...(r.interrupted.length ? [`${t('Laden unterbrochen', 'Loading interrupted')}: ${r.interrupted.map((x) => x || 'Lua').join(', ')}`] : []),
  ] : [t('nicht angeschlossen', 'not connected')])
  if (d) {
    part(t('Layouts auf der Funke', 'Layouts on the radio'), r.layouts.map((l) => `${l.id}  ${l.name}${l.editable ? '' : t('  (ohne Projekt)', '  (without project)')}`))
    const own = d.texts.filter((x) => x.name !== 'fehler.txt'), errors = d.texts.find((x) => x.name === 'fehler.txt')
    part(t('Fehler im Lua auf der Funke', 'Lua errors on the radio'), errors ? errors.text.trim().split(/\r?\n/) : [])
    for (const x of own) part(`${t('Einstellungen und Sensoren', 'Settings and sensors')}: ${x.name}`, x.text.trim().split(/\r?\n/).filter((l) => !/^d_gp[A-DH]=/.test(l))) // ohne den Ort des Piloten
  }
  const p = r.project
  part(t('Projekt', 'Project'), [`${t('Projekte auf dem PC', 'Projects on the PC')}: ${r.projects}`, ...(p ? [`${p.name}  (${layoutId(p)})`, `${t('Modellart', 'Model type')}: ${p.models.join(', ')}`, `${t('Ausrüstung', 'Equipment')}: ${Object.entries(p.equipment).map(([k, v]) => `${k}=${String(v)}`).join(', ')}`, ...p.pages.map((s, i) => `${t('Seite', 'Page')} ${i + 1}: ${s.tiles.map((x) => `${x.value}/${x.view}`).join(', ')}`)] : [])])
  part(t('Ablauf im Programm', 'Program log'), r.log)
  return out.join('\r\n') + '\r\n'
}
/** Das Projekt für den Bericht, ohne Bilder und ältere Fassungen */
export function reportProject(p: Project): string { const { saves: _, photos: __, synced: ___, ...rest } = p; return JSON.stringify(rest, null, 1) }
export function reportFiles(r: ReportInput): readonly RadioFile[] {
  const text = utf8('\ufeff' + reportText(r))
  return [{ path: r.language === 'de' ? 'Bericht.txt' : 'Report.txt', data: text }, ...(r.project ? [{ path: r.language === 'de' ? 'Projekt.json' : 'Project.json', data: utf8(reportProject(r.project)) }] : [])]
}
