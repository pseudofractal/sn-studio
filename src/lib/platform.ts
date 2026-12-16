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
