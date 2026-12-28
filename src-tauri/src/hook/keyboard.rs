//! Der Tastatur-Hook. Er vergleicht nur die eingestellten Tasten und schreibt nichts mit.

use super::*;

pub(super) unsafe extern "system" fn keyboard_proc(
    code: i32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    let trigger = TRIGGER.load(Ordering::Relaxed);
    let trigger_uses_keys = trigger == TRIGGER_HOTKEY || trigger == TRIGGER_RIGHT_CLICK;
    let has_category_keys = CATEGORY_COUNT.load(Ordering::Relaxed) > 0;
    let has_native_key = NATIVE_TRIGGER.load(Ordering::Relaxed) == NATIVE_HOTKEY;
    if code == HC_ACTION as i32 && (trigger_uses_keys || has_category_keys || has_native_key) {
        // SAFETY: Bei HC_ACTION zeigt lparam auf eine gültige KBDLLHOOKSTRUCT.
        let info = unsafe { &*(lparam.0 as *const KBDLLHOOKSTRUCT) };
        let message = wparam.0 as u32;
        let swallow = info.dwExtraInfo != OWN_INPUT_MARK
            && crate::crash::guarded(|| {
                handle_category_key(message, info)
                    || handle_native_key(message, info)
                    || (trigger_uses_keys && handle_key(trigger, message, info))
            })
            .unwrap_or(false);
        if swallow {
            return LRESULT(1);
        }
    }
    // SAFETY: Reicht die unveränderten Argumente an die nächste Hook-Stufe weiter.
    unsafe { CallNextHookEx(None, code, wparam, lparam) }
}

/// Gehört die Taste (ohne Zusatztasten) zum Auslöser? „Rechtsklick ersetzen“ sperrt auch die
/// Tasten, die das Windows-Menü öffnen würden.
fn is_trigger_key(trigger: u8, virtual_key: u32) -> bool {
    if trigger == TRIGGER_HOTKEY {
        let wanted = HOTKEY_VK.load(Ordering::Relaxed);
        wanted != 0 && virtual_key == wanted
    } else {
        virtual_key == u32::from(VK_APPS.0) || virtual_key == u32::from(VK_F10.0)
    }
}

fn modifiers_fit(trigger: u8, virtual_key: u32) -> bool {
    if trigger == TRIGGER_HOTKEY {
        modifiers_match(HOTKEY_MODS.load(Ordering::Relaxed))
    } else {
        virtual_key != u32::from(VK_F10.0) || key_is_down(VK_SHIFT.0)
    }
}

/// Gibt `true` zurück, wenn die Taste verschluckt werden soll. Es wird nur geprüft, ob sie zum
/// Auslöser gehört; nichts wird gespeichert.
fn handle_key(trigger: u8, message: u32, info: &KBDLLHOOKSTRUCT) -> bool {
    if !is_trigger_key(trigger, info.vkCode) {
        return false;
    }
    if message == WM_KEYUP || message == WM_SYSKEYUP {
        return swallow_up(SWALLOWED_KEY);
    }
    if message != WM_KEYDOWN && message != WM_SYSKEYDOWN {
        return false;
    }
    // Hält man die Taste, kommen Wiederholungen; die schlucken wir ohne neues Öffnen.
    if SWALLOWED.load(Ordering::Relaxed) & SWALLOWED_KEY != 0 {
        return true;
    }
    let mut point = POINT::default();
    // SAFETY: `point` ist ein gültiger Zeiger für die Dauer des Aufrufs.
    let has_point = unsafe { GetCursorPos(&mut point) }.is_ok();
    if !has_point || !modifiers_fit(trigger, info.vkCode) || !trigger_active_at(point.x, point.y) {
        return false;
    }
    send(Message::Open {
        x: point.x,
        y: point.y,
    });
    swallow_down(SWALLOWED_KEY)
}

/// Zweiter Auslöser mit Tastenkombination: öffnet das Windows-Menü an der Mausposition. Es wird nur
/// verglichen, nichts gespeichert.
fn handle_native_key(message: u32, info: &KBDLLHOOKSTRUCT) -> bool {
    if NATIVE_TRIGGER.load(Ordering::Relaxed) != NATIVE_HOTKEY
        || info.vkCode != NATIVE_VK.load(Ordering::Relaxed)
    {
        return false;
    }
    if message == WM_KEYUP || message == WM_SYSKEYUP {
        return swallow_up(SWALLOWED_NATIVE_KEY);
    }
    if message != WM_KEYDOWN && message != WM_SYSKEYDOWN {
        return false;
    }
    // Wiederholungen beim Halten schlucken wir, ohne das Menü noch einmal zu öffnen.
    if SWALLOWED.load(Ordering::Relaxed) & SWALLOWED_NATIVE_KEY != 0 {
        return true;
    }
    let mut point = POINT::default();
    // SAFETY: `point` ist ein gültiger Zeiger für die Dauer des Aufrufs.
    let has_point = unsafe { GetCursorPos(&mut point) }.is_ok();
    if !has_point
        || !modifiers_match(NATIVE_MODS.load(Ordering::Relaxed))
        || !trigger_active_at(point.x, point.y)
    {
        return false;
    }
    send(Message::NativeMenu);
    swallow_down(SWALLOWED_NATIVE_KEY)
}

/// Gehört die Taste zu einer Kategorie-Kombination? Dann wird die Kategorie gewählt und die Taste
/// verschluckt. Es wird nur verglichen, nichts gespeichert.
fn handle_category_key(message: u32, info: &KBDLLHOOKSTRUCT) -> bool {
    let count = usize::from(CATEGORY_COUNT.load(Ordering::Relaxed));
    // Mehrere Kategorien dürfen dieselbe Taste mit anderen Zusatztasten haben.
    let mut slots = (0..count)
        .filter(|&i| CATEGORY_VK[i].load(Ordering::Relaxed) == info.vkCode)
        .peekable();
    if slots.peek().is_none() {
        return false;
    }
    if message == WM_KEYUP || message == WM_SYSKEYUP {
        return swallow_up(SWALLOWED_CATEGORY);
    }
    if message != WM_KEYDOWN && message != WM_SYSKEYDOWN {
        return false;
    }
    // Wiederholungen beim Halten schlucken wir, ohne die Kategorie noch einmal zu wählen.
    if SWALLOWED.load(Ordering::Relaxed) & SWALLOWED_CATEGORY != 0 {
        return true;
    }
    let Some(slot) = slots.find(|&i| modifiers_match(CATEGORY_MODS[i].load(Ordering::Relaxed)))
    else {
        return false;
    };
    send(Message::Category(slot));
    swallow_down(SWALLOWED_CATEGORY)
}
