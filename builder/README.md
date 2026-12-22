# Lua Builder

Baukasten für eigene Ethos-Anzeigen. Eigenes Programm und zugleich einbaubare Seite für die FrSky Suite (Angular 20.3, Material 20.2, ngx-translate 17).

| Paket | Inhalt |
|---|---|
| `@lua-builder/core` | Katalog, Projekt, Alarme, Auslastung, Zeichnung. Reines TypeScript, keine Abhängigkeiten |
| `@lua-builder/ui` | Seite und Assistent als Angular-Bibliothek |
| `projects/app`, `electron/` | eigenes Programm, dünne Hülle um die beiden Pakete |

## Starten

```
npm install
npm run bauen
npm test
npm start
```

## In die Suite einhängen

```ts
// Provider der Anwendung
provideLuaBuilder({ store: () => new MyProjectStore(), radio: () => myRadioPort })

// Route
{ path: 'lua-builder', loadChildren: () => import('@lua-builder/ui').then((m) => m.LUA_BUILDER_ROUTES) }
```

`ProjectStore` und `RadioPort` sind die einzigen Anschlüsse nach aussen (`projects/core/src/lib/ports.ts`). Texte liegen unter `LuaBuilder.…`, Farben kommen aus den `--fs-…`-Variablen.
