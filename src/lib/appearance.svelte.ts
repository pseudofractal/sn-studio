/**
 * The app's colour scheme: Catppuccin Mocha (dark) or Latte (light), chosen or following the
 * system's light or dark setting. The choice is remembered in this browser's storage.
 */
import { MediaQuery } from 'svelte/reactivity';
import { APP_SLUG } from './brand';

export type AppTheme = 'mocha' | 'latte';
export type ThemeChoice = AppTheme | 'system';

const THEME_STORAGE_KEY = `${APP_SLUG}.theme`;

function isThemeChoice(value: unknown): value is ThemeChoice {
  return value === 'mocha' || value === 'latte' || value === 'system';
}

function readStoredChoice(): ThemeChoice {
  try {
    const stored = localStorage.getItem(THEME_STORAGE_KEY);
    return isThemeChoice(stored) ? stored : 'system';
  } catch {
    return 'system';
  }
}

class Appearance {
  choice = $state<ThemeChoice>(readStoredChoice());
  readonly #systemPrefersLight = new MediaQuery('(prefers-color-scheme: light)');

  /** The theme shown, with `system` resolved to the system's current setting. */
  readonly theme: AppTheme = $derived.by(() => {
    if (this.choice !== 'system') return this.choice;
    return this.#systemPrefersLight.current ? 'latte' : 'mocha';
  });

  choose(choice: ThemeChoice): void {
    this.choice = choice;
    try {
      // Stored raw, not as JSON, as earlier versions did.
      localStorage.setItem(THEME_STORAGE_KEY, choice);
    } catch {
      // Only the remembered choice is lost.
    }
  }

  /** Switch to the other theme, which then stays chosen whatever the system does. */
  toggle(): void {
    this.choose(this.theme === 'mocha' ? 'latte' : 'mocha');
  }
}

export const appearance = new Appearance();
