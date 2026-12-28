//! Erkennt, über welchem Fenster die Maus beim Auslösen liegt: Explorer, Desktop oder etwas anderes,
//! und zu welchem Programm das Fenster gehört.

use std::{
    ffi::c_void,
    sync::atomic::{AtomicI32, AtomicIsize, Ordering},
};

use serde::Serialize;
use windows::{
    Win32::{
        Foundation::{CloseHandle, HWND, LPARAM, POINT},
        System::Threading::{
            OpenProcess, PROCESS_NAME_WIN32, PROCESS_QUERY_LIMITED_INFORMATION,
            QueryFullProcessImageNameW,
        },
        UI::WindowsAndMessaging::{
            EnumChildWindows, EnumWindows, GA_ROOT, GA_ROOTOWNER, GW_OWNER, GetAncestor,
            GetClassNameW, GetForegroundWindow, GetWindow, GetWindowTextLengthW,
            GetWindowThreadProcessId, IsWindowVisible, WindowFromPoint,
        },
    },
    core::{BOOL, PWSTR},
};

#[derive(Serialize, Clone, Copy, PartialEq, Eq, Debug)]
#[serde(rename_all = "camelCase")]
pub enum Context {
    Explorer,
    Desktop,
    Other,
}

// Fenster und Mausposition vom letzten Auslösen. Die Aktion kommt später, wenn die Torte schon
// zu ist, und muss wissen, wohin sie die Tasten schicken soll.
static TARGET: AtomicIsize = AtomicIsize::new(0);
static TARGET_X: AtomicI32 = AtomicI32::new(0);
static TARGET_Y: AtomicI32 = AtomicI32::new(0);

// Das Einstellungsfenster dieses Programms: Dort darf die Torte zum Ausprobieren aufgehen.
static SETTINGS_WINDOW: AtomicIsize = AtomicIsize::new(0);

pub fn set_settings_window(window: isize) {
    SETTINGS_WINDOW.store(window, Ordering::Relaxed);
}

pub fn is_settings_window(root: HWND) -> bool {
    let known = SETTINGS_WINDOW.load(Ordering::Relaxed);
    known != 0 && root.0 as isize == known
}

/// Das oberste Fenster unter dem Punkt (nicht ein Unterfenster wie ein Textfeld).
pub fn root_window_at(x: i32, y: i32) -> HWND {
    // SAFETY: Reine Abfrage mit einem Punkt; ungültige Fenster liefern einfach null.
    unsafe { GetAncestor(WindowFromPoint(POINT { x, y }), GA_ROOT) }
}

/// Das Fenster unter dem Punkt selbst (nicht das oberste Elternfenster), z. B. die Symbolliste.
pub fn window_at(x: i32, y: i32) -> HWND {
    // SAFETY: Reine Abfrage mit einem Punkt; ungültige Fenster liefern einfach null.
    unsafe { WindowFromPoint(POINT { x, y }) }
}

pub fn classify(root: HWND) -> Context {
    match class_name(root).as_str() {
        "CabinetWClass" => Context::Explorer,
        "Progman" | "WorkerW" => Context::Desktop,
        _ => Context::Other,
    }
}

/// Liegt das Fenster vorn? Ein eigener Dialog davor (Kopieren, Nachfrage) zählt dazu, und der
/// Desktop besteht aus mehreren Fenstern, die alle als derselbe gelten.
pub fn is_in_front(target: HWND) -> bool {
    // SAFETY: Reine Abfragen; ungültige Fenster liefern null.
    unsafe {
        let front = GetForegroundWindow();
        if front.0.is_null() || target.0.is_null() {
            return false;
        }
        GetAncestor(front, GA_ROOTOWNER) == GetAncestor(target, GA_ROOTOWNER)
            || (classify(front) == Context::Desktop && classify(target) == Context::Desktop)
    }
}

/// Merkt sich das Fenster unter der Maus und gibt zurück, was für eines es ist.
pub fn remember_window_at(x: i32, y: i32) -> Context {
    TARGET_X.store(x, Ordering::Relaxed);
    TARGET_Y.store(y, Ordering::Relaxed);
    let root = root_window_at(x, y);
    TARGET.store(root.0 as isize, Ordering::Relaxed);
    classify(root)
}

pub fn target_window() -> HWND {
    HWND(TARGET.load(Ordering::Relaxed) as *mut c_void)
}

pub fn target_point() -> (i32, i32) {
    (
        TARGET_X.load(Ordering::Relaxed),
        TARGET_Y.load(Ordering::Relaxed),
    )
}

