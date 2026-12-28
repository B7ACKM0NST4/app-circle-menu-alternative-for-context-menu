//! Auslöser unter KDE mit Wayland. Ein kleines Skript im Fenstermanager KWin meldet die eingestellten
//! Tastenkombinationen an und schickt bei jedem Druck, wo die Maus steht und welches Fenster dort
//! liegt. KWin lädt es über D-Bus, dafür braucht es keine Adminrechte.
//!
//! KWin nimmt die Kombination überall an sich, auch in Programmen, in denen der Kreis nicht aufgeht.

use std::{
    env, fs,
    path::PathBuf,
    sync::{Mutex, PoisonError, mpsc::Sender},
};

use serde::Deserialize;
use zbus::blocking::{Connection, connection::Builder};

use crate::settings::Hotkey;

const SERVICE: &str = "org.circlemenu.Trigger";
const PATH: &str = "/org/circlemenu/Trigger";
const SCRIPT_NAME: &str = "circle-menu-alternative-for-context-menu";
const ACTIVATE_NAME: &str = "circle-menu-alternative-for-context-menu-activate";
const KWIN: &str = "org.kde.KWin";
const SCRIPT: &str = include_str!("kwin-script.js");

/// Was KWin beim Drücken meldet. Alle Positionen in logischen Pixeln.
#[derive(Deserialize, Clone, Debug, Default)]
pub struct Report {
    /// Platz der Kombination in der übergebenen Liste.
    pub shortcut: usize,
    pub x: i32,
    pub y: i32,
    pub window: Window,
    /// Hat die Erweiterung schon markiert, was dort liegt? Ein zweiter Klick würde es öffnen.
    #[serde(default)]
    pub selected: bool,
}

#[derive(Deserialize, Clone, Debug, Default)]
#[serde(rename_all = "camelCase")]
pub struct Window {
    /// Kennung in KWin; leer, wenn unter der Maus kein Fenster liegt.
    pub id: String,
    /// Klein geschrieben, z. B. „org.kde.dolphin“.
    pub class: String,
    pub process_id: u32,
    pub title: String,
    pub is_desktop: bool,
    /// Linke obere Ecke des Inhalts, ohne Titelleiste.
    pub left: i32,
    pub top: i32,
}

pub struct Shortcut {
    /// Fester Name je Aufgabe, damit in den KDE-Einstellungen keine alten Einträge liegen bleiben.
    pub id: String,
    pub title: String,
    pub hotkey: Hotkey,
}

static BUS: Mutex<Option<Connection>> = Mutex::new(None);
static ACTIVE_WINDOW: Mutex<String> = Mutex::new(String::new());

struct Receiver {
    reports: Mutex<Sender<Report>>,
}

#[zbus::interface(name = "org.circlemenu.Trigger")]
impl Receiver {
    /// Ein einziger Text, denn KWin übergibt höchstens neun Werte.
    fn pressed(&self, report: &str) {
        if let Ok(report) = serde_json::from_str(report) {
            let reports = self.reports.lock().unwrap_or_else(PoisonError::into_inner);
            let _ = reports.send(report);
        }
    }

    fn activated(&self, id: String) {
        *ACTIVE_WINDOW.lock().unwrap_or_else(PoisonError::into_inner) = id;
    }
}

/// Bietet den Dienst an, bei dem sich das Skript meldet.
pub fn listen(reports: Sender<Report>) -> zbus::Result<()> {
    let receiver = Receiver {
        reports: Mutex::new(reports),
    };
    let bus = Builder::session()?
        .serve_at(PATH, receiver)?
        .name(SERVICE)?
        .build()?;
    *BUS.lock().unwrap_or_else(PoisonError::into_inner) = Some(bus);
    Ok(())
}

pub fn bus() -> Option<Connection> {
    BUS.lock().unwrap_or_else(PoisonError::into_inner).clone()
}

pub fn active_window() -> String {
    ACTIVE_WINDOW
        .lock()
        .unwrap_or_else(PoisonError::into_inner)
        .clone()
}

/// Meldet die Kombinationen neu an. `programs` sind die Namen, deren Fenster das Skript beim Drücken
/// nach vorn holt.
pub fn register(shortcuts: &[Shortcut], programs: &[String]) -> zbus::Result<()> {
    let Some(bus) = bus() else {
        return Ok(());
    };
    unload(&bus, SCRIPT_NAME)?;
    for shortcut in shortcuts {
        // KDE merkt sich die erste Taste eines Namens. Ohne Abmelden bliebe es bei der alten.
        forget(&bus, &shortcut.id);
        // Vor der Umbenennung des Programms hieß die Kombination so und wäre jetzt doppelt belegt.
        forget(
            &bus,
            &shortcut.id.replacen("CircleMenu", "QuickSelectMenu", 1),
        );
    }
    load(&bus, SCRIPT_NAME, &script(shortcuts, programs))
}

fn forget(bus: &Connection, id: &str) {
    let _ = bus.call_method(
        Some("org.kde.kglobalaccel"),
        "/kglobalaccel",
        Some("org.kde.KGlobalAccel"),
        "unregister",
        &("kwin", id),
    );
}

/// Holt das Fenster nach vorn. Nach dem Schließen des Kreises wählt KWin sonst manchmal ein
/// anderes Fenster.
pub fn activate(window: &Window) -> zbus::Result<()> {
    let Some(bus) = bus() else {
        return Ok(());
    };
    let id = serde_json::to_string(&window.id).unwrap_or_default();
    let text = format!(
        "const window = workspace.stackingOrder.find((other) => String(other.internalId) === {id});\n\
         if (window) workspace.activeWindow = window;\n"
    );
    load(&bus, ACTIVATE_NAME, &text)?;
    unload(&bus, ACTIVATE_NAME)
}

