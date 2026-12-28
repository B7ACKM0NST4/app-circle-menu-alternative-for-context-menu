//! Einstellungen laden und speichern. Die Datei liegt im Konfigurationsordner der App.

use std::{collections::HashMap, fs, path::PathBuf};

use crate::{names, safe_file};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};

#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Eq, Debug)]
#[serde(rename_all = "camelCase")]
pub enum Trigger {
    MiddleButton,
    RightHold,
    /// Jeder Rechtsklick öffnet die Torte; das Windows-Menü ist gesperrt, solange das Programm läuft.
    RightClick,
    XButton1,
    XButton2,
    Hotkey,
}

/// Tastenkombination; `key` ist der `KeyboardEvent.code` aus dem Browser (z. B. "KeyA", "Space").
#[derive(Serialize, Deserialize, Clone, PartialEq, Eq, Debug)]
#[serde(rename_all = "camelCase")]
pub struct Hotkey {
    pub ctrl: bool,
    pub alt: bool,
    pub shift: bool,
    pub win: bool,
    pub key: String,
}

#[derive(Serialize, Deserialize, Clone, PartialEq, Debug)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub trigger: Trigger,
    /// Wie lange der rechte Mausknopf gehalten werden muss, bevor die Torte aufgeht.
    pub hold_ms: u32,
    pub hotkey: Hotkey,
    /// Nur unter KDE: Öffnet auch ein Rechtsklick auf den Desktop die Torte? Standardmäßig an.
    pub desktop_right_click: bool,
    /// Zweiter Auslöser, der das Windows-Menü öffnet: none, middleButton, xButton1, xButton2, hotkey oder hotkeyMouse.
    pub native_trigger: String,
    /// Tastenkombination für `native_trigger` „hotkey“; sie braucht mindestens eine Zusatztaste.
    pub native_hotkey: Hotkey,
    /// Kombination aus Zusatztaste und Maustaste für `native_trigger` „hotkeyMouse“ (`key` ist „Mouse…“).
    pub native_mouse_hotkey: Hotkey,
    /// Programme (Dateiname, klein), in denen die Torte zusätzlich zu Desktop und Explorer arbeitet.
    pub enabled_programs: Vec<String>,
    /// Geht die Torte auch über dem eigenen Einstellungsfenster auf (zum Ausprobieren)?
    pub menu_in_settings: bool,
    /// Aussehen des Einstellungsfensters: auto (wie Windows), light oder dark.
    pub ui_theme: String,
    /// Sprache der Oberfläche: auto (wie Windows), de oder en.
    pub language: String,
    /// Kennungen der Felder, die nicht im Kreis erscheinen.
    pub hidden_items: Vec<String>,
    /// Reihenfolge der Stücke als Kennungen; leer heißt Standardreihenfolge.
    pub slice_order: Vec<String>,
    /// Zeigt die Torte ein Stück „Einstellungen“? Standardmäßig aus.
    pub show_settings_item: bool,
    /// Zeigt die Torte den Button „Mehr …“, der das originale Windows-Menü öffnet? Standardmäßig an.
    pub show_more_item: bool,
    /// Zeigt die Torte bei Favoriten das echte Symbol des Programms? Standardmäßig an.
    pub favorite_icons: bool,
    /// Breite der Trennstriche zwischen den Buttons in Pixeln.
    pub slice_divider_width: u32,
    /// Farbe der Trennstriche: „transparent“, „theme“ oder „custom“.
    pub slice_divider_color_mode: String,
    /// Eigene Farbe der Trennstriche als „#rrggbb“, wenn der Modus „custom“ ist.
    pub slice_divider_color: String,
    pub theme_mode: ThemeMode,
    /// Name des eigenen Themes, wenn `theme_mode` „manual“ ist.
    pub theme: String,
    /// Wie die Torte beim Öffnen erscheint: sweep, pop, fade, spin oder none.
    pub animation: String,
    /// Was ein Stück zeigt: both, icons oder text.
    pub slice_display: String,
    /// Lage von Symbol und Text im Stück: inner (weg vom Rand) oder center.
    pub slice_layout: String,
    /// Größe der Torte in Prozent (100 = Standard).
    pub size: u32,
    /// Größe der Beschriftung in Prozent (100 = Standard).
    pub label_size: u32,
    /// Größe der Symbole in den Button in Prozent (100 = Standard).
    pub icon_size: u32,
    /// Die Torte wächst mit der Schriftgröße, statt dass nur die Schrift wächst.
    pub size_follows_label: bool,
    /// Deckkraft der Stückflächen in Prozent (100 = undurchsichtig); Symbole und Text bleiben scharf.
    pub opacity: u32,
    /// Deckkraft von Symbolen und Texten der Button in Prozent, getrennt von der Fläche.
    pub content_opacity: u32,
    /// Feine Lücken zwischen den Button, damit man sie deutlich voneinander unterscheidet.
    pub slice_dividers: bool,
    /// Torte auch bewegen, wenn Windows „Animationen anzeigen“ ausgeschaltet hat (sonst bleibt sie dann still).
    pub animate_always: bool,
    /// Sonnen- und Mondaufgang beim Wechsel zwischen Hell und Dunkel.
    pub ui_animation: bool,
    /// Mehrere Karten dürfen gleichzeitig offen sein; sonst ist immer nur eine offen.
    #[serde(alias = "openAllSections")]
    pub multiple_sections: bool,
    /// Nur zum Ausprobieren: ein dritter Außenring mit den installierten Webbrowsern.
    pub dev_third_ring: bool,
    /// Kategorien auf der Seite „Profile“: stacked (untereinander) oder side (nebeneinander).
    pub profile_layout: String,
    /// Profilkategorien im Tray-Menü: submenu (Untermenü) oder flat (direkt im Menü).
    pub tray_category_menu: String,
    /// Profilkategorien im Tray-Menü: top (über Einstellungen und Beenden) oder bottom (darunter).
    pub tray_category_position: String,
    /// Tempo je Animation in Prozent (100 = Standard, mehr = schneller); fehlt ein Eintrag, gilt 100.
    pub animation_speeds: HashMap<String, f64>,
    /// Abgang nach der Wahl eines Buttons: none, fade, shrink oder spin.
    pub exit_animation: String,
    /// Text der Programme im Außenring: arc (am äußeren Rand entlang) oder inside (im Button).
    pub ring_text: String,
    /// Schriftgröße des Bogentexts in Pixeln (bei fester Größe).
    pub ring_text_size: u32,
    /// Eigene Schriftfarbe als #rrggbb; leer heißt: die Farbe des Themes.
    pub text_color: String,
    /// Rand um den Bogentext, damit er auf jedem Hintergrund lesbar bleibt.
    pub text_outline: bool,
    /// Bogentext passt seine Größe an die Breite des Buttons an, statt eine feste Größe zu nutzen.
    pub ring_text_fit: bool,
    /// Beim Kategorienwechsel im Tray: discard (Änderungen verwerfen) oder save (vorher ins aktive
    /// Profil speichern).
    pub tray_switch: String,
    /// Wurde schon gefragt, ob eine Desktop-Verknüpfung angelegt werden soll? Die Frage kommt nur einmal.
    pub shortcut_asked: bool,
    /// Eigener Ordner für die Einstellungsprofile; leer heißt: im Konfigurationsordner des Programms.
    pub profiles_dir: String,
    /// Zeigt die Mitte der Torte die Favoriten-Programme? Standardmäßig aus.
    pub favorites_enabled: bool,
    /// Favoriten in selbst benannten Kategorien ordnen (innerer Kreis = Kategorien).
    pub favorites_categories_enabled: bool,
    /// Wo „Zurück“ und „Schließen“ stehen: center (Mitte = zurück) oder circle (beide im Kreis).
    pub favorites_nav: String,
    /// Programme, die mehrfach vorkommen, mit „×Anzahl“ kennzeichnen.
    pub favorites_mark_duplicates: bool,
    pub favorite_categories: Vec<String>,
    /// Eigene Farbe je Kategorie als „#rrggbb“ (Kategoriename → Farbe); ohne Eintrag gilt die Standardfarbe.
    pub favorite_category_colors: HashMap<String, String>,
    pub favorite_apps: Vec<FavoriteApp>,
}

