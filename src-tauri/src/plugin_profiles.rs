//! Was ein Plugin mit dem Recht `profiles` an den Profilen tun darf. Es nennt nur Namen und
//! Auswahlen: Gespeichert werden immer die laufenden Einstellungen, geladen nur gespeicherte, und
//! zurück bekommt es von den Einstellungen nur, was seine Seite anzeigt.

use crate::names;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};

use crate::{
    plugins,
    profiles::{self, Store},
    settings::{self, Hotkey, Settings},
    tray,
};

#[derive(Deserialize, Debug)]
#[serde(
    tag = "action",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum Request {
    Read,
    AddCategory {
        name: String,
    },
    DeleteCategory {
        name: String,
        keep_backup: bool,
    },
    SaveProfile {
        category: String,
        name: String,
    },
    DeleteProfile {
        category: String,
        name: String,
        keep_backup: bool,
    },
    LoadProfile {
        category: String,
        name: String,
    },
    SetStar {
        category: String,
        name: Option<String>,
    },
    SetHotkey {
        category: String,
        hotkey: Option<Hotkey>,
    },
    Activate {
        name: String,
    },
    SetOptions(Options),
}

/// Die vier Einstellungen rund um Kategorien, die das Plugin ändern darf.
#[derive(Serialize, Deserialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Options {
    tray_switch: String,
    profile_layout: String,
    tray_category_menu: String,
    tray_category_position: String,
}

impl Options {
    fn of(settings: &Settings) -> Self {
        Self {
            tray_switch: settings.tray_switch.clone(),
            profile_layout: settings.profile_layout.clone(),
            tray_category_menu: settings.tray_category_menu.clone(),
            tray_category_position: settings.tray_category_position.clone(),
        }
    }

    fn is_known(&self) -> bool {
        ["discard", "save"].contains(&self.tray_switch.as_str())
            && ["stacked", "side"].contains(&self.profile_layout.as_str())
            && ["submenu", "flat"].contains(&self.tray_category_menu.as_str())
            && ["top", "bottom"].contains(&self.tray_category_position.as_str())
    }
}

fn view(store: &Store, current: &Settings) -> serde_json::Value {
    let categories: Vec<_> = store
        .categories
        .iter()
        .map(|category| {
            let listed: Vec<_> = category
                .profiles
                .iter()
                .map(|profile| {
                    serde_json::json!({
                        "name": profile.name,
                        "savedAt": profile.saved_at,
                        "settings": {
                            "themeMode": profile.settings.theme_mode,
                            "theme": profile.settings.theme,
                        },
                    })
                })
                .collect();
            serde_json::json!({
                "name": category.name,
                "profiles": listed,
                "starred": category.starred,
                "hotkey": category.hotkey,
            })
        })
        .collect();

    let mut options = serde_json::json!(Options::of(current));
    // Damit die Seite meldet, wenn eine Kombination schon der Auslöser ist.
    options["trigger"] = serde_json::json!(current.trigger);
    options["hotkey"] = serde_json::json!(current.hotkey);
    serde_json::json!({
        "store": { "categories": categories, "active": store.active },
        "options": options,
    })
}

/// Übernimmt neue Einstellungen und sagt es dem Einstellungsfenster, das sie sonst überschriebe.
fn apply(app: &AppHandle, next: &Settings) -> Result<(), String> {
    settings::commit(app, next)?;
    tray::refresh(app);
    let _ = app.emit("settings:replaced", next);
    Ok(())
}

fn run(app: &AppHandle, request: Request) -> Result<(), String> {
    let current = settings::load(app);
    let dir = current.profiles_dir.clone();
    let app_handle = app.clone();
    match request {
        Request::Read => {}
        Request::AddCategory { name } => {
            profiles::add_category(app_handle, dir, name)?;
        }
        Request::DeleteCategory { name, keep_backup } => {
            profiles::delete_category(app_handle, dir, name, keep_backup)?;
        }
        Request::SaveProfile { category, name } => {
            profiles::save_profile(app_handle, dir, category, name, current)?;
        }
        Request::DeleteProfile {
            category,
            name,
            keep_backup,
        } => {
            profiles::delete_profile(app_handle, dir, category, name, keep_backup)?;
        }
        Request::LoadProfile { category, name } => {
            let stored = profiles::read(app, &dir)
                .categories
                .into_iter()
                .filter(|c| c.name == category)
                .flat_map(|c| c.profiles)
                .find(|p| p.name == name)
                .ok_or(names::tr(
                    "Das Profil gibt es nicht mehr",
                    "This profile no longer exists",
                ))?;
            apply(
                app,
                &profiles::keep_program_settings(stored.settings, current),
            )?;
        }
        Request::SetStar { category, name } => {
            profiles::set_star(app_handle, dir, category, name)?;
        }
        Request::SetHotkey { category, hotkey } => {
            profiles::set_category_hotkey(app_handle, dir, category, hotkey)?;
        }
        Request::Activate { name } => {
            if let Some(next) = profiles::activate(app, &dir, &name)? {
                let _ = app.emit("settings:replaced", &next);
            }
        }
        Request::SetOptions(options) => {
            if !options.is_known() {
                return Err(names::tr("Unbekannte Auswahl", "Unknown selection").into());
            }
            let mut next = current;
            next.tray_switch = options.tray_switch;
            next.profile_layout = options.profile_layout;
            next.tray_category_menu = options.tray_category_menu;
            next.tray_category_position = options.tray_category_position;
            apply(app, &next)?;
        }
    }
    Ok(())
}

#[tauri::command]
pub fn plugin_profiles(
    app: AppHandle,
    id: String,
    request: Request,
) -> Result<serde_json::Value, String> {
    plugins::require_permission(&app, &id, "profiles")?;
    run(&app, request)?;
    let current = settings::load(&app);
    Ok(view(&profiles::read(&app, &current.profiles_dir), &current))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::profiles::{Category, Profile};

    #[test]
    fn view_hands_out_only_what_the_page_shows() {
        let secret = Settings {
            profiles_dir: "C:\\geheim".into(),
            ..Settings::default()
        };
        let store = Store {
            categories: vec![Category {
                name: "A".into(),
                profiles: vec![Profile {
                    name: "eins".into(),
                    settings: secret.clone(),
                    saved_at: 1,
                }],
                starred: None,
                hotkey: None,
            }],
            active: "A".into(),
        };
        assert!(!view(&store, &secret).to_string().contains("geheim"));
    }

    #[test]
    fn requests_from_the_plugin_are_understood() {
        let request = |json: &str| serde_json::from_str::<Request>(json);
        assert!(request(r#"{"action":"setStar","category":"A","name":null}"#).is_ok());
        assert!(request(r#"{"action":"deleteCategory","name":"A","keepBackup":true}"#).is_ok());
        assert!(request(r#"{"action":"setSettings"}"#).is_err());
    }
}
