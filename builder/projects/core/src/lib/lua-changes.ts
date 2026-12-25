import type { LocalText as Text, ModelType } from './types'

/** Was sich mit einer Fassung des Luas ändert. Steht im Lua Builder, bevor es auf der Funke ersetzt wird. */
export interface LuaChange { readonly text: Text; /** nur bei diesen Modellarten; ohne Angabe bei allen */ readonly models?: readonly ModelType[] }
export interface LuaVersion {
  readonly version: string
  /** Einstellungen, die der Umstieg selbst verändert: davor wird gewarnt */
  readonly resets: readonly LuaChange[]
  /** Verhält sich danach anders, ohne dass etwas umgestellt wird */
  readonly changed: readonly LuaChange[]
  readonly fixed: readonly LuaChange[]
}
const c = (de: string, en: string, ...models: ModelType[]): LuaChange => (models.length ? { text: { de, en }, models } : { text: { de, en } })
/** Neueste zuerst. Zu jeder neuen Nummer in main.lua gehört hier ein Eintrag. */
export const LUA_VERSIONS: readonly LuaVersion[] = [{
  version: '0.3.0', resets: [],
  changed: [
    c('Eine Landung höher als der Start gilt jetzt als Landung. Es können also mehr Flüge gezählt werden als bisher.', 'A landing higher than the start now counts as a landing. More flights may be counted than before.', 'glider', 'dlg'),
    c('Flüge zählen auch, wenn keine Kachel Turbinenwerte zeigt.', 'Flights are counted even if no tile shows turbine values.', 'jet'),
    c('Bei einer neuen Sensorsuche gilt die Kopfdrehzahl vor der Drehzahl des Reglers. Deine heutige Zuweisung bleibt. Zeigt sie die Drehzahl des Reglers, stelle sie im Widget-Menü um.', 'In a new sensor search the head speed comes before the speed of the ESC. Your present assignment stays. If it shows the speed of the ESC, change it in the widget menu.', 'heli'),
    c('Tippen auf oder knapp neben einen Knopf und in die Flugliste öffnet das Menü von Ethos nicht mehr. Dafür eine andere Kachel antippen.', 'Tapping on or just beside a button and in the flight list no longer opens the Ethos menu. Tap another tile for that.'),
    c('Ein neuer Alarm wird vor den Wiederholungen der anderen angesagt.', 'A new alarm is announced before the repetitions of the others.'),
    c('Im Widget-Menü steht neu «Aufzeichnung bei». Bleibt die Zeile leer, erkennt das Lua den Flug wie bisher selbst.', 'The widget menu has the new row “Record at”. If it stays empty, the Lua detects the flight by itself as before.'),
  ],
  fixed: [
    c('Akku % zählt über mehrere Flüge mit demselben Akku richtig.', 'Battery % counts correctly over several flights with the same battery.'),
    c('Volle Seiten mit vielen Kurven werden nicht mehr abgebrochen.', 'Full pages with many curves are no longer cut off.'),
    c('Klemmt die Karte oder fällt der Strom beim Speichern aus, bleiben die schon gespeicherten Sensoren und Flüge erhalten.', 'If the card stalls or the power fails while saving, the sensors and flights already saved are kept.'),
    c('Sensoren, die erst später dazukommen, werden gefunden.', 'Sensors that appear later are found.'),
  ],
}]
const parts = (v: string): readonly number[] => v.split('.').map(Number)
/** > 0: a ist neuer als b */
export function compareVersions(a: string, b: string): number { const x = parts(a), y = parts(b); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] ?? 0) - (y[i] ?? 0); if (d) return d } return 0 }
/** Alles, was seit der Fassung `from` anders ist; `models` null: Modellarten unbekannt, dann zählt alles */
export function luaChanges(from: string, to: string, models: readonly ModelType[] | null): Omit<LuaVersion, 'version'> {
  const list = LUA_VERSIONS.filter((v) => compareVersions(v.version, from) > 0 && compareVersions(v.version, to) <= 0)
  const all = (k: 'resets' | 'changed' | 'fixed') => list.flatMap((v) => v[k]).filter((x) => !models || !x.models || x.models.some((m) => models.includes(m)))
  return { resets: all('resets'), changed: all('changed'), fixed: all('fixed') }
}
