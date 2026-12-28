//! Programme, in denen der Kreis arbeiten soll: installierte und gerade geöffnete.

use crate::{desktop_entries, foreground, x11};

/// Das eigene Programm; in seinem Einstellungsfenster gilt ein eigener Schalter.
const OWN_NAME: &str = "circle-menu-alternative-for-context-menu";

pub fn known_programs() -> Vec<String> {
    let mut names: Vec<String> = desktop_entries::all()
        .into_iter()
        .map(|entry| entry.program)
        .collect();
    let open = x11::shared().map(foreground::open_programs);
    for program in open.unwrap_or_default() {
        // Steht das Programm schon unter einem seiner Namen da, wäre ein zweiter nur verwirrend.
        if !program.iter().any(|name| names.contains(name)) {
            names.extend(program.into_iter().next_back());
        }
    }
    names.retain(|name| name != OWN_NAME && !foreground::is_file_manager_name(name));
    names.sort();
    names.dedup();
    names
}
