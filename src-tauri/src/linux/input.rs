//! Stellt Tasten und Klicks nach (XTEST), so als hätte der Benutzer sie gedrückt.

use std::{
    sync::Mutex,
    thread,
    time::{Duration, Instant},
};

use x11rb::{
    CURRENT_TIME,
    connection::Connection,
    protocol::{
        xproto::{
            BUTTON_PRESS_EVENT, BUTTON_RELEASE_EVENT, ConnectionExt, KEY_PRESS_EVENT,
            KEY_RELEASE_EVENT, KeyButMask, Keycode,
        },
        xtest::ConnectionExt as _,
    },
};

use crate::x11::X11;

// Keysyms der Tasten, die Aktionen brauchen.
pub const SHIFT: u32 = 0xFFE1;
pub const CONTROL: u32 = 0xFFE3;
pub const ALT: u32 = 0xFFE9;
pub const RETURN: u32 = 0xFF0D;
pub const ESCAPE: u32 = 0xFF1B;
pub const DELETE: u32 = 0xFFFF;
pub const MENU: u32 = 0xFF67;
pub const F2: u32 = 0xFFBF;
pub const F5: u32 = 0xFFC2;

// Ein nachgestellter Klick kommt nicht sofort beim Fenster an.
const CLICK_DELAY: Duration = Duration::from_millis(100);
// So lange gilt ein Klick auf eine abgefangene Maustaste noch als unser eigener.
const OWN_CLICK_LIFETIME: Duration = Duration::from_millis(500);
const MODIFIER_POLL: Duration = Duration::from_millis(15);

// X11 kennzeichnet nachgestellte Klicks nicht. Darum merken wir uns den nächsten erwarteten.
static OWN_CLICK: Mutex<Option<(u8, Instant)>> = Mutex::new(None);

/// Stammt dieser Klick von uns? Dann darf der Auslöser ihn nicht abfangen. Gilt genau einmal.
pub fn take_own_click(button: u8) -> bool {
    let Ok(mut expected) = OWN_CLICK.lock() else {
        return false;
    };
    let matches =
        expected.is_some_and(|(own, sent)| own == button && sent.elapsed() < OWN_CLICK_LIFETIME);
    if matches {
        *expected = None;
    }
    matches
}

/// Klickt an die Stelle. Hat sich die Maus inzwischen bewegt, springt sie kurz hin und zurück.
pub fn click_at(x11: &X11, button: u8, x: i32, y: i32) {
    click_with(x11, None, button, x, y);
}

/// Wie `click_at`, aber mit gehaltener Strg-Taste.
pub fn control_click_at(x11: &X11, button: u8, x: i32, y: i32) {
    let control = Layout::read(x11).and_then(|layout| layout.keycode(CONTROL));
    if control.is_some() {
        click_with(x11, control, button, x, y);
    }
}

fn click_with(x11: &X11, held: Option<Keycode>, button: u8, x: i32, y: i32) {
    let pointer = pointer(x11);
    let moved = pointer.is_some_and(|(position, _)| position != (x, y));
    if moved {
        move_pointer(x11, x, y);
    }
    if crate::hook::grabs_button(button)
        && let Ok(mut expected) = OWN_CLICK.lock()
    {
        *expected = Some((button, Instant::now()));
    }
    if let Some(key) = held {
        send(x11, KEY_PRESS_EVENT, key);
    }
    send(x11, BUTTON_PRESS_EVENT, button);
    send(x11, BUTTON_RELEASE_EVENT, button);
    if let Some(key) = held {
        send(x11, KEY_RELEASE_EVENT, key);
    }
    let _ = x11.connection.flush();
    if moved && let Some(((x, y), _)) = pointer {
        thread::sleep(CLICK_DELAY);
        move_pointer(x11, x, y);
        let _ = x11.connection.flush();
    }
}

fn move_pointer(x11: &X11, x: i32, y: i32) {
    if let (Ok(x), Ok(y)) = (i16::try_from(x), i16::try_from(y)) {
        let _ = x11
            .connection
            .warp_pointer(x11rb::NONE, x11.root, 0, 0, 0, 0, x, y);
    }
}

