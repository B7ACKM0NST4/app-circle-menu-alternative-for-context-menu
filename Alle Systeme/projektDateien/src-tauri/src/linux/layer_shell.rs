//! Legt ein Fenster unter Wayland über den ganzen Bildschirm. Ein gewöhnliches Fenster darf seinen
//! Platz dort nicht selbst bestimmen, eine „Ebene“ (Layer Shell) schon.
//!
//! Die Bibliothek wird erst bei Bedarf geladen, damit das Programm auf Systemen mit X11 auch ohne sie
//! startet.

use std::{
    ffi::{CStr, c_int, c_void},
    sync::OnceLock,
};

use gtk::{gdk, glib::translate::ToGlibPtr, prelude::*};

const LIBRARY: &CStr = c"libgtk-layer-shell.so.0";
// Werte aus gtk-layer-shell.h.
const LAYER_OVERLAY: c_int = 3;
const KEYBOARD_EXCLUSIVE: c_int = 1;
const EDGES: c_int = 4;
// Auch unter Leisten reichen, statt ihnen auszuweichen.
const IGNORE_PANELS: c_int = -1;

type OnWindow = unsafe extern "C" fn(*mut c_void);
type WithNumber = unsafe extern "C" fn(*mut c_void, c_int);
type WithTwoNumbers = unsafe extern "C" fn(*mut c_void, c_int, c_int);
type WithMonitor = unsafe extern "C" fn(*mut c_void, *mut c_void);

struct Library {
    init: OnWindow,
    set_layer: WithNumber,
    set_zone: WithNumber,
    set_keyboard: WithNumber,
    set_anchor: WithTwoNumbers,
    set_monitor: WithMonitor,
}

fn library() -> Option<&'static Library> {
    static LOADED: OnceLock<Option<Library>> = OnceLock::new();
    LOADED.get_or_init(load).as_ref()
}

fn load() -> Option<Library> {
    // SAFETY: Beide Texte enden mit einer Null; ein Fehlschlag ergibt einen leeren Zeiger.
    let handle = unsafe { libc::dlopen(LIBRARY.as_ptr(), libc::RTLD_NOW) };
    if handle.is_null() {
        return None;
    }
    let find = |name: &CStr| {
        // SAFETY: `handle` stammt aus dem erfolgreichen `dlopen` und wird nie geschlossen.
        let address = unsafe { libc::dlsym(handle, name.as_ptr()) };
        (!address.is_null()).then_some(address)
    };
    // SAFETY: Die Signaturen entsprechen gtk-layer-shell.h; Aufzählungen und `gboolean` sind `int`.
    unsafe {
        Some(Library {
            init: std::mem::transmute::<*mut c_void, OnWindow>(find(c"gtk_layer_init_for_window")?),
            set_layer: std::mem::transmute::<*mut c_void, WithNumber>(find(
                c"gtk_layer_set_layer",
            )?),
            set_zone: std::mem::transmute::<*mut c_void, WithNumber>(find(
                c"gtk_layer_set_exclusive_zone",
            )?),
            set_keyboard: std::mem::transmute::<*mut c_void, WithNumber>(find(
                c"gtk_layer_set_keyboard_mode",
            )?),
            set_anchor: std::mem::transmute::<*mut c_void, WithTwoNumbers>(find(
                c"gtk_layer_set_anchor",
            )?),
            set_monitor: std::mem::transmute::<*mut c_void, WithMonitor>(find(
                c"gtk_layer_set_monitor",
            )?),
        })
    }
}

/// Macht aus dem Fenster eine Ebene über allem. Nur einmal je Fenster und nur, solange es noch nicht
/// zu sehen war.
pub fn prepare(window: &gtk::ApplicationWindow) -> bool {
    let Some(library) = library() else {
        return false;
    };
    // Tauri hat das Fenster schon angemeldet; als Ebene muss es sich neu anmelden.
    window.unrealize();
    let pointer: *mut gtk::ffi::GtkApplicationWindow = window.to_glib_none().0;
    let pointer = pointer.cast::<c_void>();
    // SAFETY: `pointer` zeigt auf ein lebendes GtkWindow, und wir sind auf dem Hauptthread.
    unsafe {
        (library.init)(pointer);
        (library.set_layer)(pointer, LAYER_OVERLAY);
        (library.set_zone)(pointer, IGNORE_PANELS);
        (library.set_keyboard)(pointer, KEYBOARD_EXCLUSIVE);
        for edge in 0..EDGES {
            (library.set_anchor)(pointer, edge, 1);
        }
    }
    true
}

pub fn set_monitor(window: &gtk::ApplicationWindow, monitor: &gdk::Monitor) {
    if let Some(library) = library() {
        let window: *mut gtk::ffi::GtkApplicationWindow = window.to_glib_none().0;
        let monitor: *mut gdk::ffi::GdkMonitor = monitor.to_glib_none().0;
        // SAFETY: Beide Zeiger gehören zu lebenden Objekten, und wir sind auf dem Hauptthread.
        unsafe { (library.set_monitor)(window.cast(), monitor.cast()) };
    }
}
