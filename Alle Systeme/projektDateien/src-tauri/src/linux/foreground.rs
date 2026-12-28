//! Erkennt, über welchem Fenster die Maus beim Auslösen liegt: Dateimanager, Desktop oder etwas
//! anderes, und zu welchem Programm das Fenster gehört.

use std::sync::atomic::{AtomicI32, AtomicU32, Ordering};

use serde::Serialize;
use x11rb::protocol::xproto::Window;

use crate::x11::X11;

/// Die Oberfläche kennt dieselben Namen wie unter Windows; `Explorer` ist hier der Dateimanager.
#[derive(Serialize, Clone, Copy, PartialEq, Eq, Debug)]
#[serde(rename_all = "camelCase")]
pub enum Context {
    Explorer,
    Desktop,
    Other,
}

// Namen aus `WM_CLASS`, klein geschrieben.
const FILE_MANAGERS: [&str; 6] = [
    "org.gnome.nautilus",
    "nautilus",
    "nemo",
    "thunar",
    "dolphin",
    "org.kde.dolphin",
];

// Fenster und Mausposition vom letzten Auslösen. Die Aktion kommt später, wenn der Kreis schon zu
// ist, und muss wissen, wohin sie die Tasten schicken soll. 0 heißt: kein Fenster.
static TARGET: AtomicU32 = AtomicU32::new(0);
static TARGET_X: AtomicI32 = AtomicI32::new(0);
static TARGET_Y: AtomicI32 = AtomicI32::new(0);

// Das Einstellungsfenster dieses Programms: Dort darf der Kreis zum Ausprobieren aufgehen.
static SETTINGS_WINDOW: AtomicU32 = AtomicU32::new(0);

pub fn set_settings_window(window: Window) {
    SETTINGS_WINDOW.store(window, Ordering::Relaxed);
}

pub fn is_settings_window(window: Window) -> bool {
    window != 0 && window == SETTINGS_WINDOW.load(Ordering::Relaxed)
}

pub fn classify(x11: &X11, window: Window) -> Context {
    let types = x11.numbers(window, x11.atoms._NET_WM_WINDOW_TYPE);
    if types.contains(&x11.atoms._NET_WM_WINDOW_TYPE_DESKTOP) {
        return Context::Desktop;
    }
    // Dialoge des Dateimanagers (Eigenschaften, Nachfragen) enthalten keine Dateien.
    let is_dialog = !x11.numbers(window, x11.atoms.WM_TRANSIENT_FOR).is_empty();
    if !is_dialog && is_file_manager(&x11.class_names(window)) {
        return Context::Explorer;
    }
    Context::Other
}

fn is_file_manager(class_names: &[String]) -> bool {
    class_names.iter().any(|name| is_file_manager_name(name))
}

/// Merkt sich das Fenster unter der Maus und gibt zurück, was für eines es ist.
pub fn remember_window_at(x11: &X11, x: i32, y: i32) -> Context {
    TARGET_X.store(x, Ordering::Relaxed);
    TARGET_Y.store(y, Ordering::Relaxed);
    let window = x11.program_window_at(x, y);
    TARGET.store(window.unwrap_or(0), Ordering::Relaxed);
    window.map_or(Context::Other, |window| classify(x11, window))
}

pub fn target_window() -> Window {
    TARGET.load(Ordering::Relaxed)
}

pub fn target_point() -> (i32, i32) {
    (
        TARGET_X.load(Ordering::Relaxed),
        TARGET_Y.load(Ordering::Relaxed),
    )
}

/// Alle Namen, unter denen man das Programm eines Fensters auswählen kann, klein geschrieben: die
/// Namen aus `WM_CLASS` und der Dateiname. Bei Flatpak-Programmen stimmt oft nur `WM_CLASS`, weil
/// sie die Prozessnummer aus ihrer abgeschotteten Umgebung melden.
pub fn program_names(x11: &X11, window: Window) -> Vec<String> {
    let mut names = x11.class_names(window);
    names.extend(exe_name(x11, window));
    names
}

/// Programme mit offenem Fenster, jeweils mit allen Namen. Desktop und Dateimanager fehlen, dort
/// arbeitet der Kreis immer.
pub fn open_programs(x11: &X11) -> Vec<Vec<String>> {
    x11.program_windows()
        .into_iter()
        .filter(|&window| classify(x11, window) == Context::Other)
        .map(|window| program_names(x11, window))
        .collect()
}

pub fn file_managers() -> impl Iterator<Item = &'static str> {
    FILE_MANAGERS.into_iter()
}

pub fn is_file_manager_name(name: &str) -> bool {
    FILE_MANAGERS.contains(&name)
}

/// Dateiname des Programms, z. B. „gedit“.
fn exe_name(x11: &X11, window: Window) -> Option<String> {
    exe_name_of(x11.process_id(window)?)
}

pub fn exe_name_of(process_id: u32) -> Option<String> {
    let path = std::fs::read_link(format!("/proc/{process_id}/exe")).ok()?;
    Some(path.file_name()?.to_string_lossy().to_lowercase())
}

#[cfg(test)]
mod tests {
    use super::is_file_manager;

    #[test]
    fn file_managers_are_recognized_by_either_class_name() {
        let names = |list: &[&str]| list.iter().map(|&name| name.to_owned()).collect::<Vec<_>>();
        assert!(is_file_manager(&names(&[
            "org.gnome.nautilus",
            "org.gnome.nautilus"
        ])));
        assert!(is_file_manager(&names(&["thunar", "andere"])));
        assert!(!is_file_manager(&names(&["firefox", "navigator"])));
        assert!(!is_file_manager(&[]));
    }
}
