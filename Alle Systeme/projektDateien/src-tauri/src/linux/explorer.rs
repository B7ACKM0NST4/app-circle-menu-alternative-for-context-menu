//! Dateimanager und Desktop: Datei unter der Maus finden und auswählen, wie es ein Rechtsklick täte.
//!
//! Namen und Lage der Dateien kommen über AT-SPI, die Schnittstelle für Bildschirmleser. Auswählen
//! kann sie nicht, das übernimmt ein nachgestellter Linksklick.

use std::{
    sync::{Mutex, PoisonError},
    thread,
    time::{Duration, Instant},
};

use gtk::{gio, glib, prelude::*};
use serde::{Serialize, de::DeserializeOwned};
use x11rb::protocol::xproto::Window;
use zbus::{
    blocking::{Connection, connection::Builder},
    zvariant::{OwnedObjectPath, OwnedValue, Type},
};

use crate::{input, x11::X11};

mod clipboard;
mod kde_items;

pub use clipboard::can_paste_files;
pub use kde_items::{
    desktop_item_named, enable_accessibility, focused_text_in, is_desktop_item_at,
    restore_accessibility, select_in_window, select_named_in,
};

/// Was an der Stelle unter der Maus liegt, soweit es andere Felder braucht als Dateien.
#[derive(Serialize, Clone, Copy, PartialEq, Eq, Debug)]
#[serde(rename_all = "camelCase")]
pub enum Spot {
    Files,
    /// Ein Textfeld, zum Beispiel die Suche oder der Ordnerpfad.
    Text,
}

// Ein hängendes Programm darf den Kreis nicht aufhalten.
const ANSWER_LIMIT: Duration = Duration::from_millis(500);
const SEARCH_LIMIT: Duration = Duration::from_millis(1500);
const SELECT_LIMIT: Duration = Duration::from_millis(400);
const SELECT_POLL: Duration = Duration::from_millis(15);
const MODIFIER_LIMIT: Duration = Duration::from_secs(1);
// So lange braucht der Dateimanager höchstens, um eine neue Datei zu zeigen.
const APPEAR_LIMIT: Duration = Duration::from_millis(1200);
const ADDRESS_LIMIT: Duration = Duration::from_secs(1);
const APPEAR_POLL: Duration = Duration::from_millis(60);
const KEY_DELAY: Duration = Duration::from_millis(40);
const MAX_DEPTH: usize = 40;
const LEFT_BUTTON: u8 = 1;

const ACCESSIBLE: &str = "org.a11y.atspi.Accessible";
const TEXT: &str = "org.a11y.atspi.Text";
const COMPONENT: &str = "org.a11y.atspi.Component";
// Lage bezogen auf das Fenster; die Lage auf dem Bildschirm kennt GTK 4 nicht.
const WINDOW_COORDINATES: u32 = 1;
// Nummern der Zustände in AT-SPI.
const STATE_ACTIVE: u32 = 1;
const STATE_FOCUSABLE: u32 = 11;
const STATE_FOCUSED: u32 = 12;
const STATE_SELECTED: u32 = 23;
const STATE_VISIBLE: u32 = 30;

// Nummern der Rollen in AT-SPI. Die Namen taugen nicht: GTK 4 nennt eine Zelle „grid cell“, andere
// Programme dieselbe Rolle „table cell“.
const ROLE_FILLER: u32 = 20;
const ROLE_ICON: u32 = 26;
const ROLE_PANEL: u32 = 39;
const ROLE_PASSWORD_TEXT: u32 = 40;
const ROLE_TABLE_CELL: u32 = 56;
const ROLE_TEXT: u32 = 61;
const ROLE_ENTRY: u32 = 79;
const ROLE_TABLE_ROW: u32 = 90;
const ROLE_TREE_ITEM: u32 = 91;

// Zellen und Zeilen in Dateimanagern, die übrigen drei sind Desktop-Symbole.
const FILE_ROLES: [u32; 6] = [
    ROLE_TABLE_CELL,
    ROLE_TABLE_ROW,
    ROLE_TREE_ITEM,
    ROLE_ICON,
    ROLE_PANEL,
    ROLE_FILLER,
];
const TEXT_ROLES: [u32; 3] = [ROLE_TEXT, ROLE_ENTRY, ROLE_PASSWORD_TEXT];

static BUS: Mutex<Option<Connection>> = Mutex::new(None);

