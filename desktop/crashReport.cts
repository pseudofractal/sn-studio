/**
 * Text of crash and problem reports, kept independent of Electron so formatting, anonymisation
 * and GitHub issue links can be tested directly. Nothing here sends anything: the caller saves the
 * report and opens a prefilled GitHub issue page in the user's browser.
 */
import type { DiagnosticLogEntry, DiagnosticReportKind } from '../src/lib/desktop/types';

export const ISSUES_URL = 'https://github.com/pseudofractal/sn-studio/issues/new';
/** Characters of recent log included in the prefilled issue body; the full log goes in report.txt. */
export const ISSUE_LOG_TAIL_CHARS = 650;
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

export interface AnonymizeContext {
  /** The user's home folder, POSIX or Windows. */
  home?: string | null;
  /** The operating-system user name. */
  username?: string | null;
  /** The computer's host name. */
  hostname?: string | null;
  /** The local notebook open at the time, whose file name is hidden too. */
  activeNotebookPath?: string | null;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function replaceLiteral(text: string, needle: string, replacement: string): string {
  return needle ? text.split(needle).join(replacement) : text;
}

function redactUrl(match: string): string {
  const trailing = match.match(/[.,;:!?)\]]+$/)?.[0] ?? '';
  return `<url>${trailing}`;
}

function redactJsonSecret(_match: string, key: string): string {
  return `"${key}":"<redacted>"`;
}

/**
 * Best-effort anonymisation for a public issue: hides the open notebook's name and path, the
 * home folder, common POSIX/Windows home folders, URLs, email addresses, tokens and UUID-style
 * IDs, the user name and the computer name. Plain English prose and app names are left alone.
 */
export function anonymizeText(text: string, context: AnonymizeContext): string {
  let out = text;
  const activePath = context.activeNotebookPath?.trim();
  if (activePath) {
    const activeName = activePath.split(/[\\/]/).pop();
    out = replaceLiteral(out, activePath, '<notebook>.note');
    if (activeName && activeName !== activePath) {
      out = out.replace(new RegExp(escapeRegExp(activeName), 'gi'), '<notebook>.note');
    }
  }
  const home = context.home?.trim();
  if (home) {
    const trimmed = home.replace(/[\\/]+$/, '');
    const variants = new Set([
      home,
      trimmed,
      trimmed.replaceAll('\\', '/'),
      trimmed.replaceAll('/', '\\'),
    ]);
    for (const variant of [...variants].filter(Boolean).sort((a, b) => b.length - a.length)) {
      out = out.replace(new RegExp(escapeRegExp(variant), 'gi'), '~');
    }
  }
  out = out.replace(/\/(home|Users)\/([^/\s\\'":]+)/g, (_match, root: string) => `/${root}/<user>`);
  out = out.replace(
    /\b([A-Za-z]):\\Users\\([^\\\s'":]+)/g,
    (_match, drive: string) => `${drive}:\\Users\\<user>`,
  );
  out = out.replace(/\b(?:https?|ftp|file):\/\/[^\s<>"']+/gi, redactUrl);
  out = out.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '<email>');
  out = out.replace(/\b(Bearer)\s+[A-Za-z0-9._~+/=-]{6,}/gi, '$1 <token>');
  out = out.replace(/\b(Basic)\s+[A-Za-z0-9+/=]{8,}/gi, '$1 <token>');
  out = out.replace(
    /"(access_token|refresh_token|id_token|client_secret|api[_-]?key|token|secret|password|passwd)"\s*:\s*"[^"]*"/gi,
    redactJsonSecret,
  );
  out = out.replace(
    /\b(access_token|refresh_token|id_token|client_secret|api[_-]?key|token|secret|password|passwd)=([^\s&"'<>]+)/gi,
    '$1=<redacted>',
  );
  out = out.replace(/\bya29\.[A-Za-z0-9._-]+/g, '<token>');
  out = out.replace(/\bAIza[0-9A-Za-z_-]{30,}/g, '<token>');
  out = out.replace(/\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})/g, '<token>');
  out = out.replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '<uuid>');
  const username = context.username?.trim();
  if (username && username.length >= 3) {
    const pattern = new RegExp(`(?<![\\w.-])${escapeRegExp(username)}(?![\\w.-])`, 'gi');
    out = out.replace(pattern, '<user>');
  }
  const hostname = context.hostname?.trim();
  if (hostname && hostname.length >= 3) {
    const pattern = new RegExp(`(?<![\\w.-])${escapeRegExp(hostname)}(?![\\w.-])`, 'gi');
    out = out.replace(pattern, '<host>');
  }
  return out;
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
  anonymised: boolean;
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
    `Log anonymised: ${details.anonymised ? 'yes (home folder, user, PC name, emails, links, tokens and notebook IDs hidden where matched)' : 'no'}`,
  );
  lines.push('--- Log ---', details.log.trim() || '(no log lines)', '--- End of log ---', '');
  return lines.join('\n');
}

export function buildIssueUrl(details: ReportDetails): string {
  const isCrash = details.kind !== 'manual';
  const title = isCrash
    ? `${details.appName} crash: ${shortSummary(details.summary)}`
    : `${details.appName} problem report`;
  const log = logTail(details.log.trim(), ISSUE_LOG_TAIL_CHARS);
  const lines = [
    `${details.appName} ${details.appVersion} ${isCrash ? 'crash report' : 'problem report'}.`,
    `Time: ${details.generatedAt.toISOString()}`,
    `System: ${details.platform} ${details.arch}, ${details.osRelease}`,
    `Electron ${details.electron}, Chrome ${details.chrome}`,
    `Log anonymised: ${details.anonymised ? 'yes' : 'no'}`,
    '',
    'report.txt was saved in Downloads/SN Studio reports. Please drag report.txt into this issue.',
    '',
    'Recent log:',
    log || '(no log lines)',
  ];
  return `${ISSUES_URL}?title=${encodeURIComponent(title)}&body=${encodeURIComponent(lines.join('\n'))}`;
}
