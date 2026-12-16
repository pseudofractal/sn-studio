/**
 * Crash and problem report text, log lines and mailto drafts. Nothing here sends anything; these
 * checks cover what the desktop app puts in report.txt and the email draft.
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
  attachedNoteName: null,
  noteProblem: null,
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
    const text = crashReport.buildReportText(details({ attachedNoteName: 'Field notes.note' }));
    expect(text).toContain('SN Studio diagnostic report');
    expect(text).toContain('Kind: Renderer crash');
    expect(text).toContain('App version: 2026.1216.0');
    expect(text).toContain('System: linux x64, 6.12.0-test');
    expect(text).toContain('Electron 45.7.0, Chrome 156.0.0.0');
    expect(text).toContain('Summary: The window process ended');
    expect(text).toContain('Error: boom');
    expect(text).toContain('Active notebook: /home/me/Field notes.note');
    expect(text).toContain('Notebook copied into report: Field notes.note');
    expect(text).toContain('Renderer process gone: crashed');
  });

  it('says when no notebook was copied and records a copy problem', () => {
    const text = crashReport.buildReportText(details({ noteProblem: 'permission denied' }));
    expect(text).toContain('Notebook copied into report: no');
    expect(text).toContain('Notebook copy problem: permission denied');
  });

  it('addresses the email draft to the support address with a short log tail', () => {
    const longLog = Array.from(
      { length: 100 },
      (_, index) => `line ${index} ${'x'.repeat(40)}`,
    ).join('\n');
    const url = crashReport.buildMailtoUrl(
      details({ attachedNoteName: 'Field notes.note', log: longLog }),
      '/home/me/Downloads/SN Studio reports/SN Studio report 2026-12-16 15-30-00',
    );
    expect(url.startsWith(`mailto:${crashReport.SUPPORT_EMAIL}?`)).toBe(true);
    const parsed = new URL(url);
    const subject = parsed.searchParams.get('subject')!;
    const body = parsed.searchParams.get('body')!;
    expect(subject).toBe(
      'SN Studio crash report: The window process ended (crashed, exit code 139).',
    );
    expect(body).toContain('Please attach report.txt and Field notes.note from that folder');
    expect(body).toContain('SN Studio report 2026-12-16 15-30-00');
    expect(body).toContain('Recent log:');
    expect(body).toContain('line 99');
    expect(body).not.toContain('line 1 ');
  });

  it('uses a plain subject for a manually reported problem', () => {
    const url = crashReport.buildMailtoUrl(
      details({ kind: 'manual', summary: 'Reported from the app', attachedNoteName: null }),
      '/tmp/report',
    );
    const parsed = new URL(url);
    expect(parsed.searchParams.get('subject')).toBe('SN Studio problem report');
    expect(parsed.searchParams.get('body')).toContain('Please attach report.txt from that folder');
  });

  it('keeps the last log lines and starts after a newline when trimming', () => {
    const text = 'first\nsecond\nthird\nfourth';
    expect(crashReport.logTail(text, 18)).toBe('third\nfourth');
    expect(crashReport.logTail(text, 4)).toBe('urth');
    expect(crashReport.logTail(text, 1000)).toBe(text);
  });
});