/// Ein Favorit: eine Startmenü-Verknüpfung oder Programmdatei, optional in Kategorien einsortiert.
#[derive(Serialize, Deserialize, Clone, PartialEq, Eq, Debug)]
#[serde(rename_all = "camelCase")]
pub struct FavoriteApp {
    pub name: String,
    /// Pfad zur Verknüpfung oder Programmdatei; wird nur noch gelesen, damit das Favoriten-Plugin sie übernehmen kann.
    pub path: String,
    #[serde(default)]
    pub categories: Vec<String>,
    /// Zusätzlich im äußeren Standardkreis zeigen, auch wenn das Programm in Kategorien liegt.
    #[serde(default = "default_true")]
    pub show_outside: bool,
    /// Den Namen unter dem Symbol zeigen oder nur das Symbol.
    #[serde(default = "default_true")]
    pub show_text: bool,
}

const fn default_true() -> bool {
    true
}

/// Soll das Aussehen dem Windows-Design folgen oder ein eigenes Theme gelten?
#[derive(Serialize, Deserialize, Clone, Copy, PartialEq, Eq, Debug)]
#[serde(rename_all = "camelCase")]
pub enum ThemeMode {
    System,
    Manual,
}

/// Tempo einzelner Auftritte ab Werk; alle übrigen laufen mit 100 Prozent.
fn default_speeds() -> HashMap<String, f64> {
    [
        ("sweep", 91.954),
        ("fade", 50.0),
        ("drop", 50.0),
        ("bounce", 80.0),
    ]
    .map(|(name, speed)| (name.to_string(), speed))
    .into()
}

