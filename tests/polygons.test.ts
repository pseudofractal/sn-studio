import { Clipper, EndType, FillRule, JoinType } from 'clipper2-ts';
import { describe, expect, it } from 'vitest';
import { ObjectKind, type InkPoint, type Point } from '../src/lib/format/note';
import { brushFor, strokeObject } from '../src/lib/edit/drawing';
import { objectGeometry, type FlatRings } from '../src/lib/geometry/objects';
import { penOutline } from '../src/lib/geometry/pens';
import { outlinePieces, signedArea, type Rings } from '../src/lib/geometry/polygons';
import { outlineRings, unionRings } from '../src/lib/geometry/union';
import type { Chain, Outline } from '../src/lib/geometry/strokes';
import { number as formatNumber } from '../src/lib/render/numbers';

/** Deterministic pseudo-random numbers (mulberry32) so failures reproduce. */
function generator(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Signed distance outside the reference chain region (negative inside), as `raster.py` defines it. */
function chainDepth(chain: Chain, x: number, y: number): number {
  let best = Infinity;
  const segmentCount = Math.max(chain.points.length - 1, 1);
  for (let index = 0; index < segmentCount; index++) {
    const a = chain.points[index];
    const b = chain.points[Math.min(index + 1, chain.points.length - 1)];
    const ra = chain.radii[index];
    const rb = chain.radii[Math.min(index + 1, chain.points.length - 1)];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const lengthSquared = dx * dx + dy * dy;
    const t =
      lengthSquared > 0
        ? Math.min(1, Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / lengthSquared))
        : 0;
    const distance = Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
    best = Math.min(best, distance - (ra + t * (rb - ra)));
  }
  return best;
}

/** Nonzero winding of all rings around (x, y), self-intersecting rings included. */
function insideRings(rings: Rings, x: number, y: number): boolean {
  let winding = 0;
  for (const ring of rings) {
    for (let index = 0; index < ring.length; index++) {
      const a = ring[index];
      const b = ring[(index + 1) % ring.length];
      const side = (b.x - a.x) * (y - a.y) - (x - a.x) * (b.y - a.y);
      if (a.y <= y && b.y > y && side > 0) winding++;
      else if (a.y > y && b.y <= y && side < 0) winding--;
    }
  }
  return winding !== 0;
}

/** Fraction of sample points away from the boundary where the rings disagree with the chain. */
function mismatchRate(chain: Chain, rings: Rings, margin: number, samples = 4000): number {
  const random = generator(7);
  const reach = Math.max(...chain.radii) + 1;
  const xs = chain.points.map((p) => p[0]);
  const ys = chain.points.map((p) => p[1]);
  const [x0, x1] = [Math.min(...xs) - reach, Math.max(...xs) + reach];
  const [y0, y1] = [Math.min(...ys) - reach, Math.max(...ys) + reach];
  let checked = 0;
  let wrong = 0;
  for (let sample = 0; sample < samples; sample++) {
    const x = x0 + random() * (x1 - x0);
    const y = y0 + random() * (y1 - y0);
    const depth = chainDepth(chain, x, y);
    if (Math.abs(depth) < margin) continue;
    checked++;
    if (depth < 0 !== insideRings(rings, x, y)) wrong++;
  }
  expect(checked).toBeGreaterThan(samples / 4);
  return wrong / checked;
}

function relativeError(actual: number, expected: number): number {
  return Math.abs(actual - expected) / expected;
}

function chainOutline(points: Point[], radii: number[]): Outline {
  return { chains: [{ points, radii }], polygons: [], hulls: [] };
}

function randomChain(seed: number, count: number, step: number, varyRadius: boolean): Chain {
  const random = generator(seed);
  const points: Point[] = [[0, 0]];
  const radii = [1 + random()];
  let heading = 0;
  for (let index = 1; index < count; index++) {
    heading += (random() - 0.5) * 2.2;
    const [x, y] = points[index - 1];
    points.push([x + Math.cos(heading) * step, y + Math.sin(heading) * step]);
    const previous = radii[index - 1];
    radii.push(varyRadius ? Math.max(0.2, previous + (random() - 0.5) * 0.3) : previous);
  }
  return { points, radii };
}

