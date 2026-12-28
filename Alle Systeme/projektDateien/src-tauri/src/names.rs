//! Sprache und Name des Programms. Texte folgen der gewählten Sprache (ohne Wahl der von Windows).
//! Feste Windows-Namen (Verknüpfungen) richten sich immer nach Windows, sonst
//! fände das Programm seine eigenen Einträge nach einem Sprachwechsel nicht mehr.

use std::sync::atomic::{AtomicU8, Ordering};

#[cfg(windows)]
use windows::Win32::Globalization::GetUserDefaultUILanguage;

// Die unteren zehn Bits einer Sprachkennung nennen die Sprache ohne das Land.
#[cfg(windows)]
const PRIMARY_LANGUAGE_MASK: u16 = 0x3ff;
#[cfg(windows)]
const LANG_GERMAN: u16 = 0x07;

const AUTO: u8 = 0;
const GERMAN: u8 = 1;
const ENGLISH: u8 = 2;
static CHOSEN: AtomicU8 = AtomicU8::new(AUTO);

/// Übernimmt die Einstellung „Sprache“: de, en oder auto.
pub fn set_language(choice: &str) {
    let value = match choice {
        "de" => GERMAN,
        "en" => ENGLISH,
        _ => AUTO,
    };
    CHOSEN.store(value, Ordering::Relaxed);
}

/// Die Sprache, in der das Programm gerade spricht.
pub fn is_german() -> bool {
    match CHOSEN.load(Ordering::Relaxed) {
        GERMAN => true,
        ENGLISH => false,
        _ => system_is_german(),
    }
}

/// Wählt den Text in der Sprache des Programms.
pub fn tr<'a>(german: &'a str, english: &'a str) -> &'a str {
    if is_german() { german } else { english }
}

#[cfg(windows)]
pub fn system_is_german() -> bool {
    // SAFETY: Die Funktion hat keine Parameter und liest nur eine Einstellung.
    let language = unsafe { GetUserDefaultUILanguage() };
    language & PRIMARY_LANGUAGE_MASK == LANG_GERMAN
}

/// Dieselbe Reihenfolge wie bei gettext: Die erste gesetzte Variable entscheidet.
#[cfg(target_os = "linux")]
pub fn system_is_german() -> bool {
    ["LANGUAGE", "LC_ALL", "LC_MESSAGES", "LANG"]
        .iter()
        .filter_map(|name| std::env::var(name).ok())
        .find(|value| !value.is_empty())
        .is_some_and(|value| value.starts_with("de"))
}

/// Gleich in jeder Sprache.
pub const APP_NAME: &str = "Circle Menu";

/// Frühere Namen des Programms, jeweils mit: Ist es der deutsche? Damit findet es seine alten
/// Einträge und übernimmt sie.
pub const EARLIER_NAMES: [(bool, &str); 3] = [
    (true, "Schnellauswahl-Menü"),
    (false, "Quick Select Menu"),
    (true, "MenüTorte"),
];

pub fn settings_title() -> String {
    let settings = if is_german() {
        "Einstellungen"
    } else {
        "Settings"
    };
    format!("{APP_NAME} – {settings}")
}
