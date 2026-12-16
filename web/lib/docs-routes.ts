/** Documentation page IDs and paths. Plain data so the Vite config can emit every route. */
export type DocsPageId = 'overview' | 'how-it-works' | 'note-format';

export const DOCS_PATHS: Record<DocsPageId, string> = {
  overview: '/docs',
  'how-it-works': '/docs/how-it-works',
  'note-format': '/docs/note-format',
};

export const DOCS_ROUTE_FOLDERS = ['docs', 'docs/how-it-works', 'docs/note-format'] as const;
