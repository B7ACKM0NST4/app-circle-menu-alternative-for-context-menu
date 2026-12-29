//! In welcher Sitzung läuft das Programm? Unter X11 fängt es Maus und Tasten selbst ab. KDE lässt das
//! unter Wayland nicht zu, dort übernimmt der Fenstermanager KWin den Auslöser.

use std::{env, sync::OnceLock};

pub fn is_kde_wayland() -> bool {
    static ANSWER: OnceLock<bool> = OnceLock::new();
    *ANSWER.get_or_init(|| {
        is_wayland() && is_kde(&env::var("XDG_CURRENT_DESKTOP").unwrap_or_default())
    })
}

/// Gibt es hier einen Weg, den Kreis zu öffnen? Unter Wayland bisher nur mit KDE; GNOME lässt
/// fremde Programme weder Maustasten noch Tastenkombinationen abfangen.
pub fn has_trigger() -> bool {
    !is_wayland() || is_kde_wayland()
}

fn is_wayland() -> bool {
    env::var_os("WAYLAND_DISPLAY").is_some_and(|name| !name.is_empty())
}

fn is_kde(desktops: &str) -> bool {
    desktops.split(':').any(|name| name == "KDE")
}

#[cfg(test)]
mod tests {
    use super::is_kde;

    #[test]
    fn kde_is_found_in_the_list_of_desktops() {
        assert!(is_kde("KDE"));
        assert!(is_kde("cachyos:KDE"));
        assert!(!is_kde("zorin:GNOME"));
        assert!(!is_kde(""));
    }
}
