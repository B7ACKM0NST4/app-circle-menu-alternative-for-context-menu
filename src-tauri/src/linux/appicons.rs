//! Die Symbole der Programme, als Bild-Adresse für die Oberfläche.

use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::mpsc,
    time::Duration,
};

use base64::{Engine, engine::general_purpose::STANDARD};
use gtk::{gdk_pixbuf::Pixbuf, prelude::*};
use tauri::AppHandle;

use crate::desktop_entries;

// So viele Programme zeigt der Kreis höchstens; schützt vor einer endlosen Liste.
const MAX_PATHS: usize = 200;
const ICON_SIZE: i32 = 64;
const ANSWER_LIMIT: Duration = Duration::from_secs(5);

/// Was sich nicht lesen lässt, fehlt im Ergebnis; die Oberfläche zeigt dann ihr Ersatzsymbol.
#[tauri::command]
pub async fn app_icons(app: AppHandle, paths: Vec<String>) -> HashMap<String, String> {
    tauri::async_runtime::spawn_blocking(move || load(&app, &paths))
        .await
        .unwrap_or_default()
}

fn load(app: &AppHandle, paths: &[String]) -> HashMap<String, String> {
    // Nur Symbole installierter Programme, damit ein Plugin keine beliebigen Dateien lesen kann.
    let icons: Vec<(String, String)> = desktop_entries::all()
        .into_iter()
        .filter_map(|entry| Some((entry.path.to_str()?.to_owned(), entry.icon?)))
        .filter(|(path, _)| paths.contains(path))
        .take(MAX_PATHS)
        .collect();
    if icons.is_empty() {
        return HashMap::new();
    }
    icon_files(app, icons)
        .into_iter()
        .filter_map(|(path, file)| Some((path, image_address(&file)?)))
        .collect()
}

/// Sucht die Bilddateien im Symbol-Design. Das darf nur der Hauptthread; das langsamere Lesen und
/// Umwandeln passiert danach hier.
fn icon_files(app: &AppHandle, icons: Vec<(String, String)>) -> Vec<(String, PathBuf)> {
    let (sender, receiver) = mpsc::channel();
    let search = move || {
        let theme = gtk::IconTheme::default();
        let files = icons
            .into_iter()
            .filter_map(|(path, icon)| {
                if Path::new(&icon).is_absolute() {
                    return Some((path, PathBuf::from(icon)));
                }
                let found = theme.as_ref()?.lookup_icon(
                    &icon,
                    ICON_SIZE,
                    gtk::IconLookupFlags::FORCE_SIZE,
                )?;
                Some((path, found.filename()?))
            })
            .collect();
        let _ = sender.send(files);
    };
    if app.run_on_main_thread(search).is_err() {
        return Vec::new();
    }
    receiver.recv_timeout(ANSWER_LIMIT).unwrap_or_default()
}

fn image_address(file: &Path) -> Option<String> {
    let image = Pixbuf::from_file_at_size(file, ICON_SIZE, ICON_SIZE).ok()?;
    let png = image.save_to_bufferv("png", &[]).ok()?;
    Some(format!("data:image/png;base64,{}", STANDARD.encode(png)))
}
