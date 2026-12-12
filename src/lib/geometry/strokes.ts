/**
 * Page-space outlines of strokes and shapes (port of the reference `strokes.py`).
 *
 * An `Outline` is a union of filled pieces in page units:
 * - `chains`: round-joined, round-capped polylines with a radius per point (the region within
 *   radius(t) of the polyline, the radius interpolated linearly along each segment);
 * - `polygons`: filled polygons (square caps, arrowheads, shape fills), any winding;
 * - `hulls`: convex polygons that overlap heavily, such as the swept stamps of a pen brush.
 *
 * A whole stroke is one outline, so a translucent colour is applied once to its union and does
 * not darken where pieces overlap, which is how the app draws.
 */
import type { Point } from '../format/note';

export interface Chain {
  points: Point[];
  radii: number[];
  /**
   * The chain is cut here, straight across, rather than capped: a piece of a longer stroke that
   * another piece overlapping its end segment carries on.
   */
  openStart?: boolean;
  openEnd?: boolean;
}

export interface Outline {
  chains: Chain[];
  polygons: Point[][];
  hulls: Point[][];
}

export function emptyOutline(): Outline {
  return { chains: [], polygons: [], hulls: [] };
}

export function extendOutline(target: Outline, other: Outline): void {
  target.chains.push(...other.chains);
  target.polygons.push(...other.polygons);
  target.hulls.push(...other.hulls);
}

/** Samples per quadratic piece; 8 renders identically on the calibration page. */
const SMOOTHING_SUBDIVISIONS = 4;

function samePoint(first: Point, second: Point): boolean {
  return first[0] === second[0] && first[1] === second[1];
}

/** A point of a smoothed path and the value carried with it. */
export type PathSample = [Point, number];

/**
 * The app's stroke smoothing (measured on its export), with a value carried per point, fed one
 * point at a time.
 *
 * Consecutive repeated points are dropped first, keeping the first occurrence's value. The path
 * starts at the first point, uses a quadratic Bezier for each inner point with that point as the
 * control point and the midpoint to the next point as the end, and a straight segment into the
 * last point. `values` (widths) follow the same Bezier weights. With fewer than three distinct
 * points the path is those points.
 */
export class SmoothPathStream {
  private first: PathSample | null = null;
  /** The newest two distinct points. */
  private previous: PathSample | null = null;
  private latest: PathSample | null = null;
  private distinctCount = 0;
  /** Where the next Bezier starts. */
  private start: PathSample | null = null;

  /** Path samples that are final once this point arrives. */
  push(point: Point, value: number): PathSample[] {
    if (this.latest && samePoint(point, this.latest[0])) return [];
    const sample: PathSample = [point, value];
    this.first ??= sample;
    this.previous = this.latest;
    this.latest = sample;
    this.distinctCount++;
    if (this.distinctCount < 3) return [];
    const emitted: PathSample[] = [];
    if (!this.start) {
      this.start = this.first;
      emitted.push(this.first);
    }
    emitted.push(...this.bezier(this.start, this.previous!, sample));
    return emitted;
  }

  /** The rest of the path. The stream is not used after this. */
  finish(): PathSample[] {
    if (this.distinctCount < 3) {
      return [this.first, this.latest].filter(
        (sample, index): sample is PathSample => sample !== null && index < this.distinctCount,
      );
    }
    return [this.latest!];
  }

  clone(): SmoothPathStream {
    return Object.assign(new SmoothPathStream(), this);
  }

  private bezier(start: PathSample, control: PathSample, next: PathSample): PathSample[] {
    const [[controlX, controlY], controlValue] = control;
    const end: PathSample = [
      [(controlX + next[0][0]) / 2, (controlY + next[0][1]) / 2],
      (controlValue + next[1]) / 2,
    ];
    const [[startX, startY], startValue] = start;
    const samples: PathSample[] = [];
    for (let step = 1; step <= SMOOTHING_SUBDIVISIONS; step++) {
      const u = step / SMOOTHING_SUBDIVISIONS;
      const w0 = (1 - u) ** 2;
      const w1 = 2 * u * (1 - u);
      const w2 = u ** 2;
      samples.push([
        [
          w0 * startX + w1 * controlX + w2 * end[0][0],
          w0 * startY + w1 * controlY + w2 * end[0][1],
        ],
        w0 * startValue + w1 * controlValue + w2 * end[1],
      ]);
    }
    this.start = end;
    return samples;
  }
}

/** `SmoothPathStream` over a whole stroke: the path and its values. */
export function smoothPath(points: Point[], values: number[]): [Point[], number[]] {
  if (points.length !== values.length) throw new Error('smoothPath needs one value per point');
  const stream = new SmoothPathStream();
  const outPoints: Point[] = [];
  const outValues: number[] = [];
  for (let index = 0; index < points.length; index++) {
    for (const [pt, val] of stream.push(points[index], values[index])) {
      outPoints.push(pt);
      outValues.push(val);
    }
  }
  if (points.length > 0) {
    for (const [pt, val] of stream.finish()) {
      outPoints.push(pt);
      outValues.push(val);
    }
  }
  return [outPoints, outValues];
}

