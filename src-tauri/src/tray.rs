//! Symbol im Infobereich: Einstellungen öffnen und Programm beenden.

use tauri::{
    AppHandle, LogicalSize, Manager, WebviewWindow, Wry,
    menu::{CheckMenuItem, IsMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu},
    tray::TrayIconBuilder,
};

use crate::{names, plugins, profiles, settings};

pub const SETTINGS_LABEL: &str = "settings";

// Ausgangsgröße des Einstellungsfensters in logischen Pixeln.
const SETTINGS_WIDTH: f64 = 1200.0;
const SETTINGS_HEIGHT: f64 = 960.0;
// So schmal darf das Fenster werden, ohne dass die Überschriften der Reiter umbrechen.
const SETTINGS_MIN_WIDTH: f64 = 860.0;
const SETTINGS_MIN_HEIGHT: f64 = 500.0;
const SCREEN_SHARE: f64 = 0.9;

/// Ausgangsgröße, auf kleinen Bildschirmen höchstens 90 % je Seite.
fn settings_size(available: LogicalSize<f64>) -> LogicalSize<f64> {
    LogicalSize::new(
        SETTINGS_WIDTH.min(available.width * SCREEN_SHARE),
        SETTINGS_HEIGHT.min(available.height * SCREEN_SHARE),
    )
}

pub fn open_settings(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(SETTINGS_LABEL) {
        // Der Hook erkennt das Fenster daran und lässt dort die Torte zum Ausprobieren aufgehen.
        #[cfg(windows)]
        if let Ok(handle) = window.hwnd() {
            crate::foreground::set_settings_window(handle.0 as isize);
        }
        fit_to_monitor(&window);
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
        // Unter X11 hat das Fenster seine Nummer erst, nachdem es gezeigt wurde.
        #[cfg(target_os = "linux")]
        crate::overlay_window::remember_settings_window(&window);
    }
}

/// Setzt Mindest- und Ausgangsgröße. Ein Fenster, das du selbst maximiert hast, bleibt maximiert.
fn fit_to_monitor(window: &WebviewWindow) {
    let monitor = window
        .current_monitor()
        .ok()
        .flatten()
        .or_else(|| window.primary_monitor().ok().flatten());
    let Some(monitor) = monitor else {
        return;
    };
    let scale = monitor.scale_factor();
    let available: LogicalSize<f64> = monitor.size().to_logical(scale);
    let size = settings_size(available);
    // Die Mindestgröße darf nicht über der Ausgangsgröße liegen.
    let _ = window.set_min_size(Some(LogicalSize::new(
        SETTINGS_MIN_WIDTH.min(size.width),
        SETTINGS_MIN_HEIGHT.min(size.height),
    )));
    if window.is_maximized().unwrap_or(false) {
        return;
    }
    let _ = window.set_size(size);
    #[cfg(windows)]
    let _ = window.center();
    // `center` rechnet hier noch mit der alten Größe, weil X11 die neue erst später bestätigt.
    #[cfg(target_os = "linux")]
    {
        let origin = monitor.position().to_logical::<f64>(scale);
        let _ = window.set_position(tauri::LogicalPosition::new(
            origin.x + (available.width - size.width) / 2.0,
            origin.y + (available.height - size.height) / 2.0,
        ));
    }
}

const TRAY_ID: &str = "main";
const CATEGORY_PREFIX: &str = "category:";

/// Die Profilkategorien fürs Rechtsklickmenü: als Untermenü oder direkt untereinander.
fn append_categories(app: &AppHandle, menu: &Menu<Wry>, as_submenu: bool) -> tauri::Result<()> {
    let store = profiles::read(app, &settings::load(app).profiles_dir);
    let items = store
        .categories
        .iter()
        .map(|category| {
            CheckMenuItem::with_id(
                app,
                format!("{CATEGORY_PREFIX}{}", category.name),
                &category.name,
                true,
                category.name == store.active,
                None::<&str>,
            )
        })
        .collect::<tauri::Result<Vec<_>>>()?;
    let entries: Vec<&dyn IsMenuItem<Wry>> = items
        .iter()
        .map(|item| item as &dyn IsMenuItem<Wry>)
        .collect();
    if as_submenu {
        menu.append(&Submenu::with_items(
            app,
            names::tr("Profil-Kategorie", "Profile category"),
            true,
            &entries,
        )?)?;
    } else {
        for entry in entries {
            menu.append(entry)?;
        }
    }
    Ok(())
}

/// Rechtsklickmenü: Einstellungen und Beenden, dazu die Profilkategorien oben oder unten.
fn build_menu(app: &AppHandle) -> tauri::Result<Menu<Wry>> {
    let settings = settings::load(app);
    let on_top = settings.tray_category_position != "bottom";
    let as_submenu = settings.tray_category_menu != "flat";
    let has_categories = plugins::any_has_permission(app, "profiles")
        && profiles::read(app, &settings.profiles_dir).categories.len() > 1;

    let menu = Menu::new(app)?;
    if on_top && has_categories {
        append_categories(app, &menu, as_submenu)?;
        menu.append(&PredefinedMenuItem::separator(app)?)?;
    }
    menu.append(&MenuItem::with_id(
        app,
        "settings",
        names::tr("Einstellungen", "Settings"),
        true,
        None::<&str>,
    )?)?;
    menu.append(&MenuItem::with_id(
        app,
        "quit",
        names::tr("Beenden", "Quit"),
        true,
        None::<&str>,
    )?)?;
    if !on_top && has_categories {
        menu.append(&PredefinedMenuItem::separator(app)?)?;
        append_categories(app, &menu, as_submenu)?;
    }
    Ok(menu)
}

/// Baut das Rechtsklickmenü neu, zum Beispiel nach einer neuen oder gelöschten Kategorie.
pub fn refresh(app: &AppHandle) {
    if let (Some(tray), Ok(menu)) = (app.tray_by_id(TRAY_ID), build_menu(app)) {
        let _ = tray.set_menu(Some(menu));
        let _ = tray.set_tooltip(Some(names::APP_NAME));
    }
}

pub fn create(app: &AppHandle) -> tauri::Result<()> {
    let menu = build_menu(app)?;

    let mut builder = TrayIconBuilder::with_id(TRAY_ID)
        .tooltip(names::APP_NAME)
        .menu(&menu)
        // Ein Linksklick öffnet direkt die Einstellungen; das Menü kommt mit Rechtsklick.
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "settings" => open_settings(app),
            "quit" => app.exit(0),
            id => {
                if let Some(name) = id.strip_prefix(CATEGORY_PREFIX) {
                    profiles::activate_from_tray(app, name);
                }
            }
        })
        .on_tray_icon_event(|tray, event| {
            if let tauri::tray::TrayIconEvent::Click {
                button: tauri::tray::MouseButton::Left,
                button_state: tauri::tray::MouseButtonState::Up,
                ..
            } = event
            {
                open_settings(tray.app_handle());
            }
        });
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder.build(app)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn settings_window_is_wider_than_high_and_fits_the_screen() {
        let size = |width, height| settings_size(LogicalSize::new(width, height));
        assert_eq!(size(1920.0, 1080.0), LogicalSize::new(1200.0, 960.0));
        assert_eq!(size(1280.0, 720.0), LogicalSize::new(1152.0, 648.0));
    }
}
