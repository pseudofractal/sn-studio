import { describe, expect, it } from 'vitest';
import { helpGroups, helpTopics } from '../src/lib/help/content';
import { helpGroupOf, helpPath } from '../src/lib/help/routes';
import {
  FONT_SCHEMA_VERSION,
  RECENT_SCHEMA_VERSION,
  migrateFileRecord,
  migrateFontRecord,
  migrateRecentRecord,
  normaliseWebSettings,
} from '../web/lib/storage';
import { findAsset, releaseDateLabel, type ReleaseInfo } from '../web/lib/releases';
import { STABLE_CHANGELOG } from '../web/content/changelog';
import packageJson from '../package.json';
import { formatNightlyVersion, planNightly } from '../scripts/nightly-plan.mjs';
import { parseCommits, toRelease } from '../scripts/fetch-web-releases.mjs';
import { HELP_ROUTE_FOLDERS } from '../web/lib/help-routes';
import { DOCS_PATHS, DOCS_ROUTE_FOLDERS } from '../web/lib/docs-routes';
import { DOCS_PAGES } from '../web/content/docs';
import { isInternalWebsitePath, resolveWebsiteRoute, websitePath } from '../web/lib/routes';

const recent = {
  version: 1,
  id: 'notebook-1',
  origin: { kind: 'file', path: 'sn-web:1' },
  title: 'Astronomy',
  pageCount: 3,
  openedAt: 1234,
  lastPage: { uuid: 'page-2', number: 2 },
  cover: new Uint8Array([1, 2, 3]),
};

describe('website browser storage migrations', () => {
  it('keeps a current recent record and fills an older one', () => {
    expect(migrateRecentRecord(recent)).toMatchObject({
      version: RECENT_SCHEMA_VERSION,
      id: 'notebook-1',
      lastPage: { uuid: 'page-2', number: 2 },
    });
    const migrated = migrateRecentRecord({
      id: 'notebook-2',
      origin: { kind: 'file', path: 'sn-web:2' },
      title: 'Notes',
      pageCount: 1,
      openedAt: 99,
    });
    expect(migrated).toMatchObject({
      version: RECENT_SCHEMA_VERSION,
      id: 'notebook-2',
      cover: null,
    });
  });

  it('does not discard records written by a newer schema', () => {
    expect(migrateRecentRecord({ ...recent, version: RECENT_SCHEMA_VERSION + 1 })).toBeNull();
    expect(
      migrateFileRecord({ version: 99, path: 'p', fileName: 'a.note', bytes: new Uint8Array() }),
    ).toBeNull();
    expect(
      migrateFontRecord({ version: 99, fileName: 'a.ttf', bytes: new Uint8Array(), addedAt: 1 }),
    ).toBeNull();
  });

  it('normalises file and font records and copies their bytes', () => {
    const bytes = new Uint8Array([4, 5, 6]);
    const file = migrateFileRecord({ path: 'sn-web:3', fileName: 'note.note', bytes });
    expect(file?.version).toBe(1);
    expect(file?.bytes).toEqual(bytes);
    expect(file?.bytes).not.toBe(bytes);

    const font = migrateFontRecord({ fileName: 'hand.ttf', bytes, addedAt: 42 });
    expect(font?.version).toBe(FONT_SCHEMA_VERSION);
    expect(font?.fileName).toBe('hand.ttf');
  });

  it('reads current and earlier settings shapes', () => {
    expect(normaliseWebSettings({ version: 1, data: { remembersRecent: false } })).toEqual({
      remembersRecent: false,
    });
    expect(normaliseWebSettings({ remembersRecent: true })).toEqual({ remembersRecent: true });
    expect(normaliseWebSettings({ remember: false })).toEqual({ remembersRecent: false });
    expect(normaliseWebSettings(null)).toEqual({ remembersRecent: true });
  });
});

