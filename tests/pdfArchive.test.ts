import { describe, expect, it } from 'vitest';
import { ArchivePaths } from '../src/lib/archivePaths';
import { libraryFolderTitle } from '../src/lib/format/note';
import { bytesField, joinRepeatedMessages } from '../src/lib/format/protobufEdit';

const encoder = new TextEncoder();

function noteInfoRecord(id: string, title: string): Uint8Array {
  const fields = [bytesField(1, encoder.encode(id)), bytesField(6, encoder.encode(title))];
  return Uint8Array.from(fields.flatMap((field) => [...field]));
}

describe('libraryFolderTitle', () => {
  it('reads the folder record after the notebook record', () => {
    const noteInfo = joinRepeatedMessages([
      noteInfoRecord('notebook', 'Thesis_2026-12-01_10_00_00'),
      noteInfoRecord('folder', 'Classes'),
    ]);
    expect(libraryFolderTitle(new Map([['note/pb/note_info', noteInfo]]))).toBe('Classes');
  });

  it('is null for a notebook at the top of the library', () => {
    const noteInfo = joinRepeatedMessages([noteInfoRecord('notebook', 'Thesis')]);
    expect(libraryFolderTitle(new Map([['note/pb/note_info', noteInfo]]))).toBeNull();
    expect(libraryFolderTitle(new Map())).toBeNull();
  });
});

describe('ArchivePaths', () => {
  it('puts each PDF in its library folder', () => {
    const paths = new ArchivePaths();
    expect(paths.next('Thesis', 'Classes')).toBe('Classes/Thesis.pdf');
    expect(paths.next('Shopping', null)).toBe('Shopping.pdf');
  });

  it('numbers notebooks that share a title in one folder, ignoring case', () => {
    const paths = new ArchivePaths();
    expect(paths.next('Notes', 'Classes')).toBe('Classes/Notes.pdf');
    expect(paths.next('notes', 'Classes')).toBe('Classes/notes (2).pdf');
    expect(paths.next('Notes', 'Classes')).toBe('Classes/Notes (3).pdf');
    expect(paths.next('Notes', 'Books')).toBe('Books/Notes.pdf');
  });

  it('keeps names that every system accepts', () => {
    const paths = new ArchivePaths();
    expect(paths.next('A/B: notes?', 'Term 1.')).toBe('Term 1/A B notes.pdf');
    expect(paths.next('..', null)).not.toMatch(/^\.\.|\/\.\.\//);
  });
});
