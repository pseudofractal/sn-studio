/**
 * `group/topic` folders for the website's help pages. Kept as plain data so the Vite config can
 * emit a page at every route without loading the app's TypeScript help modules; a test in
 * `tests/webSite.test.ts` checks the list against the help content.
 */
export const HELP_ROUTE_FOLDERS = [
  'start/overview',
  'start/shortcuts',
  'start/start-page',
  'start/around',
  'start/reading',
  'sync/sync',
  'sync/sync-setup',
  'sync/sync-troubleshooting',
  'work/edits',
  'work/conflicts',
  'more/writing',
  'more/export',
  'more/formats',
  'more/colours',
  'care/files',
  'care/troubleshooting',
] as const;
