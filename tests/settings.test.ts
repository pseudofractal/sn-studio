import { describe, expect, it } from 'vitest';
import { defaultSettings, normaliseSettings } from '../src/lib/edit/settings';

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
