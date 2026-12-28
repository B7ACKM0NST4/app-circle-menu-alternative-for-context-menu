//! Der Maus-Hook. Er läuft bei jeder Mausbewegung und tut nur das Nötigste.

use super::*;

pub(super) unsafe extern "system" fn mouse_proc(
    code: i32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    // Bei Mausbewegungen sofort weiterreichen: das ist der häufigste Fall.
    if code == HC_ACTION as i32 && wparam.0 as u32 != WM_MOUSEMOVE {
        // SAFETY: Bei HC_ACTION zeigt lparam auf eine gültige MSLLHOOKSTRUCT.
        let info = unsafe { &*(lparam.0 as *const MSLLHOOKSTRUCT) };
        // Selbst gesendete Klicks (siehe `click_right`) dürfen den Hook nicht erneut auslösen.
        // Ein Fehler hier darf nie die Maus im ganzen System anhalten: dann geht der Klick durch.
        let swallow = info.dwExtraInfo != OWN_INPUT_MARK
            && crate::crash::guarded(|| handle_mouse(wparam.0 as u32, info)).unwrap_or(false);
        if swallow {
            return LRESULT(1);
        }
    }
    // SAFETY: Reicht die unveränderten Argumente an die nächste Hook-Stufe weiter.
    unsafe { CallNextHookEx(None, code, wparam, lparam) }
}

/// Welche Maustaste ein Hook-Ereignis meldet und ob sie gedrückt (true) oder losgelassen wird.
fn mouse_event(message: u32, info: &MSLLHOOKSTRUCT) -> Option<(u8, bool)> {
    let x_button = if (info.mouseData >> 16) & 0xFFFF == 1 {
        HOTKEY_MOUSE_X1
    } else {
        HOTKEY_MOUSE_X2
    };
    match message {
        WM_LBUTTONDOWN => Some((HOTKEY_MOUSE_LEFT, true)),
        WM_LBUTTONUP => Some((HOTKEY_MOUSE_LEFT, false)),
        WM_RBUTTONDOWN => Some((HOTKEY_MOUSE_RIGHT, true)),
        WM_RBUTTONUP => Some((HOTKEY_MOUSE_RIGHT, false)),
        WM_MBUTTONDOWN => Some((HOTKEY_MOUSE_MIDDLE, true)),
        WM_MBUTTONUP => Some((HOTKEY_MOUSE_MIDDLE, false)),
        WM_XBUTTONDOWN => Some((x_button, true)),
        WM_XBUTTONUP => Some((x_button, false)),
        _ => None,
    }
}

/// Tastenkombination mit Maustaste: Zusatztasten halten und die Maustaste drücken. Gibt `Some`
/// zurück, wenn die Kombination das Ereignis betrifft, und darin, ob es verschluckt wird.
fn handle_hotkey_mouse(message: u32, info: &MSLLHOOKSTRUCT) -> Option<bool> {
    let wanted = HOTKEY_MOUSE.load(Ordering::Relaxed);
    let (button, down) = mouse_event(message, info)?;
    if wanted == 0 || button != wanted {
        return None;
    }
    if !down {
        return swallow_up(SWALLOWED_HOTKEY_MOUSE).then_some(true);
    }
    let (x, y) = (info.pt.x, info.pt.y);
    if !modifiers_match(HOTKEY_MODS.load(Ordering::Relaxed)) || !trigger_active_at(x, y) {
        return None;
    }
    send(Message::Open { x, y });
    Some(swallow_down(SWALLOWED_HOTKEY_MOUSE))
}

/// Zweiter Auslöser mit Maustaste: öffnet das Windows-Menü. Gibt `true` zurück, wenn das Ereignis
/// verschluckt wird.
fn handle_native_mouse(message: u32, info: &MSLLHOOKSTRUCT) -> bool {
    let kind = NATIVE_TRIGGER.load(Ordering::Relaxed);
    let wanted = match kind {
        NATIVE_MIDDLE => HOTKEY_MOUSE_MIDDLE,
        NATIVE_X1 => HOTKEY_MOUSE_X1,
        NATIVE_X2 => HOTKEY_MOUSE_X2,
        NATIVE_HOTKEY_MOUSE => NATIVE_MOUSE_BUTTON.load(Ordering::Relaxed),
        _ => return false,
    };
    let Some((button, down)) = mouse_event(message, info) else {
        return false;
    };
    if button != wanted {
        return false;
    }
    if !down {
        return swallow_up(SWALLOWED_NATIVE_MOUSE);
    }
    // Bei der Kombination zählt der Klick nur mit genau den gewählten Zusatztasten.
    if kind == NATIVE_HOTKEY_MOUSE && !modifiers_match(NATIVE_MOUSE_MODS.load(Ordering::Relaxed)) {
        return false;
    }
    if !trigger_active_at(info.pt.x, info.pt.y) {
        return false;
    }
    send(Message::NativeMenu);
    swallow_down(SWALLOWED_NATIVE_MOUSE)
}

/// Gibt `true` zurück, wenn der Klick verschluckt werden soll.
fn handle_mouse(message: u32, info: &MSLLHOOKSTRUCT) -> bool {
    let (x, y) = (info.pt.x, info.pt.y);
    if handle_native_mouse(message, info) {
        return true;
    }
    if TRIGGER.load(Ordering::Relaxed) == TRIGGER_HOTKEY {
        return handle_hotkey_mouse(message, info).unwrap_or(false);
    }
    match (TRIGGER.load(Ordering::Relaxed), message) {
        (TRIGGER_MIDDLE, WM_MBUTTONDOWN) if trigger_active_at(x, y) => {
            send(Message::Open { x, y });
            swallow_down(SWALLOWED_MIDDLE)
        }
        (TRIGGER_MIDDLE, WM_MBUTTONUP) => swallow_up(SWALLOWED_MIDDLE),
        (TRIGGER_X1 | TRIGGER_X2, WM_XBUTTONDOWN | WM_XBUTTONUP) => {
            let (wanted, bit) = if TRIGGER.load(Ordering::Relaxed) == TRIGGER_X1 {
                (1, SWALLOWED_X1)
            } else {
                (2, SWALLOWED_X2)
            };
            if (info.mouseData >> 16) & 0xFFFF != wanted {
                return false;
            }
            if message == WM_XBUTTONUP {
                return swallow_up(bit);
            }
            if !trigger_active_at(x, y) {
                return false;
            }
            send(Message::Open { x, y });
            swallow_down(bit)
        }
        // Rechtsklick ersetzen: Die Torte geht sofort auf, das Windows-Menü kommt nie.
        (TRIGGER_RIGHT_CLICK, WM_RBUTTONDOWN) if trigger_active_at(x, y) => {
            RIGHT_PENDING.store(true, Ordering::Relaxed);
            send(Message::Open { x, y });
            true
        }
        (TRIGGER_RIGHT_HOLD, WM_RBUTTONDOWN) if trigger_active_at(x, y) => {
            RIGHT_PENDING.store(true, Ordering::Relaxed);
            send(Message::RightDown { x, y });
            true
        }
        (_, WM_RBUTTONUP) if RIGHT_PENDING.swap(false, Ordering::Relaxed) => {
            send(Message::RightUp);
            true
        }
        _ => false,
    }
}
