//! Einmalige Übernahme von früheren Namen: die Verknüpfungen auf dem Desktop und der
//! Autostart-Eintrag.

use tauri::AppHandle;
use tauri_plugin_autostart::ManagerExt;
use winreg::{
    RegKey,
    enums::{HKEY_CURRENT_USER, KEY_READ, KEY_WRITE},
};

use crate::{names, shortcuts};

const RUN_KEY: &str = r"Software\Microsoft\Windows\CurrentVersion\Run";
/// Hier merkt sich Windows, was im Task-Manager unter „Autostart“ ausgeschaltet ist.
const APPROVED_KEY: &str =
    r"Software\Microsoft\Windows\CurrentVersion\Explorer\StartupApproved\Run";
const OLD_AUTOSTART_NAME: &str = "tortenmenue";

/// Verknüpfungen und Autostart tragen den Namen, der zur Sprache passt.
pub fn migrate_windows_names(app: &AppHandle) {
    shortcuts::rename_old(app);
    rename_autostart(app);
}

fn rename_autostart(app: &AppHandle) {
    let Ok(run) =
        RegKey::predef(HKEY_CURRENT_USER).open_subkey_with_flags(RUN_KEY, KEY_READ | KEY_WRITE)
    else {
        return;
    };
    let earlier = names::EARLIER_NAMES.map(|(_, name)| name);
    for old in earlier.into_iter().chain([OLD_AUTOSTART_NAME]) {
        if run.get_raw_value(old).is_err() {
            continue;
        }
        // Erst den neuen Eintrag anlegen, dann den alten entfernen: So geht der Autostart nie
        // verloren. Ein ausgeschalteter bleibt aus.
        if is_switched_off(old) || app.autolaunch().enable().is_ok() {
            let _ = run.delete_value(old);
        }
    }
}

/// Ein ungerades erstes Byte heißt: ausgeschaltet.
fn is_switched_off(name: &str) -> bool {
    RegKey::predef(HKEY_CURRENT_USER)
        .open_subkey_with_flags(APPROVED_KEY, KEY_READ)
        .and_then(|approved| approved.get_raw_value(name))
        .is_ok_and(|value| value.bytes.first().is_some_and(|state| state % 2 == 1))
}
