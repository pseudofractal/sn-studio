/**
 * Bringing one notebook up to date with Google Drive on request, for the sync ring in the page
 * toolbar.
 *
 * This only works with the copy the Linux setup guide sets up: rclone's `starnote` remote copied
 * into `~/StarNote`. The app runs `rclone copy` for the one notebook's folder, so rclone (not the
 * app, whose window stays off the network) talks to Google. rclone writes the new files into the
 * followed folder and the folder watcher brings them into the open notebook as usual.
 *
 * rclone reads its own config; nothing here reads it.
 */
import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { join, relative, sep } from 'node:path';
import type {
  ForcedSyncAvailability,
  NotebookSyncProgress,
  NotebookSyncResult,
} from '../src/lib/desktop/types';
import {
  COPY_FOLDER_NAME,
  COPY_UNIT,
  DRIVE_FOLDER,
  findRclone,
  isInFlatpakSandbox,
  RCLONE_REMOTE,
} from './linuxSetup.cjs';
import { isInside } from './paths.cjs';

/** How often rclone reports its progress. */
const STATS_INTERVAL = '250ms';

/** The counters of one rclone stats report (`--use-json-log`), as far as progress needs them. */
export interface RcloneStats {
  bytes: number;
  totalBytes: number;
  checks: number;
  totalChecks: number;
  transfers: number;
  totalTransfers: number;
  errors: number;
}

/** One line of rclone's JSON log. */
export interface RcloneLogLine {
  level: string;
  msg: string;
  stats?: RcloneStats;
}

/** A line of rclone's JSON log, or null for a line that is not one (rclone may print others). */
export function parseLogLine(line: string): RcloneLogLine | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(line);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null) return null;
  const { level, msg, stats } = parsed as Record<string, unknown>;
  if (typeof level !== 'string' || typeof msg !== 'string') return null;
  const hasStats = typeof stats === 'object' && stats !== null;
  return hasStats ? { level, msg, stats: stats as RcloneStats } : { level, msg };
}

/**
 * How far a run has got. rclone checks first; once it has found files to copy, progress is the
 * share of their bytes copied. While it is only checking, progress is the share of files checked,
 * or null before it has listed any.
 */
export function syncProgress(stats: RcloneStats): Omit<NotebookSyncProgress, 'notebookId'> {
  const isCopying = stats.totalTransfers > 0;
  if (isCopying) {
    const fraction =
      stats.totalBytes > 0
        ? stats.bytes / stats.totalBytes
        : stats.transfers / stats.totalTransfers;
    return { phase: 'copying', fraction: Math.min(fraction, 1) };
  }
  const fraction = stats.totalChecks > 0 ? stats.checks / stats.totalChecks : null;
  return { phase: 'checking', fraction: fraction === null ? null : Math.min(fraction, 1) };
}

const NO_REMOTE = /didn't find section in config file/;
const SIGN_IN_EXPIRED =
  /invalid_grant|token expired|oauth2: cannot fetch token|couldn't fetch token/i;
const OFFLINE =
  /no such host|network is unreachable|connection refused|i\/o timeout|dial tcp|TLS handshake timeout/i;

/** What went wrong, in words for the ring's tooltip, from the errors rclone logged. */
export function failureMessage(errors: string[], exitCode: number | null): string {
  const all = errors.join('\n');
  if (NO_REMOTE.test(all)) {
    return `rclone has no "${RCLONE_REMOTE}" remote. Add it with the sync setup guide.`;
  }
  if (SIGN_IN_EXPIRED.test(all)) {
    return `The Google sign-in for rclone has expired. Run "rclone config reconnect ${RCLONE_REMOTE}:" in a terminal.`;
  }
  if (OFFLINE.test(all)) return 'Google Drive could not be reached. Check the internet connection.';
  const last = errors.at(-1)?.trim();
  if (last) return `rclone stopped: ${last}`;
  return `rclone stopped with exit code ${exitCode ?? 'unknown'}.`;
}

/** The guide's copy folder, which is the only StarNote folder rclone is known to fill. */
function guideCopyFolder(home: string): string {
  return join(home, COPY_FOLDER_NAME);
}

/**
 * Whether the ring can bring a notebook up to date: on Linux, outside Flatpak, with rclone
 * installed and the guide's copy folder followed.
 */
export async function forcedSyncAvailability(
  env: NodeJS.ProcessEnv,
  home: string,
  platform: NodeJS.Platform,
  starNoteFolder: string | null,
): Promise<ForcedSyncAvailability> {
  if (platform !== 'linux') {
    return { isAvailable: false, reason: 'Google Drive for desktop keeps this folder in sync.' };
  }
  if (await isInFlatpakSandbox(env)) {
    return { isAvailable: false, reason: 'The Flatpak build cannot run rclone.' };
  }
  if (!starNoteFolder) return { isAvailable: false, reason: 'No sync folder is open.' };
  if (starNoteFolder !== guideCopyFolder(home)) {
    return {
      isAvailable: false,
      reason: `Syncing on request works with the rclone copy in ${guideCopyFolder(home)}.`,
    };
  }
  if (!(await findRclone(env, home))) {
    return { isAvailable: false, reason: 'rclone was not found.' };
  }
  return { isAvailable: true };
}

