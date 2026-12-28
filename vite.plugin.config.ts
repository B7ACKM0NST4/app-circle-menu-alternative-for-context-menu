// Baut ein Plugin zu einer einzigen Datei `plugins/<Ordner>/main.js`; welches, sagt `--mode`.
import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const file = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// Ein Plugin darf keine weiteren Dateien laden, also wandert das CSS mit ins Skript.
function inlineCss(): Plugin {
  return {
    name: 'inline-css',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      let css = '';
      for (const [name, output] of Object.entries(bundle)) {
        if (output.type === 'asset' && name.endsWith('.css')) {
          css += String(output.source);
          // Rollup sieht nur so vor, eine Datei aus dem Ergebnis zu nehmen.
          // eslint-disable-next-line @typescript-eslint/no-dynamic-delete
          delete bundle[name];
        }
      }
      for (const output of Object.values(bundle)) {
        if (output.type !== 'chunk') continue;
        output.code = `document.head.appendChild(document.createElement('style')).textContent=${JSON.stringify(css)};\n${output.code}`;
      }
    },
  };
}

const FAVORITES = { source: 'favorites', folder: 'favorites' };
const PLUGINS: Readonly<Record<string, { source: string; folder: string }>> = {
  favorites: FAVORITES,
  profiles: { source: 'profiles', folder: 'profile-categories' },
};

export default defineConfig(({ mode }) => {
  const { source, folder } = PLUGINS[mode] ?? FAVORITES;
  const shim = file(`./src/plugins/${source}/tauri-shim.ts`);
  return {
    plugins: [react(), inlineCss()],
    publicDir: false as const,
    define: { 'process.env.NODE_ENV': '"production"' },
    resolve: {
      alias: { '@tauri-apps/api/core': shim, '@tauri-apps/api/event': shim },
    },
    build: {
      outDir: `plugins/${folder}`,
      emptyOutDir: false,
      lib: {
        entry: file(`./src/plugins/${source}/main.tsx`),
        formats: ['iife' as const],
        name: `${source}Plugin`,
        fileName: () => 'main.js',
      },
    },
  };
});