/// Sucht den Eintrag unter dem Punkt und wählt ihn aus. Der zweite Wert sagt, ob dort jetzt eine
/// ausgewählte Datei liegt; nur dann dürfen Aktionen wie „Löschen“ erscheinen, denn sie wirken
/// immer auf die Auswahl.
pub fn select_at(x11: &X11, window: Window, x: i32, y: i32) -> (Spot, bool) {
    match find_at(x11, window, x, y) {
        Some(Hit::Text) => (Spot::Text, false),
        Some(Hit::File { bus, node }) => (Spot::Files, select(x11, &bus, &node, x, y)),
        None => (Spot::Files, false),
    }
}

/// Wählt die Datei mit diesem Namen aus, sobald das Fenster sie zeigt.
pub fn select_item_named(x11: &X11, window: Window, file_name: &str) -> bool {
    let place = || {
        search(x11, window, |search, frame| {
            search.named(frame, file_name, 0)
        })
    };
    let found = wait_for(APPEAR_LIMIT, place).or_else(|| {
        // Manchmal bemerkt der Dateimanager die neue Datei nicht von selbst.
        input::send_shortcut(x11, &[], input::F5);
        wait_for(APPEAR_LIMIT, place)
    });
    let Some((node, x, y)) = found else {
        return false;
    };
    match (connection(), x11.content_origin(window)) {
        (Some(bus), Some((left, top))) => select(x11, &bus, &node, left + x, top + y),
        _ => false,
    }
}

/// Öffnet kurz die Adresszeile des Dateimanagers und liest, was darin steht. Das Fenster muss schon
/// vorn sein. Die Zwischenablage bleibt unberührt.
pub fn typed_address(x11: &X11, window: Window) -> Option<String> {
    input::send_shortcut(x11, &[input::CONTROL], u32::from(b'l'));
    let focused_text = || search(x11, window, |search, frame| search.focused_text(frame, 0));
    let address = wait_for(ADDRESS_LIMIT, || {
        focused_text().filter(|text| !text.is_empty())
    });
    input::send_shortcut(x11, &[], input::ESCAPE);
    // Erst wenn die Adresszeile zu ist, gehören Tasten und Klicks wieder den Dateien.
    wait_for(ADDRESS_LIMIT, || focused_text().is_none().then_some(()));
    address
}

/// Fragt wiederholt nach, bis es eine Antwort gibt oder die Zeit um ist.
fn wait_for<T>(limit: Duration, ask: impl Fn() -> Option<T>) -> Option<T> {
    let started = Instant::now();
    while started.elapsed() < limit {
        thread::sleep(APPEAR_POLL);
        if let Some(answer) = ask() {
            return Some(answer);
        }
    }
    None
}

fn find_at(x11: &X11, window: Window, x: i32, y: i32) -> Option<Hit> {
    let (left, top) = x11.content_origin(window)?;
    search(x11, window, |search, frame| {
        search.below(frame, x - left, y - top, 0)
    })
}

/// Die bestehende Verbindung oder eine neue.
fn connection() -> Option<Connection> {
    let mut bus = BUS.lock().unwrap_or_else(PoisonError::into_inner);
    if bus.is_none() {
        *bus = connect().ok();
    }
    bus.clone()
}

fn forget_connection() {
    *BUS.lock().unwrap_or_else(PoisonError::into_inner) = None;
}

/// Führt die Suche in den Fenstern des Programms aus, bis eines einen Treffer liefert.
fn search<T>(x11: &X11, window: Window, find: impl Fn(&Search, &Node) -> Option<T>) -> Option<T> {
    let process_id = x11.process_id(window)?;
    let title = x11.text(window, x11.atoms._NET_WM_NAME);
    search_program(process_id, &title, find)
}

fn search_program<T>(
    process_id: u32,
    title: &str,
    find: impl Fn(&Search, &Node) -> Option<T>,
) -> Option<T> {
    // Der Dienst kann zwischendurch neu gestartet sein, dann hilft nur eine neue Verbindung.
    for _ in 0..2 {
        let search = Search {
            bus: connection()?,
            started: Instant::now(),
        };
        match search.frames(process_id, title) {
            Ok(frames) => return frames.iter().find_map(|frame| find(&search, frame)),
            Err(_) => forget_connection(),
        }
    }
    None
}

/// Verbindet sich mit dem eigenen Bus der Bildschirmleser-Schnittstelle.
fn connect() -> zbus::Result<Connection> {
    let session = Connection::session()?;
    let reply = session.call_method(
        Some("org.a11y.Bus"),
        "/org/a11y/bus",
        Some("org.a11y.Bus"),
        "GetAddress",
        &(),
    )?;
    let address: String = reply.body().deserialize()?;
    Builder::address(address.as_str())?
        .method_timeout(ANSWER_LIMIT)
        .build()
}

