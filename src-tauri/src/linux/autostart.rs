//! Startet das Programm beim Anmelden? Das Paket bringt dafür einen Eintrag für alle Benutzer mit, so
//! ist der Autostart nach dem Installieren an. Wer ihn ausschaltet, bekommt einen gleichnamigen
//! eigenen Eintrag mit `Hidden=true`; der geht vor.

use std::{
    fs, io,
    path::{Path, PathBuf},
};

use tauri::{AppHandle, Manager};

use crate::{names, shortcuts};

const FILE: &str = "circle-menu-alternative-for-context-menu.desktop";
/// So hieß der Eintrag vor der Umbenennung des Programms.
const EARLIER_FILE: &str = "quick-select-menu.desktop";
const SYSTEM_FOLDER: &str = "/etc/xdg/autostart";
const HIDDEN: &str = "Hidden=true";

#[tauri::command]
pub fn autostart_enabled(app: AppHandle) -> bool {
    own_folder(&app).is_some_and(|own| is_enabled(&own, Path::new(SYSTEM_FOLDER)))
}

#[tauri::command]
pub fn set_autostart(app: AppHandle, on: bool) -> Result<(), String> {
    let own = own_folder(&app).ok_or(names::tr(
        "Kein Konfigurationsordner",
        "No configuration folder",
    ))?;
    let program = shortcuts::program_path()?;
    set(&own, Path::new(SYSTEM_FOLDER), &program, on).map_err(|e| e.to_string())
}

/// Übernimmt die Einträge aus der Zeit vor der Umbenennung, auch einen ausgeschalteten Autostart.
pub fn replace_old_entry(app: &AppHandle) {
    let (Some(own), Ok(program)) = (own_folder(app), shortcuts::program_path()) else {
        return;
    };
    // Bis Paket 0.1.0-3 hieß der Eintrag wie das Programm. Der spätere kommt zuletzt, er entscheidet.
    let titles = names::EARLIER_NAMES.map(|(_, name)| format!("{name}.desktop"));
    for file in titles.iter().map(String::as_str).chain([EARLIER_FILE]) {
        let _ = take_over(&own, Path::new(SYSTEM_FOLDER), &program, &own.join(file));
    }
}

fn take_over(own: &Path, system: &Path, program: &str, old: &Path) -> io::Result<()> {
    if !old.exists() {
        return Ok(());
    }
    set(own, system, program, !is_hidden(&fs::read_to_string(old)?))?;
    fs::remove_file(old)
}

fn own_folder(app: &AppHandle) -> Option<PathBuf> {
    app.path()
        .config_dir()
        .ok()
        .map(|config| config.join("autostart"))
}

fn is_enabled(own: &Path, system: &Path) -> bool {
    match fs::read_to_string(own.join(FILE)) {
        Ok(text) => !is_hidden(&text),
        Err(_) => system.join(FILE).exists(),
    }
}

fn is_hidden(entry: &str) -> bool {
    entry.lines().any(|line| line.trim() == HIDDEN)
}

fn set(own: &Path, system: &Path, program: &str, on: bool) -> io::Result<()> {
    let entry = own.join(FILE);
    // Ohne eigenen Eintrag gilt der aus dem Paket, falls es einen gibt.
    if system.join(FILE).exists() == on {
        return match fs::remove_file(entry) {
            Err(error) if error.kind() != io::ErrorKind::NotFound => Err(error),
            _ => Ok(()),
        };
    }
    fs::create_dir_all(own)?;
    let mut text = shortcuts::entry_text(names::APP_NAME, program, "", "");
    if !on {
        text.push_str(HIDDEN);
        text.push('\n');
    }
    fs::write(entry, text)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn folders(name: &str) -> (PathBuf, PathBuf) {
        let root =
            std::env::temp_dir().join(format!("circle-menu-auto-{name}-{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        let system = root.join("system");
        fs::create_dir_all(&system).expect("Ordner");
        (root.join("own"), system)
    }

    #[test]
    fn package_turns_it_on_and_the_user_can_turn_it_off() {
        let (own, system) = folders("package");
        fs::write(system.join(FILE), "[Desktop Entry]\n").expect("Datei");
        assert!(is_enabled(&own, &system));
        set(&own, &system, "/a", false).expect("aus");
        assert!(!is_enabled(&own, &system));
        set(&own, &system, "/a", true).expect("an");
        assert!(is_enabled(&own, &system));
        assert!(!own.join(FILE).exists());
    }

    #[test]
    fn an_old_entry_keeps_its_choice() {
        for on in [true, false] {
            let (own, system) = folders(&format!("old-{on}"));
            fs::write(system.join(FILE), "[Desktop Entry]\n").expect("Datei");
            fs::create_dir_all(&own).expect("Ordner");
            let old = own.join(EARLIER_FILE);
            let text = if on { "[Desktop Entry]\n" } else { HIDDEN };
            fs::write(&old, text).expect("Datei");
            take_over(&own, &system, "/a", &old).expect("Übernahme");
            assert_eq!(is_enabled(&own, &system), on);
            assert!(!old.exists());
        }
    }

    #[test]
    fn works_without_a_package() {
        let (own, system) = folders("alone");
        assert!(!is_enabled(&own, &system));
        set(&own, &system, "/a", true).expect("an");
        assert!(is_enabled(&own, &system));
        set(&own, &system, "/a", false).expect("aus");
        assert!(!is_enabled(&own, &system));
    }
}