/// Dateiname des Programms, z. B. „notepad.exe“, klein geschrieben. Fenster von Programmen mit
/// Adminrechten lassen sich ohne Adminrechte nicht abfragen und liefern `None`.
pub fn exe_name(window: HWND) -> Option<String> {
    let name = process_exe(window)?;
    if name == APP_FRAME_HOST {
        return Some(hosted_app_exe(window).unwrap_or(name));
    }
    Some(name)
}

// Store-Programme (Rechner, Haftnotizen …) laufen in einem Rahmen dieses Hosts. Das echte
// Programm steckt in einem Unterfenster, das einem anderen Prozess gehört.
const APP_FRAME_HOST: &str = "applicationframehost.exe";

struct HostedSearch {
    frame_exe: String,
    found: Option<String>,
}

fn hosted_app_exe(frame: HWND) -> Option<String> {
    let mut search = HostedSearch {
        frame_exe: APP_FRAME_HOST.to_owned(),
        found: None,
    };
    // SAFETY: `find_hosted_child` bekommt den Zeiger auf `search`, der während des Aufrufs lebt.
    unsafe {
        let _ = EnumChildWindows(
            Some(frame),
            Some(find_hosted_child),
            LPARAM(&raw mut search as isize),
        );
    }
    search.found
}

unsafe extern "system" fn find_hosted_child(child: HWND, lparam: LPARAM) -> BOOL {
    // SAFETY: lparam zeigt auf die `HostedSearch` aus `hosted_app_exe`.
    let search = unsafe { &mut *(lparam.0 as *mut HostedSearch) };
    match process_exe(child) {
        Some(name) if name != search.frame_exe => {
            search.found = Some(name);
            BOOL(0)
        }
        _ => BOOL(1),
    }
}

fn process_exe(window: HWND) -> Option<String> {
    let mut process_id = 0u32;
    // SAFETY: `process_id` ist ein gültiger Zeiger für die Dauer des Aufrufs.
    unsafe { GetWindowThreadProcessId(window, Some(&mut process_id)) };
    // SAFETY: Fordert nur das Mindestrecht zum Lesen des Dateinamens an.
    let process =
        unsafe { OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, process_id) }.ok()?;
    let mut buffer = [0u16; 260];
    let mut length = buffer.len() as u32;
    // SAFETY: Der Puffer ist gültig, `length` gibt seine Größe an.
    let result = unsafe {
        QueryFullProcessImageNameW(
            process,
            PROCESS_NAME_WIN32,
            PWSTR(buffer.as_mut_ptr()),
            &mut length,
        )
    };
    // SAFETY: Das Handle stammt aus `OpenProcess` oben.
    let _ = unsafe { CloseHandle(process) };
    result.ok()?;
    let path = String::from_utf16_lossy(&buffer[..length as usize]);
    path.rsplit('\\').next().map(str::to_lowercase)
}

/// Programme mit sichtbarem Fenster, für die Auswahl im Einstellungsfenster.
pub fn visible_program_names() -> Vec<String> {
    let mut names: Vec<String> = Vec::new();
    // SAFETY: `collect_window` bekommt den Zeiger auf `names`, der während des Aufrufs lebt.
    unsafe {
        let _ = EnumWindows(Some(collect_window), LPARAM(&raw mut names as isize));
    }
    names.sort();
    names.dedup();
    names
}

unsafe extern "system" fn collect_window(window: HWND, lparam: LPARAM) -> BOOL {
    // SAFETY: lparam zeigt auf den `Vec<String>` aus `visible_program_names`.
    let names = unsafe { &mut *(lparam.0 as *mut Vec<String>) };
    // Nur echte Fenster: sichtbar, mit Titel, ohne Besitzer (keine Dialoge und Hilfsfenster).
    // SAFETY: Reine Abfragen mit einem Fensterhandle von Windows.
    let is_main_window = unsafe {
        IsWindowVisible(window).as_bool()
            && GetWindowTextLengthW(window) > 0
            && GetWindow(window, GW_OWNER).is_err_or_null()
    };
    if is_main_window && let Some(name) = exe_name(window) {
        names.push(name);
    }
    BOOL(1)
}

trait OwnerCheck {
    fn is_err_or_null(&self) -> bool;
}

impl OwnerCheck for windows::core::Result<HWND> {
    fn is_err_or_null(&self) -> bool {
        self.as_ref().map_or(true, |owner| owner.0.is_null())
    }
}

fn class_name(window: HWND) -> String {
    let mut buffer = [0u16; 64];
    // SAFETY: Der Puffer ist gültig und Windows schreibt höchstens seine Länge.
    let length = unsafe { GetClassNameW(window, &mut buffer) };
    String::from_utf16_lossy(&buffer[..usize::try_from(length).unwrap_or(0)])
}
