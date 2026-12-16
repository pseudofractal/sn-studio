/**
 * What the desktop app's main process (`desktop/`) and the page exchange. Types only, so the
 * desktop build can share them without compiling the app; `api.ts` reaches the object at run time.
 *
 * Large files never cross as bytes: the main process hands out `app://studio/...` URLs that it
 * streams from disk, so it holds no copy of them.
 */

/** Where an open notebook came from. */
export type NotebookOrigin = { kind: 'file'; path: string } | { kind: 'sync'; notebookId: string };

/** A notebook in the sync folder, as the library lists it. */
export interface SyncNotebookSummary {
  id: string;
  /** Names of the PDFs it was made from (`resource/content/`), the best title the folder has. */
  pdfNames: string[];
  changeSetCount: number;
  /** When the newest change set was made (Unix ms), from its version-7 UUID. */
  lastChangeMs: number;
  /** The thumbnail StarNote uploads (`<notebookId>.png`), when there is one. */
  thumbnailUrl: string | null;
  /** The title of the newest backup of this notebook, when there is one. */
  backupTitle: string | null;
}

/** Records of a notebook's library entry, read from its newest backup. */
export interface BackupRecords {
  /** `note/pb/note_info`. */
  noteInfo: Uint8Array;
  /** `extra/pb/extra`, when the backup has one. */
  extra: Uint8Array | null;
}

export interface SyncLibraryListing {
  /** The folder the user chose. */
  folder: string;
  notebooks: SyncNotebookSummary[];
}

/** A file of a notebook's folder, by its path below that folder (`inc/2026-12/<id>.zip`, …). */
export interface SyncFile {
  path: string;
  /** Null when the file is gone, or when it is large and `url` is set instead. */
  data: Uint8Array | null;
  /** Where to fetch a large file, which is not sent over IPC. */
  url?: string;
}

/** Files that changed below a notebook's folder, sent shortly after the sync tool wrote them. */
export interface SyncFolderChange {
  notebookId: string;
  paths: string[];
}

/** Whether a notebook can be brought up to date with Drive on request, and why not. */
export type ForcedSyncAvailability = { isAvailable: true } | { isAvailable: false; reason: string };

/** How far a request to bring a notebook up to date has got. */
export interface NotebookSyncProgress {
  notebookId: string;
  /** `checking` while rclone compares files, `copying` once it found new ones. */
  phase: 'checking' | 'copying';
  /** From 0 to 1; null before rclone has listed anything. */
  fraction: number | null;
}

/** What a request to bring a notebook up to date copied. */
export interface NotebookSyncResult {
  filesCopied: number;
  bytesCopied: number;
}

/** The platforms the sync setup guide tells apart. */
export type SetupPlatform = 'windows' | 'macos' | 'linux' | 'other';

export interface DriveSetupStatus {
  platform: SetupPlatform;
  /** Whether Google Drive for desktop is installed; null on platforms it is not made for. */
  isDriveInstalled: boolean | null;
  /** What the Linux guide needs; null on other platforms. */
  linux: LinuxSetupStatus | null;
  /** The address of each page the guide links to, for copying the guide as text. */
  guideLinks: Record<GuideLink, string>;
}

/** The distribution families the Linux guide has commands for. */
export type LinuxDistro = 'arch' | 'ubuntu' | 'fedora' | 'nixos' | 'other';
/** How this app was installed, which decides what it can see of the system. */
export type LinuxPackaging = 'appimage' | 'flatpak' | 'other';

