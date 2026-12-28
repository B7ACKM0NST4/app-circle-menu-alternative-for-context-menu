//! „Neu“ → Textdokument: legt die Datei im Ordner an, über dem die Torte geöffnet wurde (Desktop oder
//! Explorer), und markiert sie zum Umbenennen, wie es Windows selbst tut.

use crate::names;
use std::{
    fs::OpenOptions,
    io::{self, ErrorKind},
    path::{Path, PathBuf},
};

use windows::{
    Win32::{
        Foundation::HWND,
        System::{
            Com::{CoTaskMemFree, IServiceProvider},
            Variant::VARIANT,
        },
        UI::{
            Shell::{
                FOLDERID_Desktop, IShellBrowser, IShellWindows, IWebBrowser2, KF_FLAG_DEFAULT,
                SHGetKnownFolderPath, SID_STopLevelBrowser, ShellWindows,
            },
            WindowsAndMessaging::IsWindowVisible,
        },
    },
    core::Interface,
};

use crate::{
    foreground::{self, Context},
    newtypes,
};

// Mehr gleichnamige Dateien als das gibt es nicht; dann ist etwas faul, und wir brechen ab.
const MAX_COPIES: u32 = 999;

/// Legt ein leeres Textdokument im Ordner des Fensters an und gibt den Dateinamen zurück.
/// COM muss auf diesem Thread schon gestartet sein.
pub fn create_text_document(window: HWND) -> Result<String, String> {
    let folder = folder_of(window).ok_or(names::tr(
        "Kein Ordner unter der Maus",
        "No folder under the mouse",
    ))?;
    let base = names::tr("Neues Textdokument", "New Text Document");
    let path = create_unique(&folder, base, "txt").map_err(|e| e.to_string())?;
    path.file_name()
        .and_then(|name| name.to_str())
        .map(str::to_owned)
        .ok_or_else(|| names::tr("Dateiname nicht lesbar", "File name not readable").to_owned())
}

/// Legt eine neue Datei des Typs an, den Windows unter „Neu“ führt (z. B. „.docx“), und gibt ihren
/// Namen zurück. Die Vorlage wird kopiert; eine vorhandene Datei wird nie überschrieben.
pub fn create_of_type(window: HWND, extension: &str) -> Result<String, String> {
    let template = newtypes::template(extension).ok_or(names::tr(
        "Dieser Typ steht nicht unter „Neu“",
        "This type is not listed under “New”",
    ))?;
    let folder = folder_of(window).ok_or(names::tr(
        "Kein Ordner unter der Maus",
        "No folder under the mouse",
    ))?;
    let base = format!("{} {extension}", names::tr("Neue Datei", "New file"));
    let path = create_unique(&folder, &base, extension.trim_start_matches('.'))
        .map_err(|e| e.to_string())?;
    if let newtypes::Template::File(source) = template {
        std::fs::copy(&source, &path).map_err(|e| e.to_string())?;
    }
    path.file_name()
        .and_then(|name| name.to_str())
        .map(str::to_owned)
        .ok_or_else(|| names::tr("Dateiname nicht lesbar", "File name not readable").to_owned())
}

/// Der Ordner, den das Fenster zeigt: der Desktop oder der Ordner des Explorer-Fensters.
fn folder_of(window: HWND) -> Option<PathBuf> {
    match foreground::classify(window) {
        Context::Desktop => desktop_folder(),
        Context::Explorer => explorer_folder(window),
        Context::Other => None,
    }
}

/// Der echte Desktop-Ordner; er kann durch OneDrive an einem anderen Ort liegen.
fn desktop_folder() -> Option<PathBuf> {
    // SAFETY: Der Rückgabepuffer gehört uns und wird nach dem Kopieren mit `CoTaskMemFree` frei gegeben.
    unsafe {
        let text = SHGetKnownFolderPath(&FOLDERID_Desktop, KF_FLAG_DEFAULT, None).ok()?;
        let path = text.to_string().ok().map(PathBuf::from);
        CoTaskMemFree(Some(text.as_ptr().cast()));
        path
    }
}

/// Fragt Windows nach allen offenen Explorer-Fenstern und nimmt den aktiven Tab des gesuchten Fensters.
fn explorer_folder(window: HWND) -> Option<PathBuf> {
    // SAFETY: Standard-COM-Aufrufe auf einem Thread mit gestartetem COM.
    unsafe {
        let windows: IShellWindows = windows::Win32::System::Com::CoCreateInstance(
            &ShellWindows,
            None,
            windows::Win32::System::Com::CLSCTX_ALL,
        )
        .ok()?;
        let count = windows.Count().ok()?;
        for index in 0..count {
            let Ok(item) = windows.Item(&VARIANT::from(index)) else {
                continue;
            };
            let Ok(browser) = item.cast::<IWebBrowser2>() else {
                continue;
            };
            // Ein einzelnes kaputtes Fenster in der Liste soll die Suche nicht abbrechen.
            let Ok(handle) = browser.HWND() else {
                continue;
            };
            if handle.0 != window.0 as isize || !is_active_tab(&browser) {
                continue;
            }
            let url = String::from_utf16_lossy(&browser.LocationURL().ok()?);
            return path_from_file_url(&url);
        }
    }
    None
}