fn load(bus: &Connection, name: &str, text: &str) -> zbus::Result<()> {
    let Some(file) = write_script(name, text) else {
        return Ok(());
    };
    let number: i32 = scripting(bus, "loadScript", &(file.as_str(), name))?
        .body()
        .deserialize()?;
    bus.call_method(
        Some(KWIN),
        format!("/Scripting/Script{number}").as_str(),
        Some("org.kde.kwin.Script"),
        "run",
        &(),
    )?;
    Ok(())
}

/// Gibt die Kombinationen wieder frei. Ohne das Programm würde KWin sie sonst weiter verschlucken.
pub fn stop() {
    if let Some(bus) = bus() {
        let _ = unload(&bus, SCRIPT_NAME);
    }
}

fn unload(bus: &Connection, name: &str) -> zbus::Result<()> {
    scripting(bus, "unloadScript", &(name,)).map(|_| ())
}

fn scripting(
    bus: &Connection,
    method: &str,
    body: &(impl serde::Serialize + zbus::zvariant::DynamicType),
) -> zbus::Result<zbus::Message> {
    let interface = Some("org.kde.kwin.Scripting");
    bus.call_method(Some(KWIN), "/Scripting", interface, method, body)
}

/// KWin liest das Skript aus einer Datei. Der Ordner gehört nur dem Benutzer und leert sich beim
/// Abmelden.
fn write_script(name: &str, text: &str) -> Option<String> {
    let folder = PathBuf::from(env::var_os("XDG_RUNTIME_DIR")?).join(SCRIPT_NAME);
    fs::create_dir_all(&folder).ok()?;
    let file = folder.join(format!("{name}.js"));
    fs::write(&file, text).ok()?;
    Some(file.to_str()?.to_owned())
}

fn script(shortcuts: &[Shortcut], programs: &[String]) -> String {
    let list: Vec<[String; 3]> = shortcuts
        .iter()
        .filter_map(|shortcut| {
            Some([
                shortcut.id.clone(),
                shortcut.title.clone(),
                key_sequence(&shortcut.hotkey)?,
            ])
        })
        .collect();
    // JSON ist gültiges JavaScript, auch mit Anführungszeichen in den Namen.
    let json = |value: serde_json::Result<String>| value.unwrap_or_else(|_| "[]".into());
    SCRIPT
        .replace("[/*SHORTCUTS*/]", &json(serde_json::to_string(&list)))
        .replace("[/*PROGRAMS*/]", &json(serde_json::to_string(programs)))
}

/// Die Kombination in der Schreibweise von KDE, z. B. „Ctrl+Alt+Space“. Ohne Zusatztaste ginge eine
/// gewöhnliche Taste im ganzen System verloren, und Maustasten kennt KWin hier nicht.
pub fn key_sequence(hotkey: &Hotkey) -> Option<String> {
    let mut parts: Vec<&str> = [
        (hotkey.win, "Meta"),
        (hotkey.ctrl, "Ctrl"),
        (hotkey.alt, "Alt"),
        (hotkey.shift, "Shift"),
    ]
    .into_iter()
    .filter_map(|(wanted, name)| wanted.then_some(name))
    .collect();
    let key = hotkey.key.as_str();
    let is_function_key = key
        .strip_prefix('F')
        .and_then(|number| number.parse().ok())
        .is_some_and(|number: u8| (1..=12).contains(&number));
    let key = if key == "Space" || is_function_key {
        key
    } else {
        key.strip_prefix("Key")
            .or_else(|| key.strip_prefix("Digit"))
            .filter(|rest| rest.len() == 1)?
    };
    if parts.is_empty() {
        return None;
    }
    parts.push(key);
    Some(parts.join("+"))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn hotkey(ctrl: bool, key: &str) -> Hotkey {
        Hotkey {
            ctrl,
            alt: false,
            shift: false,
            win: false,
            key: key.into(),
        }
    }

    #[test]
    fn combinations_use_the_spelling_of_kde() {
        let sequence = |key: &str| key_sequence(&hotkey(true, key));
        assert_eq!(sequence("Space").as_deref(), Some("Ctrl+Space"));
        assert_eq!(sequence("KeyY").as_deref(), Some("Ctrl+Y"));
        assert_eq!(sequence("Digit3").as_deref(), Some("Ctrl+3"));
        assert_eq!(sequence("F12").as_deref(), Some("Ctrl+F12"));
        assert_eq!(sequence("F13"), None);
        assert_eq!(sequence("MouseMiddle"), None);
        assert_eq!(key_sequence(&hotkey(false, "KeyY")), None);
    }

    #[test]
    fn reports_of_the_script_are_understood() {
        let text = r#"{"shortcut":0,"x":-5,"y":7,"window":{"id":"{a}","class":"dolphin","processId":12,
            "title":"o","isDesktop":false,"left":-10,"top":3}}"#;
        let report: Report = serde_json::from_str(text).expect("Meldung");
        assert_eq!((report.x, report.window.process_id), (-5, 12));
    }

    #[test]
    fn names_cannot_break_out_of_the_script() {
        let shortcut = Shortcut {
            id: "a".into(),
            title: "Profil „\"]; böse()“".into(),
            hotkey: hotkey(true, "KeyA"),
        };
        let text = script(&[shortcut], &["dolphin".into()]);
        assert!(text.contains(r#"[["a","Profil „\"]; böse()“","Ctrl+A"]]"#));
        assert!(text.contains(r#"["dolphin"]"#));
    }
}
