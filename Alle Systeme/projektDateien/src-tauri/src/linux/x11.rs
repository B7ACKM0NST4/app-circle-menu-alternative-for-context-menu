//! Gemeinsame Verbindung zu X11 für Abfragen und nachgestellte Eingaben. Der Auslöser hat eine
//! eigene Verbindung, denn er wartet dort dauerhaft auf Ereignisse.

use std::sync::OnceLock;

use x11rb::{
    connection::Connection,
    protocol::xproto::{AtomEnum, ConnectionExt, Window},
    rust_connection::RustConnection,
};

x11rb::atom_manager! {
    pub Atoms: AtomsCookie {
        WM_STATE,
        WM_CLASS,
        WM_TRANSIENT_FOR,
        _NET_WM_PID,
        _NET_WM_WINDOW_TYPE,
        _NET_WM_WINDOW_TYPE_DESKTOP,
        _NET_ACTIVE_WINDOW,
        _NET_CLIENT_LIST,
        _NET_WM_NAME,
        _GTK_WINDOW_OBJECT_PATH,
        _GTK_FRAME_EXTENTS,
        CLIPBOARD,
        TARGETS,
        CIRCLE_MENU_TARGETS,
        FILE_LIST: b"text/uri-list",
        COPIED_FILES: b"x-special/gnome-copied-files",
    }
}

// Tiefer verschachtelt kein Fenstermanager seine Rahmen.
const MAX_NESTING: usize = 8;
// So viele Werte (je 4 Byte) liest eine Eigenschaft höchstens; die längsten sind Listen von Formaten.
const MAX_PROPERTY_WORDS: u32 = 1024;

pub struct X11 {
    pub connection: RustConnection,
    pub root: Window,
    pub atoms: Atoms,
}

/// Die gemeinsame Verbindung; `None` ohne X-Server.
pub fn shared() -> Option<&'static X11> {
    static SHARED: OnceLock<Option<X11>> = OnceLock::new();
    SHARED.get_or_init(X11::connect).as_ref()
}

impl X11 {
    pub fn connect() -> Option<Self> {
        let (connection, screen) = x11rb::connect(None).ok()?;
        let root = connection.setup().roots.get(screen)?.root;
        let atoms = Atoms::new(&connection).ok()?.reply().ok()?;
        Some(Self {
            connection,
            root,
            atoms,
        })
    }

    /// Das Programmfenster unter dem Punkt. Rahmen des Fenstermanagers, Menüs und die Leisten von
    /// GNOME haben kein `WM_STATE` und zählen deshalb nicht.
    pub fn program_window_at(&self, x: i32, y: i32) -> Option<Window> {
        let (x, y) = (i16::try_from(x).ok()?, i16::try_from(y).ok()?);
        let mut window = self.root;
        for _ in 0..MAX_NESTING {
            let place = self
                .connection
                .translate_coordinates(self.root, window, x, y)
                .ok()?
                .reply()
                .ok()?;
            if place.child == x11rb::NONE {
                return None;
            }
            window = place.child;
            if self.has_property(window, self.atoms.WM_STATE) {
                return Some(window);
            }
        }
        None
    }

    fn has_property(&self, window: Window, name: u32) -> bool {
        self.connection
            .get_property(false, window, name, AtomEnum::ANY, 0, 0)
            .ok()
            .and_then(|cookie| cookie.reply().ok())
            .is_some_and(|reply| reply.type_ != x11rb::NONE)
    }

    /// Eine Eigenschaft aus Zahlen oder Atomen; leer, wenn es sie nicht gibt.
    pub fn numbers(&self, window: Window, name: u32) -> Vec<u32> {
        self.connection
            .get_property(false, window, name, AtomEnum::ANY, 0, MAX_PROPERTY_WORDS)
            .ok()
            .and_then(|cookie| cookie.reply().ok())
            .and_then(|reply| reply.value32().map(Iterator::collect))
            .unwrap_or_default()
    }

    /// Die beiden Namen aus `WM_CLASS`, klein geschrieben.
    pub fn class_names(&self, window: Window) -> Vec<String> {
        let value = self
            .connection
            .get_property(false, window, self.atoms.WM_CLASS, AtomEnum::STRING, 0, 64)
            .ok()
            .and_then(|cookie| cookie.reply().ok())
            .map(|reply| reply.value)
            .unwrap_or_default();
        value
            .split(|&byte| byte == 0)
            .filter(|part| !part.is_empty())
            .map(|part| String::from_utf8_lossy(part).to_lowercase())
            .collect()
    }

    /// Eine Eigenschaft aus Text; leer, wenn es sie nicht gibt.
    pub fn text(&self, window: Window, name: u32) -> String {
        self.connection
            .get_property(false, window, name, AtomEnum::ANY, 0, MAX_PROPERTY_WORDS)
            .ok()
            .and_then(|cookie| cookie.reply().ok())
            .map(|reply| String::from_utf8_lossy(&reply.value).into_owned())
            .unwrap_or_default()
    }

    /// Alle Programmfenster, die der Fenstermanager kennt.
    pub fn program_windows(&self) -> Vec<Window> {
        self.numbers(self.root, self.atoms._NET_CLIENT_LIST)
    }

    pub fn process_id(&self, window: Window) -> Option<u32> {
        self.numbers(window, self.atoms._NET_WM_PID)
            .first()
            .copied()
    }

    /// Linke obere Ecke des sichtbaren Fensters. GTK zählt seinen Schatten zum Fenster, die
    /// Bildschirmleser-Schnittstelle nicht.
    pub fn content_origin(&self, window: Window) -> Option<(i32, i32)> {
        let place = self
            .connection
            .translate_coordinates(window, self.root, 0, 0)
            .ok()?
            .reply()
            .ok()?;
        let extents = self.numbers(window, self.atoms._GTK_FRAME_EXTENTS);
        let extent = |index: usize| {
            extents
                .get(index)
                .and_then(|&value| i32::try_from(value).ok())
                .unwrap_or(0)
        };
        // Reihenfolge der Eigenschaft: links, rechts, oben, unten.
        Some((
            i32::from(place.dst_x) + extent(0),
            i32::from(place.dst_y) + extent(2),
        ))
    }

    pub fn active_window(&self) -> Option<Window> {
        self.numbers(self.root, self.atoms._NET_ACTIVE_WINDOW)
            .first()
            .copied()
            .filter(|&window| window != x11rb::NONE)
    }
}
