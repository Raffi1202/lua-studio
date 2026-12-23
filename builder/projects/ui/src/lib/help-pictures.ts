import type { LocalText } from '@lua-builder/core'

interface Side { readonly marks: readonly (readonly number[])[]; readonly data: string }
/** Bild mit Rahmen in Prozent (links, oben, Breite, Höhe) und Inhalt als WebP in Base64 */
export interface HelpPictureData { readonly w: number; readonly h: number; readonly de: Side; readonly en: Side }
/** Bild zu einem Eintrag; notes[i] erklärt den Rahmen first + i */
export interface HelpFigure { readonly picture: string; readonly notes: readonly LocalText[]; readonly first: number }

const fig = (picture: string, ...notes: [string, string][]): HelpFigure => ({ picture, notes: notes.map(([de, en]) => ({ de, en })), first: 1 })
/** Ablauf über mehrere Bilder: die Rahmen zählen weiter */
const steps = (...l: HelpFigure[]): readonly HelpFigure[] => l.map((f, i) => ({ ...f, first: 1 + l.slice(0, i).reduce((n, x) => n + x.notes.length, 0) }))
const PROJECTS = fig('app-projects', ['Neues Projekt anlegen', 'Create a new project'])
const MODEL = fig('app-model', ['Name des Projekts', 'Name of the project'], ['Modellart anklicken, mehrere gehen', 'Click the model type, several are possible'], ['Weiter zum nächsten Schritt', 'On to the next step'])
const EQUIPMENT = fig('app-equipment', ['Angaben zu deinem Modell', 'Details of your model'], ['Öffnet dieses Wiki', 'Opens this wiki'])
const ALARMS = fig('app-alarms', ['Grenze', 'Limit'], ['Farbe', 'Colour'], ['Ton', 'Sound'], ['Ansage', 'Speech'], ['Vibration', 'Vibration'], ['Weitere Warnung', 'Another warning'])
const SIM = fig('app-sim', ['Seite wechseln', 'Switch pages'], ['Anhalten und weiterlaufen lassen', 'Pause and resume'], ['Alarm auslösen', 'Trigger an alarm'], ['Displaygrösse einer anderen Funke', 'Display size of another radio'])
const SAVE = fig('app-radio', ['ZIP-Datei für die FrSky Suite speichern', 'Save the ZIP file for the FrSky Suite'])
const SUITE = fig('suite', ['«Lua-Bibliothek» öffnen', 'Open “Lua library”'], ['Hier klicken und die ZIP-Datei wählen', 'Click here and choose the ZIP file'])
const MENU = fig('radio-menu', ['Welches Projekt das Widget zeigt', 'Which project the widget shows'], ['Sensoren zuweisen lassen', 'Have the sensors assigned'], ['Verbrauch, Flugzeit und Min/Max neu beginnen', 'Restart used, flight time and min/max'], ['Sensoren ansehen oder ändern', 'See or change the sensors'], ['Was in diesem Modell anders ist als im Builder', 'What differs in this model from the Builder'])
const TURBINE = fig('radio-turbine2', ['Erkannter Hersteller', 'Detected manufacturer'], ['Hersteller selbst wählen', 'Choose the manufacturer yourself'], ['Tankgrösse dieses Modells', 'Tank size of this model'], ['Rest oder Verbrauch', 'Remaining or used'])
const GAS = fig('radio-gas', ['Tankgrösse dieses Modells', 'Tank size of this model'], ['Menge je Impuls des Kraftstoffzählers', 'Amount per pulse of the fuel counter'])
const BATTERY = fig('radio-battery', ['Akkuart', 'Battery type'], ['Zellenzahl und Kapazität', 'Cell count and capacity'], ['Schalterstellung für Motor aus', 'Switch position for motor off'], ['Kanal oder Knüppel für Gas', 'Channel or stick for throttle'], ['Einschalten, wenn «Gas %» verkehrt läuft', 'Turn on if “Throttle %” runs the wrong way'])

/** Bilder je Eintrag des Wikis */
export const HELP_FIGURES: Readonly<Record<string, readonly HelpFigure[]>> = {
  'start:1': [PROJECTS],
  'start:2': [MODEL, EQUIPMENT],
  'start:3': [fig('app-template', ['Fertige Seite anklicken', 'Click a ready-made page'])],
  'start:4': [fig('app-build', ['Kacheln zum Hinzufügen', 'Tiles to add'], ['Gewählte Kachel, ziehen verschiebt sie', 'Selected tile, drag to move it'], ['Ecke ziehen ändert die Grösse', 'Drag the corner to resize'], ['Einstellungen der Kachel', 'Settings of the tile'], ['Weitere Seite', 'Another page'])],
  'start:5': [ALARMS],
  'start:6': [SIM],
  'start:7': steps(SAVE, SUITE),
  'start:8': [fig('radio-widget', ['Das Widget heisst immer «Lua Builder»', 'The widget is always called “Lua Builder”']), MENU],
  'project:new': [PROJECTS], 'project:name': [MODEL], 'model:type': [MODEL], 'eq:batteryType': [EQUIPMENT],
  'alarm:limit': [ALARMS], 'sim:open': [SIM],
  'radio:save': [SAVE], 'radio:install': [SUITE],
  'radio:widget': steps(
    fig('radio-model', ['Im Modell unten auf dieses Symbol tippen', 'In the model tap this symbol at the bottom']),
    fig('radio-plus', ['«+» legt einen neuen Bildschirm an', '“+” creates a new screen']),
    fig('radio-layout', ['«Vollbild» wählen', 'Choose “Full screen”']),
    fig('radio-field', ['Ins leere Feld tippen', 'Tap the empty field']),
    fig('radio-widget', ['«Widget» antippen und «Lua Builder» wählen', 'Tap “Widget” and choose “Lua Builder”']),
  ),
  'radio:layout': [MENU],
  'radio:sensors': steps(
    fig('radio-model2', ['Auf der zweiten Seite «Telemetrie» öffnen', 'Open “Telemetry” on the second page']),
    fig('radio-telemetry', ['Die drei Punkte antippen', 'Tap the three dots']),
    fig('radio-discover', ['«Sensoren suchen» wählen', 'Choose “Discover new sensors”']),
  ),
  'radio:check': [fig('radio-live')],
  'menu:layout': [MENU],
  'menu:sensors': [fig('radio-sensors', ['Antippen und den Sensor wählen', 'Tap to choose the sensor'])],
  'menu:maker': [TURBINE], 'menu:pulse': [GAS], 'menu:battery': [BATTERY],
  'sens:turbine': [fig('radio-turbine', ['Antippen und den Sensor wählen', 'Tap to choose the sensor'])],
}
