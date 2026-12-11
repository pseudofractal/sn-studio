/** The edit journal's entries: stroke encoding, entry names, and replaying them in order. */
import { describe, expect, it } from 'vitest';
import { readNote, type PageObject } from '../src/lib/format/note';
import {
  JOURNAL_VERSION,
  readStroke,
  replayEntries,
  storedStroke,
  uuid7,
  type JournalEntry,
} from '../src/lib/journalEntries';
import { noteArchive, objectMessage, pointsFile } from './noteFixture';

const DOC = 'd0c00000-0000-4000-8000-000000000001';
const PAGE = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
const POINTS_FILE = 'f1000000-0000-4000-8000-000000000001';
const PEN = 5;
const BLACK = 0xff000000 | 0;
const UUID7_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function strokeFromNote(uuid: string): PageObject {
  const archive = noteArchive(DOC, [
    {
      id: PAGE,
      objects: [objectMessage(uuid, PEN, BLACK)],
      points: {
        [POINTS_FILE]: pointsFile([
          [
            uuid,
            [
              [1.23456, 7.891011],
              [20, 30],
            ],
          ],
        ]),
      },
    },
  ]);
  return readNote(archive).pages[0].objects[0];
}

function entry(changes: Omit<JournalEntry, 'v' | 'at'>, at: number): JournalEntry {
  return { v: JOURNAL_VERSION, at, ...changes };
}

describe('journal entries', () => {
  it('names entries with version-7 UUIDs that start with their time', () => {
    const atMs = Date.UTC(2026, 11, 12, 9, 30);
    const id = uuid7(atMs);
    expect(id).toMatch(UUID7_PATTERN);
    const [first, second] = id.split('-');
    expect(parseInt(first + second, 16)).toBe(atMs);
    expect(uuid7(atMs)).not.toBe(id);
  });

  it('stores a stroke as a flat point list and reads it back, rounded to 1 µm', () => {
    const stroke = strokeFromNote('5770e000-0000-4000-8000-000000000001');
    const stored = storedStroke(stroke);
    expect(stored.points).toHaveLength(2 * 6);
    const read = readStroke(JSON.parse(JSON.stringify(stored)));
    const { points, ...rest } = read;
    const { points: originalPoints, ...originalRest } = stroke;
    expect(rest).toEqual(originalRest);
    expect(points).toHaveLength(originalPoints!.length);
    points!.forEach((point, index) => {
      const original = originalPoints![index];
      expect(point.x).toBeCloseTo(original.x, 2);
      expect(point.y).toBeCloseTo(original.y, 2);
      expect(point.pressure).toBeCloseTo(original.pressure, 4);
      expect(point.timeMs).toBe(original.timeMs);
    });
  });

  it('replays entries in order: erased then restored, written then taken away', () => {
    const kept = storedStroke(strokeFromNote('5770e000-0000-4000-8000-00000000000a'));
    const takenAway = storedStroke(strokeFromNote('5770e000-0000-4000-8000-00000000000b'));
    const { removed, strokes } = replayEntries([
      entry({ removed: ['x', 'y'], drawn: [{ page: PAGE, stroke: kept }] }, 1),
      entry({ restored: ['x'], drawn: [{ page: PAGE, stroke: takenAway }] }, 2),
      entry({ undrawn: [takenAway.uuid], removed: ['z'] }, 3),
    ]);
    expect([...removed].sort()).toEqual(['y', 'z']);
    expect(strokes.map(({ pageUuid, stroke }) => [pageUuid, stroke.uuid])).toEqual([
      [PAGE, kept.uuid],
    ]);
  });

  it('replays nothing from no entries', () => {
    expect(replayEntries([])).toEqual({ removed: new Set(), strokes: [] });
  });
});