export interface LinuxSetupStatus {
  /** Found from `os-release`: `ID`, then `ID_LIKE`. */
  distro: LinuxDistro;
  /** The distribution's own name, for example "Arch Linux". */
  distroName: string;
  packaging: LinuxPackaging;
  flatpakId: string | null;
  /** Whether Nix is installed (`/nix/store` exists), on NixOS or beside another distribution. */
  hasNix: boolean;
  hasHomeManager: boolean;
  /** Whether systemd runs this computer, so a user timer can repeat the copy. */
  hasSystemd: boolean;
  /** rclone's path outside the Nix store; null when not found (always in a Flatpak). */
  rclonePath: string | null;
  /** The rclone remote the guide creates. */
  rcloneRemote: string;
  /** The folder in My Drive StarNote syncs to. */
  driveFolder: string;
  /** Where the copy goes: `~/StarNote`. */
  copyFolder: string;
  /** How often the timer copies new changes. */
  copyIntervalMinutes: number;
  /** Name of the systemd service and timer, without the suffix. */
  copyUnit: string;
  /** The unit files' text, with the rclone path found (or `/usr/bin/rclone`). */
  copyUnits: { service: string; timer: string };
  /** The rclone package and the timer as a home-manager module and as a NixOS module. */
  nixSnippets: { homeManager: string; nixos: string };
  /** `enabled` once systemd starts the timer; `added` when its files are there only. */
  copyTimer: 'missing' | 'added' | 'enabled' | 'different';
}

/** Pages the sync setup guide links to; the main process holds their addresses. */
export type GuideLink =
  | 'driveDownload'
  | 'driveHelp'
  | 'driveMacHelp'
  | 'driveOffline'
  | 'driveStreamMirror'
  | 'myDrive'
  | 'googleCloudDriveApi'
  | 'googleCloudPersonal'
  | 'googleCloudBranding'
  | 'googleCloudAudience'
  | 'googleCloudClients'
  | 'rcloneClientId'
  | 'rcloneInstall'
  | 'insync';

export type DiagnosticLogLevel = 'info' | 'warn' | 'error';

/** One line written to the desktop app's local diagnostic log. */
export interface DiagnosticLogEntry {
  level: DiagnosticLogLevel;
  scope: string;
  message: string;
  stack?: string;
}

/** Where a diagnostic report came from; shown in report.txt and the mail subject. */
export type DiagnosticReportKind = 'manual' | 'main' | 'renderer' | 'child';

/** A folder chosen in the settings; the StarNote folder follows from the sync folder instead. */
export type ChoosableFolder = 'save' | 'export';

export interface AppSettings {
  /** The folder chosen as the StarNote sync folder, or null. */
  syncFolder: string | null;
  /** The folder holding `sync/`, found below `syncFolder`; null without a sync folder. */
  starNoteFolder: string | null;
  /** Where edits and saved copies go: the chosen folder, or the default. */
  saveFolder: string;
  /** Whether `saveFolder` is the default (`<StarNote>/SN Studio`, else `Documents/SN Studio`). */
  isSaveFolderDefault: boolean;
  /** Whether `saveFolder` is inside the StarNote folder, which a Drive sync tool keeps up to date. */
  isSaveFolderInsideStarNote: boolean;
  /** Where exports and PDFs are offered to go first: the chosen folder, or Documents. */
  exportFolder: string;
  isExportFolderDefault: boolean;
  /** Whether notebooks opened are listed on the start page. */
  remembersRecent: boolean;
}

/** A `.note` file on disk, readable from `url`. */
export interface LocalFile {
  path: string;
  name: string;
  url: string;
}

/** A notebook on the start page's recent shelf. */
export interface RecentNotebook {
  /** The notebook's UUID, or the file path if it has none. */
  id: string;
  origin: NotebookOrigin;
  title: string;
  pageCount: number;
  /** Unix ms. */
  openedAt: number;
  /** The page shown last, so the notebook reopens there; absent before it was first kept. */
  lastPage?: RecentPage;
  /** A picture of the page shown last (of the first page before `lastPage` was kept). */
  coverUrl: string | null;
  /** For `file` origins: whether the file is gone. */
  isMissing: boolean;
}

/** Where a notebook was left: its page's UUID, and that page's number (from 1) then. */
export interface RecentPage {
  uuid: string;
  number: number;
}

