#!/bin/bash
# Baut das Paket für pacman. Läuft nur auf einem Arch-System wie CachyOS.
# Aufruf: packaging/arch/build.sh <Ordner für das fertige Paket>
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
system=$(cd "$here/../.." && pwd)
# Der gemeinsame Quellcode aller Systeme; hier liegt nur, was allein CachyOS betrifft.
shared=$(cd "$system/../../Alle Systeme/projektDateien" && pwd)
target=${1:?Zielordner fehlt}
mkdir -p "$target"
cp "$here/PKGBUILD" "$shared"/packaging/linux/* "$target/"
version=$(sed -n 's/^pkgver=//p' "$here/PKGBUILD")
# Nur was zum Bauen nötig ist: keine Notizen, Bildschirmfotos oder gebauten Dateien.
tar -czf "$target/circle-menu-alternative-for-context-menu-$version.tar.gz" \
  --exclude=target --exclude=gen --transform "s,^,circle-menu-alternative-for-context-menu-$version/," \
  -C "$system" kwin-plugin -C "$shared" \
  LICENSE index.html package.json pnpm-lock.yaml tsconfig.json tsconfig.node.json \
  vite.config.ts vite.plugin.config.ts plugins public scripts src src-tauri \
  $(cd "$shared" && ls pnpm-workspace.yaml .npmrc 2>/dev/null || true)
cd "$target"
makepkg --force --cleanbuild --syncdeps --noconfirm