/// Mausposition und gedrückte Zusatztasten.
pub fn pointer(x11: &X11) -> Option<((i32, i32), KeyButMask)> {
    let reply = x11.connection.query_pointer(x11.root).ok()?.reply().ok()?;
    let position = (i32::from(reply.root_x), i32::from(reply.root_y));
    Some((position, reply.mask))
}

/// Wartet, bis keine Zusatztaste mehr gedrückt ist: Mit Strg oder Umschalt hätte ein nachgestellter
/// Klick eine andere Bedeutung. `false`, wenn sie zu lange gehalten wird.
pub fn wait_for_free_modifiers(x11: &X11, limit: Duration) -> bool {
    let held = KeyButMask::SHIFT | KeyButMask::CONTROL | KeyButMask::MOD1 | KeyButMask::MOD4;
    let started = Instant::now();
    loop {
        if pointer(x11).is_some_and(|(_, mask)| u16::from(mask) & u16::from(held) == 0) {
            return true;
        }
        if started.elapsed() > limit {
            return false;
        }
        thread::sleep(MODIFIER_POLL);
    }
}

/// Drückt die Taste mit den Zusatztasten, alle als Keysym.
pub fn send_shortcut(x11: &X11, modifiers: &[u32], key: u32) {
    let Some(layout) = Layout::read(x11) else {
        return;
    };
    let codes: Option<Vec<Keycode>> = modifiers
        .iter()
        .chain([&key])
        .map(|&keysym| layout.keycode(keysym))
        .collect();
    // Fehlt eine Taste in der Belegung, dann lieber gar nichts als eine halbe Kombination.
    let Some(codes) = codes else {
        return;
    };
    for &code in &codes {
        send(x11, KEY_PRESS_EVENT, code);
    }
    for &code in codes.iter().rev() {
        send(x11, KEY_RELEASE_EVENT, code);
    }
    let _ = x11.connection.flush();
}

fn send(x11: &X11, kind: u8, detail: u8) {
    let _ = x11
        .connection
        .xtest_fake_input(kind, detail, CURRENT_TIME, x11rb::NONE, 0, 0, 0);
}

/// Die Tastaturbelegung: welche Taste welche Zeichen trägt.
pub struct Layout {
    first: Keycode,
    per_key: usize,
    keysyms: Vec<u32>,
}

impl Layout {
    pub fn read(x11: &X11) -> Option<Self> {
        let setup = x11.connection.setup();
        let count = setup.max_keycode - setup.min_keycode + 1;
        let reply = x11
            .connection
            .get_keyboard_mapping(setup.min_keycode, count)
            .ok()?
            .reply()
            .ok()?;
        Some(Self {
            first: setup.min_keycode,
            per_key: usize::from(reply.keysyms_per_keycode).max(1),
            keysyms: reply.keysyms,
        })
    }

    /// Die Taste zum Zeichen. Zuerst zählt, was sie ohne Zusatztaste schreibt.
    pub fn keycode(&self, keysym: u32) -> Option<Keycode> {
        let index = (0..self.per_key).find_map(|level| {
            self.keysyms
                .chunks(self.per_key)
                .position(|key| key.get(level) == Some(&keysym))
        })?;
        self.first.checked_add(Keycode::try_from(index).ok()?)
    }
}

#[cfg(test)]
mod tests {
    use super::Layout;

    #[test]
    fn key_is_found_by_its_plain_character_first() {
        // Taste 10 schreibt „1“ und „!“, Taste 11 „!“ und „a“.
        let layout = Layout {
            first: 10,
            per_key: 2,
            keysyms: vec![0x31, 0x21, 0x21, 0x61],
        };
        assert_eq!(layout.keycode(0x21), Some(11));
        assert_eq!(layout.keycode(0x61), Some(11));
        assert_eq!(layout.keycode(0x99), None);
    }
}
