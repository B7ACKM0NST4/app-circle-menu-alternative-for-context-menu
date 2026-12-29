//! Der Kreis unter KDE mit Wayland: vom Druck der Tastenkombination bis zur Aktion.

use std::{
    sync::{
        Mutex, PoisonError,
        mpsc::{self, Receiver},
    },
    thread,
    time::{Duration, Instant},
};

use tauri::AppHandle;

use crate::{
    actions, dolphin,
    explorer::{self, Spot},
    foreground::{self, Context},
    input, kde_desktop, kwin,
    kwin::{Report, Shortcut, Window},
    launcher, names, newfile,
    overlay::{self, MenuContext},
    settings::{Hotkey, Settings},
    x11::{self, X11},
};

/// Der Name, unter dem KWin die eigenen Fenster kennt.
const OWN_CLASS: &str = "circle-menu-alternative-for-context-menu";
// So lange braucht das Fenster darunter höchstens, bis es wieder vorn ist.
const FOCUS_LIMIT: Duration = Duration::from_millis(800);
// Meist kommt es von selbst zurück.
const FOCUS_RETURN: Duration = Duration::from_millis(250);
const FOCUS_POLL: Duration = Duration::from_millis(20);
const KEY_DELAY: Duration = Duration::from_millis(60);
// So schnell erscheint die Frage von KDE, wenn das Programm noch keine Erlaubnis hat.
const QUESTION_DELAY: Duration = Duration::from_millis(500);
// So viel Zeit bleibt, um sie zu beantworten.
const ANSWER_LIMIT: Duration = Duration::from_secs(60);

struct State {
    settings: Settings,
    categories: Vec<(String, Hotkey)>,
    target: Report,
    /// Hat KDE nachgestellte Tasten schon einmal durchgelassen?
    input_allowed: bool,
}

static STATE: Mutex<Option<State>> = Mutex::new(None);

fn with_state<T>(read: impl FnOnce(&mut State) -> T) -> T {
    let mut state = STATE.lock().unwrap_or_else(PoisonError::into_inner);
    read(state.get_or_insert_with(|| State {
        settings: Settings::default(),
        categories: Vec::new(),
        target: Report::default(),
        input_allowed: false,
    }))
}

pub fn start(app: AppHandle, settings: &Settings) {
    explorer::enable_accessibility();
    let (sender, receiver) = mpsc::channel();
    if let Err(error) = kwin::listen(sender) {
        launcher::note(&format!(
            "KWin ist nicht erreichbar, der Kreis bleibt zu: {error}"
        ));
        return;
    }
    kde_desktop::load();
    apply(settings);
    thread::spawn(move || worker(&app, &receiver));
}

pub fn stop() {
    kde_desktop::unload();
    kwin::stop();
    explorer::restore_accessibility();
}

pub fn apply(settings: &Settings) {
    kde_desktop::set_right_click(settings.desktop_right_click);
    with_state(|state| state.settings = settings.clone());
    register();
}

pub fn set_category_hotkeys(entries: &[(String, Hotkey)]) {
    with_state(|state| state.categories = entries.to_vec());
    register();
}

fn register() {
    let (shortcuts, programs) =
        with_state(|state| (shortcuts(state), programs_to_activate(&state.settings)));
    let _ = kwin::register(&shortcuts, &programs);
}

/// Der Auslöser steht immer an erster Stelle, danach kommen die Profilkategorien.
fn shortcuts(state: &State) -> Vec<Shortcut> {
    let app = names::APP_NAME;
    let open = Shortcut {
        id: "CircleMenu-open".into(),
        title: app.to_string(),
        hotkey: trigger(&state.settings),
    };
    let categories = state
        .categories
        .iter()
        .enumerate()
        .map(|(slot, (name, hotkey))| Shortcut {
            id: format!("CircleMenu-category-{slot}"),
            title: format!("{app}: {name}"),
            hotkey: hotkey.clone(),
        });
    [open].into_iter().chain(categories).collect()
}

