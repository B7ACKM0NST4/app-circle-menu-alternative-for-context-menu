//! Aktionen der Torte. Sie schicken dem Fenster unter der Maus dieselben Tasten, die ein Benutzer
//! drücken würde. So erledigen Explorer und Programme selbst alles Weitere: Papierkorb, Rückgängig,
//! Fortschrittsdialoge und Namenskonflikte.

use std::{mem::size_of, thread, time::Duration};

use tauri::AppHandle;
use windows::Win32::Foundation::POINT;
use windows::Win32::System::Com::{COINIT_APARTMENTTHREADED, CoInitializeEx, CoUninitialize};
use windows::Win32::UI::{
    Input::KeyboardAndMouse::{
        INPUT, INPUT_0, INPUT_KEYBOARD, KEYBD_EVENT_FLAGS, KEYBDINPUT, KEYEVENTF_EXTENDEDKEY,
        KEYEVENTF_KEYUP, SendInput, VIRTUAL_KEY, VK_CONTROL, VK_DELETE, VK_ESCAPE, VK_F2, VK_F5,
        VK_MENU, VK_RETURN, VK_SHIFT,
    },
    WindowsAndMessaging::{GetCursorPos, SetCursorPos, SetForegroundWindow},
};

use crate::{
    explorer,
    foreground::{self, Context},
    hook::{self, OWN_INPUT_MARK},
    newfile, overlay, tray,
};

// Windows braucht einen Moment, um nach dem Schließen der Torte das Fenster darunter zu aktivieren.
const FOCUS_DELAY: Duration = Duration::from_millis(80);
const KEY_DELAY: Duration = Duration::from_millis(40);
// Das Eingabefeld der Adressleiste erscheint nicht sofort.
const ADDRESS_DELAY: Duration = Duration::from_millis(150);
// Der nachgestellte Rechtsklick kommt nicht sofort beim Fenster an.
const CLICK_DELAY: Duration = Duration::from_millis(100);

const LETTER_Y: VIRTUAL_KEY = VIRTUAL_KEY(0x59);
const LETTER_Z: VIRTUAL_KEY = VIRTUAL_KEY(0x5A);
const LETTER_L: VIRTUAL_KEY = VIRTUAL_KEY(0x4C);
const LETTER_C: VIRTUAL_KEY = VIRTUAL_KEY(0x43);
const LETTER_N: VIRTUAL_KEY = VIRTUAL_KEY(0x4E);
const LETTER_V: VIRTUAL_KEY = VIRTUAL_KEY(0x56);
const LETTER_X: VIRTUAL_KEY = VIRTUAL_KEY(0x58);

/// Tastenkürzel für eine Aktion: Zusatztasten und die Haupttaste.
fn shortcut(action: &str) -> Option<(&'static [VIRTUAL_KEY], VIRTUAL_KEY)> {
    Some(match action {
        "open" => (&[], VK_RETURN),
        "copy" => (&[VK_CONTROL], LETTER_C),
        "cut" => (&[VK_CONTROL], LETTER_X),
        "paste" => (&[VK_CONTROL], LETTER_V),
        "rename" => (&[], VK_F2),
        // Entf legt im Explorer in den Papierkorb.
        "delete" => (&[], VK_DELETE),
        "properties" => (&[VK_MENU], VK_RETURN),
        "undo" => (&[VK_CONTROL], LETTER_Z),
        "redo" => (&[VK_CONTROL], LETTER_Y),
        "refresh" => (&[], VK_F5),
        "newFolder" => (&[VK_CONTROL, VK_SHIFT], LETTER_N),
        _ => return None,
    })
}

/// Schließt die Torte und führt die Aktion im Fenster aus, über dem sie geöffnet wurde.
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
        let focused = focus_target();
        // „Mehr …“ klickt an die alte Stelle. Alles andere tippt und darf nie ein anderes Fenster
        // treffen, sonst würde dort zum Beispiel gelöscht oder eingefügt.
        if !focused && action != "more" {
            return;
        }
        if action == "newText" {
            new_text_document();
        } else if let Some(extension) = action.strip_prefix("newFile:") {
            new_file_of_type(extension);
        } else if action == "copyAddress" {
            copy_address();
        } else if action == "pasteAddress" {
            // Die Eingabetaste bleibt dir: So siehst du erst, wohin es ginge.
            select_address();
            send_shortcut(&[VK_CONTROL], LETTER_V);
        } else if action == "more" {
            open_native_menu();
        } else if let Some((modifiers, key)) = shortcut(&action) {
            send_shortcut(modifiers, key);
        }
    });
}

/// Gibt dem Fenster, über dem die Torte aufging, wieder den Fokus und sagt, ob es jetzt vorn ist.
fn focus_target() -> bool {
    thread::sleep(FOCUS_DELAY);
    let target = foreground::target_window();
    // SAFETY: Das Fenster wurde beim Auslösen gemerkt; ein ungültiges Fenster schlägt nur fehl.
    let _ = unsafe { SetForegroundWindow(target) };
    thread::sleep(KEY_DELAY);
    foreground::is_in_front(target)
}