/** What a saved file is, for the save dialog's filter. */
export interface SaveKind {
  extension: string;
  description: string;
}

export interface UserFontFile {
  fileName: string;
  bytes: Uint8Array;
  addedAt: number;
}

/** The newest backup of one notebook in a StarNote folder, for exporting as PDF. */
export interface ArchiveBackup {
  /** What `readArchiveNote` asks for it by. */
  id: string;
  notebookId: string;
  /** From the backup's name without its date stamp, or the notebook's name in a library backup. */
  title: string;
  /** The backup file it is in. */
  path: string;
  /** When the backup was made, Unix ms. */
  madeMs: number;
}

export interface ArchiveSource {
  folder: string;
  backups: ArchiveBackup[];
}

export interface ArchiveTarget {
  folder: string;
  /** Inside the StarNote folder, where a sync tool would upload the PDFs. */
  isInsideSource: boolean;
}

export interface DesktopApi {
  settings(): Promise<AppSettings>;
  /** Ask for one of the folders; null when the dialog was cancelled. */
  chooseFolder(folder: ChoosableFolder): Promise<AppSettings | null>;
  /** Go back to the folder's default. */
  resetFolder(folder: ChoosableFolder): Promise<AppSettings>;
  setRemembersRecent(remembers: boolean): Promise<AppSettings>;
  /** Show a folder in the system's file manager. */
  showFolder(path: string): Promise<void>;
  /** Add an entry to the desktop app's local diagnostic log (the window's error reports). */
  logEvent(entry: DiagnosticLogEntry): void;
  /** Tell the main process which local `.note` file is on screen, for crash-report attachment. */
  setActiveNotebook(path: string | null): void;
  /** Ask for a diagnostic report; offers to email the log and optionally copy a notebook. */
  reportProblem(): Promise<void>;
  /** Zoom the whole window to `scale` (1 = 100%); the page zoom in the reading toolbar is separate. */
  setUiScale(scale: number): Promise<void>;

  /** Ask for the sync folder; null when the dialog was cancelled. Throws when it is not one. */
  chooseSyncFolder(): Promise<SyncLibraryListing | null>;
  /** Follow a StarNote folder that `findStarNoteFolders` found, as if chosen in the dialog. */
  useFoundSyncFolder(folder: string): Promise<SyncLibraryListing>;
  /** The platform and whether Google Drive for desktop is installed. */
  driveSetupStatus(): Promise<DriveSetupStatus>;
  /** StarNote folders that have synced, in the places Google Drive for desktop keeps My Drive. */
  findStarNoteFolders(): Promise<string[]>;
  /** Write the Linux copy timer's unit files to the user's systemd folder; the new status. */
  addCopyTimer(): Promise<DriveSetupStatus>;
  /** Open one of the setup guide's pages in the system's browser. */
  openGuideLink(link: GuideLink): Promise<void>;
  /** The folder chosen last time, listed again; null when none was chosen. Throws when it cannot be opened. */
  restoreSyncFolder(): Promise<SyncLibraryListing | null>;
  listSyncFolder(): Promise<SyncLibraryListing | null>;
  /** Every file of a notebook's folder: change sets, templates and resources. */
  readNotebook(notebookId: string): Promise<SyncFile[]>;
  readNotebookFiles(notebookId: string, paths: string[]): Promise<SyncFile[]>;
  /** Cover pictures by file name, from the account's shared `userData/coverRes/` folder. */
  readCovers(names: string[]): Promise<SyncFile[]>;
  /**
   * The library records of a notebook's newest backup in the StarNote folder or the save folder,
   * or null when there is none.
   */
  backupRecords(notebookId: string): Promise<BackupRecords | null>;
  /** Each backed-up notebook's `note/pb/note_info`, by notebook ID, from its newest backup. */
  libraryRecords(): Promise<Record<string, Uint8Array>>;
  /** Whether `syncNotebook` can run for the followed folder. */
  forcedSyncAvailability(): Promise<ForcedSyncAvailability>;
  /**
   * Copy what is new on Drive into a notebook's folder with rclone; the folder watcher then
   * reports the new files. Throws with a message for the user when rclone fails.
   */
  syncNotebook(notebookId: string): Promise<NotebookSyncResult>;
  /**
   * When the Linux copy timer runs next, in ms since the epoch; null when that is not known (no
   * timer, a stopped one, or no systemd to ask).
   */
  nextTimerCopy(): Promise<number | null>;
  /** Called as `syncNotebook` runs; returns a function that stops listening. */
  onNotebookSyncProgress(listener: (progress: NotebookSyncProgress) => void): () => void;

