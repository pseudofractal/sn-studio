/**
 * Vite plugin shared by the desktop and website builds: pdf.js helper files (image decoders,
 * standard fonts, character maps, colour profiles) are served at `pdfjs/` in development and
 * copied into the build, so no file comes from another site.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import type { Plugin } from 'vite';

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

export function pdfjsAssets(): Plugin {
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