describe('website help routes', () => {
  it('gives every help topic a grouped route', () => {
    expect(helpGroups).toHaveLength(5);
    expect(helpTopics).toHaveLength(16);
    const paths = helpTopics.map((topic) => helpPath(topic.id));
    expect(new Set(paths).size).toBe(16);
    for (const topic of helpTopics) {
      expect(helpGroupOf(topic.id)).toBe(topic.group);
      expect(helpPath(topic.id)).toBe(`/help/${topic.group}/${topic.id}`);
    }
    const folders = helpTopics.map((topic) => `${topic.group}/${topic.id}`).sort();
    expect([...HELP_ROUTE_FOLDERS].sort()).toEqual(folders);
  });
});

describe('website client routes', () => {
  it('strips the deployment base path and resolves every page', () => {
    expect(websitePath('/sn-studio/', '/sn-studio/')).toBe('/');
    expect(websitePath('/sn-studio/help/start/reading/', '/sn-studio/')).toBe(
      '/help/start/reading',
    );
    expect(resolveWebsiteRoute('/sn-studio/', '/sn-studio/').route).toEqual({
      page: 'home',
      path: '/',
    });
    expect(resolveWebsiteRoute('/sn-studio/viewer', '/sn-studio/').route).toEqual({
      page: 'viewer',
      path: '/viewer',
    });
    expect(resolveWebsiteRoute('/sn-studio/privacy', '/sn-studio/').route).toEqual({
      page: 'privacy',
      path: '/privacy',
    });
    expect(resolveWebsiteRoute('/sn-studio/terms', '/sn-studio/').route).toEqual({
      page: 'terms',
      path: '/terms',
    });
    expect(resolveWebsiteRoute('/sn-studio/download', '/sn-studio/').route).toEqual({
      page: 'download',
      path: '/download',
      tab: 'download',
    });
    expect(resolveWebsiteRoute('/download/changelog').route).toEqual({
      page: 'download',
      path: '/download/changelog',
      tab: 'changelog',
    });
    expect(resolveWebsiteRoute('/sn-studio/docs', '/sn-studio/').route).toEqual({
      page: 'docs',
      path: '/docs',
      doc: 'overview',
    });
    expect(resolveWebsiteRoute('/sn-studio/docs/how-it-works', '/sn-studio/').route).toEqual({
      page: 'docs',
      path: '/docs/how-it-works',
      doc: 'how-it-works',
    });
    expect(resolveWebsiteRoute('/sn-studio/docs/note-format', '/sn-studio/').route).toEqual({
      page: 'docs',
      path: '/docs/note-format',
      doc: 'note-format',
    });
    expect(resolveWebsiteRoute('/docs/unknown').route).toEqual({
      page: 'not-found',
      path: '/docs/unknown',
    });
    expect(resolveWebsiteRoute('/help/sync/sync-setup', '/sn-studio/').route).toMatchObject({
      page: 'help',
      group: 'sync',
      topic: 'sync-setup',
    });
    expect(resolveWebsiteRoute('/missing').route).toEqual({
      page: 'not-found',
      path: '/missing',
    });
  });

  it('keeps docs metadata paths aligned with emitted route folders', () => {
    expect(DOCS_PAGES.map((page) => page.path)).toEqual(Object.values(DOCS_PATHS));
    expect([...DOCS_ROUTE_FOLDERS].sort()).toEqual(
      Object.values(DOCS_PATHS)
        .map((path) => path.replace(/^\/+/, ''))
        .sort(),
    );
  });

  it('redirects abbreviated or misplaced help paths to their canonical topic', () => {
    expect(resolveWebsiteRoute('/help')).toEqual({
      route: {
        page: 'help',
        path: '/help/start/overview',
        group: 'start',
        topic: 'overview',
      },
      redirect: '/help/start/overview',
    });
    expect(resolveWebsiteRoute('/help/sync')).toEqual({
      route: {
        page: 'help',
        path: '/help/sync/sync',
        group: 'sync',
        topic: 'sync',
      },
      redirect: '/help/sync/sync',
    });
    expect(resolveWebsiteRoute('/help/start/colours')).toEqual({
      route: {
        page: 'help',
        path: '/help/more/colours',
        group: 'more',
        topic: 'colours',
      },
      redirect: '/help/more/colours',
    });
  });

  it('only intercepts in-site http links under the base path', () => {
    expect(
      isInternalWebsitePath(
        '/sn-studio/help/start/overview',
        'https://example.test',
        '/sn-studio/',
        'https://example.test',
      ),
    ).toBe('/sn-studio/help/start/overview');
    expect(
      isInternalWebsitePath(
        'https://example.test/sn-studio/download',
        'https://example.test',
        '/sn-studio/',
        'https://example.test',
      ),
    ).toBe('/sn-studio/download');
    expect(
      isInternalWebsitePath(
        'https://github.com/pseudofractal/sn-studio',
        'https://example.test',
        '/sn-studio/',
        'https://example.test',
      ),
    ).toBeNull();
    expect(
      isInternalWebsitePath(
        '/other/page',
        'https://example.test',
        '/sn-studio/',
        'https://example.test',
      ),
    ).toBeNull();
    expect(
      isInternalWebsitePath(
        'blob:https://example.test/123',
        'https://example.test',
        '/sn-studio/',
        'https://example.test',
      ),
    ).toBeNull();
    expect(
      isInternalWebsitePath(
        '#section',
        'https://example.test',
        '/sn-studio/',
        'https://example.test',
      ),
    ).toBeNull();
  });
});

