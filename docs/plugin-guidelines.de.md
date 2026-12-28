# Richtlinien für Plugins des Circle Menus

[English version](plugin-guidelines.md)

## Das Paket

Ein Plugin ist **eine ZIP-Datei**, höchstens 4 MB. Die Dateien liegen direkt darin (oder alle zusammen in
genau einem Ordner).

| Datei | Pflicht | Inhalt | Höchstens |
| --- | --- | --- | --- |
| `plugin.json` | ja | Was das Plugin ist und darf | 16 KB |
| `info.json` | ja | Wer es geschrieben hat, mit Kontakt | 16 KB |
| `main.js` | ja | Der Programmtext, alles in einer Datei | 2 MB |
| `preview.png` oder `preview.svg` | nein | Beispielbild, etwa 420 × 240 | 512 KB |
| `preview.en.png` oder `preview.en.svg` | nein | Dasselbe Bild mit englischer Beschriftung; Texte auf Englisch stehen in `plugin.json` unter `names`, `descriptions` und `detailTexts` (jeweils `{"en": "…"}`) | 512 KB |
| `README.md`, `LICENSE` | nein | Werden nicht installiert | 2 MB |

Andere Dateien und Unterordner werden abgelehnt. Alle Dateien außer `preview.png` sind UTF-8-Text.

## plugin.json

```json
{
  "id": "mt-mein-plugin",
  "name": "Mein Plugin",
  "version": "1.0.0",
  "description": "Ein Satz, was es tut.",
  "details": "Mehrere Sätze: was es kann und wie man es einrichtet.",
  "permissions": ["settingsPage"]
}
```

- `id`: beginnt mit `mt-`, nur Kleinbuchstaben, Ziffern und `-`, 6 bis 40 Zeichen.
- `name`: höchstens 60 Zeichen. `description`: höchstens 300 Zeichen.
- `version`: drei Zahlen, zum Beispiel `1.0.0`.
- `permissions`: nur `menu`, `settingsPage`, `programs`, `profiles`. Nur verlangen, was gebraucht wird.
- `details` (freiwillig): ausführliche Erklärung unter „Info“, höchstens 2000 Zeichen.
- `place`: veraltet und ohne Wirkung. In der Seitenleiste stehen alle Plugins mit eigener Seite fest unter „Plugins“.
- `names` (freiwillig): Name in anderen Sprachen, zum Beispiel `{ "en": "My Plugin" }`. `name` gilt auf
  Deutsch, `names.en` in allen anderen Sprachen.
- `icon` (freiwillig): Aufgaben-Symbol, eines von `apps`, `code`, `desktop`, `eye`, `folder`, `gear`, `group`,
  `keyboard`, `motion`, `palette`, `person`, `pie`, `rocket`, `save`, `search`, `size`.
- Weitere Felder sind nicht erlaubt.

## Aussehen

Jede Plugin-Seite bekommt die Gestaltung des Programms mit. Knöpfe, Eingabefelder und Regler sehen von selbst
richtig aus; für Karten und Zeilen gibt es die Klassen `expander`, `row`, `row-list`, `row-label`, `row-hint`,
`segmented` und `btn-solid`. Eigene Farben bitte über `var(--accent)`, `var(--muted)`, `var(--surface)`.

**Updates:** Eine höhere `version` mit derselben `id` ersetzt das installierte Plugin. Gefragt wird dabei nur,
wenn es neue Rechte verlangt oder sich `info.json` geändert hat. Gleiche und ältere Versionen werden
abgelehnt. Was das Plugin gespeichert hat, bleibt.

## info.json

```json
{ "name": "", "email": "", "discord": "", "website": "", "github": "" }
```

**Pflicht ist eine Kontaktmöglichkeit:** `email`, `discord` oder `website`. Ein GitHub-Link zählt nicht, weil man
darüber niemanden erreicht. Ohne Kontakt wird das Plugin nicht installiert. Alle anderen Felder dürfen leer sein;
ihre Zeile bleibt dann leer. `name` ist Name oder Künstlername. Je Feld höchstens 200 Zeichen. Die
Angaben werden als reiner Text angezeigt und von niemandem geprüft.

## main.js

Das Plugin läuft abgeschottet: kein Netz, keine Dateien, keine Programm-Schnittstelle, keine weiteren
Skripte nachladen. Es spricht nur über `window.menuTorte.call(frage, werte)`, das ein Promise liefert.

| Frage | Recht | Antwort oder Wirkung |
| --- | --- | --- |
| `app.info` | keines | `{ language, theme }` |
| `ui.resize` `{ height }` | keines | Höhe des Rahmens |
| `storage.get` / `storage.set` `{ value }` | keines | eigener Speicher, höchstens 256 KB |
| `menu.set` `{ model }` | `menu` | Felder des Circle Menus, siehe `src/plugins/menu-model.ts` |
| `programs.list` | `programs` | installierte Programme `{ name, path }` |
| `programs.launch` `{ path }` | `programs` | startet ein Programm aus dem Startmenü |
| `profiles.run` `{ request }` | `profiles` | Kategorien und Profile, siehe `src-tauri/src/plugin_profiles.rs` |
| `legacy.favorites` | `programs` | bisher eingebaute Favoriten |

Vorlage: `plugins/example/`.

## Gute Sitte (nicht automatisch prüfbar)

- Lesbarer Code; Kommentare erklären das Warum.
- Keine Versuche, den Rahmen zu verlassen: Das Plugin wird dann angehalten.
- Keine Daten sammeln, die für die Aufgabe nicht nötig sind.

## Haftung bei fremden Plugins

Plugins von anderen Entwicklern stammen nicht von mir, ich prüfe sie nicht und distanziere mich von
ihrem Inhalt. Für Schäden, Datenverlust oder andere Folgen durch fremde Plugins übernehme ich keine
Haftung. Installiere nur Plugins aus Quellen, denen du vertraust.
