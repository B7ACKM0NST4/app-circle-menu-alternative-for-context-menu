#!/bin/bash
# Baut Installer und portable Fassung für Windows unter Linux, in einem Docker-Container.
# Gebaut wird der letzte Commit. Das Windows-SDK lädt cargo-xwin von Microsoft; mit dem Aufruf
# stimmst du dessen Lizenz zu.
# Aufruf: packaging/windows/build.sh <Ordner für die fertigen Dateien>
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
shared=$(cd "$here/../.." && pwd)
target=${1:?Zielordner fehlt}
mkdir -p "$target"
target=$(cd "$target" && pwd)
image=circle-menu-windows-build

docker build --tag "$image" "$here"
# Der Quellcode kommt als Archiv hinein: So stören weder node_modules noch Benutzerpfade.
# Die beiden Volumes behalten SDK und Zwischenstände, damit der nächste Bau schneller geht.
git -C "$shared" archive HEAD | docker run --rm --interactive \
  --volume circle-menu-windows-cache:/root/.cache \
  --volume circle-menu-windows-target:/project/src-tauri/target \
  --volume "$target:/out" \
  --env XWIN_ACCEPT_LICENSE=1 --env OWNER="$(id -u):$(id -g)" \
  "$image" bash -euo pipefail -c '
    cd /project
    tar -x
    pnpm install --frozen-lockfile
    build=src-tauri/target/x86_64-pc-windows-msvc/release
    rm -rf "$build/bundle"
    pnpm tauri build --runner cargo-xwin --target x86_64-pc-windows-msvc --bundles nsis -- --locked
    mkdir /tmp/portable
    cp "$build/circle-menu-alternative-for-context-menu.exe" "/tmp/portable/Circle Menu.exe"
    cp LICENSE /tmp/portable/LICENSE.txt
    rm -f /out/Circle-Menu_Windows-11_Portable.zip
    (cd /tmp/portable && zip -q -9 /out/Circle-Menu_Windows-11_Portable.zip "Circle Menu.exe" LICENSE.txt)
    cp "$build"/bundle/nsis/*.exe /out/Circle-Menu_Windows-11_Installer.exe
    chown "$OWNER" /out/Circle-Menu_Windows-11_Installer.exe /out/Circle-Menu_Windows-11_Portable.zip
  '
