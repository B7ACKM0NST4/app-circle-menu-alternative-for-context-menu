//! Unter Linux färbt der Fenstermanager die Titelleiste nach dem Design des Systems.

/// Die Oberfläche ruft das bei jedem Wechsel auf; hier gibt es nichts zu tun.
#[tauri::command]
pub fn set_title_bar(_dark: bool) {}
