//! Der Desktop von KDE. Er nimmt nur echte Klicks und Tasten an, und den Rechtsklick darf ein Programm
//! unter Wayland nicht abfangen. Beides übernimmt eine kleine Erweiterung im Fenstermanager KWin
//! (Ordner `kwin-plugin`), die das Paket mitbringt.

use std::{
    sync::atomic::{AtomicBool, Ordering},
    thread,
    time::Duration,
};

use zbus::{blocking::Connection, zvariant::DynamicType};

use crate::{explorer, kwin, kwin::Window, launcher, newfile};

const KWIN: &str = "org.kde.KWin";
const PLUGIN: &str = "circlemenu_trigger";
const PATH: &str = "/org/circlemenu/Desktop";
const DESKTOP: &str = "org.circlemenu.Desktop";

const SELECT_ATTEMPTS: u32 = 4;
const SELECT_PAUSE: Duration = Duration::from_millis(200);

static LOADED: AtomicBool = AtomicBool::new(false);

/// Lädt die Erweiterung. Sie ist nie von selbst aktiv, so startet KDE nach einem Fehler ohne sie.
pub fn load() {
    let Some(bus) = kwin::bus() else {
        return;
    };
    if !is_reachable(&bus) {
        let _ = plugins(&bus, "LoadPlugin");
    }
    let loaded = is_reachable(&bus);
    LOADED.store(loaded, Ordering::Relaxed);
    launcher::note(if loaded {
        "KWin-Erweiterung geladen, Rechtsklick auf dem Desktop ist möglich."
    } else {
        "KWin-Erweiterung nicht geladen. Vermutlich passt sie nicht zur KWin-Version, dann braucht es \
         ein neu gebautes Paket. Rechtsklick auf dem Desktop geht nicht, die Tastenkombination schon."
    });
}

pub fn unload() {
    if LOADED.swap(false, Ordering::Relaxed)
        && let Some(bus) = kwin::bus()
    {
        let _ = plugins(&bus, "UnloadPlugin");
    }
}

/// Fehlt die Erweiterung oder passt sie nicht zu dieser Version von KWin, bleibt der Kreis dort zu.
pub fn is_available() -> bool {
    LOADED.load(Ordering::Relaxed)
}

fn is_reachable(bus: &Connection) -> bool {
    let interface = Some("org.freedesktop.DBus.Introspectable");
    bus.call_method(Some(KWIN), PATH, interface, "Introspect", &())
        .ok()
        .and_then(|reply| reply.body().deserialize::<String>().ok())
        .is_some_and(|xml| xml.contains(DESKTOP))
}

fn plugins(bus: &Connection, method: &str) -> zbus::Result<zbus::Message> {
    let interface = Some("org.kde.KWin.Plugins");
    bus.call_method(Some(KWIN), "/Plugins", interface, method, &(PLUGIN,))
}

fn ask(method: &str, body: &(impl serde::Serialize + DynamicType)) -> bool {
    kwin::bus().is_some_and(|bus| {
        bus.call_method(Some(KWIN), PATH, Some(DESKTOP), method, body)
            .is_ok_and(|reply| reply.body().deserialize().unwrap_or(false))
    })
}

/// Öffnet ein Rechtsklick auf den Desktop den Kreis oder das Menü von KDE?
pub fn set_right_click(on: bool) {
    if is_available()
        && let Some(bus) = kwin::bus()
    {
        let _ = bus.call_method(Some(KWIN), PATH, Some(DESKTOP), "setRightClick", &(on,));
    }
}

/// Markiert, was dort liegt. Erst danach nimmt der Desktop Tasten an.
pub fn select(x: i32, y: i32) -> bool {
    // Kurz nach einem Linksklick lehnt die Erweiterung ab, sonst würde ein Doppelklick daraus.
    (0..SELECT_ATTEMPTS).any(|attempt| {
        if attempt > 0 {
            thread::sleep(SELECT_PAUSE);
        }
        ask("select", &(x, y))
    })
}

/// Führt die Aktion auf dem Desktop aus, der schon vorn sein muss. `x` und `y` sind die Stelle, an der
/// der Kreis aufging.
pub fn run(window: &Window, x: i32, y: i32, action: &str) {
    if action == "more" {
        ask("openMenu", &(x, y));
    } else if let Some(created) = create(action) {
        start_renaming(window, created);
    } else {
        ask("run", &(action,));
    }
}

/// `None`, wenn die Aktion nichts anlegt; sonst der Name des neuen Eintrags, falls es geklappt hat.
fn create(action: &str) -> Option<Option<String>> {
    let folder = newfile::desktop_folder;
    Some(match action {
        "newFolder" => folder().and_then(|folder| newfile::create_folder_in(&folder)),
        "newText" => folder().and_then(|folder| newfile::create_text_document_in(&folder)),
        _ => {
            let template = action.strip_prefix("newFile:")?;
            folder().and_then(|folder| newfile::create_from_template_in(&folder, template))
        }
    })
}

fn start_renaming(window: &Window, created: Option<String>) {
    if let Some(name) = created
        && let Some((x, y)) = explorer::desktop_item_named(window, &name)
        && select(x, y)
    {
        ask("run", &("rename",));
    }
}
