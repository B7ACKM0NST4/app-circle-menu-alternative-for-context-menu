//! Dateien in Dolphin finden und auswählen. Anders als Nautilus lässt Dolphin sich die Auswahl über
//! AT-SPI setzen, ein nachgestellter Klick ist nicht nötig.

use std::{
    cell::Cell,
    sync::atomic::{AtomicBool, Ordering},
};

use zbus::zvariant::Value;

use super::{
    ACCESSIBLE, ADDRESS_LIMIT, APPEAR_LIMIT, Connection, MAX_DEPTH, Node, SEARCH_LIMIT,
    SELECT_LIMIT, STATE_FOCUSED, STATE_VISIBLE, Search, Spot, TEXT_ROLES, becomes_selected,
    has_state, is_selected, search_program, wait_for,
};
use crate::{
    dolphin,
    kwin::{self, Window},
};

const SELECTION: &str = "org.a11y.atspi.Selection";
const ROLE_LIST_ITEM: u32 = 32;
// Auch die Leiste „Orte“ besteht aus Listeneinträgen. Nur in der Dateiansicht liegen Dateien.
const FILE_VIEW: &str = ".DolphinView";
// Bei geteilter Ansicht liegen hier zwei Dateiansichten nebeneinander.
const SPLITTER: &str = ".DolphinTabPageSplitter";
const VIEW: &str = ".DolphinViewContainer";

// Die Symbole auf dem Desktop. Ihre Beschriftung ist ein eigenes Element mit längerer Kennung.
const DESKTOP_ITEM: &str = "DesktopView.FolderItemDelegate";
// Der Rand um ein Symbol gehört schon zur freien Fläche.
const DESKTOP_ITEM_MARGIN: i32 = 4;

// War die Schnittstelle vorher aus, schalten wir sie beim Beenden wieder aus.
static TURNED_ON: AtomicBool = AtomicBool::new(false);

/// KDE-Programme geben erst Auskunft, wenn die Schnittstelle für Bildschirmleser an ist.
pub fn enable_accessibility() {
    if status() == Some(false) && set_status(true) {
        TURNED_ON.store(true, Ordering::Relaxed);
    }
}

pub fn restore_accessibility() {
    if TURNED_ON.swap(false, Ordering::Relaxed) {
        set_status(false);
    }
}

const STATUS_SERVICE: &str = "org.a11y.Bus";
const STATUS_PATH: &str = "/org/a11y/bus";
const STATUS: &str = "org.a11y.Status";
const PROPERTIES: &str = "org.freedesktop.DBus.Properties";

fn status() -> Option<bool> {
    let session = Connection::session().ok()?;
    let reply = session
        .call_method(
            Some(STATUS_SERVICE),
            STATUS_PATH,
            Some(PROPERTIES),
            "Get",
            &(STATUS, "IsEnabled"),
        )
        .ok()?;
    let value: super::OwnedValue = reply.body().deserialize().ok()?;
    bool::try_from(value).ok()
}

fn set_status(on: bool) -> bool {
    Connection::session().is_ok_and(|session| {
        session
            .call_method(
                Some(STATUS_SERVICE),
                STATUS_PATH,
                Some(PROPERTIES),
                "Set",
                &(STATUS, "IsEnabled", Value::from(on)),
            )
            .is_ok()
    })
}

/// Links, oben, Breite und Höhe.
type Area = (i32, i32, i32, i32);

enum Hit {
    File(Node),
    /// Freie Fläche in dieser Dateiansicht.
    Empty(Node),
    Text,
}

/// Wählt den Eintrag unter dem Punkt aus (bezogen auf den Fensterinhalt). Der zweite Wert sagt, ob
/// dort jetzt eine ausgewählte Datei liegt.
pub fn select_in_window(window: &Window, x: i32, y: i32) -> (Spot, bool) {
    let hit = search_program(window.process_id, &window.title, |search, frame| {
        let hit = search.item_below(frame, x, y, 0)?;
        Some(match hit {
            Hit::File(node) => (Spot::Files, select(window, &search.bus, &node)),
            Hit::Empty(view) => {
                // Auch „Einfügen“ und „Neu“ wirken auf die aktive Hälfte.
                activate_half(window, &search.bus, &view);
                (Spot::Files, false)
            }
            Hit::Text => (Spot::Text, false),
        })
    });
    hit.unwrap_or((Spot::Files, false))
}

