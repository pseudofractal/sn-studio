/**
 * Edits as layers over a read-only notebook: stacking them, undo and redo across sessions, edits
 * StarNote made too, conflicts and their answers, and reading old journals.
 */
import { describe, expect, it } from 'vitest';
import {
  IDENTITY,
  ObjectKind,
  type Note,
  type Page,
  type PageObject,
} from '../src/lib/format/note';
import {
  composeLayers,
  layersFromEntries,
  storedLayer,
  type Layer,
  type LayerEntry,
} from '../src/lib/edit/layers';
import type { JournalEntry } from '../src/lib/journalEntries';
import { conflictItems } from '../src/lib/edit/conflicts';
import {
  boundsOf,
  canMove,
  canRecolour,
  MIN_SCALE,
  scaleAbout,
  translation,
} from '../src/lib/edit/objectEdits';

const RED = 0xffff0000;
const BLUE = 0xff0000ff;
const MOVE_RIGHT = { a: 1, b: 0, c: 10, d: 0, e: 1, f: 0 };
const DOUBLE = { a: 2, b: 0, c: 0, d: 0, e: 2, f: 0 };

function object(uuid: string, modifiedMs = 100, overrides: Partial<PageObject> = {}): PageObject {
  return {
    uuid,
    kind: ObjectKind.Ballpoint,
    createdMs: 1,
    modifiedMs,
    argb: 0xff000000,
    width: 5,
    bounds: { left: 0, top: 0, right: 4, bottom: 2 },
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
    points: [{ x: 0, y: 0, pressure: 1, tiltX: 0, tiltY: 0, timeMs: 0 }],
    text: null,
    table: null,
    tags: null,
    tape: null,
    excerpt: null,
    transcript: null,
    overflow: null,
    ...overrides,
  };
}

function page(uuid: string, objects: PageObject[]): Page {
  return {
    uuid,
    number: 1,
    width: 1404,
    height: 1872,
    colorTheme: 0,
    template: null,
    pdf: null,
    objects,
  };
}

function note(pages: Page[]): Note {
  return {
    uuid: 'n',
    title: 'n',
    createdMs: 0,
    modifiedMs: 0,
    pages,
    notebookObjects: [],
    files: new Map(),
  } as unknown as Note;
}

const base = note([page('p1', [object('a'), object('b')]), page('p2', [object('c')])]);

let clock = 0;
const stamp = (id: string) => ({ id, at: ++clock });
const erase = (id: string, uuid: string, modifiedMs: number | null = 100): Layer => ({
  ...stamp(id),
  kind: 'erase',
  targets: [{ uuid, modifiedMs }],
});
const draw = (id: string, pageUuid: string, uuid: string): Layer => ({
  ...stamp(id),
  kind: 'draw',
  page: pageUuid,
  stroke: object(uuid, 500),
});
const recolour = (id: string, uuid: string, argb: number, modifiedMs = 100): Layer => ({
  ...stamp(id),
  kind: 'recolour',
  targets: [{ uuid, modifiedMs }],
  rgb: argb & 0xffffff,
});
const move = (id: string, uuid: string, matrix = MOVE_RIGHT, modifiedMs = 100): Layer => ({
  ...stamp(id),
  kind: 'transform',
  targets: [{ uuid, modifiedMs }],
  matrix,
});
const control = (kind: 'undo' | 'redo', op: string): Layer => ({
  ...stamp(`${kind}-${op}`),
  kind,
  op,
});

function shown(composed: { note: Note }, uuid: string): PageObject | undefined {
  return composed.note.pages.flatMap((p) => p.objects).find((o) => o.uuid === uuid);
}

describe('stacking edits on the base', () => {
  it('leaves the base and untouched pages as they are', () => {
    const composed = composeLayers(base, [draw('d1', 'p1', 's1')]);
    expect(base.pages[0].objects).toHaveLength(2);
    expect(composed.note.pages[0].objects.map((o) => o.uuid)).toEqual(['a', 'b', 's1']);
    expect(composed.note.pages[1]).toBe(base.pages[1]);
    expect(composeLayers(base, []).note).toBe(base);
  });

  it('erases, moves, resizes and recolours in order', () => {
    const composed = composeLayers(base, [
      erase('e1', 'a'),
      move('m1', 'b'),
      move('m2', 'b', DOUBLE),
      recolour('r1', 'c', RED),
    ]);
    expect([...composed.removed]).toEqual(['a']);
    const moved = shown(composed, 'b')!;
    expect(moved.transform).toEqual({ a: 2, b: 0, c: 20, d: 0, e: 2, f: 0 });
    expect(moved.bounds).toEqual({ left: 20, top: 0, right: 28, bottom: 4 });
    expect(moved.modifiedMs).toBe(100);
    expect(shown(composed, 'c')!.argb).toBe(RED);
    expect([...composed.changed.keys()].sort()).toEqual(['b', 'c']);
  });

  it('edits strokes drawn here without versions', () => {
    const composed = composeLayers(base, [
      draw('d1', 'p2', 's1'),
      move('m1', 's1', MOVE_RIGHT, 0),
      recolour('r1', 's1', BLUE, 0),
    ]);
    const stroke = shown(composed, 's1')!;
    expect(stroke).toMatchObject({ argb: BLUE, transform: IDENTITY });
    expect(stroke.points![0]).toMatchObject({ x: 10, y: 0 });
    expect(stroke.bounds).toEqual({ left: 10, top: 0, right: 14, bottom: 2 });
    expect(composed.changed.size).toBe(0);
    expect(composed.conflicts).toEqual([]);
  });
});

