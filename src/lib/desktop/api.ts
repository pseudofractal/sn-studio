/**
 * What the desktop app's main process (`desktop/`) offers the page, as `window.snDesktop`. The
 * page runs only inside the desktop app, so the object is always there.
 */

import { APP_NAME } from '../brand';
import type { DesktopApi } from './types';

export type * from './types';

declare global {
  interface Window {
    snDesktop?: DesktopApi;
  }
}

/** The desktop app's API. Throws outside the app (as in unit tests, which do not reach it). */
export function desktop(): DesktopApi {
  const api = typeof window === 'undefined' ? undefined : window.snDesktop;
  if (!api) throw new Error(`${APP_NAME} runs only inside its desktop app.`);
  return api;
}
