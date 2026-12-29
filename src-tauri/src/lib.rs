// Was mit dem Betriebssystem spricht, gibt es zweimal: Die Windows-Fassung liegt direkt in `src`,
// die für Linux unter `src/linux` mit denselben Funktionsnamen.
#[cfg_attr(target_os = "linux", path = "linux/actions.rs")]
mod actions;
#[cfg_attr(target_os = "linux", path = "linux/appicons.rs")]
mod appicons;
#[cfg_attr(target_os = "linux", path = "linux/autostart.rs")]
mod autostart;
mod crash;
mod data_dir;
#[cfg_attr(target_os = "linux", path = "linux/desktop.rs")]
mod desktop;
#[cfg(target_os = "linux")]
#[path = "linux/desktop_entries.rs"]
mod desktop_entries;
#[cfg(target_os = "linux")]
#[path = "linux/detach.rs"]
mod detach;
#[cfg(target_os = "linux")]
#[path = "linux/dolphin.rs"]
mod dolphin;
#[cfg_attr(target_os = "linux", path = "linux/explorer.rs")]
mod explorer;
#[cfg_attr(target_os = "linux", path = "linux/foreground.rs")]
mod foreground;
#[cfg_attr(target_os = "linux", path = "linux/hook.rs")]
mod hook;
#[cfg(target_os = "linux")]
#[path = "linux/input.rs"]
mod input;
#[cfg_attr(target_os = "linux", path = "linux/installed_apps.rs")]
mod installed_apps;
#[cfg(target_os = "linux")]
#[path = "linux/kde.rs"]
mod kde;
#[cfg(target_os = "linux")]
#[path = "linux/kde_desktop.rs"]
mod kde_desktop;
#[cfg(target_os = "linux")]
#[path = "linux/kwin.rs"]
mod kwin;
#[cfg(target_os = "linux")]
#[path = "linux/launcher.rs"]
mod launcher;
#[cfg(target_os = "linux")]
#[path = "linux/layer_shell.rs"]
mod layer_shell;
mod names;
#[cfg_attr(target_os = "linux", path = "linux/newfile.rs")]
mod newfile;
#[cfg_attr(target_os = "linux", path = "linux/newtypes.rs")]
mod newtypes;
mod overlay;
#[cfg(target_os = "linux")]
#[path = "linux/overlay_window.rs"]
mod overlay_window;
mod plugin_manifest;
mod plugin_package;
mod plugin_profiles;
mod plugins;
#[cfg(windows)]
mod powershell;
mod profiles;
#[cfg_attr(target_os = "linux", path = "linux/programs.rs")]
mod programs;
#[cfg(windows)]
mod rename;
mod safe_file;
#[cfg(target_os = "linux")]
#[path = "linux/session.rs"]
mod session;
mod settings;
#[cfg_attr(target_os = "linux", path = "linux/shortcuts.rs")]
mod shortcuts;
#[cfg_attr(target_os = "linux", path = "linux/title_bar.rs")]
mod title_bar;
mod tray;
#[cfg(target_os = "linux")]
#[path = "linux/x11.rs"]
mod x11;

use tauri::{AppHandle, Manager, WindowEvent};

use settings::Settings;

#[tauri::command]
fn hide_overlay(app: AppHandle) {
    overlay::hide(&app);
}

#[tauri::command]
fn run_action(app: AppHandle, action: String) {
    actions::run(&app, action);
}

#[tauri::command]
fn get_settings(app: AppHandle) -> Settings {
    settings::load(&app)
}

#[tauri::command]
fn save_settings(app: AppHandle, settings: Settings) -> Result<(), String> {
    settings::commit(&app, &settings)
}

#[tauri::command]
fn list_new_types() -> Vec<newtypes::NewType> {
    newtypes::list()
}

#[tauri::command]
fn list_known_programs() -> Vec<String> {
    programs::known_programs()
}

/// Öffnet unter KDE ein Rechtsklick auf den Desktop den Kreis?
#[tauri::command]
fn desktop_right_click_available() -> bool {
    #[cfg(target_os = "linux")]
    return kde_desktop::is_available();
    #[cfg(not(target_os = "linux"))]
    false
}

/// Kann das Programm Maustasten als Auslöser abfangen? Unter KDE mit Wayland geht nur eine
/// Tastenkombination.
#[tauri::command]
fn mouse_triggers_available() -> bool {
    #[cfg(target_os = "linux")]
    return session::has_trigger() && !session::is_kde_wayland();
    #[cfg(not(target_os = "linux"))]
    true
}

/// Gibt es hier überhaupt einen Auslöser? Sonst sagen die Einstellungen das, statt „läuft“ zu zeigen.
#[tauri::command]
fn trigger_available() -> bool {
    #[cfg(target_os = "linux")]
    return session::has_trigger();
    #[cfg(not(target_os = "linux"))]
    true
}

#[tauri::command]
fn quit_app(app: AppHandle) {
    app.exit(0);
}

