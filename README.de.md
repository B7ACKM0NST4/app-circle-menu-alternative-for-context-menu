# Circle Menu

[English version](README.md)

Ein Kreis mit Feldern an der Maus statt des Kontextmenüs, für Windows 11, Ubuntu und CachyOS.

Das Circle Menu öffnet sich auf dem Desktop, im Dateimanager, in Texteditoren und in selbst ausgewählten Programmen. Überall sonst bleibt der Klick unverändert, und „Mehr …“ führt immer zum normalen Menü des Systems.

**Stand:** Version 0.1.0, noch im Test. Fertige Downloads gibt es noch nicht.

## Unterstützte Systeme

| System | Dateimanager | So öffnet es sich |
|---|---|---|
| Windows 11 | Explorer | Maustaste oder Tastenkombination |
| Ubuntu 24.04 und darauf aufbauende Systeme, mit X11 | Nautilus | Maustaste oder Tastenkombination |
| CachyOS, KDE Plasma mit Wayland | Dolphin | Rechtsklick auf dem Desktop, sonst Tastenkombination |

Ubuntu mit Wayland, also auch Ubuntu 26.04, wird noch nicht unterstützt.

Die Oberfläche gibt es auf Deutsch und Englisch. Circle Menu läuft ohne Adminrechte und zeichnet keine Tastatureingaben auf.

## Aufbau des Projekts

| Ordner | Inhalt |
|---|---|
| `src/` | Oberfläche: der Kreis, das Einstellungsfenster und die Quellen der Plugins (React, TypeScript) |
| `src-tauri/` | Programmkern für alle Systeme (Rust, Tauri 2); die Linux-Teile liegen in `src-tauri/src/linux/` |
| `public/locales/` | Texte auf Deutsch und Englisch |
| `plugins/` | Mitgelieferte Plugins, fertig zum Packen als ZIP-Datei |
| `kwin-plugin/` | KWin-Erweiterung für den Rechtsklick auf dem KDE-Desktop (nur CachyOS) |
| `packaging/deb/` | Baut die `.deb`-Datei für Ubuntu |
| `packaging/arch/` | Baut das pacman-Paket für CachyOS |
| `packaging/linux/` | Startskript und Menüeinträge, gemeinsam für Ubuntu und CachyOS |
| `scripts/` | Hilfsskripte für die Entwicklung |
| `docs/` | Plugin-Richtlinien |

Kommentare im Code sind auf Deutsch, Namen auf Englisch.

## Aus dem Quellcode bauen

Nötig sind Node.js, pnpm und Rust. Alle Befehle im Hauptordner des Projekts ausführen.

**Windows 11** braucht außerdem die Visual Studio Build Tools mit „Desktopentwicklung mit C++“.:

```powershell
pnpm install
pnpm tauri build --bundles nsis
```

**Ubuntu 24.04** erzeugt eine `.deb`-Datei:

```bash
sudo apt install build-essential libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libxdo-dev libssl-dev
./packaging/deb/build.sh <Zielordner>
```

**CachyOS** erzeugt ein Paket für pacman:

```bash
./packaging/arch/build.sh <Zielordner>
```

Der Rechtsklick auf dem KDE-Desktop nutzt eine KWin-Erweiterung, die nur zu der KWin-Version passt, mit der sie gebaut wurde. Nach einem Plasma-Update das Paket neu bauen.

## Prüfungen ausführen

```bash
pnpm install
pnpm pack:plugins    # die Rust-Tests brauchen die ZIP-Dateien
pnpm lint && pnpm test && pnpm build
cd src-tauri && cargo test
```

## Plugins

Plugins sind ZIP-Dateien, die du in den Einstellungen unter „Plugins“ hinzufügst. Sie laufen abgeschottet vom Programm und bekommen nur die Rechte, die sie verlangen. Wie ein Plugin aufgebaut ist, steht in den [Plugin-Richtlinien](docs/plugin-guidelines.de.md).

Plugins anderer Entwickler prüfe ich nicht und übernehme dafür keine Haftung. Installiere nur Plugins aus Quellen, denen du vertraust.

## Lizenz

[GPL 3.0 oder neuer](LICENSE)
