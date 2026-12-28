//! Aktionen in Dolphin, dem Dateimanager von KDE. Er bietet seine Menüpunkte über D-Bus an, darum
//! braucht es hier keine nachgestellten Tasten und keine Erlaubnis.

use std::path::PathBuf;

use zbus::{blocking::Connection, zvariant::OwnedValue};

use crate::{explorer, kwin::Window, newfile};

const ACTION: &str = "org.qtproject.Qt.QAction";

pub fn is_dolphin(window: &Window) -> bool {
    window.class == "org.kde.dolphin" || window.class == "dolphin"
}

/// Der Name des Menüpunkts in Dolphin.
fn menu_item(action: &str) -> Option<&'static str> {
    Some(match action {
        "copy" => "edit_copy",
        "cut" => "edit_cut",
        "paste" => "edit_paste",
        "rename" => "renamefile",
        "delete" => "movetotrash",
        "properties" => "properties",
        "undo" => "edit_undo",
        "redo" => "edit_redo",
        "refresh" => "view_redisplay",
        "newFolder" => "create_dir",
        _ => return None,
    })
}

/// Führt die Aktion aus. `false`, wenn Dolphin sie nicht anbietet.
pub fn run(bus: &Connection, window: &Window, action: &str) -> bool {
    menu_item(action).is_some_and(|item| trigger(bus, window, item))
}

fn trigger(bus: &Connection, window: &Window, item: &str) -> bool {
    let Some(main_window) = main_window(bus, window) else {
        return false;
    };
    let path = format!("{main_window}/actions/{item}");
    let service = service(window);
    bus.call_method(
        Some(service.as_str()),
        path.as_str(),
        Some(ACTION),
        "trigger",
        &(),
    )
    .is_ok()
}

/// Der Ordner, den Dolphin zeigt. Er steht nur in der Adresszeile, darum geht sie kurz zum Bearbeiten
/// auf.
pub fn folder(bus: &Connection, window: &Window) -> Option<PathBuf> {
    // War sie schon offen, bleibt sie es.
    let was_open = is_address_open(bus, window)?;
    let toggle = || trigger(bus, window, "editable_location");
    if !was_open && !toggle() {
        return None;
    }
    if was_open {
        trigger(bus, window, "replace_location");
    }
    let address = explorer::focused_text_in(window);
    if !was_open {
        toggle();
    }
    newfile::existing_folder(&address?)
}

fn is_address_open(bus: &Connection, window: &Window) -> Option<bool> {
    flag(bus, window, "editable_location", "checked")
}

/// Macht die andere Hälfte der geteilten Ansicht aktiv.
pub fn switch_half(bus: &Connection, window: &Window) -> bool {
    trigger(bus, window, "focus_inactive_split_view")
}

fn flag(bus: &Connection, window: &Window, item: &str, name: &str) -> Option<bool> {
    let path = format!("{}/actions/{item}", main_window(bus, window)?);
    property(bus, &service(window), &path, name)?
        .try_into()
        .ok()
}

/// Lässt sich hier gerade etwas einfügen?
pub fn can_paste(bus: &Connection, window: &Window) -> bool {
    flag(bus, window, "edit_paste", "enabled").unwrap_or(false)
}

fn service(window: &Window) -> String {
    format!("org.kde.dolphin-{}", window.process_id)
}

/// Ein Dolphin-Prozess kann mehrere Fenster haben. Es zählt nur das aktive, sonst würde womöglich im
/// falschen Ordner gelöscht.
fn main_window(bus: &Connection, window: &Window) -> Option<String> {
    let service = service(window);
    let xml: String = bus
        .call_method(
            Some(service.as_str()),
            "/dolphin",
            Some("org.freedesktop.DBus.Introspectable"),
            "Introspect",
            &(),
        )
        .ok()?
        .body()
        .deserialize()
        .ok()?;
    let mut windows = window_names(&xml)
        .into_iter()
        .map(|name| format!("/dolphin/{name}"));
    let first = windows.next()?;
    let others: Vec<String> = windows.collect();
    if others.is_empty() {
        return Some(first);
    }
    let mut active = [first]
        .into_iter()
        .chain(others)
        .filter(|path| is_active(bus, &service, path));
    active.next().filter(|_| active.next().is_none())
}

fn window_names(xml: &str) -> Vec<&str> {
    xml.split("<node name=\"")
        .skip(1)
        .filter_map(|rest| rest.split('"').next())
        .filter(|name| name.starts_with("Dolphin_"))
        .collect()
}

fn is_active(bus: &Connection, service: &str, path: &str) -> bool {
    let interface = Some("org.kde.dolphin.MainWindow");
    bus.call_method(Some(service), path, interface, "isActiveWindow", &())
        .is_ok_and(|reply| reply.body().deserialize().unwrap_or(false))
}

fn property(bus: &Connection, service: &str, path: &str, name: &str) -> Option<OwnedValue> {
    let properties = Some("org.freedesktop.DBus.Properties");
    bus.call_method(Some(service), path, properties, "Get", &(ACTION, name))
        .ok()?
        .body()
        .deserialize()
        .ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_main_windows_are_listed() {
        let xml =
            r#"<node><node name="Dolphin_1"/><node name="Dolphin_12"/><node name="x"/></node>"#;
        assert_eq!(window_names(xml), ["Dolphin_1", "Dolphin_12"]);
    }

    #[test]
    fn opening_is_left_to_the_enter_key() {
        assert_eq!(menu_item("delete"), Some("movetotrash"));
        assert_eq!(menu_item("open"), None);
    }
}