/// Ein Element in einem anderen Programm: Name des Programms auf dem Bus und Pfad darin.
#[derive(Clone, Debug)]
struct Node {
    owner: String,
    path: OwnedObjectPath,
}

enum Hit {
    File { bus: Connection, node: Node },
    Text,
}

impl Node {
    fn ask<R: DeserializeOwned + Type>(
        &self,
        bus: &Connection,
        interface: &str,
        method: &str,
        body: &(impl Serialize + zbus::zvariant::DynamicType),
    ) -> zbus::Result<R> {
        bus.call_method(
            Some(self.owner.as_str()),
            &self.path,
            Some(interface),
            method,
            body,
        )?
        .body()
        .deserialize()
    }

    fn children(&self, bus: &Connection) -> zbus::Result<Vec<Self>> {
        let list: Vec<(String, OwnedObjectPath)> = self.ask(bus, ACCESSIBLE, "GetChildren", &())?;
        Ok(list
            .into_iter()
            .map(|(owner, path)| Self { owner, path })
            .collect())
    }

    fn property(&self, bus: &Connection, interface: &str, name: &str) -> zbus::Result<OwnedValue> {
        let properties = "org.freedesktop.DBus.Properties";
        self.ask(bus, properties, "Get", &(interface, name))
    }

    fn name(&self, bus: &Connection) -> zbus::Result<String> {
        Ok(String::try_from(self.property(bus, ACCESSIBLE, "Name")?)?)
    }

    fn parent(&self, bus: &Connection) -> zbus::Result<Self> {
        let (owner, path) = self.property(bus, ACCESSIBLE, "Parent")?.try_into()?;
        Ok(Self { owner, path })
    }

    fn role(&self, bus: &Connection) -> zbus::Result<u32> {
        self.ask(bus, ACCESSIBLE, "GetRole", &())
    }

    fn states(&self, bus: &Connection) -> zbus::Result<Vec<u32>> {
        self.ask(bus, ACCESSIBLE, "GetState", &())
    }

    /// Links, oben, Breite und Höhe, bezogen auf das Fenster.
    fn area(&self, bus: &Connection) -> zbus::Result<(i32, i32, i32, i32)> {
        let reply: ((i32, i32, i32, i32),) =
            self.ask(bus, COMPONENT, "GetExtents", &(WINDOW_COORDINATES,))?;
        Ok(reply.0)
    }

    fn contains(&self, bus: &Connection, x: i32, y: i32) -> bool {
        match self.area(bus) {
            Ok((left, top, width, height)) => {
                (left..left + width).contains(&x) && (top..top + height).contains(&y)
            }
            // Ohne eigene Fläche kann trotzdem ein Kind getroffen sein.
            Err(_) => true,
        }
    }
}

fn has_state(states: &[u32], state: u32) -> bool {
    let word = usize::try_from(state / 32).unwrap_or(usize::MAX);
    states
        .get(word)
        .is_some_and(|bits| bits & (1 << (state % 32)) != 0)
}

struct Search {
    bus: Connection,
    started: Instant,
}

impl Search {
    /// Die Fenster des Programms, das mit dem passenden Titel zuerst, danach das aktive.
    fn frames(&self, process_id: u32, title: &str) -> zbus::Result<Vec<Node>> {
        let registry = Node {
            owner: "org.a11y.atspi.Registry".into(),
            path: OwnedObjectPath::try_from("/org/a11y/atspi/accessible/root")?,
        };
        let mut frames = Vec::new();
        for program in registry.children(&self.bus)? {
            if self.process_of(&program.owner).ok() != Some(process_id) {
                continue;
            }
            for frame in program.children(&self.bus)? {
                let has_title = frame.name(&self.bus).is_ok_and(|name| name == title);
                let states = frame.states(&self.bus).unwrap_or_default();
                frames.push((has_title, has_state(&states, STATE_ACTIVE), frame));
            }
        }
        // Ein anderes Fenster desselben Programms darf nur zählen, wenn der Titel nirgends passt.
        if frames.iter().any(|(has_title, ..)| *has_title) {
            frames.retain(|(has_title, ..)| *has_title);
        }
        frames.sort_by_key(|(_, active, _)| !active);
        Ok(frames.into_iter().map(|(.., frame)| frame).collect())
    }

    fn process_of(&self, owner: &str) -> zbus::Result<u32> {
        self.bus
            .call_method(
                Some("org.freedesktop.DBus"),
                "/org/freedesktop/DBus",
                Some("org.freedesktop.DBus"),
                "GetConnectionUnixProcessID",
                &(owner,),
            )?
            .body()
            .deserialize()
    }

