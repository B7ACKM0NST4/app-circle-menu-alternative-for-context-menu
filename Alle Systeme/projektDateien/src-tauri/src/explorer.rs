//! Explorer und Desktop: Datei unter der Maus finden und auswählen, wie es ein Rechtsklick täte.
//!
//! Die mittlere Maustaste markiert nichts. Darum wählt das Programm den Eintrag unter der Maus über
//! UI Automation aus, wenn er noch nicht markiert ist. Eine bestehende Mehrfachauswahl bleibt dabei
//! erhalten, wenn die Maus auf einem markierten Eintrag liegt.

use serde::Serialize;
use windows::Win32::{
    Foundation::{HWND, POINT},
    System::{
        Com::{CLSCTX_INPROC_SERVER, CoCreateInstance},
        DataExchange::IsClipboardFormatAvailable,
    },
    UI::Accessibility::{
        CUIAutomation, IUIAutomation, IUIAutomationElement, IUIAutomationSelectionItemPattern,
        TreeScope_Descendants, UIA_EditControlTypeId, UIA_ListItemControlTypeId,
        UIA_SelectionItemPatternId,
    },
};

use crate::foreground;

const CF_HDROP: u32 = 15;
// Der Eintrag kann ein Kindelement (Symbol, Text) des eigentlichen Listeneintrags sein.
const MAX_PARENT_STEPS: usize = 3;

/// Was an der Stelle unter der Maus liegt, soweit es andere Button braucht als Dateien.
#[derive(Serialize, Clone, Copy, PartialEq, Eq, Debug)]
#[serde(rename_all = "camelCase")]
pub enum Spot {
    Files,
    /// Die Adressleiste in ihrer Ansicht mit den Ordnernamen.
    Address,
    /// Ein Textfeld, zum Beispiel die Suche oder die Adresse zum Bearbeiten.
    Text,
}

// Die Adressleiste liegt mehrere Ebenen über dem getroffenen Ordnernamen.
const MAX_SPOT_STEPS: usize = 5;

/// Erkennt Adressleiste und Textfelder. COM muss auf diesem Thread schon gestartet sein.
pub fn spot_at(x: i32, y: i32) -> Spot {
    try_spot_at(x, y).unwrap_or(Spot::Files)
}

fn try_spot_at(x: i32, y: i32) -> windows::core::Result<Spot> {
    // SAFETY: Standard-COM-Aufrufe auf einem Thread mit initialisiertem COM.
    unsafe {
        let automation: IUIAutomation =
            CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER)?;
        let mut element = automation.ElementFromPoint(POINT { x, y })?;
        let walker = automation.ControlViewWalker()?;
        for _ in 0..=MAX_SPOT_STEPS {
            let id = String::from_utf16_lossy(&element.CurrentAutomationId()?);
            let is_edit = element.CurrentControlType()? == UIA_EditControlTypeId;
            let class = String::from_utf16_lossy(&element.CurrentClassName()?);
            let spot = classify_spot(&id, &class, is_edit);
            if spot != Spot::Files {
                return Ok(spot);
            }
            element = walker.GetParentElement(&element)?;
        }
    }
    Ok(Spot::Files)
}

fn classify_spot(id: &str, class: &str, is_edit: bool) -> Spot {
    // Die Spalten der Detailansicht (Name, Datum …) gelten für Windows auch als Eingabefelder.
    if is_edit && class != "UIProperty" {
        Spot::Text
    } else if id == "PART_BreadcrumbBar" {
        Spot::Address
    } else {
        Spot::Files
    }
}

/// Wählt den Eintrag unter dem Punkt aus. Gibt `true` zurück, wenn dort ein Eintrag liegt.
/// COM muss auf diesem Thread schon gestartet sein.
pub fn select_item_at(x: i32, y: i32) -> bool {
    try_select_item_at(x, y).unwrap_or(false)
}

