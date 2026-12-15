/**
 * What the Settings search finds: every tab and every setting in it, with the words people might
 * type for it. Results keep the tab and the anchor to scroll to, so clicking one opens the right
 * tab and lands on the control rather than only on the tab.
 */
import { fuzzyScore } from './fuzzy';

export type SettingsTabId =
  'appearance' | 'reading' | 'folders' | 'sync' | 'writing' | 'start-page' | 'panels';

export interface SettingsTabInfo {
  id: SettingsTabId;
  label: string;
  summary: string;
}

export const SETTINGS_TABS: readonly SettingsTabInfo[] = [
  {
    id: 'appearance',
    label: 'Appearance',
    summary: 'Theme and interface size for the whole app.',
  },
  {
    id: 'reading',
    label: 'Reading',
    summary: 'How pages open and read: side bar, scrolling, two pages and dark pages.',
  },
  {
    id: 'folders',
    label: 'Folders',
    summary: 'Where SN Studio reads your StarNote folder, keeps your edits and opens exports.',
  },
  {
    id: 'sync',
    label: 'Sync',
    summary: 'How notebooks from the StarNote folder are checked for new files.',
  },
  {
    id: 'writing',
    label: 'Writing',
    summary: 'How fingers and styluses write on the page.',
  },
  {
    id: 'start-page',
    label: 'Start page',
    summary: 'What the start page remembers and offers to reopen.',
  },
  {
    id: 'panels',
    label: 'Panels',
    summary: 'Widths of the side bar and the studio panels.',
  },
];

export interface SettingsEntry {
  /** The DOM id of the setting to scroll to when this result is picked. */
  id: string;
  tab: SettingsTabId;
  title: string;
  description: string;
  /** Words not shown in the title or description that should find this setting. */
  keywords: string[];
}

export const SETTINGS_ENTRIES: readonly SettingsEntry[] = [
  {
    id: 'theme',
    tab: 'appearance',
    title: 'Theme',
    description: 'Match the system, or keep the dark or light theme.',
    keywords: [
      'appearance',
      'dark',
      'light',
      'system',
      'mocha',
      'latte',
      'colour',
      'color',
      'scheme',
    ],
  },
  {
    id: 'interface-size',
    tab: 'appearance',
    title: 'Interface size',
    description: 'Make text, buttons, panels and dialogs larger or smaller.',
    keywords: ['zoom', 'scale', 'bigger', 'smaller', 'larger', 'accessibility', 'ui', 'font size'],
  },
  {
    id: 'reading-side-bar',
    tab: 'reading',
    title: 'Show the side bar',
    description: 'Show or hide pages, contents and search beside the notebook.',
    keywords: ['sidebar', 'rail', 'thumbnails', 'pages', 'contents', 'search', 'panel'],
  },
  {
    id: 'reading-scroll',
    tab: 'reading',
    title: 'Scroll through pages',
    description: 'Show the notebook as one scrolling column, or one page at a time.',
    keywords: ['continuous', 'scroll', 'page by page', 'single page', 'reading'],
  },
  {
    id: 'reading-two-pages',
    tab: 'reading',
    title: 'Two pages side by side',
    description: 'Show pages in pairs, like an open book.',
    keywords: ['spread', 'book', 'double page', 'reading', 'layout'],
  },
  {
    id: 'reading-dark-pages',
    tab: 'reading',
    title: 'Dark pages',
    description: 'Invert page colours on screen for reading at night.',
    keywords: ['night', 'dark mode', 'invert', 'reading', 'screen', 'colour', 'color'],
  },
  {
    id: 'sync-folder',
    tab: 'folders',
    title: 'StarNote sync folder',
    description: 'The copy of your Google Drive StarNote folder on this computer.',
    keywords: ['drive', 'google drive', 'rclone', 'sync', 'folder', 'choose', 'change', 'show'],
  },
  {
    id: 'star-note-folder',
    tab: 'folders',
    title: 'StarNote folder',
    description: 'The folder holding sync/ and StarNote’s backups.',
    keywords: ['backup', 'sync', 'folder', 'show', 'pdf export'],
  },
  {
    id: 'save-folder',
    tab: 'folders',
    title: 'Where your edits are kept',
    description: 'The journal and dated .note copies of your edits.',
    keywords: ['journal', 'save', 'edits', 'folder', 'backup', 'copy', 'choose', 'change'],
  },
  {
    id: 'export-folder',
    tab: 'folders',
    title: 'Exports and PDFs',
    description: 'Where save dialogs open for exports, prints and themes.',
    keywords: ['export', 'print', 'pdf', 'folder', 'save dialog', 'choose', 'change'],
  },
  {
    id: 'sync-on-open',
    tab: 'sync',
    title: 'Check for new files when a synced notebook opens',
    description: 'On Linux with rclone, check Google Drive as soon as a synced notebook opens.',
    keywords: ['sync', 'automatic', 'auto', 'open', 'rclone', 'drive', 'check', 'copy'],
  },
  {
    id: 'finger-writing',
    tab: 'writing',
    title: 'Write with fingers too',
    description: 'Draw with a finger instead of only moving the page.',
    keywords: ['touch', 'finger', 'stylus', 'pen', 'writing', 'drawing', 'hand'],
  },
  {
    id: 'recent-notebooks',
    tab: 'start-page',
    title: 'Recent notebooks',
    description: 'Keep a shelf of notebooks on the start page, with Forget all.',
    keywords: ['start page', 'recent', 'history', 'shelf', 'continue', 'forget', 'clear', 'cover'],
  },
  {
    id: 'panel-widths',
    tab: 'panels',
    title: 'Panel widths',
    description: 'Reset the widths of the side bar and studio panels.',
    keywords: ['resize', 'sidebar', 'studio', 'panels', 'reset', 'width', 'drag'],
  },
];

/**
 * Settings matching `query` by fuzzy search, best first; an empty query has no results.
 *
 * Each typed word is matched against the title, description and keywords separately, so "night"
 * finds the dark-pages description rather than scattering its letters across "appearance" and
 * "light". Every word has to match at least one field.
 */
export function searchSettings(query: string): SettingsEntry[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const results: { entry: SettingsEntry; index: number; score: number }[] = [];
  SETTINGS_ENTRIES.forEach((entry, index) => {
    const fields = [entry.title, entry.description, ...entry.keywords];
    let total = 0;
    for (const word of words) {
      let best: number | null = null;
      for (const field of fields) {
        const score = fuzzyScore(word, field);
        if (score !== null && (best === null || score > best)) best = score;
      }
      if (best === null) return;
      total += best;
    }
    results.push({ entry, index, score: total });
  });
  return results
    .sort((first, second) => second.score - first.score || first.index - second.index)
    .map(({ entry }) => entry);
}

export function settingsTabLabel(id: SettingsTabId): string {
  return SETTINGS_TABS.find((tab) => tab.id === id)?.label ?? id;
}
