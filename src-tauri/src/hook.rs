//! Globaler Auslöser über Maus- und Tastatur-Hook.
//!
//! Der Hook läuft bei jeder Mausbewegung im ganzen System. Darum prüft er nur das Nötigste und
//! reicht alles Weitere über einen Kanal an einen eigenen Thread weiter. Er liest keine Dateien und
//! blockiert nie. Der Tastatur-Hook vergleicht nur die eingestellte Tastenkombination und schreibt
//! nichts mit.

use std::{
    sync::{
        OnceLock, RwLock,
        atomic::{AtomicBool, AtomicU8, AtomicU32, Ordering},
        mpsc::{self, RecvTimeoutError, Sender},
    },
    thread,
    time::Duration,
};

use tauri::AppHandle;
use windows::Win32::{
    Foundation::{LPARAM, LRESULT, POINT, WPARAM},
    System::{
        Com::{COINIT_APARTMENTTHREADED, CoInitializeEx},
        LibraryLoader::GetModuleHandleW,
    },
    UI::{
        Input::KeyboardAndMouse::{
            GetAsyncKeyState, INPUT, INPUT_0, INPUT_MOUSE, MOUSEEVENTF_RIGHTDOWN,
            MOUSEEVENTF_RIGHTUP, MOUSEINPUT, SendInput, VK_APPS, VK_CONTROL, VK_F10, VK_LWIN,
            VK_MENU, VK_RWIN, VK_SHIFT,
        },
        WindowsAndMessaging::{
            CallNextHookEx, DispatchMessageW, GetCursorPos, GetMessageW, HC_ACTION,
            KBDLLHOOKSTRUCT, MSG, MSLLHOOKSTRUCT, SetWindowsHookExW, TranslateMessage,
            WH_KEYBOARD_LL, WH_MOUSE_LL, WM_KEYDOWN, WM_KEYUP, WM_LBUTTONDOWN, WM_LBUTTONUP,
            WM_MBUTTONDOWN, WM_MBUTTONUP, WM_MOUSEMOVE, WM_RBUTTONDOWN, WM_RBUTTONUP,
            WM_SYSKEYDOWN, WM_SYSKEYUP, WM_XBUTTONDOWN, WM_XBUTTONUP,
        },
    },
};

use crate::{
    explorer::{self, Spot},
    foreground::{self, Context},
    overlay::{self, MenuContext},
    settings::{Hotkey, Settings, Trigger},
};

mod config;
mod keyboard;
mod mouse;

pub use config::{apply, set_category_hotkeys};
use keyboard::keyboard_proc;
use mouse::mouse_proc;

// Der Hook darf keine Sperren oder Dateien anfassen, darum liegen die Einstellungen als Atomics vor.
const TRIGGER_MIDDLE: u8 = 0;
const TRIGGER_RIGHT_HOLD: u8 = 1;
const TRIGGER_X1: u8 = 2;
const TRIGGER_X2: u8 = 3;
const TRIGGER_HOTKEY: u8 = 4;
const TRIGGER_RIGHT_CLICK: u8 = 5;

const MOD_CTRL: u8 = 1;
const MOD_ALT: u8 = 2;
const MOD_SHIFT: u8 = 4;
const MOD_WIN: u8 = 8;

static TRIGGER: AtomicU8 = AtomicU8::new(TRIGGER_MIDDLE);
static HOLD_MS: AtomicU32 = AtomicU32::new(400);
static HOTKEY_MODS: AtomicU8 = AtomicU8::new(0);
static HOTKEY_VK: AtomicU32 = AtomicU32::new(0);
// Maustaste der Kombination (siehe `HOTKEY_MOUSE_*`); 0, wenn eine Tastaturtaste gemeint ist.
static HOTKEY_MOUSE: AtomicU8 = AtomicU8::new(0);

