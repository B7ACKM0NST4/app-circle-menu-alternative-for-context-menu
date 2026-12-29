//! Globaler Auslöser unter X11. Anders als der Windows-Hook sieht er nur die eingestellten Tasten,
//! nie andere Eingaben: X11 meldet ausschließlich, was hier angefordert ist.
//!
//! Beim Drücken hält X11 die Maus (oder Tastatur) an, bis entschieden ist, wem der Klick gehört.
//! Deshalb muss jeder Weg mit `allow_events` enden, auch bei einem Fehler, sonst stünde die Maus im
//! ganzen System still.

use std::{
    sync::{
        OnceLock, PoisonError, RwLock,
        mpsc::{self, RecvTimeoutError, Sender},
    },
    thread,
    time::Duration,
};

use tauri::AppHandle;
use x11rb::{
    CURRENT_TIME,
    connection::Connection,
    protocol::{
        Event,
        xkb::{self, ConnectionExt as _},
        xproto::{
            Allow, ButtonIndex, ConnectionExt, EventMask, GrabMode, KeyButMask, Keycode, ModMask,
        },
    },
};

use crate::{
    explorer::{self, Spot},
    foreground::{self, Context},
    input::{self, Layout},
    kde,
    overlay::{self, MenuContext},
    session,
    settings::{Hotkey, Settings, Trigger},
    x11::{self, X11},
};

mod bindings;

use bindings::{Effect, Input, RIGHT_BUTTON};

// Feststell- und Num-Taste sollen keine Rolle spielen, X11 vergleicht sie aber mit.
const LOCKS: [u16; 4] = [0, LOCK_CAPS, LOCK_NUM, LOCK_CAPS | LOCK_NUM];
const LOCK_CAPS: u16 = 1 << 1;
const LOCK_NUM: u16 = 1 << 4;

#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Device {
    Button(u8),
    Key(Keycode),
}

/// Eine Belegung, bezogen auf die Tasten der aktuellen Tastaturbelegung.
#[derive(Clone, Copy, Debug)]
struct Grab {
    device: Device,
    modifiers: u16,
    effect: Effect,
}

struct Config {
    settings: Settings,
    categories: Vec<(String, Hotkey)>,
    grabs: Vec<Grab>,
}

enum Message {
    Open { x: i32, y: i32 },
    HoldStart { x: i32, y: i32 },
    HoldEnd,
    NativeMenu { x: i32, y: i32 },
    Category(usize),
}

static CONNECTION: OnceLock<X11> = OnceLock::new();
static CONFIG: RwLock<Option<Config>> = RwLock::new(None);

pub fn start(app: AppHandle, settings: &Settings) {
    if session::is_kde_wayland() {
        kde::start(app, settings);
        return;
    }
    let Some(x11) = X11::connect() else {
        return;
    };
    let x11 = CONNECTION.get_or_init(|| x11);
    report_held_keys_once(x11);
    apply(settings);
    let (sender, receiver) = mpsc::channel();
    thread::spawn(move || worker(&app, &receiver));
    thread::spawn(move || listen(x11, &sender));
}

/// Räumt beim Beenden auf. X11 gibt die Tasten von selbst wieder frei, KWin nicht.
pub fn stop() {
    if session::is_kde_wayland() {
        kde::stop();
    }
}

/// Übernimmt die Einstellungen für den Auslöser; sofort wirksam, ohne Neustart.
pub fn apply(settings: &Settings) {
    if session::is_kde_wayland() {
        kde::apply(settings);
        return;
    }
    change_config(|config| config.settings = settings.clone());
}

/// Übernimmt die Tastenkombinationen der Profilkategorien.
pub fn set_category_hotkeys(entries: &[(String, Hotkey)]) {
    if session::is_kde_wayland() {
        kde::set_category_hotkeys(entries);
        return;
    }
    change_config(|config| config.categories = entries.to_vec());
}

fn change_config(change: impl FnOnce(&mut Config)) {
    let mut guard = CONFIG.write().unwrap_or_else(PoisonError::into_inner);
    let config = guard.get_or_insert_with(|| Config {
        settings: Settings::default(),
        categories: Vec::new(),
        grabs: Vec::new(),
    });
    change(config);
    if let Some(x11) = CONNECTION.get() {
        renew_grabs(x11, config);
    }
}

