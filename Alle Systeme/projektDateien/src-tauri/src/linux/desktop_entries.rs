//! Die installierten Programme. Linux beschreibt jedes in einer `.desktop`-Datei; daraus entstehen
//! die Programmliste, das Starten und die Symbole.

use std::{
    collections::HashSet,
    env, fs,
    path::{Path, PathBuf},
};

use gtk::glib;

use crate::names;

// Unterordner sind erlaubt, aber selten; die Grenze schützt vor Verweisen im Kreis.
const MAX_DEPTH: usize = 3;
// Diese Programme führen nur andere aus. Ihr Name sagt nichts darüber, was läuft.
const LAUNCHERS: [&str; 7] = ["sh", "bash", "python", "python3", "java", "gjs", "flatpak"];

// Ubuntu und GNOME nehmen die Übersetzungen aus der Datei heraus und nennen nur den Sprachkatalog.
const GETTEXT_KEYS: [&str; 2] = ["X-Ubuntu-Gettext-Domain", "X-GNOME-Gettext-Domain"];

#[derive(Debug, PartialEq, Eq)]
pub struct DesktopEntry {
    pub path: PathBuf,
    pub name: String,
    /// Name oder Pfad des Symbols.
    pub icon: Option<String>,
    /// Name, unter dem der Auslöser das Programm wiedererkennt, klein geschrieben.
    pub program: String,
}

/// Alle Programme, die ein Startmenü zeigen würde.
pub fn all() -> Vec<DesktopEntry> {
    let mut entries = Vec::new();
    // Dieselbe Kennung im ersten Ordner verdeckt die späteren, auch wenn sie dort versteckt ist.
    let mut seen = HashSet::new();
    for folder in folders() {
        collect(&folder, "", 0, &mut seen, &mut entries);
    }
    entries
}

fn folders() -> Vec<PathBuf> {
    let set = |name: &str| env::var(name).ok().filter(|value| !value.is_empty());
    let own = set("XDG_DATA_HOME")
        .map(PathBuf::from)
        .or_else(|| set("HOME").map(|home| Path::new(&home).join(".local/share")));
    let shared = set("XDG_DATA_DIRS").unwrap_or_else(|| "/usr/local/share:/usr/share".into());
    own.into_iter()
        .chain(shared.split(':').map(PathBuf::from))
        .map(|folder| folder.join("applications"))
        .collect()
}

fn collect(
    folder: &Path,
    prefix: &str,
    depth: usize,
    seen: &mut HashSet<String>,
    entries: &mut Vec<DesktopEntry>,
) {
    let Ok(files) = fs::read_dir(folder) else {
        return;
    };
    for file in files.flatten() {
        let path = file.path();
        let id = format!("{prefix}{}", file.file_name().to_string_lossy());
        if path.is_dir() {
            if depth < MAX_DEPTH {
                collect(&path, &format!("{id}-"), depth + 1, seen, entries);
            }
        } else if let Some(id) = id.strip_suffix(".desktop")
            && seen.insert(id.to_owned())
            && let Ok(text) = fs::read_to_string(&path)
        {
            entries.extend(parse(&path, id, &text, names::is_german(), &desktops()));
        }
    }
}

/// Die laufende Oberfläche, z. B. `zorin` und `GNOME`.
fn desktops() -> Vec<String> {
    let value = env::var("XDG_CURRENT_DESKTOP").unwrap_or_default();
    value.split(':').map(str::to_owned).collect()
}

