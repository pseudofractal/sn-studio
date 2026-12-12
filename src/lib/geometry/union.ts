/**
 * Merging outline pieces into clean non-overlapping rings with `clipper2-ts`. Kept apart from
 * `polygons.ts` so the main renderer thread does not bundle `clipper2-ts` (only the geometry
 * worker and exports need unions).
 */
import { Clipper, FillRule } from 'clipper2-ts';
import { outlinePieces, type Ring, type Rings } from './polygons';
import type { Outline } from './strokes';

/** Decimal places Clipper keeps; 3 = 0.001 page units, ten times finer than the arcs. */
const UNION_PRECISION = 3;

/** Merge pieces into the rings of their union (outer rings positive, holes negative). */
export function unionRings(pieces: Ring[]): Rings {
  if (pieces.length === 0) return [];
  return Clipper.unionD(pieces, [], FillRule.NonZero, UNION_PRECISION);
}

export function outlineRings(outline: Outline): Rings {
  return unionRings(outlinePieces(outline));
}