    /// Steigt nur in Flächen unter dem Punkt hinab, damit auch volle Ordner schnell gehen. Einzelne
    /// Elemente können währenddessen verschwinden, solche Fehler überspringt die Suche.
    fn below(&self, node: &Node, x: i32, y: i32, depth: usize) -> Option<Hit> {
        if depth > MAX_DEPTH || self.started.elapsed() > SEARCH_LIMIT {
            return None;
        }
        let states = node.states(&self.bus).ok()?;
        if !has_state(&states, STATE_VISIBLE) || !node.contains(&self.bus, x, y) {
            return None;
        }
        if depth > 0 && has_state(&states, STATE_FOCUSABLE) {
            let role = node.role(&self.bus).ok()?;
            if TEXT_ROLES.contains(&role) {
                return Some(Hit::Text);
            }
            let is_file = FILE_ROLES.contains(&role)
                && node.name(&self.bus).is_ok_and(|name| !name.is_empty());
            if is_file {
                return Some(Hit::File {
                    bus: self.bus.clone(),
                    node: node.clone(),
                });
            }
        }
        node.children(&self.bus)
            .ok()?
            .iter()
            .find_map(|child| self.below(child, x, y, depth + 1))
    }

    /// Der Inhalt des Textfelds, in dem gerade der Cursor steht.
    fn focused_text(&self, node: &Node, depth: usize) -> Option<String> {
        if depth > MAX_DEPTH || self.started.elapsed() > SEARCH_LIMIT {
            return None;
        }
        let states = node.states(&self.bus).ok()?;
        if !has_state(&states, STATE_VISIBLE) {
            return None;
        }
        let role = node.role(&self.bus).ok()?;
        if has_state(&states, STATE_FOCUSED) && TEXT_ROLES.contains(&role) {
            let length = node.property(&self.bus, TEXT, "CharacterCount").ok()?;
            let range = (0, i32::try_from(length).ok()?);
            return node.ask(&self.bus, TEXT, "GetText", &range).ok();
        }
        // In den Dateien selbst zu suchen, kostet in vollen Ordnern nur Zeit.
        if FILE_ROLES[..2].contains(&role) {
            return None;
        }
        node.children(&self.bus)
            .ok()?
            .iter()
            .find_map(|child| self.focused_text(child, depth + 1))
    }

    /// Sucht die sichtbare Datei mit diesem Namen; dazu ihre Mitte, bezogen auf das Fenster.
    fn named(&self, node: &Node, file_name: &str, depth: usize) -> Option<(Node, i32, i32)> {
        if depth > MAX_DEPTH || self.started.elapsed() > SEARCH_LIMIT {
            return None;
        }
        let states = node.states(&self.bus).ok()?;
        if !has_state(&states, STATE_VISIBLE) {
            return None;
        }
        let is_file = has_state(&states, STATE_FOCUSABLE)
            && node
                .role(&self.bus)
                .is_ok_and(|role| FILE_ROLES.contains(&role));
        if is_file {
            let name = node.name(&self.bus).ok()?;
            if name == file_name || desktop_name_is(&name, file_name, translate) {
                let (left, top, width, height) = node.area(&self.bus).ok()?;
                return Some((node.clone(), left + width / 2, top + height / 2));
            }
        }
        node.children(&self.bus)
            .ok()?
            .iter()
            .find_map(|child| self.named(child, file_name, depth + 1))
    }
}

/// Wählt den Eintrag mit einem Linksklick aus und sagt, ob das geklappt hat.
fn select(x11: &X11, bus: &Connection, node: &Node, x: i32, y: i32) -> bool {
    // Kein Klick auf schon Ausgewähltes, sonst ginge eine Mehrfachauswahl verloren.
    if is_selected(bus, node) {
        return true;
    }
    if !input::wait_for_free_modifiers(x11, MODIFIER_LIMIT) {
        return false;
    }
    if opens_on_single_click() {
        return select_without_opening(x11, bus, node, x, y);
    }
    input::click_at(x11, LEFT_BUTTON, x, y);
    becomes_selected(bus, node)
}

fn becomes_selected(bus: &Connection, node: &Node) -> bool {
    let started = Instant::now();
    while started.elapsed() < SELECT_LIMIT {
        thread::sleep(SELECT_POLL);
        if is_selected(bus, node) {
            return true;
        }
    }
    false
}

