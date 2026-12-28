//! „Neu“: legt eine Datei in dem Ordner an, über dem der Kreis geöffnet wurde.

use std::{
    collections::HashMap,
    fs::{self, OpenOptions},
    io::{self, ErrorKind},
    path::{Path, PathBuf},
};

use gtk::{gio, glib, prelude::*};
use x11rb::protocol::xproto::Window;
use zbus::{blocking::Connection, zvariant::OwnedValue};

use crate::{
    explorer,
    foreground::{self, Context},
    names, newtypes,
    x11::X11,
};

// Mehr gleichnamige Dateien als das gibt es nicht; dann ist etwas faul, und wir brechen ab.
const MAX_COPIES: u32 = 999;

/// Legt ein leeres Textdokument an und gibt seinen Dateinamen zurück.
pub fn create_text_document(x11: &X11, window: Window) -> Option<String> {
    create_text_document_in(&folder_of(x11, window)?)
}

pub fn create_text_document_in(folder: &Path) -> Option<String> {
    let base = names::tr("Neues Textdokument", "New Text Document");
    file_name(&create_unique(folder, base, "txt").ok()?)
}

/// Kopiert eine Vorlage in den Ordner; eine vorhandene Datei wird nie überschrieben.
pub fn create_from_template(x11: &X11, window: Window, template: &str) -> Option<String> {
    create_from_template_in(&folder_of(x11, window)?, template)
}

pub fn create_from_template_in(folder: &Path, template: &str) -> Option<String> {
    let source = newtypes::template(template)?;
    let base = source.file_stem()?.to_str()?;
    let extension = source.extension().and_then(|ext| ext.to_str());
    let path = create_unique(folder, base, extension.unwrap_or_default()).ok()?;
    fs::copy(&source, &path).ok()?;
    file_name(&path)
}

pub fn create_folder_in(folder: &Path) -> Option<String> {
    let base = names::tr("Neuer Ordner", "New Folder");
    let path = first_free(folder, base, "", |path| fs::create_dir(path)).ok()?;
    file_name(&path)
}

fn file_name(path: &Path) -> Option<String> {
    Some(path.file_name()?.to_str()?.to_owned())
}

pub fn desktop_folder() -> Option<PathBuf> {
    glib::user_special_dir(glib::UserDirectory::Desktop)
}

/// Der Ordner, den das Fenster zeigt.
fn folder_of(x11: &X11, window: Window) -> Option<PathBuf> {
    match foreground::classify(x11, window) {
        Context::Desktop => desktop_folder(),
        // Nautilus meldet seine Ordner nach dem Start manchmal erst nach dem ersten Ordnerwechsel.
        // Dann steht der Pfad nur in der Adresszeile.
        Context::Explorer => match reported_address(x11, window) {
            Some(address) => gio::File::for_uri(&address).path(),
            None => existing_folder(&explorer::typed_address(x11, window)?),
        },
        Context::Other => None,
    }
}

fn reported_address(x11: &X11, window: Window) -> Option<String> {
    let object = x11.text(window, x11.atoms._GTK_WINDOW_OBJECT_PATH);
    let title = x11.text(window, x11.atoms._NET_WM_NAME);
    shown_address(&open_folders()?, &object, &title)
}

/// Der Ordner aus der Adresszeile. Papierkorb, Netzwerk und Ähnliches („trash:///“) sind keine
/// Ordner, in die man hier schreiben kann.
pub fn existing_folder(address: &str) -> Option<PathBuf> {
    let path = match address.strip_prefix('~') {
        Some(rest) => glib::home_dir().join(rest.trim_start_matches('/')),
        None => PathBuf::from(address),
    };
    (path.is_absolute() && path.is_dir()).then_some(path)
}

