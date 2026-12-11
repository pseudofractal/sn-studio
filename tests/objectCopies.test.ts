/**
 * Objects the app has written more than once: erasing can leave a live copy in an older shape
 * list and a deleted copy in a newer one, and an erased stroke's points in several files.
 */
import { unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { readNote } from '../src/lib/format/note';
import { joinRepeatedMessages, replaceFields, varintField } from '../src/lib/format/protobufEdit';
import { noteArchive, objectMessage, pointsFile } from './noteFixture';

const DOC = 'd0c00000-0000-4000-8000-000000000001';
const PAGE = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
const STROKE = '5770e000-0000-4000-8000-000000000001';
const OTHER = '5770e000-0000-4000-8000-000000000002';
const PEN = 5;
const BLACK = 0xff000000 | 0;

function stroke(uuid: string, modifiedMs: number, isDeleted: boolean): Uint8Array {
  const message = replaceFields(
    objectMessage(uuid, PEN, BLACK),
    new Map([[3, varintField(3, BigInt(modifiedMs))]]),
  );
  return isDeleted ? Uint8Array.from([...message, ...varintField(15, 1n)]) : message;
}

/** The fixture with a second shape list for the page, written at `listMs`. */
function withList(archive: Uint8Array, listMs: number, objects: Uint8Array[]): Uint8Array {
  const entries = unzipSync(archive);
  const layer = '1a700000-0000-4000-8000-000000000002';
  entries[`${DOC}/shape/${PAGE}#${layer}#${listMs}.zip`] = zipSync({
    [`${PAGE}#${layer}`]: joinRepeatedMessages(objects),
  });
  return zipSync(entries);
}

describe('objects written more than once', () => {
  it('keeps the newest copy, where it stands in its list', () => {
    const archive = noteArchive(DOC, [
      { id: PAGE, objects: [stroke(STROKE, 2000, false), stroke(OTHER, 2000, false)] },
    ]);
    const note = readNote(withList(archive, 5, [stroke(STROKE, 3000, true)]));
    const objects = note.pages[0].objects;
    expect(objects.map((object) => object.uuid)).toEqual([OTHER, STROKE]);
    expect(objects[1].deleted).toBe(true);
  });

  it('keeps the copy in the later list when both were modified at once', () => {
    const archive = noteArchive(DOC, [{ id: PAGE, objects: [stroke(STROKE, 2000, true)] }]);
    const note = readNote(withList(archive, 5, [stroke(STROKE, 2000, false)]));
    expect(note.pages[0].objects.map((object) => object.deleted)).toEqual([false]);
  });

  it('draws an erased stroke from its longest copy when its points files disagree', () => {
    const points = {
      'f1000000-0000-4000-8000-000000000001': pointsFile([
        [
          STROKE,
          [
            [0, 0],
            [10, 10],
            [20, 20],
          ],
        ],
      ]),
      'f1000000-0000-4000-8000-000000000002': pointsFile([
        [
          STROKE,
          [
            [0, 0],
            [5, 5],
          ],
        ],
      ]),
    };
    const erased = noteArchive(DOC, [{ id: PAGE, objects: [stroke(STROKE, 2000, true)], points }]);
    expect(readNote(erased).pages[0].objects[0].points).toHaveLength(3);

    const live = noteArchive(DOC, [{ id: PAGE, objects: [stroke(STROKE, 2000, false)], points }]);
    expect(() => readNote(live)).toThrow(/conflicting segments/);
  });
});
