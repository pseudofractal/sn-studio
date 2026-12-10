import { Clipper } from 'clipper2-ts';
import { describe, expect, it } from 'vitest';
import type { Point } from '../src/lib/format/note';
import { outlinePieces, outlineRings, type Rings } from '../src/lib/geometry/polygons';
import type { Chain, Outline } from '../src/lib/geometry/strokes';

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
