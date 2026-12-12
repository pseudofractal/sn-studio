/**
 * Strokes drawn while they are written: the settled pieces and the tail of a live outline must
 * cover what the page draws for the finished stroke.
 */
import { Clipper, EndType, FillRule, JoinType } from 'clipper2-ts';
import { describe, expect, it } from 'vitest';
import { ObjectKind, type InkPoint } from '../src/lib/format/note';
import { brushFor, strokeObject, WRITING_PENS } from '../src/lib/edit/drawing';
import { liveOutline, penOutline, type LivePoint } from '../src/lib/geometry/pens';
import { signedArea, type Rings } from '../src/lib/geometry/polygons';
import { outlineRings } from '../src/lib/geometry/union';
import { extendOutline, type Outline } from '../src/lib/geometry/strokes';

const EMPTY_NOTE = { pages: [] } as never;
const FULL_PRESSURE = 32767;
/**
 * How far (page units) one outline may reach past the other: the union and the widening round
 * coordinates to 0.001 units.
 */
const EDGE_TOLERANCE = 0.005;
/** Decimal places the union and widening keep, as `unionRings` does. */
const UNION_PRECISION = 3;
/** Clipper's default; unused with round joins. */
const MITER_LIMIT = 2;
/** Area left after the comparison, from the union rounding coordinates to 0.001 units. */
const ROUNDING_AREA = 1e-3;

/** A deterministic wavy stroke with varying speed and pressure, and some repeated points. */
function wavyPoints(count: number, seed: number): InkPoint[] {
  let state = seed;
  const random = () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
  const points: InkPoint[] = [];
  let x = 100;
  let y = 300;
  for (let index = 0; index < count; index++) {
    const repeat = index > 0 && random() < 0.05;
    if (!repeat) {
      x += 0.5 + 3 * random();
      y += 6 * Math.sin(index / 5) + 2 * (random() - 0.5);
    }
    points.push({
      x,
      y,
      tiltX: 33,
      tiltY: 12,
      pressure: Math.round(FULL_PRESSURE * (0.3 + 0.7 * random())),
      timeMs: index * 8,
    });
  }
  return points;
}

function strokeOf(kind: number, points: InkPoint[]) {
  const pen = WRITING_PENS.find((candidate) => candidate.kind === kind)!;
  return strokeObject({
    uuid: `live-${kind}`,
    pen: { kind, rgb: 0, widthMm: pen.defaultWidthMm },
    brush: brushFor(EMPTY_NOTE, kind),
    points,
    createdMs: 0,
  });
}

/** Area of `rings` further than `EDGE_TOLERANCE` from `otherRings`. */
function areaOutside(rings: Rings, otherRings: Rings): number {
  const widened = Clipper.inflatePathsD(
    otherRings,
    EDGE_TOLERANCE,
    JoinType.Round,
    EndType.Polygon,
    MITER_LIMIT,
    UNION_PRECISION,
  );
  return Clipper.differenceD(rings, widened, FillRule.NonZero, UNION_PRECISION).reduce(
    (sum, ring) => sum + signedArea(ring),
    0,
  );
}

/** Each outline is unioned once: a union of a long highlighter stroke takes about half a second. */
function expectSameShape(live: Outline, finished: Outline): void {
  const liveRings = outlineRings(live);
  const finishedRings = outlineRings(finished);
  expect(areaOutside(liveRings, finishedRings)).toBeLessThanOrEqual(ROUNDING_AREA);
  expect(areaOutside(finishedRings, liveRings)).toBeLessThanOrEqual(ROUNDING_AREA);
}

/** Feed the points one by one, taking settled pieces now and then, as the page view does. */
function writeLive(
  kind: number,
  points: InkPoint[],
  widthScale: number,
  takeEvery: number,
  predicted: InkPoint[] = [],
): Outline {
  const live = liveOutline(strokeOf(kind, points.slice(0, 1)), widthScale);
  const drawn: Outline = { chains: [], polygons: [], hulls: [] };
  points.forEach((point, index) => {
    live.add(point);
    if (index % takeEvery === 0) extendOutline(drawn, live.takeSettled());
  });
  extendOutline(drawn, live.takeSettled());
  extendOutline(drawn, live.tail(predicted as LivePoint[]));
  return drawn;
}

describe('live outline', () => {
  for (const pen of WRITING_PENS) {
    it(`covers the finished ${pen.label.toLowerCase()} stroke`, () => {
      for (const [count, seed, takeEvery] of [
        [1, 1, 1],
        [2, 2, 1],
        [3, 3, 2],
        [40, 4, 3],
        [400, 5, 7],
      ]) {
        const points = wavyPoints(count, seed);
        const finished = penOutline(strokeOf(pen.kind, points), 1.5, 0);
        const live = writeLive(pen.kind, points, 1.5, takeEvery);
        const isEnginePen =
          pen.kind === ObjectKind.Ballpoint || pen.kind === ObjectKind.Calligraphy;
        if (isEnginePen) {
          // The same brush stamps in the same order.
          expect(live.hulls).toEqual(finished.hulls);
        } else {
          expectSameShape(live, finished);
        }
      }
    });
  }

  it('draws predicted points as if they had been written', () => {
    const points = wavyPoints(60, 9);
    for (const kind of [ObjectKind.Ballpoint, ObjectKind.Fountain, ObjectKind.Calligraphy]) {
      const withPrediction = writeLive(kind, points.slice(0, 50), 1, 4, points.slice(50));
      const written = writeLive(kind, points, 1, 4);
      expectSameShape(withPrediction, written);
    }
  });

  it('refuses pens this app does not write', () => {
    const stroke = { ...strokeOf(ObjectKind.Highlighter, wavyPoints(2, 1)), roundCorner: false };
    expect(() => liveOutline(stroke)).toThrow(/cannot be written here/);
  });
});