fn with_config<T>(read: impl FnOnce(&Config) -> T) -> Option<T> {
    CONFIG
        .read()
        .unwrap_or_else(PoisonError::into_inner)
        .as_ref()
        .map(read)
}

/// Fängt der Auslöser diese Maustaste ohne Zusatztasten ab?
pub fn grabs_button(button: u8) -> bool {
    with_config(|config| {
        config
            .grabs
            .iter()
            .any(|grab| grab.device == Device::Button(button) && grab.modifiers == 0)
    })
    .unwrap_or(false)
}

/// Darf „Mehr …“ das normale Menü überall zeigen? Nicht, wenn der Rechtsklick ganz ersetzt ist.
pub fn native_menu_allowed() -> bool {
    with_config(|config| config.settings.trigger != Trigger::RightClick).unwrap_or(true)
}

/// Meldet eine gehaltene Taste nur einmal, statt ständig Loslassen und Drücken zu wiederholen.
fn report_held_keys_once(x11: &X11) {
    let flag = xkb::PerClientFlag::DETECTABLE_AUTO_REPEAT;
    let none = xkb::BoolCtrl::from(0u32);
    let device = xkb::ID::USE_CORE_KBD.into();
    // Die Antworten zählen nicht: Ohne die Erweiterung öffnet eine gehaltene Taste nur zu früh.
    if let Ok(cookie) = x11.connection.xkb_use_extension(1, 0) {
        let _ = cookie.reply();
    }
    if let Ok(cookie) = x11
        .connection
        .xkb_per_client_flags(device, flag, flag, none, none, none)
    {
        let _ = cookie.reply();
    }
}

/// Meldet alle Tasten ab und die eingestellten neu an.
fn renew_grabs(x11: &X11, config: &mut Config) {
    let connection = &x11.connection;
    let _ = connection.ungrab_button(ButtonIndex::ANY, x11.root, ModMask::ANY);
    let _ = connection.ungrab_key(0u8, x11.root, ModMask::ANY);
    let hotkeys: Vec<Hotkey> = config
        .categories
        .iter()
        .map(|(_, hotkey)| hotkey.clone())
        .collect();
    let layout = Layout::read(x11);
    config.grabs = bindings::from_settings(&config.settings, &hotkeys)
        .into_iter()
        .filter_map(|binding| {
            let device = match binding.input {
                Input::Button(button) => Device::Button(button),
                Input::Key(keysym) => Device::Key(layout.as_ref()?.keycode(keysym)?),
            };
            Some(Grab {
                device,
                modifiers: binding.modifiers,
                effect: binding.effect,
            })
        })
        .filter(|grab| request(x11, grab))
        .collect();
    let _ = connection.flush();
}

/// Fordert eine Taste an. `false`, wenn ein anderes Programm sie schon belegt.
fn request(x11: &X11, grab: &Grab) -> bool {
    LOCKS.iter().all(|locks| {
        let modifiers = ModMask::from(grab.modifiers | locks);
        let cookie = match grab.device {
            Device::Button(button) => x11.connection.grab_button(
                false,
                x11.root,
                EventMask::BUTTON_PRESS | EventMask::BUTTON_RELEASE,
                GrabMode::SYNC,
                GrabMode::ASYNC,
                x11rb::NONE,
                x11rb::NONE,
                ButtonIndex::from(button),
                modifiers,
            ),
            Device::Key(key) => x11.connection.grab_key(
                false,
                x11.root,
                modifiers,
                key,
                GrabMode::ASYNC,
                GrabMode::SYNC,
            ),
        };
        cookie.is_ok_and(|cookie| cookie.check().is_ok())
    })
}

/// Der Druck, den wir gerade zurückhalten.
struct Held {
    device: Device,
    effect: Effect,
    x: i32,
    y: i32,
}

struct Press {
    device: Device,
    state: KeyButMask,
    time: u32,
    x: i32,
    y: i32,
}

