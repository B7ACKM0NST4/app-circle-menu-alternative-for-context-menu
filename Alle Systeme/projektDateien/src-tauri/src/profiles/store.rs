//! Der Inhalt der Profildatei: Aufbau, Lesen, Schreiben und Zusammenführen.

use std::{
    collections::BTreeMap,
    fs,
    io::ErrorKind,
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};

use serde::{Deserialize, Serialize};
use tauri::AppHandle;

use crate::{
    names, safe_file,
    settings::{Hotkey, Settings},
};

use super::{DEFAULT_CATEGORY, FILE_NAME};

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Profile {
    pub name: String,
    pub settings: Settings,
    /// Sekunden seit 1970; bestimmt das „zuletzt gespeicherte“ Profil.
    pub saved_at: u64,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Category {
    pub name: String,
    pub profiles: Vec<Profile>,
    /// Das Profil mit Sternchen; `None` heißt: immer das zuletzt gespeicherte.
    pub starred: Option<String>,
    /// Tastenkombination, die diese Kategorie wählt; `None` heißt: keine.
    pub hotkey: Option<Hotkey>,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct Store {
    pub categories: Vec<Category>,
    /// Die Kategorie, die im Tray gerade gewählt ist.
    pub active: String,
}

impl Store {
    /// Jede Datei hat mindestens eine Kategorie, und `active` zeigt auf eine vorhandene.
    pub(super) fn normalized(mut self) -> Self {
        if self.categories.is_empty() {
            self.categories.push(Category {
                name: DEFAULT_CATEGORY.into(),
                ..Category::default()
            });
        }
        if !self.categories.iter().any(|c| c.name == self.active) {
            self.active.clone_from(&self.categories[0].name);
        }
        self
    }

    pub(super) fn category_mut(&mut self, name: &str) -> Result<&mut Category, String> {
        self.categories
            .iter_mut()
            .find(|c| c.name == name)
            .ok_or_else(|| {
                if names::is_german() {
                    format!("Kategorie „{name}“ gibt es nicht")
                } else {
                    format!("Category “{name}” does not exist")
                }
            })
    }
}

/// Das Profil, das für die Kategorie gilt: das mit Sternchen, sonst das zuletzt gespeicherte.
pub fn effective(category: &Category) -> Option<&Profile> {
    let pinned = category
        .starred
        .as_ref()
        .and_then(|name| category.profiles.iter().find(|p| &p.name == name));
    pinned.or_else(|| category.profiles.iter().max_by_key(|p| p.saved_at))
}

/// Versteht den Inhalt der Datei; das alte Format (nur Name → Einstellungen) wird zur Kategorie
/// „Standard“. `None` heißt: unlesbar.
pub(super) fn parse(text: &str) -> Option<Store> {
    // Manche Editoren setzen beim Speichern eine Marke an den Anfang.
    let text = text.trim_start_matches('\u{feff}');
    let value = serde_json::from_str::<serde_json::Value>(text).ok()?;
    if value.get("categories").is_some() {
        let store = serde_json::from_value::<Store>(value).ok()?;
        return Some(store.normalized());
    }
    let old: BTreeMap<String, Settings> = serde_json::from_value(value).ok()?;
    Some(Store {
        categories: vec![Category {
            name: DEFAULT_CATEGORY.into(),
            profiles: old
                .into_iter()
                .map(|(name, settings)| Profile {
                    name,
                    settings,
                    saved_at: 0,
                })
                .collect(),
            starred: None,
            hotkey: None,
        }],
        active: DEFAULT_CATEGORY.into(),
    })
}

/// Ordner der Profile: der eigene, wenn einer gewählt ist, sonst der des Programms.
pub(super) fn folder(app: &AppHandle, custom: &str) -> Option<PathBuf> {
    let custom = custom.trim();
    if custom.is_empty() {
        crate::data_dir::data_dir(app)
    } else {
        Some(PathBuf::from(custom))
    }
}

/// Nur zum Anzeigen: Was sich nicht lesen lässt, erscheint leer. Wer ändert, nimmt `load`.
pub fn read(app: &AppHandle, custom: &str) -> Store {
    load(app, custom).unwrap_or_else(|_| Store::default().normalized())
}

/// Der Stand der Datei. Ohne Datei gibt es noch keine Profile; eine unlesbare ist ein Fehler, damit
/// sie nie mit einem leeren Stand überschrieben wird.
pub(super) fn load(app: &AppHandle, custom: &str) -> Result<Store, String> {
    let dir = folder(app, custom).ok_or(names::tr(
        "Kein Ordner für die Profile",
        "No folder for the profiles",
    ))?;
    load_file(&dir.join(FILE_NAME))
}

pub(super) fn load_file(path: &Path) -> Result<Store, String> {
    match fs::read_to_string(path) {
        Ok(text) => parse(&text).ok_or_else(|| unreadable(path)),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(Store::default().normalized()),
        Err(_) => Err(unreadable(path)),
    }
}

pub(super) fn unreadable(path: &Path) -> String {
    format!(
        "{}: {}",
        names::tr(
            "Die Profildatei lässt sich nicht lesen. Sie bleibt unverändert",
            "The profile file cannot be read. It is left unchanged"
        ),
        path.display()
    )
}

pub(super) fn write(app: &AppHandle, custom: &str, store: &Store) -> Result<(), String> {
    let dir = folder(app, custom).ok_or(names::tr(
        "Kein Ordner für die Profile",
        "No folder for the profiles",
    ))?;
    let text = serde_json::to_string_pretty(store).map_err(|e| e.to_string())?;
    let path = dir.join(FILE_NAME);
    fs::create_dir_all(&dir)
        .and_then(|()| safe_file::write(&path, &text))
        .map_err(|e| write_error(&path, &e))
}

/// „Zugriff verweigert“ allein hilft nicht weiter; die Meldung nennt darum die Datei.
pub(super) fn write_error(path: &Path, error: &std::io::Error) -> String {
    let hint = if error.kind() == std::io::ErrorKind::PermissionDenied {
        names::tr(
            " Wähle unter „Speicherort“ einen Ordner, in dem du schreiben darfst, oder den Ordner im Programm.",
            " Under “Storage location” choose a folder you may write to, or the folder inside the program.",
        )
    } else {
        ""
    };
    format!(
        "{}: {} ({error}).{hint}",
        names::tr(
            "Die Profile lassen sich nicht speichern",
            "The profiles cannot be saved"
        ),
        path.display()
    )
}

pub(super) fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |d| d.as_secs())
}