const HOTKEY_MOUSE_LEFT: u8 = 1;
const HOTKEY_MOUSE_RIGHT: u8 = 2;
const HOTKEY_MOUSE_MIDDLE: u8 = 3;
const HOTKEY_MOUSE_X1: u8 = 4;
const HOTKEY_MOUSE_X2: u8 = 5;
// Zweiter Auslöser, der das Windows-Menü öffnet (0 = aus).
const NATIVE_OFF: u8 = 0;
const NATIVE_MIDDLE: u8 = 1;
const NATIVE_X1: u8 = 2;
const NATIVE_X2: u8 = 3;
const NATIVE_HOTKEY: u8 = 4;
// Zusatztaste(n) plus Maustaste.
const NATIVE_HOTKEY_MOUSE: u8 = 5;
static NATIVE_TRIGGER: AtomicU8 = AtomicU8::new(NATIVE_OFF);
static NATIVE_MODS: AtomicU8 = AtomicU8::new(0);
static NATIVE_MOUSE_MODS: AtomicU8 = AtomicU8::new(0);
static NATIVE_MOUSE_BUTTON: AtomicU8 = AtomicU8::new(0);
static NATIVE_VK: AtomicU32 = AtomicU32::new(0);
// Wahr, solange wir einen rechten Mausknopf zurückhalten und das Loslassen ebenfalls schlucken müssen.
static RIGHT_PENDING: AtomicBool = AtomicBool::new(false);
// Darf die Torte über dem eigenen Einstellungsfenster aufgehen?
static MENU_IN_SETTINGS: AtomicBool = AtomicBool::new(true);

// Kennzeichnet die Klicks, die das Programm selbst nachliefert; andere simulierte Klicks gelten normal.
pub const OWN_INPUT_MARK: usize = 0x544D_4E55;

// Tastenkombinationen, die eine Profilkategorie wählen. Der Hook liest nur diese Atomics; die Namen
// der Kategorien liegen daneben und werden erst im Arbeits-Thread gebraucht.
const MAX_CATEGORY_HOTKEYS: usize = 9;
static CATEGORY_COUNT: AtomicU8 = AtomicU8::new(0);
static CATEGORY_MODS: [AtomicU8; MAX_CATEGORY_HOTKEYS] =
    [const { AtomicU8::new(0) }; MAX_CATEGORY_HOTKEYS];
static CATEGORY_VK: [AtomicU32; MAX_CATEGORY_HOTKEYS] =
    [const { AtomicU32::new(0) }; MAX_CATEGORY_HOTKEYS];
static CATEGORY_NAMES: RwLock<Vec<String>> = RwLock::new(Vec::new());

enum Message {
    Category(usize),
    NativeMenu,
    Open { x: i32, y: i32 },
    RightDown { x: i32, y: i32 },
    RightUp,
}

static SENDER: OnceLock<Sender<Message>> = OnceLock::new();

// Welche Tasten wir gerade verschluckt halten (nur der Druck wird geprüft, das Loslassen folgt ihm).
const SWALLOWED_MIDDLE: u8 = 1;
const SWALLOWED_X1: u8 = 2;
const SWALLOWED_X2: u8 = 4;
const SWALLOWED_KEY: u8 = 8;
const SWALLOWED_HOTKEY_MOUSE: u8 = 16;
const SWALLOWED_CATEGORY: u8 = 32;
const SWALLOWED_NATIVE_MOUSE: u8 = 64;
const SWALLOWED_NATIVE_KEY: u8 = 128;
static SWALLOWED: AtomicU8 = AtomicU8::new(0);

// Programme (Dateiname, klein), in denen die Torte zusätzlich zu Desktop und Explorer arbeitet.
static ALLOWED: RwLock<Vec<String>> = RwLock::new(Vec::new());
/// Startet den Verarbeitungs-Thread und den Hook-Thread.
pub fn start(app: AppHandle, settings: &Settings) {
    apply(settings);
    let (sender, receiver) = mpsc::channel();
    if SENDER.set(sender).is_err() {
        return;
    }
    thread::spawn(move || worker(&app, &receiver));
    thread::spawn(run_hooks);
}

