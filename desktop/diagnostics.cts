/**
 * Local diagnostic log and crash reports for the desktop main process. Logs stay in the user data
 * folder. Reports are only written and a GitHub issue page opened in the user's browser when they
 * choose to report; nothing is sent automatically and the app makes no network requests.
 */
import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { basename, join } from 'node:path';
import { homedir, hostname, release, userInfo } from 'node:os';
import { APP_NAME } from './brand.cjs';
import {
  anonymizeText,
  buildIssueUrl,
  buildReportText,
  cleanText,
  formatLogEntry,
  ISSUES_URL,
  reportFolderName,
  type AnonymizeContext,
  type ReportDetails,
} from './crashReport.cjs';
import type {
  DiagnosticLogEntry,
  DiagnosticLogLevel,
  DiagnosticReportKind,
} from '../src/lib/desktop/types';

const LOG_FILE_NAME = 'sn-studio.log';
const MAX_LOG_BYTES = 1_000_000;
const LOG_BACKUPS = 3;
const MAX_LOG_IN_REPORT_BYTES = 512 * 1024;
const MAX_DIALOG_DETAIL_CHARS = 600;
const LOG_LEVELS: readonly DiagnosticLogLevel[] = ['info', 'warn', 'error'];
const NOTE_FILE = /\.note$/i;
const ANONYMIZE_LABEL = 'Anonymize log (hide home folder, user and PC name)';

let logFile: string | null = null;
let activeNotebookPath: string | null = null;
let isHandlingCrash = false;

/** Set the log folder and make sure it exists. Call after `app.setPath('userData', ...)`. */
export function setupDiagnostics(folder: string): void {
  logFile = join(folder, LOG_FILE_NAME);
  try {
    mkdirSync(folder, { recursive: true });
    rotateLogIfNeeded();
  } catch {
    // Logging is best effort and must never stop the app from opening.
  }
}

function rotateLogIfNeeded(): void {
  if (!logFile || !existsSync(logFile)) return;
  let size: number;
  try {
    size = statSync(logFile).size;
  } catch {
    return;
  }
  if (size < MAX_LOG_BYTES) return;
  try {
    rmSync(`${logFile}.${LOG_BACKUPS}`, { force: true });
    for (let index = LOG_BACKUPS - 1; index >= 1; index--) {
      const from = `${logFile}.${index}`;
      if (existsSync(from)) renameSync(from, `${logFile}.${index + 1}`);
    }
    renameSync(logFile, `${logFile}.1`);
  } catch {
    // A rotation failure leaves the old file; the next entry still tries to append.
  }
}

export function writeLog(entry: DiagnosticLogEntry): void {
  if (!logFile) return;
  try {
    rotateLogIfNeeded();
    appendFileSync(logFile, `${formatLogEntry(entry)}\n`, 'utf8');
  } catch {
    // Logging is best effort.
  }
}

function log(level: DiagnosticLogLevel, scope: string, message: string, stack?: string): void {
  writeLog({ level, scope, message, stack });
}

export function logStartup(): void {
  log(
    'info',
    'app',
    `${APP_NAME} ${app.getVersion()} started on ${process.platform} ${process.arch} (Electron ${process.versions.electron}, Chrome ${process.versions.chrome})`,
  );
}

function logFromRenderer(input: unknown): void {
  if (!input || typeof input !== 'object') return;
  const candidate = input as Partial<DiagnosticLogEntry>;
  if (typeof candidate.message !== 'string') return;
  const level = LOG_LEVELS.includes(candidate.level as DiagnosticLogLevel)
    ? (candidate.level as DiagnosticLogLevel)
    : 'error';
  const scope =
    typeof candidate.scope === 'string' && candidate.scope.trim()
      ? candidate.scope.trim()
      : 'renderer';
  log(
    level,
    scope.startsWith('renderer') ? scope : `renderer:${scope}`,
    cleanText(candidate.message, 4_000),
    typeof candidate.stack === 'string' ? cleanText(candidate.stack, 12_000) : undefined,
  );
}

