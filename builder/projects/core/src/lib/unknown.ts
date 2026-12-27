import type { LocalText } from './types'

/** Sensor, den Ethos nicht kennt: vom Lua nach «Sensoren suchen» mitgehört (lauschen.lua) */
export interface UnknownSensor { readonly appId: number; readonly physId: number; readonly count: number; readonly value: number }
/** Unter diesem Pfad liefern Laufwerk und serielle Verbindung die Notizen neben den Modelldateien */
export const UNKNOWN_FILE = /^luabuild\/wahl\/fremd_([A-Za-z0-9_-]{1,120})\.txt$/
export function readUnknown(d: Uint8Array): readonly UnknownSensor[] {
  const t = Array.from(d.subarray(0, 8000), (b) => String.fromCharCode(b)).join(''); if (!t.startsWith('# 1\n') || !t.trimEnd().endsWith('\nende=1')) return []
  return [...t.matchAll(/^(\d{1,5}):(\d{1,2}):(\d{1,7}):(-?\d{1,10})$/gm)].map((m) => ({ appId: +m[1], physId: +m[2], count: +m[3], value: +m[4] }))
}
/** Bekannte Bedeutungen aus der Sensor-Datenbank (ethos-sensor-ids, Stand 20.11.2026). Dieselbe Nummer heisst je Gerät etwas anderes. */
const NAMES: readonly (readonly [device: string, from: number, to: number, de: string, en: string])[] = [
  ['Rotorflight', 0x5250, 0x5250, 'Verbraucht mAh', 'Used mAh'], ['Rotorflight', 0x5260, 0x5260, 'Zellenzahl', 'Cell count'], ['Rotorflight', 0x5130, 0x5130, 'PID-Profil', 'PID profile'], ['Rotorflight', 0x5131, 0x5131, 'Raten-Profil', 'Rate profile'],
  ['Rotorflight', 0x5122, 0x5122, 'Scharf', 'Armed'], ['Rotorflight', 0x5125, 0x5125, 'Governor', 'Governor'], ['Rotorflight', 0x5121, 0x5121, 'Flugmodus', 'Flight mode'], ['Rotorflight', 0x5210, 0x5210, 'Kurs', 'Heading'],
  ['Betaflight', 0x5250, 0x5250, 'Verbraucht mAh', 'Used mAh'], ['Betaflight', 0x5230, 0x5230, 'Nickwinkel', 'Pitch angle'], ['Betaflight', 0x5240, 0x5240, 'Rollwinkel', 'Roll angle'],
  ['openXsensor', 0x5123, 0x5123, 'Verbraucht mAh', 'Used mAh'], ['openXsensor', 0x5100, 0x5100, 'Satelliten', 'Satellites'], ['openXsensor', 0x5120, 0x5121, 'Nick- und Rollwinkel', 'Pitch and roll angle'], ['openXsensor', 0x5102, 0x5104, 'Richtung und Distanz', 'Direction and distance'],
  ['Betaflight', 0x0420, 0x0420, 'Distanz zum Startpunkt', 'Distance to home'], ['INAV', 0x0420, 0x0420, 'Distanz zum Startpunkt', 'Distance to home'], ['SportECU', 0x0a10, 0x0a10, 'Restkraftstoff ml', 'Fuel left ml'],
  ['ArduPilot', 0x5000, 0x500d, 'Passthrough', 'Passthrough'], ['JetCat', 0x5000, 0x5010, 'Turbine', 'Turbine'], ['Xicoy', 0x4400, 0x4406, 'Turbine', 'Turbine'],
  ['Kontronik', 0x5100, 0x5160, 'Reglerwert', 'ESC value'], ['SM-Modellbau', 0x5200, 0x5270, 'UniSens-E / GPS-Logger', 'UniSens-E / GPS-Logger'], ['FrSky SBEC', 0x1060, 0x1060, 'Eingangsspannung', 'Input voltage'], ['FrSky Xact', 0x6800, 0x680f, 'Servo', 'Servo'],
]
/** Geräte, zu denen diese Nummer passt, je mit der Bedeutung */
export function unknownMeanings(appId: number): readonly { readonly device: string; readonly text: LocalText }[] { return NAMES.filter(([, from, to]) => appId >= from && appId <= to).map(([device, , , de, en]) => ({ device, text: { de, en } })) }
