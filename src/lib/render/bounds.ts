/**
 * Page-unit bounds of draw operations, so a renderer can skip what lies outside the area it draws
 * and redraw only the area an edit touched.
 */
import type { Rect } from '../format/note';
import type { FlatRings } from '../geometry/objects';
import { textLines } from './canvas';
import type { DrawOp, TextOp } from './scene';

/** Page-wide operations (background, template lines and dots) are drawn everywhere. */
const EVERYWHERE: Rect = { left: -Infinity, top: -Infinity, right: Infinity, bottom: Infinity };
/** Glyphs reach above the baseline by at most this many ems in the bundled fonts, with room. */
const GLYPH_ASCENT_EMS = 1.2;
/** ...and below it, decorations included. */
const GLYPH_DESCENT_EMS = 0.6;
/** Italic and swash glyphs may overhang their advance by this many ems. */
const GLYPH_OVERHANG_EMS = 0.5;

const ringsBoundsCache = new WeakMap<FlatRings, Rect>();
const opBoundsCache = new WeakMap<DrawOp, Rect>();

export function ringsBounds(rings: FlatRings): Rect {
  const cached = ringsBoundsCache.get(rings);
  if (cached) return cached;
  const bounds = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  for (let index = 0; index < rings.coords.length; index += 2) {
    bounds.left = Math.min(bounds.left, rings.coords[index]);
    bounds.right = Math.max(bounds.right, rings.coords[index]);
    bounds.top = Math.min(bounds.top, rings.coords[index + 1]);
    bounds.bottom = Math.max(bounds.bottom, rings.coords[index + 1]);
  }
  ringsBoundsCache.set(rings, bounds);
  return bounds;
}

export function intersects(first: Rect, second: Rect): boolean {
  return (
    first.left <= second.right &&
    second.left <= first.right &&
    first.top <= second.bottom &&
    second.top <= first.bottom
  );
}

export function unionRect(first: Rect, second: Rect): Rect {
  return {
    left: Math.min(first.left, second.left),
    top: Math.min(first.top, second.top),
    right: Math.max(first.right, second.right),
    bottom: Math.max(first.bottom, second.bottom),
  };
}

/** Text can run past its box (a long word, a tall font), so the laid-out lines are measured. */
function textBounds(op: TextOp): Rect {
  let bounds = op.rect;
  const overhang = GLYPH_OVERHANG_EMS * op.size;
  for (const line of textLines(op)) {
    for (const run of line.runs) {
      bounds = unionRect(bounds, {
        left: run.x - overhang,
        top: line.baseline - GLYPH_ASCENT_EMS * op.size,
        right: run.x + run.width + overhang,
        bottom: line.baseline + GLYPH_DESCENT_EMS * op.size,
      });
    }
  }
  return bounds;
}

/** The area an operation may paint, in page units. */
export function opBounds(op: DrawOp): Rect {
  const cached = opBoundsCache.get(op);
  if (cached) return cached;
  let bounds: Rect;
  switch (op.kind) {
    case 'fill':
      bounds = ringsBounds(op.rings);
      break;
    case 'picture':
    case 'pdfPage':
      bounds = op.rect;
      break;
    case 'text':
      bounds = textBounds(op);
      break;
    default:
      bounds = EVERYWHERE;
  }
  opBoundsCache.set(op, bounds);
  return bounds;
}
