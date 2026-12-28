#!/bin/bash
# Startet das Circle Menu und schreibt ein Protokoll. Das übernimmt ein eigenes Skript, weil
# das Programm manche Fehler nicht selbst melden kann: Fehlt eine Bibliothek oder kennt der Prozessor
# einen Befehl nicht, ist es beendet, bevor seine erste eigene Zeile läuft.

program=/usr/lib/circle-menu-alternative-for-context-menu/circle-menu-alternative-for-context-menu
# Der Programmordner gehört root, darum liegt das Protokoll bei den Einstellungen des Benutzers.
folder="${XDG_CONFIG_HOME:-$HOME/.config}/Circle Menu"
log="$folder/start.log"
max_bytes=500000
# Endet das Programm so früh mit einem Fehler, hat der Benutzer vermutlich nie ein Fenster gesehen.
early_seconds=15

# Das Programm trägt diesen Pfad in Verknüpfungen ein und erkennt daran, dass protokolliert wird.
export CIRCLE_MENU_LAUNCHER=/usr/bin/circle-menu-alternative-for-context-menu

is_german() { [[ "${LC_ALL:-${LC_MESSAGES:-$LANG}}" == de* ]]; }
tr_text() { if is_german; then printf '%s' "$1"; else printf '%s' "$2"; fi; }

# Welche Paketverwaltung es gibt, hängt vom System ab.
package_versions() {
  if command -v pacman >/dev/null; then
    pacman -Q circle-menu-alternative-for-context-menu kwin webkit2gtk-4.1 mesa
  else
    dpkg-query -W -f '${Package} ${Version}\n' circle-menu-alternative-for-context-menu libwebkit2gtk-4.1-0 nautilus gnome-shell
  fi 2>/dev/null
}

write_system_info() {
  echo
  echo "=== $(date '+%Y-%m-%d %H:%M:%S') Start: circle-menu-alternative-for-context-menu $* ==="
  echo "System:    $(. /etc/os-release && echo "$PRETTY_NAME"), Kernel $(uname -r)"
  echo "Prozessor: $(sed -n 's/^model name[^:]*: //p' /proc/cpuinfo | head -n 1)"
  echo "Sitzung:   ${XDG_CURRENT_DESKTOP:-?}, ${XDG_SESSION_TYPE:-?}"
  echo "Pakete:    $(package_versions | paste -sd ',' | sed 's/,/, /g')"
}

# Codes über 128 heißen: durch ein Signal beendet (128 + Nummer des Signals).
explain() {
  case $1 in
    126) tr_text 'Das Programm darf nicht ausgeführt werden.' 'The program is not allowed to run.' ;;
    127) tr_text 'Das Programm oder eine Bibliothek fehlt. Bitte das System aktualisieren und das Paket neu installieren.' \
      'The program or a library is missing. Please update the system and reinstall the package.' ;;
    132) tr_text 'Der Prozessor kennt einen Befehl im Programm oder in einer Bibliothek nicht (SIGILL).' \
      'The processor does not support an instruction in the program or in a library (SIGILL).' ;;
    134) tr_text 'Das Programm hat sich nach einem schweren Fehler selbst beendet (SIGABRT).' \
      'The program aborted after a serious error (SIGABRT).' ;;
    135 | 136 | 139) tr_text 'Das Programm ist abgestürzt (Speicher- oder Rechenfehler).' \
      'The program crashed (memory or arithmetic error).' ;;
    129 | 130 | 137 | 143) tr_text 'Das Programm wurde von außen beendet, zum Beispiel beim Abmelden.' \
      'The program was ended from outside, for example when logging out.' ;;
    *) tr_text 'Das Programm wurde mit einem Fehler beendet.' 'The program ended with an error.' ;;
  esac
}

show_error() {
  local title text
  title='Circle Menu'
  text="$(explain "$1") (Code $1)"$'\n\n'"$(tr_text 'Protokoll:' 'Log file:')"$'\n'"$log"
  if command -v kdialog >/dev/null; then
    kdialog --title "$title" --error "$text"
  elif command -v zenity >/dev/null; then
    zenity --error --no-markup --title "$title" --text "$text"
  elif command -v notify-send >/dev/null; then
    notify-send --urgency=critical "$title" "$text"
  fi
}

# Von außen beendet (Abmelden, Beenden über die Systemüberwachung) ist kein Fehler.
needs_dialog() {
  local code=$1 seconds=$2
  case $code in
    0 | 129 | 130 | 137 | 143) return 1 ;;
    126 | 127 | 132 | 134 | 135 | 136 | 139) return 0 ;;
    *) ((seconds < early_seconds)) ;;
  esac
}

for argument in "$@"; do
  case $argument in
    --quit) exec "$program" "$@" ;;
    --log)
      echo "$log"
      [[ -f $log ]] && tail -n 60 "$log"
      exit 0
      ;;
  esac
done

# Vom Terminal lösen, sonst endet das Programm mit dem Schließen des Terminalfensters.
if [[ -t 0 || -t 1 || -t 2 ]]; then
  echo "$(tr_text 'Protokoll:' 'Log file:') $log"
  exec setsid --fork "$0" "$@" </dev/null >/dev/null 2>&1
fi

# Lässt sich das Protokoll nicht anlegen, startet das Programm eben ohne.
if ! { mkdir -p "$folder" && touch "$log"; } 2>/dev/null; then
  exec "$program" "$@"
fi
if (($(stat -c %s "$log") > max_bytes)); then mv -f "$log" "$log.old"; fi
exec </dev/null >>"$log" 2>&1

write_system_info "$@"
SECONDS=0
"$program" "$@" &
child=$!
trap 'kill -TERM "$child" 2>/dev/null' TERM INT HUP
wait "$child"
code=$?
# Ein Signal an das Skript bricht `wait` ab, bevor das Programm zu Ende ist.
while kill -0 "$child" 2>/dev/null; do
  wait "$child"
  code=$?
done

if ((code == 0)); then
  echo "=== $(date '+%Y-%m-%d %H:%M:%S') Normal beendet ==="
else
  echo "=== $(date '+%Y-%m-%d %H:%M:%S') Beendet mit Code $code nach $SECONDS s: $(explain "$code") ==="
fi
if needs_dialog "$code" "$SECONDS"; then show_error "$code"; fi
exit "$code"
