/**
 * Panel widths and page ranges: pure layout logic behind the resizable panels and the export
 * section.
 */
import { describe, expect, it } from 'vitest';
import {
  defaultLayoutPreferences,
  MIN_PAGE_LIST_WIDTH,
  MIN_SIDE_PANEL_WIDTH,
  MIN_VIEW_WIDTH,
  normaliseLayoutPreferences,
  RAIL_WIDTH,
  resolveLayout,
} from '../src/lib/layout';
import { formatPageRange, PageRangeError, parsePageRange } from '../src/lib/pageRange';

describe('panel widths', () => {
  it('splits a wide window 10 / 60 / 30 by default', () => {
    const widths = resolveLayout(1920, defaultLayoutPreferences());
    expect(widths.pageList).toBe(192);
    expect(widths.sidePanel + RAIL_WIDTH).toBe(576);
  });

  it('keeps dragged widths', () => {
    const widths = resolveLayout(1920, { pageList: 300, sidePanel: 500, sidePanelExpanded: false });
    expect(widths).toEqual({ pageList: 300, sidePanel: 500 });
  });

  it('expands the side panel to half the window', () => {
    const widths = resolveLayout(1920, { pageList: null, sidePanel: 300, sidePanelExpanded: true });
    expect(widths.sidePanel).toBe(960);
  });

  it('keeps room for the page view, narrowing the side panel first', () => {
    const windowWidth = 1000;
    const widths = resolveLayout(windowWidth, {
      pageList: 200,
      sidePanel: 900,
      sidePanelExpanded: false,
    });
    expect(widths.pageList).toBe(200);
    expect(widths.pageList + widths.sidePanel + RAIL_WIDTH + MIN_VIEW_WIDTH).toBe(windowWidth);
  });

  it('never goes below the minimum widths', () => {
    const widths = resolveLayout(600, { pageList: 400, sidePanel: 400, sidePanelExpanded: false });
    expect(widths).toEqual({ pageList: MIN_PAGE_LIST_WIDTH, sidePanel: MIN_SIDE_PANEL_WIDTH });
  });

  it('ignores unusable stored values', () => {
    expect(normaliseLayoutPreferences({ pageList: 'wide', sidePanel: -5 })).toEqual(
      defaultLayoutPreferences(),
    );
    expect(normaliseLayoutPreferences(null)).toEqual(defaultLayoutPreferences());
  });
});

describe('page ranges', () => {
  it('reads pages, ranges and open ends', () => {
    expect(parsePageRange('1-3, 6', 10)).toEqual([0, 1, 2, 5]);
    expect(parsePageRange('8-', 10)).toEqual([7, 8, 9]);
    expect(parsePageRange('-2', 10)).toEqual([0, 1]);
    expect(parsePageRange(' 2 – 3 ,2', 10)).toEqual([1, 2]);
  });

  it('rejects text that is not a range', () => {
    expect(() => parsePageRange('', 5)).toThrow(PageRangeError);
    expect(() => parsePageRange('a', 5)).toThrow('"a" is not a page or a range');
    expect(() => parsePageRange('-', 5)).toThrow(PageRangeError);
    expect(() => parsePageRange('4-2', 5)).toThrow('outside pages 1-5');
    expect(() => parsePageRange('0', 5)).toThrow(PageRangeError);
    expect(() => parsePageRange('6', 5)).toThrow(PageRangeError);
  });

  it('writes the shortest range text', () => {
    expect(formatPageRange([0, 1, 2, 5])).toBe('1-3, 6');
    expect(formatPageRange([4])).toBe('5');
    expect(formatPageRange([])).toBe('');
  });
});