fn parse(
    path: &Path,
    id: &str,
    text: &str,
    german: bool,
    desktops: &[String],
) -> Option<DesktopEntry> {
    // Weitere Abschnitte beschreiben nur Zusatzaktionen wie „Neues Fenster“.
    let fields: Vec<(&str, &str)> = text
        .lines()
        .skip_while(|line| line.trim() != "[Desktop Entry]")
        .skip(1)
        .take_while(|line| !line.starts_with('['))
        .filter_map(|line| line.split_once('='))
        .map(|(key, value)| (key.trim(), value.trim()))
        .collect();
    let field = |wanted: &str| {
        fields
            .iter()
            .find(|(key, value)| *key == wanted && !value.is_empty())
            .map(|(_, value)| *value)
    };
    let lists_desktop = |key: &str| {
        field(key).map(|list| {
            list.split(';')
                .any(|name| desktops.iter().any(|desktop| desktop == name))
        })
    };
    let is_hidden = field("Type") != Some("Application")
        || field("NoDisplay") == Some("true")
        || field("Hidden") == Some("true")
        || lists_desktop("OnlyShowIn") == Some(false)
        || lists_desktop("NotShowIn") == Some(true);
    if is_hidden {
        return None;
    }
    let name = field("Name")?;
    let translated = german.then(|| {
        field("Name[de]").map_or_else(
            || match GETTEXT_KEYS.iter().find_map(|key| field(key)) {
                Some(domain) => glib::dgettext(Some(domain), name).to_string(),
                None => name.to_owned(),
            },
            str::to_owned,
        )
    });
    Some(DesktopEntry {
        path: path.to_owned(),
        name: translated.unwrap_or_else(|| name.to_owned()),
        icon: field("Icon").map(str::to_owned),
        program: field("StartupWMClass")
            .map(str::to_owned)
            .or_else(|| executable(field("Exec")?))
            .unwrap_or_else(|| id.to_owned())
            .to_lowercase(),
    })
}

/// Dateiname des gestarteten Programms; `None`, wenn nur ein Hilfsprogramm dasteht.
fn executable(command: &str) -> Option<String> {
    let command = command.trim_start();
    let first = match command.strip_prefix('"') {
        Some(quoted) => quoted.split('"').next()?,
        None => command.split_whitespace().next()?,
    };
    // „env NAME=Wert programm“: Das eigentliche Programm steht erst dahinter.
    if first == "env" || first.ends_with("/env") {
        let rest = command.split_whitespace().skip(1);
        let mut rest = rest.skip_while(|word| word.contains('='));
        return executable(rest.next()?);
    }
    let name = Path::new(first).file_name()?.to_str()?;
    (!LAUNCHERS.contains(&name)).then(|| name.to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn read(id: &str, text: &str) -> Option<DesktopEntry> {
        parse(Path::new("/x.desktop"), id, text, true, &["GNOME".into()])
    }

    #[test]
    fn entry_uses_german_name_and_ignores_extra_actions() {
        let entry = read(
            "editor",
            "[Desktop Entry]\nType=Application\nName=Text Editor\nName[de]=Texteditor\n\
             Exec=/usr/bin/gnome-text-editor %U\nIcon=editor\n[Desktop Action new]\nName=Neu\n",
        )
        .expect("Eintrag");
        assert_eq!(entry.name, "Texteditor");
        assert_eq!(entry.program, "gnome-text-editor");
        assert_eq!(entry.icon.as_deref(), Some("editor"));
    }

    #[test]
    fn hidden_and_foreign_entries_are_skipped() {
        let base = "[Desktop Entry]\nType=Application\nName=X\nExec=x\n";
        assert!(read("x", base).is_some());
        for extra in [
            "NoDisplay=true",
            "Hidden=true",
            "OnlyShowIn=KDE;",
            "NotShowIn=GNOME;",
        ] {
            assert!(read("x", &format!("{base}{extra}\n")).is_none(), "{extra}");
        }
    }

    #[test]
    fn program_name_comes_from_window_class_or_id_when_the_command_says_nothing() {
        let entry = |more: &str| {
            read(
                "org.mozilla.firefox",
                &format!("[Desktop Entry]\nType=Application\nName=X\n{more}\n"),
            )
            .expect("Eintrag")
            .program
        };
        assert_eq!(
            entry("Exec=flatpak run org.mozilla.firefox"),
            "org.mozilla.firefox"
        );
        assert_eq!(entry("Exec=a\nStartupWMClass=Firefox"), "firefox");
        assert_eq!(entry("Exec=env A=1 B=2 /opt/spiel %U"), "spiel");
        assert_eq!(entry("Exec=\"/opt/Mein Spiel/Start\" -x"), "start");
    }
}