describe('undo and redo', () => {
  it('steps back and forth through the edits, across sessions', () => {
    const layers = [
      erase('e1', 'a'),
      draw('d1', 'p1', 's1'),
      control('undo', 'd1'),
      control('undo', 'e1'),
    ];
    const undone = composeLayers(base, layers);
    expect(undone.removed.size).toBe(0);
    expect(undone.drawn.size).toBe(0);
    expect(undone.redoable.map((l) => l.id)).toEqual(['d1', 'e1']);
    const redone = composeLayers(base, [...layers, control('redo', 'e1')]);
    expect([...redone.removed]).toEqual(['a']);
    expect(redone.undoable.map((l) => l.id)).toEqual(['e1']);
    expect(redone.redoable.map((l) => l.id)).toEqual(['d1']);
  });

  it('forgets what could be redone once a new edit is made', () => {
    const composed = composeLayers(base, [
      erase('e1', 'a'),
      control('undo', 'e1'),
      erase('e2', 'b'),
    ]);
    expect(composed.redoable).toEqual([]);
    expect(composed.undoable.map((l) => l.id)).toEqual(['e2']);
  });

  it('ignores control layers for edits it does not know', () => {
    const composed = composeLayers(base, [control('undo', 'missing'), erase('e1', 'a')]);
    expect([...composed.removed]).toEqual(['a']);
  });
});

describe('when StarNote changed the notebook too', () => {
  it('drops an erase silently when StarNote erased the object as well', () => {
    const erasedThere = note([page('p1', [object('a', 200, { deleted: true }), object('b')])]);
    const composed = composeLayers(erasedThere, [erase('e1', 'a')]);
    expect(composed.removed.size).toBe(0);
    expect(composed.conflicts).toEqual([]);
  });

  it('drops a recolour silently when StarNote gave the object the same colour', () => {
    const samePen = note([page('p1', [object('a', 200, { argb: RED })])]);
    expect(composeLayers(samePen, [recolour('r1', 'a', RED)]).conflicts).toEqual([]);
  });

  it('shows the Drive version of an object StarNote changed after it was edited here', () => {
    const changedThere = note([page('p1', [object('a', 200), object('b', 200)])]);
    const composed = composeLayers(changedThere, [erase('e1', 'a'), move('m1', 'b')]);
    expect(composed.removed.size).toBe(0);
    expect(shown(composed, 'b')!.transform).toEqual(IDENTITY);
    expect(composed.conflicts.map((c) => [c.layer.id, c.uuid, c.reason])).toEqual([
      ['e1', 'a', 'changed'],
      ['m1', 'b', 'changed'],
    ]);
  });

  it('reports an edit to an object StarNote deleted, and strokes on a deleted page', () => {
    const fewer = note([page('p1', [object('a', 200, { deleted: true })])]);
    const composed = composeLayers(fewer, [recolour('r1', 'a', RED), draw('d1', 'p2', 's1')]);
    expect(composed.conflicts.map((c) => [c.layer.id, c.uuid, c.reason])).toEqual([
      ['r1', 'a', 'deleted'],
      ['d1', null, 'pageGone'],
    ]);
    expect(composed.drawn.size).toBe(0);
  });

  it('applies an edit again on the newer version once it is rebased', () => {
    const changedThere = note([page('p1', [object('a', 200)])]);
    const composed = composeLayers(changedThere, [
      recolour('r1', 'a', RED),
      { ...stamp('rb1'), kind: 'rebase', op: 'r1', targets: [{ uuid: 'a', modifiedMs: 200 }] },
    ]);
    expect(composed.conflicts).toEqual([]);
    expect(shown(composed, 'a')!.argb).toBe(RED);
  });

  it('drops an edit for some of its objects, or entirely', () => {
    const changedThere = note([page('p1', [object('a', 200), object('b')])]);
    const both: Layer = {
      ...stamp('e1'),
      kind: 'erase',
      targets: [
        { uuid: 'a', modifiedMs: 100 },
        { uuid: 'b', modifiedMs: 100 },
      ],
    };
    const partly = composeLayers(changedThere, [
      both,
      { ...stamp('x'), kind: 'drop', op: 'e1', uuids: ['a'] },
    ]);
    expect(partly.conflicts).toEqual([]);
    expect([...partly.removed]).toEqual(['b']);
    const entirely = composeLayers(changedThere, [
      both,
      { ...stamp('y'), kind: 'drop', op: 'e1', uuids: null },
    ]);
    expect(entirely.removed.size).toBe(0);
    expect(entirely.undoable).toEqual([]);
  });

  it('applies edits without a version, from old journals, whatever the base holds', () => {
    const changedThere = note([page('p1', [object('a', 900)])]);
    expect([...composeLayers(changedThere, [erase('e1', 'a', null)]).removed]).toEqual(['a']);
  });
});