/// Der Texteditor des Systems: das einzige Programm, in dem der Kreis ab Werk arbeitet.
const DEFAULT_PROGRAM: &str = if cfg!(windows) {
    "notepad.exe"
} else {
    "gnome-text-editor"
};

impl Default for Settings {
    fn default() -> Self {
        Self {
            trigger: Trigger::RightClick,
            hold_ms: 400,
            hotkey: Hotkey {
                ctrl: true,
                alt: true,
                shift: false,
                win: false,
                key: "Space".into(),
            },
            native_trigger: "none".into(),
            native_hotkey: Hotkey {
                ctrl: true,
                alt: false,
                shift: true,
                win: false,
                key: "Space".into(),
            },
            native_mouse_hotkey: Hotkey {
                ctrl: true,
                alt: false,
                shift: false,
                win: false,
                key: "MouseMiddle".into(),
            },
            enabled_programs: vec![DEFAULT_PROGRAM.into()],
            menu_in_settings: false,
            desktop_right_click: true,
            ui_theme: "auto".into(),
            language: "auto".into(),
            hidden_items: Vec::new(),
            slice_order: Vec::new(),
            show_settings_item: false,
            show_more_item: true,
            favorite_icons: true,
            slice_divider_width: 4,
            slice_divider_color_mode: "theme".into(),
            slice_divider_color: "#ffffff".into(),
            theme_mode: ThemeMode::System,
            theme: "dark".into(),
            animation: "sweep".into(),
            slice_display: "both".into(),
            slice_layout: "center".into(),
            size: 100,
            label_size: 100,
            icon_size: 100,
            size_follows_label: false,
            opacity: 100,
            content_opacity: 100,
            slice_dividers: false,
            animate_always: true,
            ui_animation: true,
            multiple_sections: false,
            dev_third_ring: false,
            profile_layout: "stacked".into(),
            tray_category_menu: "submenu".into(),
            tray_category_position: "bottom".into(),
            animation_speeds: default_speeds(),
            exit_animation: "none".into(),
            ring_text: "inside".into(),
            ring_text_size: 11,
            text_color: String::new(),
            text_outline: true,
            ring_text_fit: false,
            tray_switch: "discard".into(),
            shortcut_asked: false,
            profiles_dir: String::new(),
            favorites_enabled: false,
            favorites_categories_enabled: false,
            favorites_nav: "center".into(),
            favorites_mark_duplicates: true,
            favorite_categories: Vec::new(),
            favorite_category_colors: HashMap::new(),
            favorite_apps: Vec::new(),
        }
    }
}