function turn(origin: Point, a: Point, b: Point): number {
  return (a[0] - origin[0]) * (b[1] - origin[1]) - (a[1] - origin[1]) * (b[0] - origin[0]);
}

/** Andrew's monotone chain; counter-clockwise in (x, y), no repeated end vertex. */
export function convexHull(points: Point[]): Point[] {
  const count = points.length;
  if (count <= 1) return points.slice();
  const sorted = points.slice().sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  // Deduplicate adjacent equal points in-place without string keys or a Map.
  let uniqueCount = 1;
  for (let i = 1; i < count; i++) {
    const pt = sorted[i];
    const prev = sorted[uniqueCount - 1];
    if (pt[0] !== prev[0] || pt[1] !== prev[1]) sorted[uniqueCount++] = pt;
  }
  if (uniqueCount <= 1) return [sorted[0]];
  const lower: Point[] = [];
  for (let i = 0; i < uniqueCount; i++) {
    const point = sorted[i];
    while (lower.length >= 2 && turn(lower[lower.length - 2], lower[lower.length - 1], point) <= 0)
      lower.pop();
    lower.push(point);
  }
  const upper: Point[] = [];
  for (let i = uniqueCount - 1; i >= 0; i--) {
    const point = sorted[i];
    while (upper.length >= 2 && turn(upper[upper.length - 2], upper[upper.length - 1], point) <= 0)
      upper.pop();
    upper.push(point);
  }
  lower.pop();
  upper.pop();
  for (let i = 0; i < upper.length; i++) lower.push(upper[i]);
  return lower;
}

/** Round caps and joins with a width per point. */
export function roundStroke(points: Point[], widths: number[]): Outline {
  if (points.length !== widths.length) throw new Error('roundStroke needs one width per point');
  return {
    chains: [{ points: [...points], radii: widths.map((w) => w / 2) }],
    polygons: [],
    hulls: [],
  };
}

function withoutRepeats(points: Point[]): Point[] {
  const distinct: Point[] = [points[0]];
  for (const point of points.slice(1)) {
    if (!samePoint(point, distinct[distinct.length - 1])) distinct.push(point);
  }
  return distinct;
}

function direction(start: Point, end: Point): number {
  return Math.atan2(end[1] - start[1], end[0] - start[0]);
}

function capHalfSquare(end: Point, width: number, outwardRadians: number): Point[] {
  const half = width / 2;
  const ux = Math.cos(outwardRadians) * half;
  const uy = Math.sin(outwardRadians) * half;
  const vx = -uy;
  const vy = ux;
  const [ex, ey] = end;
  return [
    [ex - vx, ey - vy],
    [ex + ux - vx, ey + uy - vy],
    [ex + ux + vx, ey + uy + vy],
    [ex + vx, ey + vy],
  ];
}

/**
 * Constant-width stroke with square caps and round joins. Each cap is a half-square extending
 * `width / 2` outward past the end point along the end segment and `width / 2` to either side.
 * A zero-length end segment has no direction, so the cap follows the last segment that has one.
 */
export function squareCapStroke(points: Point[], width: number): Outline {
  const outline = roundStroke(
    points,
    points.map(() => width),
  );
  const distinct = withoutRepeats(points);
  if (distinct.length < 2) return outline;
  const startOutward = direction(distinct[1], distinct[0]);
  const endOutward = direction(distinct[distinct.length - 2], distinct[distinct.length - 1]);
  outline.polygons.push(capHalfSquare(distinct[0], width, startOutward));
  outline.polygons.push(capHalfSquare(distinct[distinct.length - 1], width, endOutward));
  return outline;
}

/** Python's floored modulo, which the dash phase relies on. */
function floorMod(value: number, divisor: number): number {
  return value - Math.floor(value / divisor) * divisor;
}

const DASH_EDGE_EPSILON = 1e-9;

/**
 * Cut a polyline into dashes along its arc length: `onLength` drawn, `offLength` skipped, starting
 * with a dash at the first point.
 */
export function splitDashes(points: Point[], onLength: number, offLength: number): Point[][] {
  const period = onLength + offLength;
  const dashes: Point[][] = [];
  let current: Point[] = [points[0]];
  let travelled = 0;
  const drawing = (distance: number) => floorMod(distance, period) < onLength;

  for (let index = 0; index + 1 < points.length; index++) {
    const p0 = points[index];
    const p1 = points[index + 1];
    const segment = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
    const start = travelled;
    const cuts: number[] = [];
    let boundary = Math.floor(start / period) * period;
    while (boundary < start + segment) {
      for (const edge of [boundary, boundary + onLength]) {
        if (start < edge && edge < start + segment) cuts.push(edge);
      }
      boundary += period;
    }
    for (const edge of cuts) {
      const t = (edge - start) / segment;
      const point: Point = [p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t];
      if (drawing(edge - DASH_EDGE_EPSILON)) {
        current.push(point);
        dashes.push(current);
        current = [];
      } else {
        current = [point];
      }
    }
    if (drawing(start + segment - DASH_EDGE_EPSILON)) {
      if (current.length === 0) current = [p0];
      current.push(p1);
    }
    travelled += segment;
  }
  if (current.length > 1) dashes.push(current);
  return dashes.filter((dash) => dash.length > 1);
}