/// Für „Öffnen mit einem Klick“: Mit Strg wählt der Klick aus, statt zu öffnen, ergänzt aber eine
/// bestehende Auswahl. Bleibt außer dem Eintrag noch etwas ausgewählt, gilt er als nicht
/// ausgewählt, sonst träfe zum Beispiel „Papierkorb“ mehr Dateien als gewollt.
fn select_without_opening(x11: &X11, bus: &Connection, node: &Node, x: i32, y: i32) -> bool {
    let others_selected = || {
        let siblings = node.parent(bus).and_then(|parent| parent.children(bus));
        siblings.map_or(true, |siblings| {
            siblings
                .iter()
                .any(|other| other.path != node.path && is_selected(bus, other))
        })
    };
    if others_selected() {
        clear_selection(x11);
    }
    input::control_click_at(x11, LEFT_BUTTON, x, y);
    becomes_selected(bus, node) && !others_selected()
}

/// Nautilus kennt kein „Nichts auswählen“, wohl aber „alles“ und „Auswahl umkehren“.
fn clear_selection(x11: &X11) {
    let letter = |character: char| character as u32;
    input::send_shortcut(x11, &[input::CONTROL], letter('a'));
    thread::sleep(KEY_DELAY);
    input::send_shortcut(x11, &[input::CONTROL, input::SHIFT], letter('i'));
    thread::sleep(KEY_DELAY);
}

fn is_selected(bus: &Connection, node: &Node) -> bool {
    let selected = node
        .states(bus)
        .is_ok_and(|states| has_state(&states, STATE_SELECTED));
    selected
        || node
            .name(bus)
            .is_ok_and(|name| desktop_name_says_selected(&name, translate))
}

// Die Desktop-Symbole hängen Art und Auswahl an den Namen an, z. B. „Brief.txt File Selected“, je
// nach Sprache übersetzt. Einen eigenen Zustand für „ausgewählt“ melden sie nicht.
const DESKTOP_ICON_DOMAINS: [&str; 2] = ["zorin-desktop-icons", "ding"];
const DESKTOP_KINDS: [&str; 4] = ["Drive", "Folder", "Application", "File"];
const NAME_PLACEHOLDER: &str = "${VisibleName}";

fn translate(domain: &str, text: &str) -> String {
    glib::dgettext(Some(domain), text).to_string()
}

fn desktop_name_says_selected(name: &str, translate: impl Fn(&str, &str) -> String) -> bool {
    DESKTOP_ICON_DOMAINS.iter().any(|domain| {
        DESKTOP_KINDS.iter().any(|kind| {
            let pattern = translate(domain, &format!("{NAME_PLACEHOLDER} {kind} Selected"));
            pattern
                .split_once(NAME_PLACEHOLDER)
                .is_some_and(|(before, after)| name.starts_with(before) && name.ends_with(after))
        })
    })
}

/// Gehört der Name eines Desktop-Symbols zu dieser Datei, ausgewählt oder nicht?
fn desktop_name_is(name: &str, file: &str, translate: impl Fn(&str, &str) -> String) -> bool {
    DESKTOP_ICON_DOMAINS.iter().any(|domain| {
        ["File", "File Selected"].iter().any(|kind| {
            translate(domain, &format!("{NAME_PLACEHOLDER} {kind}")).replace(NAME_PLACEHOLDER, file)
                == name
        })
    })
}

/// Öffnet ein einfacher Klick Dateien? Die Desktop-Symbole richten sich nach derselben Einstellung.
fn opens_on_single_click() -> bool {
    const SCHEMA: &str = "org.gnome.nautilus.preferences";
    // Ohne diese Prüfung bricht GLib das ganze Programm ab, wenn Nautilus nicht installiert ist.
    let known = gio::SettingsSchemaSource::default()
        .and_then(|source| source.lookup(SCHEMA, true))
        .is_some_and(|schema| schema.has_key("click-policy"));
    known && gio::Settings::new(SCHEMA).string("click-policy") == "single"
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn states_are_read_from_the_right_word() {
        assert!(has_state(&[1 << 23, 0], STATE_SELECTED));
        assert!(has_state(&[0, 1], 32));
        assert!(!has_state(&[0], 32));
    }

    #[test]
    fn desktop_selection_is_read_from_the_translated_name() {
        let german = |_: &str, text: &str| {
            text.replace(
                "${VisibleName} File Selected",
                "Datei ${VisibleName} ausgewählt",
            )
        };
        assert!(desktop_name_says_selected(
            "Datei Brief.txt ausgewählt",
            german
        ));
        assert!(!desktop_name_says_selected("Datei Brief.txt", german));
        assert!(desktop_name_says_selected("Bilder Folder Selected", german));
        assert!(desktop_name_is("Datei a.txt ausgewählt", "a.txt", german));
        assert!(desktop_name_is("a.txt File", "a.txt", german));
        assert!(!desktop_name_is("aa.txt File", "a.txt", german));
    }
}