/// Die Werkseinstellungen. Was nicht zu den Einstellungen selbst gehört, bleibt: der Ordner der
/// Profile (sonst wären sie scheinbar weg), die schon beantwortete Frage nach der Verknüpfung und die
/// Favoriten aus früheren Versionen.
pub fn factory_settings(current: Settings) -> Settings {
    Settings {
        profiles_dir: current.profiles_dir,
        shortcut_asked: current.shortcut_asked,
        favorite_categories: current.favorite_categories,
        favorite_category_colors: current.favorite_category_colors,
        favorite_apps: current.favorite_apps,
        ..Settings::default()
    }
}

/// Setzt alles zurück und meldet dem Einstellungsfenster die neuen Werte.
#[tauri::command]
pub fn reset_settings(app: AppHandle) -> Result<(), String> {
    let next = factory_settings(load(&app));
    commit(&app, &next)?;
    app.emit("settings:replaced", &next)
        .map_err(|e| e.to_string())
}

fn settings_path(app: &AppHandle) -> Option<PathBuf> {
    crate::data_dir::data_dir(app).map(|dir| dir.join("settings.json"))
}

/// Fehlende oder kaputte Datei ergibt die Standardwerte, damit der Start nie daran scheitert.
pub fn load(app: &AppHandle) -> Settings {
    let mut settings: Settings = settings_path(app)
        .and_then(|path| fs::read_to_string(path).ok())
        .and_then(|text| serde_json::from_str(&text).ok())
        .unwrap_or_default();
    // Früher stand der Rechner als „calc.exe“ in der Liste, sein echter Name ist ein anderer.
    for name in &mut settings.enabled_programs {
        if name == "calc.exe" {
            "calculatorapp.exe".clone_into(name);
        }
        // Einstellungen, die von der Windows-Fassung stammen, nennen noch deren Editor.
        if cfg!(target_os = "linux") && name == "notepad.exe" {
            DEFAULT_PROGRAM.clone_into(name);
        }
    }
    settings
}

/// Speichert die Einstellungen, übergibt sie dem Hook und meldet sie dem Overlay.
pub fn commit(app: &AppHandle, settings: &Settings) -> Result<(), String> {
    save(app, settings)?;
    crate::hook::apply(settings);
    crate::names::set_language(&settings.language);
    crate::set_window_titles(app);
    // Die Tray-Optionen für die Kategorien ändern das Rechtsklickmenü.
    crate::tray::refresh(app);
    // Ein anderer Speicherort der Profile bringt andere Kategorien mit anderen Kombinationen.
    crate::profiles::sync_hotkeys(app);
    // Das Overlay übernimmt Reihenfolge und Theme sofort, ohne neu zu laden.
    app.emit("settings:changed", settings)
        .map_err(|e| e.to_string())
}

pub fn save(app: &AppHandle, settings: &Settings) -> Result<(), String> {
    let path = settings_path(app).ok_or(names::tr(
        "Kein Konfigurationsordner",
        "No configuration folder",
    ))?;
    if let Some(dir) = path.parent() {
        fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    let text = serde_json::to_string_pretty(settings).map_err(|e| e.to_string())?;
    // Eine unlesbare Datei hat beim Start nur die Standardwerte geliefert; sie wird aufgehoben.
    if fs::read(&path).is_ok_and(|old| serde_json::from_slice::<Settings>(&old).is_err()) {
        safe_file::set_aside(&path).map_err(|e| e.to_string())?;
    }
    safe_file::write(&path, &text).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn factory_settings_keep_the_profiles() {
        let changed = Settings {
            profiles_dir: r"D:\Profile".into(),
            size: 150,
            language: "en".into(),
            ..Settings::default()
        };
        let reset = factory_settings(changed);
        assert_eq!(reset.profiles_dir, r"D:\Profile");
        assert_eq!(reset.size, 100);
        assert_eq!(reset.language, "auto");
    }
}
