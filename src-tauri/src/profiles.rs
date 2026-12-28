//! Einstellungsprofile in Kategorien: alle Einstellungen unter einem Namen sichern und wieder laden.
//!
//! Jede Kategorie (zum Beispiel ein Benutzer am gemeinsamen PC) hat ein Profil mit Sternchen, das
//! gilt, wenn man die Kategorie im Tray wählt. Ohne eigene Wahl ist das zuletzt gespeicherte.
//!
//! Die Datei liegt standardmäßig im Konfigurationsordner des Programms. Wer will, wählt einen
//! eigenen Ordner. Der Ordner kommt bei jedem Aufruf vom Einstellungsfenster, damit Liste und
//! Speichern nie von einem noch nicht gespeicherten Stand abhängen.

use crate::names;
use std::fs;

use tauri::{AppHandle, Emitter};

use crate::{
    plugins, safe_file, settings,
    settings::{Hotkey, Settings},
    tray,
};

mod store;

pub use store::{Category, Profile, Store, effective, read};
use store::{folder, load, load_file, merge, now, parse, unreadable, write, write_error};

const FILE_NAME: &str = "profiles.json";
const ARCHIVE_NAME: &str = "profiles-geloescht.json";
const DEFAULT_CATEGORY: &str = "Standard";

/// Ändert die Datei und gibt den neuen Stand zurück; das Tray-Menü folgt gleich mit.
fn edit(
    app: &AppHandle,
    dir: &str,
    change: impl FnOnce(&mut Store) -> Result<(), String>,
) -> Result<Store, String> {
    let mut store = load(app, dir)?;
    change(&mut store)?;
    let store = store.normalized();
    write(app, dir, &store)?;
    tray::refresh(app);
    sync_hotkeys(app);
    Ok(store)
}

/// Gibt dem Hook die Tastenkombinationen aller Kategorien. Aufruf beim Start und nach jeder
/// Änderung an Kategorien oder am Speicherort der Profile.
pub fn sync_hotkeys(app: &AppHandle) {
    let store = read(app, &settings::load(app).profiles_dir);
    // Kategorien gibt es nur mit dem Plugin; ohne es wirkt auch keine Kombination.
    let wanted = plugins::any_has_permission(app, "profiles");
    let entries: Vec<(String, Hotkey)> = store
        .categories
        .into_iter()
        .filter(|_| wanted)
        .filter_map(|c| c.hotkey.map(|hotkey| (c.name, hotkey)))
        .collect();
    crate::hook::set_category_hotkeys(&entries);
}

/// Legt die Tastenkombination einer Kategorie fest; `None` nimmt sie weg.
#[tauri::command]
pub fn set_category_hotkey(
    app: AppHandle,
    dir: String,
    category: String,
    hotkey: Option<Hotkey>,
) -> Result<Store, String> {
    edit(&app, &dir, |store| {
        store.category_mut(&category)?.hotkey = hotkey;
        Ok(())
    })
}

#[tauri::command]
pub fn profile_store(app: AppHandle, dir: String) -> Result<Store, String> {
    load(&app, &dir)
}

/// Legt in der Kategorie ein Profil an oder überschreibt das gleichnamige.
#[tauri::command]
pub fn save_profile(
    app: AppHandle,
    dir: String,
    category: String,
    name: String,
    settings: Settings,
) -> Result<Store, String> {
    let name = name.trim().to_owned();
    if name.is_empty() {
        return Err(names::tr(
            "Der Name darf nicht leer sein",
            "The name must not be empty",
        )
        .into());
    }
    edit(&app, &dir, |store| {
        let target = store.category_mut(&category)?;
        let profile = Profile {
            name: name.clone(),
            settings,
            saved_at: now(),
        };
        match target.profiles.iter_mut().find(|p| p.name == name) {
            Some(existing) => *existing = profile,
            None => target.profiles.push(profile),
        }
        Ok(())
    })
}

