//! Zeigt das Overlay. Unter KDE mit Wayland ist es eine Ebene über dem Bildschirm. Unter X11 ist es
//! ein Fenster, und der Fenstermanager entscheidet hier mit: Er verschiebt das Fenster
//! (GNOME legt es unter die obere Leiste) und gibt den Fokus nur unter Bedingungen.

use std::{cell::Cell, time::Duration};

use gdkx11::X11Window;
use gtk::{gdk, glib, prelude::*};
use tauri::{LogicalPosition, LogicalSize, WebviewWindow};

use crate::{layer_shell, session};

// So lange braucht der Fenstermanager, um das Fenster an seinen endgültigen Platz zu legen.
const SETTLE_DELAY: Duration = Duration::from_millis(30);
// So lange braucht die Webseite, um das Loslassen einer Taste zu bestätigen.
const RELEASE_DELAY: Duration = Duration::from_millis(20);

// GTK läuft nur auf dem Hauptthread, darum genügen einfache Merker dort.
thread_local! {
    /// Ist das Overlay schon als Ebene eingerichtet?
    static LAYERED: Cell<bool> = const { Cell::new(false) };
    static WATCHING: Cell<bool> = const { Cell::new(false) };
    /// Ist gerade eine Taste oder Maustaste im Overlay gedrückt?
    static PRESSED: Cell<bool> = const { Cell::new(false) };
    /// Soll das Fenster verschwinden, sobald alles losgelassen ist?
    static HIDE_ON_RELEASE: Cell<bool> = const { Cell::new(false) };
}

/// Deckt den Bildschirm unter dem Punkt ab und meldet danach, wo der Punkt im Fenster liegt (in
/// logischen Pixeln). `x` und `y` sind Bildschirmpixel.
pub fn show(window: &WebviewWindow, x: i32, y: i32, ready: impl FnOnce(f64, f64) + Send + 'static) {
    let overlay = window.clone();
    let _ = window.run_on_main_thread(move || {
        let Ok(gtk_window) = overlay.gtk_window() else {
            return;
        };
        if session::is_kde_wayland() {
            show_layer(&gtk_window, x, y, ready);
            return;
        }
        let scale = gtk_window.scale_factor().max(1);
        let Some(monitor) = gtk_window.display().monitor_at_point(x / scale, y / scale) else {
            return;
        };
        let area = monitor.geometry();
        HIDE_ON_RELEASE.set(false);
        // Über Tauri statt GTK: Bei einem Fenster mit fester Größe ignoriert GTK `resize`.
        let _ = overlay.set_position(LogicalPosition::new(area.x(), area.y()));
        let _ = overlay.set_size(LogicalSize::new(area.width(), area.height()));
        present(&gtk_window);
        glib::timeout_add_local_once(SETTLE_DELAY, move || {
            let Some((left, top)) = content_origin(&gtk_window) else {
                return;
            };
            request_focus(&gtk_window);
            ready(
                f64::from(x) / f64::from(scale) - f64::from(left),
                f64::from(y) / f64::from(scale) - f64::from(top),
            );
        });
    });
}

/// Wie `show`, aber als Ebene. `x` und `y` sind hier schon logische Pixel.
fn show_layer(
    window: &gtk::ApplicationWindow,
    x: i32,
    y: i32,
    ready: impl FnOnce(f64, f64) + Send + 'static,
) {
    let Some(monitor) = window.display().monitor_at_point(x, y) else {
        return;
    };
    HIDE_ON_RELEASE.set(false);
    if !LAYERED.get() {
        // Ohne die Bibliothek läge das Fenster irgendwo, dann lieber gar kein Kreis.
        if !layer_shell::prepare(window) {
            return;
        }
        LAYERED.set(true);
    }
    layer_shell::set_monitor(window, &monitor);
    window.show_all();
    let area = monitor.geometry();
    let window = window.clone();
    glib::timeout_add_local_once(SETTLE_DELAY, move || {
        focus_page(&window);
        ready(f64::from(x - area.x()), f64::from(y - area.y()));
    });
}

/// Versteckt das Overlay, aber erst nach dem Loslassen: WebKit wartet auf das Ende jeder Eingabe und
/// verschluckt sonst die erste beim nächsten Öffnen. Auch das Fenster darunter bekäme sonst ein
/// Loslassen ohne Drücken. Der Kreis selbst ist da schon weg.
pub fn hide(window: &WebviewWindow) {
    let overlay = window.clone();
    let _ = window.run_on_main_thread(move || {
        let Ok(gtk_window) = overlay.gtk_window() else {
            return;
        };
        // Ohne Fokus kommt kein Loslassen mehr an, dann hilft Warten nicht.
        if PRESSED.get() && gtk_window.is_active() {
            HIDE_ON_RELEASE.set(true);
        } else {
            hide_now(&gtk_window);
        }
    });
}

