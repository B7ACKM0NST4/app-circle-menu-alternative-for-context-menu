# Änderungen

[English version](CHANGELOG.md)

Alle wichtigen Änderungen für Nutzer des Circle Menus, die neueste Version zuerst. Es gibt ein Changelog für alle Systeme; betrifft eine Änderung nur eines davon, steht sein Name davor.

## 0.1.1 – 29.12.2026

- **CachyOS:** erste fertige Datei, ein Paket für pacman
- **CachyOS:** Der Kreis auf dem Desktop zeigt „Wiederholen“ nicht mehr an, weil der KDE-Desktop nur „Rückgängig“ kann. In Dolphin und in anderen Programmen bleibt es.
- **Linux, bekanntes Problem:** „Rückgängig“ entfernt kein Textdokument, das mit „Neu“ angelegt wurde, und nimmt vielleicht eine frühere Aktion zurück

## 0.1.0 – 29.12.2026

Erste öffentliche Version, noch im Test.

- Ein Kreis mit Feldern an der Maus statt des Kontextmenüs: Öffnen, Kopieren, Ausschneiden, Einfügen, Umbenennen, Löschen, Eigenschaften, Neu und mehr
- Funktioniert auf dem Desktop, im Dateimanager, in Texteditoren und in selbst ausgewählten Programmen. „Mehr …“ führt zum normalen Menü des Systems.
- Einstellungen für Auslöser, Reihenfolge der Felder, Aussehen, Größe, Animationen und Themes
- Profile: alle Einstellungen unter einem Namen speichern und wieder laden
- Plugins als ZIP-Dateien, abgeschottet vom Programm. Dabei sind **Own Apps** (Lieblingsprogramme aus dem Kreis starten) und **Profile Categories** (Profile ordnen und per Tastenkombination wechseln)
- Verfügbar auf Deutsch und Englisch
- **Windows 11:** Installer und portable Fassung
- **Ubuntu 24.04 und Zorin OS 18:** nur in einer Sitzung mit X11. Unter Wayland, also auch unter Ubuntu 26.04, öffnet sich der Kreis noch nicht; die Einstellungen weisen darauf hin.
- **CachyOS (KDE Plasma mit Wayland):** nur der Quellcode. Rechtsklick auf dem Desktop, Tastenkombination in Dolphin und in ausgewählten Programmen
