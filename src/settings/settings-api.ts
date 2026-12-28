import { invoke } from '@tauri-apps/api/core';
import type {
  PieAnimation,
  PieDisplay,
  PieExit,
  PieLayout,
  RingLook,
  RingText,
} from '../pie-menu/PieMenu.tsx';
import { isLinux } from '../platform.ts';

// Wer Einstellungen braucht, holt alles hier; Profile und Tasten liegen in eigenen Dateien.
export * from './hotkey-text.ts';
export * from './profiles-api.ts';

export const RING_TEXTS: readonly RingText[] = ['arc', 'buttonOuter', 'buttonInner', 'inside'];

export const EXITS: readonly PieExit[] = ['none', 'fade', 'shrink', 'spin'];

export const LAYOUTS: readonly PieLayout[] = ['center', 'inner'];

export const DISPLAYS: readonly PieDisplay[] = ['both', 'icons', 'text'];

// Die vier Auftritte der Torte plus „aus“, in der Reihenfolge der Auswahl.
export const ANIMATIONS: readonly PieAnimation[] = [
  'sweep',
  'pop',
  'fade',
  'spin',
  'zoom',
  'drop',
  'bounce',
  'wave',
  'none',
];

export type TriggerKind =
  'middleButton' | 'rightHold' | 'rightClick' | 'xButton1' | 'xButton2' | 'hotkey';

export type NativeTrigger =
  'none' | 'middleButton' | 'xButton1' | 'xButton2' | 'hotkey' | 'hotkeyMouse';

export interface Hotkey {
  readonly ctrl: boolean;
  readonly alt: boolean;
  readonly shift: boolean;
  readonly win: boolean;
  // `KeyboardEvent.code`, z. B. „KeyA“ oder „Space“.
  readonly key: string;
}

export type ThemeMode = 'system' | 'manual';

// Eigene Themes für den Modus „manual“; die Farben stehen in theme.css.
export const THEMES = [
  'light',
  'dark',
  'ocean',
  'forest',
  'sunset',
  'dracula',
  'nord',
  'monokai',
  'gruvbox',
] as const;
export type ThemeName = (typeof THEMES)[number];

