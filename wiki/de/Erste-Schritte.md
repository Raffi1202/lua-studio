# Erste Schritte (Tutorial)

Lua-Studio hat eine geführte Tour mit 4 Schritten (ab 0.18.0), passend zu den vier Schritten der Bedienung. Sie startet beim ersten Start von selbst und jederzeit über **Hilfe → Tutorial …**. **Überspringen** oder **Esc** bricht ab, die Pfeiltasten blättern. Für die Tour legt Lua-Studio ein Übungsmodell «Tutorial» an und fragt am Ende, ob es gelöscht werden soll. Deine eigenen Modelle bleiben unberührt.

## 1. Modell

Willkommen bei Lua-Studio! In vier Schritten stellst du am PC ein, was dein Lua auf der Funke zeigt. Schritt 1 «Modell»: Hier stehen deine Modelle. Mit «+ Neues Modell» legst du eins an; für das Tutorial macht Lua-Studio gleich ein Übungsmodell «Tutorial». Mit Esc oder «Überspringen» brichst du jederzeit ab.

![Modell](../bilder/tutorial-de-1.png)

## 2. Preset

Schritt 2 «Preset»: Jedes Bild zeigt ein Preset so, wie das Lua es auf der Funke zeichnet. Ein Bild anklicken, dann «Weiter».

![Preset](../bilder/tutorial-de-2.png)

## 3. Anpassen

Schritt 3 «Anpassen»: Einen Wert auf einen anderen Platz ziehen, dann tauschen die beiden. Oder einen Platz anklicken und rechts einen Wert wählen. Grenzwerte und Einstellungen stehen im Reiter «Grenzen und Einstellungen», in derselben Ordnung wie im Menü der Funke.

![Anpassen](../bilder/tutorial-de-3.png)

## 4. Auf die Funke

Schritt 4 «Auf die Funke»: Der grosse Knopf unten rechts speichert auf die Funke, ohne Funke auf die SD-Karte. In der Meldezeile steht danach in einem Satz, was passiert ist.

![Auf die Funke](../bilder/tutorial-de-4.png)

## Ein Layout für alle Modelle

Mit **Hilfe → Erweitert (Profi-Funktionen)** in Schritt 4 bei «Gilt für» **Für alle Modelle (Standard)** wählen. Lua-Studio schreibt dann `Standard.<lua>.lua`; das Lua nimmt sie für jedes Modell ohne eigene Studio-Datei. Reihenfolge: Wahl im Widget-Menü «Studio-Layout» → Datei des Modells → Standard → eingebaute Anzeige. Änderungen am Sender bleiben je Modell. Ein Standard-Projekt ohne Modell: **+ Neues Modell → Standard für alle Modelle** (mit «Erweitert»). Braucht eine neue Version des Luas (Lua-Studio warnt).

## Rückgängig und Wiederholen

Jede Änderung am Layout lässt sich zurücknehmen: Werte tauschen, bei «Erweitert» auch Verschieben, Grösse ändern, Hinzufügen, Löschen, Darstellung, Titel, Farbe, Grenzen, Vorlage anwenden, Anordnen. Knöpfe **↶ Rückgängig** und **↷ Wiederholen** in Schritt 3 (der Tooltip sagt, was zurückgenommen wird), Tasten **Cmd/Ctrl+Z** und **Shift+Cmd/Ctrl+Z** bzw. **Ctrl+Y**, auf dem Mac auch im Menü **Bearbeiten**. Ein Ziehvorgang ist ein Schritt. Der Verlauf gilt je Modell (bis 100 Schritte) und bleibt nach dem Übertragen erhalten, bis Lua-Studio geschlossen wird.

## Hinweis auf neue Versionen

Beim Start fragt Lua-Studio höchstens einmal am Tag bei GitHub nach, ob es eine neuere Version gibt. Gibt es eine, erscheint oben eine Leiste mit Link auf die Release-Seite. Lua-Studio lädt nichts selbst herunter und installiert nichts. Gesendet wird nur die normale Anfrage an api.github.com, keine persönlichen Daten. Ohne Internet bleibt es still. Ausschalten: **Hilfe → Nach Updates suchen**.
