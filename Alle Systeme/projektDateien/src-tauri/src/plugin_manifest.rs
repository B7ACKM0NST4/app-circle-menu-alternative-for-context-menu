//! Die Angaben eines Plugins (`plugin.json`, `info.json`) und ihre Prüfung.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

/// Eigener Reiter, unter einem vorhandenen Reiter oder nur unter „Plugins“.
const PLACES: [&str; 7] = [
    "tab", "general", "programs", "menu", "theme", "profiles", "plugins",
];
const MAX_NAME_CHARS: usize = 60;
// Aus diesen Zeichen des Fensters darf ein Plugin sein Aufgaben-Symbol wählen.
const ICONS: [&str; 16] = [
    "apps", "code", "desktop", "eye", "folder", "gear", "group", "keyboard", "motion", "palette",
    "person", "pie", "rocket", "save", "search", "size",
];
const MAX_DESCRIPTION_CHARS: usize = 300;
const MAX_AUTHOR_FIELD: usize = 200;
const MAX_DETAILS_CHARS: usize = 2000;

/// Was ein Plugin dürfen kann. Alles andere wird beim Installieren abgelehnt.
const PERMISSIONS: [&str; 4] = ["menu", "settingsPage", "programs", "profiles"];

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(deny_unknown_fields)]
pub struct Manifest {
    pub id: String,
    pub name: String,
    // Name in anderen Sprachen, zum Beispiel „en“.
    #[serde(default)]
    pub names: BTreeMap<String, String>,
    // Aufgaben-Symbol aus `ICONS`; leer zeigt das Puzzle.
    #[serde(default)]
    pub icon: String,
    pub version: String,
    pub description: String,
    // Ausführliche Erklärung, die unter „Info“ steht.
    #[serde(default)]
    pub details: String,
    // Beschreibung und Erklärung in anderen Sprachen.
    #[serde(default)]
    pub descriptions: BTreeMap<String, String>,
    #[serde(default, rename = "detailTexts")]
    pub detail_texts: BTreeMap<String, String>,
    // Vorgeschlagener Platz der Einstellungsseite in der Navigation.
    #[serde(default)]
    pub place: String,
    pub permissions: Vec<String>,
    // Steht in `info.json`, nicht in `plugin.json`.
    #[serde(skip_deserializing)]
    pub author: Option<Author>,
    // Beispielbild aus `preview.png` oder `preview.svg`, als Bild-Adresse.
    #[serde(skip_deserializing)]
    pub preview: Option<String>,
    #[serde(skip_deserializing, rename = "previewEn")]
    pub preview_en: Option<String>,
}

/// Angaben dessen, der das Plugin geschrieben hat. Jedes Feld darf leer sein, nur eine
/// Kontaktmöglichkeit muss dabei sein. Sie werden als Text gezeigt und von niemandem geprüft.
#[derive(Debug, Clone, Default, Serialize, Deserialize, PartialEq)]
#[serde(default, deny_unknown_fields)]
pub struct Author {
    pub name: String,
    pub email: String,
    pub discord: String,
    pub github: String,
    pub website: String,
}

impl Author {
    fn is_short_enough(&self) -> bool {
        [
            &self.name,
            &self.email,
            &self.discord,
            &self.github,
            &self.website,
        ]
        .iter()
        .all(|field| field.len() <= MAX_AUTHOR_FIELD)
    }

    /// GitHub zählt nicht: Darüber lässt sich niemand erreichen.
    pub fn has_contact(&self) -> bool {
        [&self.email, &self.discord, &self.website]
            .iter()
            .any(|field| !field.trim().is_empty())
    }
}

/// Die Kennung wird zum Ordnernamen. Nur diese Zeichen, damit sie nie aus dem Plugin-Ordner
/// hinausführen kann; das Präfix schützt vor Windows-Gerätenamen wie `con`.
pub fn is_valid_id(id: &str) -> bool {
    let allowed = |c: char| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-';
    (6..=40).contains(&id.len()) && id.starts_with("mt-") && id.chars().all(allowed)
}

/// Drei Zahlen mit Punkten, zum Beispiel `1.0.0`.
fn is_valid_version(version: &str) -> bool {
    let number =
        |part: &str| (1..=5).contains(&part.len()) && part.chars().all(|c| c.is_ascii_digit());
    version.split('.').count() == 3 && version.split('.').all(number)
}

pub fn parse_manifest(bytes: &[u8]) -> Result<Manifest, String> {
    let manifest: Manifest =
        serde_json::from_slice(bytes).map_err(|_| "invalidManifest".to_string())?;
    let name_fits =
        !manifest.name.trim().is_empty() && manifest.name.chars().count() <= MAX_NAME_CHARS;
    let description_fits = manifest.description.chars().count() <= MAX_DESCRIPTION_CHARS
        && manifest.details.chars().count() <= MAX_DETAILS_CHARS;
    let identified = is_valid_id(&manifest.id) && is_valid_version(&manifest.version);
    let placed = manifest.place.is_empty() || PLACES.contains(&manifest.place.as_str());
    let icon_known = manifest.icon.is_empty() || ICONS.contains(&manifest.icon.as_str());
    let names_fit = manifest.names.iter().all(|(language, name)| {
        language.len() == 2
            && language.chars().all(|c| c.is_ascii_lowercase())
            && !name.trim().is_empty()
            && name.chars().count() <= MAX_NAME_CHARS
    });
    let texts_fit = [
        (&manifest.descriptions, MAX_DESCRIPTION_CHARS),
        (&manifest.detail_texts, MAX_DETAILS_CHARS),
    ]
    .iter()
    .all(|(texts, max)| {
        texts
            .iter()
            .all(|(language, text)| language.len() == 2 && text.chars().count() <= *max)
    });
    let looks_fine = icon_known && names_fit && texts_fit;
    if !(identified && name_fits && description_fits && placed && looks_fine) {
        return Err("invalidManifest".into());
    }
    let known = |p: &String| PERMISSIONS.contains(&p.as_str());
    if !manifest.permissions.iter().all(known) {
        return Err("unknownPermission".into());
    }
    Ok(manifest)
}

pub fn parse_author(bytes: &[u8]) -> Result<Author, String> {
    let author: Author = serde_json::from_slice(bytes).map_err(|_| "invalidInfo".to_string())?;
    if !author.is_short_enough() {
        return Err("invalidInfo".into());
    }
    Ok(author)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::plugin_package::tests::MANIFEST;

    #[test]
    fn id_cannot_leave_the_plugin_folder() {
        assert!(is_valid_id("mt-favoriten"));
        for bad in ["..", "mt-../x", "mt-a\\b", "con", "MT-GROSS", "mt-"] {
            assert!(!is_valid_id(bad), "{bad}");
        }
    }

    #[test]
    fn unknown_permission_is_rejected() {
        let json = MANIFEST.replace("menu", "keyboard");
        assert_eq!(
            parse_manifest(json.as_bytes()),
            Err("unknownPermission".into())
        );
    }

    #[test]
    fn icon_and_translated_names_are_checked() {
        let with = |extra: &str| {
            let json = MANIFEST.replacen('{', &format!("{{{extra},"), 1);
            parse_manifest(json.as_bytes()).map(|_| ())
        };
        assert_eq!(with(r#""icon":"rocket","names":{"en":"Quick"}"#), Ok(()));
        for bad in [r#""icon":"bomb""#, r#""names":{"english":"Quick"}"#] {
            assert_eq!(with(bad), Err("invalidManifest".into()), "{bad}");
        }
    }
}
