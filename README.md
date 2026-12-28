# Circle Menu

[Deutsche Fassung](README.de.md)

A circle of slots at the mouse pointer instead of the context menu, for Windows 11, Ubuntu and CachyOS.

It opens on the desktop, in the file manager, in text editors and in programs you choose. Everywhere else your click stays unchanged, and "More …" always leads to the normal menu of your system.

**Status:** version 0.1.0, still in testing. There are no finished downloads yet.

## Supported systems

| System | File manager | How it opens |
|---|---|---|
| Windows 11 | Explorer | mouse button or keyboard shortcut |
| Ubuntu 24.04 and systems based on it, with X11 | Nautilus | mouse button or keyboard shortcut |
| CachyOS, KDE Plasma with Wayland | Dolphin | right-click on the desktop, keyboard shortcut elsewhere |

Ubuntu with Wayland, including Ubuntu 26.04, is not supported yet.

The interface is available in English and German. Circle Menu runs without administrator rights and does not record keyboard input.

## Project structure

| Folder | Content |
|---|---|
| `src/` | Interface: the circle, the settings window and the plugin sources (React, TypeScript) |
| `src-tauri/` | Program core for all systems (Rust, Tauri 2); the Linux parts are in `src-tauri/src/linux/` |
| `public/locales/` | Texts in English and German |
| `plugins/` | Included plugins, ready to be packed as ZIP files |
| `kwin-plugin/` | KWin extension for the right-click on the KDE desktop (CachyOS only) |
| `packaging/deb/` | Builds the `.deb` file for Ubuntu |
| `packaging/arch/` | Builds the pacman package for CachyOS |
| `packaging/linux/` | Start script and menu entries, shared by Ubuntu and CachyOS |
| `scripts/` | Helper scripts for development |
| `docs/` | Plugin guidelines |

Comments in the code are in German, names are in English.

## Building from source

You need Node.js, pnpm and Rust. Run all commands in the main folder of the project.

**Windows 11** also needs the Visual Studio Build Tools with "Desktop development with C++".:

```powershell
pnpm install
pnpm tauri build --bundles nsis
```

**Ubuntu 24.04** creates a `.deb` file:

```bash
sudo apt install build-essential libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libxdo-dev libssl-dev
./packaging/deb/build.sh <target folder>
```

**CachyOS** creates a package for pacman:

```bash
./packaging/arch/build.sh <target folder>
```

The right-click on the KDE desktop uses a KWin extension that only fits the KWin version it was built with. Rebuild the package after a Plasma update.

## Running the checks

```bash
pnpm install
pnpm pack:plugins    # the Rust tests need the ZIP files
pnpm lint && pnpm test && pnpm build
cd src-tauri && cargo test
```

## Plugins

Plugins are ZIP files that you add in the settings under "Plugins". They run isolated from the program and only get the permissions they ask for. How a plugin is built is described in the [plugin guidelines](docs/plugin-guidelines.md).

I do not check plugins by other developers and accept no liability for them. Only install plugins from sources you trust.

## License

[GPL 3.0 or later](LICENSE)
