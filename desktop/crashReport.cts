/**
 * Text of crash and problem reports, kept independent of Electron so the formatting and mailto
 * link can be tested directly. Nothing here sends anything: the caller opens the user's mail app
 * with a draft and leaves attachments to the user.
 */
import type { DiagnosticLogEntry, DiagnosticReportKind } from '../src/lib/desktop/types';

export const SUPPORT_EMAIL = 'kshitishkumarratha@gmail.com';
/** Characters of recent log included in the prefilled email body; the full log goes in report.txt. */
export const MAIL_LOG_TAIL_CHARS = 650;
const MAX_SUMMARY_CHARS = 140;
const MAX_SCOPE_CHARS = 60;
const MAX_MESSAGE_CHARS = 4_000;
const MAX_STACK_CHARS = 12_000;

export function cleanText(value: unknown, maxLength: number): string {
  return String(value ?? '')
    .replaceAll('\r\n', '\n')
    .replaceAll('\r', '\n')
    .slice(0, maxLength);
}

export function formatLogEntry(entry: DiagnosticLogEntry, when = new Date()): string {
  const header = `[${when.toISOString()}] [${entry.level}] [${cleanText(entry.scope, MAX_SCOPE_CHARS)}] ${cleanText(entry.message, MAX_MESSAGE_CHARS)}`;
  const stack = entry.stack ? cleanText(entry.stack, MAX_STACK_CHARS).trim() : '';
  return stack ? `${header}\n${stack}` : header;
}

/** The last `limit` characters of `text`, starting near a line boundary when possible. */
export function logTail(text: string, limit: number): string {
  if (text.length <= limit) return text;
  const slice = text.slice(text.length - limit);
  const newline = slice.indexOf('\n');
  return newline >= 0 && newline < 120 ? slice.slice(newline + 1) : slice;
}

/** A cross-platform folder name without colons or slashes. */
export function reportFolderName(when = new Date()): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `SN Studio report ${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())} ${pad(when.getHours())}-${pad(when.getMinutes())}-${pad(when.getSeconds())}`;
}

export interface ReportDetails {
  appName: string;
  appVersion: string;
  generatedAt: Date;
  platform: string;
  arch: string;
  osRelease: string;
  electron: string;
  chrome: string;
  kind: DiagnosticReportKind;
  summary: string;
  detail: string;
  stack?: string;
  activeNotePath: string | null;
  attachedNoteName: string | null;
  noteProblem?: string | null;
  log: string;
}

function kindLabel(kind: DiagnosticReportKind): string {
  switch (kind) {
    case 'main':
      return 'Main process error';
    case 'renderer':
      return 'Renderer crash';
    case 'child':
      return 'Child process error';
    default:
      return 'Problem report';
  }
}

function shortSummary(summary: string): string {
  const line = cleanText(summary, MAX_SUMMARY_CHARS).split('\n')[0].trim();
  return line || 'unexpected error';
}

export function buildReportText(details: ReportDetails): string {
  const lines = [
    `${details.appName} diagnostic report`,
    `Kind: ${kindLabel(details.kind)}`,
    `Generated: ${details.generatedAt.toISOString()}`,
    `App version: ${details.appVersion}`,
    `System: ${details.platform} ${details.arch}, ${details.osRelease}`,
    `Electron ${details.electron}, Chrome ${details.chrome}`,
    `Summary: ${cleanText(details.summary, MAX_MESSAGE_CHARS)}`,
  ];
  if (details.detail && details.detail !== details.summary) {
    lines.push(`Detail: ${cleanText(details.detail, MAX_STACK_CHARS)}`);
  }
  if (details.stack) lines.push('Stack:', cleanText(details.stack, MAX_STACK_CHARS));
  lines.push(`Active notebook: ${details.activeNotePath ?? '(none)'}`);
  lines.push(
    details.attachedNoteName
      ? `Notebook copied into report: ${details.attachedNoteName}`
      : 'Notebook copied into report: no',
  );
  if (details.noteProblem) lines.push(`Notebook copy problem: ${details.noteProblem}`);
  lines.push('--- Log ---', details.log.trim() || '(no log lines)', '--- End of log ---', '');
  return lines.join('\n');
}

export function buildMailtoUrl(details: ReportDetails, reportFolder: string): string {
  const isCrash = details.kind !== 'manual';
  const subject = isCrash
    ? `${details.appName} crash report: ${shortSummary(details.summary)}`
    : `${details.appName} problem report`;
  const log = logTail(details.log.trim(), MAIL_LOG_TAIL_CHARS);
  const attachmentList = details.attachedNoteName
    ? `report.txt and ${details.attachedNoteName}`
    : 'report.txt';
  const lines = [
    `${details.appName} ${details.appVersion} ${isCrash ? 'crash report' : 'problem report'}.`,
    `Time: ${details.generatedAt.toISOString()}`,
    '',
    `The full report is saved in: ${reportFolder}`,
    `Please attach ${attachmentList} from that folder to this email.`,
    '',
    'Recent log:',
    log || '(no log lines)',
  ];
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(lines.join('\n'))}`;
}
