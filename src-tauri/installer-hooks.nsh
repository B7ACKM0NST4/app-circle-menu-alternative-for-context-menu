; Räumt beim Deinstallieren auf, was das Programm selbst angelegt hat (Namen wie in shortcuts.rs).
; Nur was auf den Installationsordner zeigt: Eine portable Fassung daneben behält ihre Einträge.

!macro RemoveOwnShortcut NAME
  !insertmacro IsShortcutTarget "$DESKTOP\${NAME}.lnk" "$INSTDIR\${MAINBINARYNAME}.exe"
  Pop $0
  ${If} $0 = 1
    Delete "$DESKTOP\${NAME}.lnk"
  ${EndIf}
!macroend

!macro RemoveOwnAutostart NAME
  ReadRegStr $0 HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${NAME}"
  ; Der Wert ist der Programmpfad: nur sein Anfang wird verglichen.
  StrLen $2 "$INSTDIR\"
  StrCpy $1 $0 $2
  ${If} $1 == "$INSTDIR\"
    DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "${NAME}"
  ${EndIf}
!macroend

; Ohne Adminrechte scheitert z. B. „Programme“ sonst erst mitten im Kopieren, mit einer
; Meldung, mit der niemand etwas anfangen kann.
!macro NSIS_HOOK_PREINSTALL
  ClearErrors
  FileOpen $0 "$INSTDIR\schreibtest.tmp" w
  ${If} ${Errors}
    ${If} $LANGUAGE = 1031
      MessageBox MB_ICONSTOP "In diesen Ordner darf nur ein Administrator schreiben:$\n$INSTDIR$\n$\nBitte starte die Installation neu und behalte den vorgeschlagenen Ordner." /SD IDOK
    ${Else}
      MessageBox MB_ICONSTOP "Only an administrator can write to this folder:$\n$INSTDIR$\n$\nPlease start the setup again and keep the suggested folder." /SD IDOK
    ${EndIf}
    Abort
  ${EndIf}
  FileClose $0
  Delete "$INSTDIR\schreibtest.tmp"
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  ; Bei einem Update läuft die Deinstallation auch; dann bleibt alles stehen.
  ${If} $UpdateMode <> 1
    !insertmacro RemoveOwnShortcut "Circle Menu"
    !insertmacro RemoveOwnShortcut "Circle Menu Einstellungen"
    !insertmacro RemoveOwnShortcut "Circle Menu Beenden"
    !insertmacro RemoveOwnShortcut "Circle Menu Settings"
    !insertmacro RemoveOwnShortcut "Circle Menu Quit"
    !insertmacro RemoveOwnAutostart "Circle Menu"
  ${EndIf}
!macroend

; Der eigene Datenordner (siehe data_dir.rs); Tauri kennt nur den Ordner mit der Programmkennung.
!macro NSIS_HOOK_POSTUNINSTALL
  ${If} $DeleteAppDataCheckboxState = 1
  ${AndIf} $UpdateMode <> 1
    RMDir /r "$APPDATA\Circle Menu"
  ${EndIf}
!macroend
