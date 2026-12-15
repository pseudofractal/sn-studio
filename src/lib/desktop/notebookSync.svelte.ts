/**
 * Bringing open synced notebooks up to date with Google Drive on request, for the sync ring.
 *
 * A notebook is checked once when it opens and again whenever the ring is clicked. The main
 * process runs rclone; the new files it copies reach the notebook through the folder watcher, as
 * the copy timer's do. Only the guide's rclone copy can be synced this way (`availability`).
 */
import { SvelteMap } from 'svelte/reactivity';
import { APP_SLUG } from '../brand';
import { desktop, type ForcedSyncAvailability, type NotebookSyncProgress } from './api';
import { mainProcessMessage } from './settings.svelte';

const SYNC_ON_OPEN_KEY = `${APP_SLUG}.syncOnOpen`;

function readSyncOnOpen(): boolean {
  try {
    return localStorage.getItem(SYNC_ON_OPEN_KEY) !== 'false';
  } catch {
    return true;
  }
}

/** Where one notebook's sync with Drive stands. */
export type NotebookSyncState =
  | { kind: 'checking' }
  | { kind: 'copying'; fraction: number }
  | { kind: 'synced'; at: Date; filesCopied: number }
  | { kind: 'failed'; at: Date; message: string };

export interface NotebookSyncRecord {
  state: NotebookSyncState;
  /** When a sync last succeeded, kept through a later failure. */
  lastSyncedAt: Date | null;
  /** When new files for the notebook last arrived in the folder, from any sync. */
  lastArrivalAt: Date | null;
}

function isRunning(state: NotebookSyncState): boolean {
  return state.kind === 'checking' || state.kind === 'copying';
}

const MS_PER_DAY = 86_400_000;
/**
 * Files the watcher reports this soon after a sync finished are that sync's own: the watcher
 * waits for the folder to go quiet before it reports.
 */
const OWN_ARRIVAL_MS = 5_000;

/** A time of day, with the date when it is not today. */
export function clockTime(at: Date, now: Date): string {
  const time = at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const isToday = at.toDateString() === now.toDateString();
  if (isToday) return time;
  const isRecent = now.getTime() - at.getTime() < 7 * MS_PER_DAY;
  const date = at.toLocaleDateString([], isRecent ? { weekday: 'long' } : { dateStyle: 'medium' });
  return `${date} ${time}`;
}

const MS_PER_SECOND = 1_000;
const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;

/** A short countdown: `42 s`, `1 min 41 s`, `2 h 5 min`. */
export function durationText(ms: number): string {
  const seconds = Math.max(0, Math.round(ms / MS_PER_SECOND));
  const minutes = Math.floor(seconds / SECONDS_PER_MINUTE);
  const hours = Math.floor(minutes / MINUTES_PER_HOUR);
  if (hours > 0) return `${hours} h ${minutes % MINUTES_PER_HOUR} min`;
  if (minutes > 0) return `${minutes} min ${seconds % SECONDS_PER_MINUTE} s`;
  return `${seconds} s`;
}

/** When the copy timer runs next, or null when that is not known. */
function nextCopyLine(nextCopyAt: Date | null, now: Date): string | null {
  if (!nextCopyAt) return null;
  const left = nextCopyAt.getTime() - now.getTime();
  if (left <= 0) return 'The automatic copy is due now.';
  return `Next automatic copy in ${durationText(left)}, at ${clockTime(nextCopyAt, now)}.`;
}

function filesWord(count: number): string {
  return count === 1 ? '1 new file' : `${count} new files`;
}

/**
 * The ring's tooltip: what it shows, when the notebook last synced, when the copy timer runs next
 * and what a click does. `record` is undefined before the first sync.
 */
export function syncLabel(
  record: NotebookSyncRecord | undefined,
  now: Date,
  nextCopyAt: Date | null = null,
): string {
  const lines: string[] = [];
  const state = record?.state;
  switch (state?.kind) {
    case undefined:
      lines.push('Not synced with Google Drive yet.');
      break;
    case 'checking':
      lines.push('Checking Google Drive for changes…');
      break;
    case 'copying':
      lines.push(`Copying changes from Google Drive: ${Math.round(state.fraction * 100)}%`);
      break;
    case 'synced':
      lines.push(
        state.filesCopied > 0
          ? `Up to date with Google Drive. Synced at ${clockTime(state.at, now)}; brought in ${filesWord(state.filesCopied)}.`
          : `Up to date with Google Drive as of ${clockTime(state.at, now)}.`,
      );
      break;
    case 'failed':
      lines.push(`Sync failed at ${clockTime(state.at, now)}: ${state.message}`);
      if (record?.lastSyncedAt)
        lines.push(`Last synced at ${clockTime(record.lastSyncedAt, now)}.`);
      break;
  }
  const lastSyncedAt = record?.lastSyncedAt;
  const lastArrivalAt = record?.lastArrivalAt;
  const arrivedSinceSync = lastArrivalAt && (!lastSyncedAt || lastArrivalAt > lastSyncedAt);
  if (arrivedSinceSync) lines.push(`Newest change arrived at ${clockTime(lastArrivalAt, now)}.`);
  const nextCopy = nextCopyLine(nextCopyAt, now);
  if (nextCopy) lines.push(nextCopy);
  if (state === undefined) lines.push('Click to sync.');
  if (state?.kind === 'synced') lines.push('Click to check again.');
  if (state?.kind === 'failed') lines.push('Click to try again.');
  return lines.join('\n');
}

