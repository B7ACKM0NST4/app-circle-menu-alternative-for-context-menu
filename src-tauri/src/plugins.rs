//! Installierte Plugins: ansehen, installieren, entfernen und ihr Speicher. Hier wird **nichts
//! ausgeführt**.

use std::cmp::Ordering;
use std::fs;
use std::path::{Path, PathBuf};

use serde::Serialize;
use tauri::{AppHandle, Emitter};

use crate::plugin_manifest::is_valid_id;
use crate::plugin_package::{
    CODE_FILE, INFO_FILE, MANIFEST_FILE, MAX_CODE_BYTES, MAX_MANIFEST_BYTES, MAX_PREVIEW_BYTES,
    PREVIEW_EN_FILES, PREVIEW_FILES, Package, open_package, preview_url,
};
use crate::safe_file;

pub use crate::plugin_manifest::{Author, Manifest, parse_author, parse_manifest};

const MAX_STORE_BYTES: u64 = 256 * 1024;
/// Was die Rückfrage vor dem Installieren wissen muss.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Inspection {
    pub manifest: Manifest,
    pub installed_version: Option<String>,
    pub needs_consent: bool,
}

/// Liest eine Datei nur, wenn sie eine echte Datei (keine Verknüpfung) und nicht zu groß ist.
fn read_limited(path: &Path, max_bytes: u64) -> Result<Vec<u8>, String> {
    let info = fs::symlink_metadata(path).map_err(|_| "missingFile".to_string())?;
    if !info.is_file() || info.len() > max_bytes {
        return Err("invalidFile".into());
    }
    fs::read(path).map_err(|_| "readFailed".into())
}

/// Liest ein schon installiertes Plugin; ältere Installationen haben noch keine `info.json`.
fn read_manifest(folder: &Path) -> Result<Manifest, String> {
    let bytes = read_limited(&folder.join(MANIFEST_FILE), MAX_MANIFEST_BYTES)?;
    let mut manifest = parse_manifest(&bytes)?;
    manifest.author = read_limited(&folder.join(INFO_FILE), MAX_MANIFEST_BYTES)
        .and_then(|info| parse_author(&info))
        .ok();
    let image = |names: [&str; 2]| {
        names.iter().find_map(|name| {
            let bytes = read_limited(&folder.join(name), MAX_PREVIEW_BYTES).ok()?;
            Some(preview_url(name, &bytes))
        })
    };
    manifest.preview = image(PREVIEW_FILES);
    manifest.preview_en = image(PREVIEW_EN_FILES);
    Ok(manifest)
}

fn version_numbers(version: &str) -> Vec<u32> {
    version
        .split('.')
        .filter_map(|part| part.parse().ok())
        .collect()
}

/// Prüft ein Paket gegen das, was installiert ist. Liefert, ob erneut gefragt werden muss: beim
/// ersten Mal, bei neuen Rechten und wenn sich die Angaben zum Autor geändert haben.
fn needs_consent(installed: Option<&Manifest>, new: &Manifest) -> Result<bool, String> {
    let Some(old) = installed else {
        return Ok(true);
    };
    match version_numbers(&new.version).cmp(&version_numbers(&old.version)) {
        Ordering::Less => Err("olderVersion".into()),
        Ordering::Equal => Err("alreadyInstalled".into()),
        Ordering::Greater => {
            let wants_more = new.permissions.iter().any(|p| !old.permissions.contains(p));
            Ok(wants_more || new.author != old.author)
        }
    }
}

fn install_into(root: &Path, package: Package) -> Result<Manifest, String> {
    let target = root.join(&package.manifest.id);
    // Ein Update ohne Bild soll nicht das alte weiterzeigen.
    for name in PREVIEW_FILES.into_iter().chain(PREVIEW_EN_FILES) {
        let _ = fs::remove_file(target.join(name));
    }
    fs::create_dir_all(&target)
        .and_then(|()| {
            [&package.preview, &package.preview_en]
                .into_iter()
                .flatten()
                .try_for_each(|(name, bytes)| fs::write(target.join(name), bytes))
        })
        .and_then(|()| fs::write(target.join(CODE_FILE), package.code))
        .and_then(|()| fs::write(target.join(INFO_FILE), package.info_bytes))
        .and_then(|()| fs::write(target.join(MANIFEST_FILE), package.manifest_bytes))
        .map_err(|_| "writeFailed".to_string())?;
    Ok(package.manifest)
}

fn list_in(root: &Path) -> Vec<Manifest> {
    let Ok(entries) = fs::read_dir(root) else {
        return Vec::new();
    };
    let mut found: Vec<Manifest> = entries
        .flatten()
        .filter_map(|entry| read_manifest(&entry.path()).ok())
        .collect();
    found.sort_by_key(|manifest| manifest.name.to_lowercase());
    found
}

