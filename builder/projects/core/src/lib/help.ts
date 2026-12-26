import { resetOf, valueDef } from './catalog'
import { HELP_CHAPTERS, VALUE_GROUPS, VALUE_HELP } from './help.data'
import type { LocalText } from './types'

/** Eine Erklärung; value gesetzt heisst: Eintrag zu diesem Messwert */
export interface HelpEntry { readonly id: string; readonly title: LocalText; readonly text: LocalText; readonly value?: string }
export interface HelpChapter { readonly id: string; readonly name: LocalText; readonly entries: readonly HelpEntry[] }

const valueEntry = (id: string): HelpEntry => { const [de, en] = VALUE_HELP[id]; return { id: `v:${id}`, title: valueDef(id)!.name, text: { de, en }, value: id } }
/** Das ganze Wiki: die Kapitel, die Werte nach Gruppen vor den Alarmen */
export const HELP: readonly HelpChapter[] = HELP_CHAPTERS.flatMap((c): HelpChapter[] => {
  const chapter = { id: c.id, name: c.name, entries: c.rows.map(([id, de, en, textDe, textEn]) => ({ id, title: { de, en }, text: { de: textDe, en: textEn } })) }
  return c.id === 'alarms' ? [...VALUE_GROUPS.map((g, i) => ({ id: `values${i + 1}`, name: { de: `Werte: ${g.name.de}`, en: `Values: ${g.name.en}` }, entries: g.ids.map(valueEntry) })), chapter] : [chapter]
})
const ENTRIES: ReadonlyMap<string, HelpEntry> = new Map(HELP.flatMap((c) => c.entries.map((e) => [e.id, e])))
/** Erklärungen zu einer Angabe wie «v:egt view:ring»; Unbekanntes fällt weg. Fragen, die Heli und Segler eigens haben, sind wie die allgemeine erklärt. */
export function helpFor(ids: string): HelpEntry[] { return ids.split(/\s+/).flatMap((id) => ENTRIES.get(id) ?? ENTRIES.get(id.replace(/^eq:(?:heli|glider|gas)(.)/, (_, c: string) => `eq:${c.toLowerCase()}`)) ?? []) }
/** Angabe für eine Kachel: ihr Wert und die Darstellung, bei Bild und Knopf nur diese */
export function tileHelp(value: string, view: string): string {
  if (view === 'photo') return 'view:photo'
  if (view === 'button') return `button:${resetOf(value) ?? 'mah'}`
  return view === 'number' ? `v:${value}` : `v:${value} view:${view}`
}
/** Kapitel mit Treffern; jedes Wort muss im Titel, im Text oder im Kapitelnamen stehen, kurze nur am Wortanfang («EGT» steckt sonst in «legt») */
export function searchHelp(text: string, language: 'de' | 'en'): HelpChapter[] {
  const parts = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}%]+/u).filter(Boolean), words = parts(text); if (!words.length && text.trim()) return []
  return HELP.map((c) => ({ ...c, entries: c.entries.filter((e) => { const all = `${c.name[language]} ${e.title[language]} ${e.text[language]}`.toLowerCase(); return words.every((w) => (w.length > 3 ? all.includes(w) : parts(all).some((x) => x.startsWith(w)))) }) })).filter((c) => c.entries.length)
}