/// Wählt die Datei mit diesem Namen aus, sobald das Fenster sie zeigt.
pub fn select_named_in(window: &Window, file_name: &str) -> bool {
    wait_for(APPEAR_LIMIT, || {
        search_program(window.process_id, &window.title, |search, frame| {
            let node = search.item_named(frame, file_name, 0)?;
            Some(select(window, &search.bus, &node))
        })
    })
    .unwrap_or(false)
}

/// Liegt an dieser Stelle des Bildschirms ein Desktop-Symbol?
pub fn is_desktop_item_at(desktop: &Window, x: i32, y: i32) -> bool {
    let (x, y) = (x - desktop.left, y - desktop.top);
    let margin = DESKTOP_ITEM_MARGIN;
    search_desktop(desktop, |_, (left, top, width, height)| {
        (left + margin..left + width - margin).contains(&x)
            && (top + margin..top + height - margin).contains(&y)
    })
    .is_some()
}

/// Die Mitte des Symbols mit diesem Namen auf dem Bildschirm, sobald der Desktop es zeigt.
pub fn desktop_item_named(desktop: &Window, file_name: &str) -> Option<(i32, i32)> {
    let find = || search_desktop(desktop, |name, _| name == file_name);
    // Ein neues Symbol springt erst noch an seinen Platz. Es zählt, wenn es zweimal gleich liegt.
    let last = Cell::new(None);
    let (left, top, width, height) = wait_for(APPEAR_LIMIT, || {
        let place = find();
        (last.replace(place) == place).then_some(place).flatten()
    })?;
    Some((
        desktop.left + left + width / 2,
        desktop.top + top + height / 2,
    ))
}

/// Die Lage des ersten Symbols, das passt, bezogen auf diesen Desktop.
fn search_desktop(desktop: &Window, matches: impl Fn(&str, Area) -> bool) -> Option<Area> {
    // Jeder Bildschirm hat seinen eigenen Desktop. Sein Name nennt die Lage: „… QRect(0,0 1280x800)“.
    let place = format!("QRect({},{} ", desktop.left, desktop.top);
    // Der Desktop hat keinen Fenstertitel. Mit einem leeren Titel träfe die Suche nur die Popups.
    search_program(desktop.process_id, &place, |search, frame| {
        let bus = &search.bus;
        if !frame.name(bus).is_ok_and(|name| name.contains(&place)) {
            return None;
        }
        frame.children(bus).ok()?.iter().find_map(|node| {
            let is_item = accessible_id(bus, node).is_some_and(|id| id.contains(DESKTOP_ITEM));
            let area = node.area(bus).ok().filter(|_| is_item)?;
            matches(&node.name(bus).ok()?, area).then_some(area)
        })
    })
}

/// Der Inhalt des Textfelds mit dem Cursor, sobald es eines gibt.
pub fn focused_text_in(window: &Window) -> Option<String> {
    wait_for(ADDRESS_LIMIT, || {
        search_program(window.process_id, &window.title, |search, frame| {
            search.focused_text(frame, 0)
        })
        .filter(|text| !text.is_empty())
    })
}

fn select(window: &Window, bus: &Connection, node: &Node) -> bool {
    // Eine bestehende Mehrfachauswahl bleibt, wenn die Datei dazugehört.
    let selected = is_selected(bus, node)
        || select_only(bus, node).is_ok_and(|()| becomes_selected(bus, node));
    // Bei geteilter Ansicht wirken Aktionen auf die aktive Hälfte. Gelingt der Wechsel nicht, gilt
    // nichts als ausgewählt, sonst träfe „Papierkorb“ Dateien der anderen Hälfte.
    selected && ancestor(bus, node, FILE_VIEW).is_some_and(|view| activate_half(window, bus, &view))
}

