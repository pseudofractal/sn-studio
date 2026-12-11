/**
 * Geometric shapes (object kind 40): every geometry the app stores, built from synthetic feature
 * collections. Sizes the app does not store (arrowheads, bracket curls) are checked against the
 * measured constants in `shapes.ts`.
 */
import { describe, expect, it } from 'vitest';
import {
  FormatError,
  IDENTITY,
  ObjectKind,
  type Affine,
  type PageObject,
  type Point,
  type ShapeFeature,
} from '../src/lib/format/note';
import { shapeGeometry } from '../src/lib/geometry/pens';
import { shapePageOutline } from '../src/lib/geometry/shapes';

const WIDTH = 4;
const WING_LENGTH = 21.5;
const WING_ANGLE = Math.PI / 6;

function feature(
  type: string,
  coordinates: unknown,
  extra: Partial<ShapeFeature['geometry']> = {},
  properties: ShapeFeature['properties'] = {},
): ShapeFeature {
  return { geometry: { type, coordinates, ...extra }, properties };
}

function shape(features: ShapeFeature[], transform: Affine = IDENTITY): PageObject {
  return {
    uuid: 'shape',
    kind: ObjectKind.Shape,
    createdMs: 1,
    modifiedMs: 1,
    argb: 0xff000000,
    width: WIDTH,
    bounds: { left: 0, top: 0, right: 0, bottom: 0 },
    transform,
    deleted: false,
    drawAtBottom: false,
    roundCorner: true,
    lineStyle: 0,
    brush: null,
    pointsFileId: null,
    featureCollection: { features },
    resource: null,
    shapeFillArgb: null,
    points: null,
    text: null,
    table: null,
    tags: null,
    tape: null,
    excerpt: null,
    transcript: null,
    overflow: null,
  };
}