const MICROSECONDS_PER_MS = 1_000;
const SYSTEMCTL_TIMEOUT_MS = 5_000;

/**
 * When the copy timer runs next, in ms since the epoch, from the JSON of `systemctl list-timers
 * -o json`; null when the timer is not listed or has no next run (it is stopped).
 */
export function parseNextTimerCopy(json: string): number | null {
  let timers: unknown;
  try {
    timers = JSON.parse(json);
  } catch {
    return null;
  }
  if (!Array.isArray(timers)) return null;
  const timer = timers.find((entry) => entry?.unit === `${COPY_UNIT}.timer`);
  const next: unknown = timer?.next;
  return typeof next === 'number' && next > 0 ? next / MICROSECONDS_PER_MS : null;
}

/**
 * When the copy timer runs next, asked of the user's systemd. Null when that is not known: not
 * Linux (the timer is Linux only), no timer, a stopped one, no systemd, or a systemd older than
 * `list-timers -o json` (v254). The tooltip then leaves the line out; none of these stop the ring
 * from working.
 */
export function nextTimerCopy(platform: NodeJS.Platform): Promise<number | null> {
  if (platform !== 'linux') return Promise.resolve(null);
  const args = ['--user', 'list-timers', '--all', '--output=json', `${COPY_UNIT}.timer`];
  return new Promise((resolve) => {
    execFile('systemctl', args, { timeout: SYSTEMCTL_TIMEOUT_MS }, (error, stdout) =>
      resolve(error ? null : parseNextTimerCopy(stdout)),
    );
  });
}

/** Where a notebook's folder is on Drive, as an rclone path. */
function remotePathOf(starNoteFolder: string, notebookFolder: string): string {
  const below = relative(starNoteFolder, notebookFolder).split(sep).join('/');
  return `${RCLONE_REMOTE}:${DRIVE_FOLDER}/${below}`;
}

interface CopyRequest {
  rclonePath: string;
  starNoteFolder: string;
  notebookFolder: string;
  onProgress: (progress: Omit<NotebookSyncProgress, 'notebookId'>) => void;
}

/** Runs of `rclone copy`, one per notebook folder at a time. */
export class NotebookCopies {
  private running = new Map<string, { child: ChildProcess; done: Promise<NotebookSyncResult> }>();

  /**
   * Copy what is new on Drive into a notebook's folder. A second request for the same folder
   * while one runs joins it. Rejects with a message for the user when rclone fails.
   */
  copy(request: CopyRequest): Promise<NotebookSyncResult> {
    const { starNoteFolder, notebookFolder } = request;
    if (!isInside(notebookFolder, starNoteFolder)) {
      return Promise.reject(new Error(`${notebookFolder} is not inside ${starNoteFolder}.`));
    }
    const current = this.running.get(notebookFolder);
    if (current) return current.done;
    const args = [
      'copy',
      remotePathOf(starNoteFolder, notebookFolder),
      notebookFolder,
      '--use-json-log',
      '--stats',
      STATS_INTERVAL,
      '--stats-log-level',
      'NOTICE',
      '--log-level',
      'NOTICE',
    ];
    const child = spawn(request.rclonePath, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    const done = collectRun(child, request.onProgress).finally(() =>
      this.running.delete(notebookFolder),
    );
    this.running.set(notebookFolder, { child, done });
    return done;
  }

  /** Stop every run, as the app quits. */
  stopAll(): void {
    for (const { child } of this.running.values()) child.kill();
  }
}

function collectRun(
  child: ChildProcess,
  onProgress: CopyRequest['onProgress'],
): Promise<NotebookSyncResult> {
  return new Promise((resolve, reject) => {
    const errors: string[] = [];
    let last: RcloneStats | null = null;
    let pending = '';
    const takeLine = (line: string) => {
      const entry = parseLogLine(line);
      if (!entry) {
        if (line.trim()) errors.push(line.trim());
        return;
      }
      if (entry.level === 'error' || entry.level === 'critical') errors.push(entry.msg);
      if (entry.stats) {
        last = entry.stats;
        onProgress(syncProgress(entry.stats));
      }
    };
    child.stderr!.setEncoding('utf8');
    child.stderr!.on('data', (chunk: string) => {
      const lines = (pending + chunk).split('\n');
      pending = lines.pop() ?? '';
      lines.forEach(takeLine);
    });
    child.on('error', (error) => reject(new Error(`rclone could not start: ${error.message}`)));
    child.on('close', (exitCode) => {
      takeLine(pending);
      const stats = last as RcloneStats | null;
      if (exitCode === 0) {
        resolve({ filesCopied: stats?.transfers ?? 0, bytesCopied: stats?.bytes ?? 0 });
      } else {
        reject(new Error(failureMessage(errors, exitCode)));
      }
    });
  });
}