export interface Settings {
  readonly trigger: TriggerKind;
  readonly holdMs: number;
  readonly hotkey: Hotkey;
  // Zweiter Auslöser, der das originale Windows-Menü öffnet.
  readonly nativeTrigger: NativeTrigger;
  readonly nativeHotkey: Hotkey;
  // Zusatztaste(n) plus Maustaste für den zweiten Auslöser „hotkeyMouse“.
  readonly nativeMouseHotkey: Hotkey;
  // Programme (Dateiname), in denen die Torte zusätzlich zu Desktop und Explorer arbeitet.
  readonly enabledPrograms: readonly string[];
  // Aussehen des Einstellungsfensters; „auto“ folgt Windows.
  readonly uiTheme: 'auto' | 'light' | 'dark';
  // Sprache der Oberfläche; „auto“ folgt Windows.
  readonly language: 'auto' | 'de' | 'en';
  // Felder, die nicht im Circle Menu erscheinen.
  readonly hiddenItems: readonly string[];
  // Geht das Circle Menu auch über dem Einstellungsfenster auf?
  readonly menuInSettings: boolean;
  // Nur unter KDE: Öffnet auch ein Rechtsklick auf den Desktop den Kreis?
  readonly desktopRightClick: boolean;
  // Kennungen der Stücke in der gewünschten Reihenfolge; leer heißt Standardreihenfolge.
  readonly sliceOrder: readonly string[];
  // Zeigt die Torte ein Stück „Einstellungen“? Standardmäßig aus.
  readonly showSettingsItem: boolean;
  // Zeigt die Torte den Button „Mehr …“, der das originale Windows-Menü öffnet? Standardmäßig an.
  readonly showMoreItem: boolean;
  // Echte Symbole der Favoriten-Programme in der Torte und in den Einstellungen zeigen.
  readonly favoriteIcons: boolean;
  // Breite der Trennstriche in Pixeln, ihre Farbart und die eigene Farbe (#rrggbb).
  readonly sliceDividerWidth: number;
  readonly sliceDividerColorMode: 'transparent' | 'theme' | 'custom';
  readonly sliceDividerColor: string;
  readonly themeMode: ThemeMode;
  readonly theme: ThemeName;
  readonly animation: PieAnimation;
  // Was ein Stück zeigt: Symbol und Text, nur Symbol oder nur Text.
  readonly sliceDisplay: PieDisplay;
  // Lage von Symbol und Text im Stück: mittig oder weg vom Rand.
  readonly sliceLayout: PieLayout;
  // Größe der Torte und der Beschriftung in Prozent (100 = Standard).
  readonly size: number;
  readonly labelSize: number;
  // Größe der Symbole in den Button in Prozent (100 = Standard).
  readonly iconSize: number;
  // Die Torte wächst mit der Schriftgröße, statt dass nur die Schrift wächst.
  readonly sizeFollowsLabel: boolean;
  readonly opacity: number;
  // Deckkraft von Symbolen und Texten, getrennt von der Fläche der Button.
  readonly contentOpacity: number;
  // Lücken zwischen den Button, damit sie klar getrennt aussehen.
  readonly sliceDividers: boolean;
  readonly animateAlways: boolean;
  // Sonnen- und Mondaufgang beim Wechsel zwischen Hell und Dunkel.
  readonly uiAnimation: boolean;
  // Mehrere Karten dürfen gleichzeitig offen sein; sonst ist immer nur eine offen.
  readonly multipleSections: boolean;
  // Nur zum Ausprobieren: ein dritter Außenring mit den installierten Webbrowsern.
  readonly devThirdRing: boolean;
  // Wie die Seiten des Einstellungsfensters angewählt werden: Reiter oben oder Liste links.
  // Kategorien auf der Seite „Profile“: untereinander oder nebeneinander.
  readonly profileLayout: 'stacked' | 'side';
  readonly trayCategoryMenu: 'submenu' | 'flat';
  readonly trayCategoryPosition: 'top' | 'bottom';
  // Tempo der Animation in Prozent; 100 ist der Standard, mehr ist schneller.
  readonly animationSpeeds: Record<string, number>;
  // Abgang nach der Wahl eines Buttons.
  readonly exitAnimation: PieExit;
  // Text der Programme im Außenring: am Rand entlang oder im Button.
  // Nur im Plugin gespeichert: eigenes Aussehen für den zweiten Ring; `null`: wie unter „Aussehen“.
  readonly favoritesRingLook?: RingLook | null;
  // Früher nur die Textlage; wird noch gelesen, bis das Aussehen neu gespeichert ist.
  readonly favoritesRingText?: RingText | null;
  // Nur im Plugin gespeichert: eigene Symbolgröße der Programme; `null`: wie unter „Aussehen“.
  readonly favoritesIconSize?: number | null;
  readonly ringText: RingText;
  // Schriftgröße des Bogentexts in Pixeln; mit `ringTextFit` richtet sie sich nach dem Button.
  readonly ringTextSize: number;
  // Eigene Schriftfarbe als #rrggbb; leer heißt: die Farbe des Themes.
  readonly textColor: string;
  // Rand um den Bogentext, damit er auf jedem Hintergrund lesbar bleibt.
  readonly textOutline: boolean;
  readonly ringTextFit: boolean;
  // Beim Kategorienwechsel im Tray: Änderungen verwerfen oder vorher ins aktive Profil sichern.
  readonly traySwitch: 'discard' | 'save';
  // Wurde schon nach der Desktop-Verknüpfung gefragt? Die Frage kommt nur einmal.
  readonly shortcutAsked: boolean;
  // Eigener Ordner für die Einstellungsprofile; leer heißt: im Konfigurationsordner des Programms.
  readonly profilesDir: string;
  // Favoriten-Programme: Die Mitte der Torte öffnet sie; Kategorien sind ein eigener Schalter.
  readonly favoritesEnabled: boolean;
  readonly favoritesCategoriesEnabled: boolean;
  // „center“: Mitte = zurück, „Schließen“ im Kreis; „circle“: beide im Kreis.
  readonly favoritesNav: 'center' | 'circle';
  readonly favoritesMarkDuplicates: boolean;
  readonly favoriteCategories: readonly string[];
  // Eigene Farbe je Kategorie (#rrggbb).
  readonly favoriteCategoryColors: Readonly<Record<string, string>>;
  readonly favoriteApps: readonly FavoriteApp[];
}

export interface FavoriteApp {
  readonly name: string;
  // Pfad zur Verknüpfung; gestartet wird nur, was in dieser Liste steht.
  readonly path: string;
  readonly categories: readonly string[];
  // Zusätzlich im äußeren Standardkreis zeigen, auch wenn das Programm in Kategorien liegt.
  readonly showOutside: boolean;
  // Name unter dem Symbol zeigen; ohne Angabe (ältere Dateien) gilt: ja.
  readonly showText?: boolean;
}

