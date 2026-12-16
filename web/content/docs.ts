import { DOCS_PATHS, type DocsPageId } from '../lib/docs-routes';

export interface DocsPageMeta {
  id: DocsPageId;
  path: string;
  title: string;
  navTitle: string;
  summary: string;
}

export const DOCS_PAGES: readonly DocsPageMeta[] = [
  {
    id: 'overview',
    path: DOCS_PATHS.overview,
    title: 'Documentation',
    navTitle: 'Overview',
    summary: 'How SN Studio works and what a StarNote notebook contains.',
  },
  {
    id: 'how-it-works',
    path: DOCS_PATHS['how-it-works'],
    title: 'How the app works',
    navTitle: 'How the app works',
    summary:
      'The desktop app, browser viewer, reading pipeline, edits, sync, export and local storage.',
  },
  {
    id: 'note-format',
    path: DOCS_PATHS['note-format'],
    title: 'The StarNote .note format',
    navTitle: 'The .note format',
    summary:
      'An unofficial guide to the archive, records, points files, templates and objects inside a StarNote notebook.',
  },
];

export function docsMeta(id: DocsPageId): DocsPageMeta {
  return DOCS_PAGES.find((page) => page.id === id) ?? DOCS_PAGES[0];
}
