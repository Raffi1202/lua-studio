import type { LocalText as Text, ModelType } from './types'

/** Was sich mit einer Fassung des Luas ändert. Steht in Lua Studio, bevor es auf der Funke ersetzt wird. */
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
  version: '1.0.0',
  resets: [],
  changed: [
    c('Das Widget heisst auf der Funke neu «Lua Studio» statt «Lua Studio V2». Layouts, Einstellungen und Flüge bleiben, du musst nichts neu einsetzen.', 'On the radio the widget is now called “Lua Studio” instead of “Lua Studio V2”. Layouts, settings and flights stay, you do not have to add anything again.'),
    c('Setzt der Regler den Verbrauch auf 0, steht das mit dem alten Stand in der Alarmleiste. Im Flug kommt eine Ansage dazu und die Meldung bleibt, bis du sie antippst oder ENTER drückst.', 'If the ESC resets the used capacity to 0, the alarm bar shows it with the old value. In flight it is also announced and the message stays until you tap it or press ENTER.', 'electric', 'heli', 'glider'),
    c('Kapazität im Widget-Menü bis 100 000 mAh.', 'Capacity in the widget menu up to 100 000 mAh.', 'electric', 'heli', 'glider'),
  ],
  fixed: [],
}, {
  version: '0.5.9',
  resets: [],
  changed: [],
  fixed: [
    c('Flugphasen: Namen wie «Thermik aus» oder «Kein Start» sagen nicht mehr das Gegenteil an, dort kommt die Nummer. «Motor ausgeschaltet» wird als «Motor aus» angesagt.', 'Flight modes: names such as “Thermal off” or “No launch” no longer announce the opposite, they give the number. “Engine kill” is announced as “Motor off”.'),
    c('Fällt ein Zylinderfühler aus, sagt das Lua es jetzt an. Bisher kam nur ein Ton.', 'If a cylinder sensor fails, the Lua now announces it. Until now there was only a tone.', 'gas'),
  ],
}, {
  version: '0.5.8',
  resets: [],
  changed: [],
  fixed: [
    c('Flugphasen: «Motor ausgefahren» wird nicht mehr als «Motor aus» angesagt, und bei Namen wie «No flaps» oder «Klappen (aus)» kommt die Nummer statt des Gegenteils.', 'Flight modes: “Motor offen” is no longer announced as “Motor off”, and names such as “No flaps” or “Flaps (off)” give the number instead of the opposite.'),
  ],
}, {
  version: '0.5.7',
  resets: [],
  changed: [
    c('63 neue Ansagen für Flugphasen, zum Beispiel Butterfly, Landeanflug, Thermik links, Kunstflug, Schwebeflug und Motor aus. Das Lua erkennt sie am Namen der Flugphase; bisher sagte es dort «Flugphase» und die Nummer oder nur ein allgemeineres Wort wie «Thermik».', '63 new announcements for flight modes, for example butterfly, approach, thermal left, aerobatics, hover and motor off. The Lua recognises them by the name of the flight mode; until now it said “flight mode” and the number there, or only a more general word such as “thermal”.'),
    c('Genauere Namen gehen vor: «Startklappen» wird nicht mehr als «Start» angesagt, «Kreisel» nicht mehr als «Strecke».', 'More precise names take priority: “Landing flaps” is no longer announced as “Landing”.'),
  ],
  fixed: [],
}, {
  version: '0.5.6',
  resets: [],
  changed: [
    c('Beim Umschalten wird die Flugphase jetzt bei jeder Modellart angesagt, nicht mehr nur beim Wurfgleiter. Abschalten kannst du das im Widget-Menü bei «Flugphasen ansagen» oder am PC in der Ausrüstung.', 'The flight mode is now announced on switching for every model type, no longer only for DLG. You can turn this off in the widget menu at “Announce flight modes” or in the equipment on the PC.'),
  ],
  fixed: [],
}, {
  version: '0.5.5',
  resets: [],
  changed: [],
  fixed: [
    c('«Tank voll» bei Turbine 2 bis 4: Ein einzelner falscher Messwert löscht den Stand nicht mehr.', '“Tank full” for turbines 2 to 4: a single wrong reading no longer clears the mark.', 'jet'),
    c('Flugliste: Flüge aus Fassungen vor 0.4.1 mit ELRS oder Crossfire zeigten nach dem Update den Empfang in dBm um 20 zu gut. Schon umgestellte Listen bleiben, wie sie sind.', 'Flight list: flights from versions before 0.4.1 with ELRS or Crossfire showed the signal in dBm 20 too good after the update. Lists already converted stay as they are.'),
    c('Governor und Scharf kommen wieder, wenn ihre Sensoren gelöscht und neu angelegt wurden.', 'Governor and armed come back after their sensors were deleted and created again.', 'heli'),
    c('Eine Ansage, deren Datei einmal nicht lesbar war, wird später wieder gesprochen.', 'A voice message whose file could not be read once is spoken again later.'),
  ],
}, {
  version: '0.5.4',
  resets: [],
  changed: [
    c('Das Widget heisst auf der Funke neu «Lua Studio V2» statt «Lua Builder». Layouts, Einstellungen und Flüge bleiben, du musst nichts neu einsetzen. Im Menü steht «wie am PC» statt «wie im Builder».', 'On the radio the widget is now called “Lua Studio V2” instead of “Lua Builder”. Layouts, settings and flights stay, nothing has to be added again. The menu says “as on PC” instead of “as in Builder”.'),
  ],
  fixed: [],
}, {
  version: '0.5.3',
  resets: [],
  changed: [
    c('Verbraucht und Verbraucht %: Die Kachel zeigt den Wert des Reglers und zählt nach dem Ausstecken nichts mehr dazu. Auch der Alarm darauf rechnet so. Akku % zählt mit demselben Akku weiter.', 'Used and used %: the tile shows the value of the ESC and adds nothing after unplugging. The alarm on it works the same way. Battery % goes on with the same battery.'),
  ],
  fixed: [],
}, {
  version: '0.5.2',
  resets: [],
  changed: [
    c('Turbine Status: Kommen keine Daten mehr oder ist das Modell aus, bleibt der letzte Zustand grau stehen.', 'Turbine status: if no more data arrives or the model is off, the last state stays in grey.', 'jet'),
  ],
  fixed: [],
}, {
  version: '0.5.1',
  resets: [],
  changed: [
    c('Fällt im Betrieb ein einzelner Sensor aus, bleibt sein letzter Wert grau stehen, statt dass «--» erscheint. Der Empfang und berechnete Werte wie die Restzeit zeigen weiter «--».', 'If a single sensor fails during operation, its last value stays in grey instead of “--”. Reception and calculated values such as time left still show “--”.'),
  ],
  fixed: [
    c('Turbinen-Werte, die das Lua selbst liest, stehen nach «Sensoren suchen» nicht mehr bei den unbekannten Sensoren.', 'Turbine values the Lua reads itself are no longer listed as unknown sensors after “Find sensors”.', 'jet'),
  ],
}, {
  version: '0.5.0',
  resets: [],
  changed: [
    c('Rotorflight, Betaflight und openXsensor: Das Lua legt die Sensoren selbst an, die Ethos beim Suchen nicht findet, zum Beispiel Verbrauch, Zellenzahl und Profile. Dafür in der Ausrüstung dein Gerät wählen und das Layout neu laden.', 'Rotorflight, Betaflight and openXsensor: the Lua creates the sensors Ethos does not discover, for example used capacity, cell count and profiles. Choose your device in the equipment and load the layout again.', 'heli', 'electric', 'glider', 'gas'),
    c('Sensoren, die du am PC zuweist, übernimmt das Lua für dieses Modell. Änderst du einen später auf der Funke, gilt das.', 'Sensors you assign on the PC are taken over for this model. If you change one later on the radio, that applies.'),
    c('Nach «Sensoren suchen» hört das Lua 20 Sekunden mit und meldet Geräte, die Ethos nicht kennt. Lua Studio V2 zeigt ihre Nummern.', 'After “Find sensors” the Lua listens for 20 seconds and reports devices Ethos does not know. Lua Studio V2 shows their numbers.'),
  ],
  fixed: [
    c('Die Höhe vom RB-35 bleibt zugewiesen, auch wenn später ein GPS dazukommt.', 'The altitude from the RB-35 stays assigned even if a GPS is added later.'),
    c('Ein von Hand gewählter Turbinen-Sensor wird nicht mehr zusätzlich einem zweiten Wert zugeteilt.', 'A turbine sensor chosen by hand is no longer assigned to a second value as well.', 'jet'),
  ],
}, {
  version: '0.4.4',
  resets: [],
  changed: [
    c('Mehrere Alarme gleichzeitig: Akku, Kraftstoff, Empfang und Höhe kommen zuerst, danach Temperaturen, Strom und Drehzahl, zuletzt Zeiten und Distanz. Das gilt für Ansagen und Alarmleiste. Die Priorität stellst du je Wert um, in Lua Studio V2 bei den Alarmen oder im Widget-Menü.', 'Several alarms at once: battery, fuel, reception and altitude come first, then temperatures, current and RPM, and finally times and distance. This applies to callouts and the alarm bar. You can change the priority per value, in Lua Studio V2 under alarms or in the widget menu.'),
    c('Waren weniger als 30 mAh verbraucht, geht der Verbrauch mit demselben Akku nicht mehr auf 0, wenn das Lua Akkuspannung und Zellenzahl kennt. War der alte Akku noch fast voll, zählt es auch mit einem frischen weiter: dann «Auf 0» im Widget-Menü.', 'If less than 30 mAh were used, the consumption no longer goes to 0 with the same battery, provided the Lua knows battery voltage and cell count. If the old battery was still almost full, it also continues with a fresh one: then use “To 0” in the widget menu.'),
  ],
  fixed: [],
}, {
  version: '0.4.3',
  resets: [],
  changed: [
    c('Zwei gleiche Akkus parallel: Entspricht die eingetragene Zellenzahl einem einzelnen Akku, gilt die einfache Spannung statt der doppelten. Sind sie in Reihe, trage die Zellen beider Akkus zusammen ein.', 'Two equal batteries in parallel: if the entered cell count matches a single battery, the single voltage applies instead of the double one. If they are in series, enter the cells of both batteries together.'),
    c('Alarme «unter» für Drehzahl, Kopfdrehzahl und Speed gelten erst im Flug und nicht mehr endlos am Boden.', 'Alarms “below” for RPM, head speed and speed now apply only in flight and no longer endlessly on the ground.'),
  ],
  fixed: [
    c('Schaltest du die Funke im Gleiten kurz aus und wieder ein, bleiben Flugzeit und Wh erhalten.', 'If you switch the radio off and on again while gliding, flight time and Wh are kept.', 'electric'),
    c('Eine kurze Gaspause beim Start und ein einzelner falscher Höhenwert verfälschen Ausklinkhöhe und höchste Höhe nicht mehr.', 'A short throttle pause during launch and a single wrong altitude value no longer spoil the release height and the highest altitude.', 'glider'),
    c('Landungen werden auch bei zuckendem Vario und ohne Höhensensor (mit GPS) erkannt. Am Hang unter dem Start endet der Flug nicht mehr zu früh.', 'Landings are detected even with a twitching vario and without an altitude sensor (with GPS). On a slope below the launch point the flight no longer ends too early.', 'glider'),
    c('Nach einer Aussenlandung ohne Empfang zählt der Fussweg zum Modell nicht mehr als Flugzeit.', 'After an outlanding without reception, the walk to the model no longer counts as flight time.', 'glider'),
    c('Eine kurze Vario-Spitze am Boden zählt nicht mehr als Wurf, und ein Wurf während einer Empfangslücke wird mitgezählt.', 'A short vario peak on the ground no longer counts as a throw, and a throw during a reception gap is counted.', 'dlg'),
    c('Der Mittelwert (Ø) in der Flugliste gilt auch nach einem Neustart der Funke im Flug für den ganzen Flug.', 'The average (Ø) in the flight list covers the whole flight even after the radio restarts in flight.'),
    c('Zwei Widgets mit verschiedenen Layouts: Die Flugliste bekommt die Werte beider Layouts, und Warnungen mit verschiedenen Grenzen melden sich beide.', 'Two widgets with different layouts: the flight list gets the values of both layouts, and warnings with different limits both report.'),
    c('Kurze mAh-Ausreisser bleiben nicht mehr im Verbrauch, und bei LiFe und NiMH zeigt Akku % einen fast leeren Akku.', 'Short mAh spikes no longer stay in the consumption, and with LiFe and NiMH battery % shows a nearly empty battery.'),
    c('Zahlen in niedrigen Ringen werden nicht mehr abgeschnitten.', 'Numbers in low rings are no longer cut off.'),
    c('Segler mit FES und Turbine: Der ECU-Akku zeigt nicht mehr den Flugakku.', 'Glider with FES and turbine: the ECU battery no longer shows the flight battery.', 'jet'),
  ],
}, {
  version: '0.4.2',
  resets: [],
  changed: [
    c('Ist keine Zellenzahl eingetragen und sendet der Regler nur die Gesamtspannung, bestimmt das Lua die Zellenzahl jetzt selbst. Vorher blieben Akku % und Akkualarm aus.', 'If no cell count is entered and the ESC only sends the total voltage, the Lua now determines the cell count itself. Before, battery % and the battery alarm stayed off.'),
    c('Fällt im Flug nur ein einzelner wichtiger Sensor aus, zum Beispiel Spannung, Verbrauch, Kraftstoff oder ein Zylinderfühler, meldet sich die Funke. Vorher verschwand nur die Zahl.', 'If just one important sensor fails in flight, for example voltage, consumption, fuel or a cylinder probe, the radio reports it. Before, only the number disappeared.'),
    c('Warten, Tests und Fehlstarts der Turbine zählen nicht mehr als Flug.', 'Waiting, tests and failed starts of the turbine no longer count as a flight.', 'jet', 'heli'),
    c('Winde, Gummi und Schlepp zählen bis zum Ausklinken nicht mehr als Thermik.', 'Winch, bungee and tow no longer count as thermal until release.', 'glider'),
    c('Die Flugliste hat beim Verbrenner-Heli jetzt passende Spalten.', 'The flight list of a gas heli now has fitting columns.', 'heli', 'gas'),
  ],
  fixed: [
    c('ELRS: Akkuspannung «Rx Batt» und Verbindungsqualität «Rx Quality» werden gefunden. Ein Empfänger ohne Stromsensor löst keinen Daueralarm auf Akku % mehr aus.', 'ELRS: the battery voltage “Rx Batt” and the link quality “Rx Quality” are found. A receiver without a current sensor no longer causes a constant battery % alarm.'),
    c('Nach einer Empfangslücke melden sich der nächste Telemetrieausfall und fehlende Akku- oder Kraftstoffdaten wieder.', 'After a reception gap, the next telemetry loss and missing battery or fuel data are reported again.'),
    c('Zwei Akkus in Reihe: Der zweite Zellensensor wird auch zugewiesen, wenn er erst später erscheint, und die Zellendifferenz gilt für beide Akkus.', 'Two batteries in series: the second cell sensor is assigned even if it appears later, and the cell difference covers both batteries.'),
    c('Ein zweiter Empfänger am externen Modul zeigt seine eigenen Werte, nicht mehr die des ersten.', 'A second receiver on the external module shows its own values, no longer those of the first one.'),
    c('Fällt der zweite Empfängerakku auf 0 V, kommt der Alarm.', 'If the second receiver battery drops to 0 V, the alarm sounds.'),
    c('Einzelne falsche Messwerte verfälschen Verbrauch, Akku %, Tank und höchste Höhe nicht mehr dauerhaft.', 'Single wrong readings no longer spoil consumption, battery %, tank and highest altitude for good.'),
    c('Flugzeit, Wh und Flugliste bleiben richtig, wenn die Funke im Flug kurz aus und wieder an ist.', 'Flight time, Wh and flight list stay correct if the radio is briefly off and on again in flight.'),
    c('Nach dem Akkuwechsel gehören Höchstwerte und Spannung wieder zum richtigen Flug, und der Akkualarm meldet nicht mehr den alten Akku.', 'After a battery change, maximum values and voltage belong to the right flight again, and the battery alarm no longer reports the old battery.'),
    c('Kopfdrehzahl ist nach dem Einschalten sofort da, nicht erst nach 8 Sekunden.', 'Head speed is there right after power-on, not only after 8 seconds.', 'heli'),
    c('Fällt der Drehzahlsensor im Flug aus, laufen Flugzeit und Laufzeit weiter.', 'If the RPM sensor fails in flight, flight time and running time keep counting.', 'gas'),
    c('Kraftstoff in ml vom VSpeak-Converter wird nicht mehr als Prozent gelesen.', 'Fuel in ml from the VSpeak converter is no longer read as percent.', 'jet'),
    c('Ein einzelner falscher Statuscode der ECU beginnt keinen neuen Lauf und keinen neuen Flug mehr.', 'A single wrong ECU status code no longer starts a new run or a new flight.', 'jet', 'heli'),
    c('Am Hang unter dem Start bleibt der laufende Flug nach einer langen Empfangslücke erhalten.', 'On a slope below the launch point, the running flight is kept after a long reception gap.', 'glider'),
    c('Wurf, Wurfhöhe und Arbeitszeit: schneller Wiederwurf zählt, kurze Aussetzer der Höhe beenden den Flug nicht mehr, und bei 0:00 kommt der Alarm.', 'Throw, launch height and working time: a quick rethrow counts, short altitude dropouts no longer end the flight, and the alarm sounds at 0:00.', 'dlg'),
    c('Eine auf der Funke gestellte Warnung bleibt erhalten, wenn in Lua Studio V2 eine weitere dazukommt oder die Kachel einmal fehlt.', 'A warning set on the radio is kept if another one is added in Lua Studio V2 or the tile is missing for a while.'),
    c('Zwei Widgets im selben Modell zeigen nach einem Neustart denselben Verbrauch und gehen mit der Frage «Neuer Akku?» gleich um.', 'Two widgets in the same model show the same consumption after a restart and handle the question “New battery?” the same way.'),
  ],
}, {
  version: '0.4.1',
  resets: [
    c('Eigene RSSI-Grenzen aus Lua Studio V2 bei Empfängern mit dBm (ELRS, Crossfire) melden sich 20 dB später: 30 dB heisst jetzt −110 dBm statt −90 dBm. Gib sie bei den Alarmen mit Minus ein, zum Beispiel -90, und lade das Layout neu auf die Funke. Bei FrSky bleibt alles gleich.', 'Your own RSSI limits from Lua Studio V2 on receivers with dBm (ELRS, Crossfire) now warn 20 dB later: 30 dB now means −110 dBm instead of −90 dBm. Enter them in the alarms with a minus sign, for example -90, and load the layout onto the radio again. With FrSky nothing changes.'),
  ],
  changed: [
    c('Empfang in dBm (ELRS, Crossfire): Die Vorgabe 45 / 40 dB heisst jetzt −95 / −100 dBm statt −75 / −80 dBm und meldet sich nicht mehr zu früh.', 'Reception in dBm (ELRS, Crossfire): the default 45 / 40 dB now means −95 / −100 dBm instead of −75 / −80 dBm and no longer warns too early.'),
    c('Nach dem Flug oder dem Bart wiederholt sich der Alarm auf Flugzeit, Laufzeit und Thermik noch zweimal, dann ist er still.', 'After the flight or the thermal, the alarm for flight time, running time and thermal repeats two more times, then it is silent.'),
    c('Stellt die Turbine ab, meldet sich die Funke immer, auch ohne die Kachel «Turbine Status».', 'If the turbine shuts down, the radio always reports it, even without the “Turbine status” tile.', 'jet', 'heli'),
    c('Passt die Zellenzahl nicht zur gemessenen Spannung, steht bei Akku % jetzt «--» und in der Alarmleiste «Zellenzahl prüfen» statt 100 %.', 'If the cell count does not fit the measured voltage, battery % now shows “--” and the alarm bar says to check the cell count, instead of 100 %.'),
    c('Setzt du das Widget in ein Modell, zu dessen Namen es schon Einstellungen oder Flüge gibt, fragt die Funke: behalten oder neu beginnen.', 'If you add the widget to a model whose name already has settings or flights, the radio asks: keep them or start new.'),
    c('Zu lange Zahlen in kleinen Kacheln werden als «1.8k» oder «112k» gekürzt, nie mehr abgeschnitten.', 'Numbers too long for a small tile are shortened to “1.8k” or “112k”, never cut off.'),
    c('Eine falsche Zellenzahl oder Akkuart wird jetzt dreimal angesagt, und der Hinweis bleibt, bis die Angabe stimmt.', 'A wrong cell count or battery type is now announced three times, and the note stays until the setting is right.'),
    c('Fallen im Flug alle Akkudaten des Reglers aus, meldet sich die Funke mit «Akkudaten fehlen».', 'If all battery data of the ESC fails in flight, the radio reports “No battery data”.'),
    c('Im Widget-Menü steht beim Verbrenner neu «Tank» mit dem Knopf «Tank voll», auch ohne die Kachel dafür.', 'For gas engines the widget menu has the new row “Tank” with the button “Tank full”, even without the tile for it.', 'gas'),
    c('Fällt der Kraftstoffsensor bei laufendem Motor aus, meldet sich die Funke. Vorher blieb die Tankanzeige still stehen.', 'If the fuel sensor fails while the engine is running, the radio reports it. Before, the tank display just stood still.', 'gas'),
  ],
  fixed: [
    c('Zwei Widgets im selben Modell melden dieselbe Warnung nur noch einmal.', 'Two widgets in the same model now report the same warning only once.'),
    c('Mit Drehzahlsensor oder Schalter «Motor aus» warnt der Kraftstoffdruck nur noch bei laufendem Motor.', 'With an RPM sensor or an “engine off” switch, fuel pressure now warns only while the engine is running.', 'gas'),
    c('Warnungen, deren Grenzen im Widget-Menü über Kreuz gestellt sind, melden sich jetzt alle.', 'Warnings whose limits were set crosswise in the widget menu now all report.'),
    c('Kraftstoffdruck, Empfängerakku, dritter Akku und zweiter Empfänger haben jetzt ihre eigene Ansage.', 'Fuel pressure, receiver battery, third battery and second receiver now have their own announcement.'),
    c('Misst ein zweiter Zellensensor den Empfängerakku, zählt er nicht mehr zum Antriebsakku. Akku % war so bei leerem Akku zu hoch.', 'If a second cell sensor measures the receiver battery, it no longer counts towards the flight battery. Battery % was too high with an empty battery.'),
    c('Akku % erkennt einen teilgeladenen neuen Akku zuverlässiger, auch nach einer Pause mit ausgeschalteter Funke.', 'Battery % detects a partly charged new battery more reliably, also after a break with the radio switched off.'),
    c('Im Widget-Menü gestellte RSSI-Grenzen in dBm (ELRS, Crossfire) gelten nach dem Update unverändert.', 'RSSI limits in dBm (ELRS, Crossfire) set in the widget menu stay the same after the update.'),
    c('Ist die Speicherkarte beim Einschalten kurz nicht lesbar, gehen keine Einstellungen mehr verloren.', 'If the memory card cannot be read for a moment at power-on, no settings are lost any more.'),
    c('Wählst du die Kopfdrehzahl von Hand auf denselben Sensor wie die Drehzahl, behält die Drehzahl ihren Sensor.', 'If you set the head speed by hand to the same sensor as the RPM, the RPM keeps its sensor.', 'heli'),
    c('Ausklinkhöhe mit Schleppkupplung, aber ohne gewählten Schalter: Das Lua erkennt das Ausklinken jetzt selbst.', 'Release height with tow release but no switch chosen: the Lua now detects the release itself.', 'glider'),
    c('Nach der Taste PAGE bleibt kein Auswahlrahmen mehr stehen, der auf Seite 1 einen Knopf auslösen konnte.', 'After the PAGE key no selection frame remains that could trigger a button on page 1.'),
    c('Die Flugphase in der Kopfleiste zeigt auch lange Namen wie «Standard-Flugphase» statt «--».', 'The flight mode in the header also shows long names such as “Default flight mode” instead of “--”.'),
    c('Farben auf der Funke stimmen wieder: Einzelne Werte erschienen in der Farbe eines anderen.', 'Colors on the radio are right again: single values appeared in the color of another one.'),
    c('Mit einem Zellensensor am zweiten Akku gilt die gemessene Zellenzahl. Eine falsche Angabe zeigte immer 100 %.', 'With a cell sensor on the second battery, the measured cell count applies. A wrong setting always showed 100 %.', 'electric'),
    c('Fällt beim Verbrenner auch der Drehzahlsensor aus, bleiben die Meldungen zu Kraftstoffdruck und Kraftstoffsensor aktiv.', 'If the RPM sensor of a gas engine fails too, the reports for fuel pressure and fuel sensor stay active.', 'gas'),
    c('Beim Verbrenner mit Durchflusssensor fehlt der Verbrauch während einer Empfangslücke nicht mehr.', 'With a flow sensor, consumption during a reception gap is no longer missing.', 'gas'),
    c('Mit 2,4 GHz und 900 MHz wird der zweite Empfang auch gefunden, wenn er erst später erscheint.', 'With 2.4 GHz and 900 MHz, the second reception is found even if it appears later.'),
    c('Ein Verbrauchssensor in Ah wird nicht mehr als Akku % gelesen.', 'A consumption sensor in Ah is no longer read as battery %.'),
    c('Ein von Hand gewählter Sensor bleibt gewählt, auch wenn du in Ethos alle Sensoren löschst und neu suchst.', 'A sensor chosen by hand stays chosen, even if you delete all sensors in Ethos and discover them again.'),
    c('In der Flugliste ändert sich ein beendeter Flug beim nächsten Start nicht mehr.', 'A finished flight in the flight list no longer changes at the next launch.', 'glider'),
    c('Der grösste Thermikgewinn zählt den Hochstart oder Schlepp nicht mehr mit.', 'The best thermal gain no longer includes the launch or tow.', 'glider'),
    c('Nach einem Start ohne GPS-Empfang kommt der Startpunkt für den nächsten Flug wieder von selbst.', 'After a launch without GPS reception, the start point for the next flight is set by itself again.'),
    c('Steht der Motor, zeigt die Kopfleiste «AUS» wie die Kachel, nicht mehr «KEINE DATEN».', 'With the engine stopped, the header shows “OFF” like the tile, no longer “NO DATA”.', 'gas'),
    c('Nach dem Löschen eines Flugs mit dem Drehrad steht der Rahmen nicht mehr auf einem falschen Knopf.', 'After deleting a flight with the rotary encoder, the frame no longer sits on the wrong button.'),
    c('Verschiebst du ein Modell in Ethos in einen anderen Ordner oder klonst du es, bleiben die Einstellungen erhalten. Beim Verschieben bleibt auch die Flugliste.', 'If you move a model to another folder in Ethos or clone it, the settings are kept. When moving, the flight list is kept too.'),
    c('Ein Akku mit etwas zu hoher Sensorspannung löst «Zellenzahl prüfen» nicht mehr aus, und nach dem Umstecken auf den richtigen Akku verschwindet der Hinweis.', 'A battery whose sensor reads slightly too high no longer triggers the cell count note, and the note disappears once the right battery is connected.'),
    c('Auf kleinen Displays zeigt das Widget-Menü bei den Alarmen wieder Nummer und Zeichen.', 'On small displays the widget menu shows the number and sign of the alarms again.'),
  ],
}, {
  version: '0.4.0', resets: [],
  changed: [
    c('Wird Akku % aus der Spannung gerechnet, folgt der Wert ihr jetzt laufend: Bei Vollgas sinkt er, danach steigt er wieder.', 'If battery % is calculated from the voltage, the value now follows it all the time: it drops at full throttle and rises again afterwards.'),
    c('Warnungen für Akku % und Akkuspannung kommen erst, wenn der Wert 10 Sekunden schlecht bleibt, statt nach 1 Sekunde. Es gilt, sobald du dein Layout neu lädst. Die Zeit änderst du bei den Alarmen.', 'Warnings for battery % and battery voltage come only if the value stays bad for 10 seconds instead of 1 second. It applies as soon as you load your layout again. You can change the time in the alarms.'),
    c('Im Widget-Menü steht neu «Akku % aus»: automatisch, Sensor, Verbrauch (mAh) oder Zellenspannung.', 'The widget menu has the new row “Battery % from”: automatic, sensor, used mAh or cell voltage.'),
    c('Im Widget-Menü steht neu «Alarme»: Dort siehst und änderst du die Grenzen direkt auf der Funke, schaltest einzelne Warnungen ab, wählst Ton, Ansage und Vibration und stellst die Verzögerung ein.', 'The widget menu has the new group “Alarms”: there you see and change the limits directly on the radio, switch off single warnings, choose sound, speech and vibration and set the delay.'),
    c('Im Widget-Menü stehen neu Akkuart und Zellenzahl für Akku 2. Die Zeilen erscheinen, sobald du dein Layout neu auf die Funke lädst.', 'The widget menu has new rows for type and cell count of battery 2. They appear as soon as you load your layout onto the radio again.', 'electric'),
    c('Im Widget-Menü stehen neu Art und Zellen des ECU-Akkus. Die Zeilen erscheinen, sobald du dein Layout neu auf die Funke lädst.', 'The widget menu has new rows for type and cells of the ECU battery. They appear as soon as you load your layout onto the radio again.', 'jet'),
    c('Im Widget-Menü stehen neu Empfängerakku und BEC-Spannung. Die Zeilen erscheinen, sobald du dein Layout neu auf die Funke lädst.', 'The widget menu has new rows for the receiver battery and the BEC voltage. They appear as soon as you load your layout onto the radio again.', 'glider'),
    c('Im Widget-Menü stehen neu Aufgabe und «Flugphasen ansagen». Die Zeilen erscheinen, sobald du dein Layout neu auf die Funke lädst.', 'The widget menu has the new rows “Task” and “Announce flight modes”. They appear as soon as you load your layout onto the radio again.', 'dlg'),
    c('«Motor aus bei» und die anderen Schalterzeilen verlangen jetzt eine Stellung, zum Beispiel SF↑. War nur der Schalter gewählt, gilt wie bisher die untere Stellung (bei umgekehrtem Schalter die obere) und steht jetzt da: bitte kontrollieren. Kanäle und Drehgeber, die dort gewählt waren, bleiben.', '“Motor off at” and the other switch rows now ask for a position, for example SF↑. If only the switch was chosen, the lower position still applies (the upper one for a reversed switch) and is now shown: please check. Channels and pots chosen there stay.'),
    c('Schaltest du das Modell aus, bleiben die letzten Werte grau stehen. Empfang und Zustände wie Motor oder Turbine zeigen den alten Stand nicht.', 'When you switch the model off, the last values stay in grey. Reception and states such as motor or turbine do not show the old state.'),
    c('Das Lua notiert die Namen der Flugphasen, damit Lua Studio V2 sie übernehmen kann.', 'The Lua notes the names of the flight modes so that Lua Studio V2 can take them over.'),
  ],
  fixed: [
    c('Akku % ohne eigenen Sensor blieb manchmal auf einem viel zu tiefen Wert stehen, zum Beispiel 18 % bei vollem Akku.', 'Battery % without its own sensor sometimes got stuck at a value far too low, for example 18 % with a full battery.'),
    c('Mit Stromsensor, aber ohne mAh, blieb Akku % im Flug auf dem Anfangswert stehen.', 'With a current sensor but no mAh, battery % stayed at its starting value in flight.'),
    c('Bleibt der mAh-Sensor im Flug stehen, zählt Akku % mit dem Stromsensor weiter, falls einer zugewiesen ist.', 'If the mAh sensor stops in flight, battery % keeps counting with the current sensor, if one is assigned.'),
    c('Bremst Ethos das Lua beim Speichern aus, geht kein Flug aus der Liste verloren.', 'If Ethos pauses the Lua while saving, no flight is lost from the list.'),
  ],
}, {
  version: '0.3.0', resets: [],
  changed: [
    c('Eine Landung höher als der Start gilt jetzt als Landung. Es können also mehr Flüge gezählt werden als bisher.', 'A landing higher than the start now counts as a landing. More flights may be counted than before.', 'glider', 'dlg'),
    c('Ob der Akku neu ist, erkennt das Lua jetzt an der Spannung. Steckst du denselben Akku wieder ein, läuft der Verbrauch weiter, auch wenn die Funke aus war. Ist es nicht klar, fragt die Funke am Boden «Neuer Akku?».', 'The Lua now detects a new battery by its voltage. If you plug the same battery in again, the consumption goes on, even if the radio was off. If it is not clear, the radio asks “New battery?” on the ground.'),
    c('Flüge zählen auch, wenn keine Kachel Turbinenwerte zeigt.', 'Flights are counted even if no tile shows turbine values.', 'jet'),
    c('Bei einer neuen Sensorsuche gilt die Kopfdrehzahl vor der Drehzahl des Reglers. Deine heutige Zuweisung bleibt. Zeigt sie die Drehzahl des Reglers, stelle sie im Widget-Menü um.', 'In a new sensor search the head speed comes before the speed of the ESC. Your present assignment stays. If it shows the speed of the ESC, change it in the widget menu.', 'heli'),
    c('Tippen auf oder knapp neben einen Knopf und in die Flugliste öffnet das Menü von Ethos nicht mehr. Dafür eine andere Kachel antippen.', 'Tapping on or just beside a button and in the flight list no longer opens the Ethos menu. Tap another tile for that.'),
    c('Der Mittelwert (Ø) zählt nur den Flug, nicht mehr die Zeit am Boden davor und danach. Er fällt dadurch meist höher aus.', 'The average (avg) counts only the flight, no longer the time on the ground before and after. It is therefore usually higher.'),
    c('Bei zwei oder mehr Turbinen zeigen Kraftstoff % und ml die Turbine mit dem kleinsten Rest.', 'With two or more turbines, fuel % and ml show the turbine with the smallest remainder.', 'jet'),
    c('Ein neuer Alarm wird vor den Wiederholungen der anderen angesagt.', 'A new alarm is announced before the repetitions of the others.'),
    c('«Tank voll» gilt für jede Turbine einzeln.', '“Tank full” applies to each turbine separately.', 'jet'),
    c('Die Höhe vom GPS zeigt vor dem ersten Fix «--» statt 0.', 'The altitude from GPS shows “--” instead of 0 before the first fix.'),
    c('Kommt die Höhe vom GPS, beginnt ein Flug ohne Motor und ohne Geschwindigkeit erst ab 20 m statt 10 m über dem Boden. Das Schwanken des GPS zählt so nicht mehr als Start.', 'If the altitude comes from GPS, a flight without motor and speed starts at 20 m instead of 10 m above the ground. GPS drift no longer counts as a launch.', 'glider'),
    c('In sehr kleinen Kacheln fallen Texte weg, die sich vorher überdeckt haben, zum Beispiel Einheiten, Min/Max/Ø oder die Temperaturen der einzelnen Zylinder. Zieh die Kachel grösser, dann stehen sie wieder da.', 'In very small tiles, texts that used to overlap are left out, for example units, min/max/avg or the temperatures of the single cylinders. Make the tile larger and they are back.'),
    c('Neu meldet das Lua, wenn die Telemetrie im Flug abreisst oder die ECU verstummt. Es gilt, sobald du dein Layout neu auf die Funke lädst.', 'New: the Lua reports when telemetry drops out in flight or the ECU goes silent. It applies as soon as you load your layout onto the radio again.'),
    c('Läuft der Empfänger über einen BEC, rechnet Empfängerakku % mit dem Akku davor. Dafür in der Ausrüstung «eigenen Akku mit BEC» wählen und das Layout neu laden.', 'If the receiver runs on a BEC, receiver battery % uses the battery before it. Choose “own battery with BEC” in the equipment and load the layout again.', 'glider'),
    c('Im Widget-Menü steht neu «Aufzeichnung bei». Bleibt die Zeile leer, erkennt das Lua den Flug wie bisher selbst.', 'The widget menu has the new row “Record at”. If it stays empty, the Lua detects the flight by itself as before.'),
  ],
  fixed: [
    c('Akku % zählt über mehrere Flüge mit demselben Akku richtig.', 'Battery % counts correctly over several flights with the same battery.'),
    c('Volle Seiten mit vielen Kurven werden nicht mehr abgebrochen.', 'Full pages with many curves are no longer cut off.'),
    c('Klemmt die Karte oder fällt der Strom beim Speichern aus, bleiben die schon gespeicherten Sensoren und Flüge erhalten.', 'If the card stalls or the power fails while saving, the sensors and flights already saved are kept.'),
    c('Dreht der Anlasser die Turbine nach dem Lauf zum Abkühlen, zählt das nicht mehr als neuer Start.', 'If the starter turns the turbine after the run to cool it down, this no longer counts as a new start.', 'jet'),
    c('Startet der Regler im Flug neu, zählen mAh und Akku % weiter. Ein halb leerer Akku steht nicht mehr als voll da.', 'If the ESC restarts in flight, mAh and battery % keep counting. A half-empty battery is no longer shown as full.'),
    c('Nach einem Neustart der Funke im Flug fehlt beim Kraftstoff kein Verbrauch mehr.', 'After a restart of the radio in flight, no fuel consumption is missing any more.', 'gas'),
    c('Nach einem Neustart der Funke im Flug gehen Min und Max weiter, wenn der Wert in der Flugliste steht.', 'After a restart of the radio in flight, min and max continue if the value is in the flight list.'),
    c('Der Temperaturunterschied der Zylinder braucht nur noch zwei beliebige Fühler.', 'The temperature difference of the cylinders only needs any two sensors.', 'gas'),
    c('Weitere Einheiten werden umgerechnet, zum Beispiel Ah, PSI, kPa, cm und mA.', 'More units are converted, for example Ah, PSI, kPa, cm and mA.'),
    c('Sensoren, die erst später dazukommen, werden gefunden.', 'Sensors that appear later are found.'),
    c('Wird ein Modell geklont und danach das Original in einen anderen Ordner verschoben, behalten beide ihre Einstellungen.', 'If a model is cloned and the original is then moved to another folder, both keep their settings.'),
  ],
}]
const parts = (v: string): readonly number[] => v.split('.').map(Number)
/** > 0: a ist neuer als b */
export function compareVersions(a: string, b: string): number { const x = parts(a), y = parts(b); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] ?? 0) - (y[i] ?? 0); if (d) return d } return 0 }
/** Alles, was seit der Fassung `from` anders ist; `models` null: Modellarten unbekannt, dann zählt alles, ebenso bei «Alles frei» */
export function luaChanges(from: string, to: string, models: readonly ModelType[] | null): Omit<LuaVersion, 'version'> {
  const list = LUA_VERSIONS.filter((v) => compareVersions(v.version, from) > 0 && compareVersions(v.version, to) <= 0)
  const all = (k: 'resets' | 'changed' | 'fixed') => list.flatMap((v) => v[k]).filter((x) => !models || models.includes('free') || !x.models || x.models.some((m) => models.includes(m)))
  return { resets: all('resets'), changed: all('changed'), fixed: all('fixed') }
}
