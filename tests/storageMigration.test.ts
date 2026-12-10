import { describe, expect, it } from 'vitest';
import { migrateLegacyStorage } from '../src/lib/storageMigration';

function memoryStorage(entries: Record<string, string>): Storage {
  const values = new Map(Object.entries(entries));
  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (index) => [...values.keys()][index] ?? null,
    removeItem: (key) => void values.delete(key),
    setItem: (key, value) => void values.set(key, value),
  };
}

describe('migrateLegacyStorage', () => {
  it('copies settings saved under the old name', () => {
    const storage = memoryStorage({
      'inkstar.themes': '[{"name":"Mine"}]',
      'inkstar.theme': 'latte',
      'inkstar.panel': '320',
    });
    expect(migrateLegacyStorage(storage)).toEqual(['themes', 'theme']);
    expect(storage.getItem('sn-studio.themes')).toBe('[{"name":"Mine"}]');
    expect(storage.getItem('sn-studio.theme')).toBe('latte');
    expect(storage.getItem('sn-studio.panel')).toBeNull();
    expect(storage.getItem('inkstar.themes')).toBe('[{"name":"Mine"}]');
  });

  it('never overwrites a current setting and copies nothing a second time', () => {
    const storage = memoryStorage({ 'inkstar.print': '{"old":1}', 'sn-studio.print': '{"new":1}' });
    expect(migrateLegacyStorage(storage)).toEqual([]);
    expect(storage.getItem('sn-studio.print')).toBe('{"new":1}');
  });
});