fn hide_now(window: &gtk::ApplicationWindow) {
    HIDE_ON_RELEASE.set(false);
    PRESSED.set(false);
    window.hide();
}

/// Merkt sich, ob etwas gedrückt ist, und versteckt das Fenster nach dem Loslassen, falls gewünscht.
fn watch_input(page: &gtk::Widget, window: &gtk::ApplicationWindow) {
    if WATCHING.replace(true) {
        return;
    }
    let window = window.clone();
    page.connect_event(move |_, event| {
        match event.event_type() {
            gdk::EventType::KeyPress | gdk::EventType::ButtonPress => PRESSED.set(true),
            gdk::EventType::KeyRelease | gdk::EventType::ButtonRelease => {
                PRESSED.set(false);
                if HIDE_ON_RELEASE.get() {
                    let window = window.clone();
                    glib::timeout_add_local_once(RELEASE_DELAY, move || {
                        // Inzwischen kann der Kreis schon wieder offen sein.
                        if HIDE_ON_RELEASE.get() {
                            hide_now(&window);
                        }
                    });
                }
            }
            _ => {}
        }
        glib::Propagation::Proceed
    });
}

/// Mitte des Fensterinhalts in Bildschirmpixeln. Tauris eigene Angabe zählt den Rahmen des
/// Fenstermanagers mal mit und mal nicht. Nur auf dem Hauptthread aufrufen.
pub fn center_of(window: &WebviewWindow) -> Option<(i32, i32)> {
    let gtk_window = window.gtk_window().ok()?;
    let gdk_window = gtk_window.window()?;
    if session::is_kde_wayland() {
        // Wayland verrät keinem Programm, wo sein Fenster liegt; dann die Mitte des Bildschirms.
        let area = gtk_window
            .display()
            .monitor_at_window(&gdk_window)?
            .geometry();
        return Some((area.x() + area.width() / 2, area.y() + area.height() / 2));
    }
    let scale = gtk_window.scale_factor().max(1);
    let (left, top) = content_origin(&gtk_window)?;
    Some((
        (left + gdk_window.width() / 2) * scale,
        (top + gdk_window.height() / 2) * scale,
    ))
}

/// Merkt sich das Einstellungsfenster: Dort darf der Kreis zum Ausprobieren aufgehen.
pub fn remember_settings_window(window: &WebviewWindow) {
    let settings = window.clone();
    let _ = window.run_on_main_thread(move || {
        let id = settings
            .gtk_window()
            .ok()
            .and_then(|window| window.window()?.downcast::<X11Window>().ok())
            .and_then(|window| u32::try_from(window.xid()).ok());
        if let Some(id) = id {
            crate::foreground::set_settings_window(id);
        }
    });
}

fn content_origin(window: &gtk::ApplicationWindow) -> Option<(i32, i32)> {
    let (_, left, top) = window.window()?.origin();
    Some((left, top))
}

/// GNOME gibt den Fokus nur, wenn die Nutzungszeit des Fensters neuer ist als der letzte Klick im
/// Fenster darunter. Sonst landeten Tasten wie Escape dort.
fn present(window: &gtk::ApplicationWindow) {
    // `focus: false` in der Konfiguration verhindert sonst den Fokus beim ersten Anzeigen.
    window.set_focus_on_map(true);
    window.realize();
    renew_user_time(window);
    // `present` allein zeigt nur das Fenster, nicht die Webansicht darin.
    window.show_all();
    window.present();
}

/// Fordert den Fokus an, sobald der Fenstermanager das Fenster kennt; vorher ignoriert er das.
fn request_focus(window: &gtk::ApplicationWindow) {
    if let (Some(gdk_window), Some(now)) = (window.window(), renew_user_time(window)) {
        gdk_window.focus(now);
    }
    focus_page(window);
}

fn focus_page(window: &gtk::ApplicationWindow) {
    if let Some(page) = page_of(window.upcast_ref()) {
        watch_input(&page, window);
        // Nach dem Verstecken vergisst GTK, wer die Tastatur hatte.
        page.grab_focus();
    }
}

fn renew_user_time(window: &gtk::ApplicationWindow) -> Option<u32> {
    let x11_window = window.window()?.downcast::<X11Window>().ok()?;
    let now = gdkx11::x11_get_server_time(&x11_window);
    x11_window.set_user_time(now);
    Some(now)
}

/// Die Webansicht im Fenster: das erste Element, das Tastatureingaben annimmt.
fn page_of(widget: &gtk::Widget) -> Option<gtk::Widget> {
    if widget.can_focus() && !widget.is::<gtk::Window>() {
        return Some(widget.clone());
    }
    let container = widget.downcast_ref::<gtk::Container>()?;
    container.children().iter().find_map(page_of)
}
