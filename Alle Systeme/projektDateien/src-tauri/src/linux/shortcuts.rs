//! Verknüpfungen auf dem Desktop anlegen, prüfen und entfernen. Unter Linux sind es
//! `.desktop`-Dateien.

use std::{
    env, fs,
    os::unix::fs::PermissionsExt,
    path::{Path, PathBuf},
};

use gtk::{gio, prelude::*};
use tauri::{AppHandle, Manager};

use crate::{data_dir, launcher, names};

/// Öffnet beim Start das Einstellungsfenster.
pub const SETTINGS_ARG: &str = "--settings";
/// Beendet das laufende Programm.
pub const QUIT_ARG: &str = "--quit";

const ICON: &[u8] = include_bytes!("../../icons/128x128@2x.png");

/// Die drei Verknüpfungen, die das Programm auf den Desktop legen kann.
#[derive(Clone, Copy)]
enum Kind {
    Start,
    Settings,
    Quit,
}

const KINDS: [Kind; 3] = [Kind::Start, Kind::Settings, Kind::Quit];

impl Kind {
    const fn argument(self) -> &'static str {
        match self {
            Self::Start => "",
            Self::Settings => SETTINGS_ARG,
            Self::Quit => QUIT_ARG,
        }
    }

    const fn suffix(self, german: bool) -> &'static str {
        match (self, german) {
            (Self::Start, _) => "",
            (Self::Settings, true) => " Einstellungen",
            (Self::Settings, false) => " Settings",
            (Self::Quit, true) => " Beenden",
            (Self::Quit, false) => " Quit",
        }
    }

    fn title(self, german: bool) -> String {
        format!("{}{}", names::APP_NAME, self.suffix(german))
    }
}

#[tauri::command]
pub fn desktop_shortcut_exists(app: AppHandle) -> bool {
    exists(&app, Kind::Start)
}

#[tauri::command]
pub fn create_desktop_shortcut(app: AppHandle) -> Result<(), String> {
    create(&app, Kind::Start)
}

#[tauri::command]
pub fn remove_desktop_shortcut(app: AppHandle) -> Result<(), String> {
    remove(&app, Kind::Start)
}

#[tauri::command]
pub fn settings_shortcut_exists(app: AppHandle) -> bool {
    exists(&app, Kind::Settings)
}

#[tauri::command]
pub fn create_settings_shortcut(app: AppHandle) -> Result<(), String> {
    create(&app, Kind::Settings)
}

#[tauri::command]
pub fn remove_settings_shortcut(app: AppHandle) -> Result<(), String> {
    remove(&app, Kind::Settings)
}

#[tauri::command]
pub fn quit_shortcut_exists(app: AppHandle) -> bool {
    exists(&app, Kind::Quit)
}

#[tauri::command]
pub fn create_quit_shortcut(app: AppHandle) -> Result<(), String> {
    create(&app, Kind::Quit)
}

#[tauri::command]
pub fn remove_quit_shortcut(app: AppHandle) -> Result<(), String> {
    remove(&app, Kind::Quit)
}

/// Der Name richtet sich nach der Systemsprache, nicht nach der im Programm gewählten. Sonst fände
/// das Programm seine Verknüpfungen nach einem Sprachwechsel nicht mehr.
fn shortcut_path(app: &AppHandle, kind: Kind) -> Option<PathBuf> {
    let name = format!("{}.desktop", kind.title(names::system_is_german()));
    app.path()
        .desktop_dir()
        .ok()
        .map(|desktop| desktop.join(name))
}

fn exists(app: &AppHandle, kind: Kind) -> bool {
    shortcut_path(app, kind).is_some_and(|path| path.exists())
}

fn create(app: &AppHandle, kind: Kind) -> Result<(), String> {
    let path = shortcut_path(app, kind).ok_or(names::tr(
        "Der Desktop-Ordner wurde nicht gefunden",
        "The desktop folder was not found",
    ))?;
    let program = program_path()?;
    let icon = save_icon(app).unwrap_or_default();
    let title = kind.title(names::system_is_german());
    let text = entry_text(&title, &program, kind.argument(), &icon);
    fs::write(&path, text).map_err(|e| e.to_string())?;
    make_launchable(&path)
}

