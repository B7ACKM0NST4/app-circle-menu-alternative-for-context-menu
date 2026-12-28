//! Liest ein Plugin-Paket (ZIP) und prüft es gegen die Richtlinien aus `docs/plugin-richtlinien.md`.
//! Es wird nie „entpackt“: Gelesen werden nur die bekannten Dateien, in den Arbeitsspeicher.

use std::collections::HashMap;
use std::fs::File;
use std::io::{Read, Seek};
use std::path::Path;

use base64::{Engine, engine::general_purpose::STANDARD};
use zip::ZipArchive;

use crate::plugins::{Author, Manifest, parse_author, parse_manifest};

pub const MANIFEST_FILE: &str = "plugin.json";
pub const INFO_FILE: &str = "info.json";
pub const CODE_FILE: &str = "main.js";
pub const MAX_MANIFEST_BYTES: u64 = 16 * 1024;
pub const MAX_CODE_BYTES: u64 = 2 * 1024 * 1024;

// Höchstens eines davon darf beiliegen und wird unter „Info“ gezeigt.
pub const PREVIEW_FILES: [&str; 2] = ["preview.png", "preview.svg"];
// Dasselbe Bild mit englischer Beschriftung.
pub const PREVIEW_EN_FILES: [&str; 2] = ["preview.en.png", "preview.en.svg"];
pub const MAX_PREVIEW_BYTES: u64 = 512 * 1024;
const PNG_MAGIC: &[u8] = b"\x89PNG\r\n\x1a\n";

// Dürfen beiliegen, werden aber nicht installiert.
const EXTRA_FILES: [&str; 2] = ["README.md", "LICENSE"];
const MAX_PACKAGE_BYTES: u64 = 4 * 1024 * 1024;
const MAX_ENTRIES: usize = 8;