  /** Ask for a StarNote folder and list its backups; null when the dialog was cancelled. */
  chooseArchiveSource(): Promise<ArchiveSource | null>;
  /** A listed backup as a `.note` file. */
  readArchiveNote(id: string): Promise<Uint8Array>;
  /** Ask where the PDFs go; null when cancelled. Needs a source chosen first. */
  chooseArchiveTarget(): Promise<ArchiveTarget | null>;
  /** Write a PDF below the chosen target, replacing one of that name; returns its path. */
  writeArchivePdf(relativePath: string, bytes: Uint8Array): Promise<string>;
  /** Show the chosen target in the system's file manager. */
  showArchiveTarget(): Promise<void>;
  /** Called after files change; returns a function that stops listening. */
  onSyncFolderChange(listener: (change: SyncFolderChange) => void): () => void;

  /** Ask for `.note` files to open; empty when the dialog was cancelled. */
  chooseNotes(): Promise<LocalFile[]>;
  /** A `.note` file dropped on the window, made readable. Null for files that are not notes. */
  droppedNote(file: File): Promise<LocalFile | null>;
  /** A `.note` file by path (from the recent shelf). Null when it is gone. */
  noteFile(path: string): Promise<LocalFile | null>;
  /** Ask where to save, then write `bytes` there. Returns the path, or null when cancelled. */
  saveAs(suggestedName: string, kind: SaveKind, bytes: Uint8Array): Promise<string | null>;

  /** Write `bytes` to a temporary file named `fileName` and open it in its default app. */
  openWithSystem(fileName: string, bytes: Uint8Array): Promise<void>;

  recentNotebooks(): Promise<RecentNotebook[]>;
  /** Put a notebook at the front of the shelf; `cover` is a PNG of the page it was left on. */
  rememberNotebook(
    notebook: Omit<RecentNotebook, 'coverUrl' | 'isMissing'>,
    cover: Uint8Array | null,
  ): Promise<RecentNotebook[]>;
  forgetNotebook(id: string): Promise<RecentNotebook[]>;
  forgetAllNotebooks(): Promise<RecentNotebook[]>;

  userFonts(): Promise<UserFontFile[]>;
  addUserFont(fileName: string, bytes: Uint8Array): Promise<void>;
  removeUserFont(fileName: string): Promise<void>;

  /** A notebook's edit journal: its entries' JSON, oldest first. */
  readJournal(notebookKey: string): Promise<string[]>;
  /** Add an entry; `entryId` is a version-7 UUID, so file names sort by time. */
  appendJournal(notebookKey: string, entryId: string, json: string): Promise<void>;
  /** Write a whole `.note` into the save folder as `<title>_<yyyy-mm-dd_hh_mm_ss>.note`. */
  saveNoteCopy(title: string, bytes: Uint8Array): Promise<string>;
  /**
   * Called with `.note` files the system asked SN Studio to open (from the file manager, or by
   * launching it again with files), including any asked for before the page was ready.
   */
  onOpenRequest(listener: (files: LocalFile[]) => void): void;
  /**
   * Called when the window is about to close; the window closes once `flush` has finished, so
   * edits still waiting are written first.
   */
  onBeforeClose(flush: () => Promise<void>): void;
}
