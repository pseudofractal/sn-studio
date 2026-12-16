import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vitest/config';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { DOCS_ROUTE_FOLDERS } from './web/lib/docs-routes.ts';
import { HELP_ROUTE_FOLDERS } from './web/lib/help-routes.ts';
import { pdfjsAssets } from './vite.pdfjs.ts';

const manifest = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

/**
 * GitHub Pages serves a fixed folder, not a single-page app. Emit a copy of the built page at
 * every route, and a 404.html for unknown paths, so each page loads with a 200 response.
 */
function webRoutePages(): Plugin {
  let outDir = '';
  return {
    name: 'web-route-pages',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const html = readFileSync(resolve(outDir, 'index.html'), 'utf8');
      const routes = [
        'viewer',
        'download',
        'download/changelog',
        'privacy',
        'terms',
        'help',
        ...HELP_ROUTE_FOLDERS.map((route) => `help/${route}`),
        ...DOCS_ROUTE_FOLDERS,
      ];
      const files = [
        resolve(outDir, '404.html'),
        ...routes.map((route) => resolve(outDir, route, 'index.html')),
      ];
      for (const file of files) {
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, html);
      }
    },
  };
}

export default defineConfig({
  // The website is served from GitHub Pages; SN_WEB_BASE can point it at a custom domain or root.
  root: 'web',
  base: process.env.SN_WEB_BASE ?? '/',
  publicDir: '../public',
  define: {
    __APP_VERSION__: JSON.stringify(manifest.version),
    __SN_WEB__: true,
  },
  plugins: [svelte(), tailwindcss(), pdfjsAssets(), webRoutePages()],
  server: { fs: { allow: ['..'] } },
  worker: { format: 'es' },
  build: {
    outDir: '../dist-web',
    emptyOutDir: true,
    target: 'chrome156',
  },
});
