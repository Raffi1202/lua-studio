// Automatisch erzeugt mit «npm run daten» (tools/katalog-erzeugen.mjs). Nicht von Hand ändern.
import type { EquipmentQuestion, ModelType, PageTemplate, ValueDef } from './types'

export const VALUES: readonly ValueDef[] = [
 {
  "id": "batteryPct",
  "name": {
   "de": "Akku %",
   "en": "Battery %"
  },
  "unit": "%",
  "decimals": 0,
  "sample": 64,
  "models": [
   "electric",
   "heli",
   "glider"
  ],
  "receiver": false,
  "ranges": {
   "electric": [
    0,
    100
   ],
   "heli": [
    0,
    100
   ],
   "glider": [
    0,
    100
   ]
  },
  "limits": {
   "electric": {
    "below": true,
    "warn": 30,
    "alarm": 20,
    "vibration": false
   },
   "heli": {
    "below": true,
    "warn": 35,
    "alarm": 25,
    "vibration": true
   },
   "glider": {
    "below": true,
    "warn": 30,
    "alarm": 20,
    "vibration": true
   }
  },
  "legacy": {
   "electric": "akku_proz",
   "heli": "akku_proz",
   "glider": "antrieb_proz"
  }
 },
 {
  "id": "battery2Pct",
  "name": {
   "de": "Akku 2 %",
   "en": "Battery 2 %"
  },
  "unit": "%",
  "decimals": 0,
  "sample": 61,
  "models": [
   "electric"
  ],
  "receiver": false,
  "ranges": {
   "electric": [
    0,
    100
   ]
  },
  "limits": {},
  "legacy": {
   "electric": "akku2_proz"
  }
 },
 {
  "id": "cellVoltage",
  "name": {
   "de": "Zelle",
   "en": "Cell"
  },
  "unit": "V",
  "decimals": 2,
  "sample": 3.78,
  "models": [
   "electric",
   "heli",
   "glider",
   "gas"
  ],
  "receiver": false,
  "ranges": {
   "electric": [
    3.3,
    4.2
   ],
   "heli": [
    3.3,
    4.2
   ],
   "glider": [
    3,
    4.3
   ],
   "gas": [
    3,
    4.2
   ]
  },
  "limits": {
   "electric": {
    "below": true,
    "warn": 3.5,
    "alarm": 3.3,
    "vibration": false
   },
   "heli": {
    "below": true,
    "warn": 3.6,
    "alarm": 3.5,
    "vibration": true
   },
   "glider": {
    "below": true,
    "warn": 3.1,
    "alarm": 2.9,
    "vibration": true
   },
   "gas": {
    "below": true,
    "warn": 3.5,
    "alarm": 3.3,
    "vibration": true
   }
  },
  "legacy": {
   "electric": "zelle",
   "heli": "zelle",
   "glider": "akku1_zelle",
   "gas_ecu": "akku1_zelle",
   "gas_carb": "akku1_zelle"
  }
 },
 {
  "id": "cell2Voltage",
  "name": {
   "de": "Zelle Akku 2",
   "en": "Cell battery 2"
  },
  "unit": "V",
  "decimals": 2,
  "sample": 3.8,
  "models": [
   "electric",
   "glider",
   "gas"
  ],
  "receiver": false,
  "ranges": {
   "electric": [
    3,
    4.2
   ],
   "glider": [
    3,
    4.3
   ],
   "gas": [
    3,
    4.2
   ]
  },
  "limits": {
   "glider": {
    "below": true,
    "warn": 3.5,
    "alarm": 3.3,
    "vibration": true
   },
   "gas": {
    "below": true,
    "warn": 3.5,
    "alarm": 3.3,
    "vibration": true
   }
  },
  "legacy": {
   "electric": "zelle_2",
   "glider": "akku2_zelle",
   "gas_ecu": "akku2_zelle",
   "gas_carb": "akku2_zelle"
  }
 },
 {
  "id": "cell3Voltage",
  "name": {
   "de": "Akku 3 Zelle",
   "en": "Battery 3 cell"
  },
  "unit": "V",
  "decimals": 2,
  "sample": 3.82,
  "models": [
   "glider",
   "gas"
  ],
  "receiver": false,
  "ranges": {
   "glider": [
    3,
    4.3
   ],
   "gas": [
    3,
    4.2
   ]
  },
  "limits": {
   "glider": {
    "below": true,
    "warn": 3.5,
    "alarm": 3.3,
    "vibration": true
   },
   "gas": {
    "below": true,
    "warn": 3.5,
    "alarm": 3.3,
    "vibration": true
   }
  },
  "legacy": {
   "glider": "akku3_zelle",
   "gas_ecu": "akku3_zelle",
   "gas_carb": "akku3_zelle"
  }
 },
 {
  "id": "cellDifference",
  "name": {
   "de": "Zellendifferenz",
   "en": "Cell difference"
  },
  "unit": "V",
  "decimals": 2,
  "sample": 0.02,
  "models": [
   "electric",
   "gas"
  ],
  "receiver": false,
  "ranges": {
   "electric": [
    0,
    0.5
   ],
   "gas": [
    0,
    0.5
   ]
  },
  "limits": {
   "electric": {
    "below": false,
    "warn": 0.1,
    "alarm": 0.2,
    "vibration": false
   },
   "gas": {
    "below": false,
    "warn": 0.15,
    "alarm": null,
    "vibration": true
   }
  },
  "legacy": {
   "electric": "zelle_diff",
   "gas_ecu": "akku_diff",
   "gas_carb": "akku_diff"
  }
 },
 {
  "id": "packVoltage",
  "name": {
   "de": "Gesamtspannung",
   "en": "Pack voltage"
  },
  "unit": "V",
  "decimals": 1,
  "sample": 22.7,
  "models": [
   "electric",
   "heli",
   "glider",
   "gas"
  ],
  "receiver": false,
  "ranges": {
   "electric": [
    0,
    60
   ],
   "heli": [
    0,
    60
   ],
   "glider": [
    0,
    30
   ],
   "gas": [
    0,
    30
   ]
  },
  "limits": {},
  "legacy": {
   "electric": "spannung",
   "heli": "spannung",
   "glider": "antrieb_u",
   "gas_ecu": "akku1_v",
   "gas_carb": "akku1_v"
  },
  "variants": {
   "gas": {
    "decimals": 2
   }
  }
 },
 {
  "id": "pack2Voltage",
  "name": {
   "de": "Spannung Akku 2",
   "en": "Voltage battery 2"
  },
  "unit": "V",
  "decimals": 1,
  "sample": 22.8,
  "models": [
   "electric",
   "gas"
  ],
  "receiver": false,
  "ranges": {
   "electric": [
    0,
    60
   ],
   "gas": [
    0,
    30
   ]
  },
  "limits": {},
  "legacy": {
   "electric": "spannung_2",
   "gas_ecu": "akku2_v",
   "gas_carb": "akku2_v"
  },
  "variants": {
   "gas": {
    "decimals": 2
   }
  }
 },
 {
  "id": "pack3Voltage",
  "name": {
   "de": "Akku 3 Spannung",
   "en": "Battery 3 voltage"
  },
  "unit": "V",
  "decimals": 2,
  "sample": 7.8,
  "models": [
   "gas"
  ],
  "receiver": false,
  "ranges": {
   "gas": [
    0,
    30
   ]
  },
  "limits": {},
  "legacy": {
   "gas_ecu": "akku3_v",
   "gas_carb": "akku3_v"
  }
 },
 {
  "id": "current",
  "name": {
   "de": "Strom",
   "en": "Current"
  },
  "unit": "A",
  "decimals": 0,
  "sample": 39,
  "models": [
   "electric",
   "heli",
   "glider"
  ],
  "receiver": false,
  "ranges": {
   "electric": [
    0,
    120
   ],
   "heli": [
    0,
    250
   ],
   "glider": [
    0,
    100
   ]
  },
  "limits": {
   "electric": {
    "below": false,
    "warn": 80,
    "alarm": 100,
    "vibration": false
   }
  },
  "legacy": {
   "electric": "strom",
   "heli": "strom",
   "glider": "strom"
  },
  "variants": {
   "glider": {
    "decimals": 1
   }
  }
 },
 {
  "id": "power",
  "name": {
   "de": "Leistung",
   "en": "Power"
  },
  "unit": "W",
  "decimals": 0,
  "sample": 870,
  "models": [
   "electric",
   "heli"
  ],
  "receiver": false,
  "ranges": {
   "electric": [
    0,
    3000
   ],
   "heli": [
    0,
    5000
   ]
  },
  "limits": {},
  "legacy": {
   "electric": "leistung",
   "heli": "leistung"
  }
 },
 {
  "id": "energy",
  "name": {
   "de": "Energie",
   "en": "Energy"
  },
  "unit": "Wh",
  "decimals": 1,
  "sample": 31.2,
  "models": [
   "electric"
  ],
  "receiver": false,
  "ranges": {
   "electric": [
    0,
    100
   ]
  },
  "limits": {},
  "legacy": {
   "electric": "energie"
  }
 },
 {
  "id": "usedMah",
  "name": {
   "de": "Verbraucht",
   "en": "Used"
  },
  "unit": "mAh",
  "decimals": 0,
  "sample": 1840,
  "models": [
   "electric",
   "heli",
   "glider"
  ],
  "receiver": false,
  "ranges": {
   "electric": [
    0,
    5000
   ],
   "heli": [
    0,
    5000
   ],
   "glider": [
    0,
    5000
   ]
  },
  "limits": {
   "heli": {
    "below": false,
    "warn": null,
    "alarm": null,
    "vibration": true
   }
  },
  "legacy": {
   "electric": "verbraucht",
   "heli": "verbraucht",
   "glider": "verbrauch"
  }
 },
 {
  "id": "usedPct",
  "name": {
   "de": "Verbraucht %",
   "en": "Used %"
  },
  "unit": "%",
  "decimals": 0,
  "sample": 36,
  "models": [
   "electric"
  ],
  "receiver": false,
  "ranges": {
   "electric": [
    0,
    100
   ]
  },
  "limits": {
   "electric": {
    "below": false,
    "warn": 70,
    "alarm": 80,
    "vibration": false
   }
  },
  "legacy": {
   "electric": "verbraucht_proz"
  }
 },
 {
  "id": "rpm",
  "name": {
   "de": "Drehzahl",
   "en": "RPM"
  },
  "unit": "U/min",
  "decimals": 0,
  "sample": 7850,
  "models": [
   "electric",
   "heli",
   "gas"
  ],
  "receiver": false,
  "ranges": {
   "electric": [
    0,
    12000
   ],
   "heli": [
    0,
    2400
   ],
   "gas": [
    0,
    10000
   ]
  },
  "limits": {
   "gas": {
    "below": false,
    "warn": null,
    "alarm": null,
    "vibration": true
   }
  },
  "legacy": {
   "electric": "drehzahl",
   "heli": "drehzahl",
   "gas_ecu": "rpm",
   "gas_carb": "rpm"
  }
 },
 {
  "id": "escTemp",
  "name": {
   "de": "Reglertemp.",
   "en": "ESC temp."
  },
  "unit": "°C",
  "decimals": 0,
  "sample": 46,
  "models": [
   "electric",
   "heli"
  ],
  "receiver": false,
  "ranges": {
   "electric": [
    0,
    100
   ],
   "heli": [
    0,
    100
   ]
  },
  "limits": {
   "electric": {
    "below": false,
    "warn": 70,
    "alarm": 85,
    "vibration": false
   },
   "heli": {
    "below": false,
    "warn": 70,
    "alarm": 80,
    "vibration": true
   }
  },
  "legacy": {
   "electric": "reglertemp",
   "heli": "reglertemp"
  }
 },
 {
  "id": "altitude",
  "name": {
   "de": "Höhe",
   "en": "Altitude"
  },
  "unit": "m",
  "decimals": 0,
  "sample": 86,
  "models": [
   "electric",
   "jet",
   "glider",
   "dlg",
   "gas"
  ],
  "receiver": false,
  "ranges": {
   "electric": [
    0,
    200
   ],
   "jet": [
    0,
    2000
   ],
   "glider": [
    0,
    500
   ],
   "dlg": [
    0,
    500
   ],
   "gas": [
    0,
    1000
   ]
  },
  "limits": {
   "electric": {
    "below": false,
    "warn": 110,
    "alarm": 120,
    "vibration": false
   },
   "jet": {
    "below": false,
    "warn": 110,
    "alarm": 120,
    "vibration": false
   },
   "glider": {
    "below": false,
    "warn": null,
    "alarm": null,
    "vibration": true
   },
   "dlg": {
    "below": false,
    "warn": null,
    "alarm": null,
    "vibration": true
   }
  },
  "legacy": {
   "electric": "hoehe",
   "jet": "hoehe",
   "glider": "hoehe",
   "dlg": "altitude",
   "gas_ecu": "hoehe",
   "gas_carb": "hoehe"
  }
 },
 {
  "id": "vario",
  "name": {
   "de": "Vario",
   "en": "Vario"
  },
  "unit": "m/s",
  "decimals": 1,
  "sample": 1.8,
  "models": [
   "electric",
   "glider",
   "dlg",
   "gas"
  ],
  "receiver": false,
  "ranges": {
   "electric": [
    -5,
    5
   ],
   "glider": [
    -5,
    5
   ],
   "dlg": [
    -10,
    10
   ],
   "gas": [
    -10,
    10
   ]
  },
  "limits": {},
  "legacy": {
   "electric": "vario",
   "glider": "vario",
   "dlg": "vario",
   "gas_ecu": "vario",
   "gas_carb": "vario"
  }
 },
 {
  "id": "speed",
  "name": {
   "de": "Speed",
   "en": "Speed"
  },
  "unit": "km/h",
  "decimals": 0,
  "sample": 142,
  "models": [
   "electric",
   "jet",
   "glider",
   "gas"
  ],
  "receiver": false,
  "ranges": {
   "electric": [
    0,
    200
   ],
   "jet": [
    0,
    600
   ],
   "glider": [
    0,
    200
   ],
   "gas": [
    0,
    300
   ]
  },
  "limits": {
   "jet": {
    "below": false,
    "warn": null,
    "alarm": null,
    "vibration": false
   }
  },
  "legacy": {
   "electric": "speed",
   "jet": "speed",
   "glider": "speed",
   "gas_ecu": "speed",
   "gas_carb": "speed"
  }
 },
 {
  "id": "flightTime",
  "name": {
   "de": "Flugzeit",
   "en": "Flight time"
  },
  "unit": "s",
  "decimals": 0,
  "sample": 266,
  "models": [
   "electric",
   "heli",
   "glider",
   "dlg"
  ],
  "receiver": false,
  "ranges": {
   "electric": [
    0,
    600
   ],
   "heli": [
    0,
    600
   ],
   "glider": [
    0,
    3600
   ],
   "dlg": [
    0,
    3600
   ]
  },
  "limits": {},
  "legacy": {
   "electric": "flugzeit",
   "heli": "flugzeit",
   "glider": "flugzeit",
   "dlg": "flight_time"
  },
  "time": true
 },
 {
  "id": "flights",
  "name": {
   "de": "Flüge",
   "en": "Flights"
  },
  "unit": "",
  "decimals": 0,
  "sample": 8,
  "models": [
   "electric",
   "heli"
  ],
  "receiver": false,
  "ranges": {
   "electric": [
    0,
    100
   ],
   "heli": [
    0,
    100
   ]
  },
  "limits": {},
  "legacy": {
   "electric": "fluege",
   "heli": "fluege"
  }
 },
 {
  "id": "throttle",
  "name": {
   "de": "Gas %",
   "en": "Throttle %"
  },
  "unit": "%",
  "decimals": 0,
  "sample": 62,
  "models": [
   "electric",
   "heli",
   "jet",
   "gas"
  ],
  "receiver": false,
  "ranges": {
   "electric": [
    0,
    100
   ],
   "heli": [
    -100,
    100
   ],
   "jet": [
    0,
    100
   ],
   "gas": [
    0,
    100
   ]
  },
  "limits": {},
  "legacy": {
   "electric": "gas_proz",
   "heli": "gas_proz",
   "jet": "gas_proz",
   "gas_ecu": "gas",
   "gas_carb": "gas"
  }
 },
 {
  "id": "motorState",
  "name": {
   "de": "Motor",
   "en": "Motor"
  },
  "unit": "",
  "decimals": 0,
  "sample": 1,
  "models": [
   "electric",
   "glider"
  ],
  "receiver": false,
  "ranges": {},
  "limits": {},
  "legacy": {
   "electric": "motor",
   "glider": "motor"
  },
  "states": [
   {
    "value": 0,
    "name": {
     "de": "MOTOR AUS",
     "en": "MOTOR OFF"
    },
    "color": "rgb(150,164,190)"
   },
   {
    "value": 1,
    "name": {
     "de": "SCHARF",
     "en": "ARMED"
    },
    "color": "rgb(64,220,110)"
   }
  ],
  "variants": {
   "glider": {
    "states": [
     {
      "value": 0,
      "name": {
       "de": "AUS",
       "en": "OFF"
      },
      "color": "rgb(34,197,94)"
     },
     {
      "value": 1,
      "name": {
       "de": "EIN",
       "en": "ON"
      },
      "color": "rgb(255,160,0)"
     },
     {
      "value": 2,
      "name": {
       "de": "LÄUFT",
       "en": "RUNNING"
      },
      "color": "rgb(59,130,246)"
     }
    ]
   }
  }
 },
 {
  "id": "signalDb",
  "name": {
   "de": "Empfang (RSSI)",
   "en": "Signal (RSSI)"
  },
  "unit": "dB",
  "decimals": 0,
  "sample": 78,
  "models": [
   "electric",
   "heli",
   "jet"
  ],
  "receiver": true,
  "ranges": {
   "electric": [
    0,
    100
   ],
   "heli": [
    0,
    100
   ],
   "jet": [
    0,
    100
   ]
  },
  "limits": {
   "electric": {
    "below": true,
    "warn": 45,
    "alarm": 40,
    "vibration": false
   },
   "jet": {
    "below": true,
    "warn": 45,
    "alarm": 40,
    "vibration": false
   }
  },
  "legacy": {
   "electric": "rssi",
   "heli": "rssi",
   "jet": "empfang"
  }
 },
 {
  "id": "signal2Db",
  "name": {
   "de": "Empfang 2 (RSSI)",
   "en": "Signal 2 (RSSI)"
  },
  "unit": "dB",
  "decimals": 0,
  "sample": 74,
  "models": [
   "jet"
  ],
  "receiver": true,
  "ranges": {
   "jet": [
    0,
    100
   ]
  },
  "limits": {
   "jet": {
    "below": true,
    "warn": 45,
    "alarm": 40,
    "vibration": false
   }
  },
  "legacy": {
   "jet": "empfang_2"
  }
 },
 {
  "id": "signalPct",
  "name": {
   "de": "Empfang %",
   "en": "Signal %"
  },
  "unit": "%",
  "decimals": 0,
  "sample": 97,
  "models": [
   "glider",
   "dlg",
   "gas"
  ],
  "receiver": true,
  "ranges": {
   "glider": [
    0,
    100
   ],
   "dlg": [
    0,
    100
   ],
   "gas": [
    0,
    100
   ]
  },
  "limits": {
   "glider": {
    "below": true,
    "warn": null,
    "alarm": null,
    "vibration": true
   },
   "dlg": {
    "below": true,
    "warn": null,
    "alarm": null,
    "vibration": true
   }
  },
  "legacy": {
   "glider": "empfang",
   "dlg": "signal",
   "gas_ecu": "rssi",
   "gas_carb": "rssi"
  }
 },
 {
  "id": "linkQuality",
  "name": {
   "de": "Empfang (LQ)",
   "en": "Link quality"
  },
  "unit": "%",
  "decimals": 0,
  "sample": 100,
  "models": [
   "electric"
  ],
  "receiver": true,
  "ranges": {
   "electric": [
    0,
    100
   ]
  },
  "limits": {
   "electric": {
    "below": true,
    "warn": 70,
    "alarm": 50,
    "vibration": false
   }
  },
  "legacy": {
   "electric": "lq"
  }
 },
 {
  "id": "rssi24",
  "name": {
   "de": "RSSI 2.4",
   "en": "RSSI 2.4"
  },
  "unit": "dB",
  "decimals": 0,
  "sample": 78,
  "models": [
   "electric",
   "glider"
  ],
  "receiver": true,
  "ranges": {
   "electric": [
    0,
    100
   ],
   "glider": [
    0,
    100
   ]
  },
  "limits": {},
  "legacy": {
   "electric": "rssi_24",
   "glider": "rssi_24"
  }
 },
 {
  "id": "rssi900",
  "name": {
   "de": "RSSI 900",
   "en": "RSSI 900"
  },
  "unit": "dB",
  "decimals": 0,
  "sample": 64,
  "models": [
   "electric",
   "glider"
  ],
  "receiver": true,
  "ranges": {
   "electric": [
    0,
    100
   ],
   "glider": [
    0,
    100
   ]
  },
  "limits": {},
  "legacy": {
   "electric": "rssi_900",
   "glider": "rssi_900"
  }
 },
 {
  "id": "vfr24",
  "name": {
   "de": "VFR 2.4",
   "en": "VFR 2.4"
  },
  "unit": "%",
  "decimals": 0,
  "sample": 98,
  "models": [
   "electric",
   "glider"
  ],
  "receiver": true,
  "ranges": {
   "electric": [
    0,
    100
   ],
   "glider": [
    0,
    100
   ]
  },
  "limits": {
   "glider": {
    "below": true,
    "warn": 70,
    "alarm": null,
    "vibration": true
   }
  },
  "legacy": {
   "electric": "vfr_24",
   "glider": "vfr_24"
  }
 },
 {
  "id": "vfr900",
  "name": {
   "de": "VFR 900",
   "en": "VFR 900"
  },
  "unit": "%",
  "decimals": 0,
  "sample": 91,
  "models": [
   "electric",
   "glider"
  ],
  "receiver": true,
  "ranges": {
   "electric": [
    0,
    100
   ],
   "glider": [
    0,
    100
   ]
  },
  "limits": {
   "glider": {
    "below": true,
    "warn": 70,
    "alarm": null,
    "vibration": true
   }
  },
  "legacy": {
   "electric": "vfr_900",
   "glider": "vfr_900"
  }
 },
 {
  "id": "rxVfr",
  "name": {
   "de": "RX VFR",
   "en": "RX VFR"
  },
  "unit": "%",
  "decimals": 0,
  "sample": 99,
  "models": [
   "electric",
   "glider"
  ],
  "receiver": true,
  "ranges": {
   "electric": [
    0,
    100
   ],
   "glider": [
    0,
    100
   ]
  },
  "limits": {
   "glider": {
    "below": true,
    "warn": null,
    "alarm": 50,
    "vibration": true
   }
  },
  "legacy": {
   "electric": "rx_vfr",
   "glider": "rx_vfr"
  }
 },
 {
  "id": "rx1SignalPct",
  "name": {
   "de": "RX1 Empfang",
   "en": "RX1 signal"
  },
  "unit": "%",
  "decimals": 0,
  "sample": 96,
  "models": [
   "gas"
  ],
  "receiver": true,
  "ranges": {
   "gas": [
    0,
    100
   ]
  },
  "limits": {
   "gas": {
    "below": true,
    "warn": null,
    "alarm": null,
    "vibration": true
   }
  },
  "legacy": {
   "gas_ecu": "rx1_rssi",
   "gas_carb": "rx1_rssi"
  }
 },
 {
  "id": "rx2SignalPct",
  "name": {
   "de": "RX2 Empfang",
   "en": "RX2 signal"
  },
  "unit": "%",
  "decimals": 0,
  "sample": 94,
  "models": [
   "gas"
  ],
  "receiver": true,
  "ranges": {
   "gas": [
    0,
    100
   ]
  },
  "limits": {},
  "legacy": {
   "gas_ecu": "rx2_rssi",
   "gas_carb": "rx2_rssi"
  }
 },
 {
  "id": "bec",
  "name": {
   "de": "BEC",
   "en": "BEC"
  },
  "unit": "V",
  "decimals": 1,
  "sample": 8.1,
  "models": [
   "electric",
   "heli"
  ],
  "receiver": true,
  "ranges": {
   "electric": [
    0,
    8.4
   ],
   "heli": [
    4,
    8.4
   ]
  },
  "limits": {
   "electric": {
    "below": true,
    "warn": null,
    "alarm": null,
    "vibration": false
   },
   "heli": {
    "below": true,
    "warn": null,
    "alarm": null,
    "vibration": true
   }
  },
  "legacy": {
   "electric": "bec",
   "heli": "bec"
  }
 },
 {
  "id": "rxBattery",
  "name": {
   "de": "Empfängerakku",
   "en": "Receiver battery"
  },
  "unit": "V",
  "decimals": 1,
  "sample": 7.9,
  "models": [
   "jet",
   "glider",
   "dlg",
   "gas"
  ],
  "receiver": true,
  "ranges": {
   "jet": [
    0,
    20
   ],
   "glider": [
    0,
    10
   ],
   "dlg": [
    0,
    10
   ],
   "gas": [
    0,
    9
   ]
  },
  "limits": {
   "jet": {
    "below": true,
    "warn": null,
    "alarm": null,
    "vibration": false
   },
   "dlg": {
    "below": true,
    "warn": null,
    "alarm": null,
    "vibration": true
   }
  },
  "legacy": {
   "jet": "rx_akku",
   "glider": "empf_u",
   "dlg": "rx_battery",
   "gas_ecu": "rx_batt",
   "gas_carb": "rx_batt"
  },
  "variants": {
   "glider": {
    "decimals": 2
   },
   "gas": {
    "decimals": 2
   }
  }
 },
 {
  "id": "rxBattery2",
  "name": {
   "de": "Empfängerakku 2",
   "en": "Receiver battery 2"
  },
  "unit": "V",
  "decimals": 1,
  "sample": 7.8,
  "models": [
   "jet",
   "electric"
  ],
  "receiver": true,
  "ranges": {
   "jet": [
    0,
    20
   ],
   "electric": [
    0,
    8.4
   ]
  },
  "limits": {
   "jet": {
    "below": true,
    "warn": null,
    "alarm": null,
    "vibration": false
   }
  },
  "legacy": {
   "jet": "rx_akku_2",
   "electric": "bec_2"
  }
 },
 {
  "id": "rxBatteryPct",
  "name": {
   "de": "Empfängerakku %",
   "en": "Receiver battery %"
  },
  "unit": "%",
  "decimals": 0,
  "sample": 82,
  "models": [
   "glider"
  ],
  "receiver": true,
  "ranges": {
   "glider": [
    0,
    100
   ]
  },
  "limits": {},
  "legacy": {
   "glider": "empf_proz"
  }
 },
 {
  "id": "activeReceiver",
  "name": {
   "de": "Aktiver Empfänger",
   "en": "Active receiver"
  },
  "unit": "",
  "decimals": 0,
  "sample": 0,
  "models": [
   "electric",
   "heli",
   "jet",
   "glider",
   "dlg",
   "gas"
  ],
  "receiver": true,
  "ranges": {},
  "limits": {},
  "legacy": {},
  "sensor": {
   "appId": 61697,
   "subId": 1
  },
  "states": [
   {
    "value": 0,
    "name": {
     "de": "RX 1",
     "en": "RX 1"
    },
    "color": "rgb(64,220,110)"
   },
   {
    "value": 1,
    "name": {
     "de": "RX 2",
     "en": "RX 2"
    },
    "color": "rgb(92,184,255)"
   },
   {
    "value": 2,
    "name": {
     "de": "RX 3",
     "en": "RX 3"
    },
    "color": "rgb(195,155,255)"
   }
  ]
 },
 {
  "id": "governor",
  "name": {
   "de": "Governor",
   "en": "Governor"
  },
  "unit": "",
  "decimals": 0,
  "sample": 5,
  "models": [
   "heli"
  ],
  "receiver": false,
  "ranges": {},
  "limits": {},
  "legacy": {
   "heli": "governor"
  },
  "states": [
   {
    "value": 0,
    "name": {
     "de": "AUS",
     "en": "OFF"
    },
    "color": "rgb(150,164,190)"
   },
   {
    "value": 1,
    "name": {
     "de": "LEERLAUF",
     "en": "IDLE"
    },
    "color": "rgb(150,164,190)"
   },
   {
    "value": 2,
    "name": {
     "de": "HOCHLAUF",
     "en": "SPOOLUP"
    },
    "color": "rgb(242,140,30)"
   },
   {
    "value": 3,
    "name": {
     "de": "WIEDERANLAUF",
     "en": "RECOVERY"
    },
    "color": "rgb(242,140,30)"
   },
   {
    "value": 4,
    "name": {
     "de": "AKTIV",
     "en": "ACTIVE"
    },
    "color": "rgb(64,220,110)"
   },
   {
    "value": 5,
    "name": {
     "de": "HOLD",
     "en": "HOLD"
    },
    "color": "rgb(168,212,242)"
   },
   {
    "value": 6,
    "name": {
     "de": "DREHZAHL VERLOREN",
     "en": "LOST HEADSPEED"
    },
    "color": "rgb(239,60,60)"
   },
   {
    "value": 7,
    "name": {
     "de": "AUTOROTATION",
     "en": "AUTOROTATION"
    },
    "color": "rgb(168,212,242)"
   },
   {
    "value": 8,
    "name": {
     "de": "BAILOUT",
     "en": "BAILOUT"
    },
    "color": "rgb(242,140,30)"
   },
   {
    "value": 9,
    "name": {
     "de": "BYPASS",
     "en": "BYPASS"
    },
    "color": "rgb(242,140,30)"
   }
  ]
 },
 {
  "id": "armed",
  "name": {
   "de": "Scharf",
   "en": "Armed"
  },
  "unit": "",
  "decimals": 0,
  "sample": 1,
  "models": [
   "heli"
  ],
  "receiver": false,
  "ranges": {},
  "limits": {},
  "legacy": {
   "heli": "scharf"
  },
  "states": [
   {
    "value": 0,
    "name": {
     "de": "SICHER",
     "en": "SAFE"
    },
    "color": "rgb(150,164,190)"
   },
   {
    "value": 1,
    "name": {
     "de": "SCHARF",
     "en": "ARMED"
    },
    "color": "rgb(64,220,110)"
   }
  ]
 },
 {
  "id": "pidProfile",
  "name": {
   "de": "PID-Profil",
   "en": "PID profile"
  },
  "unit": "",
  "decimals": 0,
  "sample": 2,
  "models": [
   "heli"
  ],
  "receiver": false,
  "ranges": {
   "heli": [
    1,
    6
   ]
  },
  "limits": {},
  "legacy": {
   "heli": "pid_profil"
  }
 },
 {
  "id": "rateProfile",
  "name": {
   "de": "Raten-Profil",
   "en": "Rate profile"
  },
  "unit": "",
  "decimals": 0,
  "sample": 1,
  "models": [
   "heli"
  ],
  "receiver": false,
  "ranges": {
   "heli": [
    1,
    6
   ]
  },
  "limits": {},
  "legacy": {
   "heli": "rate_profil"
  }
 },
 {
  "id": "turbineRpm",
  "name": {
   "de": "Turbine Drehzahl",
   "en": "Turbine RPM"
  },
  "unit": "U/min",
  "decimals": 0,
  "sample": 112000,
  "models": [
   "jet"
  ],
  "receiver": false,
  "ranges": {
   "jet": [
    0,
    300000
   ]
  },
  "limits": {},
  "legacy": {
   "jet": "drehzahl"
  }
 },
 {
  "id": "shaftRpm",
  "name": {
   "de": "Welle",
   "en": "Shaft RPM"
  },
  "unit": "U/min",
  "decimals": 0,
  "sample": 5800,
  "models": [
   "jet"
  ],
  "receiver": false,
  "ranges": {
   "jet": [
    0,
    300000
   ]
  },
  "limits": {},
  "legacy": {
   "jet": "welle"
  }
 },
 {
  "id": "egt",
  "name": {
   "de": "EGT",
   "en": "EGT"
  },
  "unit": "°C",
  "decimals": 0,
  "sample": 640,
  "models": [
   "jet"
  ],
  "receiver": false,
  "ranges": {
   "jet": [
    0,
    1200
   ]
  },
  "limits": {
   "jet": {
    "below": false,
    "warn": 720,
    "alarm": 750,
    "vibration": false
   }
  },
  "legacy": {
   "jet": "egt"
  }
 },
 {
  "id": "fuelPct",
  "name": {
   "de": "Kraftstoff %",
   "en": "Fuel %"
  },
  "unit": "%",
  "decimals": 0,
  "sample": 72,
  "models": [
   "jet",
   "gas"
  ],
  "receiver": false,
  "ranges": {
   "jet": [
    0,
    100
   ],
   "gas": [
    0,
    100
   ]
  },
  "limits": {
   "jet": {
    "below": true,
    "warn": 30,
    "alarm": 20,
    "vibration": false
   },
   "gas": {
    "below": true,
    "warn": null,
    "alarm": null,
    "vibration": true
   }
  },
  "legacy": {
   "jet": "kraftstoff_proz",
   "gas_ecu": "tank_proz",
   "gas_carb": "tank_proz"
  }
 },
 {
  "id": "fuelMl",
  "name": {
   "de": "Kraftstoff ml",
   "en": "Fuel ml"
  },
  "unit": "ml",
  "decimals": 0,
  "sample": 2950,
  "models": [
   "jet",
   "gas"
  ],
  "receiver": false,
  "ranges": {
   "jet": [
    0,
    50000
   ],
   "gas": [
    0,
    5000
   ]
  },
  "limits": {},
  "legacy": {
   "jet": "kraftstoff_ml",
   "gas_ecu": "tank_ml",
   "gas_carb": "tank_ml"
  }
 },
 {
  "id": "fuelFlow",
  "name": {
   "de": "Kraftstofffluss",
   "en": "Fuel flow"
  },
  "unit": "ml/min",
  "decimals": 0,
  "sample": 240,
  "models": [
   "jet",
   "gas"
  ],
  "receiver": false,
  "ranges": {
   "jet": [
    0,
    5000
   ],
   "gas": [
    0,
    500
   ]
  },
  "limits": {},
  "legacy": {
   "jet": "fluss",
   "gas_ecu": "fluss",
   "gas_carb": "fluss"
  }
 },
 {
  "id": "fuelUsed",
  "name": {
   "de": "Kraftstoff verbraucht",
   "en": "Fuel used"
  },
  "unit": "ml",
  "decimals": 0,
  "sample": 1250,
  "models": [
   "gas"
  ],
  "receiver": false,
  "ranges": {
   "gas": [
    0,
    5000
   ]
  },
  "limits": {},
  "legacy": {
   "gas_ecu": "verbrauch",
   "gas_carb": "verbrauch"
  }
 },
 {
  "id": "fuelPressure",
  "name": {
   "de": "Kraftstoffdruck",
   "en": "Fuel pressure"
  },
  "unit": "bar",
  "decimals": 1,
  "sample": 3.1,
  "models": [
   "gas"
  ],
  "receiver": false,
  "ranges": {
   "gas": [
    0,
    5
   ]
  },
  "limits": {
   "gas": {
    "below": true,
    "warn": 1.5,
    "alarm": 1,
    "vibration": true
   }
  },
  "legacy": {
   "gas_ecu": "druck"
  }
 },
 {
  "id": "timeLeft",
  "name": {
   "de": "Restzeit",
   "en": "Time left"
  },
  "unit": "min",
  "decimals": 0,
  "sample": 24,
  "models": [
   "gas"
  ],
  "receiver": false,
  "ranges": {
   "gas": [
    0,
    60
   ]
  },
  "limits": {
   "gas": {
    "below": true,
    "warn": null,
    "alarm": null,
    "vibration": true
   }
  },
  "legacy": {
   "gas_ecu": "restzeit",
   "gas_carb": "restzeit"
  }
 },
 {
  "id": "pump",
  "name": {
   "de": "Pumpe",
   "en": "Pump"
  },
  "unit": "V",
  "decimals": 2,
  "sample": 1.9,
  "models": [
   "jet"
  ],
  "receiver": false,
  "ranges": {
   "jet": [
    0,
    10
   ]
  },
  "limits": {},
  "legacy": {
   "jet": "pumpe"
  }
 },
 {
  "id": "thrust",
  "name": {
   "de": "Schub",
   "en": "Thrust"
  },
  "unit": "N",
  "decimals": 0,
  "sample": 120,
  "models": [
   "jet"
  ],
  "receiver": false,
  "ranges": {
   "jet": [
    0,
    2000
   ]
  },
  "limits": {},
  "legacy": {
   "jet": "schub"
  }
 },
 {
  "id": "ecuBattery",
  "name": {
   "de": "ECU-Akku",
   "en": "ECU battery"
  },
  "unit": "V",
  "decimals": 1,
  "sample": 7.6,
  "models": [
   "jet",
   "gas"
  ],
  "receiver": false,
  "ranges": {
   "jet": [
    0,
    30
   ],
   "gas": [
    0,
    17
   ]
  },
  "limits": {
   "jet": {
    "below": true,
    "warn": 7.4,
    "alarm": 7,
    "vibration": false
   },
   "gas": {
    "below": true,
    "warn": null,
    "alarm": null,
    "vibration": true
   }
  },
  "legacy": {
   "jet": "ecu_akku",
   "gas_ecu": "ecu_v"
  }
 },
 {
  "id": "ecuCurrent",
  "name": {
   "de": "ECU-Strom",
   "en": "ECU current"
  },
  "unit": "A",
  "decimals": 1,
  "sample": 2.4,
  "models": [
   "jet"
  ],
  "receiver": false,
  "ranges": {
   "jet": [
    0,
    50
   ]
  },
  "limits": {},
  "legacy": {
   "jet": "ecu_strom"
  }
 },
 {
  "id": "engineTime",
  "name": {
   "de": "Motorlaufzeit",
   "en": "Engine time"
  },
  "unit": "s",
  "decimals": 0,
  "sample": 312,
  "models": [
   "jet",
   "glider",
   "gas"
  ],
  "receiver": false,
  "ranges": {
   "jet": [
    0,
    7200
   ],
   "glider": [
    0,
    600
   ],
   "gas": [
    0,
    3600
   ]
  },
  "limits": {},
  "legacy": {
   "jet": "laufzeit",
   "glider": "motorzeit",
   "gas_ecu": "laufzeit",
   "gas_carb": "laufzeit"
  },
  "time": true
 },
 {
  "id": "turbineState",
  "name": {
   "de": "Turbine Status",
   "en": "Turbine status"
  },
  "unit": "",
  "decimals": 0,
  "sample": 3,
  "models": [
   "jet"
  ],
  "receiver": false,
  "ranges": {},
  "limits": {},
  "legacy": {
   "jet": "status"
  },
  "states": [
   {
    "value": 1,
    "name": {
     "de": "aus",
     "en": "off"
    },
    "color": "rgb(150,164,190)"
   },
   {
    "value": 2,
    "name": {
     "de": "Start",
     "en": "start"
    },
    "color": "rgb(64,150,240)"
   },
   {
    "value": 3,
    "name": {
     "de": "läuft",
     "en": "running"
    },
    "color": "rgb(64,220,110)"
   },
   {
    "value": 4,
    "name": {
     "de": "Fehler",
     "en": "fault"
    },
    "color": "rgb(239,60,60)"
   }
  ]
 },
 {
  "id": "turbineRuns",
  "name": {
   "de": "Läufe",
   "en": "Runs"
  },
  "unit": "",
  "decimals": 0,
  "sample": 14,
  "models": [
   "jet"
  ],
  "receiver": false,
  "ranges": {
   "jet": [
    0,
    100
   ]
  },
  "limits": {},
  "legacy": {
   "jet": "laeufe"
  }
 },
 {
  "id": "altitudeMax",
  "name": {
   "de": "Höchste Höhe",
   "en": "Max altitude"
  },
  "unit": "m",
  "decimals": 0,
  "sample": 242,
  "models": [
   "glider"
  ],
  "receiver": false,
  "ranges": {
   "glider": [
    0,
    500
   ]
  },
  "limits": {},
  "legacy": {
   "glider": "hoehe_max"
  }
 },
 {
  "id": "releaseHeight",
  "name": {
   "de": "Ausklinkhöhe",
   "en": "Release height"
  },
  "unit": "m",
  "decimals": 0,
  "sample": 152,
  "models": [
   "glider"
  ],
  "receiver": false,
  "ranges": {
   "glider": [
    0,
    500
   ]
  },
  "limits": {},
  "legacy": {
   "glider": "ausklinkhoehe"
  }
 },
 {
  "id": "climbAverage",
  "name": {
   "de": "Ø Steigen 20 s",
   "en": "Avg climb 20 s"
  },
  "unit": "m/s",
  "decimals": 1,
  "sample": 0.9,
  "models": [
   "glider"
  ],
  "receiver": false,
  "ranges": {
   "glider": [
    -5,
    5
   ]
  },
  "limits": {},
  "legacy": {
   "glider": "vario_mittel"
  }
 },
 {
  "id": "thermalGain",
  "name": {
   "de": "Thermik-Gewinn",
   "en": "Thermal gain"
  },
  "unit": "m",
  "decimals": 0,
  "sample": 64,
  "models": [
   "glider"
  ],
  "receiver": false,
  "ranges": {
   "glider": [
    0,
    300
   ]
  },
  "limits": {},
  "legacy": {
   "glider": "thermik_gewinn"
  }
 },
 {
  "id": "thermalTime",
  "name": {
   "de": "Thermik-Dauer",
   "en": "Thermal duration"
  },
  "unit": "s",
  "decimals": 0,
  "sample": 95,
  "models": [
   "glider"
  ],
  "receiver": false,
  "ranges": {
   "glider": [
    0,
    600
   ]
  },
  "limits": {},
  "legacy": {
   "glider": "thermik_dauer"
  },
  "time": true
 },
 {
  "id": "phaseTime",
  "name": {
   "de": "Zeit in der Phase",
   "en": "Time in phase"
  },
  "unit": "s",
  "decimals": 0,
  "sample": 41,
  "models": [
   "glider"
  ],
  "receiver": false,
  "ranges": {
   "glider": [
    0,
    3600
   ]
  },
  "limits": {},
  "legacy": {
   "glider": "phase_zeit"
  },
  "time": true
 },
 {
  "id": "gliderState",
  "name": {
   "de": "Zustand Segler",
   "en": "Glider state"
  },
  "unit": "",
  "decimals": 0,
  "sample": 1,
  "models": [
   "glider"
  ],
  "receiver": false,
  "ranges": {},
  "limits": {},
  "legacy": {
   "glider": "zustand"
  },
  "states": [
   {
    "value": 0,
    "name": {
     "de": "KEINE DATEN",
     "en": "NO DATA"
    },
    "color": "rgb(128,128,128)"
   },
   {
    "value": 1,
    "name": {
     "de": "OK",
     "en": "OK"
    },
    "color": "rgb(34,197,94)"
   },
   {
    "value": 2,
    "name": {
     "de": "WARNUNG",
     "en": "WARNING"
    },
    "color": "rgb(255,160,0)"
   },
   {
    "value": 3,
    "name": {
     "de": "ALARM",
     "en": "ALARM"
    },
    "color": "rgb(230,40,40)"
   }
  ]
 },
 {
  "id": "launchHeight",
  "name": {
   "de": "Wurfhöhe",
   "en": "Launch height"
  },
  "unit": "m",
  "decimals": 0,
  "sample": 58,
  "models": [
   "dlg"
  ],
  "receiver": false,
  "ranges": {
   "dlg": [
    0,
    300
   ]
  },
  "limits": {},
  "legacy": {
   "dlg": "launch_height"
  }
 },
 {
  "id": "launchBest",
  "name": {
   "de": "Beste Wurfhöhe",
   "en": "Best launch"
  },
  "unit": "m",
  "decimals": 0,
  "sample": 63,
  "models": [
   "dlg"
  ],
  "receiver": false,
  "ranges": {
   "dlg": [
    0,
    300
   ]
  },
  "limits": {},
  "legacy": {
   "dlg": "best"
  }
 },
 {
  "id": "flightPhase",
  "name": {
   "de": "Flugphase",
   "en": "Flight mode"
  },
  "unit": "",
  "decimals": 0,
  "sample": 2,
  "models": [
   "electric",
   "heli",
   "jet",
   "glider",
   "dlg",
   "gas"
  ],
  "receiver": false,
  "ranges": {},
  "limits": {},
  "legacy": {
   "dlg": "flight_phase"
  },
  "states": [
   {
    "value": 1,
    "name": {
     "de": "Start",
     "en": "Launch"
    },
    "color": "rgb(46,204,113)"
   },
   {
    "value": 2,
    "name": {
     "de": "Thermik",
     "en": "Thermal"
    },
    "color": "rgb(46,204,113)"
   },
   {
    "value": 3,
    "name": {
     "de": "Speed",
     "en": "Speed"
    },
    "color": "rgb(46,204,113)"
   },
   {
    "value": 4,
    "name": {
     "de": "Landung",
     "en": "Landing"
    },
    "color": "rgb(46,204,113)"
   }
  ]
 },
 {
  "id": "workingTime",
  "name": {
   "de": "F3K-Arbeitszeit",
   "en": "F3K working time"
  },
  "unit": "s",
  "decimals": 0,
  "sample": 412,
  "models": [
   "dlg"
  ],
  "receiver": false,
  "ranges": {
   "dlg": [
    0,
    900
   ]
  },
  "limits": {},
  "legacy": {
   "dlg": "f3k_working_time"
  },
  "time": true
 },
 {
  "id": "launches",
  "name": {
   "de": "Starts",
   "en": "Launches"
  },
  "unit": "",
  "decimals": 0,
  "sample": 5,
  "models": [
   "dlg"
  ],
  "receiver": false,
  "ranges": {
   "dlg": [
    0,
    50
   ]
  },
  "limits": {},
  "legacy": {
   "dlg": "launches"
  }
 },
 {
  "id": "cylinder1",
  "name": {
   "de": "Zylinder 1",
   "en": "Cylinder 1"
  },
  "unit": "°C",
  "decimals": 0,
  "sample": 142,
  "models": [
   "gas"
  ],
  "receiver": false,
  "ranges": {
   "gas": [
    0,
    300
   ]
  },
  "limits": {},
  "legacy": {
   "gas_ecu": "cht1",
   "gas_carb": "cht1"
  }
 },
 {
  "id": "cylinder2",
  "name": {
   "de": "Zylinder 2",
   "en": "Cylinder 2"
  },
  "unit": "°C",
  "decimals": 0,
  "sample": 138,
  "models": [
   "gas"
  ],
  "receiver": false,
  "ranges": {
   "gas": [
    0,
    300
   ]
  },
  "limits": {},
  "legacy": {
   "gas_ecu": "cht2",
   "gas_carb": "cht2"
  }
 },
 {
  "id": "cylinder3",
  "name": {
   "de": "Zylinder 3",
   "en": "Cylinder 3"
  },
  "unit": "°C",
  "decimals": 0,
  "sample": 134,
  "models": [
   "gas"
  ],
  "receiver": false,
  "ranges": {
   "gas": [
    0,
    300
   ]
  },
  "limits": {},
  "legacy": {
   "gas_ecu": "cht3",
   "gas_carb": "cht3"
  }
 },
 {
  "id": "cylinder4",
  "name": {
   "de": "Zylinder 4",
   "en": "Cylinder 4"
  },
  "unit": "°C",
  "decimals": 0,
  "sample": 130,
  "models": [
   "gas"
  ],
  "receiver": false,
  "ranges": {
   "gas": [
    0,
    300
   ]
  },
  "limits": {},
  "legacy": {
   "gas_ecu": "cht4",
   "gas_carb": "cht4"
  }
 },
 {
  "id": "cylinder5",
  "name": {
   "de": "Zylinder 5",
   "en": "Cylinder 5"
  },
  "unit": "°C",
  "decimals": 0,
  "sample": 136,
  "models": [
   "gas"
  ],
  "receiver": false,
  "ranges": {
   "gas": [
    0,
    300
   ]
  },
  "limits": {},
  "legacy": {
   "gas_ecu": "cht5",
   "gas_carb": "cht5"
  }
 },
 {
  "id": "cylinderMax",
  "name": {
   "de": "Zylinder max",
   "en": "Cylinder max"
  },
  "unit": "°C",
  "decimals": 0,
  "sample": 142,
  "models": [
   "gas"
  ],
  "receiver": false,
  "ranges": {
   "gas": [
    0,
    300
   ]
  },
  "limits": {
   "gas": {
    "below": false,
    "warn": 200,
    "alarm": 230,
    "vibration": true
   }
  },
  "legacy": {
   "gas_ecu": "cht_max",
   "gas_carb": "cht_max"
  }
 },
 {
  "id": "cylinderDifference",
  "name": {
   "de": "Zylinderunterschied",
   "en": "Cylinder difference"
  },
  "unit": "°C",
  "decimals": 0,
  "sample": 4,
  "models": [
   "gas"
  ],
  "receiver": false,
  "ranges": {
   "gas": [
    0,
    100
   ]
  },
  "limits": {
   "gas": {
    "below": false,
    "warn": 40,
    "alarm": null,
    "vibration": true
   }
  },
  "legacy": {
   "gas_ecu": "cht_diff",
   "gas_carb": "cht_diff"
  }
 },
 {
  "id": "channelCurrentMax",
  "name": {
   "de": "Kanalstrom max",
   "en": "Channel current max"
  },
  "unit": "A",
  "decimals": 1,
  "sample": 3.2,
  "models": [
   "gas"
  ],
  "receiver": false,
  "ranges": {
   "gas": [
    0,
    20
   ]
  },
  "limits": {
   "gas": {
    "below": false,
    "warn": null,
    "alarm": null,
    "vibration": true
   }
  },
  "legacy": {
   "gas_ecu": "kanalstrom_max",
   "gas_carb": "kanalstrom_max"
  }
 },
 {
  "id": "engineState",
  "name": {
   "de": "Motor Zustand",
   "en": "Engine state"
  },
  "unit": "",
  "decimals": 0,
  "sample": 2,
  "models": [
   "gas"
  ],
  "receiver": false,
  "ranges": {},
  "limits": {},
  "legacy": {
   "gas_ecu": "zustand",
   "gas_carb": "zustand"
  },
  "states": [
   {
    "value": 0,
    "name": {
     "de": "KEINE DATEN",
     "en": "NO DATA"
    },
    "color": "rgb(128,128,128)"
   },
   {
    "value": 1,
    "name": {
     "de": "WARMLAUF",
     "en": "WARM-UP"
    },
    "color": "rgb(59,130,246)"
   },
   {
    "value": 2,
    "name": {
     "de": "LÄUFT",
     "en": "RUNNING"
    },
    "color": "rgb(34,197,94)"
   },
   {
    "value": 3,
    "name": {
     "de": "WARNUNG",
     "en": "WARNING"
    },
    "color": "rgb(245,158,11)"
   },
   {
    "value": 4,
    "name": {
     "de": "ALARM",
     "en": "ALARM"
    },
    "color": "rgb(239,68,68)"
   }
  ]
 },
 {
  "id": "ignition",
  "name": {
   "de": "Zündung",
   "en": "Ignition"
  },
  "unit": "",
  "decimals": 0,
  "sample": 1,
  "models": [
   "gas"
  ],
  "receiver": false,
  "ranges": {},
  "limits": {},
  "legacy": {
   "gas_ecu": "zuendung",
   "gas_carb": "zuendung"
  },
  "states": [
   {
    "value": 0,
    "name": {
     "de": "AUS",
     "en": "OFF"
    },
    "color": "rgb(128,128,128)"
   },
   {
    "value": 1,
    "name": {
     "de": "EIN",
     "en": "ON"
    },
    "color": "rgb(239,68,68)"
   },
   {
    "value": 2,
    "name": {
     "de": "CHOKE",
     "en": "CHOKE"
    },
    "color": "rgb(59,130,246)"
   }
  ]
 },
 {
  "id": "radioVoltage",
  "name": {
   "de": "Senderakku",
   "en": "Radio battery"
  },
  "unit": "V",
  "decimals": 1,
  "sample": 7.9,
  "models": [
   "electric",
   "heli",
   "jet",
   "glider",
   "dlg",
   "gas"
  ],
  "receiver": true,
  "ranges": {
   "electric": [
    6.4,
    8.4
   ]
  },
  "limits": {},
  "legacy": {},
  "system": "MAIN_VOLTAGE"
 }
]

