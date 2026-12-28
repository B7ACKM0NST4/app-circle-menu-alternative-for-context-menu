# Guidelines for Circle Menu plugins

[Deutsche Fassung](plugin-guidelines.de.md)

## The package

A plugin is **one ZIP file** of at most 4 MB. The files are directly inside it (or all together in exactly one
folder).

| File | Required | Content | Maximum |
| --- | --- | --- | --- |
| `plugin.json` | yes | What the plugin is and what it may do | 16 KB |
| `info.json` | yes | Who wrote it, with contact details | 16 KB |
| `main.js` | yes | The code, all in one file | 2 MB |
| `preview.png` or `preview.svg` | no | Preview image, about 420 × 240 | 512 KB |
| `preview.en.png` or `preview.en.svg` | no | The same image with English labels; English texts go into `plugin.json` under `names`, `descriptions` and `detailTexts` (each `{"en": "…"}`) | 512 KB |
| `README.md`, `LICENSE` | no | Not installed | 2 MB |

Other files and subfolders are rejected. All files except `preview.png` are UTF-8 text.

## plugin.json

```json
{
  "id": "mt-my-plugin",
  "name": "Mein Plugin",
  "version": "1.0.0",
  "description": "Ein Satz, was es tut.",
  "details": "Mehrere Sätze: was es kann und wie man es einrichtet.",
  "permissions": ["settingsPage"],
  "names": { "en": "My Plugin" },
  "descriptions": { "en": "One sentence about what it does." },
  "detailTexts": { "en": "Several sentences: what it can do and how to set it up." }
}
```

- `id`: starts with `mt-`, only lowercase letters, digits and `-`, 6 to 40 characters.
- `name`: at most 60 characters. `description`: at most 300 characters.
- `version`: three numbers, for example `1.0.0`.
- `permissions`: only `menu`, `settingsPage`, `programs`, `profiles`. Ask only for what you need.
- `details` (optional): longer explanation under "Info", at most 2000 characters.
- `place`: obsolete and without effect. All plugins with their own page are listed under "Plugins" in the sidebar.
- `names` (optional): name in other languages, for example `{ "en": "My Plugin" }`. `name` is used in German,
  `names.en` in all other languages.
- `icon` (optional): one of `apps`, `code`, `desktop`, `eye`, `folder`, `gear`, `group`, `keyboard`, `motion`,
  `palette`, `person`, `pie`, `rocket`, `save`, `search`, `size`.
- No other fields are allowed.

## Appearance

Every plugin page receives the styling of the program. Buttons, input fields and sliders look right by
themselves; for cards and rows there are the classes `expander`, `row`, `row-list`, `row-label`, `row-hint`,
`segmented` and `btn-solid`. For your own colors, please use `var(--accent)`, `var(--muted)` and `var(--surface)`.

**Updates:** a higher `version` with the same `id` replaces the installed plugin. The user is only asked if the
plugin wants new permissions or `info.json` has changed. Equal and older versions are rejected. Whatever the
plugin has stored is kept.

## info.json

```json
{ "name": "", "email": "", "discord": "", "website": "", "github": "" }
```

**One way to contact you is required:** `email`, `discord` or `website`. A GitHub link does not count, because it
does not let anyone reach you. Without contact details the plugin is not installed. All other fields may be empty;
their row then stays empty. `name` is your name or alias. Each field has at most 200 characters. The details are
shown as plain text and nobody checks them.

## main.js

The plugin runs isolated: no network, no files, no program interface, no loading of further scripts. It only talks
through `window.menuTorte.call(question, values)`, which returns a promise.

| Question | Permission | Answer or effect |
| --- | --- | --- |
| `app.info` | none | `{ language, theme }` |
| `ui.resize` `{ height }` | none | Height of the frame |
| `storage.get` / `storage.set` `{ value }` | none | Own storage, at most 256 KB |
| `menu.set` `{ model }` | `menu` | Slots of the Circle Menu, see `src/plugins/menu-model.ts` |
| `programs.list` | `programs` | Installed programs `{ name, path }` |
| `programs.launch` `{ path }` | `programs` | Starts a program from the start menu |
| `profiles.run` `{ request }` | `profiles` | Categories and profiles, see `src-tauri/src/plugin_profiles.rs` |
| `legacy.favorites` | `programs` | Favorites from the time when they were built in |

Template: `plugins/example/`.

## Good practice (cannot be checked automatically)

- Readable code; comments explain the why.
- No attempts to leave the frame: the plugin is then stopped.
- Do not collect data that the task does not need.

## Liability for third-party plugins

Plugins by other developers are not mine. I do not check them and distance myself from their content. I accept no
liability for damage, data loss or other consequences caused by third-party plugins. Only install plugins from
sources you trust.