/// Löscht nur die Dateien, die wir selbst angelegt haben, nie einen ganzen Baum. Was das Plugin
/// gespeichert hat, bleibt für eine spätere Neuinstallation.
fn remove_from(root: &Path, id: &str) -> Result<(), String> {
    if !is_valid_id(id) {
        return Err("invalidManifest".into());
    }
    let folder = root.join(id);
    for file in [MANIFEST_FILE, CODE_FILE] {
        fs::remove_file(folder.join(file)).map_err(|_| "removeFailed".to_string())?;
    }
    for name in [INFO_FILE]
        .into_iter()
        .chain(PREVIEW_FILES)
        .chain(PREVIEW_EN_FILES)
    {
        let _ = fs::remove_file(folder.join(name));
    }
    // Liegt noch etwas im Ordner, bleibt er stehen.
    let _ = fs::remove_dir(&folder);
    Ok(())
}

fn plugins_dir(app: &AppHandle) -> Result<PathBuf, String> {
    crate::data_dir::data_dir(app)
        .map(|dir| dir.join("plugins"))
        .ok_or_else(|| "writeFailed".into())
}

/// „Plugin-Navigation“ gibt es nicht mehr; eine alte Installation räumt das Programm selbst weg.
pub fn remove_retired(app: &AppHandle) {
    let Ok(root) = plugins_dir(app) else {
        return;
    };
    let _ = fs::remove_file(root.join("mt-navigation").join("places.json"));
    let _ = remove_from(&root, "mt-navigation");
}

#[tauri::command]
pub fn list_plugins(app: AppHandle) -> Result<Vec<Manifest>, String> {
    Ok(list_in(&plugins_dir(&app)?))
}

/// Zeigt vor dem Installieren, wie das Plugin heißt, von wem es ist und was es darf.
#[tauri::command]
pub fn inspect_plugin(app: AppHandle, file: String) -> Result<Inspection, String> {
    let manifest = open_package(Path::new(&file))?.manifest;
    let installed = read_manifest(&plugins_dir(&app)?.join(&manifest.id)).ok();
    let needs_consent = needs_consent(installed.as_ref(), &manifest)?;
    Ok(Inspection {
        installed_version: installed.map(|old| old.version),
        needs_consent,
        manifest,
    })
}

#[tauri::command]
pub fn install_plugin(
    app: AppHandle,
    file: String,
    permissions: Vec<String>,
) -> Result<Manifest, String> {
    let package = open_package(Path::new(&file))?;
    // Wurde die Datei nach dem Ansehen ausgetauscht, gilt die Zustimmung nicht mehr.
    if package.manifest.permissions != permissions {
        return Err("changed".into());
    }
    let root = plugins_dir(&app)?;
    let installed = read_manifest(&root.join(&package.manifest.id)).ok();
    // Gleiche oder ältere Version auch hier abweisen, nicht nur in der Oberfläche.
    needs_consent(installed.as_ref(), &package.manifest)?;
    let manifest = install_into(&root, package)?;
    notify_changed(&app);
    Ok(manifest)
}

#[tauri::command]
pub fn remove_plugin(app: AppHandle, id: String) -> Result<(), String> {
    remove_from(&plugins_dir(&app)?, &id)?;
    notify_changed(&app);
    Ok(())
}

/// Der Programmtext eines installierten Plugins für seinen abgeschotteten Rahmen.
#[tauri::command]
pub fn plugin_code(app: AppHandle, id: String) -> Result<String, String> {
    if !is_valid_id(&id) {
        return Err("invalidManifest".into());
    }
    let file = plugins_dir(&app)?.join(id).join(CODE_FILE);
    String::from_utf8(read_limited(&file, MAX_CODE_BYTES)?).map_err(|_| "readFailed".into())
}

/// Nur in der Dev-Version: Alle Plugins aus dem Projektordner sind immer im neuesten Stand
/// installiert, auch ohne höhere Version. Ein dort entferntes Plugin kommt beim Start wieder.
#[cfg(debug_assertions)]
pub fn install_bundled(app: &AppHandle) {
    let source = Path::new(env!("CARGO_MANIFEST_DIR")).join("../plugins");
    let (Ok(entries), Ok(root)) = (fs::read_dir(source), plugins_dir(app)) else {
        return;
    };
    let is_zip = |path: &PathBuf| path.extension().is_some_and(|ext| ext == "zip");
    for file in entries.flatten().map(|entry| entry.path()).filter(is_zip) {
        if let Err(reason) = open_package(&file).and_then(|package| install_into(&root, package)) {
            eprintln!("Plugin {} nicht installiert: {reason}", file.display());
        }
    }
}

/// Ist ein Plugin mit diesem Recht installiert?
pub fn any_has_permission(app: &AppHandle, permission: &str) -> bool {
    plugins_dir(app).is_ok_and(|root| {
        list_in(&root)
            .iter()
            .any(|manifest| manifest.permissions.iter().any(|p| p == permission))
    })
}

