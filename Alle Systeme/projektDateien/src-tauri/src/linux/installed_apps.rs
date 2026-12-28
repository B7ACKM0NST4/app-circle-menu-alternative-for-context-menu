//! Programme für Plugins: die Liste der installierten Programme und ihr Start.

use std::{collections::HashSet, process::Command, thread};

use serde::Serialize;

use crate::desktop_entries;

#[derive(Serialize, Clone, PartialEq, Eq, Debug)]
pub struct InstalledApp {
    pub name: String,
    pub path: String,
}

/// Die Programme aus dem Startmenü, nach Name sortiert.
#[tauri::command]
pub async fn list_installed_apps() -> Vec<InstalledApp> {
    let mut apps: Vec<InstalledApp> = desktop_entries::all()
        .into_iter()
        .filter_map(|entry| {
            Some(InstalledApp {
                path: entry.path.to_str()?.to_owned(),
                name: entry.name,
            })
        })
        .collect();
    apps.sort_by_key(|app| app.name.to_lowercase());
    // Gleiche Namen (z. B. als Paket und als Flatpak) nur einmal zeigen.
    let mut seen = HashSet::new();
    apps.retain(|app| seen.insert(app.name.to_lowercase()));
    apps
}

/// Startet ein Programm für ein Plugin. Nur Einträge aus dem Startmenü kommen durch.
#[tauri::command]
pub async fn launch_installed_app(path: String) -> Result<(), String> {
    let known = list_installed_apps().await;
    if !known.iter().any(|app| app.path == path) {
        return Err("unknownProgram".into());
    }
    let mut starter = Command::new("gio")
        .args(["launch", &path])
        .spawn()
        .map_err(|e| e.to_string())?;
    // Ohne Abholen bliebe von jedem Start ein beendeter Prozess in der Liste stehen.
    thread::spawn(move || starter.wait());
    Ok(())
}