/// Der Hook-Thread braucht eine Nachrichtenschleife, sonst bekommt Windows keine Antwort vom Hook.
fn run_hooks() {
    // SAFETY: Die Hook-Funktionen sind `extern "system"` und leben für das ganze Programm.
    unsafe {
        let Ok(module) = GetModuleHandleW(None) else {
            return;
        };
        let _mouse = SetWindowsHookExW(WH_MOUSE_LL, Some(mouse_proc), Some(module.into()), 0);
        let _keyboard =
            SetWindowsHookExW(WH_KEYBOARD_LL, Some(keyboard_proc), Some(module.into()), 0);
        let mut message = MSG::default();
        while GetMessageW(&mut message, None, 0, 0).as_bool() {
            let _ = TranslateMessage(&message);
            DispatchMessageW(&message);
        }
    }
}

fn send(message: Message) {
    if let Some(sender) = SENDER.get() {
        let _ = sender.send(message);
    }
}

/// Soll die Torte hier arbeiten? Nur auf dem Desktop, im Explorer und in erlaubten Programmen
/// (Texteditoren, eigene Liste). Überall sonst, etwa in Spielen, geht der Klick unverändert durch.
fn trigger_active_at(x: i32, y: i32) -> bool {
    let root = foreground::root_window_at(x, y);
    match foreground::classify(root) {
        Context::Explorer | Context::Desktop => true,
        // Im eigenen Einstellungsfenster geht die Torte zum Ausprobieren auf (siehe `open_menu`).
        Context::Other => {
            (MENU_IN_SETTINGS.load(Ordering::Relaxed) && foreground::is_settings_window(root))
                || foreground::exe_name(root).is_some_and(|name| program_allowed(&name))
        }
    }
}

fn program_allowed(exe_name: &str) -> bool {
    // `try_read` blockiert nie; im seltenen Fall einer Sperre gilt das Programm als nicht erlaubt.
    let Ok(allowed) = ALLOWED.try_read() else {
        return false;
    };
    allowed.iter().any(|name| name == exe_name)
}

/// Merkt sich, dass wir den Druck einer Taste verschluckt haben, damit auch das Loslassen
/// verschluckt wird. Ein Loslassen ohne verschluckten Druck geht dagegen normal durch.
fn swallow_down(bit: u8) -> bool {
    SWALLOWED.fetch_or(bit, Ordering::Relaxed);
    true
}

fn swallow_up(bit: u8) -> bool {
    SWALLOWED.fetch_and(!bit, Ordering::Relaxed) & bit != 0
}

fn key_is_down(virtual_key: u16) -> bool {
    // SAFETY: Reine Abfrage ohne Zeiger.
    unsafe { GetAsyncKeyState(i32::from(virtual_key)) < 0 }
}

/// Die geforderten Zusatztasten müssen gedrückt sein, nicht gewollte dürfen es nicht sein.
fn modifiers_match(wanted: u8) -> bool {
    let current = [
        (MOD_CTRL, key_is_down(VK_CONTROL.0)),
        (MOD_ALT, key_is_down(VK_MENU.0)),
        (MOD_SHIFT, key_is_down(VK_SHIFT.0)),
        (MOD_WIN, key_is_down(VK_LWIN.0) || key_is_down(VK_RWIN.0)),
    ];
    current
        .iter()
        .all(|&(bit, down)| down == (wanted & bit != 0))
}

/// Läuft im eigenen Thread: wartet bei „Rechtsklick halten“ auf Loslassen oder Ablauf der Zeit.
fn worker(app: &AppHandle, receiver: &mpsc::Receiver<Message>) {
    // UI Automation (Auswahl im Explorer) braucht COM auf genau diesem Thread.
    // SAFETY: Wird einmal pro Thread aufgerufen, bevor COM benutzt wird.
    let _ = unsafe { CoInitializeEx(None, COINIT_APARTMENTTHREADED) };
    while let Ok(message) = receiver.recv() {
        // Ein Fehler bei einer Nachricht beendet nicht den ganzen Thread, sonst ginge die Torte nie wieder auf.
        let _ = crate::crash::guarded(|| match message {
            Message::Category(slot) => select_category(app, slot),
            Message::NativeMenu => click_right(),
            Message::Open { x, y } => open_menu(app, x, y),
            Message::RightDown { x, y } => wait_for_hold(app, receiver, x, y),
            Message::RightUp => {}
        });
    }
}