/// Läuft im eigenen Thread und wartet auf die angeforderten Tasten.
fn listen(x11: &X11, sender: &Sender<Message>) {
    let mut held: Option<Held> = None;
    while let Ok(event) = x11.connection.wait_for_event() {
        match event {
            Event::ButtonPress(event) => {
                let press = Press {
                    device: Device::Button(event.detail),
                    state: event.state,
                    time: event.time,
                    x: i32::from(event.root_x),
                    y: i32::from(event.root_y),
                };
                held = handle_press(x11, sender, &press);
            }
            Event::KeyPress(event) => {
                let device = Device::Key(event.detail);
                // Wiederholungen beim Halten verschlucken wir, ohne neu zu öffnen.
                if held.as_ref().is_some_and(|held| held.device == device) {
                    allow(x11, Allow::ASYNC_KEYBOARD, event.time);
                    continue;
                }
                let press = Press {
                    device,
                    state: event.state,
                    time: event.time,
                    x: i32::from(event.root_x),
                    y: i32::from(event.root_y),
                };
                held = handle_press(x11, sender, &press);
            }
            Event::ButtonRelease(event) => {
                finish(&mut held, Device::Button(event.detail), sender);
            }
            Event::KeyRelease(event) => {
                allow(x11, Allow::ASYNC_KEYBOARD, event.time);
                finish(&mut held, Device::Key(event.detail), sender);
            }
            // Neue Tastaturbelegung: Dieselben Zeichen können jetzt auf anderen Tasten liegen.
            Event::MappingNotify(_) => change_config(|_| {}),
            _ => {}
        }
    }
}

fn allow(x11: &X11, mode: Allow, time: u32) {
    let _ = x11.connection.allow_events(mode, time);
    let _ = x11.connection.flush();
}

/// Entscheidet, ob der Druck uns gehört, und gibt Maus oder Tastatur in jedem Fall wieder frei.
fn handle_press(x11: &X11, sender: &Sender<Message>, press: &Press) -> Option<Held> {
    let effect = crate::crash::guarded(|| wanted_effect(x11, press)).flatten();
    let mode = match (press.device, effect.is_some()) {
        (Device::Button(_), true) => Allow::ASYNC_POINTER,
        (Device::Button(_), false) => Allow::REPLAY_POINTER,
        (Device::Key(_), true) => Allow::ASYNC_KEYBOARD,
        (Device::Key(_), false) => Allow::REPLAY_KEYBOARD,
    };
    allow(x11, mode, press.time);
    let effect = effect?;
    let (x, y) = (press.x, press.y);
    if effect == Effect::OpenAfterHold {
        let _ = sender.send(Message::HoldStart { x, y });
    }
    Some(Held {
        device: press.device,
        effect,
        x,
        y,
    })
}

fn wanted_effect(x11: &X11, press: &Press) -> Option<Effect> {
    if let Device::Button(button) = press.device
        && input::take_own_click(button)
    {
        return None;
    }
    // Die unteren Bits sind die Zusatztasten, die oberen die Maustasten.
    let relevant = KeyButMask::SHIFT | KeyButMask::CONTROL | KeyButMask::MOD1 | KeyButMask::MOD4;
    let modifiers = u16::from(press.state) & u16::from(relevant);
    let effect = with_config(|config| {
        config
            .grabs
            .iter()
            .find(|grab| grab.device == press.device && grab.modifiers == modifiers)
            .map(|grab| grab.effect)
    })??;
    // Profilkategorien lassen sich überall wechseln, alles andere gilt nur an erlaubten Stellen.
    let active = matches!(effect, Effect::Category(_)) || trigger_active_at(x11, press.x, press.y);
    active.then_some(effect)
}

/// Soll der Kreis hier arbeiten? Nur auf dem Desktop, im Dateimanager und in erlaubten Programmen.
/// Überall sonst, etwa in Spielen, geht der Klick unverändert durch.
fn trigger_active_at(x11: &X11, x: i32, y: i32) -> bool {
    let Some(window) = x11.program_window_at(x, y) else {
        return false;
    };
    match foreground::classify(x11, window) {
        Context::Explorer | Context::Desktop => true,
        Context::Other => with_config(|config| {
            (config.settings.menu_in_settings && foreground::is_settings_window(window))
                || foreground::program_names(x11, window)
                    .iter()
                    .any(|name| program_allowed(&config.settings, name))
        })
        .unwrap_or(false),
    }
}

fn program_allowed(settings: &Settings, program: &str) -> bool {
    settings
        .enabled_programs
        .iter()
        .any(|name| name.trim().to_lowercase() == program)
}