function bounds(points: Point[]): [number, number, number, number] {
  const xs = points.map((point) => point[0]);
  const ys = points.map((point) => point[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

function expectPoint(actual: Point, expected: Point) {
  expect(actual[0]).toBeCloseTo(expected[0], 6);
  expect(actual[1]).toBeCloseTo(expected[1], 6);
}

describe('shape outlines', () => {
  it('draws a quadratic curve through its control point', () => {
    const start: Point = [0, 0];
    const control: Point = [50, 100];
    const end: Point = [100, 0];
    const [curve] = shapePageOutline(
      shape([feature('MultiPoint', [start, control, end], {}, { subType: 'Curve' })]),
    ).paths;
    expectPoint(curve.points[0], start);
    expectPoint(curve.points[curve.points.length - 1], end);
    // The curve's lowest point is halfway to the control point: 0.25 P0 + 0.5 P1 + 0.25 P2.
    expect(bounds(curve.points)[3]).toBeCloseTo(50, 6);
  });

  it('adds open arrowheads of a fixed size, whatever the stroke width', () => {
    const paths = shapePageOutline(
      shape([
        feature(
          'DirectionLine',
          [
            [0, 0],
            [100, 0],
          ],
          { drawEndArrow: true },
        ),
      ]),
    ).paths;
    expect(paths).toHaveLength(2);
    const [first, tip, second] = paths[1].points;
    expectPoint(tip, [100, 0]);
    const wingX = 100 - WING_LENGTH * Math.cos(WING_ANGLE);
    const wingY = WING_LENGTH * Math.sin(WING_ANGLE);
    expectPoint(first, [wingX, -wingY]);
    expectPoint(second, [wingX, wingY]);
    expect(paths[1].closed).toBe(false);
  });

  it('puts arrowheads at both ends of a two-way line and at the end of a curvy arrow', () => {
    const twoWay = shapePageOutline(
      shape([
        feature(
          'BidirectionalLine',
          [
            [0, 0],
            [0, 80],
          ],
          { drawStartArrow: true, drawEndArrow: true },
        ),
      ]),
    ).paths;
    expect(twoWay.map((path) => path.points[1] ?? null).slice(1)).toEqual([
      [0, 80],
      [0, 0],
    ]);
    const curvy = shapePageOutline(
      shape([
        feature(
          'MultiPoint',
          [
            [0, 0],
            [50, 50],
            [100, 0],
          ],
          {},
          { subType: 'CurvyArrow' },
        ),
      ]),
    ).paths;
    expect(curvy).toHaveLength(2);
    expectPoint(curvy[1].points[1], [100, 0]);
  });

  it('curls a bracket 10 units past its ends and jogs out to its tip', () => {
    const tip: Point = [30, 100];
    const [path] = shapePageOutline(
      shape([feature('MultiPoint', [tip, [0, 0], [0, 400]], {}, { subType: 'Bracket' })]),
    ).paths;
    // Curls bend away from the tip (towards negative x) and reach 10 past each end.
    expect(bounds(path.points)).toEqual([-10, -10, 30, 410]);
    // The jog starts a tenth of the length either side of the tip, capped at 20.
    const tipIndex = path.points.findIndex((point) => point[0] === tip[0] && point[1] === tip[1]);
    expectPoint(path.points[tipIndex - 1], [0, 80]);
    expectPoint(path.points[tipIndex + 1], [0, 120]);
  });

  it('draws arcs from start angle and sweep, clockwise on the page', () => {
    const [arc] = shapePageOutline(
      shape([
        feature(
          'MultiPoint',
          [
            [0, 80],
            [200, 120],
            [0, 180],
          ],
          {},
          { subType: 'Arc' },
        ),
      ]),
    ).paths;
    expectPoint(arc.points[0], [200, 100]);
    expectPoint(arc.points[arc.points.length - 1], [0, 100]);
    // Positive angles go down the page: the front of a sphere's equator.
    expect(bounds(arc.points)[3]).toBeCloseTo(120, 6);
    expect(bounds(arc.points)[1]).toBeCloseTo(100, 6);
  });

  it('draws circles like ovals, inscribed in their box', () => {
    const [circle] = shapePageOutline(
      shape(
        [
          feature(
            'MultiPoint',
            [
              [0, 0],
              [2, 2],
            ],
            {},
            { subType: 'Circle' },
          ),
        ],
        {
          ...IDENTITY,
          a: 50,
          e: 50,
        },
      ),
    ).paths;
    expect(circle.closed).toBe(true);
    expect(bounds(circle.points)).toEqual([0, 0, 100, 100].map((v) => expect.closeTo(v, 6)));
  });

  it('draws coordinate axes from their segments and leaves out their frame', () => {
    const paths = shapePageOutline(
      shape([
        feature('MultiPoint', [
          [0, 0],
          [200, 200],
        ]),
        feature('MultiLineString', [
          [
            [0, 100],
            [200, 100],
          ],
          [
            [100, 200],
            [100, 0],
          ],
        ]),
      ]),
    ).paths;
    expect(paths.map((path) => path.points)).toEqual([
      [
        [0, 100],
        [200, 100],
      ],
      [
        [100, 200],
        [100, 0],
      ],
    ]);
  });

  it('chains edge lists into closed and open paths', () => {
    const [triangle] = shapePageOutline(
      shape([
        feature('Polyline', [
          [
            [0, 0],
            [10, 0],
          ],
          [
            [10, 0],
            [5, 8],
          ],
          [
            [5, 8],
            [0, 0],
          ],
        ]),
      ]),
    ).paths;
    expect(triangle).toMatchObject({
      closed: true,
      points: [
        [0, 0],
        [10, 0],
        [5, 8],
      ],
    });
    const split = shapePageOutline(
      shape([
        feature('RightTrapezoid', [
          [
            [0, 0],
            [10, 0],
          ],
          [
            [20, 0],
            [30, 0],
          ],
        ]),
      ]),
    ).paths;
    expect(split.map((path) => path.closed)).toEqual([false, false]);
  });

  it('draws a wave line as a sine of its stored wavelength and amplitude', () => {
    const waveAttr = { wavyLength: 20, wavyPeak: 5, wavyOffset: 0 };
    const [wave] = shapePageOutline(
      shape([
        feature(
          'LineString',
          [
            [0, 0],
            [100, 0],
          ],
          {},
          { subType: 'WaveLine', waveAttr },
        ),
      ]),
    ).paths;
    expectPoint(wave.points[0], [0, 0]);
    expect(bounds(wave.points)).toEqual([0, -5, 100, 5].map((v) => expect.closeTo(v, 6)));
  });

  it('starts a wave at the left end of its line, whichever way it was drawn', () => {
    const waveAttr = { wavyLength: 30, wavyPeak: 4, wavyOffset: 0 };
    const wave = (line: Point[]) =>
      shapePageOutline(shape([feature('LineString', line, {}, { subType: 'WaveLine', waveAttr })]))
        .paths[0].points;
    const rightward = wave([
      [0, 0],
      [100, 0],
    ]);
    const leftward = wave([
      [100, 0],
      [0, 0],
    ]);
    expect(leftward).toEqual(rightward);
  });

  it('skips hidden features and rejects unknown geometry', () => {
    const hidden = {
      ...feature('LineString', [
        [0, 0],
        [1, 1],
      ]),
      isHidden: true,
    };
    expect(shapePageOutline(shape([hidden])).paths).toEqual([]);
    expect(() => shapePageOutline(shape([feature('Spiral', [])]))).toThrow(FormatError);
    expect(() =>
      shapePageOutline(shape([feature('MultiPoint', [[0, 0]], {}, { subType: 'Star' })])),
    ).toThrow(FormatError);
  });
});

describe('shape strokes', () => {
  it('draws dotted lines as round dots, each its stored length plus its caps apart', () => {
    const on = 0.4;
    const off = 12;
    const lineStyle = { type: 2, dashLineIntervals: [on, off] };
    const object = shape([
      feature(
        'LineString',
        [
          [0, 0],
          [100, 0],
        ],
        {},
        { lineStyle },
      ),
    ]);
    const { stroke } = shapeGeometry(object);
    const period = on + off + WIDTH;
    expect(stroke.chains).toHaveLength(Math.ceil(100 / period));
    const [first, second] = stroke.chains.map((chain) => chain.points);
    // Each dot's cap starts where its dash starts, so its centreline begins half a width in.
    expectPoint(first[0], [WIDTH / 2, 0]);
    expectPoint(first[first.length - 1], [WIDTH / 2 + on, 0]);
    expectPoint(second[0], [period + WIDTH / 2, 0]);
  });

  it('keeps arrowheads solid on a dashed line', () => {
    const lineStyle = { type: 1, dashLineIntervals: [10, 10] };
    const object = shape([
      feature(
        'DirectionLine',
        [
          [0, 0],
          [200, 0],
        ],
        { drawEndArrow: true },
        { lineStyle },
      ),
    ]);
    const paths = shapePageOutline(object).paths;
    expect(paths.map((path) => path.dash)).toEqual([{ on: 10, off: 10 }, null]);
  });

  it('scales dash lengths with the shape', () => {
    const lineStyle = { type: 1, dashLineIntervals: [3, 4] };
    const object = shape(
      [
        feature(
          'LineString',
          [
            [0, 0],
            [10, 0],
          ],
          {},
          { lineStyle },
        ),
      ],
      {
        ...IDENTITY,
        a: 2,
        e: 2,
      },
    );
    expect(shapePageOutline(object).paths[0].dash).toEqual({ on: 6, off: 8 });
  });
});
