/** Version-7 UUIDs: the names of sync change sets and journal entries, which start with a time. */

export const UUID7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * The Unix time in ms a version-7 UUID starts with: its first 48 bits, which are the first two
 * groups of hex digits (8 and 4).
 */
export function uuid7TimeMs(id: string): number {
  const [first = '', second = ''] = id.split('-');
  return parseInt(first + second, 16);
}