describe('dated release versions', () => {
  it('uses a dated package version with a matching stable changelog entry', () => {
    expect(packageJson.version).toMatch(/^\d{4}\.\d{4}\.\d+$/);
    const entry = STABLE_CHANGELOG.find((item) => item.version === packageJson.version);
    expect(entry).toBeDefined();
    expect(entry?.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('accepts dated nightly prerelease versions as semver', () => {
    const version = '2026.1216.0-nightly.42';
    const semver = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;
    const match = semver.exec(version);
    expect(match).not.toBeNull();
    expect(match?.[4]).toBe('nightly.42');
  });
});

describe('release workflow helpers', () => {
  const now = new Date('2026-12-16T06:00:00Z');
  const nightly = { tag_name: 'v2026.1209.0-nightly.12', published_at: '2026-12-09T05:00:00Z' };
  const olderNightly = { tag_name: 'v2026.1201.0-nightly.3', published_at: '2026-12-01T05:00:00Z' };
  const stable = { tag_name: 'v2026.1201.0', published_at: '2026-12-01T10:00:00Z' };

  it('formats dated nightly versions including rerun attempts', () => {
    expect(formatNightlyVersion(now, '42')).toBe('2026.1216.0-nightly.42');
    expect(formatNightlyVersion(now, '42', '2')).toBe('2026.1216.0-nightly.42.2');
  });

  it('always builds a manual nightly, using the previous nightly or stable as baseline', () => {
    expect(
      planNightly({ now, manual: true, previous: null, lastStable: null, commitCount: 0 }),
    ).toMatchObject({ shouldBuild: true, baseline: '', reason: 'manual dispatch' });
    expect(
      planNightly({ now, manual: true, previous: nightly, lastStable: stable, commitCount: 0 }),
    ).toMatchObject({ shouldBuild: true, baseline: nightly.tag_name });
    expect(
      planNightly({
        now,
        manual: true,
        previous: null,
        lastStable: stable,
        commitCount: 0,
        readError: 'GitHub Releases returned 403',
      }),
    ).toMatchObject({ shouldBuild: true, baseline: stable.tag_name });
  });

  it('schedules a nightly only after 7 days and when main has commits since the tag', () => {
    expect(
      planNightly({ now, manual: false, previous: null, lastStable: null, commitCount: 5 }),
    ).toMatchObject({ shouldBuild: false, reason: expect.stringContaining('dispatched manually') });
    expect(
      planNightly({
        now: new Date('2026-12-15T06:00:00Z'),
        manual: false,
        previous: nightly,
        lastStable: stable,
        commitCount: 5,
      }),
    ).toMatchObject({ shouldBuild: false, reason: expect.stringContaining('day(s) ago') });
    expect(
      planNightly({ now, manual: false, previous: nightly, lastStable: stable, commitCount: 0 }),
    ).toMatchObject({ shouldBuild: false, reason: 'no new commits since the last nightly' });
    expect(
      planNightly({ now, manual: false, previous: nightly, lastStable: stable, commitCount: 3 }),
    ).toMatchObject({
      shouldBuild: true,
      baseline: nightly.tag_name,
      previousTag: nightly.tag_name,
    });
    expect(
      planNightly({
        now,
        manual: false,
        previous: olderNightly,
        lastStable: stable,
        commitCount: 1,
      }),
    ).toMatchObject({ shouldBuild: true, baseline: olderNightly.tag_name });
  });

  it('parses commit lists and builds release entries from GitHub data', () => {
    expect(
      parseCommits(
        '- abc1234 Fix the page field (https://github.com/o/r/commit/abc1234)\n- def5678 Add channel\n',
      ),
    ).toEqual([
      { text: 'abc1234 Fix the page field', url: 'https://github.com/o/r/commit/abc1234' },
      { text: 'def5678 Add channel', url: null },
    ]);
    expect(parseCommits('')).toEqual([]);
    const release = toRelease({
      tag_name: 'v2026.1216.0-nightly.42',
      prerelease: true,
      published_at: '2026-12-16T06:00:00Z',
      html_url: 'https://github.com/o/r/releases/tag/v2026.1216.0-nightly.42',
      body: '- abc1234 Fix it',
      assets: [
        {
          name: 'sn-studio-linux-x86_64.AppImage',
          browser_download_url: 'https://example.test/a',
          size: 3,
        },
      ],
    });
    expect(release).toMatchObject({
      channel: 'nightly',
      version: '2026.1216.0-nightly.42',
      commits: [{ text: 'abc1234 Fix it', url: null }],
      assets: [{ name: 'sn-studio-linux-x86_64.AppImage', url: 'https://example.test/a', size: 3 }],
    });
    expect(
      toRelease({
        tag_name: 'v2026.1216.0',
        prerelease: false,
        published_at: '2026-12-16T06:00:00Z',
        html_url: 'x',
        body: '- not a nightly commit',
        assets: [],
      }),
    ).toMatchObject({ channel: 'stable', commits: [] });
  });
});

describe('website release data', () => {
  const release: ReleaseInfo = {
    channel: 'stable',
    tag: 'v2026.1216.0',
    version: '2026.1216.0',
    publishedAt: '2026-12-16T10:00:00Z',
    htmlUrl: 'https://github.com/pseudofractal/sn-studio/releases/tag/v2026.1216.0',
    body: '',
    assets: [
      { name: 'sn-studio-linux-x86_64.AppImage', url: 'https://example.test/appimage', size: 1 },
      { name: 'install-desktop-entry.sh', url: 'https://example.test/script', size: 1 },
      {
        name: 'sn-studio-2026.1216.0-windows-x64-setup.exe',
        url: 'https://example.test/windows',
        size: 1,
      },
    ],
    commits: [],
  };

  it('finds dated assets by suffix when no stable alias is present', () => {
    expect(findAsset(release, 'linuxAppImage')?.url).toBe('https://example.test/appimage');
    expect(findAsset(release, 'windowsX64')?.url).toBe('https://example.test/windows');
    expect(findAsset(release, 'macosArm64')).toBeNull();
    expect(findAsset(null, 'linuxAppImage')).toBeNull();
  });

  it('labels dated versions and nightly builds', () => {
    expect(releaseDateLabel(release)).toBe('2026-12-16');
    expect(releaseDateLabel({ ...release, version: '2026.1216.2', tag: 'v2026.1216.2' })).toBe(
      '2026-12-16 · r2',
    );
    expect(
      releaseDateLabel({
        ...release,
        channel: 'nightly',
        version: '2026.1216.0-nightly.1',
        tag: 'v2026.1216.0-nightly.1',
      }),
    ).toBe('2026-12-16 · nightly.1');
  });
});
