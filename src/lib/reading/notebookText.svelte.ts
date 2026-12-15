/**
 * The contents and searchable text of open notebooks, read when first asked for and kept until
 * the notebook closes. PDF text never changes while a notebook is open, so it is read once;
 * typed text is read from the notebook as it is at each search, edits included.
 */
import { SvelteMap } from 'svelte/reactivity';
import type { Note } from '../format/note';
import { pdfPageTexts, readContents, type ContentsEntry } from './contents';
import { findInPages, type PageText, type SearchHit } from './search';

export type ContentsState =
  | { status: 'loading' }
  | { status: 'ready'; entries: ContentsEntry[]; problems: string[] }
  | { status: 'failed'; message: string };

/** How far reading a notebook's PDF text has got, in PDF pages. */
export interface TextProgress {
  done: number;
  total: number;
}

/** Text boxes and recording transcripts on the notebook's pages, skipping erased objects. */
export function typedTexts(note: Note, removed: ReadonlySet<string>): PageText[] {
  const texts: PageText[] = [];
  note.pages.forEach((page, pageIndex) => {
    const parts: string[] = [];
    for (const object of page.objects) {
      if (object.deleted || removed.has(object.uuid)) continue;
      if (object.text?.plainText) parts.push(object.text.plainText);
      if (object.transcript) parts.push(object.transcript);
    }
    if (parts.length) texts.push({ pageIndex, source: 'typed', text: parts.join('\n') });
  });
  return texts;
}

class NotebookText {
  private contents = new SvelteMap<string, ContentsState>();
  private pdfTexts = new Map<string, Promise<PageText[]>>();
  /** Notebooks whose PDF text is being read, with how far it has got. */
  readonly progress = new SvelteMap<string, TextProgress>();

  /** The notebook's contents as far as they are read; undefined before `loadContents`. */
  contentsState(noteKey: string): ContentsState | undefined {
    return this.contents.get(noteKey);
  }

  /** Start reading the notebook's contents unless that has started already. */
  loadContents(noteKey: string, note: Note): void {
    if (this.contents.has(noteKey)) return;
    const loading: ContentsState = { status: 'loading' };
    this.contents.set(noteKey, loading);
    readContents(noteKey, note).then(
      (result) => {
        if (this.contents.get(noteKey) === loading) {
          this.contents.set(noteKey, { status: 'ready', ...result });
        }
      },
      (error: Error) => {
        if (this.contents.get(noteKey) === loading) {
          this.contents.set(noteKey, { status: 'failed', message: error.message });
        }
      },
    );
  }

  /**
   * Where `query` appears in the notebook's PDF and typed text, at most `limit` places. The
   * first search of a notebook with PDF pages waits for their text to be read.
   */
  async search(
    noteKey: string,
    note: Note,
    removed: ReadonlySet<string>,
    query: string,
    limit: number,
  ): Promise<SearchHit[]> {
    const pdfText = await this.pdfTextOf(noteKey, note);
    return findInPages([...pdfText, ...typedTexts(note, removed)], query, limit);
  }

  private pdfTextOf(noteKey: string, note: Note): Promise<PageText[]> {
    let reading = this.pdfTexts.get(noteKey);
    if (!reading) {
      reading = this.readPdfText(noteKey, note);
      this.pdfTexts.set(noteKey, reading);
      // A failed read is tried again at the next search.
      reading.catch(() => this.pdfTexts.delete(noteKey));
    }
    return reading;
  }

  private async readPdfText(noteKey: string, note: Note): Promise<PageText[]> {
    const total = note.pages.filter((page) => page.pdf).length;
    const texts: PageText[] = [];
    if (total === 0) return texts;
    this.progress.set(noteKey, { done: 0, total });
    try {
      for await (const { pageIndex, text } of pdfPageTexts(noteKey, note)) {
        texts.push({ pageIndex, source: 'pdf', text });
        this.progress.set(noteKey, { done: texts.length, total });
      }
    } finally {
      this.progress.delete(noteKey);
    }
    return texts;
  }

  /** Drop what was read of a notebook that closed. */
  forget(noteKey: string): void {
    this.contents.delete(noteKey);
    this.pdfTexts.delete(noteKey);
    this.progress.delete(noteKey);
  }
}

export const notebookText = new NotebookText();
