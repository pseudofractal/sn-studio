/**
 * The StarNote sync folder in the desktop app: its notebooks for the start page, and the open ones
 * kept up to date. When the sync tool writes new change sets, each open notebook applies them and
 * the page view redraws what changed.
 */
/* eslint-disable svelte/prefer-svelte-reactivity --
   the followed notebooks' maps and sets are bookkeeping that no view reads. */
import { FormatError } from '../format/protobuf';
import {
  applyChangeSet,
  emptySyncNotebook,
  readSyncNote,
  type SyncNotebook,
} from '../format/syncFolder';
import { notebooks } from '../notebooks.svelte';
import { studio } from '../studio.svelte';
import {
  desktop,
  type SyncFile,
  type SyncFolderChange,
  type SyncLibraryListing,
  type SyncNotebookSummary,
} from './api';
import { mainProcessMessage, settings } from './settings.svelte';

/** `inc/<yyyy-mm>/<changeSetId>.zip`. */
const CHANGE_SET_PATH = /^inc\/(?:[^/]+\/)*([0-9a-f]{8}-[0-9a-f-]{27})\.zip$/;
/** Templates name cover pictures by this path; the note's files hold them under the same path. */
const COVER_REFERENCE = /note\/coverRes\/([0-9a-f]{32}\.(?:png|jpe?g|webp))/g;
const COVER_PREFIX = 'note/coverRes/';
/** A change set that does not unzip is usually still being written; it is tried again this soon. */
const RETRY_MS = 2000;
/** After this many failed tries, the change set is reported as unreadable. */
const MAX_TRIES = 5;
/** Changes arrive in bursts; the start page's list is read again once they settle. */
const LIST_REFRESH_MS = 1500;
const SHORT_ID_LENGTH = 8;

/** The folder holds no title: the newest backup's is used, else the name of a PDF in it. */
export function notebookTitle(summary: SyncNotebookSummary): string {
  return (
    summary.backupTitle ?? summary.pdfNames[0] ?? `Notebook ${summary.id.slice(0, SHORT_ID_LENGTH)}`
  );
}

interface FollowedNotebook {
  noteKey: string;
  title: string;
  notebook: SyncNotebook;
  /** Templates and resources by path below the notebook's folder. */
  files: Map<string, Uint8Array>;
  /** Change sets that could not be read yet, with how often they were tried. */
  unread: Map<string, { path: string; tries: number }>;
  retryTimer?: ReturnType<typeof setTimeout>;
}

const NOT_FOUND = 404;

/**
 * Fetch the large files that came as URLs. A file no longer there counts as gone; any other
 * failure is thrown, so a passing read error does not drop a notebook's PDF or template.
 */
async function fetchStreamed(files: SyncFile[]): Promise<SyncFile[]> {
  return Promise.all(
    files.map(async (file) => {
      if (!file.url) return file;
      const response = await fetch(file.url);
      if (response.status === NOT_FOUND) return { path: file.path, data: null };
      if (!response.ok) throw new Error(`${file.path} could not be read (${response.status})`);
      return { path: file.path, data: new Uint8Array(await response.arrayBuffer()) };
    }),
  );
}

function changeSetId(path: string): string | null {
  return CHANGE_SET_PATH.exec(path)?.[1] ?? null;
}

class SyncLibrary {
  /** The folder the user chose, once one is open. */
  folder = $state<string | null>(null);
  notebooks = $state.raw<SyncNotebookSummary[]>([]);
  private followed = new Map<string, FollowedNotebook>();
  private isListening = false;
  private hasTriedRestore = false;
  private listTimer?: ReturnType<typeof setTimeout>;

  /** Open the folder chosen last time, once per session. */
  async restore(): Promise<void> {
    if (this.hasTriedRestore) return;
    this.hasTriedRestore = true;
    try {
      const listing = await desktop().restoreSyncFolder();
      if (listing) this.show(listing);
    } catch (error) {
      studio.report('error', mainProcessMessage(error));
    }
  }

  /** Ask for the sync folder and follow it; false when cancelled or it could not be opened. */
  choose(): Promise<boolean> {
    return this.follow(() => desktop().chooseSyncFolder());
  }

  /** Follow a StarNote folder the setup guide found; false when it could not be opened. */
  useFound(folder: string): Promise<boolean> {
    return this.follow(() => desktop().useFoundSyncFolder(folder));
  }

  private async follow(pick: () => Promise<SyncLibraryListing | null>): Promise<boolean> {
    try {
      const listing = await pick();
      if (listing) this.show(listing);
      await settings.load();
      return listing !== null;
    } catch (error) {
      studio.report('error', mainProcessMessage(error));
      return false;
    }
  }

  private show(listing: SyncLibraryListing): void {
    this.folder = listing.folder;
    this.notebooks = listing.notebooks;
    this.listen();
  }

  private listen(): void {
    if (this.isListening) return;
    this.isListening = true;
    desktop().onSyncFolderChange((change) => void this.onChange(change));
  }

  /** Open a notebook from the folder, or show it again if it is open already. */
  async open(summary: SyncNotebookSummary): Promise<void> {
    await this.openById(summary.id, notebookTitle(summary));
  }