export interface InstalledApp {
  readonly name: string;
  readonly path: string;
}

export function listInstalledApps(): Promise<InstalledApp[]> {
  return invoke<InstalledApp[]>('list_installed_apps');
}

export const TRIGGERS: readonly TriggerKind[] = [
  'middleButton',
  'rightHold',
  'rightClick',
  'xButton1',
  'xButton2',
  'hotkey',
];

interface SystemProgram {
  readonly exe: string;
  readonly key: string;
}

// Programme, die das System selbst mitbringt. Die Namen kommen aus den Sprachdateien.
const WINDOWS_PROGRAMS: readonly SystemProgram[] = [
  { exe: 'notepad.exe', key: 'notepad' },
  { exe: 'wordpad.exe', key: 'wordpad' },
  { exe: 'mspaint.exe', key: 'paint' },
  { exe: 'windowsterminal.exe', key: 'terminal' },
  { exe: 'stickynotes.exe', key: 'stickyNotes' },
  { exe: 'snippingtool.exe', key: 'snippingTool' },
  // Der Rechner ist ein Store-Programm; sein echter Programmname ist CalculatorApp.exe.
  { exe: 'calculatorapp.exe', key: 'calculator' },
  { exe: 'msedge.exe', key: 'edge' },
];

// Die Programme von GNOME und KDE; die Seite zeigt nur, was davon installiert ist.
const LINUX_PROGRAMS: readonly SystemProgram[] = [
  { exe: 'gnome-text-editor', key: 'notepad' },
  { exe: 'gedit', key: 'notepad' },
  { exe: 'kate', key: 'notepad' },
  { exe: 'gnome-terminal', key: 'terminal' },
  { exe: 'konsole', key: 'terminal' },
  { exe: 'gnome-calculator', key: 'calculator' },
  { exe: 'kcalc', key: 'calculator' },
];

export const SYSTEM_PROGRAMS = isLinux ? LINUX_PROGRAMS : WINDOWS_PROGRAMS;

/** Namen bereinigen: klein, ohne Leerzeichen, unter Windows mit „.exe“; leer bedeutet ungültig. */
export function normalizeProgramName(input: string, linux = isLinux): string {
  const name = input.trim().toLowerCase();
  if (name === '') return '';
  return linux || name.includes('.') ? name : `${name}.exe`;
}

/** Programm ein- oder ausschalten; die Liste bleibt ohne Doppelte. */
export function toggleProgram(
  programs: readonly string[],
  exe: string,
  enabled: boolean,
): readonly string[] {
  const without = programs.filter((name) => name !== exe);
  return enabled ? [...without, exe] : without;
}

export function listKnownPrograms(): Promise<string[]> {
  return invoke<string[]>('list_known_programs');
}

/** Tempo der gewählten Animation in Prozent; ohne eigene Wahl 100. */
export function speedOf(settings: Pick<Settings, 'animation' | 'animationSpeeds'>): number {
  return settings.animationSpeeds[settings.animation] ?? 100;
}

/** Löst absichtlich einen Fehler aus, um das Fehlerfenster zu zeigen. */
export function crashTest(): Promise<void> {
  return invoke('crash_test');
}

/** Kantenlänge der Desktop-Symbole in Pixeln, so wie Windows sie gerade zeigt. */
export function desktopIconSize(): Promise<number> {
  return invoke<number>('desktop_icon_size');
}

export function desktopShortcutExists(): Promise<boolean> {
  return invoke<boolean>('desktop_shortcut_exists');
}

export function createDesktopShortcut(): Promise<void> {
  return invoke('create_desktop_shortcut');
}

export function settingsShortcutExists(): Promise<boolean> {
  return invoke<boolean>('settings_shortcut_exists');
}

export function createSettingsShortcut(): Promise<void> {
  return invoke('create_settings_shortcut');
}

export function removeSettingsShortcut(): Promise<void> {
  return invoke('remove_settings_shortcut');
}

export function quitShortcutExists(): Promise<boolean> {
  return invoke<boolean>('quit_shortcut_exists');
}

export function createQuitShortcut(): Promise<void> {
  return invoke('create_quit_shortcut');
}

export function removeQuitShortcut(): Promise<void> {
  return invoke('remove_quit_shortcut');
}

export function removeDesktopShortcut(): Promise<void> {
  return invoke('remove_desktop_shortcut');
}

export function loadSettings(): Promise<Settings> {
  return invoke<Settings>('get_settings');
}

export function storeSettings(settings: Settings): Promise<void> {
  return invoke('save_settings', { settings });
}
