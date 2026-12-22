🇬🇧 [English](../en/Limits.md) · 🇩🇪 [Deutsch](../de/Grenzwerte.md)

# Grenzwerte & «auch bei Motor aus»

- **Ganz still nur mit «Aus».** Ein Eintrag mit beiden Stufen leer schaltet nie ab: Die Funke nimmt dann die Werkgrenze.
- **Kommen immer, ohne Haken:** Fehlercodes und Abschaltgründe (ECU, Regler, Governor).
- «auch bei Motor aus» erscheint nur bei Luas, die es kennen; kennt das Lua auf der Funke es noch nicht, kommt der Alarm dort weiter.

Seit 0.18.0 stehen Grenzwerte und Einstellungen in Schritt 3 im Reiter **Grenzen und Einstellungen**, in Gruppen in der Reihenfolge des Funkenmenüs, mit offener Grenzwerte-Tabelle.

- **Grenzwerte** gelten je Wert für das ganze Modell, egal in welchem Kästchen der Wert steht. Die Tabelle zeigt die Werkgrenzen, die mit deinen Einstellungen (Akkuart, Zellenzahl) im Lua gelten; sie ändern sich mit. Gespeichert und übertragen wird nur, was du selbst änderst (ab 0.18.1). Ein leeres Feld schaltet diese Stufe aus; sind **beide** leer, nimmt die Funke die Werkgrenze (ganz aus nur mit **Aus**). Mit **Aus** schaltest du einen Alarm ganz aus. Bei eigenen Sensoren muss «Alarm wenn» gewählt sein, und bei «unter» muss der Alarm tiefer liegen als die Warnung (bei «über» höher) – sonst überträgt das Studio nicht.
- **Grenze 0 oder weniger** (Electric, Jet, DLG, Gas Engine): Ergibt eine Grenze im Lua 0 oder weniger, gälte sie dort nicht. Das Feld wird rot und das Übertragen ist gesperrt. Ausweg: das Feld leeren (diese Stufe ist dann aus; sind beide leer, gilt die Werkgrenze) oder **Aus** wählen.
- **Ältere Luas auf der Funke** (Glider vor 0.11.1, Gas Engine ECU vor 1.18.1, Carb vor 0.18.1): Sie kennen die Zellgrenzen je Akkuart noch nicht. Das Studio schreibt Zellgrenzen und Balkenbereich deshalb in die Datei, die Tabelle stimmt auch dort. Die Meldezeile nennt die neuere Version; am besten das Lua auf der Funke aktualisieren. Ist die Version unbekannt, Lua-Studio und Luas zusammen aktualisieren.
- **Auch bei Motor aus** (ab 0.4.1, nur bei Luas, die es kennen): Angehakt (Standard) kommt der Alarm auch, wenn der Motorschalter (z. B. SF) auf aus steht. Nimmst du den Haken weg, schweigt dieser Alarm, solange der Motor aus ist; das Studio zeigt dann oben ein gelbes Band mit allen solchen Alarmen. «alle» setzt oder löscht den Haken bei allen Alarmen. Fehlercodes und Abschaltgründe kommen immer und haben keinen Haken. Kennt das Lua auf der Funke die Einstellung noch nicht, kommt der Alarm dort weiter; das Band sagt das.
- **Werte anpassen** (nur unter «Erweitert»): Faktor, Versatz, Einheit und Nachkommastellen eines Werts, z. B. Drehzahl ÷ 2. Gilt überall, auch für die Grenzwerte.
- **Einstellungen** des Luas, z. B. Akku und Kapazität.
- **Von anderem Modell übernehmen** holt alles von einem anderen Modell. **Vorlage** (nur unter «Erweitert»): «Standard des Luas» oder eine eigene Vorlage laden; **Als Vorlage speichern**.

Alles wird am PC automatisch gespeichert.

---
[← Start](../Home.md) | [Zurück](Anordnung.md) | [Weiter →](Symbole.md)
