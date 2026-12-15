/**
 * Syncing one notebook with Drive on request: reading rclone's JSON log, the messages for its
 * failures, and a run of a stand-in rclone that prints what the real one does.
 */
import { chmod, mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { clockTime, durationText, syncLabel } from '../src/lib/desktop/notebookSync.svelte';
import { rcloneSync } from './desktopModules';

const NOTEBOOK = '4669f074-bfa1-4cda-9668-62471dda00bb';

function stats(overrides: Partial<Record<string, number>> = {}) {
  return {
    bytes: 0,
    totalBytes: 0,
    checks: 0,
    totalChecks: 0,
    transfers: 0,
    totalTransfers: 0,
    errors: 0,
    ...overrides,
  };
}

describe('reading rclone progress', () => {
  it('reads stats lines and skips lines that are not JSON', () => {
    const line = JSON.stringify({ level: 'notice', msg: 'x', stats: stats({ checks: 3 }) });
    expect(rcloneSync.parseLogLine(line)?.stats?.checks).toBe(3);
    expect(rcloneSync.parseLogLine('2026/12/12 rclone: plain text')).toBeNull();
    expect(rcloneSync.parseLogLine('[1, 2]')).toBeNull();
  });

  it('is checking until rclone finds files to copy, then counts bytes', () => {
    expect(rcloneSync.syncProgress(stats())).toEqual({ phase: 'checking', fraction: null });
    expect(rcloneSync.syncProgress(stats({ checks: 1, totalChecks: 4 }))).toEqual({
      phase: 'checking',
      fraction: 0.25,
    });
    expect(
      rcloneSync.syncProgress(stats({ totalTransfers: 2, bytes: 300, totalBytes: 1200 })),
    ).toEqual({ phase: 'copying', fraction: 0.25 });
  });

  it('counts files while the sizes are not known yet', () => {
    expect(rcloneSync.syncProgress(stats({ transfers: 1, totalTransfers: 4 }))).toEqual({
      phase: 'copying',
      fraction: 0.25,
    });
  });
});

describe('rclone failures', () => {
  it('names the missing remote', () => {
    const message = rcloneSync.failureMessage(
      [
        'Failed to create file system for "starnote:StarNote": didn\'t find section in config file ("starnote")',
      ],
      1,
    );
    expect(message).toContain('no "starnote" remote');
  });

  it('says how to sign in again when the token has expired', () => {
    const message = rcloneSync.failureMessage(
      ["couldn't fetch token: invalid_grant: maybe token was revoked"],
      1,
    );
    expect(message).toContain('rclone config reconnect starnote:');
  });

  it('says when Google cannot be reached', () => {
    const message = rcloneSync.failureMessage(
      ['dial tcp: lookup www.googleapis.com: no such host'],
      1,
    );
    expect(message).toContain('could not be reached');
  });

  it('passes on any other error, or the exit code without one', () => {
    expect(rcloneSync.failureMessage(['first', 'quota exceeded'], 1)).toBe(
      'rclone stopped: quota exceeded',
    );
    expect(rcloneSync.failureMessage([], 3)).toBe('rclone stopped with exit code 3.');
  });
});

describe('when syncing on request is offered', () => {
  const home = '/home/me';
  const env = { PATH: '' };

  it('needs Linux and the guide copy folder', async () => {
    const onMac = await rcloneSync.forcedSyncAvailability(env, home, 'darwin', `${home}/StarNote`);
    expect(onMac.isAvailable).toBe(false);
    const elsewhere = await rcloneSync.forcedSyncAvailability(env, home, 'linux', '/mnt/Drive');
    expect(elsewhere).toMatchObject({ isAvailable: false, reason: expect.stringContaining(home) });
    const none = await rcloneSync.forcedSyncAvailability(env, home, 'linux', null);
    expect(none.isAvailable).toBe(false);
  });
});

describe('the copy timer', () => {
  const unit = 'sn-studio-starnote-copy.timer';

  it('reads the next run from systemctl list-timers', () => {
    const json = JSON.stringify([
      { next: 1797084430792053, last: 1797084310789948, unit, activates: 'x.service' },
    ]);
    expect(rcloneSync.parseNextTimerCopy(json)).toBe(1797084430792.053);
  });

  it('knows no next run for a missing or stopped timer, or output it cannot read', () => {
    expect(rcloneSync.parseNextTimerCopy('[]')).toBeNull();
    expect(rcloneSync.parseNextTimerCopy(JSON.stringify([{ next: 0, unit }]))).toBeNull();
    expect(
      rcloneSync.parseNextTimerCopy(JSON.stringify([{ next: 5, unit: 'other.timer' }])),
    ).toBeNull();
    expect(rcloneSync.parseNextTimerCopy('0 timers listed.')).toBeNull();
  });
});

describe('asking for the next copy', () => {
  it('does not ask off Linux, where there is no copy timer', async () => {
    expect(await rcloneSync.nextTimerCopy('darwin')).toBeNull();
    expect(await rcloneSync.nextTimerCopy('win32')).toBeNull();
  });
});

describe('a sync run', () => {
  const folders: string[] = [];
  afterEach(async () => {
    await Promise.all(folders.splice(0).map((folder) => rm(folder, { recursive: true })));
  });

  /** A stand-in rclone that logs its arguments, prints `lines` to stderr and exits with `code`. */
  async function fakeRclone(lines: object[], code: number) {
    const folder = await mkdtemp(join(tmpdir(), 'sn-rclone-'));
    folders.push(folder);
    const log = lines.map((line) => JSON.stringify(line)).join('\n');
    const script = join(folder, 'rclone');
    await writeFile(join(folder, 'log.jsonl'), `${log}\nnot json\n`);
    await writeFile(
      script,
      `#!/bin/sh\nprintf '%s\\n' "$@" > "${folder}/args"\ncat "${folder}/log.jsonl" >&2\nexit ${code}\n`,
    );
    await chmod(script, 0o755);
    const starNoteFolder = join(folder, 'StarNote');
    const notebookFolder = join(starNoteFolder, 'sync', 'v1', 'account', 'document', NOTEBOOK);
    await mkdir(notebookFolder, { recursive: true });
    return { folder, script, starNoteFolder, notebookFolder };
  }

  it('copies the notebook folder from Drive and reports progress', async () => {
    const final = stats({ transfers: 2, totalTransfers: 2, bytes: 900, totalBytes: 900 });
    const fake = await fakeRclone(
      [
        { level: 'notice', msg: '', stats: stats({ checks: 1, totalChecks: 2 }) },
        {
          level: 'notice',
          msg: '',
          stats: stats({ totalTransfers: 2, bytes: 300, totalBytes: 900 }),
        },
        { level: 'notice', msg: '', stats: final },
      ],
      0,
    );
    const progress: unknown[] = [];
    const copies = new rcloneSync.NotebookCopies();
    const result = await copies.copy({
      rclonePath: fake.script,
      starNoteFolder: fake.starNoteFolder,
      notebookFolder: fake.notebookFolder,
      onProgress: (step) => progress.push(step),
    });
    expect(result).toEqual({ filesCopied: 2, bytesCopied: 900 });
    expect(progress).toEqual([
      { phase: 'checking', fraction: 0.5 },
      { phase: 'copying', fraction: 1 / 3 },
      { phase: 'copying', fraction: 1 },
    ]);
    const args = (await readFile(join(fake.folder, 'args'), 'utf8')).trim().split('\n');
    expect(args.slice(0, 3)).toEqual([
      'copy',
      `starnote:StarNote/sync/v1/account/document/${NOTEBOOK}`,
      fake.notebookFolder,
    ]);
  });

  it('rejects with the reason rclone gave', async () => {
    const fake = await fakeRclone(
      [{ level: 'critical', msg: 'dial tcp: lookup www.googleapis.com: no such host' }],
      1,
    );
    const copies = new rcloneSync.NotebookCopies();
    const run = copies.copy({
      rclonePath: fake.script,
      starNoteFolder: fake.starNoteFolder,
      notebookFolder: fake.notebookFolder,
      onProgress: () => {},
    });
    await expect(run).rejects.toThrow('could not be reached');
  });

  it('refuses a folder outside the StarNote folder', async () => {
    const fake = await fakeRclone([], 0);
    const copies = new rcloneSync.NotebookCopies();
    const run = copies.copy({
      rclonePath: fake.script,
      starNoteFolder: fake.starNoteFolder,
      notebookFolder: fake.folder,
      onProgress: () => {},
    });
    await expect(run).rejects.toThrow('is not inside');
  });
});

describe('the ring tooltip', () => {
  const now = new Date(2026, 11, 12, 20, 45);
  const at = new Date(2026, 11, 12, 20, 31);

  it('says when the notebook synced and what it brought in', () => {
    const label = syncLabel(
      {
        state: { kind: 'synced', at, filesCopied: 3 },
        lastSyncedAt: at,
        lastArrivalAt: at,
      },
      now,
    );
    expect(label).toContain(`Synced at ${clockTime(at, now)}; brought in 3 new files.`);
    expect(label).toContain('Click to check again.');
    expect(label).not.toContain('Newest change');
  });

  it('keeps the last good sync and a later arrival when a sync fails', () => {
    const failedAt = new Date(2026, 11, 12, 20, 44);
    const arrival = new Date(2026, 11, 12, 20, 40);
    const label = syncLabel(
      {
        state: { kind: 'failed', at: failedAt, message: 'Google Drive could not be reached.' },
        lastSyncedAt: at,
        lastArrivalAt: arrival,
      },
      now,
    );
    expect(label.split('\n')).toEqual([
      `Sync failed at ${clockTime(failedAt, now)}: Google Drive could not be reached.`,
      `Last synced at ${clockTime(at, now)}.`,
      `Newest change arrived at ${clockTime(arrival, now)}.`,
      'Click to try again.',
    ]);
  });

  it('counts down to the next automatic copy', () => {
    const record = {
      state: { kind: 'synced' as const, at, filesCopied: 0 },
      lastSyncedAt: at,
      lastArrivalAt: null,
    };
    const next = new Date(now.getTime() + 101_000);
    const lines = syncLabel(record, now, next).split('\n');
    expect(lines.at(-2)).toBe(`Next automatic copy in 1 min 41 s, at ${clockTime(next, now)}.`);
    expect(lines.at(-1)).toBe('Click to check again.');
    expect(syncLabel(record, now, new Date(now.getTime() - 1))).toContain('due now');
    expect(syncLabel(record, now, null)).not.toContain('automatic copy');
  });

  it('describes a notebook not synced yet', () => {
    expect(syncLabel(undefined, now).split('\n')).toEqual([
      'Not synced with Google Drive yet.',
      'Click to sync.',
    ]);
  });

  it('writes short countdowns', () => {
    expect(durationText(42_400)).toBe('42 s');
    expect(durationText(101_000)).toBe('1 min 41 s');
    expect(durationText(7_500_000)).toBe('2 h 5 min');
    expect(durationText(-5)).toBe('0 s');
  });

  it('adds the day to times before today', () => {
    expect(clockTime(new Date(2026, 11, 10, 9, 5), now)).not.toBe(
      clockTime(new Date(2026, 11, 12, 9, 5), now),
    );
  });
});
