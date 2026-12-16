import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { pdfjsAssets } from './vite.pdfjs.ts';

const manifest = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

export default defineConfig({
  // Relative asset paths: the desktop app serves the build from app://studio/.
  base: './',
  define: { __APP_VERSION__: JSON.stringify(manifest.version), __SN_WEB__: false },
  plugins: [svelte(), tailwindcss(), pdfjsAssets()],
  worker: { format: 'es' },
  // The desktop tests load the compiled main-process modules; the setup compiles them first.
  test: { include: ['tests/**/*.test.ts'], globalSetup: ['tests/buildDesktop.ts'] },
  // The Chromium inside Electron 45; nothing older runs the app, so nothing is rewritten for it.
  build: { target: 'chrome156' },
});
