#!/bin/bash
# Baut die Installationsdatei (.deb) für Ubuntu 24.04 und darauf aufbauende Systeme.
# Aufruf: packaging/deb/build.sh <Ordner für die fertige Datei>
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
shared=$(cd "$here/../../../../Alle Systeme/projektDateien" && pwd)
target=${1:?Zielordner fehlt}
mkdir -p "$target"
target=$(cd "$target" && pwd)
name=circle-menu-alternative-for-context-menu
revision=1
version=$(sed -n 's/^version = "\(.*\)"/\1/p' "$shared/src-tauri/Cargo.toml" | head -n 1)

cd "$shared"
pnpm install --frozen-lockfile
# Ein Paket für alle 64-Bit-Prozessoren, auch wenn der eigene Rechner anders eingestellt ist.
# Rust schreibt Pfade ins Programm; ohne Ersatz stünde der Name des Benutzers darin, der es gebaut hat.
# Getrennt wird mit \x1f statt mit Leerzeichen, weil der Projektpfad selbst Leerzeichen enthält.
CARGO_ENCODED_RUSTFLAGS=$(printf '%s\x1f' -C target-cpu=x86-64)--remap-path-prefix=$HOME=/build
export CARGO_ENCODED_RUSTFLAGS
pnpm tauri build --no-bundle -- --locked

work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
root="$work/root"
packaging="$shared/packaging/linux"
icons="$shared/src-tauri/icons"
install -Dm755 "src-tauri/target/release/$name" -t "$root/usr/lib/$name"
strip --strip-unneeded "$root/usr/lib/$name/$name"
if grep -aqF "$HOME" "$root/usr/lib/$name/$name"; then
  echo "Im Programm steht noch der Pfad $HOME." >&2
  exit 1
fi
install -Dm755 "$packaging/$name.sh" "$root/usr/bin/$name"
install -Dm644 "$packaging/$name.desktop" -t "$root/usr/share/applications"
install -Dm644 "$packaging/$name-autostart.desktop" "$root/etc/xdg/autostart/$name.desktop"
install -Dm644 LICENSE "$root/usr/share/doc/$name/copyright"
install -Dm644 "$icons/32x32.png" "$root/usr/share/icons/hicolor/32x32/apps/$name.png"
install -Dm644 "$icons/128x128.png" "$root/usr/share/icons/hicolor/128x128/apps/$name.png"
install -Dm644 "$icons/128x128@2x.png" "$root/usr/share/icons/hicolor/256x256/apps/$name.png"

# `dpkg-shlibdeps` verlangt eine Datei debian/control, liest daraus hier aber nichts Wichtiges.
mkdir -p "$work/debian" "$root/DEBIAN"
printf 'Source: %s\n\nPackage: %s\nArchitecture: amd64\n' "$name" "$name" >"$work/debian/control"
libraries=$(cd "$work" && dpkg-shlibdeps -O "root/usr/lib/$name/$name" | sed -n 's/^shlibs:Depends=//p')
# Beide lädt das Programm erst zur Laufzeit, darum findet sie `dpkg-shlibdeps` nicht.
runtime='at-spi2-core, libayatana-appindicator3-1'

echo "/etc/xdg/autostart/$name.desktop" >"$root/DEBIAN/conffiles"
# quick-select-menu ist der frühere Name dieses Pakets.
cat >"$root/DEBIAN/control" <<CONTROL
Package: $name
Version: $version-$revision
Architecture: amd64
Maintainer: B7ACKM0NST4 <117598145+B7ACKM0NST4@users.noreply.github.com>
Installed-Size: $(du -sk --exclude=DEBIAN "$root" | cut -f1)
Depends: $libraries, $runtime
Conflicts: quick-select-menu
Replaces: quick-select-menu
Section: utils
Priority: optional
Homepage: https://github.com/B7ACKM0NST4
Description: Circle Menu: an alternative to the context menu for the desktop and the file manager
 Opens a circle of actions at the mouse instead of the context menu.
CONTROL
(cd "$root" && find etc usr -type f -print0 | sort -z | xargs -0 md5sum) >"$root/DEBIAN/md5sums"
dpkg-deb --build --root-owner-group "$root" "$target/${name}_$version-${revision}_amd64.deb"