/// Fügt die Kategorien und Profile aus `source` zu `target` hinzu, ohne etwas zu überschreiben:
/// Ein Profil mit schon vergebenem Namen bekommt einen Zusatz im Namen.
pub(super) fn merge(mut target: Store, source: Store) -> Store {
    for category in source.categories {
        let Some(existing) = target
            .categories
            .iter_mut()
            .find(|c| c.name == category.name)
        else {
            target.categories.push(category);
            continue;
        };
        for mut profile in category.profiles {
            while existing.profiles.iter().any(|p| p.name == profile.name) {
                profile
                    .name
                    .push_str(names::tr(" (verschoben)", " (moved)"));
            }
            existing.profiles.push(profile);
        }
        if existing.hotkey.is_none() {
            existing.hotkey = category.hotkey;
        }
    }
    target.normalized()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn profile(name: &str, saved_at: u64) -> Profile {
        Profile {
            name: name.into(),
            saved_at,
            ..Profile::default()
        }
    }

    #[test]
    fn merge_keeps_both_profiles_with_same_name() {
        let make = |profiles| Store {
            categories: vec![Category {
                name: "A".into(),
                profiles,
                starred: None,
                hotkey: None,
            }],
            active: "A".into(),
        };
        let merged = merge(
            make(vec![profile("eins", 1)]),
            make(vec![profile("eins", 2), profile("zwei", 3)]),
        );
        let names: Vec<_> = merged.categories[0]
            .profiles
            .iter()
            .map(|p| p.name.as_str())
            .collect();
        let renamed = format!("eins{}", names::tr(" (verschoben)", " (moved)"));
        assert_eq!(names, ["eins", renamed.as_str(), "zwei"]);
    }

    #[test]
    fn latest_profile_wins_without_star() {
        let category = Category {
            name: "A".into(),
            profiles: vec![profile("alt", 1), profile("neu", 5), profile("mitte", 3)],
            starred: None,
            hotkey: None,
        };
        assert_eq!(effective(&category).map(|p| p.name.as_str()), Some("neu"));
    }

    #[test]
    fn star_beats_latest() {
        let category = Category {
            name: "A".into(),
            profiles: vec![profile("alt", 1), profile("neu", 5)],
            starred: Some("alt".into()),
            hotkey: None,
        };
        assert_eq!(effective(&category).map(|p| p.name.as_str()), Some("alt"));
    }

    #[test]
    fn missing_star_falls_back_to_latest() {
        let category = Category {
            name: "A".into(),
            profiles: vec![profile("neu", 5)],
            starred: Some("weg".into()),
            hotkey: None,
        };
        assert_eq!(effective(&category).map(|p| p.name.as_str()), Some("neu"));
    }

    #[test]
    fn old_file_becomes_default_category() {
        let store = parse(r#"{"Büro": {}, "Zuhause": {}}"#).unwrap();
        assert_eq!(store.categories.len(), 1);
        assert_eq!(store.categories[0].name, DEFAULT_CATEGORY);
        assert_eq!(store.categories[0].profiles.len(), 2);
        assert_eq!(store.active, DEFAULT_CATEGORY);
    }

    #[test]
    fn empty_store_gets_default_category() {
        let store = parse(r#"{"categories": []}"#).unwrap();
        assert_eq!(store.categories.len(), 1);
        assert_eq!(store.active, DEFAULT_CATEGORY);
    }

    #[test]
    fn unreadable_content_is_not_an_empty_store() {
        let unknown_value =
            r#"{"categories":[{"name":"A","profiles":[{"settings":{"trigger":"neu"}}]}]}"#;
        for broken in ["", "kaputt", r#"{"categories": ["#, unknown_value] {
            assert!(parse(broken).is_none(), "{broken}");
        }
        assert!(parse("\u{feff}{}").is_some());
    }
}
