# Changelog

[Deutsche Fassung](CHANGELOG.de.md)

All notable changes for users of Circle Menu, newest version first. There is one changelog for all systems; if a change only affects one system, its name is at the beginning.

## 0.1.1 – 2026-12-29

- **CachyOS:** first finished file, a package for pacman
- **CachyOS:** the circle on the desktop no longer shows "Redo", because the KDE desktop only supports "Undo". It stays in Dolphin and in other programs.
- **Linux, known issue:** "Undo" does not remove a text document created with "New" and may undo an earlier action instead

## 0.1.0 – 2026-12-29

First public version, still in testing.

- A circle of slots at the mouse pointer instead of the context menu: open, copy, cut, paste, rename, delete, properties, new and more
- Works on the desktop, in the file manager, in text editors and in programs you choose. "More …" leads to the normal menu of your system.
- Settings for trigger, order of the slots, appearance, size, animations and themes
- Profiles: save all settings under a name and load them again
- Plugins as ZIP files, isolated from the program. Included: **Own Apps** (start your favorite programs from the circle) and **Profile Categories** (sort profiles and switch them with a key combination)
- Available in English and German
- **Windows 11:** installer and portable version
- **Ubuntu 24.04 and Zorin OS 18:** only with an X11 session. With Wayland, and therefore on Ubuntu 26.04, the circle does not open yet; the settings tell you so.
- **CachyOS (KDE Plasma with Wayland):** only the source code. Right-click on the desktop, key combination in Dolphin and the programs you choose