export const EQUIPMENT: Readonly<Record<ModelType, readonly EquipmentQuestion[]>> = {
 "electric": [
  {
   "id": "batteryType",
   "name": {
    "de": "Akkuart",
    "en": "Battery type"
   },
   "legacy": {
    "electric": "akkuart"
   },
   "kind": "choice",
   "initial": "1",
   "options": [
    {
     "value": "1",
     "name": {
      "de": "LiPo",
      "en": "LiPo"
     }
    },
    {
     "value": "2",
     "name": {
      "de": "LiHV",
      "en": "LiHV"
     }
    },
    {
     "value": "3",
     "name": {
      "de": "LiFe",
      "en": "LiFe"
     }
    },
    {
     "value": "4",
     "name": {
      "de": "Li-Ion",
      "en": "Li-Ion"
     }
    },
    {
     "value": "5",
     "name": {
      "de": "NiMH",
      "en": "NiMH"
     }
    }
   ]
  },
  {
   "id": "cells",
   "name": {
    "de": "Zellenzahl (0 = auto)",
    "en": "Cell count (0 = auto)"
   },
   "legacy": {
    "electric": "zellenzahl"
   },
   "kind": "number",
   "initial": 0,
   "min": 0,
   "max": 14,
   "step": 1,
   "unit": "S"
  },
  {
   "id": "capacity",
   "name": {
    "de": "Kapazität",
    "en": "Capacity"
   },
   "legacy": {
    "electric": "kapaz"
   },
   "kind": "number",
   "initial": 4500,
   "min": 0,
   "max": 50000,
   "step": 100,
   "unit": "mAh"
  },
  {
   "id": "batteries",
   "name": {
    "de": "Antriebsakkus",
    "en": "Flight batteries"
   },
   "kind": "choice",
   "initial": "1",
   "options": [
    {
     "value": "1",
     "name": {
      "de": "1",
      "en": "1"
     }
    },
    {
     "value": "2",
     "name": {
      "de": "2",
      "en": "2"
     }
    }
   ],
   "legacy": {
    "electric": "z2modus"
   }
  },
  {
   "id": "battery2Type",
   "name": {
    "de": "Akkuart Akku 2",
    "en": "Battery type battery 2"
   },
   "legacy": {
    "electric": "akkuart2"
   },
   "kind": "choice",
   "initial": "1",
   "options": [
    {
     "value": "1",
     "name": {
      "de": "LiPo",
      "en": "LiPo"
     }
    },
    {
     "value": "2",
     "name": {
      "de": "LiHV",
      "en": "LiHV"
     }
    },
    {
     "value": "3",
     "name": {
      "de": "LiFe",
      "en": "LiFe"
     }
    },
    {
     "value": "4",
     "name": {
      "de": "Li-Ion",
      "en": "Li-Ion"
     }
    },
    {
     "value": "5",
     "name": {
      "de": "NiMH",
      "en": "NiMH"
     }
    }
   ],
   "when": [
    "batteries",
    "2"
   ]
  },
  {
   "id": "cells2",
   "name": {
    "de": "Zellenzahl Akku 2 (0 = Sensor)",
    "en": "Cell count battery 2 (0 = sensor)"
   },
   "legacy": {
    "electric": "zellenzahl2"
   },
   "kind": "number",
   "initial": 0,
   "min": 0,
   "max": 14,
   "step": 1,
   "unit": "",
   "when": [
    "batteries",
    "2"
   ]
  }
 ],
 "heli": [
  {
   "id": "heliBatteryType",
   "name": {
    "de": "Akkutyp",
    "en": "Battery type"
   },
   "legacy": {
    "heli": "akkutyp"
   },
   "kind": "choice",
   "initial": "1",
   "options": [
    {
     "value": "1",
     "name": {
      "de": "LiPo",
      "en": "LiPo"
     }
    },
    {
     "value": "2",
     "name": {
      "de": "LiHV",
      "en": "LiHV"
     }
    },
    {
     "value": "3",
     "name": {
      "de": "Li-Ion",
      "en": "Li-Ion"
     }
    }
   ]
  },
  {
   "id": "heliCells",
   "name": {
    "de": "Zellen (0 = automatisch)",
    "en": "Cells (0 = automatic)"
   },
   "legacy": {
    "heli": "zellen"
   },
   "kind": "number",
   "initial": 0,
   "min": 0,
   "max": 14,
   "step": 1,
   "unit": "S"
  },
  {
   "id": "heliCapacity",
   "name": {
    "de": "Kapazität",
    "en": "Capacity"
   },
   "legacy": {
    "heli": "kapaz"
   },
   "kind": "number",
   "initial": 0,
   "min": 0,
   "max": 30000,
   "step": 100,
   "unit": "mAh"
  },
  {
   "id": "motorOffPosition",
   "name": {
    "de": "Stellung Motor aus",
    "en": "Motor off position"
   },
   "legacy": {
    "heli": "sw_aus"
   },
   "kind": "choice",
   "initial": "1",
   "options": [
    {
     "value": "1",
     "name": {
      "de": "oben",
      "en": "up"
     }
    },
    {
     "value": "2",
     "name": {
      "de": "Mitte",
      "en": "middle"
     }
    },
    {
     "value": "3",
     "name": {
      "de": "unten",
      "en": "down"
     }
    }
   ]
  }
 ],
 "jet": [
  {
   "id": "turbine",
   "name": {
    "de": "Turbine / ECU",
    "en": "Turbine / ECU"
   },
   "kind": "choice",
   "initial": "maker:0",
   "options": [
    {
     "value": "maker:0",
     "name": {
      "de": "automatisch",
      "en": "automatic"
     }
    },
    {
     "value": "maker:1",
     "name": {
      "de": "JetCat",
      "en": "JetCat"
     }
    },
    {
     "value": "maker:2",
     "name": {
      "de": "Xicoy",
      "en": "Xicoy"
     }
    },
    {
     "value": "maker:3",
     "name": {
      "de": "SportECU",
      "en": "SportECU"
     }
    },
    {
     "value": "vspeak:1",
     "name": {
      "de": "Kingtech (VSpeak-Converter)",
      "en": "Kingtech (VSpeak converter)"
     }
    },
    {
     "value": "vspeak:2",
     "name": {
      "de": "Swiwin (VSpeak-Converter)",
      "en": "Swiwin (VSpeak converter)"
     }
    },
    {
     "value": "vspeak:3",
     "name": {
      "de": "PBS (VSpeak-Converter)",
      "en": "PBS (VSpeak converter)"
     }
    },
    {
     "value": "vspeak:4",
     "name": {
      "de": "evoJet (VSpeak-Converter)",
      "en": "evoJet (VSpeak converter)"
     }
    },
    {
     "value": "vspeak:5",
     "name": {
      "de": "Hornet/Behotec (VSpeak-Converter)",
      "en": "Hornet/Behotec (VSpeak converter)"
     }
    },
    {
     "value": "vspeak:6",
     "name": {
      "de": "Jakadofsky (VSpeak-Converter)",
      "en": "Jakadofsky (VSpeak converter)"
     }
    },
    {
     "value": "vspeak:7",
     "name": {
      "de": "JetCat (VSpeak-Converter)",
      "en": "JetCat (VSpeak converter)"
     }
    },
    {
     "value": "maker:5",
     "name": {
      "de": "von Hand",
      "en": "manual"
     }
    }
   ],
   "legacy": {
    "jet": "hersteller"
   }
  },
  {
   "id": "turbines",
   "name": {
    "de": "Anzahl Turbinen",
    "en": "Number of turbines"
   },
   "kind": "choice",
   "initial": "1",
   "options": [
    {
     "value": "1",
     "name": {
      "de": "1",
      "en": "1"
     }
    },
    {
     "value": "2",
     "name": {
      "de": "2",
      "en": "2"
     }
    },
    {
     "value": "3",
     "name": {
      "de": "3",
      "en": "3"
     }
    },
    {
     "value": "4",
     "name": {
      "de": "4",
      "en": "4"
     }
    }
   ],
   "legacy": {}
  },
  {
   "id": "ecuBatteryType",
   "name": {
    "de": "ECU-Akkuart",
    "en": "ECU battery type"
   },
   "legacy": {
    "jet": "ecu_art"
   },
   "kind": "choice",
   "initial": "1",
   "options": [
    {
     "value": "1",
     "name": {
      "de": "LiPo",
      "en": "LiPo"
     }
    },
    {
     "value": "2",
     "name": {
      "de": "LiFe",
      "en": "LiFe"
     }
    },
    {
     "value": "3",
     "name": {
      "de": "Li-Ion",
      "en": "Li-Ion"
     }
    },
    {
     "value": "4",
     "name": {
      "de": "NiMH",
      "en": "NiMH"
     }
    }
   ]
  },
  {
   "id": "ecuCells",
   "name": {
    "de": "ECU-Akku Zellen",
    "en": "ECU battery cells"
   },
   "legacy": {
    "jet": "ecu_zellen"
   },
   "kind": "number",
   "initial": 2,
   "min": 1,
   "max": 6,
   "step": 1,
   "unit": "S"
  },
  {
   "id": "jetTank",
   "name": {
    "de": "Tankgrösse",
    "en": "Tank size"
   },
   "legacy": {
    "jet": "tank"
   },
   "kind": "number",
   "initial": 0,
   "min": 0,
   "max": 50000,
   "step": 100,
   "unit": "ml"
  }
 ],
 "glider": [
  {
   "id": "gliderKind",
   "name": {
    "de": "Modellart",
    "en": "Model type"
   },
   "legacy": {
    "glider": "modell"
   },
   "kind": "choice",
   "initial": "1",
   "options": [
    {
     "value": "1",
     "name": {
      "de": "Segler",
      "en": "Glider"
     }
    },
    {
     "value": "2",
     "name": {
      "de": "E-Segler",
      "en": "E-glider"
     }
    }
   ]
  },
  {
   "id": "releaseSource",
   "name": {
    "de": "Ausklinkhöhe aus",
    "en": "Release height from"
   },
   "legacy": {
    "glider": "ak_quelle"
   },
   "kind": "choice",
   "initial": "1",
   "options": [
    {
     "value": "1",
     "name": {
      "de": "automatisch",
      "en": "automatic"
     }
    },
    {
     "value": "2",
     "name": {
      "de": "Schleppkupplung",
      "en": "Tow release"
     }
    },
    {
     "value": "3",
     "name": {
      "de": "Motor aus",
      "en": "Motor off"
     }
    },
    {
     "value": "4",
     "name": {
      "de": "höchster Punkt",
      "en": "highest point"
     }
    }
   ]
  },
  {
   "id": "gliderCapacity",
   "name": {
    "de": "Antrieb: Kapazität",
    "en": "Motor: capacity"
   },
   "legacy": {
    "glider": "kap"
   },
   "kind": "number",
   "initial": 0,
   "min": 0,
   "max": 20000,
   "step": 100,
   "unit": "mAh",
   "when": [
    "gliderKind",
    "2"
   ]
  },
  {
   "id": "rxPack",
   "name": {
    "de": "Empfängerakku",
    "en": "Receiver battery"
   },
   "kind": "choice",
   "initial": "1:2",
   "options": [
    {
     "value": "1:2",
     "name": {
      "de": "2S LiPo",
      "en": "2S LiPo"
     }
    },
    {
     "value": "2:2",
     "name": {
      "de": "2S LiHV",
      "en": "2S LiHV"
     }
    },
    {
     "value": "3:2",
     "name": {
      "de": "2S LiFe",
      "en": "2S LiFe"
     }
    },
    {
     "value": "4:2",
     "name": {
      "de": "2S Li-Ion",
      "en": "2S Li-Ion"
     }
    },
    {
     "value": "1:1",
     "name": {
      "de": "1S LiPo",
      "en": "1S LiPo"
     }
    },
    {
     "value": "5:4",
     "name": {
      "de": "4 Zellen NiMH",
      "en": "4 cells NiMH"
     }
    },
    {
     "value": "5:5",
     "name": {
      "de": "5 Zellen NiMH",
      "en": "5 cells NiMH"
     }
    }
   ],
   "legacy": {}
  }
 ],
 "dlg": [
  {
   "id": "launchDetection",
   "name": {
    "de": "Start erkennen",
    "en": "Detect launch"
   },
   "legacy": {
    "dlg": "start_art"
   },
   "kind": "choice",
   "initial": "1",
   "options": [
    {
     "value": "1",
     "name": {
      "de": "automatisch",
      "en": "automatic"
     }
    },
    {
     "value": "2",
     "name": {
      "de": "Schalter",
      "en": "switch"
     }
    }
   ]
  },
  {
   "id": "landingDetection",
   "name": {
    "de": "Landung erkennen",
    "en": "Detect landing"
   },
   "legacy": {
    "dlg": "land_art"
   },
   "kind": "choice",
   "initial": "1",
   "options": [
    {
     "value": "1",
     "name": {
      "de": "automatisch",
      "en": "automatic"
     }
    },
    {
     "value": "2",
     "name": {
      "de": "Schalter",
      "en": "switch"
     }
    }
   ]
  },
  {
   "id": "launchEnd",
   "name": {
    "de": "Wurf endet bei",
    "en": "Launch ends at"
   },
   "legacy": {
    "dlg": "wurf_ende"
   },
   "kind": "choice",
   "initial": "1",
   "options": [
    {
     "value": "1",
     "name": {
      "de": "automatisch",
      "en": "automatic"
     }
    },
    {
     "value": "2",
     "name": {
      "de": "Schalter aus",
      "en": "switch off"
     }
    },
    {
     "value": "3",
     "name": {
      "de": "Flugphase verlassen",
      "en": "leaving flight mode"
     }
    }
   ]
  },
  {
   "id": "launchPhase",
   "name": {
    "de": "Flugphase Nr.",
    "en": "Flight mode no."
   },
   "legacy": {
    "dlg": "wurf_phase"
   },
   "kind": "number",
   "initial": 2,
   "min": 1,
   "max": 8,
   "step": 1,
   "unit": "",
   "when": [
    "launchEnd",
    "3"
   ]
  },
  {
   "id": "task",
   "name": {
    "de": "Aufgabe",
    "en": "Task"
   },
   "legacy": {
    "dlg": "aufgabe"
   },
   "kind": "choice",
   "initial": "1",
   "options": [
    {
     "value": "1",
     "name": {
      "de": "A 7 min",
      "en": "A 7 min"
     }
    },
    {
     "value": "2",
     "name": {
      "de": "A 10 min",
      "en": "A 10 min"
     }
    },
    {
     "value": "3",
     "name": {
      "de": "B 10 min",
      "en": "B 10 min"
     }
    },
    {
     "value": "4",
     "name": {
      "de": "B 7 min",
      "en": "B 7 min"
     }
    },
    {
     "value": "5",
     "name": {
      "de": "C",
      "en": "C"
     }
    },
    {
     "value": "6",
     "name": {
      "de": "D",
      "en": "D"
     }
    },
    {
     "value": "7",
     "name": {
      "de": "E 10 min",
      "en": "E 10 min"
     }
    },
    {
     "value": "8",
     "name": {
      "de": "E 15 min",
      "en": "E 15 min"
     }
    },
    {
     "value": "9",
     "name": {
      "de": "F",
      "en": "F"
     }
    },
    {
     "value": "10",
     "name": {
      "de": "G",
      "en": "G"
     }
    },
    {
     "value": "11",
     "name": {
      "de": "H",
      "en": "H"
     }
    },
    {
     "value": "12",
     "name": {
      "de": "I",
      "en": "I"
     }
    },
    {
     "value": "13",
     "name": {
      "de": "J",
      "en": "J"
     }
    },
    {
     "value": "14",
     "name": {
      "de": "K",
      "en": "K"
     }
    },
    {
     "value": "15",
     "name": {
      "de": "L",
      "en": "L"
     }
    },
    {
     "value": "16",
     "name": {
      "de": "M",
      "en": "M"
     }
    },
    {
     "value": "17",
     "name": {
      "de": "N",
      "en": "N"
     }
    }
   ]
  },
  {
   "id": "pokerTarget",
   "name": {
    "de": "Poker Zielzeit",
    "en": "Poker target time"
   },
   "legacy": {
    "dlg": "poker_ziel"
   },
   "kind": "number",
   "initial": 60,
   "min": 5,
   "max": 900,
   "step": 5,
   "unit": "s"
  },
  {
   "id": "phaseColor1",
   "name": {
    "de": "Phase 1: Farbe",
    "en": "Mode 1: colour"
   },
   "legacy": {
    "dlg": "fp1"
   },
   "kind": "choice",
   "initial": "2",
   "options": [
    {
     "value": "1",
     "name": {
      "de": "Grau",
      "en": "Grey"
     }
    },
    {
     "value": "2",
     "name": {
      "de": "Grün",
      "en": "Green"
     }
    },
    {
     "value": "3",
     "name": {
      "de": "Blau",
      "en": "Blue"
     }
    },
    {
     "value": "4",
     "name": {
      "de": "Gelb",
      "en": "Yellow"
     }
    },
    {
     "value": "5",
     "name": {
      "de": "Lila",
      "en": "Purple"
     }
    },
    {
     "value": "6",
     "name": {
      "de": "Türkis",
      "en": "Teal"
     }
    },
    {
     "value": "7",
     "name": {
      "de": "Rosa",
      "en": "Pink"
     }
    },
    {
     "value": "8",
     "name": {
      "de": "Weiss",
      "en": "White"
     }
    }
   ],
   "compact": true
  },
  {
   "id": "phaseColor2",
   "name": {
    "de": "Phase 2: Farbe",
    "en": "Mode 2: colour"
   },
   "legacy": {
    "dlg": "fp2"
   },
   "kind": "choice",
   "initial": "4",
   "options": [
    {
     "value": "1",
     "name": {
      "de": "Grau",
      "en": "Grey"
     }
    },
    {
     "value": "2",
     "name": {
      "de": "Grün",
      "en": "Green"
     }
    },
    {
     "value": "3",
     "name": {
      "de": "Blau",
      "en": "Blue"
     }
    },
    {
     "value": "4",
     "name": {
      "de": "Gelb",
      "en": "Yellow"
     }
    },
    {
     "value": "5",
     "name": {
      "de": "Lila",
      "en": "Purple"
     }
    },
    {
     "value": "6",
     "name": {
      "de": "Türkis",
      "en": "Teal"
     }
    },
    {
     "value": "7",
     "name": {
      "de": "Rosa",
      "en": "Pink"
     }
    },
    {
     "value": "8",
     "name": {
      "de": "Weiss",
      "en": "White"
     }
    }
   ],
   "compact": true
  },
  {
   "id": "phaseColor3",
   "name": {
    "de": "Phase 3: Farbe",
    "en": "Mode 3: colour"
   },
   "legacy": {
    "dlg": "fp3"
   },
   "kind": "choice",
   "initial": "3",
   "options": [
    {
     "value": "1",
     "name": {
      "de": "Grau",
      "en": "Grey"
     }
    },
    {
     "value": "2",
     "name": {
      "de": "Grün",
      "en": "Green"
     }
    },
    {
     "value": "3",
     "name": {
      "de": "Blau",
      "en": "Blue"
     }
    },
    {
     "value": "4",
     "name": {
      "de": "Gelb",
      "en": "Yellow"
     }
    },
    {
     "value": "5",
     "name": {
      "de": "Lila",
      "en": "Purple"
     }
    },
    {
     "value": "6",
     "name": {
      "de": "Türkis",
      "en": "Teal"
     }
    },
    {
     "value": "7",
     "name": {
      "de": "Rosa",
      "en": "Pink"
     }
    },
    {
     "value": "8",
     "name": {
      "de": "Weiss",
      "en": "White"
     }
    }
   ],
   "compact": true
  },
  {
   "id": "phaseColor4",
   "name": {
    "de": "Phase 4: Farbe",
    "en": "Mode 4: colour"
   },
   "legacy": {
    "dlg": "fp4"
   },
   "kind": "choice",
   "initial": "5",
   "options": [
    {
     "value": "1",
     "name": {
      "de": "Grau",
      "en": "Grey"
     }
    },
    {
     "value": "2",
     "name": {
      "de": "Grün",
      "en": "Green"
     }
    },
    {
     "value": "3",
     "name": {
      "de": "Blau",
      "en": "Blue"
     }
    },
    {
     "value": "4",
     "name": {
      "de": "Gelb",
      "en": "Yellow"
     }
    },
    {
     "value": "5",
     "name": {
      "de": "Lila",
      "en": "Purple"
     }
    },
    {
     "value": "6",
     "name": {
      "de": "Türkis",
      "en": "Teal"
     }
    },
    {
     "value": "7",
     "name": {
      "de": "Rosa",
      "en": "Pink"
     }
    },
    {
     "value": "8",
     "name": {
      "de": "Weiss",
      "en": "White"
     }
    }
   ],
   "compact": true
  },
  {
   "id": "phaseColor5",
   "name": {
    "de": "Phase 5: Farbe",
    "en": "Mode 5: colour"
   },
   "legacy": {
    "dlg": "fp5"
   },
   "kind": "choice",
   "initial": "6",
   "options": [
    {
     "value": "1",
     "name": {
      "de": "Grau",
      "en": "Grey"
     }
    },
    {
     "value": "2",
     "name": {
      "de": "Grün",
      "en": "Green"
     }
    },
    {
     "value": "3",
     "name": {
      "de": "Blau",
      "en": "Blue"
     }
    },
    {
     "value": "4",
     "name": {
      "de": "Gelb",
      "en": "Yellow"
     }
    },
    {
     "value": "5",
     "name": {
      "de": "Lila",
      "en": "Purple"
     }
    },
    {
     "value": "6",
     "name": {
      "de": "Türkis",
      "en": "Teal"
     }
    },
    {
     "value": "7",
     "name": {
      "de": "Rosa",
      "en": "Pink"
     }
    },
    {
     "value": "8",
     "name": {
      "de": "Weiss",
      "en": "White"
     }
    }
   ],
   "compact": true
  },
  {
   "id": "phaseColor6",
   "name": {
    "de": "Phase 6: Farbe",
    "en": "Mode 6: colour"
   },
   "legacy": {
    "dlg": "fp6"
   },
   "kind": "choice",
   "initial": "7",
   "options": [
    {
     "value": "1",
     "name": {
      "de": "Grau",
      "en": "Grey"
     }
    },
    {
     "value": "2",
     "name": {
      "de": "Grün",
      "en": "Green"
     }
    },
    {
     "value": "3",
     "name": {
      "de": "Blau",
      "en": "Blue"
     }
    },
    {
     "value": "4",
     "name": {
      "de": "Gelb",
      "en": "Yellow"
     }
    },
    {
     "value": "5",
     "name": {
      "de": "Lila",
      "en": "Purple"
     }
    },
    {
     "value": "6",
     "name": {
      "de": "Türkis",
      "en": "Teal"
     }
    },
    {
     "value": "7",
     "name": {
      "de": "Rosa",
      "en": "Pink"
     }
    },
    {
     "value": "8",
     "name": {
      "de": "Weiss",
      "en": "White"
     }
    }
   ],
   "compact": true
  },
  {
   "id": "phaseColor7",
   "name": {
    "de": "Phase 7: Farbe",
    "en": "Mode 7: colour"
   },
   "legacy": {
    "dlg": "fp7"
   },
   "kind": "choice",
   "initial": "8",
   "options": [
    {
     "value": "1",
     "name": {
      "de": "Grau",
      "en": "Grey"
     }
    },
    {
     "value": "2",
     "name": {
      "de": "Grün",
      "en": "Green"
     }
    },
    {
     "value": "3",
     "name": {
      "de": "Blau",
      "en": "Blue"
     }
    },
    {
     "value": "4",
     "name": {
      "de": "Gelb",
      "en": "Yellow"
     }
    },
    {
     "value": "5",
     "name": {
      "de": "Lila",
      "en": "Purple"
     }
    },
    {
     "value": "6",
     "name": {
      "de": "Türkis",
      "en": "Teal"
     }
    },
    {
     "value": "7",
     "name": {
      "de": "Rosa",
      "en": "Pink"
     }
    },
    {
     "value": "8",
     "name": {
      "de": "Weiss",
      "en": "White"
     }
    }
   ],
   "compact": true
  },
  {
   "id": "phaseColor8",
   "name": {
    "de": "Phase 8: Farbe",
    "en": "Mode 8: colour"
   },
   "legacy": {
    "dlg": "fp8"
   },
   "kind": "choice",
   "initial": "1",
   "options": [
    {
     "value": "1",
     "name": {
      "de": "Grau",
      "en": "Grey"
     }
    },
    {
     "value": "2",
     "name": {
      "de": "Grün",
      "en": "Green"
     }
    },
    {
     "value": "3",
     "name": {
      "de": "Blau",
      "en": "Blue"
     }
    },
    {
     "value": "4",
     "name": {
      "de": "Gelb",
      "en": "Yellow"
     }
    },
    {
     "value": "5",
     "name": {
      "de": "Lila",
      "en": "Purple"
     }
    },
    {
     "value": "6",
     "name": {
      "de": "Türkis",
      "en": "Teal"
     }
    },
    {
     "value": "7",
     "name": {
      "de": "Rosa",
      "en": "Pink"
     }
    },
    {
     "value": "8",
     "name": {
      "de": "Weiss",
      "en": "White"
     }
    }
   ],
   "compact": true
  },
  {
   "id": "phaseVoice1",
   "name": {
    "de": "Phase 1: Ansage",
    "en": "Mode 1: voice"
   },
   "legacy": {
    "dlg": "pa1"
   },
   "kind": "choice",
   "initial": "0",
   "options": [
    {
     "value": "0",
     "name": {
      "de": "automatisch",
      "en": "automatic"
     }
    },
    {
     "value": "1",
     "name": {
      "de": "Start",
      "en": "Launch"
     }
    },
    {
     "value": "2",
     "name": {
      "de": "Zoom",
      "en": "Zoom"
     }
    },
    {
     "value": "3",
     "name": {
      "de": "Speed",
      "en": "Speed"
     }
    },
    {
     "value": "4",
     "name": {
      "de": "Thermik",
      "en": "Thermal"
     }
    },
    {
     "value": "5",
     "name": {
      "de": "Strecke",
      "en": "Cruise"
     }
    },
    {
     "value": "6",
     "name": {
      "de": "Landung",
      "en": "Landing"
     }
    },
    {
     "value": "7",
     "name": {
      "de": "Normal",
      "en": "Normal"
     }
    },
    {
     "value": "8",
     "name": {
      "de": "aus",
      "en": "off"
     }
    }
   ],
   "compact": true
  },
  {
   "id": "phaseVoice2",
   "name": {
    "de": "Phase 2: Ansage",
    "en": "Mode 2: voice"
   },
   "legacy": {
    "dlg": "pa2"
   },
   "kind": "choice",
   "initial": "0",
   "options": [
    {
     "value": "0",
     "name": {
      "de": "automatisch",
      "en": "automatic"
     }
    },
    {
     "value": "1",
     "name": {
      "de": "Start",
      "en": "Launch"
     }
    },
    {
     "value": "2",
     "name": {
      "de": "Zoom",
      "en": "Zoom"
     }
    },
    {
     "value": "3",
     "name": {
      "de": "Speed",
      "en": "Speed"
     }
    },
    {
     "value": "4",
     "name": {
      "de": "Thermik",
      "en": "Thermal"
     }
    },
    {
     "value": "5",
     "name": {
      "de": "Strecke",
      "en": "Cruise"
     }
    },
    {
     "value": "6",
     "name": {
      "de": "Landung",
      "en": "Landing"
     }
    },
    {
     "value": "7",
     "name": {
      "de": "Normal",
      "en": "Normal"
     }
    },
    {
     "value": "8",
     "name": {
      "de": "aus",
      "en": "off"
     }
    }
   ],
   "compact": true
  },
  {
   "id": "phaseVoice3",
   "name": {
    "de": "Phase 3: Ansage",
    "en": "Mode 3: voice"
   },
   "legacy": {
    "dlg": "pa3"
   },
   "kind": "choice",
   "initial": "0",
   "options": [
    {
     "value": "0",
     "name": {
      "de": "automatisch",
      "en": "automatic"
     }
    },
    {
     "value": "1",
     "name": {
      "de": "Start",
      "en": "Launch"
     }
    },
    {
     "value": "2",
     "name": {
      "de": "Zoom",
      "en": "Zoom"
     }
    },
    {
     "value": "3",
     "name": {
      "de": "Speed",
      "en": "Speed"
     }
    },
    {
     "value": "4",
     "name": {
      "de": "Thermik",
      "en": "Thermal"
     }
    },
    {
     "value": "5",
     "name": {
      "de": "Strecke",
      "en": "Cruise"
     }
    },
    {
     "value": "6",
     "name": {
      "de": "Landung",
      "en": "Landing"
     }
    },
    {
     "value": "7",
     "name": {
      "de": "Normal",
      "en": "Normal"
     }
    },
    {
     "value": "8",
     "name": {
      "de": "aus",
      "en": "off"
     }
    }
   ],
   "compact": true
  },
  {
   "id": "phaseVoice4",
   "name": {
    "de": "Phase 4: Ansage",
    "en": "Mode 4: voice"
   },
   "legacy": {
    "dlg": "pa4"
   },
   "kind": "choice",
   "initial": "0",
   "options": [
    {
     "value": "0",
     "name": {
      "de": "automatisch",
      "en": "automatic"
     }
    },
    {
     "value": "1",
     "name": {
      "de": "Start",
      "en": "Launch"
     }
    },
    {
     "value": "2",
     "name": {
      "de": "Zoom",
      "en": "Zoom"
     }
    },
    {
     "value": "3",
     "name": {
      "de": "Speed",
      "en": "Speed"
     }
    },
    {
     "value": "4",
     "name": {
      "de": "Thermik",
      "en": "Thermal"
     }
    },
    {
     "value": "5",
     "name": {
      "de": "Strecke",
      "en": "Cruise"
     }
    },
    {
     "value": "6",
     "name": {
      "de": "Landung",
      "en": "Landing"
     }
    },
    {
     "value": "7",
     "name": {
      "de": "Normal",
      "en": "Normal"
     }
    },
    {
     "value": "8",
     "name": {
      "de": "aus",
      "en": "off"
     }
    }
   ],
   "compact": true
  },
  {
   "id": "phaseVoice5",
   "name": {
    "de": "Phase 5: Ansage",
    "en": "Mode 5: voice"
   },
   "legacy": {
    "dlg": "pa5"
   },
   "kind": "choice",
   "initial": "0",
   "options": [
    {
     "value": "0",
     "name": {
      "de": "automatisch",
      "en": "automatic"
     }
    },
    {
     "value": "1",
     "name": {
      "de": "Start",
      "en": "Launch"
     }
    },
    {
     "value": "2",
     "name": {
      "de": "Zoom",
      "en": "Zoom"
     }
    },
    {
     "value": "3",
     "name": {
      "de": "Speed",
      "en": "Speed"
     }
    },
    {
     "value": "4",
     "name": {
      "de": "Thermik",
      "en": "Thermal"
     }
    },
    {
     "value": "5",
     "name": {
      "de": "Strecke",
      "en": "Cruise"
     }
    },
    {
     "value": "6",
     "name": {
      "de": "Landung",
      "en": "Landing"
     }
    },
    {
     "value": "7",
     "name": {
      "de": "Normal",
      "en": "Normal"
     }
    },
    {
     "value": "8",
     "name": {
      "de": "aus",
      "en": "off"
     }
    }
   ],
   "compact": true
  },
  {
   "id": "phaseVoice6",
   "name": {
    "de": "Phase 6: Ansage",
    "en": "Mode 6: voice"
   },
   "legacy": {
    "dlg": "pa6"
   },
   "kind": "choice",
   "initial": "0",
   "options": [
    {
     "value": "0",
     "name": {
      "de": "automatisch",
      "en": "automatic"
     }
    },
    {
     "value": "1",
     "name": {
      "de": "Start",
      "en": "Launch"
     }
    },
    {
     "value": "2",
     "name": {
      "de": "Zoom",
      "en": "Zoom"
     }
    },
    {
     "value": "3",
     "name": {
      "de": "Speed",
      "en": "Speed"
     }
    },
    {
     "value": "4",
     "name": {
      "de": "Thermik",
      "en": "Thermal"
     }
    },
    {
     "value": "5",
     "name": {
      "de": "Strecke",
      "en": "Cruise"
     }
    },
    {
     "value": "6",
     "name": {
      "de": "Landung",
      "en": "Landing"
     }
    },
    {
     "value": "7",
     "name": {
      "de": "Normal",
      "en": "Normal"
     }
    },
    {
     "value": "8",
     "name": {
      "de": "aus",
      "en": "off"
     }
    }
   ],
   "compact": true
  },
  {
   "id": "phaseVoice7",
   "name": {
    "de": "Phase 7: Ansage",
    "en": "Mode 7: voice"
   },
   "legacy": {
    "dlg": "pa7"
   },
   "kind": "choice",
   "initial": "0",
   "options": [
    {
     "value": "0",
     "name": {
      "de": "automatisch",
      "en": "automatic"
     }
    },
    {
     "value": "1",
     "name": {
      "de": "Start",
      "en": "Launch"
     }
    },
    {
     "value": "2",
     "name": {
      "de": "Zoom",
      "en": "Zoom"
     }
    },
    {
     "value": "3",
     "name": {
      "de": "Speed",
      "en": "Speed"
     }
    },
    {
     "value": "4",
     "name": {
      "de": "Thermik",
      "en": "Thermal"
     }
    },
    {
     "value": "5",
     "name": {
      "de": "Strecke",
      "en": "Cruise"
     }
    },
    {
     "value": "6",
     "name": {
      "de": "Landung",
      "en": "Landing"
     }
    },
    {
     "value": "7",
     "name": {
      "de": "Normal",
      "en": "Normal"
     }
    },
    {
     "value": "8",
     "name": {
      "de": "aus",
      "en": "off"
     }
    }
   ],
   "compact": true
  },
  {
   "id": "phaseVoice8",
   "name": {
    "de": "Phase 8: Ansage",
    "en": "Mode 8: voice"
   },
   "legacy": {
    "dlg": "pa8"
   },
   "kind": "choice",
   "initial": "0",
   "options": [
    {
     "value": "0",
     "name": {
      "de": "automatisch",
      "en": "automatic"
     }
    },
    {
     "value": "1",
     "name": {
      "de": "Start",
      "en": "Launch"
     }
    },
    {
     "value": "2",
     "name": {
      "de": "Zoom",
      "en": "Zoom"
     }
    },
    {
     "value": "3",
     "name": {
      "de": "Speed",
      "en": "Speed"
     }
    },
    {
     "value": "4",
     "name": {
      "de": "Thermik",
      "en": "Thermal"
     }
    },
    {
     "value": "5",
     "name": {
      "de": "Strecke",
      "en": "Cruise"
     }
    },
    {
     "value": "6",
     "name": {
      "de": "Landung",
      "en": "Landing"
     }
    },
    {
     "value": "7",
     "name": {
      "de": "Normal",
      "en": "Normal"
     }
    },
    {
     "value": "8",
     "name": {
      "de": "aus",
      "en": "off"
     }
    }
   ],
   "compact": true
  }
 ],
 "gas": [
  {
   "id": "engineKind",
   "name": {
    "de": "Gemischaufbereitung",
    "en": "Fuel system"
   },
   "kind": "choice",
   "initial": "ecu",
   "options": [
    {
     "value": "ecu",
     "name": {
      "de": "ECU / Einspritzer",
      "en": "ECU / injection"
     }
    },
    {
     "value": "carb",
     "name": {
      "de": "Vergaser",
      "en": "Carburettor"
     }
    }
   ],
   "legacy": {}
  },
  {
   "id": "cylinders",
   "name": {
    "de": "Anzahl Zylinder",
    "en": "Number of cylinders"
   },
   "legacy": {
    "gas_ecu": "zyl_anz"
   },
   "kind": "choice",
   "initial": "2",
   "options": [
    {
     "value": "1",
     "name": {
      "de": "1",
      "en": "1"
     }
    },
    {
     "value": "2",
     "name": {
      "de": "2",
      "en": "2"
     }
    },
    {
     "value": "3",
     "name": {
      "de": "3",
      "en": "3"
     }
    },
    {
     "value": "4",
     "name": {
      "de": "4",
      "en": "4"
     }
    },
    {
     "value": "5",
     "name": {
      "de": "5",
      "en": "5"
     }
    }
   ]
  },
  {
   "id": "gasTank",
   "name": {
    "de": "Tankinhalt",
    "en": "Tank capacity"
   },
   "legacy": {
    "gas_ecu": "tank"
   },
   "kind": "number",
   "initial": 0,
   "min": 0,
   "max": 20000,
   "step": 100,
   "unit": "ml"
  }
 ],
 "free": []
}

