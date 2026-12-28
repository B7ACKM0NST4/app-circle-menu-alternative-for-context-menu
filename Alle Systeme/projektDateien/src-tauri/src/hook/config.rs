//! Übersetzt die Einstellungen in die Atomics, die der Hook liest.

use super::*;

/// Übernimmt die Einstellungen für den Hook; sofort wirksam, ohne Neustart.
pub fn apply(settings: &Settings) {
    let trigger = match settings.trigger {
        Trigger::MiddleButton => TRIGGER_MIDDLE,
        Trigger::RightHold => TRIGGER_RIGHT_HOLD,
        Trigger::XButton1 => TRIGGER_X1,
        Trigger::XButton2 => TRIGGER_X2,
        Trigger::Hotkey => TRIGGER_HOTKEY,
        Trigger::RightClick => TRIGGER_RIGHT_CLICK,
    };
    HOLD_MS.store(settings.hold_ms, Ordering::Relaxed);
    HOTKEY_MODS.store(modifier_bits(&settings.hotkey), Ordering::Relaxed);
    HOTKEY_VK.store(
        virtual_key(&settings.hotkey.key).unwrap_or(0),
        Ordering::Relaxed,
    );
    // Ohne Zusatztaste würde ein gewöhnlicher Mausklick die Torte öffnen; dann gilt die Kombination nicht.
    let hotkey_mouse = if modifier_bits(&settings.hotkey) == 0 {
        0
    } else {
        mouse_button(&settings.hotkey.key)
    };
    HOTKEY_MOUSE.store(hotkey_mouse, Ordering::Relaxed);
    TRIGGER.store(trigger, Ordering::Relaxed);
    apply_native_trigger(settings);
    MENU_IN_SETTINGS.store(settings.menu_in_settings, Ordering::Relaxed);
    if let Ok(mut allowed) = ALLOWED.write() {
        *allowed = settings
            .enabled_programs
            .iter()
            .map(|name| name.trim().to_lowercase())
            .collect();
    }
}

/// Welcher zweite Auslöser gilt? Er darf nie derselbe sein wie der erste, sonst wüsste der Hook
/// nicht, ob er die Torte oder das Windows-Menü öffnen soll; dann bleibt er aus.
fn native_kind(settings: &Settings) -> u8 {
    // Eine Maustaste in der Kombination des ersten Auslösers zählt ebenfalls als belegt.
    let main_mouse = if settings.trigger == Trigger::Hotkey {
        mouse_button(&settings.hotkey.key)
    } else {
        0
    };
    match settings.native_trigger.as_str() {
        "middleButton"
            if settings.trigger != Trigger::MiddleButton && main_mouse != HOTKEY_MOUSE_MIDDLE =>
        {
            NATIVE_MIDDLE
        }
        "xButton1" if settings.trigger != Trigger::XButton1 && main_mouse != HOTKEY_MOUSE_X1 => {
            NATIVE_X1
        }
        "xButton2" if settings.trigger != Trigger::XButton2 && main_mouse != HOTKEY_MOUSE_X2 => {
            NATIVE_X2
        }
        "hotkey" => {
            let same_as_main =
                settings.trigger == Trigger::Hotkey && settings.hotkey == settings.native_hotkey;
            // Ohne Zusatztaste würde eine einzelne Taste im ganzen System verschluckt.
            let usable = modifier_bits(&settings.native_hotkey) != 0
                && virtual_key(&settings.native_hotkey.key).is_some();
            if usable && !same_as_main {
                NATIVE_HOTKEY
            } else {
                NATIVE_OFF
            }
        }
        "hotkeyMouse" => {
            let same_as_main = settings.trigger == Trigger::Hotkey
                && settings.hotkey == settings.native_mouse_hotkey;
            // Ohne Zusatztaste würde jeder gewöhnliche Klick das Windows-Menü öffnen.
            let usable = modifier_bits(&settings.native_mouse_hotkey) != 0
                && mouse_button(&settings.native_mouse_hotkey.key) != 0;
            if usable && !same_as_main {
                NATIVE_HOTKEY_MOUSE
            } else {
                NATIVE_OFF
            }
        }
        _ => NATIVE_OFF,
    }
}

fn apply_native_trigger(settings: &Settings) {
    // Erst abschalten, dann umschreiben, damit der Hook nie einen halb geschriebenen Stand liest.
    NATIVE_TRIGGER.store(NATIVE_OFF, Ordering::Relaxed);
    NATIVE_MOUSE_MODS.store(
        modifier_bits(&settings.native_mouse_hotkey),
        Ordering::Relaxed,
    );
    NATIVE_MOUSE_BUTTON.store(
        mouse_button(&settings.native_mouse_hotkey.key),
        Ordering::Relaxed,
    );
    NATIVE_MODS.store(modifier_bits(&settings.native_hotkey), Ordering::Relaxed);
    NATIVE_VK.store(
        virtual_key(&settings.native_hotkey.key).unwrap_or(0),
        Ordering::Relaxed,
    );
    NATIVE_TRIGGER.store(native_kind(settings), Ordering::Relaxed);
}

