# Werkzeuge, um die Windows-Fassung unter Linux zu bauen. So bleibt der eigene Rechner unverändert.
# Debian 13, weil Tauri ein neueres NSIS braucht als das aus Debian 12.
FROM node:24-trixie
# Tauri sucht unter Linux beim Verpacken immer nach der Bibliothek für das Tray-Symbol.
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        clang llvm lld nsis zip pkg-config libayatana-appindicator3-dev \
    && rm -rf /var/lib/apt/lists/*
RUN npm install -g pnpm@12.25.1
RUN curl -fsSL https://sh.rustup.rs | sh -s -- -y --profile minimal \
    --default-toolchain 1.100.1 --target x86_64-pc-windows-msvc
ENV PATH="/root/.cargo/bin:$PATH"
RUN cargo install cargo-xwin --locked