describe('the journal', () => {
  it('reads version 1 entries as erases and draws that later entries can name', () => {
    const stroke = object('s1', 500);
    const old: JournalEntry[] = [
      {
        v: 1,
        at: 1,
        removed: ['a', 'b'],
        drawn: [{ page: 'p1', stroke: { ...stroke, points: [0, 0, 1, 0, 0, 0] } }],
      },
      { v: 1, at: 2, restored: ['b'] },
    ];
    const newer: LayerEntry = {
      v: 2,
      at: 3,
      layers: [storedLayer({ ...stamp('u1'), kind: 'undo', op: 'v1-draw-s1' })],
    };
    const layers = layersFromEntries([...old, newer]);
    expect(layers.map((l) => l.id)).toEqual(['v1-erase-a', 'v1-draw-s1', 'u1']);
    const composed = composeLayers(base, layers);
    expect([...composed.removed]).toEqual(['a']);
    expect(composed.drawn.size).toBe(0);
  });

  it('keeps strokes through storing and reading', () => {
    const layer = draw('d9', 'p1', 's9');
    const entry: LayerEntry = { v: 2, at: 1, layers: [storedLayer(layer)] };
    const [read] = layersFromEntries([JSON.parse(JSON.stringify(entry)) as LayerEntry]);
    expect(read).toEqual(layer);
  });
});

describe('the conflicts panel', () => {
  it('offers to apply an edit again or keep the StarNote version, with its page', () => {
    const changedThere = note([page('p1', [object('a', 200)])]);
    const { conflicts } = composeLayers(changedThere, [erase('e1', 'a')]);
    const [item] = conflictItems(conflicts, changedThere);
    expect(item).toMatchObject({
      title: 'Changed in StarNote',
      pageUuid: 'p1',
      reapplyLabel: 'Erase again',
      dropLabel: 'Keep StarNote version',
    });
    expect(item.detail).toContain('You erased this stroke');
  });

  it('puts strokes on one deleted page together, and lets deleted objects be dismissed', () => {
    const fewer = note([page('p1', [object('a', 200, { deleted: true })])]);
    const { conflicts } = composeLayers(fewer, [
      draw('d1', 'gone', 's1'),
      draw('d2', 'gone', 's2'),
      recolour('r1', 'a', RED),
    ]);
    const items = conflictItems(conflicts, fewer);
    expect(items.map((item) => [item.title, item.dropLabel, item.conflicts.length])).toEqual([
      ['Deleted in StarNote', 'Dismiss', 1],
      ['Page deleted in StarNote', 'Discard strokes', 2],
    ]);
    expect(items[1].detail).toBe(
      '2 strokes you drew are on a page StarNote has deleted, so they are not shown.',
    );
  });
});

describe('moving and resizing a selection', () => {
  it('offers only objects drawn from outlines, and not overflow pieces', () => {
    expect(canMove(object('a'))).toBe(true);
    expect(canMove(object('t', 1, { kind: ObjectKind.Text }))).toBe(false);
    expect(canMove(object('o', 1, { overflow: { sourceUuid: 'a' } as never }))).toBe(false);
    expect(canRecolour(object('i', 1, { kind: ObjectKind.Image }))).toBe(false);
  });

  it('boxes a selection and keeps the anchor of a resize in place', () => {
    const box = boundsOf([
      object('a'),
      object('b', 1, { bounds: { left: 10, top: -5, right: 12, bottom: 1 } }),
    ]);
    expect(box).toEqual({ left: 0, top: -5, right: 12, bottom: 2 });
    const matrix = scaleAbout(12, 2, 0.5);
    expect(matrix.a * 12 + matrix.c).toBe(12);
    expect(matrix.e * 2 + matrix.f).toBe(2);
    expect(scaleAbout(0, 0, 0).a).toBe(MIN_SCALE);
    expect(translation(3, 4)).toEqual({ a: 1, b: 0, c: 3, d: 0, e: 1, f: 4 });
  });
});
