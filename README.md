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

## Building from source

You need Node.js, pnpm and Rust. The shared source code is in `Alle Systeme/projektDateien`.

**Windows 11** also needs the Visual Studio Build Tools with "Desktop development with C++". In `Alle Systeme\projektDateien`:

```powershell
pnpm install
pnpm tauri build --bundles nsis
```

**Ubuntu 24.04** creates a `.deb` file:

```bash
sudo apt install build-essential libwebkit2gtk-4.1-dev libayatana-appindicator3-dev librsvg2-dev libxdo-dev libssl-dev
"Ubuntu/projektDateien/packaging/deb/build.sh" <target folder>
```

**CachyOS** creates a package for pacman:

```bash
"Cachy OS/projektDateien/packaging/arch/build.sh" <target folder>
```

The right-click on the KDE desktop uses a KWin extension that only fits the KWin version it was built with. Rebuild the package after a Plasma update.

## Plugins

Plugins are ZIP files that you add in the settings under "Plugins". They run isolated from the program and only get the permissions they ask for. How a plugin is built is described in the [plugin guidelines](docs/plugin-richtlinien.md) (German).

I do not check plugins by other developers and accept no liability for them. Only install plugins from sources you trust.

## License

[GPL 3.0 or later](LICENSE)
