import { describe, expect, it } from 'vitest';
import {
  DEFAULT_UI_SCALE,
  nearestUiScale,
  stepUiScale,
  UI_SCALE_LEVELS,
  UI_SCALE_MAX,
  UI_SCALE_MIN,
  uiScalePercent,
  uiScaleShortcut,
  type UiScaleKeyEvent,
} from '../src/lib/uiScale';

function keyEvent(overrides: Partial<UiScaleKeyEvent>): UiScaleKeyEvent {
  return {
    code: 'Equal',
    key: '=',
    ctrlKey: true,
    metaKey: false,
    shiftKey: true,
    altKey: false,
    ...overrides,
  };
}

describe('interface size levels', () => {
  it('offers 80% to 200% in steps, with 100% as the default', () => {
    expect(UI_SCALE_LEVELS[0]).toBe(0.8);
    expect(UI_SCALE_LEVELS.at(-1)).toBe(2);
    expect(UI_SCALE_LEVELS).toContain(DEFAULT_UI_SCALE);
    expect(UI_SCALE_MIN).toBe(0.8);
    expect(UI_SCALE_MAX).toBe(2);
    expect(uiScalePercent(1)).toBe(100);
    expect(uiScalePercent(1.25)).toBe(125);
  });

  it('snaps stored values to the nearest allowed level, or 100% when unusable', () => {
    expect(nearestUiScale(1.24)).toBe(1.25);
    expect(nearestUiScale(0.87)).toBe(0.9);
    expect(nearestUiScale(7)).toBe(2);
    expect(nearestUiScale(0.1)).toBe(0.8);
    expect(nearestUiScale(Number.NaN)).toBe(1);
    expect(nearestUiScale(Number.POSITIVE_INFINITY)).toBe(1);
  });

  it('steps up and down through the levels and stops at each end', () => {
    const up = [];
    for (let scale = 1; scale < UI_SCALE_MAX;) {
      scale = stepUiScale(scale, 1);
      up.push(scale);
    }
    expect(up).toEqual([1.1, 1.25, 1.5, 1.75, 2]);
    expect(stepUiScale(2, 1)).toBe(2);
    expect(stepUiScale(1, -1)).toBe(0.9);
    expect(stepUiScale(0.8, -1)).toBe(0.8);
  });
});

describe('interface size shortcuts', () => {
  it('grows with Ctrl/Cmd+Shift+= and Shift++', () => {
    expect(uiScaleShortcut(keyEvent({ code: 'Equal', key: '=' }))).toBe('grow');
    expect(uiScaleShortcut(keyEvent({ code: 'Equal', key: '+' }))).toBe('grow');
    expect(uiScaleShortcut(keyEvent({ code: 'NumpadAdd', key: '+' }))).toBe('grow');
    expect(
      uiScaleShortcut(keyEvent({ code: 'Equal', key: '+', ctrlKey: false, metaKey: true })),
    ).toBe('grow');
  });

  it('shrinks with Ctrl/Cmd+Shift+- and Shift+_', () => {
    expect(uiScaleShortcut(keyEvent({ code: 'Minus', key: '-' }))).toBe('shrink');
    expect(uiScaleShortcut(keyEvent({ code: 'Minus', key: '_' }))).toBe('shrink');
    expect(uiScaleShortcut(keyEvent({ code: 'NumpadSubtract', key: '-' }))).toBe('shrink');
  });

  it('resets with Ctrl/Cmd+Shift+0 or Shift+)', () => {
    expect(uiScaleShortcut(keyEvent({ code: 'Digit0', key: '0' }))).toBe('reset');
    expect(uiScaleShortcut(keyEvent({ code: 'Digit0', key: ')' }))).toBe('reset');
    expect(uiScaleShortcut(keyEvent({ code: 'Numpad0', key: '0' }))).toBe('reset');
  });

  it('leaves the reading zoom shortcuts alone without Shift', () => {
    expect(uiScaleShortcut(keyEvent({ shiftKey: false, code: 'Equal', key: '=' }))).toBeNull();
    expect(uiScaleShortcut(keyEvent({ shiftKey: false, code: 'Minus', key: '-' }))).toBeNull();
    expect(uiScaleShortcut(keyEvent({ shiftKey: false, code: 'Digit0', key: '0' }))).toBeNull();
  });

  it('ignores keys without Ctrl/Cmd, with Alt, or for other keys', () => {
    expect(uiScaleShortcut(keyEvent({ ctrlKey: false, metaKey: false }))).toBeNull();
    expect(uiScaleShortcut(keyEvent({ altKey: true }))).toBeNull();
    expect(uiScaleShortcut(keyEvent({ code: 'KeyA', key: 'A' }))).toBeNull();
    expect(uiScaleShortcut(keyEvent({ code: 'Digit1', key: '!' }))).toBeNull();
  });
});
