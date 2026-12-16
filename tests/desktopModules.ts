/** The compiled main-process modules, loaded the way Electron loads them (CommonJS). */
import { createRequire } from 'node:module';
import type * as Backups from '../desktop/backups.cts';
import type * as Brand from '../desktop/brand.cts';
import type * as CrashReport from '../desktop/crashReport.cts';
import type * as DriveSetup from '../desktop/driveSetup.cts';
import type * as Journal from '../desktop/journal.cts';
import type * as LinuxSetup from '../desktop/linuxSetup.cts';
import type * as Paths from '../desktop/paths.cts';
import type * as PdfArchive from '../desktop/pdfArchive.cts';
import type * as RcloneSync from '../desktop/rcloneSync.cts';
import type * as SyncFolder from '../desktop/syncFolder.cts';
import type * as Uuid7 from '../desktop/uuid7.cts';

const require = createRequire(import.meta.url);
const load = <T>(name: string): T => require(`../dist-desktop/${name}.cjs`) as T;

export const backups = load<typeof Backups>('backups');
export const brand = load<typeof Brand>('brand');
export const crashReport = load<typeof CrashReport>('crashReport');
export const driveSetup = load<typeof DriveSetup>('driveSetup');
export const journal = load<typeof Journal>('journal');
export const linuxSetup = load<typeof LinuxSetup>('linuxSetup');
export const paths = load<typeof Paths>('paths');
export const pdfArchive = load<typeof PdfArchive>('pdfArchive');
export const rcloneSync = load<typeof RcloneSync>('rcloneSync');
export const syncFolder = load<typeof SyncFolder>('syncFolder');
export const uuid7 = load<typeof Uuid7>('uuid7');