/// Legt Gelöschtes in die Sicherungsdatei neben den Profilen, damit es sich von Hand zurückholen
/// lässt. Ohne Sicherung (`keep_backup` falsch) verschwindet es ganz vom Computer.
fn keep_in_archive(
    app: &AppHandle,
    dir: &str,
    keep_backup: bool,
    removed: Category,
) -> Result<(), String> {
    if !keep_backup {
        return Ok(());
    }
    let folder = folder(app, dir).ok_or(names::tr(
        "Kein Ordner für die Profile",
        "No folder for the profiles",
    ))?;
    let path = folder.join(ARCHIVE_NAME);
    let old = match load_file(&path) {
        Ok(old) => old,
        Err(_) => {
            safe_file::set_aside(&path).map_err(|e| write_error(&path, &e))?;
            Store::default()
        }
    };
    let source = Store {
        categories: vec![removed],
        active: String::new(),
    };
    // Die Sicherung ist nur ein Behälter; leere Standardkategorie oder Zeiger sind hier egal.
    let archive = merge(
        Store {
            categories: old.categories,
            active: String::new(),
        },
        source,
    );
    fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
    let text = serde_json::to_string_pretty(&archive).map_err(|e| e.to_string())?;
    safe_file::write(&path, &text).map_err(|e| write_error(&path, &e))
}

/// Löscht ein Profil. Mit `keep_backup` landet es vorher in der Sicherungsdatei.
#[tauri::command]
pub fn delete_profile(
    app: AppHandle,
    dir: String,
    category: String,
    name: String,
    keep_backup: bool,
) -> Result<Store, String> {
    edit(&app, &dir, |store| {
        let target = store.category_mut(&category)?;
        if let Some(profile) = target.profiles.iter().find(|p| p.name == name) {
            let removed = Category {
                name: category.clone(),
                profiles: vec![profile.clone()],
                ..Category::default()
            };
            // Erst sichern, dann löschen: Scheitert die Sicherung, bleibt alles, wie es ist.
            keep_in_archive(&app, &dir, keep_backup, removed)?;
        }
        target.profiles.retain(|p| p.name != name);
        if target.starred.as_deref() == Some(name.as_str()) {
            target.starred = None;
        }
        Ok(())
    })
}

/// Setzt das Sternchen; `None` nimmt es weg, dann gilt wieder das zuletzt gespeicherte Profil.
#[tauri::command]
pub fn set_star(
    app: AppHandle,
    dir: String,
    category: String,
    name: Option<String>,
) -> Result<Store, String> {
    edit(&app, &dir, |store| {
        store.category_mut(&category)?.starred = name;
        Ok(())
    })
}

#[tauri::command]
pub fn add_category(app: AppHandle, dir: String, name: String) -> Result<Store, String> {
    let name = name.trim().to_owned();
    if name.is_empty() {
        return Err(names::tr(
            "Der Name darf nicht leer sein",
            "The name must not be empty",
        )
        .into());
    }
    edit(&app, &dir, |store| {
        if store.categories.iter().any(|c| c.name == name) {
            return Err(if names::is_german() {
                format!("Die Kategorie „{name}“ gibt es schon")
            } else {
                format!("The category “{name}” already exists")
            });
        }
        store.categories.push(Category {
            name,
            ..Category::default()
        });
        Ok(())
    })
}

/// Löscht eine Kategorie samt Profilen; die letzte bleibt immer bestehen.
#[tauri::command]
pub fn delete_category(
    app: AppHandle,
    dir: String,
    name: String,
    keep_backup: bool,
) -> Result<Store, String> {
    edit(&app, &dir, |store| {
        if store.categories.len() > 1 {
            if let Some(category) = store.categories.iter().find(|c| c.name == name) {
                keep_in_archive(&app, &dir, keep_backup, category.clone())?;
            }
            store.categories.retain(|c| c.name != name);
        }
        Ok(())
    })
}

/// Sichert die laufenden Einstellungen in das Profil, das in der aktiven Kategorie gilt. `saved_at`
/// bleibt unverändert, damit sich die Sternchen-Regel nicht verschiebt. Gibt es noch kein Profil,
/// entsteht eines namens „Automatisch“.
fn save_into_active(store: &mut Store, current: &Settings) {
    let active = store.active.clone();
    let Ok(category) = store.category_mut(&active) else {
        return;
    };
    let target = effective(category).map(|p| p.name.clone());
    match target.and_then(|name| category.profiles.iter_mut().find(|p| p.name == name)) {
        Some(profile) => profile.settings = current.clone(),
        None => category.profiles.push(Profile {
            name: names::tr("Automatisch", "Automatic").into(),
            settings: current.clone(),
            saved_at: now(),
        }),
    }
}