export const RECEIVER_EQUIPMENT: readonly EquipmentQuestion[] = [
 {
  "id": "band",
  "name": {
   "de": "Funkband",
   "en": "Radio band"
  },
  "kind": "choice",
  "initial": "24",
  "options": [
   {
    "value": "24",
    "name": {
     "de": "2,4 GHz",
     "en": "2.4 GHz"
    }
   },
   {
    "value": "900",
    "name": {
     "de": "900 MHz",
     "en": "900 MHz"
    }
   },
   {
    "value": "24+900",
    "name": {
     "de": "2,4 GHz und 900 MHz",
     "en": "2.4 GHz and 900 MHz"
    }
   }
  ],
  "legacy": {}
 },
 {
  "id": "receivers",
  "name": {
   "de": "Anzahl Empfänger",
   "en": "Number of receivers"
  },
  "kind": "choice",
  "initial": "1",
  "options": [
   {
    "value": "1",
    "name": {
     "de": "1",
     "en": "1"
    }
   },
   {
    "value": "2",
    "name": {
     "de": "2",
     "en": "2"
    }
   },
   {
    "value": "3",
    "name": {
     "de": "3",
     "en": "3"
    }
   }
  ],
  "legacy": {}
 },
 {
  "id": "externalModule",
  "name": {
   "de": "Zusätzlich externes Modul mit eigenem Empfänger",
   "en": "Additional external module with its own receiver"
  },
  "kind": "choice",
  "initial": "no",
  "options": [
   {
    "value": "no",
    "name": {
     "de": "nein",
     "en": "no"
    }
   },
   {
    "value": "yes",
    "name": {
     "de": "ja",
     "en": "yes"
    }
   }
  ],
  "legacy": {}
 }
]

