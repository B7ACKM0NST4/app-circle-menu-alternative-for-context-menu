//! Verknüpfung auf dem Desktop anlegen, prüfen und entfernen.
//!
//! Die Verknüpfung entsteht über das Windows-Skriptobjekt in einer kurzlebigen PowerShell. Pfade
//! gehen als Umgebungsvariablen hinein, damit Umlaute und Leerzeichen keine Anführungszeichen
//! brauchen.

use std::{
    fs,
    os::windows::ffi::OsStrExt,
    path::{Path, PathBuf},
};

use tauri::{AppHandle, Manager};
use windows::Win32::UI::Shell::{
    SHCNE_DELETE, SHCNE_ID, SHCNE_RENAMEITEM, SHCNF_PATHW, SHChangeNotify,
};

use crate::{names, powershell};

/// Die drei Verknüpfungen, die das Programm auf den Desktop legen kann.
#[derive(Clone, Copy)]
enum Kind {
    Start,
    Settings,
    Quit,
}

const KINDS: [Kind; 3] = [Kind::Start, Kind::Settings, Kind::Quit];

impl Kind {
    fn arguments(self) -> &'static str {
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

    fn file_name(self, german: bool) -> String {
        format!("{}{}.lnk", names::APP_NAME, self.suffix(german))
    }
}
/// Startargument, mit dem das Programm gleich das Einstellungsfenster öffnet.
pub const SETTINGS_ARG: &str = "--settings";
/// Startargument, mit dem eine laufende Kopie das Programm komplett beendet.
pub const QUIT_ARG: &str = "--quit";

fn shortcut_path(app: &AppHandle, name: &str) -> Option<PathBuf> {
    app.path()
        .desktop_dir()
        .ok()
        .map(|desktop| desktop.join(name))
}

#[tauri::command]
pub fn desktop_shortcut_exists(app: AppHandle) -> bool {
    exists(&app, Kind::Start)
}

#[tauri::command]
pub fn create_desktop_shortcut(app: AppHandle) -> Result<(), String> {
    create_shortcut(&app, Kind::Start)
}

#[tauri::command]
pub fn remove_desktop_shortcut(app: AppHandle) -> Result<(), String> {
    remove_shortcut(&app, Kind::Start)
}

#[tauri::command]
pub fn settings_shortcut_exists(app: AppHandle) -> bool {
    exists(&app, Kind::Settings)
}

/// Zweite Verknüpfung, die das Einstellungsfenster öffnet.
#[tauri::command]
pub fn create_settings_shortcut(app: AppHandle) -> Result<(), String> {
    create_shortcut(&app, Kind::Settings)
}

#[tauri::command]
pub fn remove_settings_shortcut(app: AppHandle) -> Result<(), String> {
    remove_shortcut(&app, Kind::Settings)
}

#[tauri::command]
pub fn quit_shortcut_exists(app: AppHandle) -> bool {
    exists(&app, Kind::Quit)
}

/// Dritte Verknüpfung, die das laufende Programm komplett beendet.
#[tauri::command]
pub fn create_quit_shortcut(app: AppHandle) -> Result<(), String> {
    create_shortcut(&app, Kind::Quit)
}

#[tauri::command]
pub fn remove_quit_shortcut(app: AppHandle) -> Result<(), String> {
    remove_shortcut(&app, Kind::Quit)
}

fn exists(app: &AppHandle, kind: Kind) -> bool {
    shortcut_path(app, &kind.file_name(names::system_is_german())).is_some_and(|path| path.exists())
}

/// Bringt Verknüpfungen aus der anderen Sprache oder mit früherem Namen auf den heutigen Namen.
pub fn rename_old(app: &AppHandle) {
    let german = names::system_is_german();
    for kind in KINDS {
        let Some(current) = shortcut_path(app, &kind.file_name(german)) else {
            continue;
        };
        rename_translated(app, &kind.file_name(!german), &current);
        for (german, name) in names::EARLIER_NAMES {
            replace_legacy(app, kind, &format!("{name}{}.lnk", kind.suffix(german)));
        }
    }
}

/// Wirklich umbenennen statt neu anlegen: Der Installer hat die englische Verknüpfung womöglich
/// gerade erst angelegt, und Löschen samt Neuanlegen ließ sie als leeres Symbol stehen.
fn rename_translated(app: &AppHandle, other_name: &str, current: &Path) {
    // Die Verknüpfung zum Starten heißt in jeder Sprache gleich.
    let Some(other) =
        shortcut_path(app, other_name).filter(|path| path != current && path.exists())
    else {
        return;
    };
    if fs::rename(&other, current).is_ok() {
        announce(SHCNE_RENAMEITEM, &other, Some(current));
    }
}

/// Die Verknüpfung von früher zeigt auf den alten Programmnamen, darum entsteht sie neu.
fn replace_legacy(app: &AppHandle, kind: Kind, old_name: &str) {
    let Some(legacy) = shortcut_path(app, old_name).filter(|path| path.exists()) else {
        return;
    };
    // Die alte erst entfernen, wenn die neue liegt, sonst stünde man ohne da.
    if create_shortcut(app, kind).is_ok() && fs::remove_file(&legacy).is_ok() {
        announce(SHCNE_DELETE, &legacy, None);
    }
}

/// Ohne Nachricht zeigt der Desktop den alten Eintrag unter Umständen weiter an.
fn announce(event: SHCNE_ID, path: &Path, new_path: Option<&Path>) {
    let wide = |path: &Path| -> Vec<u16> { path.as_os_str().encode_wide().chain([0]).collect() };
    let path = wide(path);
    let new_path = new_path.map(wide);
    // SAFETY: Beide Pfade sind nullterminiert und leben bis nach dem Aufruf.
    unsafe {
        SHChangeNotify(
            event,
            SHCNF_PATHW,
            Some(path.as_ptr().cast()),
            new_path.as_ref().map(|path| path.as_ptr().cast()),
        );
    }
}
fn create_shortcut(app: &AppHandle, kind: Kind) -> Result<(), String> {
    let link = shortcut_path(app, &kind.file_name(names::system_is_german())).ok_or(names::tr(
        "Der Desktop-Ordner wurde nicht gefunden",
        "The desktop folder was not found",
    ))?;
    // Neu anlegen statt überschreiben, sonst zeigt Windows das alte Symbol aus dem Cache.
    remove_shortcut(app, kind)?;
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let folder = exe.parent().map(PathBuf::from).unwrap_or_default();
    let script = "$s = (New-Object -ComObject WScript.Shell).CreateShortcut($env:TM_LINK); \
                  $s.TargetPath = $env:TM_EXE; $s.Arguments = $env:TM_ARGS; \
                  $s.WorkingDirectory = $env:TM_DIR; $s.Save()";
    let status = powershell::command(script)
        .env("TM_LINK", &link)
        .env("TM_EXE", &exe)
        .env("TM_ARGS", kind.arguments())
        .env("TM_DIR", &folder)
        .status()
        .map_err(|e| e.to_string())?;
    if status.success() {
        Ok(())
    } else {
        Err(names::tr(
            "Die Verknüpfung konnte nicht angelegt werden",
            "The shortcut could not be created",
        )
        .into())
    }
}

fn remove_shortcut(app: &AppHandle, kind: Kind) -> Result<(), String> {
    match shortcut_path(app, &kind.file_name(names::system_is_german())) {
        Some(path) if path.exists() => fs::remove_file(path).map_err(|e| e.to_string()),
        _ => Ok(()),
    }
}