/// Der Overlay schließt bei Fokusverlust, das Einstellungsfenster versteckt sich nur, damit das
/// Programm im Hintergrund weiterläuft.
fn handle_window_events(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(overlay::OVERLAY_LABEL) {
        let handle = app.clone();
        window.on_window_event(move |event| {
            if let WindowEvent::Focused(false) = event {
                overlay::hide(&handle);
            }
        });
    }
    if let Some(window) = app.get_webview_window(tray::SETTINGS_LABEL) {
        let hidden = window.clone();
        window.on_window_event(move |event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                api.prevent_close();
                let _ = hidden.hide();
            }
        });
    }
}

pub fn set_window_titles(app: &AppHandle) {
    for (label, title) in [
        (overlay::OVERLAY_LABEL, names::APP_NAME.to_string()),
        (tray::SETTINGS_LABEL, names::settings_title()),
    ] {
        if let Some(window) = app.get_webview_window(label) {
            let _ = window.set_title(&title);
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(target_os = "linux")]
    #[cfg(target_os = "linux")]
    if detach::restarted_without_terminal() {
        return;
    }
    tauri::Builder::default()
        // Muss als erstes Plugin stehen. Ein zweiter Start (z. B. über die Verknüpfung) legt keine
        // zweite Kopie mit doppelten Hooks an, sondern meldet sich bei der laufenden.
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            if args.iter().any(|arg| arg == shortcuts::QUIT_ARG) {
                app.exit(0);
            } else if args.iter().any(|arg| arg == shortcuts::SETTINGS_ARG) {
                tray::open_settings(app);
            }
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(
            tauri_plugin_autostart::Builder::new()
                .app_name(names::APP_NAME)
                .build(),
        )
        .invoke_handler(tauri::generate_handler![
            hide_overlay,
            title_bar::set_title_bar,
            run_action,
            get_settings,
            save_settings,
            settings::reset_settings,
            profiles::profile_store,
            profiles::save_profile,
            profiles::delete_profile,
            profiles::set_star,
            profiles::set_category_hotkey,
            profiles::move_profiles,
            profiles::has_default_profiles,
            profiles::add_category,
            profiles::delete_category,
            profiles::activate_category,
            profiles::profiles_location,
            crash::crash_test,
            autostart::autostart_enabled,
            autostart::set_autostart,
            overlay::try_pie,
            desktop::desktop_icon_size,
            shortcuts::desktop_shortcut_exists,
            shortcuts::create_desktop_shortcut,
            shortcuts::remove_desktop_shortcut,
            shortcuts::settings_shortcut_exists,
            shortcuts::create_settings_shortcut,
            shortcuts::remove_settings_shortcut,
            shortcuts::quit_shortcut_exists,
            shortcuts::create_quit_shortcut,
            shortcuts::remove_quit_shortcut,
            list_known_programs,
            list_new_types,
            appicons::app_icons,
            installed_apps::list_installed_apps,
            quit_app,
            mouse_triggers_available,
            trigger_available,
            desktop_right_click_available,
            plugins::list_plugins,
            plugins::inspect_plugin,
            plugins::install_plugin,
            plugins::remove_plugin,
            plugins::plugin_code,
            plugins::plugin_store_read,
            plugins::plugin_store_write,
            plugins::plugin_menus,
            plugin_profiles::plugin_profiles,
            installed_apps::launch_installed_app
        ])
        .setup(|app| {
            let handle = app.handle().clone();
            // Vor allem, was den Datenordner liest oder hineinschreibt.
            data_dir::take_over_earlier(&handle);
            crash::install(&handle);
            #[cfg(windows)]
            rename::migrate_windows_names(&handle);
            #[cfg(target_os = "linux")]
            {
                autostart::replace_old_entry(&handle);
                shortcuts::replace_old(&handle);
            }
            plugins::remove_retired(&handle);
            names::set_language(&settings::load(&handle).language);
            set_window_titles(&handle);
            handle_window_events(&handle);
            // Vor Tray und Tastenkombinationen, denn beide hängen von den Plugins ab.
            #[cfg(debug_assertions)]
            plugins::install_bundled(&handle);
            tray::create(&handle)?;
            hook::start(handle.clone(), &settings::load(&handle));
            profiles::sync_hotkeys(&handle);
            // Läuft noch keine Kopie, gibt es bei „Beenden“ nichts zu beenden: gar nicht erst starten.
            if std::env::args().any(|arg| arg == shortcuts::QUIT_ARG) {
                handle.exit(0);
                return Ok(());
            }
            // Gestartet über die Einstellungs-Verknüpfung: gleich das Fenster zeigen.
            if std::env::args().any(|arg| arg == shortcuts::SETTINGS_ARG) {
                tray::open_settings(&handle);
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while running tauri application")
        .run(|_app, _event| {
            #[cfg(target_os = "linux")]
            if let tauri::RunEvent::Exit = _event {
                hook::stop();
            }
        });
}
