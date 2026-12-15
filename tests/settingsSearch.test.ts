import { describe, expect, it } from 'vitest';
import {
  searchSettings,
  SETTINGS_ENTRIES,
  SETTINGS_TABS,
  settingsTabLabel,
} from '../src/lib/settingsSearch';

describe('settings search', () => {
  it('has the seven tabs in order and finds each entry in a real tab', () => {
    expect(SETTINGS_TABS.map((tab) => tab.label)).toEqual([
      'Appearance',
      'Reading',
      'Folders',
      'Sync',
      'Writing',
      'Start page',
      'Panels',
    ]);
    const tabs = new Set(SETTINGS_TABS.map((tab) => tab.id));
    expect(new Set(SETTINGS_ENTRIES.map((entry) => entry.id)).size).toBe(SETTINGS_ENTRIES.length);
    for (const entry of SETTINGS_ENTRIES) {
      expect(tabs.has(entry.tab), entry.id).toBe(true);
      expect(entry.title.length).toBeGreaterThan(0);
      expect(entry.description.length).toBeGreaterThan(0);
      expect(entry.keywords.length).toBeGreaterThan(0);
    }
    expect(settingsTabLabel('reading')).toBe('Reading');
  });

  it('finds settings by fuzzy name, description and keywords', () => {
    expect(searchSettings('theme')[0].id).toBe('theme');
    expect(searchSettings('finger')[0].id).toBe('finger-writing');
    expect(searchSettings('scale')[0].id).toBe('interface-size');
    expect(searchSettings('sync on open')[0].id).toBe('sync-on-open');
    expect(searchSettings('recent')[0].id).toBe('recent-notebooks');
    expect(searchSettings('journal')[0].id).toBe('save-folder');
    expect(searchSettings('thumbnails')[0].id).toBe('reading-side-bar');
    expect(searchSettings('night')[0].id).toBe('reading-dark-pages');
    expect(searchSettings('spread')[0].id).toBe('reading-two-pages');
    expect(searchSettings('continuous')[0].id).toBe('reading-scroll');
    expect(searchSettings('bigger buttons')[0].id).toBe('interface-size');
    expect(searchSettings('forget history')[0].id).toBe('recent-notebooks');
    expect(searchSettings('interfce')).toContainEqual(
      expect.objectContaining({ id: 'interface-size' }),
    );
  });

  it('finds all four folders', () => {
    const ids = searchSettings('folder').map((entry) => entry.id);
    expect(ids).toEqual(
      expect.arrayContaining(['sync-folder', 'star-note-folder', 'save-folder', 'export-folder']),
    );
  });

  it('returns no results for an empty query or a missing word', () => {
    expect(searchSettings('')).toEqual([]);
    expect(searchSettings('   ')).toEqual([]);
    expect(searchSettings('xylophone')).toEqual([]);
  });

  it('returns entries with the anchors the dialog scrolls to', () => {
    for (const query of ['folder', 'reading', 'size', 'sync', 'writing', 'panel']) {
      for (const entry of searchSettings(query)) {
        expect(entry.id).toMatch(/^[a-z][a-z0-9-]*$/);
      }
    }
  });
});
