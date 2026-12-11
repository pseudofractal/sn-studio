/**
 * The desktop app's settings, kept as JSON in Electron's `userData` folder.
 */
import { app } from 'electron';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { AppSettings, ChoosableFolder } from '../src/lib/desktop/types';
import { APP_NAME } from './brand.cjs';
import { writeWhole } from './library.cjs';
import { isInside } from './paths.cjs';

const SETTINGS_FILE = 'settings.json';
/** The folder made for this app's files, inside the StarNote folder when there is one. */
export const SAVE_FOLDER_NAME = APP_NAME;

export interface StoredSettings {
  syncFolder?: string;
  saveFolder?: string;
  exportFolder?: string;
  remembersRecent?: boolean;
}

/** The stored setting holding each folder the user can choose. */
export const FOLDER_SETTINGS = {
  save: 'saveFolder',
  export: 'exportFolder',
} as const satisfies Record<ChoosableFolder, keyof StoredSettings>;

export function isChoosableFolder(value: unknown): value is ChoosableFolder {
  return typeof value === 'string' && Object.hasOwn(FOLDER_SETTINGS, value);
}

const settingsPath = () => join(app.getPath('userData'), SETTINGS_FILE);

export async function readStoredSettings(): Promise<StoredSettings> {
  try {
    return JSON.parse(await readFile(settingsPath(), 'utf8')) as StoredSettings;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {};
    throw error;
  }
}

/** Updates still being written; each waits for the one before, so none is lost. */
let pendingUpdate: Promise<unknown> = Promise.resolve();

/** Write the settings with `changes` applied; written to a new file first, so never half. */
export function updateStoredSettings(changes: StoredSettings): Promise<StoredSettings> {
  const update = pendingUpdate.then(async () => {
    const settings = { ...(await readStoredSettings()), ...changes };
    await mkdir(app.getPath('userData'), { recursive: true });
    await writeWhole(settingsPath(), JSON.stringify(settings, null, 2));
    return settings;
  });
  // A failed update is reported to its caller; the next one still runs.
  pendingUpdate = update.catch(() => undefined);
  return update;
}

/** The settings as the page sees them, with the default folders filled in. */
export function appSettings(stored: StoredSettings, starNoteFolder: string | null): AppSettings {
  const defaultSaveFolder = join(starNoteFolder ?? app.getPath('documents'), SAVE_FOLDER_NAME);
  const saveFolder = stored.saveFolder ?? defaultSaveFolder;
  return {
    syncFolder: stored.syncFolder ?? null,
    starNoteFolder,
    saveFolder,
    isSaveFolderInsideStarNote: starNoteFolder !== null && isInside(saveFolder, starNoteFolder),
    isSaveFolderDefault: stored.saveFolder === undefined,
    exportFolder: stored.exportFolder ?? app.getPath('documents'),
    isExportFolderDefault: stored.exportFolder === undefined,
    remembersRecent: stored.remembersRecent ?? true,
  };
}
