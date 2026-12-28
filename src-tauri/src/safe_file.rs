//! Schreiben, ohne etwas zu verlieren: Nach einem Absturz oder Stromausfall steht in der Datei
//! entweder der alte oder der neue Stand, nie ein halber. Was sich nicht lesen lässt, wird
//! aufgehoben statt überschrieben.

use std::{
    fs::{self, File},
    io::{self, Write},
    path::Path,
    process,
    sync::atomic::{AtomicU32, Ordering},
    time::{SystemTime, UNIX_EPOCH},
};

// Zwei Schreiber dürfen sich nie dieselbe Nebendatei teilen.
static WRITES: AtomicU32 = AtomicU32::new(0);

/// Schreibt erst in eine Nebendatei und benennt sie dann um.
pub fn write(path: &Path, contents: &str) -> io::Result<()> {
    let number = WRITES.fetch_add(1, Ordering::Relaxed);
    let temporary = path.with_extension(format!("{}-{number}.tmp", process::id()));
    let result = write_synced(&temporary, contents).and_then(|()| fs::rename(&temporary, path));
    if result.is_err() {
        let _ = fs::remove_file(&temporary);
    }
    result
}

fn write_synced(path: &Path, contents: &str) -> io::Result<()> {
    let mut file = File::create(path)?;
    file.write_all(contents.as_bytes())?;
    file.sync_all()
}

/// Gibt einer unlesbaren Datei einen neuen Namen („name.defekt-<Zeit>.json“), damit man sie noch
/// von Hand retten kann.
pub fn set_aside(path: &Path) -> io::Result<()> {
    let seconds = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |time| time.as_secs());
    let mut number = seconds;
    let mut target = path.with_extension(format!("defekt-{number}.json"));
    while target.exists() {
        number += 1;
        target = path.with_extension(format!("defekt-{number}.json"));
    }
    fs::rename(path, target)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn write_replaces_and_set_aside_keeps_the_content() {
        let dir = std::env::temp_dir().join(format!("mt-safe-file-{}", process::id()));
        fs::create_dir_all(&dir).unwrap();
        let path = dir.join("data.json");

        write(&path, "alt").unwrap();
        write(&path, "neu").unwrap();
        assert_eq!(fs::read_to_string(&path).unwrap(), "neu");
        assert_eq!(fs::read_dir(&dir).unwrap().count(), 1);

        set_aside(&path).unwrap();
        assert!(!path.exists());
        let kept = fs::read_dir(&dir).unwrap().next().unwrap().unwrap().path();
        assert!(kept.to_string_lossy().contains(".defekt-"));
        assert_eq!(fs::read_to_string(kept).unwrap(), "neu");

        let _ = fs::remove_dir_all(&dir);
    }
}
