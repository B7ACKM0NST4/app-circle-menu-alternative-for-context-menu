//! Löst das Programm vom Terminal. Sonst beendet Linux es, sobald man das Terminalfenster schließt.

use std::{
    env,
    io::{self, IsTerminal},
    os::unix::process::CommandExt,
    process::{Command, Stdio},
};

use crate::shortcuts::QUIT_ARG;

/// Startet das Programm bei Bedarf noch einmal ohne Terminal. `true` heißt: Diese Kopie hier hat
/// ihre Aufgabe erfüllt und soll enden.
pub fn restarted_without_terminal() -> bool {
    let in_terminal = io::stdin().is_terminal() || io::stderr().is_terminal();
    let quits = env::args().any(|arg| arg == QUIT_ARG);
    // `tauri dev` überwacht genau diesen Prozess und braucht seine Ausgaben.
    if !in_terminal || quits || tauri::is_dev() {
        return false;
    }
    let Ok(program) = env::current_exe() else {
        return false;
    };
    let mut command = Command::new(program);
    command
        .args(env::args_os().skip(1))
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());
    // SAFETY: Zwischen Abspalten und Start läuft nur `setsid`; das ist dort ausdrücklich erlaubt.
    unsafe {
        command.pre_exec(|| {
            // Eine eigene Sitzung: Signale des Terminals kommen dann nicht mehr an.
            if libc::setsid() == -1 {
                return Err(io::Error::last_os_error());
            }
            Ok(())
        });
    }
    // Scheitert der Neustart, läuft das Programm eben im Terminal weiter.
    command.spawn().is_ok()
}