fn select_only(bus: &Connection, node: &Node) -> zbus::Result<()> {
    let index: i32 = node.ask(bus, ACCESSIBLE, "GetIndexInParent", &())?;
    let view = node.parent(bus)?;
    let _: bool = view.ask(bus, SELECTION, "ClearSelection", &())?;
    let _: bool = view.ask(bus, SELECTION, "SelectChild", &(index,))?;
    Ok(())
}

/// Welche Hälfte aktiv ist, verrät nur der Fokus der Dateiansicht selbst; ihre Liste und deren Einträge
/// melden ihn in beiden Hälften. Nach dem Umschalten liegt er sicher in einer der beiden, spätestens
/// nach dem zweiten Mal also in der gesuchten.
fn activate_half(window: &Window, bus: &Connection, view: &Node) -> bool {
    if is_only_view(bus, view) {
        return true;
    }
    let Some(session) = kwin::bus() else {
        return false;
    };
    let has_focus = || {
        view.states(bus)
            .is_ok_and(|states| has_state(&states, STATE_FOCUSED))
    };
    has_focus()
        || (0..2).any(|_| {
            dolphin::switch_half(&session, window)
                && wait_for(SELECT_LIMIT, || has_focus().then_some(())).is_some()
        })
}

/// Steht die Dateiansicht allein im Fenster? Im Zweifel nein.
fn is_only_view(bus: &Connection, view: &Node) -> bool {
    let views = ancestor(bus, view, SPLITTER)
        .and_then(|splitter| splitter.children(bus).ok())
        .unwrap_or_default();
    let is_view = |view: &&Node| accessible_id(bus, view).is_some_and(|id| id.ends_with(VIEW));
    views.iter().filter(is_view).count() == 1
}

/// Das nächste umgebende Element, dessen Kennung so endet.
fn ancestor(bus: &Connection, node: &Node, ending: &str) -> Option<Node> {
    let mut part = node.clone();
    for _ in 0..MAX_DEPTH {
        part = part.parent(bus).ok()?;
        if accessible_id(bus, &part).is_some_and(|id| id.ends_with(ending)) {
            return Some(part);
        }
    }
    None
}

fn accessible_id(bus: &Connection, node: &Node) -> Option<String> {
    String::try_from(node.property(bus, ACCESSIBLE, "AccessibleId").ok()?).ok()
}

impl Search {
    fn is_file_item(&self, node: &Node) -> bool {
        node.role(&self.bus)
            .is_ok_and(|role| role == ROLE_LIST_ITEM)
            && accessible_id(&self.bus, node)
                .is_some_and(|id| id.contains(&format!("{FILE_VIEW}.")))
    }

    fn is_searchable(&self, node: &Node, depth: usize) -> bool {
        depth <= MAX_DEPTH
            && self.started.elapsed() <= SEARCH_LIMIT
            && node
                .states(&self.bus)
                .is_ok_and(|states| has_state(&states, STATE_VISIBLE))
    }

    fn item_below(&self, node: &Node, x: i32, y: i32, depth: usize) -> Option<Hit> {
        if !self.is_searchable(node, depth) || !node.contains(&self.bus, x, y) {
            return None;
        }
        let role = node.role(&self.bus).ok()?;
        if TEXT_ROLES.contains(&role) {
            return Some(Hit::Text);
        }
        if self.is_file_item(node) {
            return Some(Hit::File(node.clone()));
        }
        node.children(&self.bus)
            .ok()?
            .iter()
            .find_map(|child| self.item_below(child, x, y, depth + 1))
            .or_else(|| {
                let id = accessible_id(&self.bus, node)?;
                id.ends_with(FILE_VIEW).then(|| Hit::Empty(node.clone()))
            })
    }

    fn item_named(&self, node: &Node, file_name: &str, depth: usize) -> Option<Node> {
        if !self.is_searchable(node, depth) {
            return None;
        }
        if self.is_file_item(node) {
            return node
                .name(&self.bus)
                .is_ok_and(|name| name == file_name)
                .then(|| node.clone());
        }
        node.children(&self.bus)
            .ok()?
            .iter()
            .find_map(|child| self.item_named(child, file_name, depth + 1))
    }
}