describe('chain outlines', () => {
  it('fills a straight stroke as a stadium', () => {
    const rings = outlineRings(
      chainOutline(
        [
          [0, 0],
          [10, 0],
        ],
        [1, 1],
      ),
    );
    expect(rings).toHaveLength(1);
    expect(relativeError(Clipper.areaD(rings[0]), 20 + Math.PI)).toBeLessThan(0.01);
  });

  it('draws a single point as a disc', () => {
    const rings = outlineRings(chainOutline([[5, 5]], [2]));
    // Arcs are inscribed polygons, so areas come out slightly small.
    expect(relativeError(Clipper.areaD(rings[0]), 4 * Math.PI)).toBeLessThan(0.01);
  });

  it('closes a hairpin without holes', () => {
    const chain = {
      points: [
        [0, 0],
        [10, 0],
        [0, 0.5],
      ] as Point[],
      radii: [1, 1, 1],
    };
    expect(mismatchRate(chain, outlineRings(chainOutline(chain.points, chain.radii)), 0.02)).toBe(
      0,
    );
  });

  it.each([1, 2, 3, 4, 5])(
    'matches the reference region on random constant chains (seed %i)',
    (seed) => {
      for (const step of [0.3, 2, 6]) {
        const chain = randomChain(seed, 40, step, false);
        const rings = outlineRings(chainOutline(chain.points, chain.radii));
        expect(mismatchRate(chain, rings, 0.02)).toBe(0);
      }
    },
  );

  it.each([11, 12, 13, 14, 15])(
    'matches the reference region on random variable chains (seed %i)',
    (seed) => {
      for (const step of [0.3, 2, 6]) {
        const chain = randomChain(seed, 40, step, true);
        const rings = outlineRings(chainOutline(chain.points, chain.radii));
        // Where the radius changes, the reference's half discs bulge past the trapezoids by
        // about r·β²/2 (β the taper angle); a 0.1-unit band covers that for these tapers.
        expect(mismatchRate(chain, rings, 0.1)).toBe(0);
      }
    },
  );

  it('paints the same region from raw pieces and from their union', () => {
    const chain = randomChain(21, 60, 1, true);
    const outline = chainOutline(chain.points, chain.radii);
    const pieces = outlinePieces(outline);
    const union = outlineRings(outline);
    const random = generator(3);
    for (let sample = 0; sample < 3000; sample++) {
      const x = -20 + random() * 80;
      const y = -40 + random() * 80;
      if (Math.abs(chainDepth(chain, x, y)) < 0.1) continue;
      expect(insideRings(pieces, x, y)).toBe(insideRings(union, x, y));
    }
  });
});

function flatToRings(flat: FlatRings): Rings {
  const out: Rings = [];
  let offset = 0;
  for (const length of flat.lengths) {
    const ring = [];
    for (let i = 0; i < length; i++) {
      ring.push({ x: flat.coords[offset + 2 * i], y: flat.coords[offset + 2 * i + 1] });
    }
    out.push(ring);
    offset += 2 * length;
  }
  return out;
}

describe('engine-pen ribbon geometry', () => {
  const emptyNote = { pages: [] } as never;

  function makeWavy(count: number, seed: number): InkPoint[] {
    const rand = generator(seed);
    const points: InkPoint[] = [];
    let x = 100;
    let y = 200;
    for (let i = 0; i < count; i++) {
      x += 2 + 4 * rand();
      y += 12 * Math.sin(i / 4) + 3 * (rand() - 0.5);
      points.push({ x, y, tiltX: 0, tiltY: 0, pressure: 2048, timeMs: i * 8 });
    }
    return points;
  }

  for (const [label, kind] of [
    ['calligraphy', ObjectKind.Calligraphy],
    ['solid ballpoint', ObjectKind.Ballpoint],
  ] as const) {
    it(`matches stamp hulls for ${label} (single point and wavy stroke)`, () => {
      for (const count of [1, 35]) {
        const obj = strokeObject({
          uuid: `ribbon-${kind}-${count}`,
          pen: { kind, rgb: 0x1e1e2e, widthMm: 0.6 },
          brush: brushFor(emptyNote, kind),
          points: makeWavy(count, 42 + count),
          createdMs: 0,
        });
        const expected = outlineRings(penOutline(obj, 1, 0));
        const actual = unionRings(flatToRings(objectGeometry(obj, 1, 'pieces').stroke));
        // An inscribed 8-gon brush polygon (used for 2 <= r < 6) has chord depth
        // r * (1 - cos(pi/8)) ~ 0.27 page units at width 0.6 mm (r ~ 3.54).
        const tol = 0.3;
        const outsideExpected = Clipper.differenceD(
          actual,
          Clipper.inflatePathsD(expected, tol, JoinType.Round, EndType.Polygon, 2, 3),
          FillRule.NonZero,
          3,
        ).reduce((sum, ring) => sum + signedArea(ring), 0);
        const outsideActual = Clipper.differenceD(
          expected,
          Clipper.inflatePathsD(actual, tol, JoinType.Round, EndType.Polygon, 2, 3),
          FillRule.NonZero,
          3,
        ).reduce((sum, ring) => sum + signedArea(ring), 0);
        expect(outsideExpected).toBeLessThan(0.01);
        expect(outsideActual).toBeLessThan(0.01);
      }
    });
  }
});

describe('number formatting', () => {
  it('rounds cleanly without -0, trailing zeros, or scientific notation', () => {
    expect(formatNumber(0)).toBe('0');
    expect(formatNumber(-0.001)).toBe('0');
    expect(formatNumber(1.2)).toBe('1.2');
    expect(formatNumber(1.0)).toBe('1');
    expect(formatNumber(-3.456)).toBe('-3.46');
    expect(formatNumber(0.000001, 6)).toBe('0.000001');
    expect(formatNumber(0.0000001, 6)).toBe('0');
  });
});