export const TEMPLATES: readonly PageTemplate[] = [
 {
  "id": "electric-sport",
  "model": "electric",
  "name": {
   "de": "Sport und Scale",
   "en": "Sport and scale"
  },
  "tiles": [
   {
    "value": "batteryPct",
    "view": "bar",
    "x": 0,
    "y": 0,
    "w": 12,
    "h": 6
   },
   {
    "value": "cellVoltage",
    "view": "ring",
    "x": 12,
    "y": 0,
    "w": 6,
    "h": 6
   },
   {
    "value": "flightTime",
    "view": "ring",
    "x": 18,
    "y": 0,
    "w": 6,
    "h": 6
   },
   {
    "value": "usedMah",
    "view": "bar",
    "x": 0,
    "y": 6,
    "w": 6,
    "h": 6
   },
   {
    "value": "current",
    "view": "number",
    "x": 6,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "bec",
    "view": "number",
    "x": 12,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "linkQuality",
    "view": "number",
    "x": 18,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "escTemp",
    "view": "number",
    "x": 6,
    "y": 9,
    "w": 6,
    "h": 3
   },
   {
    "value": "packVoltage",
    "view": "number",
    "x": 12,
    "y": 9,
    "w": 6,
    "h": 3
   },
   {
    "value": "vfr24",
    "view": "number",
    "x": 18,
    "y": 9,
    "w": 6,
    "h": 3
   }
  ]
 },
 {
  "id": "electric-aerobatic",
  "model": "electric",
  "name": {
   "de": "Kunstflug und 3D",
   "en": "Aerobatics and 3D"
  },
  "tiles": [
   {
    "value": "current",
    "view": "number",
    "x": 0,
    "y": 0,
    "w": 18,
    "h": 6
   },
   {
    "value": "batteryPct",
    "view": "ring",
    "x": 18,
    "y": 0,
    "w": 6,
    "h": 6
   },
   {
    "value": "escTemp",
    "view": "bar",
    "x": 0,
    "y": 6,
    "w": 6,
    "h": 6
   },
   {
    "value": "cellVoltage",
    "view": "number",
    "x": 6,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "flightTime",
    "view": "number",
    "x": 12,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "rpm",
    "view": "number",
    "x": 18,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "power",
    "view": "number",
    "x": 6,
    "y": 9,
    "w": 6,
    "h": 3
   },
   {
    "value": "bec",
    "view": "number",
    "x": 12,
    "y": 9,
    "w": 6,
    "h": 3
   },
   {
    "value": "linkQuality",
    "view": "number",
    "x": 18,
    "y": 9,
    "w": 6,
    "h": 3
   }
  ]
 },
 {
  "id": "electric-speed",
  "model": "electric",
  "name": {
   "de": "Speed und Hotliner",
   "en": "Speed and hotliner"
  },
  "tiles": [
   {
    "value": "speed",
    "view": "number",
    "x": 0,
    "y": 0,
    "w": 12,
    "h": 6
   },
   {
    "value": "power",
    "view": "number",
    "x": 12,
    "y": 0,
    "w": 12,
    "h": 6
   },
   {
    "value": "batteryPct",
    "view": "bar",
    "x": 0,
    "y": 6,
    "w": 6,
    "h": 6
   },
   {
    "value": "current",
    "view": "number",
    "x": 6,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "cellVoltage",
    "view": "number",
    "x": 12,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "escTemp",
    "view": "number",
    "x": 18,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "energy",
    "view": "number",
    "x": 6,
    "y": 9,
    "w": 6,
    "h": 3
   },
   {
    "value": "flightTime",
    "view": "number",
    "x": 12,
    "y": 9,
    "w": 6,
    "h": 3
   },
   {
    "value": "linkQuality",
    "view": "number",
    "x": 18,
    "y": 9,
    "w": 6,
    "h": 3
   }
  ]
 },
 {
  "id": "electric-fpv",
  "model": "electric",
  "name": {
   "de": "FPV und Weitstrecke",
   "en": "FPV and long range"
  },
  "tiles": [
   {
    "value": "vfr24",
    "view": "ring",
    "x": 0,
    "y": 0,
    "w": 6,
    "h": 6
   },
   {
    "value": "vfr900",
    "view": "ring",
    "x": 6,
    "y": 0,
    "w": 6,
    "h": 6
   },
   {
    "value": "linkQuality",
    "view": "ring",
    "x": 12,
    "y": 0,
    "w": 6,
    "h": 6
   },
   {
    "value": "batteryPct",
    "view": "ring",
    "x": 18,
    "y": 0,
    "w": 6,
    "h": 6
   },
   {
    "value": "altitude",
    "view": "number",
    "x": 0,
    "y": 6,
    "w": 12,
    "h": 6
   },
   {
    "value": "speed",
    "view": "number",
    "x": 12,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "usedMah",
    "view": "number",
    "x": 18,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "cellVoltage",
    "view": "number",
    "x": 12,
    "y": 9,
    "w": 6,
    "h": 3
   },
   {
    "value": "flightTime",
    "view": "number",
    "x": 18,
    "y": 9,
    "w": 6,
    "h": 3
   }
  ]
 },
 {
  "id": "electric-twin",
  "model": "electric",
  "name": {
   "de": "Zwei Antriebsakkus",
   "en": "Two flight batteries"
  },
  "tiles": [
   {
    "value": "batteryPct",
    "view": "bar",
    "x": 0,
    "y": 0,
    "w": 12,
    "h": 6
   },
   {
    "value": "battery2Pct",
    "view": "bar",
    "x": 12,
    "y": 0,
    "w": 12,
    "h": 6
   },
   {
    "value": "flightTime",
    "view": "bar",
    "x": 0,
    "y": 6,
    "w": 6,
    "h": 6
   },
   {
    "value": "cellVoltage",
    "view": "number",
    "x": 6,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "cell2Voltage",
    "view": "number",
    "x": 12,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "current",
    "view": "number",
    "x": 18,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "packVoltage",
    "view": "number",
    "x": 6,
    "y": 9,
    "w": 6,
    "h": 3
   },
   {
    "value": "pack2Voltage",
    "view": "number",
    "x": 12,
    "y": 9,
    "w": 6,
    "h": 3
   },
   {
    "value": "linkQuality",
    "view": "number",
    "x": 18,
    "y": 9,
    "w": 6,
    "h": 3
   }
  ]
 },
 {
  "id": "heli-allround",
  "model": "heli",
  "name": {
   "de": "3D und Scale",
   "en": "3D and scale"
  },
  "tiles": [
   {
    "value": "rpm",
    "view": "number",
    "x": 0,
    "y": 0,
    "w": 12,
    "h": 6
   },
   {
    "value": "batteryPct",
    "view": "ring",
    "x": 12,
    "y": 0,
    "w": 6,
    "h": 6
   },
   {
    "value": "cellVoltage",
    "view": "ring",
    "x": 18,
    "y": 0,
    "w": 6,
    "h": 6
   },
   {
    "value": "governor",
    "view": "status",
    "x": 0,
    "y": 6,
    "w": 12,
    "h": 3
   },
   {
    "value": "flightTime",
    "view": "number",
    "x": 0,
    "y": 9,
    "w": 12,
    "h": 3
   },
   {
    "value": "current",
    "view": "number",
    "x": 12,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "escTemp",
    "view": "number",
    "x": 18,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "bec",
    "view": "number",
    "x": 12,
    "y": 9,
    "w": 6,
    "h": 3
   },
   {
    "value": "flights",
    "view": "number",
    "x": 18,
    "y": 9,
    "w": 6,
    "h": 3
   }
  ]
 },
 {
  "id": "heli-contest",
  "model": "heli",
  "name": {
   "de": "Wettbewerb",
   "en": "Contest"
  },
  "tiles": [
   {
    "value": "flightTime",
    "view": "number",
    "x": 0,
    "y": 0,
    "w": 12,
    "h": 6
   },
   {
    "value": "batteryPct",
    "view": "ring",
    "x": 12,
    "y": 0,
    "w": 6,
    "h": 6
   },
   {
    "value": "rpm",
    "view": "ring",
    "x": 18,
    "y": 0,
    "w": 6,
    "h": 6
   },
   {
    "value": "governor",
    "view": "status",
    "x": 0,
    "y": 6,
    "w": 12,
    "h": 6
   },
   {
    "value": "cellVoltage",
    "view": "number",
    "x": 12,
    "y": 6,
    "w": 6,
    "h": 6
   },
   {
    "value": "escTemp",
    "view": "number",
    "x": 18,
    "y": 6,
    "w": 6,
    "h": 6
   }
  ]
 },
 {
  "id": "jet-sport",
  "model": "jet",
  "name": {
   "de": "Sport",
   "en": "Sport"
  },
  "tiles": [
   {
    "value": "fuelPct",
    "view": "bar",
    "x": 0,
    "y": 0,
    "w": 12,
    "h": 6
   },
   {
    "value": "egt",
    "view": "ring",
    "x": 12,
    "y": 0,
    "w": 6,
    "h": 6
   },
   {
    "value": "turbineRpm",
    "view": "ring",
    "x": 18,
    "y": 0,
    "w": 6,
    "h": 6
   },
   {
    "value": "ecuBattery",
    "view": "bar",
    "x": 0,
    "y": 6,
    "w": 6,
    "h": 6
   },
   {
    "value": "turbineState",
    "view": "status",
    "x": 6,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "engineTime",
    "view": "number",
    "x": 12,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "rxBattery",
    "view": "number",
    "x": 18,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "pump",
    "view": "number",
    "x": 6,
    "y": 9,
    "w": 6,
    "h": 3
   },
   {
    "value": "fuelMl",
    "view": "number",
    "x": 12,
    "y": 9,
    "w": 6,
    "h": 3
   },
   {
    "value": "signalDb",
    "view": "number",
    "x": 18,
    "y": 9,
    "w": 6,
    "h": 3
   }
  ]
 },
 {
  "id": "jet-large",
  "model": "jet",
  "name": {
   "de": "Grossjet, zwei Empfänger",
   "en": "Large jet, two receivers"
  },
  "tiles": [
   {
    "value": "signalDb",
    "view": "ring",
    "x": 0,
    "y": 0,
    "w": 6,
    "h": 6
   },
   {
    "value": "signal2Db",
    "view": "ring",
    "x": 6,
    "y": 0,
    "w": 6,
    "h": 6
   },
   {
    "value": "rxBattery",
    "view": "ring",
    "x": 12,
    "y": 0,
    "w": 6,
    "h": 6
   },
   {
    "value": "rxBattery2",
    "view": "ring",
    "x": 18,
    "y": 0,
    "w": 6,
    "h": 6
   },
   {
    "value": "fuelPct",
    "view": "bar",
    "x": 0,
    "y": 6,
    "w": 6,
    "h": 6
   },
   {
    "value": "egt",
    "view": "number",
    "x": 6,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "turbineRpm",
    "view": "number",
    "x": 12,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "turbineState",
    "view": "status",
    "x": 18,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "engineTime",
    "view": "number",
    "x": 6,
    "y": 9,
    "w": 6,
    "h": 3
   },
   {
    "value": "ecuBattery",
    "view": "number",
    "x": 12,
    "y": 9,
    "w": 6,
    "h": 3
   },
   {
    "value": "speed",
    "view": "number",
    "x": 18,
    "y": 9,
    "w": 6,
    "h": 3
   }
  ]
 },
 {
  "id": "jet-turboprop",
  "model": "jet",
  "name": {
   "de": "Turboprop, Turbinen-Heli",
   "en": "Turboprop, turbine heli"
  },
  "tiles": [
   {
    "value": "shaftRpm",
    "view": "number",
    "x": 0,
    "y": 0,
    "w": 12,
    "h": 6
   },
   {
    "value": "fuelPct",
    "view": "bar",
    "x": 12,
    "y": 0,
    "w": 12,
    "h": 6
   },
   {
    "value": "egt",
    "view": "bar",
    "x": 0,
    "y": 6,
    "w": 6,
    "h": 6
   },
   {
    "value": "turbineRpm",
    "view": "number",
    "x": 6,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "turbineState",
    "view": "status",
    "x": 12,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "ecuBattery",
    "view": "number",
    "x": 18,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "engineTime",
    "view": "number",
    "x": 6,
    "y": 9,
    "w": 6,
    "h": 3
   },
   {
    "value": "rxBattery",
    "view": "number",
    "x": 12,
    "y": 9,
    "w": 6,
    "h": 3
   },
   {
    "value": "signalDb",
    "view": "number",
    "x": 18,
    "y": 9,
    "w": 6,
    "h": 3
   }
  ]
 },
 {
  "id": "glider-thermal",
  "model": "glider",
  "name": {
   "de": "Thermik, Hang, Schlepp",
   "en": "Thermal, slope, tow"
  },
  "tiles": [
   {
    "value": "vario",
    "view": "number",
    "x": 0,
    "y": 0,
    "w": 18,
    "h": 6
   },
   {
    "value": "altitude",
    "view": "ring",
    "x": 18,
    "y": 0,
    "w": 6,
    "h": 6
   },
   {
    "value": "climbAverage",
    "view": "number",
    "x": 0,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "thermalGain",
    "view": "number",
    "x": 6,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "altitudeMax",
    "view": "number",
    "x": 12,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "flightTime",
    "view": "number",
    "x": 18,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "releaseHeight",
    "view": "number",
    "x": 0,
    "y": 9,
    "w": 6,
    "h": 3
   },
   {
    "value": "speed",
    "view": "number",
    "x": 6,
    "y": 9,
    "w": 6,
    "h": 3
   },
   {
    "value": "rxBattery",
    "view": "number",
    "x": 12,
    "y": 9,
    "w": 6,
    "h": 3
   },
   {
    "value": "signalPct",
    "view": "number",
    "x": 18,
    "y": 9,
    "w": 6,
    "h": 3
   }
  ]
 },
 {
  "id": "glider-contest",
  "model": "glider",
  "name": {
   "de": "Wettbewerb",
   "en": "Contest"
  },
  "tiles": [
   {
    "value": "flightTime",
    "view": "number",
    "x": 0,
    "y": 0,
    "w": 12,
    "h": 6
   },
   {
    "value": "engineTime",
    "view": "number",
    "x": 12,
    "y": 0,
    "w": 12,
    "h": 6
   },
   {
    "value": "rxBattery",
    "view": "ring",
    "x": 0,
    "y": 6,
    "w": 12,
    "h": 6
   },
   {
    "value": "signalPct",
    "view": "ring",
    "x": 12,
    "y": 6,
    "w": 12,
    "h": 6
   }
  ]
 },
 {
  "id": "glider-electric",
  "model": "glider",
  "name": {
   "de": "E-Segler, FES",
   "en": "Electric glider, FES"
  },
  "tiles": [
   {
    "value": "batteryPct",
    "view": "ring",
    "x": 0,
    "y": 0,
    "w": 6,
    "h": 6
   },
   {
    "value": "cellVoltage",
    "view": "ring",
    "x": 6,
    "y": 0,
    "w": 6,
    "h": 6
   },
   {
    "value": "engineTime",
    "view": "number",
    "x": 12,
    "y": 0,
    "w": 6,
    "h": 6
   },
   {
    "value": "altitude",
    "view": "ring",
    "x": 18,
    "y": 0,
    "w": 6,
    "h": 6
   },
   {
    "value": "vario",
    "view": "number",
    "x": 0,
    "y": 6,
    "w": 12,
    "h": 6
   },
   {
    "value": "current",
    "view": "number",
    "x": 12,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "usedMah",
    "view": "number",
    "x": 18,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "flightTime",
    "view": "number",
    "x": 12,
    "y": 9,
    "w": 6,
    "h": 3
   },
   {
    "value": "signalPct",
    "view": "number",
    "x": 18,
    "y": 9,
    "w": 6,
    "h": 3
   }
  ]
 },
 {
  "id": "dlg-training",
  "model": "dlg",
  "name": {
   "de": "Wurftraining",
   "en": "Launch training"
  },
  "tiles": [
   {
    "value": "launchHeight",
    "view": "number",
    "x": 0,
    "y": 0,
    "w": 12,
    "h": 6
   },
   {
    "value": "launchBest",
    "view": "ring",
    "x": 12,
    "y": 0,
    "w": 6,
    "h": 6
   },
   {
    "value": "vario",
    "view": "ring",
    "x": 18,
    "y": 0,
    "w": 6,
    "h": 6
   },
   {
    "value": "altitude",
    "view": "number",
    "x": 0,
    "y": 6,
    "w": 12,
    "h": 6
   },
   {
    "value": "flightTime",
    "view": "number",
    "x": 12,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "launches",
    "view": "number",
    "x": 18,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "rxBattery",
    "view": "number",
    "x": 12,
    "y": 9,
    "w": 6,
    "h": 3
   },
   {
    "value": "signalPct",
    "view": "number",
    "x": 18,
    "y": 9,
    "w": 6,
    "h": 3
   }
  ]
 },
 {
  "id": "gas-single",
  "model": "gas",
  "name": {
   "de": "Ein- und Zweizylinder",
   "en": "One and two cylinders"
  },
  "tiles": [
   {
    "value": "rpm",
    "view": "number",
    "x": 0,
    "y": 0,
    "w": 12,
    "h": 6
   },
   {
    "value": "cylinderMax",
    "view": "ring",
    "x": 12,
    "y": 0,
    "w": 6,
    "h": 6
   },
   {
    "value": "fuelPct",
    "view": "ring",
    "x": 18,
    "y": 0,
    "w": 6,
    "h": 6
   },
   {
    "value": "engineTime",
    "view": "number",
    "x": 0,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "cellVoltage",
    "view": "number",
    "x": 6,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "rxBattery",
    "view": "number",
    "x": 12,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "signalPct",
    "view": "number",
    "x": 18,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "fuelMl",
    "view": "number",
    "x": 0,
    "y": 9,
    "w": 6,
    "h": 3
   },
   {
    "value": "timeLeft",
    "view": "number",
    "x": 6,
    "y": 9,
    "w": 6,
    "h": 3
   },
   {
    "value": "cell2Voltage",
    "view": "number",
    "x": 12,
    "y": 9,
    "w": 6,
    "h": 3
   },
   {
    "value": "engineState",
    "view": "status",
    "x": 18,
    "y": 9,
    "w": 6,
    "h": 3
   }
  ]
 },
 {
  "id": "gas-multi",
  "model": "gas",
  "name": {
   "de": "Mehrzylinder",
   "en": "Multi cylinder"
  },
  "tiles": [
   {
    "value": "cylinderMax",
    "view": "cylinders",
    "x": 0,
    "y": 0,
    "w": 12,
    "h": 12
   },
   {
    "value": "rpm",
    "view": "ring",
    "x": 12,
    "y": 0,
    "w": 6,
    "h": 6
   },
   {
    "value": "fuelPct",
    "view": "ring",
    "x": 18,
    "y": 0,
    "w": 6,
    "h": 6
   },
   {
    "value": "cylinderDifference",
    "view": "number",
    "x": 12,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "engineTime",
    "view": "number",
    "x": 18,
    "y": 6,
    "w": 6,
    "h": 3
   },
   {
    "value": "cellVoltage",
    "view": "number",
    "x": 12,
    "y": 9,
    "w": 6,
    "h": 3
   },
   {
    "value": "rxBattery",
    "view": "number",
    "x": 18,
    "y": 9,
    "w": 6,
    "h": 3
   }
  ]
 }
]