  /** Open a notebook by its ID, as the recent shelf names it. */
  async openById(notebookId: string, title: string): Promise<void> {
    const existing = this.followed.get(notebookId);
    if (existing && studio.note(existing.noteKey)) return;
    const followed: FollowedNotebook = {
      noteKey: '',
      title,
      notebook: emptySyncNotebook(notebookId),
      files: new Map(),
      unread: new Map(),
    };
    const note = await studio.showOpening([title], async () => {
      try {
        this.take(followed, await fetchStreamed(await desktop().readNotebook(notebookId)));
        await this.readCovers(followed);
        return readSyncNote(followed.notebook, followed.files, title);
      } catch (error) {
        const reason =
          error instanceof FormatError
            ? `it does not match the known sync folder layout (${error.message})`
            : (error as Error).message;
        studio.report('error', `Could not open ${title}: ${reason}`);
        return null;
      }
    });
    if (!note) return;
    const noteFile = () => this.noteFile(followed);
    followed.noteKey = (await notebooks.openSynced(title, note, notebookId, noteFile)).key;
    this.followed.set(notebookId, followed);
    this.scheduleRetry(followed);
  }

  /**
   * The notebook as a `.note` file as it is now, with the library records of its newest backup
   * and the thumbnail the folder holds.
   */
  private async noteFile(followed: FollowedNotebook): Promise<Uint8Array> {
    const id = followed.notebook.id;
    const [library, thumbnail] = await Promise.all([
      desktop().backupRecords(id),
      desktop()
        .readNotebookFiles(id, [`${id}.png`])
        .then(fetchStreamed),
    ]);
    const files = new Map(followed.files);
    for (const { path, data } of thumbnail) if (data) files.set(path, data);
    const { writeSyncNote } = await import('../format/syncNoteWriter');
    return writeSyncNote(followed.notebook, files, {
      title: followed.title,
      library,
      nowMs: Date.now(),
    });
  }

  /**
   * Apply files read from a notebook's folder: change sets in ID order, other files kept by path.
   * Returns the objects the change sets added or changed.
   */
  private take(followed: FollowedNotebook, files: SyncFile[]): Set<string> {
    const changeSets: { id: string; path: string; data: Uint8Array }[] = [];
    for (const { path, data } of files) {
      const id = changeSetId(path);
      if (id) {
        if (data) changeSets.push({ id, path, data });
      } else if (data) {
        followed.files.set(path, data);
      } else {
        followed.files.delete(path);
      }
    }
    changeSets.sort((first, second) => (first.id < second.id ? -1 : 1));
    const changedObjects = new Set<string>();
    for (const { id, path, data } of changeSets) {
      try {
        const change = applyChangeSet(followed.notebook, id, data);
        for (const uuid of change.objects) changedObjects.add(uuid);
        followed.unread.delete(id);
      } catch (error) {
        const tries = (followed.unread.get(id)?.tries ?? 0) + 1;
        if (tries < MAX_TRIES) {
          followed.unread.set(id, { path, tries });
        } else {
          followed.unread.delete(id);
          studio.report(
            'error',
            `${followed.title}: could not read change set ${id}: ${(error as Error).message}`,
          );
        }
      }
    }
    return changedObjects;
  }

  /** Read the cover pictures the templates name and that are not read yet. */
  private async readCovers(followed: FollowedNotebook): Promise<void> {
    const decoder = new TextDecoder();
    const names = new Set<string>();
    for (const [path, bytes] of followed.files) {
      if (!path.startsWith('template/')) continue;
      for (const match of decoder.decode(bytes).matchAll(COVER_REFERENCE)) {
        if (!followed.files.has(COVER_PREFIX + match[1])) names.add(match[1]);
      }
    }
    if (!names.size) return;
    for (const { path, data } of await desktop().readCovers([...names])) {
      if (data) followed.files.set(COVER_PREFIX + path, data);
    }
  }

  private scheduleRetry(followed: FollowedNotebook): void {
    clearTimeout(followed.retryTimer);
    if (!followed.unread.size) return;
    followed.retryTimer = setTimeout(() => {
      const paths = [...followed.unread.values()].map((entry) => entry.path);
      void this.update(followed, paths);
    }, RETRY_MS);
  }

  /** Stop following a synced notebook once it is closed, freeing its change-set state and files. */
  close(noteKey: string): void {
    for (const [notebookId, followed] of this.followed) {
      if (followed.noteKey !== noteKey) continue;
      clearTimeout(followed.retryTimer);
      this.followed.delete(notebookId);
    }
  }

  private async onChange(change: SyncFolderChange): Promise<void> {
    this.refreshListSoon();
    const followed = this.followed.get(change.notebookId);
    if (!followed) return;
    if (!studio.note(followed.noteKey)) {
      clearTimeout(followed.retryTimer);
      this.followed.delete(change.notebookId);
      return;
    }
    await this.update(followed, change.paths);
  }

  private async update(followed: FollowedNotebook, paths: string[]): Promise<void> {
    if (!paths.length) return;
    const fresh = paths.filter((path) => {
      const id = changeSetId(path);
      return !id || !followed.notebook.appliedChangeSets.has(id);
    });
    if (!fresh.length) return;
    try {
      const changedObjects = this.take(
        followed,
        await fetchStreamed(await desktop().readNotebookFiles(followed.notebook.id, fresh)),
      );
      await this.readCovers(followed);
      const note = readSyncNote(followed.notebook, followed.files, followed.title);
      studio.updateSynced(followed.noteKey, note, changedObjects);
    } catch (error) {
      studio.report('error', `${followed.title} could not be updated: ${(error as Error).message}`);
    }
    this.scheduleRetry(followed);
  }

  private refreshListSoon(): void {
    clearTimeout(this.listTimer);
    this.listTimer = setTimeout(async () => {
      try {
        const listing = await desktop().listSyncFolder();
        if (listing) this.show(listing);
      } catch (error) {
        studio.report('error', `The sync folder could not be listed: ${mainProcessMessage(error)}`);
      }
    }, LIST_REFRESH_MS);
  }
}

export const syncLibrary = new SyncLibrary();