/// Bricht ab, wenn das installierte Plugin das Recht nicht hat.
pub fn require_permission(app: &AppHandle, id: &str, permission: &str) -> Result<(), String> {
    if !is_valid_id(id) {
        return Err("invalidManifest".into());
    }
    let manifest = read_manifest(&plugins_dir(app)?.join(id))?;
    if manifest.permissions.iter().any(|p| p == permission) {
        Ok(())
    } else {
        Err("unknownPermission".into())
    }
}

/// Was ein Plugin ablegen darf: seinen eigenen Stand und das Menü für die Torte.
fn store_file(app: &AppHandle, id: &str, name: &str) -> Result<PathBuf, String> {
    if !is_valid_id(id) || !["data", "menu"].contains(&name) {
        return Err("invalidManifest".into());
    }
    let folder = plugins_dir(app)?.join(id);
    let manifest = read_manifest(&folder)?;
    // Das Menü wirkt im Programm und braucht darum das passende Recht.
    let may = |right: &str| manifest.permissions.iter().any(|p| p == right);
    if name == "menu" && !may("menu") {
        return Err("unknownPermission".into());
    }
    Ok(folder.join(format!("{name}.json")))
}

#[tauri::command]
pub fn plugin_store_read(app: AppHandle, id: String, name: String) -> Option<String> {
    let file = store_file(&app, &id, &name).ok()?;
    String::from_utf8(read_limited(&file, MAX_STORE_BYTES).ok()?).ok()
}

#[tauri::command]
pub fn plugin_store_write(
    app: AppHandle,
    id: String,
    name: String,
    json: String,
) -> Result<(), String> {
    let is_json = serde_json::from_str::<serde_json::Value>(&json).is_ok();
    if json.len() as u64 > MAX_STORE_BYTES || !is_json {
        return Err("writeFailed".into());
    }
    safe_file::write(&store_file(&app, &id, &name)?, &json)
        .map_err(|_| "writeFailed".to_string())?;
    notify_changed(&app);
    Ok(())
}

/// Was alle installierten Plugins unter diesem Namen abgelegt haben.
fn stored_by_all(app: &AppHandle, name: &str) -> Vec<String> {
    let Ok(root) = plugins_dir(app) else {
        return Vec::new();
    };
    list_in(&root)
        .into_iter()
        .filter_map(|manifest| plugin_store_read(app.clone(), manifest.id, name.into()))
        .collect()
}

/// Die Menüs aller installierten Plugins, die Button zur Torte hinzufügen dürfen.
#[tauri::command]
pub fn plugin_menus(app: AppHandle) -> Vec<String> {
    stored_by_all(&app, "menu")
}

fn notify_changed(app: &AppHandle) {
    // Mit dem Profil-Plugin kommen und gehen Tray-Einträge und Tastenkombinationen.
    crate::tray::refresh(app);
    crate::profiles::sync_hotkeys(app);
    // Scheitert die Meldung, liest die Torte das Menü beim nächsten Start.
    let _ = app.emit("plugins:changed", ());
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::plugin_package::read_package;
    use crate::plugin_package::tests::{MANIFEST, zip_of};

    #[test]
    fn only_a_newer_version_replaces_an_installed_plugin() {
        let old = parse_manifest(MANIFEST.as_bytes()).unwrap();
        let version = |v: &str| Manifest {
            version: v.into(),
            ..old.clone()
        };
        assert_eq!(needs_consent(None, &old), Ok(true));
        assert_eq!(needs_consent(Some(&old), &version("1.10.0")), Ok(false));
        assert_eq!(
            needs_consent(Some(&old), &old),
            Err("alreadyInstalled".into())
        );
        assert_eq!(
            needs_consent(Some(&old), &version("0.9.9")),
            Err("olderVersion".into())
        );
        let mut greedy = version("2.0.0");
        greedy.permissions.push("profiles".into());
        assert_eq!(needs_consent(Some(&old), &greedy), Ok(true));
    }

    #[test]
    fn install_list_and_remove() {
        let root = std::env::temp_dir().join(format!("mt-plugin-test-{}", std::process::id()));
        let files = [
            (MANIFEST_FILE, MANIFEST),
            (INFO_FILE, r#"{"name":"Kim","discord":"kim"}"#),
            (CODE_FILE, "// leer"),
        ];

        install_into(&root, read_package(zip_of(&files)).unwrap()).unwrap();
        let listed = list_in(&root);
        assert_eq!(listed[0].author.as_ref().unwrap().name, "Kim");
        remove_from(&root, "mt-test").unwrap();
        assert!(list_in(&root).is_empty());

        let _ = fs::remove_dir_all(&root);
    }
}
