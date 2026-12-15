/** The Edits panel's history: entries people can read, runs of writing, statuses and conflicts. */
import { describe, expect, it } from 'vitest';
import {
  IDENTITY,
  ObjectKind,
  type Note,
  type Page,
  type PageObject,
} from '../src/lib/format/note';
import { composeLayers, type Layer } from '../src/lib/edit/layers';
import { describeObjects, editHistory, RUN_GAP_MS } from '../src/lib/edit/editHistory';

const MINUTE = 60 * 1000;

function object(uuid: string, modifiedMs = 100, overrides: Partial<PageObject> = {}): PageObject {
  return {
    uuid,
    kind: ObjectKind.Ballpoint,
    createdMs: 1,
    modifiedMs,
    argb: 0xff000000,
    width: 5,
    bounds: { left: 0, top: 0, right: 40, bottom: 20 },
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

const image = object('img', 100, { kind: ObjectKind.Image });
const base = note([page('p1', [object('a'), object('b'), image]), page('p2', [object('c')])]);

const draw = (id: string, at: number, pageUuid = 'p1'): Layer => ({
  id,
  at,
  kind: 'draw',
  page: pageUuid,
  stroke: object(`s-${id}`, at, { bounds: { left: at, top: 0, right: at + 10, bottom: 10 } }),
});
const erase = (id: string, at: number, uuids: string[]): Layer => ({
  id,
  at,
  kind: 'erase',
  targets: uuids.map((uuid) => ({ uuid, modifiedMs: 100 })),
});

const history = (layers: Layer[], from: Note = base) =>
  editHistory(from, layers, composeLayers(from, layers), (ms) => `t${ms}`);

describe('describing objects', () => {
  it('counts each kind, most first, in plain words', () => {
    expect(describeObjects([object('a')])).toBe('a stroke');
    expect(describeObjects([object('a'), image, object('b')])).toBe('2 strokes and an image');
  });
});

describe('edit history', () => {
  it('groups writing on one page into a run until a pause or another page', () => {
    const items = history([
      draw('d1', 1000),
      draw('d2', 2000),
      draw('d3', 3000),
      draw('d4', 3000 + RUN_GAP_MS + 1),
      draw('d5', 3000 + RUN_GAP_MS + 2, 'p2'),
    ]);
    expect(items.map((item) => item.editIds.length)).toEqual([3, 1, 1]);
    expect(items[0].title).toBe('Wrote 3 strokes with the ballpoint');
    expect(items[0].marks).toEqual([
      { rect: { left: 1000, top: 0, right: 3010, bottom: 10 }, tone: 'edit' },
    ]);
    expect(items[2].pageIndex).toBe(1);
  });

  it('names erased objects and marks where they were', () => {
    const [item] = history([erase('e1', MINUTE, ['a', 'img'])]);
    expect(item.title).toBe('Erased a stroke and an image');
    expect(item.status).toBe('shown');
    expect(item.pageIndex).toBe(0);
  });

  it('tells a move from a resize and gives the distance in millimetres', () => {
    const [moved, resized] = history([
      {
        id: 'm1',
        at: 1,
        kind: 'transform',
        targets: [{ uuid: 'a', modifiedMs: 100 }],
        matrix: { a: 1, b: 0, c: 50, d: 0, e: 1, f: -20 },
      },
      {
        id: 'm2',
        at: 2,
        kind: 'transform',
        targets: [{ uuid: 'b', modifiedMs: 100 }],
        matrix: { a: 2, b: 0, c: 0, d: 0, e: 2, f: 0 },
      },
    ]);
    expect(moved.title).toBe('Moved a stroke');
    expect(moved.details).toContainEqual({ label: 'Moved', value: '5 mm right and 2 mm up' });
    expect(resized.title).toBe('Resized a stroke');
    expect(resized.details).toContainEqual({ label: 'Size', value: '200%' });
  });

  it('shows undone edits as undone, not merged with shown ones', () => {
    const items = history([
      draw('d1', 1000),
      draw('d2', 2000),
      { id: 'u1', at: 3000, kind: 'undo', op: 'd2' },
    ]);
    expect(items.map((item) => item.status)).toEqual(['shown', 'undone']);
  });

  it('compares your recolour with the StarNote version as a diff', () => {
    const changed = note([page('p1', [object('a', 900, { argb: 0xff00ff00 })])]);
    const [item] = history(
      [
        {
          id: 'r1',
          at: 1,
          kind: 'recolour',
          targets: [{ uuid: 'a', modifiedMs: 100 }],
          rgb: 0xff0000,
        },
      ],
      changed,
    );
    expect(item.status).toBe('conflict');
    expect(item.conflicts[0].lines[0]).toEqual({
      label: 'Colour',
      ours: '#ff0000',
      theirs: '#00ff00',
      oursSwatch: 0xff0000,
      theirsSwatch: 0x00ff00,
    });
    expect(item.conflicts[0].lines[1]).toEqual({
      label: 'When',
      ours: 'Edited t1',
      theirs: 'Changed t900',
    });
    expect(item.marks.map((mark) => mark.tone).sort()).toEqual(['ours', 'theirs']);
  });

  it('marks your position and StarNote’s for a conflicting move', () => {
    const changed = note([page('p1', [object('a', 900)])]);
    const [item] = history(
      [
        {
          id: 'm1',
          at: 1,
          kind: 'transform',
          targets: [{ uuid: 'a', modifiedMs: 100 }],
          matrix: { a: 1, b: 0, c: 100, d: 0, e: 1, f: 0 },
        },
      ],
      changed,
    );
    const ours = item.marks.find((mark) => mark.tone === 'ours');
    const theirs = item.marks.find((mark) => mark.tone === 'theirs');
    expect(ours?.rect.left).toBe(100);
    expect(theirs?.rect.left).toBe(0);
  });

  it('says when StarNote deleted the object or the page', () => {
    const emptied = note([page('p9', [object('b')])]);
    const items = history(
      [
        {
          id: 'r1',
          at: 1,
          kind: 'recolour',
          targets: [{ uuid: 'a', modifiedMs: 100 }],
          rgb: 0xff0000,
        },
        draw('d1', 2),
      ],
      emptied,
    );
    expect(items.map((item) => item.conflicts[0]?.lines[0].theirs)).toEqual(['Deleted', 'Deleted']);
    expect(items[1].conflicts[0].heading).toBe('Page deleted in StarNote');
  });
});

describe('discarding', () => {
  it('counts an edit discarded for each of its objects as discarded', () => {
    const changed = note([page('p1', [object('a', 900)])]);
    const recolour: Layer = {
      id: 'r1',
      at: 1,
      kind: 'recolour',
      targets: [{ uuid: 'a', modifiedMs: 100 }],
      rgb: 0xff0000,
    };
    const [item] = history(
      [recolour, { id: 'x1', at: 2, kind: 'drop', op: 'r1', uuids: ['a'] }],
      changed,
    );
    expect(item.status).toBe('discarded');
  });
});
