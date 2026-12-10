/**
 * Page-space outline and hatching of a tape (object kind 39). A tape's point segment holds its path
 * in local coordinates and field 5 its width, the same as a pen's. Measured on the app's screen:
 * - Straight: a band of the tape's width between the segment's two ends, with round ends;
 * - Rectangle: the rectangle with the two points as opposite corners;
 * - Freeform: a band of the tape's width along the drawn path, with round joins and ends.
 * Every tape is opaque and crossed by thin lighter lines at 45°, rising to the right.
 * Other tape shapes throw FormatError, so a new one is reported instead of drawn wrongly.
 */
import { Clipper, FillRule } from 'clipper2-ts';
import {
  applyAffine,
  FormatError,
  pagePoints,
  pageWidth,
  TapeShape,
  type PageObject,
  type Point,
} from '../format/note';
import type { Rings } from './polygons';
import type { Outline } from './strokes';

/**
 * Distance between hatch lines, measured across them in page units. Measured on a screenshot of the
 * sample page: the rectangle tape's lines are closer together than the line tapes'.
 */
const HATCH_SPACING: Record<number, number> = {
  [TapeShape.Rectangle]: 15.8,
  [TapeShape.Straight]: 18.9,
  [TapeShape.Freeform]: 18.9,
};
/** Width of a hatch line in page units, from the same screenshot. */
export const HATCH_LINE_WIDTH = 2;
/** Decimal places Clipper keeps when cutting the hatching to the tape. */
const HATCH_PRECISION = 3;

export function tapeOutline(object: PageObject): Outline {
  const local = object.points ?? [];
  const shape = object.tape?.shape;
  if (local.length < 2) throw new FormatError(`tape ${object.uuid} has fewer than two points`);
  const halfWidth = pageWidth(object) / 2;
  const outline: Outline = { chains: [], polygons: [], hulls: [] };

  if (shape === TapeShape.Rectangle) {
    const [first, second] = [local[0], local[local.length - 1]];
    const corners: Point[] = [
      [first.x, first.y],
      [second.x, first.y],
      [second.x, second.y],
      [first.x, second.y],
    ];
    outline.polygons.push(corners.map(([x, y]) => applyAffine(object.transform, x, y) as Point));
    return outline;
  }

  const points = pagePoints(object);
  if (shape === TapeShape.Straight) {
    const [start, end] = [points[0], points[points.length - 1]];
    if (start[0] === end[0] && start[1] === end[1]) {
      throw new FormatError(`tape ${object.uuid} has no length`);
    }
    outline.chains.push({ points: [start, end], radii: [halfWidth, halfWidth] });
    return outline;
  }

  if (shape === TapeShape.Freeform) {
    outline.chains.push({ points, radii: points.map(() => halfWidth) });
    return outline;
  }
  throw new FormatError(`tape ${object.uuid}: unsupported tape shape ${shape}`);
}

/**
 * The hatch lines of a tape, cut to its body. `body` is the tape outline as rings whose nonzero
 * fill is the tape. Lines follow x + y = constant (rising to the right on the y-down page), one
 * every `HATCH_SPACING` across, counted from the page origin.
 */
export function tapeHatch(object: PageObject, body: Rings): Rings {
  const spacing = HATCH_SPACING[object.tape?.shape ?? -1];
  if (spacing === undefined) {
    throw new FormatError(`tape ${object.uuid}: unsupported tape shape ${object.tape?.shape}`);
  }
  const vertices = body.flat();
  if (vertices.length === 0) return [];
  // Positions across the lines (along (1, 1)/√2) and along them (along (1, -1)/√2).
  const across = vertices.map(({ x, y }) => (x + y) / Math.SQRT2);
  const along = vertices.map(({ x, y }) => (x - y) / Math.SQRT2);
  const alongStart = Math.min(...along);
  const alongEnd = Math.max(...along);
  const toPage = (acrossValue: number, alongValue: number) => ({
    x: (acrossValue + alongValue) / Math.SQRT2,
    y: (acrossValue - alongValue) / Math.SQRT2,
  });
  const half = HATCH_LINE_WIDTH / 2;
  const strips: Rings = [];
  const first = Math.ceil((Math.min(...across) - half) / spacing);
  const last = Math.floor((Math.max(...across) + half) / spacing);
  for (let index = first; index <= last; index++) {
    const centre = index * spacing;
    strips.push([
      toPage(centre - half, alongStart),
      toPage(centre - half, alongEnd),
      toPage(centre + half, alongEnd),
      toPage(centre + half, alongStart),
    ]);
  }
  return Clipper.intersectD(strips, body, FillRule.NonZero, HATCH_PRECISION);
}
