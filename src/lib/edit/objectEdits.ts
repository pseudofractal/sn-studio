/**
 * Moving, resizing and recolouring objects with the select tool: which objects can be, the box
 * around a selection, and the page-space matrices the edits record (see `layers.ts`).
 *
 * Only objects drawn from outlines in page space can be moved and resized: pen strokes, shapes,
 * tapes and pictures. Text boxes, tables, tags and excerpts lay their contents out from their
 * bounds and styles in ways not known well enough to move them safely. Recolouring writes the main
 * colour, so it is offered for pen strokes, shapes and tapes.
 */
import { IDENTITY, ObjectKind, type Affine, type PageObject, type Rect } from '../format/note';
import { isPenStroke } from '../render/scene';

/** The smallest a resize may make a selection, as a fraction of its size. */
export const MIN_SCALE = 0.05;

const MOVABLE_KINDS: ReadonlySet<number> = new Set([
  ObjectKind.Shape,
  ObjectKind.Tape,
  ObjectKind.Image,
  ObjectKind.Sticker,
]);
const RECOLOURABLE_KINDS: ReadonlySet<number> = new Set([ObjectKind.Shape, ObjectKind.Tape]);

/** An overflow piece shows part of an object on the neighbouring page and moves with it there. */
export function canMove(object: PageObject): boolean {
  return !object.overflow && (isPenStroke(object) || MOVABLE_KINDS.has(object.kind));
}

export function canRecolour(object: PageObject): boolean {
  return !object.overflow && (isPenStroke(object) || RECOLOURABLE_KINDS.has(object.kind));
}

/** The box around the objects in page space, or null for none. */
export function boundsOf(objects: readonly PageObject[]): Rect | null {
  if (!objects.length) return null;
  return objects.reduce<Rect>(
    (box, { bounds }) => ({
      left: Math.min(box.left, bounds.left),
      top: Math.min(box.top, bounds.top),
      right: Math.max(box.right, bounds.right),
      bottom: Math.max(box.bottom, bounds.bottom),
    }),
    { ...objects[0].bounds },
  );
}

export function translation(dx: number, dy: number): Affine {
  return { ...IDENTITY, c: dx, f: dy };
}

/** Scale by `scale` around the point (x, y), which stays where it is. */
export function scaleAbout(x: number, y: number, scale: number): Affine {
  const clamped = Math.max(scale, MIN_SCALE);
  return { a: clamped, b: 0, c: x - clamped * x, d: 0, e: clamped, f: y - clamped * y };
}
