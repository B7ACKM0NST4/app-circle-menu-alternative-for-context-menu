//! Die kurzlebige PowerShell für das, was Windows am einfachsten über Skriptobjekte anbietet.

use std::{os::windows::process::CommandExt, path::PathBuf, process::Command};

// Kein sichtbares Konsolenfenster für den kurzen Hilfsprozess.
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// Immer die von Windows selbst: Nur mit dem Namen suchte Windows zuerst im Ordner des Programms,
/// und dort könnte jemand eine fremde „powershell.exe“ abgelegt haben.
fn program() -> PathBuf {
    let windows = std::env::var_os("SystemRoot").unwrap_or_else(|| r"C:\Windows".into());
    PathBuf::from(windows).join(r"System32\WindowsPowerShell\v1.0\powershell.exe")
}

/// Führt `script` ohne Profil und ohne Rückfragen aus. Werte gehen als Umgebungsvariablen hinein.
pub fn command(script: &str) -> Command {
    let mut command = Command::new(program());
    command
        .args(["-NoProfile", "-NonInteractive", "-Command", script])
        .creation_flags(CREATE_NO_WINDOW);
    command
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_program_exists_under_system32() {
        assert!(program().is_file());
    }
}
