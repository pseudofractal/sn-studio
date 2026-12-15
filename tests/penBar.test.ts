/** The pen bar's inks and widths, and the colour conversions its editor uses. */
import { describe, expect, it } from 'vitest';
import { hsvToRgb, parseTypedHex, rgbToHsv } from '../src/lib/edit/color';
import {
  inksFromPalette,
  MAX_BAR_SLOTS,
  nextInk,
  nextWidth,
  normaliseBarInks,
  normaliseBarWidths,
  startingInks,
  startingWidths,
  withAddedSlot,
  withoutSlot,
  withSlot,
} from '../src/lib/edit/penBar';
import { ObjectKind } from '../src/lib/format/note';

describe('pen bar slots', () => {
  it('replaces, adds up to ten and removes slots, keeping the last one', () => {
    expect(withSlot([1, 2, 3], 1, 9)).toEqual([1, 9, 3]);
    const full = Array.from({ length: MAX_BAR_SLOTS }, (_, index) => index);
    expect(withAddedSlot(full, 99)).toEqual(full);
    expect(withAddedSlot([1], 2)).toEqual([1, 2]);
    expect(withoutSlot([1, 2, 3], 0)).toEqual([2, 3]);
    expect(withoutSlot([7], 0)).toEqual([7]);
  });

  it('takes a palette as at most ten distinct inks', () => {
    const palette = [1, 1, 2, ...Array.from({ length: 20 }, (_, index) => 10 + index)];
    const inks = inksFromPalette(palette);
    expect(inks).toHaveLength(MAX_BAR_SLOTS);
    expect(inks.slice(0, 3)).toEqual([1, 2, 10]);
  });

  it('gives a new ink a colour not in the bar yet', () => {
    expect(nextInk([0x000000, 0x1e66f5], [0x000000, 0x1e66f5, 0xd20f39])).toBe(0xd20f39);
    const made = nextInk([0xff0000], [0xff0000]);
    expect(made).not.toBe(0xff0000);
    expect(rgbToHsv(made).h).toBeCloseTo(137.5, 0);
  });

  it('starts each pen at half, once and twice its usual width; a new width is wider', () => {
    expect(startingWidths(ObjectKind.Ballpoint)).toEqual([0.2, 0.4, 0.8]);
    expect(startingWidths(ObjectKind.Highlighter)).toEqual([2.5, 5, 10]);
    expect(nextWidth([0.2, 0.4, 0.8])).toBe(1.2);
    expect(nextWidth([10])).toBe(10);
  });

  it('brings stored inks and widths back to valid ones', () => {
    expect(normaliseBarInks(null)).toEqual(startingInks());
    expect(normaliseBarInks({ ink: [0xff0000, 'red', -1], highlighter: [] })).toEqual({
      ink: [0xff0000],
      highlighter: startingInks().highlighter,
    });
    expect(
      normaliseBarWidths({
        [ObjectKind.Ballpoint]: [0.3, 50, 'x'],
        9999: [1],
        [ObjectKind.Pencil]: [],
      }),
    ).toEqual({ [ObjectKind.Ballpoint]: [0.3, 10] });
  });
});

describe('colour conversions', () => {
  it('goes from RGB to hue, saturation and value and back', () => {
    for (const rgb of [0x000000, 0xffffff, 0xd20f39, 0x1e66f5, 0x40a02b, 0x808080, 0xffd60a]) {
      expect(hsvToRgb(rgbToHsv(rgb))).toBe(rgb);
    }
    expect(rgbToHsv(0xff0000)).toEqual({ h: 0, s: 1, v: 1 });
    expect(hsvToRgb({ h: 120, s: 1, v: 1 })).toBe(0x00ff00);
    expect(hsvToRgb({ h: 600, s: 1, v: 1 })).toBe(0x0000ff);
  });

  it('reads hex typed by hand', () => {
    expect(parseTypedHex('#D20F39')).toBe(0xd20f39);
    expect(parseTypedHex(' abc ')).toBe(0xaabbcc);
    expect(parseTypedHex('#12345')).toBeNull();
    expect(parseTypedHex('red')).toBeNull();
  });
});
