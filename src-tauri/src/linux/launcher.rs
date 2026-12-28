//! Das Startskript aus den Linux-Paketen (`packaging/linux/circle-menu-alternative-for-context-menu.sh`). Es schreibt alles, was
//! das Programm ausgibt, in `start.log` und meldet auch Abstürze beim Start.

use std::{env, io::Write, path::PathBuf};

/// Setzt das Startskript auf seinen eigenen Pfad.
const VARIABLE: &str = "CIRCLE_MENU_LAUNCHER";

/// Der Pfad des Skripts, falls das Programm darüber gestartet wurde.
pub fn path() -> Option<PathBuf> {
    env::var_os(VARIABLE).map(PathBuf::from)
}

/// Schreibt eine Zeile ins Protokoll. Nicht mit `eprintln!`, das ohne Fehlerausgabe abstürzen könnte.
pub fn note(text: &str) {
    let _ = writeln!(std::io::stderr(), "{text}");
}
