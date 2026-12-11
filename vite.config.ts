import { readdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { defineConfig, type Plugin } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';

const manifest = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

/** pdf.js helper folders: image decoders, standard fonts, character maps, colour profiles. */
const PDFJS_FOLDERS = ['wasm', 'standard_fonts', 'cmaps', 'iccs'];
const PDFJS_ROOT = new URL('./node_modules/pdfjs-dist/', import.meta.url).pathname;
/** The JavaScript engine for PDF form scripts; scripting stays off, so it is never loaded. */
const isPdfjsScripting = (name: string) => name.startsWith('quickjs');
/** Decoders for browsers without WebAssembly; Chromium always has it. */
const isPdfjsWasmFallback = (name: string) => name.endsWith('_nowasm_fallback.js');
const PDFJS_TYPES: Record<string, string> = {
  '.wasm': 'application/wasm',
  '.js': 'text/javascript',
  '.ttf': 'font/ttf',
  '.json': 'application/json',
};

function pdfjsFiles(): { fileName: string; path: string }[] {
  return PDFJS_FOLDERS.flatMap((folder) =>
    readdirSync(join(PDFJS_ROOT, folder))
      .filter((name) => !isPdfjsScripting(name) && !isPdfjsWasmFallback(name))
      .map((name) => ({
        fileName: `pdfjs/${folder}/${name}`,
        path: join(PDFJS_ROOT, folder, name),
      })),
  );
}

/**
 * Serves pdf.js's helper files at `pdfjs/` in development and copies them there in the build, so
 * rendering PDF pages never fetches anything from another site.
 */
function pdfjsAssets(): Plugin {
  return {
    name: 'pdfjs-assets',
    configureServer(server) {
      const files = new Map(pdfjsFiles().map((file) => [`/${file.fileName}`, file.path]));
      server.middlewares.use((request, response, next) => {
        const path = files.get((request.url ?? '').split('?')[0]);
        if (!path) return next();
        response.setHeader(
          'Content-Type',
          PDFJS_TYPES[extname(path)] ?? 'application/octet-stream',
        );
        response.end(readFileSync(path));
      });
    },
    generateBundle() {
      for (const { fileName, path } of pdfjsFiles()) {
        this.emitFile({ type: 'asset', fileName, source: readFileSync(path) });
      }
    },
  };
}

export default defineConfig({
  // Relative asset paths: the desktop app serves the build from app://studio/.
  base: './',
  define: { __APP_VERSION__: JSON.stringify(manifest.version) },
  plugins: [svelte(), tailwindcss(), pdfjsAssets()],
  worker: { format: 'es' },
  // The desktop tests load the compiled main-process modules; the setup compiles them first.
  test: { include: ['tests/**/*.test.ts'], globalSetup: ['tests/buildDesktop.ts'] },
  // The Chromium inside Electron 45; nothing older runs the app, so nothing is rewritten for it.
  build: { target: 'chrome156' },
});
