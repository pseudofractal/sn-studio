/**
 * Parity with the reference Python decoder on real notes. Notes are private, so they are not in
 * the repository: set NOTE_PARITY_DIR to a folder holding `<name>.note` files and the
 * `<name>.reference.json` dumps from `scripts/parity/dump_reference.py`. Skipped otherwise.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PEN_KINDS, ObjectKind, paintOrder, readNote } from '../src/lib/format/note';
import { penOutline, shapeGeometry } from '../src/lib/geometry/pens';
import type { Outline } from '../src/lib/geometry/strokes';

interface ReferenceOutline {
  chains: { points: number[][]; radii: number[] }[];
  polygons: number[][][];
  hulls: number[][][];
}

interface ReferenceObject {
  uuid: string;
  kind: number;
  deleted: boolean;
  outline?: ReferenceOutline;
  fills?: { argb: number; outline: ReferenceOutline }[];
  stroke?: ReferenceOutline;
}

interface Reference {
  title: string;
  pages: { uuid: string; width: number; height: number; objects: ReferenceObject[] }[];
}

const TOLERANCE = 1e-6; // page units; float64 arithmetic in both implementations

const parityDir = process.env.NOTE_PARITY_DIR;
const notes = parityDir
  ? readdirSync(parityDir)
      .filter((name) => name.endsWith('.note'))
      .map((name) => name.slice(0, -'.note'.length))
  : [];

function maxDifference(actual: number[], expected: number[]): number {
  expect(actual.length).toBe(expected.length);
  return actual.reduce(
    (worst, value, index) => Math.max(worst, Math.abs(value - expected[index])),
    0,
  );
}

function flatten(rings: readonly (readonly (readonly number[])[])[]): number[] {
  return rings.flatMap((ring) => ring.flatMap((point) => [...point]));
}

function compareOutline(actual: Outline, expected: ReferenceOutline, label: string): void {
  expect(actual.chains.length, `${label} chains`).toBe(expected.chains.length);
  expect(actual.polygons.length, `${label} polygons`).toBe(expected.polygons.length);
  expect(actual.hulls.length, `${label} hulls`).toBe(expected.hulls.length);
  actual.chains.forEach((chain, index) => {
    const reference = expected.chains[index];
    expect(maxDifference(flatten([chain.points]), flatten([reference.points])), label).toBeLessThan(
      TOLERANCE,
    );
    expect(maxDifference(chain.radii, reference.radii), label).toBeLessThan(TOLERANCE);
  });
  expect(maxDifference(flatten(actual.polygons), flatten(expected.polygons)), label).toBeLessThan(
    TOLERANCE,
  );
  actual.hulls.forEach((hull, index) =>
    expect(hausdorff(hull, expected.hulls[index]), `${label} hull ${index}`).toBeLessThan(
      TOLERANCE,
    ),
  );
}

/**
 * Hulls are compared as vertex sets: when two vertices tie in x to the last bit, the reference and
 * the port can start the same hull at different vertices.
 */
function hausdorff(first: readonly (readonly number[])[], second: readonly (readonly number[])[]) {
  const nearest = (point: readonly number[], others: readonly (readonly number[])[]) =>
    Math.min(...others.map((other) => Math.hypot(point[0] - other[0], point[1] - other[1])));
  return Math.max(
    ...first.map((point) => nearest(point, second)),
    ...second.map((point) => nearest(point, first)),
  );
}

describe.skipIf(notes.length === 0)('parity with the reference decoder', () => {
  it.each(notes)('%s', (name) => {
    const note = readNote(new Uint8Array(readFileSync(join(parityDir!, `${name}.note`))));
    const reference = JSON.parse(
      readFileSync(join(parityDir!, `${name}.reference.json`), 'utf8'),
    ) as Reference;
    expect(note.title).toBe(reference.title);
    expect(note.pages.length).toBe(reference.pages.length);
    let compared = 0;
    note.pages.forEach((page, pageIndex) => {
      const referencePage = reference.pages[pageIndex];
      expect([page.uuid, page.width, page.height]).toEqual([
        referencePage.uuid,
        referencePage.width,
        referencePage.height,
      ]);
      const objects = paintOrder(page, true);
      expect(objects.map((object) => object.uuid)).toEqual(
        referencePage.objects.map((object) => object.uuid),
      );
      objects.forEach((object, index) => {
        const expected = referencePage.objects[index];
        const label = `page ${page.number} object ${object.uuid}`;
        if (expected.outline) {
          compareOutline(penOutline(object), expected.outline, label);
          compared++;
        } else if (expected.stroke) {
          const geometry = shapeGeometry(object);
          compareOutline(geometry.stroke, expected.stroke, label);
          expect(geometry.fills.map((fill) => fill.argb)).toEqual(
            expected.fills!.map((f) => f.argb),
          );
          geometry.fills.forEach((fill, fillIndex) =>
            compareOutline(fill.outline, expected.fills![fillIndex].outline, `${label} fill`),
          );
          compared++;
        } else {
          expect(PEN_KINDS.has(object.kind) && object.points?.length).toBeFalsy();
          expect(object.kind === ObjectKind.Shape).toBe(false);
        }
      });
    });
    expect(compared).toBeGreaterThan(0);
  });
});
