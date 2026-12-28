// Profile und ihre Kategorien: Aufbau und Aufrufe an das Programm.
import { invoke } from '@tauri-apps/api/core';
import type { Hotkey, Settings } from './settings-api.ts';

export interface Profile {
  readonly name: string;
  readonly settings: Settings;
  // Sekunden seit 1970; bestimmt das „zuletzt gespeicherte“ Profil.
  readonly savedAt: number;
}

export interface ProfileCategory {
  readonly name: string;
  readonly profiles: readonly Profile[];
  // Das Profil mit Sternchen; null heißt: immer das zuletzt gespeicherte.
  readonly starred: string | null;
  // Tastenkombination, die diese Kategorie wählt; null heißt: keine.
  readonly hotkey: Hotkey | null;
}

/** Vorschlag für die n-te Kategorie (ab 0): Strg+Umschalt+Alt+Ziffer. Die Ziffern 1–9 reichen für neun. */
export function suggestCategoryHotkey(index: number): Hotkey {
  return { ctrl: true, alt: true, shift: true, win: false, key: `Digit${String(index + 1)}` };
}

export function sameHotkey(a: Hotkey, b: Hotkey): boolean {
  return (
    a.ctrl === b.ctrl &&
    a.alt === b.alt &&
    a.shift === b.shift &&
    a.win === b.win &&
    a.key === b.key
  );
}

export interface ProfileStore {
  readonly categories: readonly ProfileCategory[];
  // Die Kategorie, die im Tray gerade gewählt ist.
  readonly active: string;
}

/** Das Profil, das für die Kategorie gilt: das mit Sternchen, sonst das zuletzt gespeicherte. */
export function effectiveProfile(category: ProfileCategory): Profile | undefined {
  const pinned = category.profiles.find((profile) => profile.name === category.starred);
  if (pinned !== undefined) return pinned;
  return category.profiles.reduce<Profile | undefined>(
    (latest, profile) =>
      latest === undefined || profile.savedAt >= latest.savedAt ? profile : latest,
    undefined,
  );
}

// Der Ordner geht bei jedem Aufruf mit, leer heißt: im Konfigurationsordner des Programms.
export function profileStore(dir: string): Promise<ProfileStore> {
  return invoke<ProfileStore>('profile_store', { dir });
}

export function saveProfile(
  dir: string,
  category: string,
  name: string,
  settings: Settings,
): Promise<ProfileStore> {
  return invoke<ProfileStore>('save_profile', { dir, category, name, settings });
}

/** `keepBackup`: Das Profil bleibt in einer Sicherungsdatei, sonst ist es ganz vom Computer weg. */
export function deleteProfile(
  dir: string,
  category: string,
  name: string,
  keepBackup: boolean,
): Promise<ProfileStore> {
  return invoke<ProfileStore>('delete_profile', { dir, category, name, keepBackup });
}

export function setStar(dir: string, category: string, name: string | null): Promise<ProfileStore> {
  return invoke<ProfileStore>('set_star', { dir, category, name });
}

export function setCategoryHotkey(
  dir: string,
  category: string,
  hotkey: Hotkey | null,
): Promise<ProfileStore> {
  return invoke<ProfileStore>('set_category_hotkey', { dir, category, hotkey });
}

/** Verschiebt die Profile aus dem Standardordner in den eigenen Ordner, ohne etwas zu überschreiben. */
export function moveProfiles(dir: string): Promise<ProfileStore> {
  return invoke<ProfileStore>('move_profiles', { dir });
}

export function hasDefaultProfiles(): Promise<boolean> {
  return invoke<boolean>('has_default_profiles');
}

export function addCategory(dir: string, name: string): Promise<ProfileStore> {
  return invoke<ProfileStore>('add_category', { dir, name });
}

export function deleteCategory(
  dir: string,
  name: string,
  keepBackup: boolean,
): Promise<ProfileStore> {
  return invoke<ProfileStore>('delete_category', { dir, name, keepBackup });
}

/** Wählt die Kategorie und lädt ihr Profil; gibt die neuen Einstellungen zurück, falls es eins gab. */
export function activateCategory(dir: string, name: string): Promise<Settings | null> {
  return invoke<Settings | null>('activate_category', { dir, name });
}

export function profilesLocation(dir: string): Promise<string> {
  return invoke<string>('profiles_location', { dir });
}