function setActiveNotebook(path: unknown): void {
  const next =
    typeof path === 'string' && NOTE_FILE.test(path) && path.length <= 4_096 ? path : null;
  if (next === activeNotebookPath) return;
  activeNotebookPath = next;
  log('info', 'app', next ? `Active notebook: ${basename(next)}` : 'No local notebook on screen');
}

/** The local `.note` file on screen when it still exists on disk. */
function usableActiveNotebook(): string | null {
  if (!activeNotebookPath) return null;
  try {
    return statSync(activeNotebookPath).isFile() ? activeNotebookPath : null;
  } catch {
    return null;
  }
}

function readLogForReport(): string {
  if (!logFile || !existsSync(logFile)) return '';
  try {
    const bytes = readFileSync(logFile);
    const start = Math.max(0, bytes.length - MAX_LOG_IN_REPORT_BYTES);
    return bytes.subarray(start).toString('utf8');
  } catch {
    return '';
  }
}

function reportsParent(): string {
  try {
    return join(app.getPath('downloads'), 'SN Studio reports');
  } catch {
    return join(app.getPath('userData'), 'reports');
  }
}

function createReportFolder(): string {
  const parent = reportsParent();
  mkdirSync(parent, { recursive: true });
  const base = reportFolderName();
  for (let attempt = 1; attempt < 100; attempt++) {
    const folder = join(parent, attempt === 1 ? base : `${base} (${attempt})`);
    try {
      mkdirSync(folder);
      return folder;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    }
  }
  throw new Error('Could not find a free name for the report folder.');
}

export interface SavedReport {
  folder: string;
  reportPath: string;
  details: ReportDetails;
}

function reportDetails(
  kind: DiagnosticReportKind,
  summary: string,
  detail: string,
  stack: string | undefined,
  anonymised: boolean,
): ReportDetails {
  return {
    appName: APP_NAME,
    appVersion: app.getVersion(),
    generatedAt: new Date(),
    platform: process.platform,
    arch: process.arch,
    osRelease: release(),
    electron: process.versions.electron ?? '',
    chrome: process.versions.chrome ?? '',
    kind,
    summary,
    detail,
    stack,
    activeNotePath: usableActiveNotebook(),
    anonymised,
    log: readLogForReport(),
  };
}

function anonymizeContext(): AnonymizeContext {
  let username: string | null;
  try {
    username = userInfo().username;
  } catch {
    username = null;
  }
  return {
    home: homedir(),
    username,
    hostname: hostname(),
    activeNotebookPath: usableActiveNotebook(),
  };
}

function anonymizeDetails(details: ReportDetails, context: AnonymizeContext): ReportDetails {
  return {
    ...details,
    summary: anonymizeText(details.summary, context),
    detail: anonymizeText(details.detail, context),
    stack: details.stack ? anonymizeText(details.stack, context) : undefined,
    activeNotePath: details.activeNotePath ? anonymizeText(details.activeNotePath, context) : null,
    log: anonymizeText(details.log, context),
    anonymised: true,
  };
}

function saveReport(
  kind: DiagnosticReportKind,
  summary: string,
  detail: string,
  stack: string | undefined,
  anonymise: boolean,
): SavedReport {
  const folder = createReportFolder();
  let details = reportDetails(kind, summary, detail, stack, anonymise);
  if (anonymise) details = anonymizeDetails(details, anonymizeContext());
  const reportPath = join(folder, 'report.txt');
  writeFileSync(reportPath, buildReportText(details), 'utf8');
  log('info', 'report', `Saved diagnostic report in ${folder}${anonymise ? ' (anonymised)' : ''}`);
  return { folder, reportPath, details };
}

function showDialog(window: BrowserWindow | null | undefined, options: Electron.MessageBoxOptions) {
  return window && !window.isDestroyed()
    ? dialog.showMessageBox(window, options)
    : dialog.showMessageBox(options);
}

function showReportError(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  log('error', 'report', `Could not save diagnostic report: ${message}`);
  void dialog.showMessageBox({
    type: 'error',
    title: APP_NAME,
    message: 'Could not save the report.',
    detail: message,
    buttons: ['OK'],
  });
}

