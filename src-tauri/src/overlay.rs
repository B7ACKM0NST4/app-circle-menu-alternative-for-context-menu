//! Das durchsichtige Overlay-Fenster: deckt den Bildschirm unter der Maus ab, die Torte zeichnet
//! die Oberfläche an der Mausposition.

use std::sync::atomic::{AtomicBool, Ordering};

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};
#[cfg(windows)]
use tauri::{PhysicalPosition, PhysicalSize};

use crate::{explorer::Spot, foreground::Context};

pub const OVERLAY_LABEL: &str = "overlay";

/// Woraus die Oberfläche die Stücke baut: Fenstertyp, Datei unter der Maus, Zwischenablage.
#[derive(Serialize, Clone, Copy)]
#[serde(rename_all = "camelCase")]
pub struct MenuContext {
    pub context: Context,
    pub spot: Spot,
    pub has_item: bool,
    pub can_paste: bool,
    /// Der Desktop von KDE kennt „Rückgängig“, aber kein „Wiederholen“.
    pub can_redo: bool,
    /// Zeigt die Torte „Mehr …“ für das Windows-Menü?
    pub native_menu: bool,
}

#[derive(Serialize, Clone)]
struct OpenAt {
    x: f64,
    y: f64,
    #[serde(flatten)]
    menu: MenuContext,
}

/// Öffnet die Torte an der Mausposition (physische Bildschirmpixel, wie sie der Hook liefert).
#[cfg(windows)]
pub fn show_at(app: &AppHandle, x: i32, y: i32, menu: MenuContext) {
    let Some(window) = app.get_webview_window(OVERLAY_LABEL) else {
        return;
    };
    // Das Fenster liegt auf dem Bildschirm, auf dem die Maus gerade ist; die Skalierung kann je
    // Bildschirm anders sein.
    let monitor = window
        .monitor_from_point(f64::from(x), f64::from(y))
        .ok()
        .flatten()
        .or_else(|| window.primary_monitor().ok().flatten());
    let Some(monitor) = monitor else {
        return;
    };
    let origin = monitor.position();
    let size = monitor.size();
    let scale = monitor.scale_factor();

    let _ = window.set_position(PhysicalPosition::new(origin.x, origin.y));
    let _ = window.set_size(PhysicalSize::new(size.width, size.height));
    let _ = window.show();
    let _ = window.set_focus();
    let _ = app.emit_to(
        OVERLAY_LABEL,
        "pie:open",
        OpenAt {
            x: f64::from(x - origin.x) / scale,
            y: f64::from(y - origin.y) / scale,
            menu,
        },
    );
}

/// Öffnet den Kreis an der Mausposition (Bildschirmpixel). Wo das Fenster wirklich liegt, steht unter
/// X11 erst fest, nachdem der Fenstermanager es platziert hat.
#[cfg(target_os = "linux")]
pub fn show_at(app: &AppHandle, x: i32, y: i32, menu: MenuContext) {
    let Some(window) = app.get_webview_window(OVERLAY_LABEL) else {
        return;
    };
    let app = app.clone();
    crate::overlay_window::show(&window, x, y, move |x, y| {
        let _ = app.emit_to(OVERLAY_LABEL, "pie:open", OpenAt { x, y, menu });
    });
}

// Wahr, solange die Torte nur zum Ausprobieren offen ist: Ein gewähltes Stück tut dann nichts.
static TRIAL: AtomicBool = AtomicBool::new(false);

pub fn is_trial() -> bool {
    TRIAL.load(Ordering::Relaxed)
}

/// Jedes echte Öffnen (Hook, Tastenkombination) außerhalb des Einstellungsfensters beendet den Probelauf.
pub fn end_trial() {
    TRIAL.store(false, Ordering::Relaxed);
}

pub fn begin_trial() {
    TRIAL.store(true, Ordering::Relaxed);
}

#[cfg(windows)]
fn center_of(window: &tauri::WebviewWindow) -> Option<(i32, i32)> {
    let (position, size) = (window.outer_position().ok()?, window.outer_size().ok()?);
    Some((
        position.x + i32::try_from(size.width / 2).unwrap_or(0),
        position.y + i32::try_from(size.height / 2).unwrap_or(0),
    ))
}

#[cfg(target_os = "linux")]
use crate::overlay_window::center_of;

/// Öffnet die echte Torte in der Mitte des Einstellungsfensters, damit man Animation, Größe und
/// Farben so sieht, wie sie später laufen. Gewählte Stücke führen nichts aus (siehe `is_trial`).
#[tauri::command]
pub fn try_pie(app: AppHandle) {
    let Some(settings) = app.get_webview_window(crate::tray::SETTINGS_LABEL) else {
        return;
    };
    let Some((center_x, center_y)) = center_of(&settings) else {
        return;
    };
    TRIAL.store(true, Ordering::Relaxed);
    show_at(
        &app,
        center_x,
        center_y,
        MenuContext {
            context: Context::Desktop,
            spot: Spot::Files,
            has_item: false,
            can_paste: true,
            can_redo: true,
            native_menu: false,
        },
    );
}

pub fn hide(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(OVERLAY_LABEL) {
        #[cfg(windows)]
        let _ = window.hide();
        #[cfg(target_os = "linux")]
        crate::overlay_window::hide(&window);
    }
    let _ = app.emit_to(OVERLAY_LABEL, "pie:close", ());
}