/// Übernimmt die Tastenkombinationen der Profilkategorien. Eine Kombination ohne Zusatztaste oder
/// mit einer Maustaste zählt nicht, sonst würde eine einzelne Taste im ganzen System verschluckt.
pub fn set_category_hotkeys(entries: &[(String, Hotkey)]) {
    let usable: Vec<(&String, u8, u32)> = entries
        .iter()
        .filter_map(|(name, hotkey)| {
            let mods = modifier_bits(hotkey);
            let vk = virtual_key(&hotkey.key)?;
            (mods != 0).then_some((name, mods, vk))
        })
        .take(MAX_CATEGORY_HOTKEYS)
        .collect();
    // Erst abschalten, dann umschreiben, damit der Hook nie einen halb geschriebenen Stand liest.
    CATEGORY_COUNT.store(0, Ordering::Relaxed);
    for (slot, (_, mods, vk)) in usable.iter().enumerate() {
        CATEGORY_MODS[slot].store(*mods, Ordering::Relaxed);
        CATEGORY_VK[slot].store(*vk, Ordering::Relaxed);
    }
    if let Ok(mut names) = CATEGORY_NAMES.write() {
        *names = usable.iter().map(|(name, _, _)| (*name).clone()).collect();
    }
    CATEGORY_COUNT.store(usable.len() as u8, Ordering::Relaxed);
}

fn modifier_bits(hotkey: &Hotkey) -> u8 {
    let mut bits = 0;
    if hotkey.ctrl {
        bits |= MOD_CTRL;
    }
    if hotkey.alt {
        bits |= MOD_ALT;
    }
    if hotkey.shift {
        bits |= MOD_SHIFT;
    }
    if hotkey.win {
        bits |= MOD_WIN;
    }
    bits
}

/// Wandelt `KeyboardEvent.code` in einen Windows-Tastencode; nur Buchstaben, Ziffern, F1–F12, Leertaste.
fn virtual_key(code: &str) -> Option<u32> {
    if code == "Space" {
        return Some(0x20);
    }
    if let Some(letter) = code.strip_prefix("Key") {
        return single_char(letter)
            .filter(char::is_ascii_uppercase)
            .map(u32::from);
    }
    if let Some(digit) = code.strip_prefix("Digit") {
        return single_char(digit)
            .filter(char::is_ascii_digit)
            .map(u32::from);
    }
    if let Some(number) = code.strip_prefix('F') {
        return number
            .parse::<u32>()
            .ok()
            .filter(|n| (1..=12).contains(n))
            .map(|n| 0x6F + n);
    }
    None
}

/// Wandelt den Namen einer Maustaste aus den Einstellungen in ihre Kennung; 0 heißt: keine Maustaste.
pub(super) fn mouse_button(key: &str) -> u8 {
    match key {
        "MouseLeft" => HOTKEY_MOUSE_LEFT,
        "MouseRight" => HOTKEY_MOUSE_RIGHT,
        "MouseMiddle" => HOTKEY_MOUSE_MIDDLE,
        "MouseX1" => HOTKEY_MOUSE_X1,
        "MouseX2" => HOTKEY_MOUSE_X2,
        _ => 0,
    }
}

fn single_char(text: &str) -> Option<char> {
    let mut chars = text.chars();
    let first = chars.next()?;
    chars.next().is_none().then_some(first)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn with(trigger: Trigger, native: &str) -> Settings {
        Settings {
            trigger,
            native_trigger: native.into(),
            ..Settings::default()
        }
    }

    #[test]
    fn second_trigger_works_when_it_differs_from_the_first() {
        assert_eq!(
            native_kind(&with(Trigger::RightClick, "middleButton")),
            NATIVE_MIDDLE
        );
        assert_eq!(
            native_kind(&with(Trigger::RightClick, "xButton2")),
            NATIVE_X2
        );
    }

    #[test]
    fn second_trigger_is_off_when_it_equals_the_first() {
        assert_eq!(
            native_kind(&with(Trigger::MiddleButton, "middleButton")),
            NATIVE_OFF
        );
        assert_eq!(
            native_kind(&with(Trigger::XButton1, "xButton1")),
            NATIVE_OFF
        );
    }

    #[test]
    fn second_hotkey_needs_a_modifier_and_must_differ() {
        let mut settings = with(Trigger::RightClick, "hotkey");
        assert_eq!(native_kind(&settings), NATIVE_HOTKEY);
        settings.native_hotkey.ctrl = false;
        settings.native_hotkey.shift = false;
        assert_eq!(native_kind(&settings), NATIVE_OFF);
        let mut same = with(Trigger::Hotkey, "hotkey");
        same.hotkey = same.native_hotkey.clone();
        assert_eq!(native_kind(&same), NATIVE_OFF);
    }

    #[test]
    fn second_mouse_combination_needs_a_modifier_and_a_mouse_button() {
        let mut settings = with(Trigger::RightClick, "hotkeyMouse");
        assert_eq!(native_kind(&settings), NATIVE_HOTKEY_MOUSE);
        settings.native_mouse_hotkey.key = "Space".into();
        assert_eq!(native_kind(&settings), NATIVE_OFF);
        let mut bare = with(Trigger::RightClick, "hotkeyMouse");
        bare.native_mouse_hotkey.ctrl = false;
        assert_eq!(native_kind(&bare), NATIVE_OFF);
        let mut same = with(Trigger::Hotkey, "hotkeyMouse");
        same.hotkey = same.native_mouse_hotkey.clone();
        assert_eq!(native_kind(&same), NATIVE_OFF);
    }
}
