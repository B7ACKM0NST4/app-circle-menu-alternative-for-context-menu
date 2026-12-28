//! Die Dateien unter „Neu“: alles aus dem Vorlagen-Ordner des Benutzers, wie im Dateimanager.

use std::{fs, path::PathBuf};

use gtk::glib;
use serde::Serialize;

// Mehr Felder passen nicht lesbar in den Ring.
const MAX_TYPES: usize = 12;

/// Ein Eintrag für den Kreis. `extension` ist unter Linux der ganze Dateiname der Vorlage, denn
/// mehrere Vorlagen dürfen dieselbe Endung haben.
#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
pub struct NewType {
    pub extension: String,
    pub name: String,
}

pub fn list() -> Vec<NewType> {
    let mut found: Vec<NewType> = templates()
        .iter()
        .filter_map(|path| {
            Some(NewType {
                extension: path.file_name()?.to_str()?.to_owned(),
                name: path.file_stem()?.to_str()?.to_owned(),
            })
        })
        .collect();
    found.sort_by_key(|entry| entry.name.to_lowercase());
    found.truncate(MAX_TYPES);
    found
}

/// Die Vorlage mit diesem Dateinamen, wenn sie wirklich im Ordner liegt.
pub fn template(file_name: &str) -> Option<PathBuf> {
    templates()
        .into_iter()
        .find(|path| path.file_name().is_some_and(|name| name == file_name))
}

fn templates() -> Vec<PathBuf> {
    let Some(folder) = glib::user_special_dir(glib::UserDirectory::Templates) else {
        return Vec::new();
    };
    // Ist kein Ordner eingerichtet, zeigt die Angabe auf den persönlichen Ordner selbst.
    if folder == glib::home_dir() {
        return Vec::new();
    }
    let files = fs::read_dir(folder).into_iter().flatten().flatten();
    files
        .map(|file| file.path())
        .filter(|path| is_template(path))
        .collect()
}

fn is_template(path: &std::path::Path) -> bool {
    let Ok(info) = fs::metadata(path) else {
        return false;
    };
    let hidden = path
        .file_name()
        .is_some_and(|name| name.to_string_lossy().starts_with('.'));
    // Eine leere Textdatei bietet der Kreis schon als „Textdokument“ an.
    let is_empty_text = info.len() == 0 && path.extension().is_some_and(|ext| ext == "txt");
    info.is_file() && !hidden && !is_empty_text
}