/// Offene Fenster des Dateimanagers mit den Adressen ihrer Tabs.
fn open_folders() -> Option<HashMap<String, Vec<String>>> {
    const MANAGER: &str = "org.freedesktop.FileManager1";
    let session = Connection::session().ok()?;
    let reply = session
        .call_method(
            Some(MANAGER),
            "/org/freedesktop/FileManager1",
            Some("org.freedesktop.DBus.Properties"),
            "Get",
            &(MANAGER, "OpenWindowsWithLocations"),
        )
        .ok()?;
    let value: OwnedValue = reply.body().deserialize().ok()?;
    HashMap::try_from(value).ok()
}

/// Die Adresse des sichtbaren Tabs. Zeigt das Fenster mehrere Tabs, entscheidet der Fenstertitel. Ist
/// auch der nicht eindeutig, gibt es keine Antwort, sonst läge die Datei im falschen Ordner.
fn shown_address(
    windows: &HashMap<String, Vec<String>>,
    object: &str,
    title: &str,
) -> Option<String> {
    let tabs = windows.get(object).or_else(|| {
        // Dateimanager ohne GTK nennen ihr Fenster nicht; bei nur einem ist es trotzdem eindeutig.
        (windows.len() == 1)
            .then(|| windows.values().next())
            .flatten()
    })?;
    let mut tabs = tabs.clone();
    tabs.sort();
    tabs.dedup();
    if tabs.len() > 1 {
        tabs.retain(|address| folder_name(address).as_deref() == Some(title));
    }
    match tabs.as_slice() {
        [only] => Some(only.clone()),
        _ => None,
    }
}

fn folder_name(address: &str) -> Option<String> {
    file_name(&gio::File::for_uri(address).path()?)
}

/// Legt die Datei mit „create_new“ an: Eine vorhandene Datei wird nie überschrieben, auch nicht bei
/// zwei gleichzeitigen Aufrufen.
fn create_unique(folder: &Path, base: &str, extension: &str) -> io::Result<PathBuf> {
    first_free(folder, base, extension, |path| {
        let file = OpenOptions::new().write(true).create_new(true).open(path);
        file.map(|_| ())
    })
}

/// Probiert die Namen der Reihe nach durch, bis `create` einen annimmt.
fn first_free(
    folder: &Path,
    base: &str,
    extension: &str,
    create: impl Fn(&Path) -> io::Result<()>,
) -> io::Result<PathBuf> {
    let ending = if extension.is_empty() {
        String::new()
    } else {
        format!(".{extension}")
    };
    for copy in 1..=MAX_COPIES {
        let name = if copy == 1 {
            format!("{base}{ending}")
        } else {
            format!("{base} ({copy}){ending}")
        };
        let path = folder.join(name);
        match create(&path) {
            Ok(()) => return Ok(path),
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
    fn folder_is_only_used_when_it_is_certain() {
        let one = HashMap::from([("/w/1".to_owned(), vec!["file:///a".to_owned()])]);
        assert_eq!(
            shown_address(&one, "/w/1", "x").as_deref(),
            Some("file:///a")
        );
        assert_eq!(shown_address(&one, "", "x").as_deref(), Some("file:///a"));
        let mut two = one;
        two.insert(
            "/w/2".into(),
            vec!["file:///b".into(), "file:///mein%20c".into()],
        );
        let shown = |title| shown_address(&two, "/w/2", title);
        assert_eq!(shown("mein c").as_deref(), Some("file:///mein%20c"));
        assert_eq!(shown("Persönlicher Ordner"), None);
        assert_eq!(shown_address(&two, "", "a"), None);
    }

    #[test]
    fn existing_files_are_never_overwritten() {
        let folder =
            std::env::temp_dir().join("circle-menu-alternative-for-context-menu-newfile-test");
        let _ = fs::remove_dir_all(&folder);
        fs::create_dir_all(&folder).expect("Testordner");
        let first = create_unique(&folder, "Neu", "txt").expect("erste Datei");
        fs::write(&first, "wichtig").expect("schreiben");
        let second = create_unique(&folder, "Neu", "txt").expect("zweite Datei");
        assert_eq!(second.file_name().expect("Name"), "Neu (2).txt");
        assert_eq!(fs::read_to_string(&first).expect("lesen"), "wichtig");
        let _ = fs::remove_dir_all(&folder);
    }
}