/// Wählt die Profilkategorie, deren Tastenkombination gedrückt wurde.
fn select_category(app: &AppHandle, slot: usize) {
    let name = CATEGORY_NAMES
        .read()
        .ok()
        .and_then(|names| names.get(slot).cloned());
    if let Some(name) = name {
        crate::profiles::activate_from_tray(app, &name);
    }
}

/// Darf „Mehr …“ das Windows-Menü zeigen? Nicht, wenn der Rechtsklick ganz ersetzt ist.
pub fn native_menu_allowed() -> bool {
    TRIGGER.load(Ordering::Relaxed) != TRIGGER_RIGHT_CLICK
}

/// Prüft, worüber die Maus liegt, markiert dort ggf. die Datei und öffnet dann die Torte.
fn open_menu(app: &AppHandle, x: i32, y: i32) {
    let context = foreground::remember_window_at(x, y);
    // Über dem eigenen Einstellungsfenster ist es ein Probelauf: gewählte Button tun nichts.
    if foreground::is_settings_window(foreground::target_window()) {
        overlay::begin_trial();
    } else {
        overlay::end_trial();
    }
    let spot = match context {
        Context::Explorer | Context::Desktop => explorer::spot_at(x, y),
        Context::Other => Spot::Files,
    };
    let (has_item, can_paste) = match context {
        // Über Adressleiste und Textfeld wird nichts markiert.
        Context::Explorer | Context::Desktop if spot == Spot::Files => {
            (explorer::select_item_at(x, y), explorer::can_paste_files())
        }
        _ => (false, true),
    };
    // Ohne Konsole (Doppelklick, Verknüpfung) gibt es keine Fehlerausgabe; `eprintln!` würde dann
    // abstürzen. `writeln!` meldet den Fehler nur zurück, den wir hier bewusst ignorieren.
    #[cfg(debug_assertions)]
    {
        use std::io::Write;
        let _ = writeln!(
            std::io::stderr(),
            "[Torte] Fenster {context:?}, Datei unter der Maus: {has_item}"
        );
    }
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

fn wait_for_hold(app: &AppHandle, receiver: &mpsc::Receiver<Message>, x: i32, y: i32) {
    let hold = Duration::from_millis(u64::from(HOLD_MS.load(Ordering::Relaxed)));
    match receiver.recv_timeout(hold) {
        // Lange genug gehalten: Torte öffnen. Das spätere Loslassen schluckt der Hook.
        Err(RecvTimeoutError::Timeout) => open_menu(app, x, y),
        // Kurzer Klick: dem Programm den normalen Rechtsklick nachliefern.
        Ok(Message::RightUp) => click_right(),
        Ok(Message::Open { x, y }) => open_menu(app, x, y),
        Ok(Message::Category(slot)) => select_category(app, slot),
        Ok(Message::NativeMenu) => click_right(),
        Ok(Message::RightDown { .. }) | Err(RecvTimeoutError::Disconnected) => {}
    }
}

pub fn click_right() {
    let mouse_input = |flags| INPUT {
        r#type: INPUT_MOUSE,
        Anonymous: INPUT_0 {
            mi: MOUSEINPUT {
                dwFlags: flags,
                dwExtraInfo: OWN_INPUT_MARK,
                ..Default::default()
            },
        },
    };
    let inputs = [
        mouse_input(MOUSEEVENTF_RIGHTDOWN),
        mouse_input(MOUSEEVENTF_RIGHTUP),
    ];
    // SAFETY: `inputs` ist ein gültiges Feld, die Größe stimmt mit der Struktur überein.
    unsafe {
        SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
    }
}
