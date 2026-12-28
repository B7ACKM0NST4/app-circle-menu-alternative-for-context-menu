//! Aktionen des Circle Menus unter Linux. Sie schicken dem Fenster unter der Maus dieselben
//! Tasten, die ein Benutzer drücken würde. So erledigen Dateimanager und Programme selbst alles
//! Weitere: Papierkorb, Rückgängig, Fortschrittsanzeigen und Namenskonflikte.

use std::{
    thread,
    time::{Duration, Instant},
};

use tauri::AppHandle;
use x11rb::{
    CURRENT_TIME,
    connection::Connection,
    protocol::xproto::{ClientMessageEvent, ConnectionExt, EventMask, Window},
};

use crate::{
    explorer,
    foreground::{self, Context},
    hook,
    input::{self, ALT, CONTROL, DELETE, ESCAPE, F2, F5, RETURN, SHIFT},
    kde, newfile, overlay, session, tray,
    x11::{self, X11},
};

// So lange braucht das Fenster darunter höchstens, bis es wieder vorn ist.
const FOCUS_LIMIT: Duration = Duration::from_millis(800);
const FOCUS_POLL: Duration = Duration::from_millis(20);
// Das Fenster ist vorn, aber sein Programm muss den Fokus auch noch verarbeiten.
const KEY_DELAY: Duration = Duration::from_millis(40);
// Das Eingabefeld für den Ordnerpfad erscheint nicht sofort.
const ADDRESS_DELAY: Duration = Duration::from_millis(150);
const RIGHT_BUTTON: u8 = 3;

const fn letter(character: char) -> u32 {
    character as u32
}

/// Tastenkürzel für eine Aktion: Zusatztasten und die Haupttaste.
pub fn shortcut(action: &str) -> Option<(&'static [u32], u32)> {
    Some(match action {
        "open" => (&[], RETURN),
        "copy" => (&[CONTROL], letter('c')),
        "cut" => (&[CONTROL], letter('x')),
        "paste" => (&[CONTROL], letter('v')),
        "rename" => (&[], F2),
        // Entf legt im Dateimanager in den Papierkorb.
        "delete" => (&[], DELETE),
        "properties" => (&[ALT], RETURN),
        "undo" => (&[CONTROL], letter('z')),
        // Unter Linux üblich; Strg+Y kennen Nautilus und viele Editoren nicht.
        "redo" => (&[CONTROL, SHIFT], letter('z')),
        "refresh" => (&[], F5),
        "newFolder" => (&[CONTROL, SHIFT], letter('n')),
        _ => return None,
    })
}

/// Schließt den Kreis und führt die Aktion im Fenster aus, über dem er geöffnet wurde.
pub fn run(app: &AppHandle, action: String) {
    overlay::hide(app);
    // Beim Ausprobieren aus den Einstellungen gibt es kein Zielfenster: nichts ausführen.
    if overlay::is_trial() {
        return;
    }
    // Das Einstellungsfenster gehört zum Programm selbst, dafür braucht es kein Zielfenster.
    if action == "settings" {
        tray::open_settings(app);
        return;
    }
    thread::spawn(move || {
        if session::is_kde_wayland() {
            kde::run_action(&action);
        } else if let Some(x11) = x11::shared() {
            run_in_target(x11, &action);
        }
    });
}

fn run_in_target(x11: &X11, action: &str) {
    let target = foreground::target_window();
    // Alles tippt oder klickt und darf nie ein anderes Fenster treffen, sonst würde dort zum
    // Beispiel gelöscht oder eingefügt.
    if target == 0 || !focus(x11, target) {
        return;
    }
    match action {
        "copyAddress" => copy_address(x11),
        "pasteAddress" => paste_address(x11),
        "more" => open_native_menu(x11, target),
        "newText" => start_renaming(x11, target, newfile::create_text_document(x11, target)),
        _ => {
            if let Some(template) = action.strip_prefix("newFile:") {
                let created = newfile::create_from_template(x11, target, template);
                start_renaming(x11, target, created);
            } else if let Some((modifiers, key)) = shortcut(action) {
                input::send_shortcut(x11, modifiers, key);
            }
        }
    }
}

/// Markiert die neue Datei und beginnt das Umbenennen. Liegt sie außerhalb des sichtbaren Bereichs,
/// bleibt es beim Anlegen, sonst träfe F2 eine andere Datei.
fn start_renaming(x11: &X11, target: Window, created: Option<String>) {
    if let Some(name) = created
        && explorer::select_item_named(x11, target, &name)
    {
        input::send_shortcut(x11, &[], F2);
    }
}

/// Holt das Fenster wieder nach vorn und sagt, ob es dort ist. Mehrere Versuche, weil das Overlay
/// erst nach dem Loslassen der Maus verschwindet und so lange selbst vorn bleibt.
fn focus(x11: &X11, target: Window) -> bool {
    let started = Instant::now();
    while started.elapsed() < FOCUS_LIMIT {
        thread::sleep(FOCUS_POLL);
        if x11.active_window() == Some(target) {
            thread::sleep(KEY_DELAY);
            return x11.active_window() == Some(target);
        }
        request_focus(x11, target);
    }
    false
}

fn request_focus(x11: &X11, target: Window) {
    // Quelle 2 steht für „vom Benutzer gewünscht“; bei 1 darf der Fenstermanager ablehnen.
    let data = [2, CURRENT_TIME, 0, 0, 0];
    let message = ClientMessageEvent::new(32, target, x11.atoms._NET_ACTIVE_WINDOW, data);
    let mask = EventMask::SUBSTRUCTURE_REDIRECT | EventMask::SUBSTRUCTURE_NOTIFY;
    let _ = x11.connection.send_event(false, x11.root, mask, message);
    let _ = x11.connection.flush();
}

/// Schaltet die Pfadleiste auf Eingabe um und markiert den ganzen Pfad.
fn select_address(x11: &X11) {
    input::send_shortcut(x11, &[CONTROL], letter('l'));
    thread::sleep(ADDRESS_DELAY);
}

/// Die Eingabetaste bleibt dir: So siehst du erst, wohin es ginge.
pub fn paste_address(x11: &X11) {
    select_address(x11);
    input::send_shortcut(x11, &[CONTROL], letter('v'));
}

pub fn copy_address(x11: &X11) {
    select_address(x11);
    input::send_shortcut(x11, &[CONTROL], letter('c'));
    thread::sleep(ADDRESS_DELAY);
    input::send_shortcut(x11, &[], ESCAPE);
}

/// „Mehr …“ öffnet das normale Menü des Programms. Bei ersetztem Rechtsklick steht das Feld nur auf
/// Desktop und im Dateimanager, nur dort darf es dann aufgehen.
fn open_native_menu(x11: &X11, target: Window) {
    let elsewhere = foreground::classify(x11, target) == Context::Other;
    if elsewhere && !hook::native_menu_allowed() {
        return;
    }
    let (x, y) = foreground::target_point();
    if x11.program_window_at(x, y) == Some(target) {
        input::click_at(x11, RIGHT_BUTTON, x, y);
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn unknown_actions_send_no_keys() {
        assert_eq!(shortcut("copy"), Some((&[CONTROL][..], 0x63)));
        assert_eq!(shortcut("newText"), None);
        assert_eq!(shortcut(""), None);
    }
}