pub struct Package {
    pub manifest: Manifest,
    // Die Originaldateien, so wie sie installiert werden.
    pub manifest_bytes: Vec<u8>,
    pub info_bytes: Vec<u8>,
    pub code: Vec<u8>,
    pub preview: Option<(&'static str, Vec<u8>)>,
    pub preview_en: Option<(&'static str, Vec<u8>)>,
}

/// Als `<img>` gezeigt führt auch ein SVG keine Skripte aus und lädt nichts nach.
pub fn preview_url(name: &str, bytes: &[u8]) -> String {
    let kind = if name.ends_with(".png") {
        "png"
    } else {
        "svg+xml"
    };
    format!("data:image/{kind};base64,{}", STANDARD.encode(bytes))
}

fn size_limit(name: &str) -> Option<u64> {
    match name {
        MANIFEST_FILE | INFO_FILE => Some(MAX_MANIFEST_BYTES),
        CODE_FILE => Some(MAX_CODE_BYTES),
        _ if PREVIEW_FILES.contains(&name) || PREVIEW_EN_FILES.contains(&name) => {
            Some(MAX_PREVIEW_BYTES)
        }
        _ => EXTRA_FILES.contains(&name).then_some(MAX_CODE_BYTES),
    }
}

/// „Senden an → ZIP“ auf einem Ordner legt alles unter den Ordnernamen; genau eine solche Ebene
/// ist erlaubt.
fn common_folder(names: &[String]) -> String {
    let Some((folder, _)) = names.first().and_then(|name| name.split_once('/')) else {
        return String::new();
    };
    let prefix = format!("{folder}/");
    if names.iter().all(|name| name.starts_with(&prefix)) {
        prefix
    } else {
        String::new()
    }
}

fn read_entries<R: Read + Seek>(reader: R) -> Result<HashMap<String, Vec<u8>>, String> {
    let mut archive = ZipArchive::new(reader).map_err(|_| "notZip".to_string())?;
    if archive.len() > MAX_ENTRIES {
        return Err("extraFile".into());
    }
    let mut names = Vec::new();
    for index in 0..archive.len() {
        let entry = archive.by_index(index).map_err(|_| "notZip".to_string())?;
        names.push(entry.name().map_err(|_| "notZip".to_string())?.to_string());
    }
    let folder = common_folder(&names);

    let mut files = HashMap::new();
    for (index, full_name) in names.iter().enumerate() {
        let name = &full_name[folder.len()..];
        if name.is_empty() {
            continue;
        }
        // Nur bekannte Namen: Damit sind auch Unterordner und Pfade wie `..` ausgeschlossen.
        let limit = size_limit(name).ok_or_else(|| "extraFile".to_string())?;
        let entry = archive.by_index(index).map_err(|_| "notZip".to_string())?;
        let mut content = Vec::new();
        // Der angegebenen Größe im ZIP wird nicht geglaubt; gelesen wird nur bis zur Grenze.
        entry
            .take(limit + 1)
            .read_to_end(&mut content)
            .map_err(|_| "readFailed".to_string())?;
        if content.len() as u64 > limit {
            return Err("invalidFile".into());
        }
        if name.ends_with(".png") {
            if !content.starts_with(PNG_MAGIC) {
                return Err("invalidFile".into());
            }
        } else if std::str::from_utf8(&content).is_err() {
            return Err("notUtf8".into());
        }
        files.insert(name.to_string(), content);
    }
    Ok(files)
}

pub fn read_package<R: Read + Seek>(reader: R) -> Result<Package, String> {
    let mut files = read_entries(reader)?;
    let mut take = |name: &str| files.remove(name).ok_or_else(|| "missingFile".to_string());
    let manifest_bytes = take(MANIFEST_FILE)?;
    let info_bytes = take(INFO_FILE)?;
    let code = take(CODE_FILE)?;

    let mut take_image = |names: [&'static str; 2]| {
        names
            .iter()
            .find_map(|name| files.remove(*name).map(|bytes| (*name, bytes)))
    };
    let preview = take_image(PREVIEW_FILES);
    let preview_en = take_image(PREVIEW_EN_FILES);

    let mut manifest = parse_manifest(&manifest_bytes)?;
    manifest.preview = preview
        .as_ref()
        .map(|(name, bytes)| preview_url(name, bytes));
    manifest.preview_en = preview_en
        .as_ref()
        .map(|(name, bytes)| preview_url(name, bytes));
    let author: Author = parse_author(&info_bytes)?;
    // Nur beim Installieren: Schon installierte Plugins sollen nicht plötzlich verschwinden.
    if !author.has_contact() {
        return Err("noContact".into());
    }
    manifest.author = Some(author);
    Ok(Package {
        manifest,
        manifest_bytes,
        info_bytes,
        code,
        preview,
        preview_en,
    })
}

pub fn open_package(path: &Path) -> Result<Package, String> {
    let file = File::open(path).map_err(|_| "readFailed".to_string())?;
    let size = file.metadata().map_err(|_| "readFailed".to_string())?.len();
    if size > MAX_PACKAGE_BYTES {
        return Err("invalidFile".into());
    }
    read_package(file)
}

#[cfg(test)]
pub mod tests {
    use std::io::{Cursor, Write};

    use zip::ZipWriter;
    use zip::write::SimpleFileOptions;

    use super::*;

    pub const MANIFEST: &str = r#"{"id":"mt-test","name":"Test","version":"1.0.0","description":"","permissions":["menu"]}"#;

    pub fn zip_of(files: &[(&str, &str)]) -> Cursor<Vec<u8>> {
        let mut writer = ZipWriter::new(Cursor::new(Vec::new()));
        for (name, content) in files {
            writer
                .start_file(*name, SimpleFileOptions::default())
                .unwrap();
            writer.write_all(content.as_bytes()).unwrap();
        }
        let mut cursor = writer.finish().unwrap();
        cursor.set_position(0);
        cursor
    }

    fn error(files: &[(&str, &str)]) -> String {
        read_package(zip_of(files)).err().expect("Fehler erwartet")
    }

    const ALL: [(&str, &str); 3] = [
        (MANIFEST_FILE, MANIFEST),
        (INFO_FILE, r#"{"email":"a@b.test"}"#),
        (CODE_FILE, ""),
    ];

    #[test]
    fn complete_package_is_read_also_inside_one_folder() {
        assert!(read_package(zip_of(&ALL)).is_ok());
        let nested: Vec<(String, &str)> = ALL.iter().map(|(n, c)| (format!("p/{n}"), *c)).collect();
        let nested: Vec<(&str, &str)> = nested.iter().map(|(n, c)| (n.as_str(), *c)).collect();
        assert!(read_package(zip_of(&nested)).is_ok());
    }

    #[test]
    fn a_way_to_contact_the_author_is_required() {
        let with = |info: &str| read_package(zip_of(&[ALL[0], (INFO_FILE, info), ALL[2]]));
        for field in ["email", "discord", "website"] {
            assert!(with(&format!(r#"{{"{field}":"x"}}"#)).is_ok(), "{field}");
        }
        for info in ["{}", r#"{"name":"A","github":"x","email":" "}"#] {
            assert_eq!(with(info).err(), Some("noContact".into()), "{info}");
        }
    }

    #[test]
    fn bundled_packages_are_accepted() {
        let folder = Path::new(env!("CARGO_MANIFEST_DIR")).join("../plugins");
        for name in ["beispiel", "favoriten", "profilkategorien"] {
            let package = open_package(&folder.join(format!("{name}.zip"))).expect(name);
            assert!(package.manifest.detail_texts.contains_key("en"), "{name}");
        }
    }

    #[test]
    fn info_file_is_required() {
        assert_eq!(error(&[ALL[0], ALL[2]]), "missingFile");
    }

    #[test]
    fn other_files_and_paths_are_rejected() {
        for name in ["start.exe", "../main.js", "a/b/main.js"] {
            assert_eq!(error(&[ALL[0], ALL[1], ALL[2], (name, "")]), "extraFile");
        }
    }

    #[test]
    fn oversized_file_is_rejected() {
        let big = " ".repeat(MAX_MANIFEST_BYTES as usize + 1);
        assert_eq!(error(&[ALL[0], (INFO_FILE, &big), ALL[2]]), "invalidFile");
    }
}