/// Verknüpfungen mit früherem Namen zeigen auf ein Programm, das es nicht mehr gibt. Sie entstehen neu.
pub fn replace_old(app: &AppHandle) {
    let Ok(desktop) = app.path().desktop_dir() else {
        return;
    };
    for kind in KINDS {
        for (german, name) in names::EARLIER_NAMES {
            let old = desktop.join(format!("{name}{}.desktop", kind.suffix(german)));
            // Die alte erst entfernen, wenn die neue liegt, sonst stünde man ohne da.
            if old.exists() && create(app, kind).is_ok() {
                let _ = fs::remove_file(old);
            }
        }
    }
}

/// GNOME startet nur Verknüpfungen, die als vertrauenswürdig markiert und ausführbar sind.
fn make_launchable(path: &Path) -> Result<(), String> {
    // Andere Oberflächen kennen die Markierung nicht, darum zählt ein Fehler hier nicht.
    let _ = gio::File::for_path(path).set_attribute_string(
        "metadata::trusted",
        "true",
        gio::FileQueryInfoFlags::NONE,
        gio::Cancellable::NONE,
    );
    // Zuletzt: Erst diese Änderung lässt den Desktop die Datei samt Markierung neu einlesen.
    fs::set_permissions(path, fs::Permissions::from_mode(0o755)).map_err(|e| e.to_string())
}

fn remove(app: &AppHandle, kind: Kind) -> Result<(), String> {
    match shortcut_path(app, kind) {
        Some(path) if path.exists() => fs::remove_file(path).map_err(|e| e.to_string()),
        _ => Ok(()),
    }
}

/// Als AppImage läuft das Programm aus einem Ordner, den es nach dem Beenden nicht mehr gibt; dann
/// zählt der Pfad des AppImage selbst. Aus dem Paket zählt das Startskript, sonst fehlte das Protokoll.
pub fn program_path() -> Result<String, String> {
    let path = match env::var_os("APPIMAGE") {
        Some(image) => PathBuf::from(image),
        None => match launcher::path() {
            Some(script) => script,
            None => env::current_exe().map_err(|e| e.to_string())?,
        },
    };
    Ok(path.to_string_lossy().into_owned())
}

/// Legt das Symbol als Datei ab, denn eine Verknüpfung kann keins mitbringen.
fn save_icon(app: &AppHandle) -> Option<String> {
    let folder = data_dir::data_dir(app)?;
    fs::create_dir_all(&folder).ok()?;
    let path = folder.join("icon.png");
    fs::write(&path, ICON).ok()?;
    Some(path.to_str()?.to_owned())
}

pub fn entry_text(title: &str, program: &str, argument: &str, icon: &str) -> String {
    let command = format!("{} {argument}", quoted(program));
    format!(
        "[Desktop Entry]\nType=Application\nName={title}\nExec={}\nIcon={}\nTerminal=false\n",
        command.trim_end().replace('\\', "\\\\"),
        icon.replace('\\', "\\\\"),
    )
}

/// Pfade dürfen Leerzeichen und Sonderzeichen enthalten; `%` leitet sonst Platzhalter ein.
fn quoted(program: &str) -> String {
    let mut text = String::from('"');
    for character in program.chars() {
        match character {
            '"' | '`' | '$' | '\\' => text.extend(['\\', character]),
            '%' => text.push_str("%%"),
            _ => text.push(character),
        }
    }
    text.push('"');
    text
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn command_is_quoted_and_carries_the_argument() {
        let text = entry_text("Name", "/opt/Mein Menü 100%/app", SETTINGS_ARG, "/i.png");
        assert!(text.contains("Exec=\"/opt/Mein Menü 100%%/app\" --settings\n"));
        assert!(entry_text("N", "/a", "", "").contains("Exec=\"/a\"\n"));
        assert_eq!(quoted("/a$b"), "\"/a\\$b\"");
    }
}
