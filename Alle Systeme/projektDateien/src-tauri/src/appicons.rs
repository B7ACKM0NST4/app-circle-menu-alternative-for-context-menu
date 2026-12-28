//! Die Symbole der Favoriten-Programme. Windows liefert sie über das Skriptobjekt
//! `ExtractAssociatedIcon`; das läuft in einer kurzlebigen PowerShell, die alle Symbole auf einmal
//! holt und als PNG im Base64-Text zurückgibt. Pfade gehen über eine Umgebungsvariable hinein,
//! nie in den Skripttext, damit kein Dateiname Befehle einschleusen kann.

use std::collections::HashMap;

use crate::powershell;

// So viele Programme zeigt die Torte höchstens; schützt vor einer endlosen Liste.
const MAX_PATHS: usize = 200;

// Ohne doppelte Anführungszeichen, damit die Übergabe an PowerShell nichts verschluckt.
const SCRIPT: &str = "Add-Type -AssemblyName System.Drawing; \
    foreach ($p in ($env:TM_PATHS -split [char]10)) { \
      if (-not (Test-Path -LiteralPath $p -PathType Leaf)) { continue } \
      try { \
        $i = [System.Drawing.Icon]::ExtractAssociatedIcon($p); \
        $m = New-Object System.IO.MemoryStream; \
        $i.ToBitmap().Save($m, [System.Drawing.Imaging.ImageFormat]::Png); \
        $p + [char]9 + [Convert]::ToBase64String($m.ToArray()) \
      } catch {} \
    }";

/// Liest die Ausgabe des Skripts: je Zeile „Pfad, Tabulator, Base64“, als Bild-Adresse für die Oberfläche.
fn parse_output(text: &str) -> HashMap<String, String> {
    text.lines()
        .filter_map(|line| {
            let (path, data) = line.split_once('\t')?;
            let data = data.trim();
            let valid = !data.is_empty()
                && data
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'+' | b'/' | b'='));
            valid.then(|| (path.to_owned(), format!("data:image/png;base64,{data}")))
        })
        .collect()
}

/// Holt die Symbole der angegebenen Programme; was sich nicht lesen lässt, fehlt im Ergebnis.
#[tauri::command]
pub async fn app_icons(paths: Vec<String>) -> HashMap<String, String> {
    if paths.is_empty() || paths.iter().any(|path| path.contains('\n')) {
        return HashMap::new();
    }
    let joined = paths
        .into_iter()
        .take(MAX_PATHS)
        .collect::<Vec<_>>()
        .join("\n");
    tauri::async_runtime::spawn_blocking(move || {
        powershell::command(SCRIPT)
            .env("TM_PATHS", joined)
            .output()
            .map(|out| parse_output(&String::from_utf8_lossy(&out.stdout)))
            .unwrap_or_default()
    })
    .await
    .unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn output_becomes_image_addresses() {
        let found = parse_output("C:\\a.exe\tQUJD\nkaputt\nC:\\b.exe\t<script>\n");
        assert_eq!(found.len(), 1);
        assert_eq!(found["C:\\a.exe"], "data:image/png;base64,QUJD");
    }
}
