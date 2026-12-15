import { describe, expect, it } from 'vitest';
import {
  DEFAULT_TEMPLATE_SPACING,
  MAX_TEMPLATE_COUNT,
  MAX_TEMPLATE_SPACING,
  MIN_TEMPLATE_LINES,
  MIN_TEMPLATE_SPACING,
  defaultSettings,
  normaliseSettings,
} from '../src/lib/edit/settings';

describe('view settings', () => {
  it('shows cover pictures and the template background by default', () => {
    const settings = defaultSettings();
    expect(settings.show.template).toBe(true);
    expect(settings.show.coverPictures).toBe(true);
  });

  it('treats an older preset with one Template switch as both layers', () => {
    const hidden = normaliseSettings({ show: { template: false } });
    expect(hidden.show.template).toBe(false);
    expect(hidden.show.coverPictures).toBe(false);

    const shown = normaliseSettings({ show: { template: true } });
    expect(shown.show.template).toBe(true);
    expect(shown.show.coverPictures).toBe(true);
  });

  it('keeps the two switches independent in new presets', () => {
    const settings = normaliseSettings({ show: { template: true, coverPictures: false } });
    expect(settings.show.template).toBe(true);
    expect(settings.show.coverPictures).toBe(false);
  });
});

describe('template settings', () => {
  it('starts with the note spacing and spacing sizing', () => {
    const template = defaultSettings().template;
    expect(template.mode).toBe('original');
    expect(template.sizing).toBe('spacing');
    expect(template.useNoteSpacing).toBe(true);
    expect(template.spacing).toEqual({
      horizontal: DEFAULT_TEMPLATE_SPACING,
      vertical: DEFAULT_TEMPLATE_SPACING,
    });
    expect(template.count).toEqual({ lines: 60, columns: 42, rows: 60 });
  });

  it('reads an older single spacing as both axes', () => {
    const custom = normaliseSettings({ template: { mode: 'grid', spacing: 88.8 } });
    expect(custom.template.sizing).toBe('spacing');
    expect(custom.template.useNoteSpacing).toBe(false);
    expect(custom.template.spacing).toEqual({ horizontal: 88.8, vertical: 88.8 });

    const noteSpacing = normaliseSettings({ template: { mode: 'grid', spacing: null } });
    expect(noteSpacing.template.useNoteSpacing).toBe(true);
    expect(noteSpacing.template.spacing).toEqual({
      horizontal: DEFAULT_TEMPLATE_SPACING,
      vertical: DEFAULT_TEMPLATE_SPACING,
    });
  });

  it('keeps new per-axis spacing and counts', () => {
    const settings = normaliseSettings({
      template: {
        mode: 'grid',
        sizing: 'count',
        useNoteSpacing: false,
        spacing: { horizontal: 100, vertical: 200 },
        count: { lines: 5, columns: 7, rows: 9 },
      },
    });
    expect(settings.template.sizing).toBe('count');
    expect(settings.template.useNoteSpacing).toBe(false);
    expect(settings.template.spacing).toEqual({ horizontal: 100, vertical: 200 });
    expect(settings.template.count).toEqual({ lines: 5, columns: 7, rows: 9 });
  });

  it('does not treat a new count preset without spacing as an old one', () => {
    const settings = normaliseSettings({
      template: { mode: 'grid', sizing: 'count', count: { lines: 3, columns: 4, rows: 5 } },
    });
    expect(settings.template.sizing).toBe('count');
    expect(settings.template.useNoteSpacing).toBe(true);
    expect(settings.template.count).toEqual({ lines: 3, columns: 4, rows: 5 });
  });

  it('clamps spacing and counts', () => {
    const settings = normaliseSettings({
      template: {
        mode: 'dots',
        spacing: { horizontal: 0, vertical: 999 },
        count: { lines: 1, columns: 0, rows: 999 },
      },
    });
    expect(settings.template.spacing).toEqual({
      horizontal: MIN_TEMPLATE_SPACING,
      vertical: MAX_TEMPLATE_SPACING,
    });
    expect(settings.template.count).toEqual({
      lines: MIN_TEMPLATE_LINES,
      columns: 1,
      rows: MAX_TEMPLATE_COUNT,
    });
  });
});
