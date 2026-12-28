//! Färbt nur die Titelleiste des Fensters. Tauris `set_theme` würde auch `prefers-color-scheme`
//! umstellen und damit das Theme „wie Windows“ des Circle Menus verfälschen.

use windows::{
    Win32::{
        Foundation::HWND,
        Graphics::Dwm::{DWMWA_USE_IMMERSIVE_DARK_MODE, DwmSetWindowAttribute},
    },
    core::BOOL,
};

#[tauri::command]
pub fn set_title_bar(window: tauri::WebviewWindow, dark: bool) -> Result<(), String> {
    // Tauri bringt eine andere Fassung von `windows` mit; darum wird nur der Zeiger übernommen.
    let handle = HWND(window.hwnd().map_err(|e| e.to_string())?.0.cast());
    let value = BOOL::from(dark);
    // SAFETY: Handle eines eigenen Fensters; Zeiger und Größe gehören zu `value`.
    unsafe {
        DwmSetWindowAttribute(
            handle,
            DWMWA_USE_IMMERSIVE_DARK_MODE,
            (&raw const value).cast(),
            size_of::<BOOL>() as u32,
        )
    }
    .map_err(|e| e.to_string())
}
