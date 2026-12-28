//! Übersetzt die Einstellungen in die Tasten und Maustasten, die X11 für uns abfangen soll.

use x11rb::protocol::xproto::KeyButMask;

use crate::settings::{Hotkey, Settings, Trigger};

// Nummern der Maustasten in X11; 4 bis 7 sind dort das Mausrad.
pub const LEFT_BUTTON: u8 = 1;
const MIDDLE_BUTTON: u8 = 2;
pub const RIGHT_BUTTON: u8 = 3;
const X1_BUTTON: u8 = 8;
const X2_BUTTON: u8 = 9;

const MENU_KEY: u32 = 0xFF67;
const F1_KEY: u32 = 0xFFBE;
const F10_KEY: u32 = F1_KEY + 9;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Input {
    Button(u8),
    /// Zeichen auf der Taste (Keysym). Welche Taste das ist, hängt von der Tastaturbelegung ab.
    Key(u32),
}

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Effect {
    Open,
    OpenAfterHold,
    NativeMenu,
    /// Platz der Profilkategorie in der übergebenen Liste.
    Category(usize),
}

/// Eine Taste mit genau diesen Zusatztasten. Mit anderen Zusatztasten gehört sie dem Programm
/// darunter oder dem Fenstermanager.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub struct Binding {
    pub input: Input,
    pub modifiers: u16,
    pub effect: Effect,
}

/// Alle Belegungen. Bei doppelten gilt die erste: Der Auslöser geht vor.
pub fn from_settings(settings: &Settings, categories: &[Hotkey]) -> Vec<Binding> {
    let mut bindings = Vec::new();
    let candidates = main_trigger(settings)
        .into_iter()
        .chain(native_trigger(settings))
        .chain(categories.iter().enumerate().filter_map(category));
    for binding in candidates {
        let taken = bindings.iter().any(|other: &Binding| {
            other.input == binding.input && other.modifiers == binding.modifiers
        });
        if !taken {
            bindings.push(binding);
        }
    }
    bindings
}

fn plain(input: Input, effect: Effect) -> Binding {
    Binding {
        input,
        modifiers: 0,
        effect,
    }
}

fn main_trigger(settings: &Settings) -> Vec<Binding> {
    let button = |button| vec![plain(Input::Button(button), Effect::Open)];
    match settings.trigger {
        Trigger::MiddleButton => button(MIDDLE_BUTTON),
        Trigger::XButton1 => button(X1_BUTTON),
        Trigger::XButton2 => button(X2_BUTTON),
        Trigger::RightHold => vec![plain(Input::Button(RIGHT_BUTTON), Effect::OpenAfterHold)],
        // Ersetzt auch die Tasten, die sonst das Kontextmenü öffnen.
        Trigger::RightClick => vec![
            plain(Input::Button(RIGHT_BUTTON), Effect::Open),
            plain(Input::Key(MENU_KEY), Effect::Open),
            Binding {
                input: Input::Key(F10_KEY),
                modifiers: u16::from(KeyButMask::SHIFT),
                effect: Effect::Open,
            },
        ],
        // Eine einzelne Taste ist hier erlaubt: Sie wirkt nur auf Desktop, im Dateimanager und in
        // erlaubten Programmen. Ein einzelner Klick wäre dort aber unbenutzbar.
        Trigger::Hotkey => combination(&settings.hotkey, Effect::Open)
            .filter(|binding| binding.modifiers != 0 || matches!(binding.input, Input::Key(_)))
            .into_iter()
            .collect(),
    }
}

fn native_trigger(settings: &Settings) -> Option<Binding> {
    let button = |button| Some(plain(Input::Button(button), Effect::NativeMenu));
    match settings.native_trigger.as_str() {
        "middleButton" => button(MIDDLE_BUTTON),
        "xButton1" => button(X1_BUTTON),
        "xButton2" => button(X2_BUTTON),
        "hotkey" => combination(&settings.native_hotkey, Effect::NativeMenu)
            .filter(|binding| binding.modifiers != 0 && matches!(binding.input, Input::Key(_))),
        "hotkeyMouse" => combination(&settings.native_mouse_hotkey, Effect::NativeMenu)
            .filter(|binding| binding.modifiers != 0 && matches!(binding.input, Input::Button(_))),
        _ => None,
    }
}

/// Ohne Zusatztaste ginge eine gewöhnliche Taste im ganzen System verloren.
fn category((slot, hotkey): (usize, &Hotkey)) -> Option<Binding> {
    combination(hotkey, Effect::Category(slot))
        .filter(|binding| binding.modifiers != 0 && matches!(binding.input, Input::Key(_)))
}

