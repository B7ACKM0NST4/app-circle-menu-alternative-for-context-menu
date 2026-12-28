//! Programme für Plugins: die Liste der installierten Programme und ihr Start.

use std::{
    collections::HashSet,
    fs,
    path::{Path, PathBuf},
};

use serde::Serialize;
use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;

// Das Startmenü ist flach genug; tiefer verschachtelte Ordner enthalten fast nur Zubehör.
const MAX_DEPTH: usize = 4;
// Schutz gegen ein ausgeufertes Startmenü, damit die Liste im Fenster handlich bleibt.
const MAX_APPS: usize = 2000;
// Verknüpfungen zum Entfernen sind keine Programme, die man starten will.
const SKIPPED_WORDS: &[&str] = &["uninstall", "deinstall"];

#[derive(Serialize, Clone, PartialEq, Eq, Debug)]
pub struct InstalledApp {
    pub name: String,
    pub path: String,
}

/// Die Verknüpfungen im Startmenü (für alle und für den Benutzer), nach Name sortiert.
#[tauri::command]
pub async fn list_installed_apps() -> Vec<InstalledApp> {
    let mut apps = Vec::new();
    for root in start_menu_roots() {
        collect(&root, 0, &mut apps);
    }
    apps.sort_by_key(|app| app.name.to_lowercase());
    // Gleiche Namen (z. B. in beiden Startmenüs) nur einmal zeigen.
    let mut seen = HashSet::new();
    apps.retain(|app| seen.insert(app.name.to_lowercase()));
    apps.truncate(MAX_APPS);
    apps
}

/// Startet ein Programm für ein Plugin. Nur Verknüpfungen aus dem Startmenü kommen durch.
#[tauri::command]
pub async fn launch_installed_app(app: AppHandle, path: String) -> Result<(), String> {
    if !list_installed_apps()
        .await
        .iter()
        .any(|known| known.path == path)
    {
        return Err("unknownProgram".into());
    }
    app.opener()
        .open_path(path, None::<&str>)
        .map_err(|e| e.to_string())
}

fn start_menu_roots() -> Vec<PathBuf> {
    ["ProgramData", "APPDATA"]
        .iter()
        .filter_map(std::env::var_os)
        .map(|base| {
            PathBuf::from(base)
                .join("Microsoft")
                .join("Windows")
                .join("Start Menu")
                .join("Programs")
        })
        .collect()
}

fn collect(dir: &Path, depth: usize, apps: &mut Vec<InstalledApp>) {
    if depth > MAX_DEPTH || apps.len() >= MAX_APPS {
        return;
    }
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let path = entry.path();
        if path.is_dir() {
            collect(&path, depth + 1, apps);
        } else if let Some(app) = app_from_shortcut(&path) {
            apps.push(app);
        }
    }
}

fn app_from_shortcut(path: &Path) -> Option<InstalledApp> {
    if path.extension()?.to_str()?.to_lowercase() != "lnk" {
        return None;
    }
    let name = path.file_stem()?.to_str()?.to_owned();
    let lower = name.to_lowercase();
    if SKIPPED_WORDS.iter().any(|word| lower.contains(word)) {
        return None;
    }
    Some(InstalledApp {
        name,
        path: path.to_str()?.to_owned(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn shortcut_becomes_app_named_after_file() {
        let app = app_from_shortcut(Path::new(r"C:\Menu\Firefox.lnk")).expect("Verknüpfung");
        assert_eq!(app.name, "Firefox");
    }

    #[test]
    fn other_files_and_uninstallers_are_skipped() {
        assert!(app_from_shortcut(Path::new(r"C:\Menu\Readme.txt")).is_none());
        assert!(app_from_shortcut(Path::new(r"C:\Menu\Uninstall Foo.lnk")).is_none());
    }
}
