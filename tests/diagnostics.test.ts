/**
 * Crash and problem report text, anonymisation, log lines and GitHub issue links. Nothing here
 * sends anything; these checks cover what the desktop app puts in report.txt and the prefilled
 * issue draft.
 */
import { describe, expect, it } from 'vitest';
import { brand, crashReport } from './desktopModules';

const details = (overrides: Partial<Parameters<typeof crashReport.buildReportText>[0]> = {}) => ({
  appName: brand.APP_NAME,
  appVersion: '2026.1216.0',
  generatedAt: new Date('2026-12-16T15:30:00.000Z'),
  platform: 'linux',
  arch: 'x64',
  osRelease: '6.12.0-test',
  electron: '45.7.0',
  chrome: '156.0.0.0',
  kind: 'renderer' as const,
  summary: 'The window process ended (crashed, exit code 139).',
  detail: 'The window process ended (crashed, exit code 139).',
  stack: 'Error: boom\n    at handler (app.js:1:1)',
  activeNotePath: '/home/me/Field notes.note',
  anonymised: false,
  log: '[2026-12-16T15:29:59.000Z] [error] [main] Renderer process gone: crashed\n',
  ...overrides,
});

describe('diagnostic reports', () => {
  it('formats log lines with time, level, scope, message and stack', () => {
    const line = crashReport.formatLogEntry(
      {
        level: 'error',
        scope: 'app',
        message: 'Could not open note',
        stack: 'Error: bad zip\n  at x',
      },
      new Date('2026-12-16T15:30:00.000Z'),
    );
    expect(line).toBe(
      '[2026-12-16T15:30:00.000Z] [error] [app] Could not open note\nError: bad zip\n  at x',
    );
  });

  it('names report folders safely', () => {
    const name = crashReport.reportFolderName(new Date(2026, 11, 16, 15, 30, 5));
    expect(name).toBe('SN Studio report 2026-12-16 15-30-05');
    expect(name).not.toMatch(/[:/\\]/);
  });

  it('writes device, crash and log details into report.txt', () => {
    const text = crashReport.buildReportText(details());
    expect(text).toContain('SN Studio diagnostic report');
    expect(text).toContain('Kind: Renderer crash');
    expect(text).toContain('App version: 2026.1216.0');
    expect(text).toContain('System: linux x64, 6.12.0-test');
    expect(text).toContain('Electron 45.7.0, Chrome 156.0.0.0');
    expect(text).toContain('Summary: The window process ended');
    expect(text).toContain('Error: boom');
    expect(text).toContain('Active notebook: /home/me/Field notes.note');
    expect(text).toContain('Log anonymised: no');
    expect(text).toContain('Renderer process gone: crashed');
  });

  it('marks report.txt when the log was anonymised', () => {
    const text = crashReport.buildReportText(
      details({ anonymised: true, activeNotePath: '<notebook>.note' }),
    );
    expect(text).toContain('Log anonymised: yes');
    expect(text).toContain('Active notebook: <notebook>.note');
  });

  it('prefills a GitHub issue with a short log tail and no local path', () => {
    const longLog = Array.from(
      { length: 100 },
      (_, index) => `line ${index} ${'x'.repeat(40)}`,
    ).join('\n');
    const url = crashReport.buildIssueUrl(details({ log: longLog }));
    expect(url.startsWith(`${crashReport.ISSUES_URL}?`)).toBe(true);
    const parsed = new URL(url);
    expect(parsed.origin).toBe('https://github.com');
    expect(parsed.pathname).toBe('/pseudofractal/sn-studio/issues/new');
    const title = parsed.searchParams.get('title')!;
    const body = parsed.searchParams.get('body')!;
    expect(title).toBe('SN Studio crash: The window process ended (crashed, exit code 139).');
    expect(body).toContain('SN Studio 2026.1216.0 crash report.');
    expect(body).toContain('System: linux x64, 6.12.0-test');
    expect(body).toContain('Electron 45.7.0, Chrome 156.0.0.0');
    expect(body).toContain('Log anonymised: no');
    expect(body).toContain('report.txt was saved in Downloads/SN Studio reports.');
    expect(body).toContain('Recent log:');
    expect(body).toContain('line 99');
    expect(body).not.toContain('line 1 ');
    expect(body).not.toContain('/home/me');
  });

  it('uses a plain title for a manually reported problem', () => {
    const url = crashReport.buildIssueUrl(
      details({ kind: 'manual', summary: 'Reported from the app' }),
    );
    const parsed = new URL(url);
    expect(parsed.searchParams.get('title')).toBe('SN Studio problem report');
    expect(parsed.searchParams.get('body')).toContain('problem report.');
  });

  it('keeps the last log lines and starts after a newline when trimming', () => {
    const text = 'first\nsecond\nthird\nfourth';
    expect(crashReport.logTail(text, 18)).toBe('third\nfourth');
    expect(crashReport.logTail(text, 4)).toBe('urth');
    expect(crashReport.logTail(text, 1000)).toBe(text);
  });
});