/// Im Explorer mit Tabs teilen sich alle Tabs ein Fenster; nur der aktive hat ein sichtbares Tab-Fenster.
unsafe fn is_active_tab(browser: &IWebBrowser2) -> bool {
    // SAFETY: Reine Abfragen auf einem gültigen COM-Objekt. Lässt sich das Tab-Fenster nicht
    // ermitteln, gilt der Eintrag als aktiv, damit ein Explorer ohne Tabs sicher funktioniert.
    unsafe {
        let Ok(provider) = browser.cast::<IServiceProvider>() else {
            return true;
        };
        let Ok(shell_browser) = provider.QueryService::<IShellBrowser>(&SID_STopLevelBrowser)
        else {
            return true;
        };
        shell_browser
            .GetWindow()
            .map_or(true, |tab| IsWindowVisible(tab).as_bool())
    }
}

/// „file:///C:/Ordner%20Name“ wird „C:\Ordner Name“; Netzfreigaben „file://Server/Freigabe“ werden
/// „\\Server\Freigabe“. Alles andere (z. B. „Dieser PC“) ist kein Ordner, in den man schreibt.
fn path_from_file_url(url: &str) -> Option<PathBuf> {
    let rest = url.strip_prefix("file://")?;
    let decoded = percent_decode(rest)?;
    let path = match decoded.strip_prefix('/') {
        Some(local) => local.replace('/', "\\"),
        None => format!("\\\\{}", decoded.replace('/', "\\")),
    };
    Some(PathBuf::from(path))
}

fn percent_decode(text: &str) -> Option<String> {
    let bytes = text.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut index = 0;
    while index < bytes.len() {
        if bytes[index] == b'%' {
            let hex = text.get(index + 1..index + 3)?;
            out.push(u8::from_str_radix(hex, 16).ok()?);
            index += 3;
        } else {
            out.push(bytes[index]);
            index += 1;
        }
    }
    String::from_utf8(out).ok()
}

/// Legt die Datei mit „create_new“ an: Eine vorhandene Datei wird nie überschrieben, auch nicht
/// bei zwei gleichzeitigen Aufrufen.
fn create_unique(dir: &Path, base: &str, extension: &str) -> io::Result<PathBuf> {
    for copy in 1..=MAX_COPIES {
        let name = if copy == 1 {
            format!("{base}.{extension}")
        } else {
            format!("{base} ({copy}).{extension}")
        };
        let path = dir.join(name);
        match OpenOptions::new().write(true).create_new(true).open(&path) {
            Ok(_) => return Ok(path),
            Err(error) if error.kind() == ErrorKind::AlreadyExists => {}
            Err(error) => return Err(error),
        }
    }
    Err(io::Error::new(
        ErrorKind::AlreadyExists,
        "zu viele gleichnamige Dateien",
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn local_url_becomes_windows_path() {
        assert_eq!(
            path_from_file_url("file:///C:/Users/Name/Neuer%20Ordner"),
            Some(PathBuf::from(r"C:\Users\Name\Neuer Ordner"))
        );
    }

    #[test]
    fn network_url_becomes_unc_path() {
        assert_eq!(
            path_from_file_url("file://Server/Freigabe/Ordner"),
            Some(PathBuf::from(r"\\Server\Freigabe\Ordner"))
        );
    }

    #[test]
    fn non_file_locations_are_rejected() {
        assert_eq!(
            path_from_file_url("::{20D04FE0-3AEA-1069-A2D8-08002B30309D}"),
            None
        );
    }

    #[test]
    fn umlauts_survive_percent_decoding() {
        assert_eq!(percent_decode("K%C3%BCche").as_deref(), Some("Küche"));
        assert_eq!(percent_decode("kaputt%zz"), None);
    }

    #[test]
    fn existing_files_are_never_overwritten() {
        let dir =
            std::env::temp_dir().join("circle-menu-alternative-for-context-menu-newfile-test");
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).expect("Testordner");
        let first = create_unique(&dir, "Neu", "txt").expect("erste Datei");
        std::fs::write(&first, "wichtig").expect("schreiben");
        let second = create_unique(&dir, "Neu", "txt").expect("zweite Datei");
        assert_ne!(first, second);
        assert_eq!(std::fs::read_to_string(&first).expect("lesen"), "wichtig");
        let _ = std::fs::remove_dir_all(&dir);
    }
}
