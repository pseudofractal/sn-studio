/**
 * What the page view redraws after a change: the whole page, its colours, or only the area of the
 * objects that changed.
 */
import { describe, expect, it } from 'vitest';
import { IDENTITY, ObjectKind, type PageObject, type Rect } from '../src/lib/format/note';
import { flatRings } from '../src/lib/geometry/objects';
import { intersects, opBounds } from '../src/lib/render/bounds';
import { sceneChange, type SceneInputs } from '../src/lib/render/sceneChange';
import type { DrawOp, FillOp, PageScene } from '../src/lib/render/scene';

const BLACK = { r: 0, g: 0, b: 0, a: 1 };
const PAGE_RECT: Rect = { left: 0, top: 0, right: 1404, bottom: 1872 };

function object(uuid: string): PageObject {
  return {
    uuid,
    kind: ObjectKind.Ballpoint,
    createdMs: 1,
    modifiedMs: 1,
    argb: 0xff000000,
    width: 5,
    bounds: { left: 0, top: 0, right: 1, bottom: 1 },
    transform: IDENTITY,
    deleted: false,
    drawAtBottom: false,
    roundCorner: true,
    lineStyle: 0,
    brush: null,
    pointsFileId: null,
    featureCollection: null,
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

/** A fill covering the box from (left, top) to (right, bottom). */
function fill(uuid: string, left: number, top: number, right: number, bottom: number): FillOp {
  return {
    kind: 'fill',
    uuid,
    rings: flatRings(
      new Float32Array([left, top, right, top, right, bottom, left, bottom]),
      new Uint32Array([4]),
    ),
    color: BLACK,
    grain: false,
    layer: 'ink',
  };
}

function scene(ops: DrawOp[], viewport = PAGE_RECT): PageScene {
  const background: DrawOp = { kind: 'background', color: { r: 255, g: 255, b: 255, a: 1 } };
  return { width: 1404, height: 1872, viewport, ops: [background, ...ops], missingFonts: [] };
}

function inputs(objects: PageObject[], removed: string[] = [], settingsKey = 's'): SceneInputs {
  return { pageKey: 'note:0', settingsKey, removed: new Set(removed), objects };
}

const first = object('first');
const second = object('second');
const before = { inputs: inputs([first, second]), scene: scene([fill('first', 10, 10, 20, 20)]) };

describe('scene changes', () => {
  it('redraws everything for a new page or a new viewport', () => {
    expect(sceneChange(null, before.inputs, before.scene)).toEqual({ kind: 'replace' });
    const otherPage = { ...before.inputs, pageKey: 'note:1' };
    expect(sceneChange(before, otherPage, before.scene)).toEqual({ kind: 'replace' });
    const cropped = scene([], { ...PAGE_RECT, right: 700 });
    expect(sceneChange(before, before.inputs, cropped)).toEqual({ kind: 'replace' });
  });

  it('restyles when the settings change', () => {
    const restyled = inputs([first, second], [], 'other');
    expect(sceneChange(before, restyled, before.scene)).toEqual({ kind: 'restyle' });
  });

  it('marks the area of an erased object, before and after', () => {
    const erased = inputs([first, second], ['first']);
    expect(sceneChange(before, erased, scene([]))).toEqual({
      kind: 'objects',
      dirty: [{ left: 10, top: 10, right: 20, bottom: 20 }],
    });
  });

  it('marks a new object and both places of a replaced one', () => {
    const third = object('third');
    const movedFirst = { ...first };
    const next = inputs([movedFirst, second, third]);
    const nextScene = scene([fill('first', 50, 50, 60, 60), fill('third', 100, 0, 110, 5)]);
    const change = sceneChange(before, next, nextScene);
    expect(change.kind).toBe('objects');
    expect(change.kind === 'objects' && change.dirty).toEqual([
      { left: 10, top: 10, right: 20, bottom: 20 },
      { left: 50, top: 50, right: 60, bottom: 60 },
      { left: 100, top: 0, right: 110, bottom: 5 },
    ]);
  });

  it('marks nothing when nothing changed', () => {
    expect(sceneChange(before, inputs([first, second]), before.scene)).toEqual({
      kind: 'objects',
      dirty: [],
    });
  });
});

describe('operation bounds', () => {
  it('measures fills and pictures and draws page-wide operations everywhere', () => {
    expect(opBounds(fill('a', 3, 4, 8, 9))).toEqual({ left: 3, top: 4, right: 8, bottom: 9 });
    const page = opBounds({ kind: 'background', color: BLACK });
    expect(page.left).toBe(-Infinity);
    expect(page.right).toBe(Infinity);
  });

  it('counts touching edges as intersecting', () => {
    const box = { left: 0, top: 0, right: 10, bottom: 10 };
    expect(intersects(box, { left: 10, top: 10, right: 20, bottom: 20 })).toBe(true);
    expect(intersects(box, { left: 10.5, top: 0, right: 20, bottom: 10 })).toBe(false);
  });
});