describe('anonymising reports', () => {
  const context = {
    home: '/home/alice',
    username: 'alice',
    hostname: 'alice-laptop',
    activeNotebookPath: '/home/alice/Private/Taxes 2026.note',
  };

  it('hides the home folder, user, computer and open notebook', () => {
    const input = [
      'Active notebook: /home/alice/Private/Taxes 2026.note',
      'No cover for Taxes 2026.note',
      'Error at /home/alice/GitHub/sn-studio/src/App.svelte',
      'Other paths /home/bob/notes and C:\\Users\\Alice\\Documents\\secret.txt',
      'Host alice-laptop signed in as alice',
    ].join('\n');
    const out = crashReport.anonymizeText(input, context);
    expect(out).not.toMatch(/alice/i);
    expect(out).not.toContain('Taxes 2026');
    expect(out).not.toContain('/home/bob');
    expect(out).not.toContain('bob');
    expect(out).toContain('Active notebook: <notebook>.note');
    expect(out).toContain('No cover for <notebook>.note');
    expect(out).toContain('Error at ~/GitHub/sn-studio/src/App.svelte');
    expect(out).toContain('Other paths /home/<user>/notes');
    expect(out).toContain('C:\\Users\\<user>\\Documents\\secret.txt');
    expect(out).toContain('Host <host> signed in as <user>');
  });

  it('hides Windows home folders in either slash style', () => {
    const out = crashReport.anonymizeText(
      'At C:\\Users\\Alice\\Drive and C:/Users/Alice/Drive, plus D:\\Users\\bob\\x',
      { home: 'C:\\Users\\Alice', username: 'Alice', hostname: 'PC' },
    );
    expect(out).not.toMatch(/alice|bob/i);
    expect(out).toContain('At ~\\Drive and ~/Drive');
    expect(out).toContain('D:\\Users\\<user>\\x');
  });

  it('hides email addresses, links, tokens and UUID-style IDs', () => {
    const input = [
      'Contact alice@example.com or visit https://example.com/path?token=secret123.',
      'See (https://alice:secret@example.com/file?access_token=abc123).',
      'Authorization: Bearer abcdef1234567890',
      'api_key=supersecret123 and ya29.a0AfH6SMB_example-secret',
      '{"refresh_token":"1//0gSecretToken","client_secret":"shh"}',
      'Notebook 12345678-1234-4123-8123-123456789abc closed.',
    ].join('\n');
    const out = crashReport.anonymizeText(input, context);
    expect(out).not.toMatch(
      /alice|example\.com|secret123|abcdef1234567890|supersecret|ya29|1\/\/0g|12345678-1234/,
    );
    expect(out).toContain('Contact <email> or visit <url>.');
    expect(out).toContain('See (<url>).');
    expect(out).toContain('Authorization: Bearer <token>');
    expect(out).toContain('api_key=<redacted> and <token>');
    expect(out).toContain('"refresh_token":"<redacted>"');
    expect(out).toContain('"client_secret":"<redacted>"');
    expect(out).toContain('Notebook <uuid> closed.');
  });

  it('leaves ordinary prose and app names alone', () => {
    const input = 'StarNote notebook could not open. Press Ctrl+G in SN Studio.';
    expect(crashReport.anonymizeText(input, context)).toBe(input);
  });
});
