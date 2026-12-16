import { describe, expect, it } from 'vitest';
import { helpGroups, helpTopics } from '../src/lib/help/content';
import { inlineText, parseInline } from '../src/lib/help/inline';
import { helpPlatformFromUserAgent } from '../src/lib/help/platform';
import { searchHelp, topicText } from '../src/lib/help/search';
import type { HelpBlock, HelpTab } from '../src/lib/help/types';

describe('help content', () => {
  it('has one topic per id, all in a known group, with unique ids', () => {
    const ids = helpTopics.map((topic) => topic.id);
    expect(new Set(ids).size).toBe(ids.length);
    const groupIds = new Set(helpGroups.map((group) => group.id));
    for (const topic of helpTopics) expect(groupIds.has(topic.group)).toBe(true);
    expect(ids).toContain('overview');
    expect(ids).toContain('shortcuts');
    expect(ids).toContain('start-page');
    expect(ids).toContain('reading');
    expect(ids).toContain('edits');
    expect(ids).toContain('conflicts');
    expect(ids).toContain('sync');
    expect(ids).toContain('sync-setup');
    expect(ids).toContain('sync-troubleshooting');
    expect(ids).toContain('formats');
    expect(helpTopics.length).toBe(16);
    expect(helpGroups.map((group) => group.id)).toEqual(['start', 'sync', 'work', 'more', 'care']);
  });

  it('has Windows, macOS and Linux tabs with content on each sync page', () => {
    const tabBlocks = helpTopics.flatMap((topic) =>
      blocksOf(topic.blocks).filter(
        (block): block is Extract<HelpBlock, { kind: 'tabs' }> => block.kind === 'tabs',
      ),
    );
    expect(tabBlocks.length).toBeGreaterThanOrEqual(3);
    for (const block of tabBlocks) {
      expect(block.label.length).toBeGreaterThan(0);
      expect(block.tabs.map((tab) => tab.platform).sort()).toEqual(['linux', 'macos', 'windows']);
      expect(block.tabs.map((tab) => tab.label)).toEqual(['Windows', 'macOS', 'Linux']);
      for (const tab of block.tabs) {
        expect(tab.blocks.length, `${tab.platform} has content`).toBeGreaterThan(0);
        expect(blocksOf(tab.blocks).length).toBe(tab.blocks.length);
      }
    }
    const syncPages = ['sync', 'sync-setup', 'sync-troubleshooting'];
    for (const id of syncPages) {
      const topic = helpTopics.find((candidate) => candidate.id === id)!;
      const platforms = blocksOf(topic.blocks).flatMap((block) =>
        block.kind === 'tabs' ? block.tabs.map((tab) => tab.platform) : [],
      );
      expect(platforms.sort()).toEqual(['linux', 'macos', 'windows']);
    }
  });

  it('links only to topics that exist', () => {
    const ids = new Set(helpTopics.map((topic) => topic.id));
    for (const topic of helpTopics) {
      for (const related of topic.related ?? []) expect(ids.has(related), related).toBe(true);
    }
  });

  it('has shortcuts for the keys help itself names', () => {
    const shortcuts = helpTopics.find((topic) => topic.id === 'shortcuts')!;
    const block = shortcuts.blocks.find((candidate) => candidate.kind === 'shortcuts')!;
    const rows = block.kind === 'shortcuts' ? block.groups.flatMap((group) => group.shortcuts) : [];
    const labels = rows.map((row) => `${row.keys.join('+')} ${row.label}`);
    expect(labels).toContain('? Open Keyboard shortcuts (outside text fields)');
    expect(labels).toContain('Ctrl+/ Open Help');
    expect(labels).toContain('Ctrl+G Page field: a number, heading or words');
    expect(rows.every((row) => row.keys.length > 0 && row.label.length > 0)).toBe(true);
  });

  it('uses inline markup with balanced delimiters', () => {
    const texts = helpTopics.flatMap((topic) =>
      collectStrings([topic.title, topic.summary, topic.keywords, topic.blocks]),
    );
    for (const text of texts) {
      const opens = text.match(/\[\[/g)?.length ?? 0;
      const closes = text.match(/\]\]/g)?.length ?? 0;
      expect(closes, text).toBe(opens);
      for (const token of parseInline(text)) {
        if (token.kind === 'link') expect(token.url, text).toMatch(/^https:\/\//);
      }
    }
  });

  it('links the install tabs to the pages where things are downloaded', () => {
    const setup = helpTopics.find((topic) => topic.id === 'sync-setup')!;
    const tabs = blocksOf(setup.blocks).find(
      (block): block is Extract<HelpBlock, { kind: 'tabs' }> => block.kind === 'tabs',
    )!;
    const urlsIn = (platform: HelpTab['platform']) => {
      const tab = tabs.tabs.find((candidate) => candidate.platform === platform)!;
      return collectStrings(tab.blocks)
        .flatMap(parseInline)
        .flatMap((token) => (token.kind === 'link' ? [token.url] : []));
    };
    expect(urlsIn('windows')).toContain('https://www.google.com/drive/download/');
    expect(urlsIn('macos')).toContain('https://www.google.com/drive/download/');
    expect(urlsIn('linux')).toContain('https://rclone.org/downloads/');
    expect(urlsIn('linux')).toContain('https://www.insynchq.com/downloads');
    expect(urlsIn('linux')).toContain('https://console.cloud.google.com/auth/overview/personal');
    expect(urlsIn('linux')).toContain('https://console.cloud.google.com/auth/branding');
    expect(urlsIn('linux')).toContain('https://console.cloud.google.com/auth/audience');
    expect(urlsIn('linux')).toContain('https://console.cloud.google.com/auth/clients');
  });
});

function blocksOf(blocks: readonly HelpBlock[]): HelpBlock[] {
  return blocks.flatMap((block) =>
    block.kind === 'tabs'
      ? [block, ...block.tabs.flatMap((tab: HelpTab) => blocksOf(tab.blocks))]
      : [block],
  );
}

function collectStrings(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(collectStrings);
  if (value && typeof value === 'object') return Object.values(value).flatMap(collectStrings);
  return [];
}

describe('inline markup', () => {
  it('splits keys, code and bold into tokens', () => {
    expect(parseInline('Press [[Ctrl+G]] or read `journal/` and **Save** now.')).toEqual([
      { kind: 'text', text: 'Press ' },
      { kind: 'key', text: 'Ctrl+G' },
      { kind: 'text', text: ' or read ' },
      { kind: 'code', text: 'journal/' },
      { kind: 'text', text: ' and ' },
      { kind: 'strong', text: 'Save' },
      { kind: 'text', text: ' now.' },
    ]);
  });

  it('leaves plain text and unmatched markers alone', () => {
    expect(parseInline('Plain text, [not a key], [[unclosed')).toEqual([
      { kind: 'text', text: 'Plain text, [not a key], [[unclosed' },
    ]);
  });

  it('parses external links and leaves their addresses out of search text', () => {
    expect(parseInline('Open [Google Drive](https://example.com/drive) now.')).toEqual([
      { kind: 'text', text: 'Open ' },
      { kind: 'link', text: 'Google Drive', url: 'https://example.com/drive' },
      { kind: 'text', text: ' now.' },
    ]);
    expect(inlineText('Open [Google Drive](https://example.com/drive) now.')).toBe(
      'Open Google Drive now.',
    );
  });

  it('strips markup for search text', () => {
    expect(inlineText('Press [[Ctrl+G]] to open **Go to** `page`')).toBe(
      'Press Ctrl+G to open Go to page',
    );
  });
});

describe('help search', () => {
  it('finds topics by title, keyword and text', () => {
    expect(searchHelp(helpTopics, 'shortcut')[0].topic.id).toBe('shortcuts');
    expect(searchHelp(helpTopics, 'conflict')[0].topic.id).toBe('conflicts');
    expect(searchHelp(helpTopics, 'rclone')[0].topic.id).toBe('sync');
    expect(searchHelp(helpTopics, 'toner')[0].topic.id).toBe('export');
    expect(searchHelp(helpTopics, 'scanned')[0].topic.id).toBe('troubleshooting');
    expect(searchHelp(helpTopics, 'replay')[0].topic.id).toBe('export');
    expect(searchHelp(helpTopics, 'lipstick')).toEqual([]);
  });

  it('searches text inside every platform tab and code block', () => {
    expect(searchHelp(helpTopics, 'GoogleDriveSetup.exe')[0].topic.id).toBe('sync-setup');
    expect(searchHelp(helpTopics, 'available offline')[0].topic.id).toBe('sync-setup');
    const systemd = searchHelp(helpTopics, 'systemd').map((result) => result.topic.id);
    expect(systemd.slice(0, 2).sort()).toEqual(['sync-setup', 'sync-troubleshooting']);
    const windows = searchHelp(helpTopics, 'GoogleDrive.pkg');
    expect(windows.some((result) => result.topic.id === 'sync-setup')).toBe(true);
    const remote = searchHelp(helpTopics, 'starnote');
    expect(remote.some((result) => result.topic.id === 'sync-setup')).toBe(true);
    expect(topicText(helpTopics.find((topic) => topic.id === 'sync-setup')!)).toContain(
      'rclone config create starnote',
    );
  });

  it("detects the reader's platform from the user agent", () => {
    expect(helpPlatformFromUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('windows');
    expect(helpPlatformFromUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)')).toBe(
      'macos',
    );
    expect(helpPlatformFromUserAgent('Mozilla/5.0 (X11; Linux x86_64)')).toBe('linux');
    expect(helpPlatformFromUserAgent('')).toBe('linux');
  });

  it('needs every typed word to appear in a topic', () => {
    const results = searchHelp(helpTopics, 'sync ring');
    expect(results.length).toBeGreaterThan(0);
    for (const result of results) expect(topicText(result.topic).toLowerCase()).toContain('ring');
    expect(searchHelp(helpTopics, 'sync xylophone')).toEqual([]);
  });

  it('matches keyboard shortcuts written with punctuation', () => {
    expect(searchHelp(helpTopics, 'ctrl+g')[0].topic.id).toBe('shortcuts');
  });

  it('returns a snippet around the matching words', () => {
    const [result] = searchHelp(helpTopics, 'toner');
    expect(result.snippet.toLowerCase()).toContain('toner');
    expect(result.snippet.length).toBeLessThanOrEqual(170);
  });

  it('returns nothing for an empty or punctuation-only query', () => {
    expect(searchHelp(helpTopics, '')).toEqual([]);
    expect(searchHelp(helpTopics, '   ')).toEqual([]);
    expect(searchHelp(helpTopics, '???')).toEqual([]);
  });

  it('keeps title matches above body-only matches', () => {
    const results = searchHelp(helpTopics, 'theme');
    expect(results[0].topic.id).toBe('colours');
  });
});