async function openReportFolder(saved: SavedReport): Promise<void> {
  try {
    const problem = await shell.openPath(saved.folder);
    if (problem) {
      log('warn', 'report', `Could not open report folder: ${problem}`);
      await dialog.showMessageBox({
        type: 'info',
        title: APP_NAME,
        message: 'The report was saved.',
        detail: `Open this folder to find report.txt:\n${saved.folder}`,
        buttons: ['OK'],
      });
    }
  } catch (error) {
    log('warn', 'report', `Could not open report folder: ${(error as Error).message}`);
  }
}

async function reportOnGitHub(saved: SavedReport): Promise<void> {
  const url = buildIssueUrl(saved.details);
  void openReportFolder(saved);
  try {
    await shell.openExternal(url);
  } catch (error) {
    log('warn', 'report', `Could not open the GitHub issue page: ${(error as Error).message}`);
    await dialog.showMessageBox({
      type: 'info',
      title: APP_NAME,
      message: 'Could not open your browser.',
      detail: `The report is saved in:\n${saved.folder}\n\nOpen this page in a browser and drag report.txt into a new issue:\n${ISSUES_URL}`,
      buttons: ['OK'],
    });
  }
}

function saveReportWithFeedback(
  kind: DiagnosticReportKind,
  summary: string,
  detail: string,
  stack: string | undefined,
  anonymise: boolean,
): SavedReport | null {
  try {
    return saveReport(kind, summary, detail, stack, anonymise);
  } catch (error) {
    showReportError(error);
    return null;
  }
}

async function presentManualReport(window?: BrowserWindow | null): Promise<void> {
  if (isHandlingCrash) return;
  let response: number;
  let anonymise: boolean;
  try {
    const result = await showDialog(window, {
      type: 'info',
      title: APP_NAME,
      message: 'Report a problem',
      detail:
        'A diagnostic report includes the app log, app version and system details. Report on GitHub… saves report.txt in Downloads/SN Studio reports, shows the folder and opens a new GitHub issue page. A GitHub account is needed to submit an issue. Nothing is sent automatically.',
      buttons: ['Report on GitHub…', 'Save report', 'Cancel'],
      defaultId: 0,
      cancelId: 2,
      noLink: true,
      checkboxLabel: ANONYMIZE_LABEL,
      checkboxChecked: true,
    });
    response = result.response;
    anonymise = result.checkboxChecked;
  } catch (error) {
    log('error', 'report', `Could not show the report dialog: ${(error as Error).message}`);
    return;
  }
  if (response > 1) return;
  const saved = saveReportWithFeedback(
    'manual',
    'Reported from the app',
    'Requested from the Report a problem button.',
    undefined,
    anonymise,
  );
  if (!saved) return;
  if (response === 0) await reportOnGitHub(saved);
  else await openReportFolder(saved);
}

async function presentMainCrash(summary: string, stack?: string): Promise<void> {
  let response: number;
  let anonymise: boolean;
  try {
    const result = await showDialog(null, {
      type: 'error',
      title: `${APP_NAME} stopped`,
      message: `${APP_NAME} ran into a problem.`,
      detail: `${cleanText(summary, MAX_DIALOG_DETAIL_CHARS)}\n\nYour notebook files are not changed. Report on GitHub… saves report.txt and opens a new issue page; a GitHub account is needed to submit it. Nothing is sent automatically.`,
      buttons: ['Report on GitHub…', 'Save report', 'Quit'],
      defaultId: 0,
      cancelId: 2,
      noLink: true,
      checkboxLabel: ANONYMIZE_LABEL,
      checkboxChecked: true,
    });
    response = result.response;
    anonymise = result.checkboxChecked;
  } catch (error) {
    log('error', 'crash', `Could not show the crash dialog: ${(error as Error).message}`);
    return;
  }
  if (response > 1) return;
  const saved = saveReportWithFeedback('main', summary, summary, stack, anonymise);
  if (!saved) return;
  if (response === 0) await reportOnGitHub(saved);
  else await openReportFolder(saved);
}

