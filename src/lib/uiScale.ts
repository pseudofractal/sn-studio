/**
 * Interface size: the zoom of the whole window (text, buttons, panels and dialogs). Pages have
 * their own zoom in the reading toolbar. Sizes step between 80% and 200%; Ctrl+Shift+= grows,
 * Ctrl+Shift+- shrinks and Ctrl+Shift+0 returns to 100% (Cmd on macOS).
 */

export const UI_SCALE_LEVELS: readonly number[] = [0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
export const DEFAULT_UI_SCALE = 1;
export const UI_SCALE_MIN = UI_SCALE_LEVELS[0];
export const UI_SCALE_MAX = UI_SCALE_LEVELS[UI_SCALE_LEVELS.length - 1];

export type UiScaleAction = 'grow' | 'shrink' | 'reset';

/** The fields of a keyboard event the interface-size shortcuts look at. */
export interface UiScaleKeyEvent {
  code: string;
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  altKey: boolean;
}

/** The closest allowed level to `value`; unreadable values return 100%. */
export function nearestUiScale(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_UI_SCALE;
  let nearest = DEFAULT_UI_SCALE;
  for (const level of UI_SCALE_LEVELS) {
    if (Math.abs(level - value) < Math.abs(nearest - value)) nearest = level;
  }
  return nearest;
}

/** The next allowed level in `direction`, or the same level at the end of the range. */
export function stepUiScale(scale: number, direction: 1 | -1): number {
  const index = UI_SCALE_LEVELS.indexOf(nearestUiScale(scale));
  return UI_SCALE_LEVELS[Math.min(UI_SCALE_LEVELS.length - 1, Math.max(0, index + direction))];
}

export function uiScalePercent(scale: number): number {
  return Math.round(nearestUiScale(scale) * 100);
}

/**
 * What a Ctrl/Cmd+Shift shortcut asks for, or null. Uses `code` so Shift+= (+) and Shift+- (_)
 * work whatever character the keyboard layout puts on the key; those without Shift stay page zoom.
 */
export function uiScaleShortcut(event: UiScaleKeyEvent): UiScaleAction | null {
  if (!(event.ctrlKey || event.metaKey) || !event.shiftKey || event.altKey) return null;
  if (event.code === 'Equal' || event.code === 'NumpadAdd' || event.key === '+') return 'grow';
  if (event.code === 'Minus' || event.code === 'NumpadSubtract' || event.key === '_')
    return 'shrink';
  if (event.code === 'Digit0' || event.code === 'Numpad0' || event.key === ')') return 'reset';
  return null;
}
