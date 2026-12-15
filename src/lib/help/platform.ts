/** Which computer a reader is on, for choosing the first platform tab in Help. */
import type { HelpPlatform } from './types';

/** The browser's user agent as one of the three platforms Help has tabs for. */
export function helpPlatformFromUserAgent(userAgent: string): HelpPlatform {
  if (/macintosh|mac os x/i.test(userAgent)) return 'macos';
  if (/windows/i.test(userAgent)) return 'windows';
  return 'linux';
}
