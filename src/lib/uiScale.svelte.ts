/**
 * The interface size chosen by the user, kept in local storage and applied to the Electron window
 * as its zoom factor. The pages' own zoom lives in `reader.svelte.ts`.
 */
import { APP_SLUG } from './brand';
import {
  DEFAULT_UI_SCALE,
  nearestUiScale,
  stepUiScale,
  UI_SCALE_MAX,
  UI_SCALE_MIN,
  uiScalePercent,
  type UiScaleAction,
} from './uiScale';

const UI_SCALE_STORAGE_KEY = `${APP_SLUG}.uiScale`;

function readStoredScale(): number {
  try {
    const stored = localStorage.getItem(UI_SCALE_STORAGE_KEY);
    return stored === null ? DEFAULT_UI_SCALE : nearestUiScale(Number(stored));
  } catch {
    return DEFAULT_UI_SCALE;
  }
}

class UiScale {
  scale = $state(readStoredScale());
  readonly percent = $derived(uiScalePercent(this.scale));
  readonly canGrow = $derived(this.scale < UI_SCALE_MAX);
  readonly canShrink = $derived(this.scale > UI_SCALE_MIN);

  grow(): void {
    this.set(stepUiScale(this.scale, 1));
  }

  shrink(): void {
    this.set(stepUiScale(this.scale, -1));
  }

  reset(): void {
    this.set(DEFAULT_UI_SCALE);
  }

  /** Apply one of the actions returned by `uiScaleShortcut`. */
  act(action: UiScaleAction): void {
    if (action === 'grow') this.grow();
    else if (action === 'shrink') this.shrink();
    else this.reset();
  }

  set(scale: number): void {
    const next = nearestUiScale(scale);
    if (next === this.scale) return;
    this.scale = next;
    this.store();
    this.apply();
  }

  /** Zoom the window through the desktop shell; safe outside Electron, as in tests. */
  apply(): void {
    const api = typeof window === 'undefined' ? undefined : window.snDesktop;
    if (!api) return;
    void api
      .setUiScale(this.scale)
      .catch((error: unknown) => console.warn('Could not change the interface size:', error));
  }

  private store(): void {
    try {
      localStorage.setItem(UI_SCALE_STORAGE_KEY, String(this.scale));
    } catch {
      // Only the remembered size is lost.
    }
  }
}

export const uiScale = new UiScale();