async function presentRendererCrash(
  window: BrowserWindow,
  details: { reason: string; exitCode: number },
): Promise<void> {
  const summary = `The window process ended (${details.reason}, exit code ${details.exitCode}).`;
  let response: number;
  let anonymise: boolean;
  try {
    const result = await showDialog(window, {
      type: 'error',
      title: `${APP_NAME} stopped`,
      message: `${APP_NAME}’s window stopped unexpectedly.`,
      detail: `${summary}\n\nYour notebook files are not changed. Report on GitHub… saves report.txt and opens a new issue page; a GitHub account is needed to submit it. Nothing is sent automatically. Reload the window to continue.`,
      buttons: ['Report on GitHub…', 'Save report', 'Reload window', 'Quit'],
      defaultId: 0,
      cancelId: 2,
      noLink: true,
      checkboxLabel: ANONYMIZE_LABEL,
      checkboxChecked: true,
    });
    response = result.response;
    anonymise = result.checkboxChecked;
  } catch (error) {
    log('error', 'crash', `Could not show the crash dialog: ${(error as Error).message}`);
    return;
  }
  if (response <= 1) {
    const saved = saveReportWithFeedback('renderer', summary, summary, undefined, anonymise);
    if (saved) {
      if (response === 0) await reportOnGitHub(saved);
      else await openReportFolder(saved);
    }
  }
  if (response === 3) {
    app.quit();
    return;
  }
  if (!window.isDestroyed()) window.webContents.reload();
}

function handleRendererGone(
  window: BrowserWindow,
  details: { reason: string; exitCode: number },
): void {
  if (details.reason === 'clean-exit') {
    log('info', 'main', 'Renderer process exited cleanly');
    return;
  }
  log('error', 'main', `Renderer process gone: ${details.reason} (exit code ${details.exitCode})`);
  if (isHandlingCrash) return;
  isHandlingCrash = true;
  void presentRendererCrash(window, details).finally(() => {
    isHandlingCrash = false;
  });
}

/** Catch main-process crashes, child-process losses and unhandled promise rejections. */
export function installCrashHandlers(): void {
  process.on('uncaughtException', (error) => {
    const summary = error instanceof Error ? error.message : String(error);
    const stack = error instanceof Error ? error.stack : undefined;
    log('error', 'main', `Uncaught exception: ${summary}`, stack);
    if (isHandlingCrash) return;
    isHandlingCrash = true;
    void presentMainCrash(summary, stack).finally(() => {
      app.quit();
    });
  });
  process.on('unhandledRejection', (reason) => {
    const summary = reason instanceof Error ? reason.message : String(reason);
    const stack = reason instanceof Error ? reason.stack : undefined;
    log('error', 'main', `Unhandled rejection: ${summary}`, stack);
  });
  app.on('child-process-gone', (_event, details) => {
    log(
      details.reason === 'clean-exit' ? 'info' : 'error',
      'main',
      `${details.type} process gone: ${details.reason} (exit code ${details.exitCode})`,
    );
  });
}

/** Wire the window's crash events and the renderer logging/report IPC calls. */
export function handleDiagnostics(window: BrowserWindow): void {
  ipcMain.on('diagnostics:log', (_event, entry: unknown) => logFromRenderer(entry));
  ipcMain.on('diagnostics:activeNotebook', (_event, path: unknown) => setActiveNotebook(path));
  ipcMain.handle('diagnostics:report', (event) => {
    const parent = BrowserWindow.fromWebContents(event.sender) ?? window;
    return presentManualReport(parent);
  });
  window.webContents.on('render-process-gone', (_event, details) =>
    handleRendererGone(window, details),
  );
  window.webContents.on('did-fail-load', (_event, code, description, url) => {
    log('warn', 'main', `Page failed to load (${code} ${description}): ${url}`);
  });
  window.webContents.on('unresponsive', () => log('warn', 'main', 'Window became unresponsive'));
}