/// Losgelassen: Erst jetzt gibt X11 die Maus frei, und ein nachgestellter Klick kommt an.
fn finish(held: &mut Option<Held>, device: Device, sender: &Sender<Message>) {
    let Some(done) = held.take_if(|held| held.device == device) else {
        return;
    };
    let (x, y) = (done.x, done.y);
    let _ = sender.send(match done.effect {
        Effect::Open => Message::Open { x, y },
        Effect::OpenAfterHold => Message::HoldEnd,
        Effect::NativeMenu => Message::NativeMenu { x, y },
        Effect::Category(slot) => Message::Category(slot),
    });
}

/// Läuft im eigenen Thread, denn die Suche nach der Datei dauert länger, als ein Klick warten darf.
fn worker(app: &AppHandle, receiver: &mpsc::Receiver<Message>) {
    while let Ok(message) = receiver.recv() {
        // Ein Fehler bei einer Nachricht beendet nicht den ganzen Thread, sonst ginge der Kreis nie
        // wieder auf.
        let _ = crate::crash::guarded(|| handle_message(app, receiver, &message));
    }
}

fn handle_message(app: &AppHandle, receiver: &mpsc::Receiver<Message>, message: &Message) {
    match *message {
        Message::Open { x, y } => open_menu(app, x, y),
        Message::HoldStart { x, y } => wait_for_hold(app, receiver, x, y),
        Message::HoldEnd => {}
        Message::NativeMenu { x, y } => click_right(x, y),
        Message::Category(slot) => select_category(app, slot),
    }
}

fn click_right(x: i32, y: i32) {
    if let Some(x11) = x11::shared() {
        input::click_at(x11, RIGHT_BUTTON, x, y);
    }
}

/// Wählt die Profilkategorie, deren Tastenkombination gedrückt wurde.
fn select_category(app: &AppHandle, slot: usize) {
    let name = with_config(|config| config.categories.get(slot).map(|(name, _)| name.clone()));
    if let Some(name) = name.flatten() {
        crate::profiles::activate_from_tray(app, &name);
    }
}

fn wait_for_hold(app: &AppHandle, receiver: &mpsc::Receiver<Message>, x: i32, y: i32) {
    let hold = with_config(|config| config.settings.hold_ms).unwrap_or_default();
    match receiver.recv_timeout(Duration::from_millis(u64::from(hold))) {
        Err(RecvTimeoutError::Timeout) => {
            // Die Taste ist noch gedrückt; ohne das Freigeben käme der Klick zum Auswählen nicht an.
            if let Some(x11) = CONNECTION.get() {
                let _ = x11.connection.ungrab_pointer(CURRENT_TIME);
                let _ = x11.connection.flush();
            }
            open_menu(app, x, y);
        }
        // Kurzer Klick: dem Programm den normalen Rechtsklick nachliefern.
        Ok(Message::HoldEnd) => click_right(x, y),
        Ok(other) => handle_message(app, receiver, &other),
        Err(RecvTimeoutError::Disconnected) => {}
    }
}

/// Prüft, worüber die Maus liegt, markiert dort ggf. die Datei und öffnet dann den Kreis.
fn open_menu(app: &AppHandle, x: i32, y: i32) {
    let Some(x11) = x11::shared() else {
        return;
    };
    let context = foreground::remember_window_at(x11, x, y);
    // Über dem eigenen Einstellungsfenster ist es ein Probelauf: gewählte Felder tun nichts.
    if foreground::is_settings_window(foreground::target_window()) {
        overlay::begin_trial();
    } else {
        overlay::end_trial();
    }
    let (spot, has_item) = match context {
        Context::Explorer | Context::Desktop => {
            explorer::select_at(x11, foreground::target_window(), x, y)
        }
        Context::Other => (Spot::Files, false),
    };
    // Ohne Terminal gibt es keine Fehlerausgabe; `eprintln!` könnte dann abstürzen.
    #[cfg(debug_assertions)]
    {
        use std::io::Write;
        let _ = writeln!(
            std::io::stderr(),
            "[Kreis] Fenster {context:?}, Bereich {spot:?}, Datei ausgewählt: {has_item}"
        );
    }
    let can_paste =
        context == Context::Other || spot != Spot::Files || explorer::can_paste_files(x11);
    overlay::show_at(
        app,
        x,
        y,
        MenuContext {
            context,
            spot,
            has_item,
            can_paste,
            can_redo: true,
            native_menu: native_menu_allowed(),
        },
    );
}