fn try_select_item_at(x: i32, y: i32) -> windows::core::Result<bool> {
    // SAFETY: Standard-COM-Aufrufe auf einem Thread mit initialisiertem COM.
    unsafe {
        let automation: IUIAutomation =
            CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER)?;
        let mut element = automation.ElementFromPoint(POINT { x, y })?;
        let walker = automation.ControlViewWalker()?;
        for _ in 0..=MAX_PARENT_STEPS {
            if is_list_item(&element) {
                // Auch wenn das Auswählen scheitert, liegt dort ein Eintrag.
                let _ = select(&element);
                return Ok(true);
            }
            match walker.GetParentElement(&element) {
                Ok(parent) => element = parent,
                Err(_) => break,
            }
        }
        // Liegt ein durchsichtiges Fenster eines anderen Programms über dem Desktop, trifft die
        // Abfrage oben dieses Fenster. Dann fragen wir direkt das Fenster, das Windows meldet.
        select_in_window(&automation, x, y)
    }
}

/// Sucht den Listeneintrag unter dem Punkt unter den Einträgen des Fensters unter der Maus.
fn select_in_window(automation: &IUIAutomation, x: i32, y: i32) -> windows::core::Result<bool> {
    // SAFETY: Standard-COM-Aufrufe; die Elemente stammen aus gültigen Abfragen.
    unsafe {
        let window = automation.ElementFromHandle(foreground::window_at(x, y))?;
        let items = window.FindAll(TreeScope_Descendants, &automation.CreateTrueCondition()?)?;
        for index in 0..items.Length()? {
            let item = items.GetElement(index)?;
            if is_list_item(&item) && contains_point(&item, x, y) {
                let _ = select(&item);
                return Ok(true);
            }
        }
    }
    Ok(false)
}

unsafe fn contains_point(element: &IUIAutomationElement, x: i32, y: i32) -> bool {
    // SAFETY: `element` ist ein gültiges COM-Objekt.
    unsafe { element.CurrentBoundingRectangle() }.is_ok_and(|rect| {
        (rect.left..rect.right).contains(&x) && (rect.top..rect.bottom).contains(&y)
    })
}

unsafe fn is_list_item(element: &IUIAutomationElement) -> bool {
    // SAFETY: `element` ist ein gültiges COM-Objekt.
    unsafe { element.CurrentControlType() }.is_ok_and(|kind| kind == UIA_ListItemControlTypeId)
}

unsafe fn select(element: &IUIAutomationElement) -> windows::core::Result<()> {
    // SAFETY: `element` ist ein gültiges COM-Objekt.
    unsafe {
        let pattern: IUIAutomationSelectionItemPattern =
            element.GetCurrentPatternAs(UIA_SelectionItemPatternId)?;
        if !pattern.CurrentIsSelected()?.as_bool() {
            pattern.Select()?;
        }
    }
    Ok(())
}

/// Wählt im Fenster den Listeneintrag mit diesem Namen aus, z. B. die neu angelegte Datei. Explorer
/// zeigt Dateien meist ohne Endung, darum zählt auch der Name ohne Endung. COM muss gestartet sein.
pub fn select_item_named(window: HWND, file_name: &str) -> bool {
    let stem = file_name
        .rsplit_once('.')
        .map_or(file_name, |(stem, _)| stem);
    // SAFETY: Standard-COM-Aufrufe; die Elemente stammen aus gültigen Abfragen.
    let found = unsafe {
        (|| -> windows::core::Result<bool> {
            let automation: IUIAutomation =
                CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER)?;
            let root = automation.ElementFromHandle(window)?;
            let items = root.FindAll(TreeScope_Descendants, &automation.CreateTrueCondition()?)?;
            for index in 0..items.Length()? {
                let item = items.GetElement(index)?;
                if !is_list_item(&item) {
                    continue;
                }
                let name = String::from_utf16_lossy(&item.CurrentName()?);
                if name == file_name || name == stem {
                    select(&item)?;
                    return Ok(true);
                }
            }
            Ok(false)
        })()
    };
    found.unwrap_or(false)
}

/// Liegen Dateien in der Zwischenablage, die sich einfügen lassen?
pub fn can_paste_files() -> bool {
    // SAFETY: Reine Abfrage ohne Zeiger.
    unsafe { IsClipboardFormatAvailable(CF_HDROP) }.is_ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn address_bar_and_text_fields_are_told_apart_from_files() {
        assert_eq!(
            classify_spot("PART_BreadcrumbBar", "LandmarkTarget", false),
            Spot::Address
        );
        assert_eq!(classify_spot("TextBox", "TextBox", true), Spot::Text);
        assert_eq!(
            classify_spot("System.Size", "UIProperty", true),
            Spot::Files
        );
        assert_eq!(classify_spot("", "UIItem", false), Spot::Files);
    }
}
