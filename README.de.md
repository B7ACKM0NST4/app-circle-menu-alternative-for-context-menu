# Circle Menu

[English version](README.md)

Ein Kreis mit Feldern an der Maus statt des Kontextmenüs, für Windows 11, Ubuntu 24.04 (nur mit X11) und CachyOS.

Das Circle Menu öffnet sich auf dem Desktop, im Dateimanager, in Texteditoren und in selbst ausgewählten Programmen. Überall sonst bleibt der Klick unverändert, und „Mehr …“ führt immer zum normalen Menü des Systems.

![Einstellungen des Circle Menus, Seite „Aussehen“, mit einer Vorschau des Kreises](docs/images/appearance-de.png)

**Stand:** Version 0.1.1, noch im Test. Was sich geändert hat, steht in den [Änderungen](CHANGELOG.de.md).

## Systeme und Stand

| System | Dateimanager | So öffnet es sich | Stand |
|---|---|---|---|
| Windows 11 | Explorer | Maustaste oder Tastenkombination | im Test |
| Ubuntu 24.04 und Zorin OS 18, **mit X11** | Nautilus | Maustaste oder Tastenkombination | im Test |
| Ubuntu **mit Wayland**, auch Ubuntu 26.04 | – | – | geht noch nicht, geplant |
| CachyOS, KDE Plasma mit Wayland | Dolphin | Rechtsklick auf dem Desktop, sonst Tastenkombination | im Test |

**Zorin OS 18 und Ubuntu 24.04 starten normalerweise mit Wayland**, dort öffnet sich der Kreis noch nicht. Melde dich ab, wähle deinen Namen, klicke unten rechts auf das Zahnrad und nimm „Zorin Desktop on Xorg“ oder „Ubuntu auf Xorg“. Was gerade läuft, zeigt `echo $XDG_SESSION_TYPE`.

> [!CAUTION]
> **CachyOS: Auf dem Desktop gibt es kein „Wiederholen“.** Der KDE-Desktop selbst kann nur „Rückgängig“, darum zeigt der Kreis „Wiederholen“ dort nicht an. In Dolphin und in anderen Programmen bleibt es im Kreis.
>
> **Linux: „Rückgängig“ entfernt kein Textdokument, das du mit „Neu“ angelegt hast.** Der Desktop weiß davon nichts und nimmt vielleicht eine frühere Aktion zurück. Lege die Datei stattdessen in den Papierkorb.

## Download

Fertige Dateien liegen auf der [Seite „Releases“](https://github.com/B7ACKM0NST4/app-circle-menu-alternative-for-context-menu/releases):

| Datei | Für |
|---|---|
| `Circle-Menu_Zorin-Ubuntu.deb` | Zorin OS 18 und Ubuntu 24.04, mit X11 |
| `Circle-Menu_CachyOS.pkg.tar.zst` | CachyOS mit KDE Plasma 6.8.4 |
| `Circle-Menu_Windows-11_Installer.exe` | Windows 11, installiert für den aktuellen Benutzer |
| `Circle-Menu_Windows-11_Portable.zip` | Windows 11, läuft ohne Installation |
| `Plugin_….zip` | Plugins nach Wunsch, in den Einstellungen hinzufügen, nicht entpacken |

Unter Zorin OS und Ubuntu im Ordner des Downloads installieren:

```bash
sudo apt install ./Circle-Menu_Zorin-Ubuntu.deb
```

Unter CachyOS installieren:

```bash
sudo pacman -U ./Circle-Menu_CachyOS.pkg.tar.zst
```

Nach einem Plasma-Update geht der Rechtsklick auf dem Desktop vielleicht nicht mehr, bis es ein neues Paket gibt. Die Tastenkombination geht weiter. Du kannst das Paket auch [selbst bauen](#aus-dem-quellcode-bauen).

Dieses Repository ist die einzige offizielle Quelle. Zu jedem Release gehört eine Datei `SHA256SUMS.txt`. Damit prüfst du deinen Download:

```bash
sha256sum --check --ignore-missing SHA256SUMS.txt     # Linux
```

```powershell
Get-FileHash .\Circle-Menu_Windows-11_Installer.exe              # Windows, mit der Datei vergleichen
```

Du kannst auch prüfen, dass GitHub eine Datei aus diesem Quellcode gebaut hat: `gh attestation verify <Datei> --repo B7ACKM0NST4/app-circle-menu-alternative-for-context-menu`

Die Windows-Dateien sind nicht signiert. Windows zeigt darum vielleicht eine SmartScreen-Warnung.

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
| `packaging/windows/` | Baut die Windows-Dateien unter Linux in einem Docker-Container |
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
