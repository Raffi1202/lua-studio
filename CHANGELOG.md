# Changelog

Program and Lua have their own numbers: the program in `package.json`, the Lua in `lua/luabuild/main.lua`. All changes of the Lua are also shown in the program before it is updated on the radio.

## 0.1.7 (27 Dec 2026) – Lua 0.5.9

- **Connecting:** the program now only asks for “Serial” on the radio. “Ethos Suite” remains as a way out if loading over “Serial” does not work.
- **Step 6:** as long as no radio is connected, the program says next to “Load onto the radio” what to do. A click on the grey button no longer shows a wrong message.
- **Check before loading:** new note if the Lua cannot tell that you are flying, because it only reads the voltage. It says whether the sensor or only the tile is missing.
- **Fix, flight modes:** names such as “Thermal off” or “No launch” no longer announce the opposite.
- **Fix, gas engine:** a failed cylinder sensor is announced by voice.
- **Fix, Mac:** flight controllers and devices in update mode are no longer taken for a radio.
- Deutsch: Auf der Funke wählt man nur noch «Seriell», «Ethos Suite» bleibt als Ausweg. Schritt 6 sagt beim Ladeknopf, was zu tun ist. Neuer Hinweis, wenn das Lua nur die Spannung liest und darum den Flug nicht erkennt: Es fehlt der Sensor oder nur die Kachel. «Thermik aus» und «Kein Start» sagen nicht mehr das Gegenteil an. Ausgefallener Zylinderfühler wird angesagt. Flugregler am Mac gelten nicht mehr als Funke.

## 0.1.6 (27 Dec 2026) – Lua 0.5.8

- **Save:** one button “Save”, also with Cmd/Ctrl+S, instead of “Save version”. If saving fails, the reason is shown.
- “Older versions” (before: saved versions) is now next to “Delete project” and only shown if there are any.
- Deutsch: Ein Knopf «Speichern», auch mit Cmd/Ctrl+S, statt «Zwischenspeichern». «Ältere Fassungen» steht neben «Projekt löschen» und erscheint nur, wenn es welche gibt.

## 0.1.5 (27 Dec 2026) – Lua 0.5.8

- **Progress bar:** loading and “Update Lua” show the real progress in percent from start to end.
- **Fix, flight modes:** names such as “No flaps” or “Flaps (off)” no longer announce the opposite.
- Deutsch: Der Balken beim Laden und bei «Lua aktualisieren» zeigt durchgehend den Stand in Prozent. Namen wie «Klappen (aus)» sagen nicht mehr das Gegenteil an.

## 0.1.4 (27 Dec 2026) – Lua 0.5.7

- **63 new announcements for flight modes** in German and English, recognised by the name or chosen per flight mode on the PC.
- Deutsch: 63 neue Ansagen für Flugphasen, am Namen erkannt oder je Flugphase am PC gewählt.

## 0.1.3 (27 Dec 2026) – Lua 0.5.6

- **Flight modes are announced for every model type,** no longer only for DLG. Can be turned off on the PC and in the widget menu.
- Deutsch: Flugphasen werden bei jeder Modellart angesagt, abschaltbar am PC und im Widget-Menü.

## 0.1.2 (27 Dec 2026) – Lua 0.5.5

- **Fixes:** saving, reading the radio, “Tank full” for turbines 2 to 4, flight list with ELRS or Crossfire, governor and armed, voice messages.
- Deutsch: Fehler behoben beim Speichern, Lesen der Funke, «Tank voll» bei Turbine 2 bis 4, Flugliste mit ELRS oder Crossfire, Governor und Scharf, Ansagen.

## 0.1.1 (27 Dec 2026) – Lua 0.5.4

- **Fix, Windows:** the radio is recognised in “Serial” mode.
- Deutsch: Unter Windows wird die Funke im Modus «Seriell» erkannt.

## 0.1.0 (27 Dec 2026) – Lua 0.5.4

- First version under the name **Lua Studio V2** (before: Lua Builder). Projects, layouts, settings and flights stay.
- Deutsch: Erste Version unter dem Namen Lua Studio V2 (vorher Lua Builder). Projekte, Layouts, Einstellungen und Flüge bleiben.
