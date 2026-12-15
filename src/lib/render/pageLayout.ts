/**
 * Where the page view places its pages: one page on its own, or every page stacked in a column for
 * continuous scrolling, one by one or two side by side. Positions are in page units (0.1 mm) from the top-left of the column, so
 * they scale with the zoom like the pages themselves.
 */
import type { Rect } from '../format/note';

export interface PageSize {
  width: number;
  height: number;
}

export interface PageStack {
  /** Each page's box in the column, in the order given. */
  boxes: Rect[];
  /** The column's size: the widest page, and every page with the gaps between them. */
  width: number;
  height: number;
}

/** Stack pages top to bottom, `gap` page units apart, each centred across the widest page. */
export function stackPages(sizes: readonly PageSize[], gap: number): PageStack {
  const width = Math.max(0, ...sizes.map((size) => size.width));
  const boxes: Rect[] = [];
  let top = 0;
  for (const size of sizes) {
    const left = (width - size.width) / 2;
    boxes.push({ left, top, right: left + size.width, bottom: top + size.height });
    top += size.height + gap;
  }
  const height = sizes.length ? top - gap : 0;
  return { boxes, width, height };
}

/**
 * Lay pages out two by two like an open book: pages 1 and 2 side by side, then 3 and 4, and so on.
 * Each pair meets at the middle of the column with `fold` page units between them, and pairs are
 * `gap` apart. A last odd page stands on the left.
 */
export function spreadPages(sizes: readonly PageSize[], gap: number, fold: number): PageStack {
  const leftWidth = Math.max(0, ...sizes.filter((_, i) => i % 2 === 0).map((size) => size.width));
  const rightWidth = Math.max(0, ...sizes.filter((_, i) => i % 2 === 1).map((size) => size.width));
  const middle = leftWidth + fold / 2;
  const boxes: Rect[] = [];
  let top = 0;
  for (let first = 0; first < sizes.length; first += 2) {
    const left = sizes[first];
    const right = sizes[first + 1];
    const rowHeight = Math.max(left.height, right?.height ?? 0);
    const leftEdge = middle - fold / 2 - left.width;
    boxes.push({ left: leftEdge, top, right: leftEdge + left.width, bottom: top + left.height });
    if (right) {
      const rightEdge = middle + fold / 2;
      boxes.push({
        left: rightEdge,
        top,
        right: rightEdge + right.width,
        bottom: top + right.height,
      });
    }
    top += rowHeight + gap;
  }
  const height = sizes.length ? top - gap : 0;
  const width = sizes.length > 1 ? leftWidth + fold + rightWidth : leftWidth;
  return { boxes, width, height };
}

function overlap(start: number, end: number, otherStart: number, otherEnd: number): number {
  return Math.max(0, Math.min(end, otherEnd) - Math.max(start, otherStart));
}

/** Indices of the pages that reach into the band from `top` to `bottom`, in order. */
export function pagesWithin(stack: PageStack, top: number, bottom: number): number[] {
  const indices: number[] = [];
  stack.boxes.forEach((box, index) => {
    if (box.bottom > top && box.top < bottom) indices.push(index);
  });
  return indices;
}

/**
 * The page showing the most of itself in `view` (by area), or null when none shows. Of pages
 * showing the same area, the first wins, so the top page of a fully visible pair counts.
 */
export function mostVisiblePage(stack: PageStack, view: Rect): number | null {
  let best: number | null = null;
  let bestArea = 0;
  stack.boxes.forEach((box, index) => {
    const area =
      overlap(box.left, box.right, view.left, view.right) *
      overlap(box.top, box.bottom, view.top, view.bottom);
    if (area > bestArea) {
      best = index;
      bestArea = area;
    }
  });
  return best;
}

/** The page at height `y`, or the nearest one when `y` falls in a gap or past the ends. */
export function pageNearest(stack: PageStack, y: number): number | null {
  let nearest: number | null = null;
  let nearestDistance = Infinity;
  stack.boxes.forEach((box, index) => {
    const distance = y < box.top ? box.top - y : y > box.bottom ? y - box.bottom : 0;
    if (distance < nearestDistance) {
      nearest = index;
      nearestDistance = distance;
    }
  });
  return nearest;
}