/// Maustasten kann das Programm hier nicht abfangen. Ist so ein Auslöser eingestellt, zum Beispiel in
/// einem Profil von Windows, gilt die Kombination ab Werk.
fn trigger(settings: &Settings) -> Hotkey {
    if kwin::key_sequence(&settings.hotkey).is_some() {
        settings.hotkey.clone()
    } else {
        Settings::default().hotkey
    }
}

fn programs_to_activate(settings: &Settings) -> Vec<String> {
    foreground::file_managers()
        .map(str::to_owned)
        .chain(enabled_programs(settings))
        .collect()
}

fn enabled_programs(settings: &Settings) -> Vec<String> {
    let mut names: Vec<String> = settings
        .enabled_programs
        .iter()
        .map(|name| name.trim().to_lowercase())
        .collect();
    // „Texteditor“ steht in der Liste für den von GNOME; KDE bringt andere mit.
    if names.iter().any(|name| name == "gnome-text-editor") {
        names.extend(["kate", "kwrite"].map(str::to_owned));
    }
    names
}

fn worker(app: &AppHandle, reports: &Receiver<Report>) {
    while let Ok(report) = reports.recv() {
        // Ein Fehler bei einem Druck beendet nicht den ganzen Thread, sonst ginge der Kreis nie
        // wieder auf.
        let _ = crate::crash::guarded(|| handle(app, report));
    }
}

fn handle(app: &AppHandle, report: Report) {
    match report.shortcut.checked_sub(1) {
        None => open_menu(app, report),
        Some(slot) => {
            let name = with_state(|state| state.categories.get(slot).map(|(name, _)| name.clone()));
            if let Some(name) = name {
                crate::profiles::activate_from_tray(app, &name);
            }
        }
    }
}

fn classify(window: &Window) -> Context {
    if window.is_desktop {
        Context::Desktop
    } else if foreground::is_file_manager_name(&window.class) {
        Context::Explorer
    } else {
        Context::Other
    }
}

/// In anderen Programmen geht der Kreis nur auf, wenn sie ausgewählt sind.
fn is_allowed(window: &Window) -> bool {
    match classify(window) {
        Context::Explorer => return true,
        // Ohne die Erweiterung wären dort fast alle Felder ohne Wirkung.
        Context::Desktop => return kde_desktop::is_available(),
        Context::Other => {}
    }
    let mut own_names = vec![window.class.clone()];
    // KDE-Programme heißen „org.kde.kate“, in der Liste stehen sie als „kate“.
    own_names.extend(window.class.rsplit('.').next().map(str::to_owned));
    own_names.extend(foreground::exe_name_of(window.process_id));
    with_state(|state| {
        (window.class == OWN_CLASS && state.settings.menu_in_settings)
            || enabled_programs(&state.settings)
                .iter()
                .any(|name| own_names.contains(name))
    })
}

fn open_menu(app: &AppHandle, report: Report) {
    let window = report.window.clone();
    if !is_allowed(&window) {
        return;
    }
    // Über dem eigenen Einstellungsfenster ist es ein Probelauf: gewählte Felder tun nichts.
    if window.class == OWN_CLASS {
        overlay::begin_trial();
    } else {
        overlay::end_trial();
    }
    let context = classify(&window);
    let (x, y) = (report.x, report.y);
    if context == Context::Desktop && !report.selected && !kde_desktop::select(x, y) {
        return;
    }
    with_state(|state| state.target = report);
    let (spot, has_item) = match context {
        Context::Other => (Spot::Files, false),
        Context::Desktop => (Spot::Files, explorer::is_desktop_item_at(&window, x, y)),
        Context::Explorer => explorer::select_in_window(&window, x - window.left, y - window.top),
    };
    // Andere Dateimanager geben keine Auskunft; dort bleibt „Einfügen“ immer wählbar.
    let can_paste = spot != Spot::Files
        || !dolphin::is_dolphin(&window)
        || kwin::bus().is_some_and(|bus| dolphin::can_paste(&bus, &window));
    let menu = MenuContext {
        context,
        spot,
        has_item,
        can_paste,
        can_redo: context != Context::Desktop,
        native_menu: true,
    };
    overlay::show_at(app, x, y, menu);
}

