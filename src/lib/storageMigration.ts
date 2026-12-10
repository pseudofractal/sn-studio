import { APP_SLUG } from './brand';

/** The app was called Inkstar before it became SN Studio and stored its settings under this prefix. */
const LEGACY_SLUG = 'inkstar';
/** Settings worth keeping. The old `inkstar.panel` width preference was replaced by `layout`. */
const CARRIED_KEYS = ['presets', 'print', 'themes', 'theme', 'layout'] as const;

/**
 * Copy settings saved under the old name to the current keys, once. A key that already exists
 * under the current name is never overwritten, so running this on every start is harmless. The old
 * keys are left in place so an older copy of the app keeps working.
 *
 * @returns the keys (without prefix) that were copied.
 */
export function migrateLegacyStorage(storage: Storage): string[] {
  const copied: string[] = [];
  for (const key of CARRIED_KEYS) {
    const currentKey = `${APP_SLUG}.${key}`;
    const legacyValue = storage.getItem(`${LEGACY_SLUG}.${key}`);
    const alreadyMigrated = storage.getItem(currentKey) !== null;
    if (legacyValue === null || alreadyMigrated) continue;
    storage.setItem(currentKey, legacyValue);
    copied.push(key);
  }
  return copied;
}
