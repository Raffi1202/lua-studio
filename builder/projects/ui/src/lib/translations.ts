const de = {
  Title: 'Lua Builder', NewProject: 'Neues Projekt', Untitled: 'Mein Modell', Projects: 'Projekte', ProjectName: 'Name', DeleteProject: 'Projekt löschen', DeleteAsk: '«{{name}}» wirklich löschen?', Yes: 'Löschen', No: 'Behalten',
  Saved: 'gespeichert', SaveError: 'Speichern hat nicht geklappt', Unreadable: '{{count}} Projekte konnten nicht gelesen werden. Sie bleiben gespeichert, werden hier aber nicht gezeigt.', Dropped: '{{count}} Angaben im Projekt waren ungültig und wurden weggelassen.', NoProjects: 'Noch kein Projekt. Leg eines an, dann führt dich der Assistent.',
  Back: 'Zurück', Next: 'Weiter',
  Saves: { Save: 'Zwischenspeichern', Done: 'Stand gespeichert', List: 'Gespeicherte Stände ({{count}})', Restore: 'Zurückholen', Remove: 'Löschen', Hint: 'Beim Zurückholen wird dein jetziger Stand vorher selbst gespeichert. Behalten werden die letzten 20.' },
  Steps: { model: 'Modellart', equipment: 'Ausrüstung', template: 'Vorlage', build: 'Bauen', alarms: 'Alarme', radio: 'Funke' },
  Model: { Title: 'Was fliegst du?', Hint: 'Du kannst mehrere wählen, zum Beispiel Jet mit Vario vom Glider.' },
  Equipment: { Title: 'Was ist in deinem Modell?' },
  Template: { Title: 'Womit startest du?', Empty: 'Leer', Hint: 'Danach kannst du alles ändern.', Replace: 'Die Vorlage ersetzt deine Seite 1.', ReplaceYes: 'Ersetzen' },
  Build: { Page: 'Seite', AddPage: 'Seite dazu', RemovePage: 'Seite löschen', RemovePageAsk: 'Seite mit {{count}} Kacheln löschen?', Search: 'Suchen, z. B. EGT', Library: 'Kacheln', Load: 'Auslastung', LoadHint: 'geschätzt', ok: 'passt', high: 'viel drauf', over: 'zu voll', OverHint: 'Übertragen geht trotzdem, aber Ethos könnte das Lua abbrechen.', View: 'Darstellung', Remove: 'Entfernen', Empty: 'Klick rechts eine Kachel an.', Select: 'Kachel anklicken: verschieben, an der Ecke ziehen oder Pfeiltasten benutzen.', NoHit: 'Nichts gefunden.', ShowTitle: 'Titel', min: 'Min', max: 'Max', avg: 'Ø Durchschnitt', ViewNoRoom: 'Dafür ist hier zu wenig Platz.', number: 'Zahl', ring: 'Ring', bar: 'Balken', curve: 'Kurve', status: 'Status', cylinders: 'Zylinder' },
  Colors: { Title: 'Farben', Own: 'eigene Farben', background: 'Hintergrund', tile: 'Kachel', value: 'Wert', text: 'Zahl im Ring', label: 'Titel', track: 'Ring/Balken leer', ok: 'Strich in Ordnung', warn: 'Warnung', alarm: 'Alarm' },
  Alarms: { Title: 'Wann soll es warnen?', Hint: 'Die Zahlen sind die Vorgaben der heutigen Luas. Leer heisst: kein Alarm.', None: 'Auf deinen Seiten ist noch kein Wert, der warnen kann.', Value: 'Wert', Orange: 'Orange', Red: 'Rot', below: 'unter', above: 'über', Color: 'Farbe', Sound: 'Ton', Speech: 'Ansage', Vibration: 'Vibration', Order: 'Orange muss vor Rot kommen.' },
  Radio: { Title: 'Dein Lua', Model: 'Modellart', Pages: 'Seiten', Tiles: 'Kacheln', Alarms: 'Werte mit Alarm', NotYet: 'Das Übertragen auf die Funke kommt in der nächsten Etappe. Dein Projekt ist gespeichert.', Heaviest: 'Vollste Seite' },
}
const en: typeof de = {
  Title: 'Lua Builder', NewProject: 'New project', Untitled: 'My model', Projects: 'Projects', ProjectName: 'Name', DeleteProject: 'Delete project', DeleteAsk: 'Really delete “{{name}}”?', Yes: 'Delete', No: 'Keep',
  Saved: 'saved', SaveError: 'Saving failed', Unreadable: '{{count}} projects could not be read. They stay saved but are not shown here.', Dropped: '{{count}} entries in the project were invalid and have been left out.', NoProjects: 'No project yet. Create one and the assistant will guide you.',
  Back: 'Back', Next: 'Next',
  Saves: { Save: 'Save version', Done: 'Version saved', List: 'Saved versions ({{count}})', Restore: 'Restore', Remove: 'Delete', Hint: 'Before restoring, your current state is saved automatically. The last 20 are kept.' },
  Steps: { model: 'Model type', equipment: 'Equipment', template: 'Template', build: 'Build', alarms: 'Alarms', radio: 'Radio' },
  Model: { Title: 'What do you fly?', Hint: 'You can choose several, for example a jet with the glider vario.' },
  Equipment: { Title: 'What is in your model?' },
  Template: { Title: 'What do you start with?', Empty: 'Empty', Hint: 'You can change everything afterwards.', Replace: 'The template replaces your page 1.', ReplaceYes: 'Replace' },
  Build: { Page: 'Page', AddPage: 'Add page', RemovePage: 'Delete page', RemovePageAsk: 'Delete page with {{count}} tiles?', Search: 'Search, e.g. EGT', Library: 'Tiles', Load: 'Load', LoadHint: 'estimated', ok: 'fits', high: 'busy', over: 'too full', OverHint: 'You can still transfer it, but Ethos may stop the Lua.', View: 'Display', Remove: 'Remove', Empty: 'Click a tile on the right.', Select: 'Click a tile: move it, drag the corner or use the arrow keys.', NoHit: 'Nothing found.', ShowTitle: 'Title', min: 'Min', max: 'Max', avg: 'Ø Average', ViewNoRoom: 'Not enough room here.', number: 'Number', ring: 'Ring', bar: 'Bar', curve: 'Curve', status: 'Status', cylinders: 'Cylinders' },
  Colors: { Title: 'Colours', Own: 'own colours', background: 'Background', tile: 'Tile', value: 'Value', text: 'Number in ring', label: 'Title', track: 'Ring/bar empty', ok: 'Line when OK', warn: 'Warning', alarm: 'Alarm' },
  Alarms: { Title: 'When should it warn?', Hint: 'The numbers are the defaults of the current Luas. Empty means: no alarm.', None: 'There is no value on your pages that can warn yet.', Value: 'Value', Orange: 'Orange', Red: 'Red', below: 'below', above: 'above', Color: 'Colour', Sound: 'Sound', Speech: 'Speech', Vibration: 'Vibration', Order: 'Orange must come before red.' },
  Radio: { Title: 'Your Lua', Model: 'Model type', Pages: 'Pages', Tiles: 'Tiles', Alarms: 'Values with alarm', NotYet: 'Transfer to the radio comes in the next stage. Your project is saved.', Heaviest: 'Fullest page' },
}
/** Gleicher Aufbau wie die Sprachdateien der Suite (assets/i18n/*.json), Platzhalter {{name}} */
export const LUA_BUILDER_TRANSLATIONS: Readonly<Record<'de' | 'en', typeof de>> = { de, en }
