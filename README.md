# Circle Menu

[Deutsche Fassung](README.de.md)

A circle of slots at the mouse pointer instead of the context menu, for Windows 11, Ubuntu 24.04 (only with X11) and CachyOS.

It opens on the desktop, in the file manager, in text editors and in programs you choose. Everywhere else your click stays unchanged, and "More …" always leads to the normal menu of your system.

![Settings of Circle Menu, page “Appearance”, with a preview of the circle](docs/images/appearance-en.png)

**Status:** version 0.1.1, still in testing. What has changed is in the [changelog](CHANGELOG.md).

## Systems and status

| System | File manager | How it opens | Status |
|---|---|---|---|
| Windows 11 | Explorer | mouse button or keyboard shortcut | in testing |
| Ubuntu 24.04 and Zorin OS 18, **with X11** | Nautilus | mouse button or keyboard shortcut | in testing |
| Ubuntu **with Wayland**, including Ubuntu 26.04 | – | – | does not work yet, planned |
| CachyOS, KDE Plasma with Wayland | Dolphin | right-click on the desktop, keyboard shortcut elsewhere | in testing |

**Zorin OS 18 and Ubuntu 24.04 normally start with Wayland**, where the circle does not open yet. Log out, select your name, click the gear icon at the bottom right and choose "Zorin Desktop on Xorg" or "Ubuntu on Xorg". `echo $XDG_SESSION_TYPE` shows what is running.

> [!CAUTION]
> **CachyOS: there is no "Redo" on the desktop.** The KDE desktop itself only supports "Undo", so the circle does not show "Redo" there. In Dolphin and in other programs, "Redo" stays in the circle.
>
> **Linux: "Undo" does not remove a text document you created with "New".** The desktop does not know about it and may undo an earlier action instead. Move the file to the trash.

## Download

Finished files are on the [releases page](https://github.com/B7ACKM0NST4/app-circle-menu-alternative-for-context-menu/releases):

| File | For |
|---|---|
| `Circle-Menu_Zorin-Ubuntu.deb` | Zorin OS 18 and Ubuntu 24.04, with X11 |
| `Circle-Menu_CachyOS.pkg.tar.zst` | CachyOS with KDE Plasma 6.8.4 |
| `Circle-Menu_Windows-11_Installer.exe` | Windows 11, installs for the current user |
| `Circle-Menu_Windows-11_Portable.zip` | Windows 11, runs without installing |
| `Plugin_….zip` | optional plugins, add them in the settings without unpacking |

Install on Zorin OS and Ubuntu, in the folder of the download:

```bash
sudo apt install ./Circle-Menu_Zorin-Ubuntu.deb
```

Install on CachyOS:

```bash
sudo pacman -U ./Circle-Menu_CachyOS.pkg.tar.zst
```

After a Plasma update, the right-click on the desktop may stop working until there is a new package. The keyboard shortcut keeps working. You can also [build the package yourself](#building-from-source).

This repository is the only official source. Every release contains a file `SHA256SUMS.txt`. To check your download, compare the checksum:

```bash
sha256sum --check --ignore-missing SHA256SUMS.txt     # Linux
```

```powershell
Get-FileHash .\Circle-Menu_Windows-11_Installer.exe              # Windows
```

You can also check that a file was built by GitHub from this source code: `gh attestation verify <file> --repo B7ACKM0NST4/app-circle-menu-alternative-for-context-menu`

The Windows files are not signed. Windows may therefore show a SmartScreen warning.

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
| `packaging/windows/` | Builds the Windows files on Linux in a Docker container |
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
