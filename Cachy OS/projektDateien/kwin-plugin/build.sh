#!/bin/bash
# Baut die Erweiterung auf einem Arch-System mit KDE, ohne cmake: KWin, Qt und KDE Frameworks bringen
# ihre Header in den normalen Paketen mit.
set -euo pipefail
cd "$(dirname "$0")"
folders=(/usr/include/{kwin,qt6,libdrm,pixman-1} /usr/include/KF6/*/)
for part in Core Gui DBus Widgets Quick Qml; do folders+=("/usr/include/qt6/Qt$part"); done
moc_includes=()
# „isystem“, damit Warnungen nur den eigenen Code betreffen.
includes=(-I.)
for folder in "${folders[@]}"; do
  moc_includes+=("-I$folder")
  includes+=(-isystem "$folder")
done
/usr/lib/qt6/moc "${moc_includes[@]}" trigger.cpp -o trigger.moc
g++ -std=c++23 -O2 -march=x86-64 -mtune=generic -Wall -Wextra -Wdangling-reference -Werror -fPIC -shared \
  "${includes[@]}" trigger.cpp -o circlemenu_trigger.so \
  -lkwin -lKF6ConfigCore -lQt6DBus -lQt6Gui -lQt6Core