class NotebookSync {
  /** Whether the followed folder can be synced on request; null until asked. */
  availability = $state.raw<ForcedSyncAvailability | null>(null);
  /** Whether opening a synced notebook checks Drive; the ring still works when this is off. */
  syncOnOpen = $state(readSyncOnOpen());
  private records = new SvelteMap<string, NotebookSyncRecord>();
  private isListening = false;

  record(notebookId: string): NotebookSyncRecord | undefined {
    return this.records.get(notebookId);
  }

  setSyncOnOpen(syncOnOpen: boolean): void {
    this.syncOnOpen = syncOnOpen;
    try {
      localStorage.setItem(SYNC_ON_OPEN_KEY, String(syncOnOpen));
    } catch {
      // Only the remembered choice is lost.
    }
  }

  /** Check a notebook that just opened, if the folder allows it and the user wants that. */
  async checkOnOpen(notebookId: string): Promise<void> {
    try {
      this.availability = await desktop().forcedSyncAvailability();
    } catch (error) {
      this.availability = { isAvailable: false, reason: mainProcessMessage(error) };
    }
    if (this.availability.isAvailable && this.syncOnOpen) await this.sync(notebookId);
  }

  /** Bring a notebook up to date; does nothing while it is already syncing. */
  async sync(notebookId: string): Promise<void> {
    const current = this.records.get(notebookId);
    if (current && isRunning(current.state)) return;
    this.listen();
    this.set(notebookId, { kind: 'checking' });
    try {
      const { filesCopied } = await desktop().syncNotebook(notebookId);
      const at = new Date();
      this.set(notebookId, { kind: 'synced', at, filesCopied }, { lastSyncedAt: at });
    } catch (error) {
      this.set(notebookId, { kind: 'failed', at: new Date(), message: mainProcessMessage(error) });
    }
  }

  /** New files for a notebook arrived in the folder, from this app's sync or the copy timer. */
  noteArrival(notebookId: string): void {
    const current = this.records.get(notebookId);
    if (!current || isRunning(current.state)) return;
    const now = new Date();
    const isOwnSync =
      current.lastSyncedAt !== null &&
      now.getTime() - current.lastSyncedAt.getTime() < OWN_ARRIVAL_MS;
    if (isOwnSync) return;
    this.records.set(notebookId, { ...current, lastArrivalAt: now });
  }

  /** When the copy timer runs next, or null when that is not known. */
  async nextTimerCopy(): Promise<Date | null> {
    const next = await desktop().nextTimerCopy();
    return next === null ? null : new Date(next);
  }

  /** Forget a notebook once it is closed. */
  forget(notebookId: string): void {
    this.records.delete(notebookId);
  }

  private set(
    notebookId: string,
    state: NotebookSyncState,
    changes: Partial<NotebookSyncRecord> = {},
  ): void {
    const current = this.records.get(notebookId) ?? { lastSyncedAt: null, lastArrivalAt: null };
    this.records.set(notebookId, { ...current, ...changes, state });
  }

  private listen(): void {
    if (this.isListening) return;
    this.isListening = true;
    desktop().onNotebookSyncProgress((progress) => this.showProgress(progress));
  }

  /**
   * Show how far copying has got. Checking has no useful measure, since rclone's totals grow as
   * it lists, so the ring shows only that it is busy. Progress never moves back.
   */
  private showProgress({ notebookId, phase, fraction }: NotebookSyncProgress): void {
    const current = this.records.get(notebookId);
    if (!current || !isRunning(current.state) || phase !== 'copying') return;
    const previous = current.state.kind === 'copying' ? current.state.fraction : 0;
    this.set(notebookId, { kind: 'copying', fraction: Math.max(fraction ?? 0, previous) });
  }
}

export const notebookSync = new NotebookSync();
