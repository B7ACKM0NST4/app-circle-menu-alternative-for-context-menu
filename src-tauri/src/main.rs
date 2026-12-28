// Nie ein Konsolenfenster, auch nicht für einen Augenblick: Ein kurz aufblitzendes schwarzes Fenster
// wirkt verdächtig. Darum ist das Programm auch in der Entwicklungsversion eine Fensteranwendung.
#![windows_subsystem = "windows"]

/// Aus einem Terminal gestartet (`pnpm tauri dev`), hängt sich die Entwicklungsversion an dessen
/// Konsole, damit die Ausgabe dort weiter sichtbar ist. Ohne Terminal (Doppelklick, Verknüpfung)
/// schlägt das fehl und es entsteht nichts.
#[cfg(all(windows, debug_assertions))]
fn attach_parent_console() {
    use windows::Win32::System::Console::{ATTACH_PARENT_PROCESS, AttachConsole};

    // SAFETY: Ohne weitere Voraussetzungen; ein Fehlschlag heißt nur „kein Terminal da“.
    let _ = unsafe { AttachConsole(ATTACH_PARENT_PROCESS) };
}

fn main() {
    #[cfg(all(windows, debug_assertions))]
    attach_parent_console();
    circle_menu_lib::run()
}
