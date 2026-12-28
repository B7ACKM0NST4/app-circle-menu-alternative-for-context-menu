//! Angaben zum Desktop, die das Einstellungsfenster zur Orientierung zeigt.

// Die Desktop-Erweiterungen von GNOME speichern keine Pixelgröße, sondern nur Stufen wie „standard“.
const DEFAULT_ICON_SIZE: u32 = 64;

/// Kantenlänge der Desktop-Symbole in Pixeln.
#[tauri::command]
pub fn desktop_icon_size() -> u32 {
    DEFAULT_ICON_SIZE
}
