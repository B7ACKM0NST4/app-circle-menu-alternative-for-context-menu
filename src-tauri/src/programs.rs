//! Programme, die Windows kennt: eingetragene Programme aus der Registrierung und laufende Fenster.
//! Daraus wählt man im Einstellungsfenster, wo die Torte arbeiten soll.

use windows::{
    Win32::{
        Foundation::ERROR_SUCCESS,
        System::Registry::{
            HKEY, HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, KEY_READ, RegCloseKey, RegEnumKeyExW,
            RegOpenKeyExW,
        },
    },
    core::{PWSTR, w},
};

use crate::foreground;

// Programme ohne eigene Oberfläche oder mit eigenem Verhalten, die man nicht auswählen soll.
const HIDDEN: &[&str] = &[
    "explorer.exe",
    // Das eigene Programm, installiert und portabel.
    "circle-menu-alternative-for-context-menu.exe",
    "circle menu.exe",
];

/// Dateinamen (klein) aller bekannten Programme: Registrierung plus gerade offene Fenster.
pub fn known_programs() -> Vec<String> {
    let mut names = installed_executables();
    names.extend(foreground::visible_program_names());
    names.retain(|name| !HIDDEN.contains(&name.as_str()));
    names.sort();
    names.dedup();
    names
}

/// Windows trägt Programme unter „App Paths“ ein, damit man sie per Name starten kann.
fn installed_executables() -> Vec<String> {
    let mut names = Vec::new();
    for root in [HKEY_LOCAL_MACHINE, HKEY_CURRENT_USER] {
        names.extend(app_paths(root));
    }
    names
}

fn app_paths(root: HKEY) -> Vec<String> {
    let mut names = Vec::new();
    let mut key = HKEY::default();
    // SAFETY: `key` ist ein gültiger Zeiger; der Schlüssel wird unten wieder geschlossen.
    let opened = unsafe {
        RegOpenKeyExW(
            root,
            w!(r"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths"),
            None,
            KEY_READ,
            &mut key,
        )
    };
    if opened != ERROR_SUCCESS {
        return names;
    }
    for index in 0.. {
        let mut buffer = [0u16; 260];
        let mut length = buffer.len() as u32;
        // SAFETY: Der Puffer ist gültig, `length` gibt seine Größe an.
        let result = unsafe {
            RegEnumKeyExW(
                key,
                index,
                Some(PWSTR(buffer.as_mut_ptr())),
                &mut length,
                None,
                None,
                None,
                None,
            )
        };
        if result != ERROR_SUCCESS {
            break;
        }
        let name = String::from_utf16_lossy(&buffer[..length as usize]).to_lowercase();
        if name.ends_with(".exe") {
            names.push(name);
        }
    }
    // SAFETY: Der Schlüssel wurde oben geöffnet.
    let _ = unsafe { RegCloseKey(key) };
    names
}
