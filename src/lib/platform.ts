/**
 * Which build this is: the desktop app (false) or the website's browser viewer (true).
 * `vite.config.ts` and `vite.web.config.ts` replace `__SN_WEB__` at build time.
 */
export const IS_WEB = typeof __SN_WEB__ === 'boolean' && __SN_WEB__;

/** A route on the website, with the deployment's base path (such as `/sn-studio/`) in front. */
export function siteUrl(path: string): string {
  const base = import.meta.env.BASE_URL || '/';
  const prefix = base.endsWith('/') ? base : `${base}/`;
  return `${prefix}${path.replace(/^\/+/, '')}`;
}

/**
 * Ask the website router to show a page without reloading the window. The browser viewer uses this
 * for its Help and About buttons so an open notebook stays loaded behind the site pages.
 */
export function openSitePage(path: string): void {
  if (!IS_WEB) return;
  window.dispatchEvent(new CustomEvent<string>('sn-site-navigate', { detail: path }));
}