fn combination(hotkey: &Hotkey, effect: Effect) -> Option<Binding> {
    let input = mouse_button(&hotkey.key)
        .map(Input::Button)
        .or_else(|| keysym(&hotkey.key).map(Input::Key))?;
    Some(Binding {
        input,
        modifiers: modifier_bits(hotkey),
        effect,
    })
}

fn modifier_bits(hotkey: &Hotkey) -> u16 {
    [
        (hotkey.ctrl, KeyButMask::CONTROL),
        (hotkey.alt, KeyButMask::MOD1),
        (hotkey.shift, KeyButMask::SHIFT),
        (hotkey.win, KeyButMask::MOD4),
    ]
    .into_iter()
    .filter(|&(wanted, _)| wanted)
    .fold(0, |bits, (_, bit)| bits | u16::from(bit))
}

fn mouse_button(key: &str) -> Option<u8> {
    Some(match key {
        "MouseLeft" => LEFT_BUTTON,
        "MouseRight" => RIGHT_BUTTON,
        "MouseMiddle" => MIDDLE_BUTTON,
        "MouseX1" => X1_BUTTON,
        "MouseX2" => X2_BUTTON,
        _ => return None,
    })
}

/// Wandelt `KeyboardEvent.code` in ein Keysym; nur Buchstaben, Ziffern, F1–F12, Leertaste.
fn keysym(code: &str) -> Option<u32> {
    if code == "Space" {
        return Some(u32::from(b' '));
    }
    if let Some(letter) = code.strip_prefix("Key") {
        return single_char(letter)
            .filter(char::is_ascii_uppercase)
            .map(|letter| u32::from(letter.to_ascii_lowercase()));
    }
    if let Some(digit) = code.strip_prefix("Digit") {
        return single_char(digit)
            .filter(char::is_ascii_digit)
            .map(u32::from);
    }
    let number: u32 = code.strip_prefix('F')?.parse().ok()?;
    (1..=12)
        .contains(&number)
        .then_some(F1_KEY + number.saturating_sub(1))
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

    fn effects(settings: &Settings) -> Vec<Effect> {
        from_settings(settings, &[])
            .iter()
            .map(|binding| binding.effect)
            .collect()
    }

    #[test]
    fn replaced_right_click_also_takes_the_menu_keys() {
        let bindings = from_settings(&with(Trigger::RightClick, "none"), &[]);
        assert_eq!(bindings[0], plain(Input::Button(3), Effect::Open));
        assert_eq!(bindings[1].input, Input::Key(MENU_KEY));
        assert_eq!(bindings[2].input, Input::Key(0xFFC7));
        assert_eq!(bindings[2].modifiers, 1);
    }

    #[test]
    fn second_trigger_is_off_when_it_equals_the_first() {
        assert_eq!(
            effects(&with(Trigger::MiddleButton, "middleButton")),
            [Effect::Open]
        );
        assert_eq!(
            effects(&with(Trigger::MiddleButton, "xButton1")),
            [Effect::Open, Effect::NativeMenu]
        );
    }

    #[test]
    fn single_clicks_and_single_native_keys_are_refused() {
        let mut settings = with(Trigger::Hotkey, "hotkey");
        settings.hotkey.ctrl = false;
        settings.hotkey.alt = false;
        settings.native_hotkey.ctrl = false;
        settings.native_hotkey.shift = false;
        assert_eq!(effects(&settings), [Effect::Open]);
        settings.hotkey.key = "MouseLeft".into();
        assert!(effects(&settings).is_empty());
    }

    #[test]
    fn categories_keep_their_place_when_one_is_unusable() {
        let key = |ctrl, key: &str| Hotkey {
            ctrl,
            alt: false,
            shift: false,
            win: false,
            key: key.into(),
        };
        let categories = [key(false, "Digit1"), key(true, "Digit2")];
        let bindings = from_settings(&with(Trigger::MiddleButton, "none"), &categories);
        assert_eq!(bindings.len(), 2);
        assert_eq!(bindings[1].effect, Effect::Category(1));
    }

    #[test]
    fn keys_become_keysyms() {
        assert_eq!(keysym("KeyZ"), Some(0x7A));
        assert_eq!(keysym("Digit4"), Some(0x34));
        assert_eq!(keysym("F1"), Some(0xFFBE));
        assert_eq!(keysym("F12"), Some(0xFFC9));
        assert_eq!(keysym("F13"), None);
        assert_eq!(keysym("Enter"), None);
    }
}
