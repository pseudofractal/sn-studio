import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';

const manifest = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

export default defineConfig({
  // Relative asset paths let the same build run from GitHub Pages, any sub-path, or a local folder.
  base: './',
  define: { __APP_VERSION__: JSON.stringify(manifest.version) },
  plugins: [svelte(), tailwindcss()],
  worker: { format: 'es' },
  test: { include: ['tests/**/*.test.ts'] },
  build: { target: 'es2022' },
});
