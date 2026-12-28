import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
// @ts-expect-error type error without @types/node package
import process from "node:process";
const host = process.env.TAURI_DEV_HOST;

// https://vite.dev/config/
export default defineConfig(() => ({
  plugins: [react()],

  test: {
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
  },

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    // Die Fehleranzeige von Vite bleibt aus: Das Overlay-Fenster deckt den ganzen Bildschirm ab, und
    // ein Fehlerbild darin würde die Maus im ganzen System blockieren. Fehler stehen im Terminal.
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 1421,
          overlay: false,
        }
      : { overlay: false },
    watch: {
      // 3. tell Vite to ignore watching `src-tauri` (and local files in `private`)
      ignored: ["**/src-tauri/**", "**/private/**"],
    },
  },
}));
