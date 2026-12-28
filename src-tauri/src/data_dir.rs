//! Der Ordner für Einstellungen, Profile und Plugins: `%APPDATA%\Circle Menu`.
//!
//! Die Entwicklerfassung hat ihren eigenen: Sie installiert beim Start alle Plugins aus dem
//! Projekt, und das darf im installierten Programm nicht ankommen.

use std::{
    fs, io,
    path::{Path, PathBuf},
};

use tauri::{AppHandle, Manager};

/// Gleich in jeder Sprache, sonst wären die Einstellungen nach einem Sprachwechsel weg.
/// Muss zum Namen in `installer-hooks.nsh` passen.
const FOLDER: &str = if cfg!(debug_assertions) {
    "Circle Menu.dev"
} else {
    "Circle Menu"
};

/// So hießen die Ordner vor der Umbenennung des Programms, der bevorzugte zuerst.
const EARLIER_FOLDERS: &[&str] = if cfg!(debug_assertions) {
    &["Quick Select Menu.dev", "Quick Select Menu"]
} else {
    &["Quick Select Menu"]
};

const SETTINGS: &str = "settings.json";
/// Liegt nach der Übernahme im neuen Ordner. Ohne diese Marke käme ein entferntes Plugin beim
/// nächsten Start zurück, solange es keine gespeicherten Einstellungen gibt.
const TAKEN_OVER: &str = "taken-over";

pub fn data_dir(app: &AppHandle) -> Option<PathBuf> {
    app.path()
        .config_dir()
        .ok()
        .map(|config| config.join(FOLDER))
}

/// Übernimmt beim ersten Start unter dem neuen Namen den bisherigen Stand. Der alte Ordner bleibt
/// als Sicherung liegen.
pub fn take_over_earlier(app: &AppHandle) {
    let (Ok(config), Some(current)) = (app.path().config_dir(), data_dir(app)) else {
        return;
    };
    // Misslingt es, startet das Programm mit Standardwerten und versucht es beim nächsten Mal wieder.
    let _ = take_over(&config, &current);
}

/// Ob der neue Ordner da ist, sagt nichts: Das Startskript legt ihn schon für sein Protokoll an.
fn take_over(config: &Path, current: &Path) -> io::Result<()> {
    if current.join(SETTINGS).exists() || current.join(TAKEN_OVER).exists() {
        return Ok(());
    }
    let Some(earlier) = newest_earlier(config) else {
        return Ok(());
    };
    copy_missing(&earlier, current)?;
    // Zuletzt, denn an dieser Datei erkennt der nächste Start, dass alles da ist.
    let settings = earlier.join(SETTINGS);
    if settings.exists() {
        fs::copy(settings, current.join(SETTINGS))?;
    }
    fs::write(current.join(TAKEN_OVER), "")
}

fn newest_earlier(config: &Path) -> Option<PathBuf> {
    EARLIER_FOLDERS
        .iter()
        .map(|name| config.join(name))
        .find(|folder| folder.is_dir())
}

/// Kopiert alles außer den Einstellungen und überschreibt nichts.
fn copy_missing(from: &Path, to: &Path) -> io::Result<()> {
    fs::create_dir_all(to)?;
    for entry in fs::read_dir(from)? {
        let entry = entry?;
        let target = to.join(entry.file_name());
        if entry.file_type()?.is_dir() {
            copy_missing(&entry.path(), &target)?;
        } else if entry.file_name() != SETTINGS && !target.exists() {
            fs::copy(entry.path(), target)?;
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Ein Ordner mit altem Stand und der Pfad des neuen.
    fn folders(name: &str) -> (PathBuf, PathBuf, PathBuf) {
        let config =
            std::env::temp_dir().join(format!("circle-menu-data-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&config);
        let earlier = config.join(EARLIER_FOLDERS[0]);
        fs::create_dir_all(earlier.join("plugins/mt-a")).expect("Ordner");
        fs::write(earlier.join("plugins/mt-a/data.json"), "{}").expect("Datei");
        fs::write(earlier.join(SETTINGS), "alt").expect("Datei");
        let current = config.join(FOLDER);
        (config, earlier, current)
    }

    fn read(path: PathBuf) -> String {
        fs::read_to_string(path).expect("Datei")
    }

    #[test]
    fn takes_over_even_if_the_log_is_already_there() {
        let (config, earlier, current) = folders("log");
        fs::create_dir_all(&current).expect("Ordner");
        fs::write(current.join("start.log"), "neu").expect("Datei");
        fs::write(earlier.join("start.log"), "alt").expect("Datei");
        take_over(&config, &current).expect("Übernahme");
        assert_eq!(read(current.join(SETTINGS)), "alt");
        assert_eq!(read(current.join("plugins/mt-a/data.json")), "{}");
        assert_eq!(read(current.join("start.log")), "neu");
        assert!(earlier.join(SETTINGS).exists());
        let _ = fs::remove_dir_all(config);
    }

    #[test]
    fn keeps_newer_settings() {
        let (config, _, current) = folders("newer");
        fs::create_dir_all(&current).expect("Ordner");
        fs::write(current.join(SETTINGS), "neu").expect("Datei");
        take_over(&config, &current).expect("Übernahme");
        assert_eq!(read(current.join(SETTINGS)), "neu");
        assert!(!current.join("plugins").exists());
        let _ = fs::remove_dir_all(config);
    }

    #[test]
    fn a_removed_plugin_does_not_come_back() {
        let (config, earlier, current) = folders("once");
        fs::remove_file(earlier.join(SETTINGS)).expect("Datei");
        take_over(&config, &current).expect("Übernahme");
        fs::remove_dir_all(current.join("plugins")).expect("Ordner");
        take_over(&config, &current).expect("Übernahme");
        assert!(!current.join("plugins").exists());
        let _ = fs::remove_dir_all(config);
    }
}
