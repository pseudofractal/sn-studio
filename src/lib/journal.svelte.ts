/**
 * The edit journal: every edit made here is kept on disk as it happens, in small entries in the
 * save folder (see `desktop/journal.cts`), and stacked on the notebook again when it opens.
 *
 * An entry holds the edit layers made since the entry before it (see `edit/layers.ts`): strokes
 * drawn, objects erased, moved, resized or recoloured, undo and redo, and answers to conflicts.
 * Entries are named by version-7 UUIDs, so they sort by time; the journal is only ever appended
 * to. Entries of version 1, which held the edits as set changes, are still read.
 *
 * Entries are keyed by the notebook's UUID, which a `.note` file and the sync folder share, so
 * edits made to a notebook from either show up in the other.
 */
import { desktop } from './desktop/api';
import { uuid7, type JournalEntry } from './journalEntries';
import {
  LAYER_JOURNAL_VERSION,
  layersFromEntries,
  storedLayer,
  type LayerEntry,
} from './edit/layers';
import type { OpenNote } from './render/scene';
import { studio } from './studio.svelte';

/** Edits are written once no new edit has come for this long. */
const QUIET_MS = 800;
/** A journal folder name the main process accepts (`JOURNAL_KEY` in `desktop/journal.cts`). */
const JOURNAL_KEY = /^[\w-]{1,128}$/;

export interface JournalStatus {
  /** When the last entry was written (Unix ms), or null before the first. */
  savedAt: number | null;
  isWriting: boolean;
  error: string | null;
}

/** The notebook's UUID, or for a note without one a key made from its file path. */
async function journalKey(open: OpenNote): Promise<string> {
  if (JOURNAL_KEY.test(open.note.uuid)) return open.note.uuid;
  const origin = open.origin.kind === 'file' ? open.origin.path : open.origin.notebookId;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(origin));
  const hex = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0'));
  return `file-${hex.join('').slice(0, 32)}`;
}

class Journal {
  /** noteKey -> how its journal is doing. */
  status = $state.raw<Record<string, JournalStatus>>({});
  private keys = new Map<string, string>();
  /** noteKey -> how many of its layers the journal holds. */
  private written = new Map<string, number>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** Writes run one after another, so entries land in the order they were made. */
  private writing: Promise<void> = Promise.resolve();

  /**
   * Replay a notebook's journal onto it, just after it opened, and keep its edits from now on.
   * Returns the number of entries replayed.
   */
  async attach(open: OpenNote): Promise<number> {
    const key = await journalKey(open);
    const entries = (await desktop().readJournal(key)).map(
      (json) => JSON.parse(json) as JournalEntry | LayerEntry,
    );
    studio.restoreLayers(open.key, layersFromEntries(entries));
    this.keys.set(open.key, key);
    this.written.set(open.key, studio.layersFor(open.key).length);
    const lastAt = entries.at(-1)?.at ?? null;
    this.setStatus(open.key, { savedAt: lastAt, isWriting: false, error: null });
    return entries.length;
  }

  /** Stop following a notebook that was closed, once what it is waiting for is written. */
  async detach(noteKey: string): Promise<void> {
    await this.flush();
    this.keys.delete(noteKey);
    this.written.delete(noteKey);
    const others = { ...this.status };
    delete others[noteKey];
    this.status = others;
  }

  /** Called after any edit: writes the journal once edits have stopped for a moment. */
  editsChanged(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), QUIET_MS);
  }

  /** Write every notebook's edits that the journal does not hold yet. */
  flush(): Promise<void> {
    clearTimeout(this.timer);
    // A failure is reported, and the chain carries on so later writes, and the one before the
    // window closes, still happen.
    this.writing = this.writing
      .then(() => this.writeAll())
      .catch((error: unknown) => {
        studio.report('error', `Edits could not be kept: ${(error as Error).message}`);
      });
    return this.writing;
  }

  private async writeAll(): Promise<void> {
    for (const [noteKey, key] of this.keys) {
      const open = studio.note(noteKey);
      const written = this.written.get(noteKey);
      if (!open || written === undefined) continue;
      const layers = studio.layersFor(noteKey);
      if (layers.length === written) continue;
      const entry: LayerEntry = {
        v: LAYER_JOURNAL_VERSION,
        at: Date.now(),
        layers: layers.slice(written).map(storedLayer),
      };
      this.setStatus(noteKey, { ...this.status[noteKey], isWriting: true });
      try {
        await desktop().appendJournal(key, uuid7(entry.at), JSON.stringify(entry));
        this.written.set(noteKey, layers.length);
        this.setStatus(noteKey, { savedAt: entry.at, isWriting: false, error: null });
      } catch (error) {
        const message = (error as Error).message;
        this.setStatus(noteKey, { ...this.status[noteKey], isWriting: false, error: message });
        studio.report('error', `${open.fileName}: edits could not be kept: ${message}`);
      }
    }
  }

  private setStatus(noteKey: string, status: JournalStatus): void {
    this.status = { ...this.status, [noteKey]: status };
  }
}

export const journal = new Journal();
