/**
 * Finding Google Drive for desktop and the StarNote folder it keeps, for the sync setup guide.
 *
 * Drive for desktop puts My Drive in different places by platform and mode, and names it in the
 * system's language ("My Drive", "Meine Ablage", …), so the search looks one level below each
 * place Drive uses for a `StarNote` folder holding `sync/`:
 *
 * - Windows, streaming: a drive letter (G: by default), `G:\My Drive\StarNote`.
 * - Windows, mirroring: a folder chosen when switching, `C:\Users\<you>\My Drive` by default.
 * - macOS 12.1 and later: `~/Library/CloudStorage/GoogleDrive-<account>/My Drive/StarNote`.
 * - Older macOS builds: `~/Google Drive/My Drive/StarNote`.
 * - Linux: the setup guide's rclone copy, `~/StarNote`, or Insync's `~/Insync/<account>/…`.
 */
import { readdir, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { hasSyncedNotebooks } from './syncFolder.cjs';
import type { GuideLink, SetupPlatform } from '../src/lib/desktop/types';

export const STAR_NOTE_FOLDER_NAME = 'StarNote';
/** Present in a StarNote folder once the tablet has synced. */
const SYNC_FOLDER_NAME = 'sync';
const WINDOWS_DRIVE_LETTERS = 'CDEFGHIJKLMNOPQRSTUVWXYZ';

export function setupPlatform(platform: NodeJS.Platform): SetupPlatform {
  if (platform === 'win32') return 'windows';
  if (platform === 'darwin') return 'macos';
  if (platform === 'linux') return 'linux';
  return 'other';
}

async function isFolder(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
}

async function subfolders(folder: string): Promise<string[]> {
  try {
    const entries = await readdir(folder, { withFileTypes: true });
    return entries.filter((entry) => entry.isDirectory()).map((entry) => join(folder, entry.name));
  } catch {
    return [];
  }
}

/** Where Drive for desktop may keep My Drive, as folders whose subfolders are searched. */
export async function driveRoots(
  platform: SetupPlatform,
  home: string,
  env: NodeJS.ProcessEnv,
): Promise<string[]> {
  if (platform === 'windows') {
    const driveLetters = [...WINDOWS_DRIVE_LETTERS].map((letter) => `${letter}:\\`);
    return [...driveLetters, env.USERPROFILE ?? home];
  }
  if (platform === 'macos') {
    const cloudStorage = await subfolders(join(home, 'Library', 'CloudStorage'));
    const googleDrives = cloudStorage.filter((folder) =>
      basename(folder).startsWith('GoogleDrive'),
    );
    return [...googleDrives, join(home, 'Google Drive'), home];
  }
  if (platform === 'linux') {
    // The guide's rclone copy is ~/StarNote; Insync keeps ~/Insync/<account>/<My Drive>/StarNote.
    return [home, ...(await subfolders(join(home, 'Insync')))];
  }
  return [];
}

/**
 * Every StarNote folder with a synced notebook, directly in a root or one level below it: the
 * folders that following would accept, so one still being copied for the first time is left out.
 */
export async function findStarNoteFolders(roots: string[]): Promise<string[]> {
  const found = new Set<string>();
  for (const root of roots) {
    if (!(await isFolder(root))) continue;
    for (const parent of [root, ...(await subfolders(root))]) {
      const candidate = join(parent, STAR_NOTE_FOLDER_NAME);
      const hasSyncFolder = await isFolder(join(candidate, SYNC_FOLDER_NAME));
      if (hasSyncFolder && (await hasSyncedNotebooks(candidate))) found.add(candidate);
    }
  }
  return [...found];
}

/** Whether Drive for desktop is installed where its installer puts it; null where it has none. */
export async function isDriveInstalled(
  platform: SetupPlatform,
  env: NodeJS.ProcessEnv,
): Promise<boolean | null> {
  if (platform === 'windows') {
    const programFiles = env.ProgramFiles ?? 'C:\\Program Files';
    return isFolder(join(programFiles, 'Google', 'Drive File Stream'));
  }
  if (platform === 'macos') return isFolder('/Applications/Google Drive.app');
  return null;
}

/** The pages the setup guide links to, opened in the system's browser, never in the app. */
export const GUIDE_LINKS = {
  driveDownload: 'https://www.google.com/drive/download/',
  driveHelp: 'https://support.google.com/drive/answer/10838124',
  driveMacHelp: 'https://support.google.com/drive/answer/12178485',
  driveOffline: 'https://support.google.com/drive/answer/2375012',
  driveStreamMirror: 'https://support.google.com/drive/answer/13401938',
  myDrive: 'https://drive.google.com/drive/my-drive',
  googleCloudDriveApi: 'https://console.cloud.google.com/apis/library/drive.googleapis.com',
  googleCloudPersonal: 'https://console.cloud.google.com/auth/overview/personal',
  googleCloudBranding: 'https://console.cloud.google.com/auth/branding',
  googleCloudAudience: 'https://console.cloud.google.com/auth/audience',
  googleCloudClients: 'https://console.cloud.google.com/auth/clients',
  rcloneClientId: 'https://rclone.org/drive/#making-your-own-client-id',
  rcloneInstall: 'https://rclone.org/install/',
  insync: 'https://www.insynchq.com/downloads',
} as const satisfies Record<GuideLink, string>;

export function isGuideLink(value: unknown): value is GuideLink {
  return typeof value === 'string' && Object.hasOwn(GUIDE_LINKS, value);
}
