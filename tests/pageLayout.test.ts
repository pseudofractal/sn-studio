/** Placing pages in the page view's column for continuous scrolling. */
import { describe, expect, it } from 'vitest';
import {
  mostVisiblePage,
  pageNearest,
  pagesWithin,
  stackPages,
} from '../src/lib/render/pageLayout';

const GAP = 60;
const PORTRAIT = { width: 1404, height: 1872 };
const LANDSCAPE = { width: 1872, height: 1404 };

describe('stackPages', () => {
  it('stacks pages with gaps and centres narrower ones', () => {
    const stack = stackPages([PORTRAIT, LANDSCAPE, PORTRAIT], GAP);
    expect(stack.width).toBe(1872);
    expect(stack.height).toBe(1872 + GAP + 1404 + GAP + 1872);
    expect(stack.boxes[0]).toEqual({ left: 234, top: 0, right: 1638, bottom: 1872 });
    expect(stack.boxes[1]).toEqual({ left: 0, top: 1932, right: 1872, bottom: 3336 });
    expect(stack.boxes[2].top).toBe(3336 + GAP);
  });

  it('has no size without pages', () => {
    expect(stackPages([], GAP)).toEqual({ boxes: [], width: 0, height: 0 });
  });
});

describe('finding pages in the stack', () => {
  const stack = stackPages([PORTRAIT, PORTRAIT, PORTRAIT], GAP);

  it('lists the pages a band reaches', () => {
    expect(pagesWithin(stack, 0, 100)).toEqual([0]);
    expect(pagesWithin(stack, 1800, 2000)).toEqual([0, 1]);
    // A band inside the gap reaches no page.
    expect(pagesWithin(stack, 1880, 1920)).toEqual([]);
  });

  it('picks the page showing the most of itself, the first one on a tie', () => {
    const view = (top: number, bottom: number) => ({ left: 0, top, right: 1404, bottom });
    expect(mostVisiblePage(stack, view(1500, 2700))).toBe(1);
    expect(mostVisiblePage(stack, view(1000, 2500))).toBe(0);
    // Both whole pages show: the first counts.
    expect(mostVisiblePage(stack, view(-100, 4000))).toBe(0);
    expect(mostVisiblePage(stack, view(9000, 9500))).toBeNull();
  });

  it('finds the page at a height, or the nearest one from a gap or past the ends', () => {
    expect(pageNearest(stack, 100)).toBe(0);
    expect(pageNearest(stack, 1880)).toBe(0);
    expect(pageNearest(stack, 1925)).toBe(1);
    expect(pageNearest(stack, -500)).toBe(0);
    expect(pageNearest(stack, 99_999)).toBe(2);
    expect(pageNearest(stackPages([], GAP), 0)).toBeNull();
  });
});
