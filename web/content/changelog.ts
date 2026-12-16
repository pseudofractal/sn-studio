/**
 * Custom-written stable release notes. Nightly notes come from the commit list in the GitHub
 * prerelease body; this file is for the curated stable entries, in a style inspired by Zen
 * Browser's release notes.
 */
export interface ChangelogSection {
  title: string;
  tone?: 'highlight' | 'feature' | 'fix' | 'improvement' | 'note';
  items: { text: string; detail?: string }[];
}

export interface StableChangelogEntry {
  version: string;
  date: string;
  title: string;
  summary: string;
  sections: ChangelogSection[];
}

export const STABLE_CHANGELOG: readonly StableChangelogEntry[] = [
  {
    version: '2026.1216.0',
    date: '2026-12-16',
    title: 'First release',
    summary:
      'SN Studio arrives with a browser viewer, a download page with stable and nightly channels, and the help pages online.',
    sections: [
      {
        title: 'Highlights',
        tone: 'highlight',
        items: [
          {
            text: 'Open and read StarNote notebooks in the browser',
            detail:
              'Page thumbnails, contents, search, zoom, two-page view, dark pages and full screen work without installing anything.',
          },
          {
            text: 'Recolour, hide and restyle pages',
            detail:
              'Colour themes, Show and hide, template spacing and counts, cover pictures and cropping are available in the web viewer.',
          },
          {
            text: 'Print and export',
            detail:
              'Print on any paper size, or save PDF, PNG, layered SVG or JSON. Files stay on your device.',
          },
        ],
      },
      {
        title: 'Browser viewer',
        tone: 'feature',
        items: [
          { text: 'Recent notebooks with covers and the last page you read' },
          {
            text: 'Saved notebook copies live in versioned browser storage and can be cleared with Forget or Forget all',
          },
          { text: 'Presets, themes and interface preferences live in this browser only' },
        ],
      },
      {
        title: 'Desktop app',
        tone: 'feature',
        items: [
          { text: 'Writing and editing with the pen bar, undo and redo, layers and conflicts' },
          { text: 'Follow StarNote’s Google Drive sync folder on Windows, macOS and Linux' },
          { text: 'Save changes back to .note and export whole notebooks' },
        ],
      },
      {
        title: 'Under the hood',
        tone: 'improvement',
        items: [
          {
            text: 'Dated versions, stable and nightly channels, and migration-safe browser storage',
          },
        ],
      },
    ],
  },
];
