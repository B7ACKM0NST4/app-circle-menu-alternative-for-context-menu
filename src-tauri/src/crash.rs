//! Fehlercodes und Fehlerfenster bei unerwarteten Fehlern (Panics).
//!
//! Ein Panic schreibt Code, Ort und Meldung in `crash.log` im Konfigurationsordner und zeigt ein
//! normales Windows-Fenster mit dem Fehlercode. Der Code ist aus Datei und Zeile abgeleitet und
//! bleibt für dieselbe Stelle gleich, damit man ihn nachschlagen kann. Das Fenster erscheint auf
//! einem eigenen Thread, damit weder der Maus-Hook noch der Verarbeitungs-Thread darauf warten.

use std::{
    fs::OpenOptions,
    io::Write,
    panic::{self, AssertUnwindSafe, PanicHookInfo},
    path::PathBuf,
    sync::{
        OnceLock,
        atomic::{AtomicBool, Ordering},
    },
    thread,
    time::{SystemTime, UNIX_EPOCH},
};

use tauri::AppHandle;
#[cfg(windows)]
use windows::{
    Win32::UI::WindowsAndMessaging::{MB_ICONERROR, MB_OK, MB_TOPMOST, MessageBoxW},
    core::{HSTRING, PCWSTR},
};

use crate::names;

static LOG_PATH: OnceLock<PathBuf> = OnceLock::new();
// Pro Zeitpunkt nur ein Fenster, damit eine Fehlerfolge den Bildschirm nicht zupflastert.
static DIALOG_OPEN: AtomicBool = AtomicBool::new(false);

/// Meldet Panics mit Fehlercode; einmal beim Start aufrufen.
pub fn install(app: &AppHandle) {
    if let Some(dir) = crate::data_dir::data_dir(app) {
        let _ = LOG_PATH.set(dir.join("crash.log"));
    }
    panic::set_hook(Box::new(report));
}

/// Führt `work` aus und fängt einen Panic ab, damit er den Aufrufer nicht beendet. Der Panic ist
/// dann schon gemeldet; `None` heißt, dass `work` abgebrochen wurde.
pub fn guarded<T>(work: impl FnOnce() -> T) -> Option<T> {
    panic::catch_unwind(AssertUnwindSafe(work)).ok()
}

/// Löst absichtlich einen Fehler aus, damit man das Fehlerfenster ansehen kann (Reiter „Dev“).
/// Der Fehler passiert in einem eigenen Thread, das Programm läuft danach normal weiter.
#[tauri::command]
pub fn crash_test() {
    std::thread::spawn(|| {
        panic!("Absichtlicher Test über den Reiter Dev");
    });
}

/// Fehlercode aus Datei und Zeile, zum Beispiel `TM-3F2A`.
fn code_for(location: &str) -> String {
    // FNV-1a: einfach, ohne Zusatzpaket und für gleiche Eingaben immer gleich.
    let hash = location.bytes().fold(0x811C_9DC5_u32, |hash, byte| {
        (hash ^ u32::from(byte)).wrapping_mul(0x0100_0193)
    });
    format!("TM-{:04X}", hash & 0xFFFF)
}

fn message_of(info: &PanicHookInfo<'_>) -> String {
    let payload = info.payload();
    payload
        .downcast_ref::<&str>()
        .map(|text| (*text).to_string())
        .or_else(|| payload.downcast_ref::<String>().cloned())
        .unwrap_or_else(|| "unbekannter Fehler".into())
}

fn report(info: &PanicHookInfo<'_>) {
    let location = info
        .location()
        .map(|place| format!("{}:{}", place.file(), place.line()))
        .unwrap_or_else(|| "unbekannt".into());
    let code = code_for(&location);
    let message = message_of(info);
    write_log(&code, &location, &message);
    // Damit auch Fehler vor `install` und alles Weitere an einer Stelle stehen: in `start.log`.
    #[cfg(target_os = "linux")]
    crate::launcher::note(&format!("Fehler {code} {location}: {message}"));
    let name = names::APP_NAME;
    let text = if names::is_german() {
        format!(
            "{name} hat einen Fehler gemeldet.\n\nFehlercode: {code}\n{message}\n\n\
             Details stehen in crash.log im Konfigurationsordner des Programms."
        )
    } else {
        format!(
            "{name} reported an error.\n\nError code: {code}\n{message}\n\n\
             Details are in crash.log in the program's configuration folder."
        )
    };
    // Auf dem Hauptthread muss das Fenster gleich erscheinen, sonst endet das Programm davor.
    if thread::current().name() == Some("main") {
        show(&text);
    } else {
        thread::spawn(move || show(&text));
    }
}

fn write_log(code: &str, location: &str, message: &str) {
    let Some(path) = LOG_PATH.get() else {
        return;
    };
    if let Some(folder) = path.parent() {
        let _ = std::fs::create_dir_all(folder);
    }
    let seconds = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|time| time.as_secs())
        .unwrap_or_default();
    if let Ok(mut file) = OpenOptions::new().create(true).append(true).open(path) {
        let _ = writeln!(file, "[{seconds}] {code} {location}: {message}");
    }
}

#[cfg(windows)]
fn show(text: &str) {
    if DIALOG_OPEN.swap(true, Ordering::Relaxed) {
        return;
    }
    let body = HSTRING::from(text);
    let title = HSTRING::from(format!(
        "{} – {}",
        names::APP_NAME,
        names::tr("Fehler", "Error")
    ));
    // SAFETY: Beide Texte leben bis nach dem Aufruf; der Aufruf kehrt erst nach dem Schließen zurück.
    unsafe {
        MessageBoxW(
            None,
            PCWSTR(body.as_ptr()),
            PCWSTR(title.as_ptr()),
            MB_OK | MB_ICONERROR | MB_TOPMOST,
        );
    }
    DIALOG_OPEN.store(false, Ordering::Relaxed);
}

/// Zeigt den Fehler über `zenity` oder unter KDE `kdialog`: GTK selbst darf nur der Hauptthread benutzen.
#[cfg(target_os = "linux")]
fn show(text: &str) {
    if DIALOG_OPEN.swap(true, Ordering::Relaxed) {
        return;
    }
    let title = format!("{} – {}", names::APP_NAME, names::tr("Fehler", "Error"));
    let shown = std::process::Command::new("zenity")
        .args(["--error", "--no-markup", "--title", &title, "--text", text])
        .status()
        .or_else(|_| {
            std::process::Command::new("kdialog")
                .args(["--title", &title, "--error", text])
                .status()
        });
    if shown.is_err() {
        // Ohne beide bleibt die Meldung wenigstens im Terminal sichtbar.
        let _ = writeln!(std::io::stderr(), "{title}\n{text}");
    }
    DIALOG_OPEN.store(false, Ordering::Relaxed);
}

#[cfg(test)]
mod tests {
    use super::code_for;

    #[test]
    fn same_place_gives_same_code() {
        assert_eq!(code_for("src/hook.rs:10"), code_for("src/hook.rs:10"));
    }

    #[test]
    fn code_has_expected_shape() {
        let code = code_for("src/hook.rs:10");
        assert!(code.starts_with("TM-"));
        assert_eq!(code.len(), 7);
    }
}
