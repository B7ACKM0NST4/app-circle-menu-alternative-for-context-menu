//! In welcher Sitzung läuft das Programm? Unter X11 fängt es Maus und Tasten selbst ab. KDE lässt das
//! unter Wayland nicht zu, dort übernimmt der Fenstermanager KWin den Auslöser.

use std::{env, sync::OnceLock};

pub fn is_kde_wayland() -> bool {
    static ANSWER: OnceLock<bool> = OnceLock::new();
    *ANSWER.get_or_init(|| {
        let value = |name: &str| env::var(name).unwrap_or_default();
        is_kde(&value("XDG_CURRENT_DESKTOP")) && !value("WAYLAND_DISPLAY").is_empty()
    })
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
