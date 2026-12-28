//! Die Dateitypen, die Windows unter „Neu“ anbietet (Registry-Schlüssel `ShellNew`), zum Auflisten
//! und zum Anlegen. Unterstützt werden Typen, die eine leere Datei (`NullFile`) oder eine Vorlage
//! (`FileName`) brauchen; Typen mit Programmaufruf oder eingebetteten Daten bleiben außen vor.

use std::path::PathBuf;

use serde::Serialize;
use winreg::{
    RegKey,
    enums::{HKEY_CLASSES_ROOT, KEY_READ},
};

/// Typen, die Windows zwar listet, die aber einen Assistenten brauchen oder keine Datei sind.
const SKIPPED: &[&str] = &[
    ".txt",
    ".lnk",
    ".library-ms",
    ".zfsendtotarget",
    ".fldr",
    ".contact",
];

/// Ein Eintrag für die Torte: Endung (z. B. „.docx“) und der Name, den Windows dafür zeigt.
#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
pub struct NewType {
    pub extension: String,
    pub name: String,
}

/// Womit die neue Datei gefüllt wird.
#[derive(Debug, PartialEq, Eq)]
pub enum Template {
    Empty,
    File(PathBuf),
}

/// Der `ShellNew`-Schlüssel einer Endung: direkt darunter oder, wie bei Office, unter der Programm-ID.
fn shell_new_key(root: &RegKey, extension: &str) -> Option<RegKey> {
    let ext_key = root.open_subkey_with_flags(extension, KEY_READ).ok()?;
    if let Ok(direct) = ext_key.open_subkey_with_flags("ShellNew", KEY_READ) {
        return Some(direct);
    }
    ext_key.enum_keys().flatten().find_map(|child| {
        ext_key
            .open_subkey_with_flags(format!("{child}\\ShellNew"), KEY_READ)
            .ok()
    })
}

fn template_of(key: &RegKey) -> Option<Template> {
    if key.get_raw_value("NullFile").is_ok() {
        return Some(Template::Empty);
    }
    let file: String = key.get_value("FileName").ok()?;
    let path = PathBuf::from(&file);
    if path.is_absolute() {
        return Some(Template::File(path));
    }
    // Eine Vorlage ohne Pfad liegt im Vorlagenordner von Windows.
    let system = std::env::var_os("SystemRoot")?;
    Some(Template::File(
        PathBuf::from(system).join("ShellNew").join(file),
    ))
}

/// Der Anzeigename, den Windows für die Endung nutzt (Standardwert der Programm-ID).
fn display_name(root: &RegKey, extension: &str) -> Option<String> {
    let ext_key = root.open_subkey_with_flags(extension, KEY_READ).ok()?;
    let prog_id: String = ext_key.get_value("").ok()?;
    let prog_key = root.open_subkey_with_flags(&prog_id, KEY_READ).ok()?;
    let name: String = prog_key.get_value("").ok()?;
    (!name.trim().is_empty()).then_some(name)
}

/// Alle Typen, die sich sicher anlegen lassen, nach Namen sortiert.
pub fn list() -> Vec<NewType> {
    let root = RegKey::predef(HKEY_CLASSES_ROOT);
    let mut found: Vec<NewType> = root
        .enum_keys()
        .flatten()
        .filter(|name| name.starts_with('.') && !SKIPPED.contains(&name.to_lowercase().as_str()))
        .filter_map(|extension| {
            let key = shell_new_key(&root, &extension)?;
            template_of(&key)?;
            let name = display_name(&root, &extension)?;
            Some(NewType { extension, name })
        })
        .collect();
    found.sort_by_key(|entry| entry.name.to_lowercase());
    found.dedup_by(|a, b| a.name == b.name);
    found
}

/// Die Vorlage der Endung, wenn es sie unter „Neu“ gibt.
pub fn template(extension: &str) -> Option<Template> {
    if !extension.starts_with('.') || SKIPPED.contains(&extension.to_lowercase().as_str()) {
        return None;
    }
    let root = RegKey::predef(HKEY_CLASSES_ROOT);
    template_of(&shell_new_key(&root, extension)?)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn unknown_or_skipped_extensions_have_no_template() {
        assert_eq!(template(".txt"), None);
        assert_eq!(template("docx"), None);
        assert_eq!(template(".gibt-es-nicht-xyz"), None);
    }

    #[test]
    fn listing_has_no_skipped_types() {
        assert!(
            list()
                .iter()
                .all(|entry| !SKIPPED.contains(&entry.extension.as_str()))
        );
    }
}