/// Wählt die Kategorie und lädt ihr Profil. Geladen wird alles außer dem, was zum Programm gehört
/// (Speicherort, Navigation, Anzeige der Kategorien, die Frage nach der Verknüpfung).
pub fn activate(app: &AppHandle, dir: &str, name: &str) -> Result<Option<Settings>, String> {
    let current = settings::load(app);
    let mut store = load(app, dir)?;
    if current.tray_switch == "save" && store.active != name {
        save_into_active(&mut store, &current);
    }
    let loaded = store
        .category_mut(name)
        .map(|category| effective(category).map(|p| p.settings.clone()))?;
    store.active = name.to_owned();
    write(app, dir, &store)?;
    tray::refresh(app);
    let Some(mut next) = loaded else {
        return Ok(None);
    };
    next = keep_program_settings(next, current);
    settings::commit(app, &next)?;
    Ok(Some(next))
}

/// Was zum Programm gehört, bleibt beim Laden eines Profils, wie es ist.
pub fn keep_program_settings(mut next: Settings, current: Settings) -> Settings {
    next.ui_theme = current.ui_theme;
    next.ui_animation = current.ui_animation;
    next.multiple_sections = current.multiple_sections;
    next.dev_third_ring = current.dev_third_ring;
    next.language = current.language;
    next.tray_switch = current.tray_switch;
    next.profiles_dir = current.profiles_dir;
    next.shortcut_asked = current.shortcut_asked;
    next.profile_layout = current.profile_layout;
    next.tray_category_menu = current.tray_category_menu;
    next.tray_category_position = current.tray_category_position;
    next
}

#[tauri::command]
pub fn activate_category(
    app: AppHandle,
    dir: String,
    name: String,
) -> Result<Option<Settings>, String> {
    activate(&app, &dir, &name)
}

/// Aufruf aus dem Tray: wählt die Kategorie und meldet dem Einstellungsfenster die neuen Werte.
pub fn activate_from_tray(app: &AppHandle, name: &str) {
    let dir = settings::load(app).profiles_dir;
    if let Ok(Some(next)) = activate(app, &dir, name) {
        let _ = app.emit("settings:replaced", &next);
    }
}

/// Verschiebt die Profile aus dem Standardordner des Programms in den eigenen Ordner `dir`. Die
/// Datei im Standardordner wird erst gelöscht, wenn der neue Stand im eigenen Ordner steht.
#[tauri::command]
pub fn move_profiles(app: AppHandle, dir: String) -> Result<Store, String> {
    if dir.trim().is_empty() {
        return Err(names::tr(
            "Es ist kein eigener Ordner gewählt",
            "No own folder is chosen",
        )
        .into());
    }
    let source_path = folder(&app, "")
        .ok_or(names::tr(
            "Kein Standardordner für die Profile",
            "No default folder for the profiles",
        ))?
        .join(FILE_NAME);
    let source_text = fs::read_to_string(&source_path).map_err(|_| {
        names::tr(
            "Im Standardordner liegen keine Profile",
            "There are no profiles in the default folder",
        )
    })?;
    let source = parse(&source_text).ok_or_else(|| unreadable(&source_path))?;
    let merged = merge(load(&app, &dir)?, source);
    write(&app, &dir, &merged)?;
    // Erst wenn das Ergebnis wirklich lesbar im neuen Ordner liegt, verschwindet das Original.
    let written = load(&app, &dir)?;
    if written.categories.len() != merged.categories.len() {
        return Err(names::tr(
            "Das Kopieren hat nicht geklappt; im Standardordner bleibt alles",
            "Copying failed; everything stays in the default folder",
        )
        .into());
    }
    fs::remove_file(&source_path).map_err(|e| e.to_string())?;
    tray::refresh(&app);
    sync_hotkeys(&app);
    Ok(merged)
}

/// Liegen im Standardordner Profile, die man in den eigenen Ordner verschieben könnte?
#[tauri::command]
pub fn has_default_profiles(app: AppHandle) -> bool {
    folder(&app, "").is_some_and(|dir| dir.join(FILE_NAME).is_file())
}

/// Der Ordner, in dem die Profile liegen, als Text für die Anzeige.
#[tauri::command]
pub fn profiles_location(app: AppHandle, dir: String) -> String {
    folder(&app, &dir)
        .map(|path| path.display().to_string())
        .unwrap_or_default()
}