/// Führt die Aktion in dem Fenster aus, über dem der Kreis geöffnet wurde.
pub fn run_action(action: &str) {
    let target = with_state(|state| state.target.clone());
    // Ein anderes Fenster darf nie getroffen werden, sonst würde dort gelöscht oder eingefügt.
    if !bring_to_front(&target.window) {
        return;
    }
    if target.window.is_desktop {
        kde_desktop::run(&target.window, target.x, target.y, action);
        return;
    }
    if dolphin::is_dolphin(&target.window)
        && let Some(bus) = kwin::bus()
        && dolphin::run(&bus, &target.window, action)
    {
        return;
    }
    if action == "newText" || action.starts_with("newFile:") {
        create_file(&target.window, action);
        return;
    }
    let Some(x11) = x11::shared() else {
        return;
    };
    if !ask_for_input(x11, &target.window) {
        return;
    }
    match action {
        // Ein nachgestellter Klick träfe die Stelle, an der die Maus jetzt steht, nicht die Datei.
        "more" => input::send_shortcut(x11, &[], input::MENU),
        "copyAddress" => actions::copy_address(x11),
        "pasteAddress" => actions::paste_address(x11),
        _ => {
            if let Some((modifiers, key)) = actions::shortcut(action) {
                input::send_shortcut(x11, modifiers, key);
            }
        }
    }
}

/// Legt die Datei an und beginnt in Dolphin gleich das Umbenennen.
fn create_file(window: &Window, action: &str) {
    let Some(bus) = kwin::bus() else {
        return;
    };
    let Some(folder) = dolphin::folder(&bus, window) else {
        return;
    };
    let created = match action.strip_prefix("newFile:") {
        Some(template) => newfile::create_from_template_in(&folder, template),
        None => newfile::create_text_document_in(&folder),
    };
    if let Some(name) = created
        && explorer::select_named_in(window, &name)
    {
        dolphin::run(&bus, window, "rename");
    }
}

fn bring_to_front(window: &Window) -> bool {
    wait_until_active(window, FOCUS_RETURN)
        || (kwin::activate(window).is_ok() && wait_until_active(window, FOCUS_LIMIT))
}

fn wait_until_active(window: &Window, limit: Duration) -> bool {
    let is_active = || !window.id.is_empty() && kwin::active_window() == window.id;
    let started = Instant::now();
    while started.elapsed() < limit {
        thread::sleep(FOCUS_POLL);
        if is_active() {
            // Das Fenster ist vorn, aber sein Programm muss den Fokus auch noch verarbeiten.
            thread::sleep(KEY_DELAY);
            return is_active();
        }
    }
    false
}

/// KDE fragt beim ersten Mal, ob das Programm Tasten senden darf. Eine wirkungslose Taste löst die
/// Frage aus, damit die eigentliche nicht im Fragefenster landet.
fn ask_for_input(x11: &X11, target: &Window) -> bool {
    if with_state(|state| state.input_allowed) {
        return true;
    }
    input::send_shortcut(x11, &[], input::SHIFT);
    thread::sleep(QUESTION_DELAY);
    let ready = kwin::active_window() == target.id || wait_until_active(target, ANSWER_LIMIT);
    with_state(|state| state.input_allowed = ready);
    ready
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mouse_triggers_fall_back_to_the_default_combination() {
        let mut settings = Settings::default();
        settings.hotkey.key = "MouseMiddle".into();
        assert_eq!(trigger(&settings), Settings::default().hotkey);
        settings.hotkey.key = "KeyQ".into();
        assert_eq!(trigger(&settings).key, "KeyQ");
    }

    #[test]
    fn desktop_and_file_manager_are_recognized() {
        let window = |class: &str, is_desktop| Window {
            class: class.into(),
            is_desktop,
            ..Window::default()
        };
        assert_eq!(classify(&window("plasmashell", true)), Context::Desktop);
        // Leisten gehören auch zu plasmashell, sind aber kein Desktop.
        assert_eq!(classify(&window("plasmashell", false)), Context::Other);
        assert_eq!(
            classify(&window("org.kde.dolphin", false)),
            Context::Explorer
        );
    }
}