/// Schaltet die Adressleiste auf den ganzen Pfad um und markiert ihn.
fn select_address() {
    send_shortcut(&[VK_CONTROL], LETTER_L);
    thread::sleep(ADDRESS_DELAY);
}

fn copy_address() {
    select_address();
    send_shortcut(&[VK_CONTROL], LETTER_C);
    thread::sleep(ADDRESS_DELAY);
    // Das erste Esc schließt die Vorschlagsliste, das zweite das Eingabefeld.
    send_shortcut(&[], VK_ESCAPE);
    send_shortcut(&[], VK_ESCAPE);
}

// Explorer braucht einen Moment, bis er eine neue Datei in der Liste zeigt.
const LIST_REFRESH_DELAY: Duration = Duration::from_millis(400);

/// „Neu → Textdokument“: legt die Datei an, markiert sie und startet das Umbenennen mit F2.
fn new_text_document() {
    // SAFETY: COM wird für diesen Thread gestartet und am Ende wieder frei gegeben.
    let started = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) }.is_ok();
    let window = foreground::target_window();
    if let Ok(name) = newfile::create_text_document(window) {
        thread::sleep(LIST_REFRESH_DELAY);
        if explorer::select_item_named(window, &name) {
            send_shortcut(&[], VK_F2);
        }
    }
    if started {
        // SAFETY: Passt zum erfolgreichen `CoInitializeEx` oben.
        unsafe { CoUninitialize() };
    }
}

/// „Neu“ mit einem Typ aus der Registry (z. B. „.docx“): Datei anlegen, markieren, Umbenennen starten.
fn new_file_of_type(extension: &str) {
    // SAFETY: COM wird für diesen Thread gestartet und am Ende wieder frei gegeben.
    let started = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) }.is_ok();
    let window = foreground::target_window();
    if let Ok(name) = newfile::create_of_type(window, extension) {
        thread::sleep(LIST_REFRESH_DELAY);
        if explorer::select_item_named(window, &name) {
            send_shortcut(&[], VK_F2);
        }
    }
    if started {
        // SAFETY: Passt zum erfolgreichen `CoInitializeEx` oben.
        unsafe { CoUninitialize() };
    }
}

/// „Mehr …“ öffnet immer das originale Windows-Menü. Bei ersetztem Rechtsklick steht der Button
/// nur auf Desktop und im Explorer, nur dort darf es dann aufgehen.
fn open_native_menu() {
    let elsewhere = foreground::classify(foreground::target_window()) == Context::Other;
    // Doppelt gesichert: Auch ein veralteter Aufruf darf das gesperrte Menü nicht öffnen.
    if hook::native_menu_allowed() || !elsewhere {
        open_windows_menu();
    }
}

/// Ein echter Rechtsklick an der alten Stelle öffnet das normale Windows-Menü. Der Zeiger springt
/// dafür nur kurz hin, danach liegt er wieder dort, wo er war.
fn open_windows_menu() {
    let (x, y) = foreground::target_point();
    let mut pointer = POINT::default();
    // SAFETY: `pointer` ist eine gültige Struktur zum Beschreiben.
    let known = unsafe { GetCursorPos(&mut pointer) }.is_ok();
    // SAFETY: Setzt nur die Mausposition.
    let _ = unsafe { SetCursorPos(x, y) };
    hook::click_right();
    if known {
        // Erst wenn der Klick angekommen ist, sonst landete er schon wieder an der neuen Stelle.
        thread::sleep(CLICK_DELAY);
        // SAFETY: Setzt nur die Mausposition.
        let _ = unsafe { SetCursorPos(pointer.x, pointer.y) };
    }
}

fn send_shortcut(modifiers: &[VIRTUAL_KEY], key: VIRTUAL_KEY) {
    let mut inputs: Vec<INPUT> = modifiers
        .iter()
        .map(|&modifier| key_input(modifier, KEYBD_EVENT_FLAGS(0)))
        .collect();
    inputs.push(key_input(key, KEYBD_EVENT_FLAGS(0)));
    inputs.push(key_input(key, KEYEVENTF_KEYUP));
    inputs.extend(
        modifiers
            .iter()
            .rev()
            .map(|&modifier| key_input(modifier, KEYEVENTF_KEYUP)),
    );
    // SAFETY: `inputs` ist ein gültiges Feld, die Größe stimmt mit der Struktur überein.
    unsafe {
        SendInput(&inputs, size_of::<INPUT>() as i32);
    }
}

fn key_input(key: VIRTUAL_KEY, flags: KEYBD_EVENT_FLAGS) -> INPUT {
    // Entf gehört zum Block der „erweiterten“ Tasten; sonst gilt es als Ziffernblock-Taste.
    let extended = if key == VK_DELETE {
        KEYEVENTF_EXTENDEDKEY
    } else {
        KEYBD_EVENT_FLAGS(0)
    };
    INPUT {
        r#type: INPUT_KEYBOARD,
        Anonymous: INPUT_0 {
            ki: KEYBDINPUT {
                wVk: key,
                dwFlags: flags | extended,
                dwExtraInfo: OWN_INPUT_MARK,
                ..Default::default()
            },
        },
    }
}
