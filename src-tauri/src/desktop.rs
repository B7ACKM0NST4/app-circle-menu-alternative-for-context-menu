//! Angaben zum Windows-Desktop, die das Einstellungsfenster zur Orientierung zeigt.

use std::ffi::c_void;

use windows::{
    Win32::System::Registry::{HKEY_CURRENT_USER, RRF_RT_REG_DWORD, RegGetValueW},
    core::w,
};

// Windows nimmt „Mittlere Symbole“ an, solange der Wert in der Registrierung fehlt.
const DEFAULT_ICON_SIZE: u32 = 48;
// Schutz vor Unsinn in der Registrierung; Windows selbst kennt 16 bis 256.
const ICON_SIZE_RANGE: std::ops::RangeInclusive<u32> = 16..=256;

/// Kantenlänge der Desktop-Symbole in Pixeln, so wie Windows sie gerade zeigt.
#[tauri::command]
pub fn desktop_icon_size() -> u32 {
    let mut size = 0_u32;
    let mut length = size_of::<u32>() as u32;
    // SAFETY: `size` und `length` sind gültige Zeiger für die Dauer des Aufrufs; `length` gibt die
    // Größe des Puffers in Bytes an.
    let result = unsafe {
        RegGetValueW(
            HKEY_CURRENT_USER,
            w!(r"Software\Microsoft\Windows\Shell\Bags\1\Desktop"),
            w!("IconSize"),
            RRF_RT_REG_DWORD,
            None,
            Some(std::ptr::from_mut(&mut size).cast::<c_void>()),
            Some(&mut length),
        )
    };
    if result.is_ok() && ICON_SIZE_RANGE.contains(&size) {
        size
    } else {
        DEFAULT_ICON_SIZE
    }
}
