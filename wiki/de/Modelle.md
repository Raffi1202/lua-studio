🇬🇧 [English](../en/Models.md) · 🇩🇪 [Deutsch](../de/Modelle.md)

# Modelle einstellen

Hier stellst du je Modell ein, was das Lua auf der Funke zeigt: Kästchen, Grenzwerte und Einstellungen. Das geht für die Luas mit Studio-Unterstützung (Electric, Heli, Jet, Glider, Gas Engine ECU, Gas Engine Carb und DLG; bis 21.11.2026 hiessen sie Elektro, Heli RF, Segler, Motoren ECU und Motoren Vergaser). Bei DLG (Wurfgleiter, ab 0.12.0) gilt die Studio-Ansicht nur für die Seite FLUG; die Kopfleiste mit Meldezeile oben und die Seitentasten FLUG / F3K / STARTS unten zeichnet DLG selbst, die Seiten F3K und STARTS bleiben fest. DLG hat keinen Motorschalter, «auch bei Motor aus» wirkt dort nicht. Vorlagen: «Original (wie das Lua)», «Heutiges Aussehen» und «F3K-Wettbewerb». Die Funke rechnet dabei nichts nach. Sie liest nur die fertige, geprüfte Datei.

## Die vier Schritte (ab 0.18.0)

Oben steht die Schrittleiste: **1 Modell, 2 Preset, 3 Anpassen, 4 Auf die Funke**. Unten rechts ist der grüne Hauptknopf («Weiter: …», in Schritt 4 «Auf die Funke», ohne Funke «Auf SD-Karte speichern»). Darüber steht die Meldezeile: Hinweise, Warnungen und Fehler in einem Satz statt Popup. Rückfragen kommen als eigener Dialog wie in den Luas (Titel, ein Satz, links Abbrechen, rechts Ja; Esc = Abbrechen).

1. **Modell:** Liste «Meine Modelle» (grüner Punkt = auf der Funke, Kreis = nur vorbereitet) und zwei Einstiege: **Mit Funke einstellen** (verbinden, dann stehen die Modelle der Funke links) und **Ohne Funke vorbereiten**. **+ Neues Modell** legt ein Modell an.
2. **Preset:** Die Presets des Luas als Bilder mit kurzer Beschreibung. Anklicken, dann «Weiter».
3. **Anpassen:** Werte tauschen (siehe «Anordnung»), Reiter **Aussehen** und **Grenzen und Einstellungen**.
4. **Auf die Funke:** Übertragen, siehe unten.

Die Verbindung zur Funke zeigt die **Pille** oben rechts (siehe «Funke verbinden»). **Funke live** ist ein Knopf oben. Profi-Funktionen (freies Verschieben, Vorlagen, Grössenwächter u. a.) gibt es nur mit **Hilfe → Erweitert (Profi-Funktionen)**.

## Modelle laden

1. Das Modell einmal auf der Funke laden, damit das Lua seine Info-Datei schreibt (Modellname, Fenstergrössen, Sensoren).
2. Die Funke über die Pille verbinden: Lua-Studio lädt ihre Modelle von selbst und zeigt sie in Schritt 1 links unter **Meine Modelle**. Ohne Funke stehen dort die vorbereiteten Modelle.
3. Das Modell in der Liste anklicken. Erweitert: links unter **Modelle von** eine andere Quelle wählen (**SD-Laufwerk**, Funke im Modus Laufwerk/Speicher, oder **Ordner** mit einem Export), dann **Modelle laden**.

## Funken-Schnelltest

Vor dem Übertragen auf eine verbundene Funke fragt das Studio, ob die Funke das Modell danach laden soll; bei laufender HF lädt sie es nicht (ab 0.18.1). Danach prüft es nach einigen Sekunden selbst, sobald die Funke das Modell neu geladen hat. Den Knopf **Funken-Schnelltest** in Schritt 4 kannst du bei verbundener Funke jederzeit drücken (bei SD-Laufwerk und Ordner gibt es ihn nicht). Das Studio liest die Info-Datei des Luas und das Lua-Log der Funke und meldet:

- ob das Lua die Studio-Datei geladen hat und ob es ungültige Felder gefunden hat;
- ob das Lua das Format kann und ob es Sensoren gefunden hat;
- auffällige Log-Zeilen, z. B. Lua-Fehler, Befehlsgrenze, Speicher oder fehlende Symbole;
- ob die Funke die geänderte Ansicht überhaupt zeigt (sonst siehst du dort keine Änderung).

Steht «Info-Datei seit dem Übertragen nicht neu geschrieben», das Modell auf der Funke einmal wechseln und erneut prüfen.

## Grössenwächter

Der Grössenwächter ist eine Profi-Funktion (nur bei «Erweitert» sichtbar). Er zeigt Datei, Elemente, Tabellen, den geschätzten Lua-Speicher beim Laden, Kästchen, Kurven, Listen, Schmuck, Symbole und Bildspeicher, jeweils mit Ampel. Ist eine Zeile **rot**, lässt sich nicht übertragen; den Grund nennt die Meldezeile.

## Übertragen

1. Schritt 4 «Auf die Funke», dann der grüne Knopf **Auf die Funke**.
2. Das Studio prüft die Datei, sichert die alte Datei am PC, schreibt die neue, liest sie zurück und vergleicht. Bei verbundener Funke lädt es das Modell neu; sonst das Modell auf der Funke einmal wechseln.
3. Hast du an der Funke im Widget-Menü etwas geändert, zeigt das Studio die Änderungen und übernimmt sie, wenn der Haken gesetzt ist. Ohne Haken gelten sie auf der Funke weiter über der neuen Datei.
4. Hast du nur eine Ansicht geändert, die das Lua auf der Funke gerade nicht zeigt (z. B. kompakt, die Funke zeigt Vollbild), fragt das Studio vorher nach.
5. Haben zwei Modelle Namen, die sich nur in Gross-/Kleinschreibung unterscheiden, sperrt das Studio das Übertragen (sie würden sich die Datei teilen): ein Modell umbenennen.

Sicherungen liegen im Benutzerordner von Lua-Studio unter `Studio/sicherungen` (Mac: `~/Library/Application Support/Lua-Studio`, Windows: `%APPDATA%\Lua-Studio`).

---
[← Start](../Home.md) | [Zurück](Funke-verbinden.md) | [Weiter →](Ohne-Funke-vorbereiten.md)
