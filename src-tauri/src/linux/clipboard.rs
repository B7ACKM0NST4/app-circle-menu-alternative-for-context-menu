//! Liegen Dateien in der Zwischenablage? Unter X11 muss man dafür das Programm fragen, aus dem
//! kopiert wurde, und die Antwort kommt an ein eigenes, unsichtbares Fenster.

use std::{
    thread,
    time::{Duration, Instant},
};

use x11rb::{
    COPY_FROM_PARENT, CURRENT_TIME,
    connection::Connection,
    protocol::{
        Event,
        xproto::{ConnectionExt, CreateWindowAux, Window, WindowClass},
    },
};

use crate::x11::X11;

const ANSWER_LIMIT: Duration = Duration::from_millis(200);
const ANSWER_POLL: Duration = Duration::from_millis(5);

/// Liegen Dateien in der Zwischenablage, die sich einfügen lassen?
pub fn can_paste_files(x11: &X11) -> bool {
    let Some(window) = create_window(x11) else {
        return false;
    };
    let formats = offered_formats(x11, window).unwrap_or_default();
    let _ = x11.connection.destroy_window(window);
    let _ = x11.connection.flush();
    formats.contains(&x11.atoms.FILE_LIST) || formats.contains(&x11.atoms.COPIED_FILES)
}

fn create_window(x11: &X11) -> Option<Window> {
    let window = x11.connection.generate_id().ok()?;
    x11.connection
        .create_window(
            0,
            window,
            x11.root,
            0,
            0,
            1,
            1,
            0,
            WindowClass::INPUT_ONLY,
            COPY_FROM_PARENT,
            &CreateWindowAux::new(),
        )
        .ok()?;
    Some(window)
}

fn offered_formats(x11: &X11, window: Window) -> Option<Vec<u32>> {
    let atoms = &x11.atoms;
    x11.connection
        .convert_selection(
            window,
            atoms.CLIPBOARD,
            atoms.TARGETS,
            atoms.CIRCLE_MENU_TARGETS,
            CURRENT_TIME,
        )
        .ok()?;
    x11.connection.flush().ok()?;
    let started = Instant::now();
    while started.elapsed() < ANSWER_LIMIT {
        // Auf dieser Verbindung kommen sonst keine Ereignisse an, die jemand anderes bräuchte.
        while let Some(event) = x11.connection.poll_for_event().ok()? {
            if let Event::SelectionNotify(answer) = event
                && answer.requestor == window
            {
                return Some(x11.numbers(window, atoms.CIRCLE_MENU_TARGETS));
            }
        }
        thread::sleep(ANSWER_POLL);
    }
    None
}
