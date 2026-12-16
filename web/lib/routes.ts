import { helpGroups, helpTopics } from '../../src/lib/help/content';
import { helpPath } from '../../src/lib/help/routes';
import type { HelpGroupId, HelpTopicId } from '../../src/lib/help/types';
import { DOCS_PATHS, type DocsPageId } from './docs-routes';

/** A resolved website route; `path` is always canonical (the path shown in the address bar). */
export type SiteRoute =
  | { page: 'home'; path: string }
  | { page: 'viewer'; path: string }
  | { page: 'help'; path: string; group: HelpGroupId; topic: HelpTopicId }
  | { page: 'docs'; path: string; doc: DocsPageId }
  | { page: 'download'; path: string; tab: 'download' | 'changelog' }
  | { page: 'privacy'; path: string }
  | { page: 'terms'; path: string }
  | { page: 'not-found'; path: string };

export interface RouteResolution {
  route: SiteRoute;
  /** Set when the address should be replaced with the canonical route, such as `/help`. */
  redirect?: string;
}

/** The route path inside the deployment's base path (`/sn-studio/help` becomes `/help`). */
export function websitePath(pathname: string, base = '/'): string {
  const prefix = base.endsWith('/') ? base : `${base}/`;
  if (pathname === prefix.slice(0, -1)) return '/';
  const relative = pathname.startsWith(prefix)
    ? pathname.slice(prefix.length)
    : pathname.replace(/^\/+/, '');
  const trimmed = relative.replace(/\/+$/, '');
  return trimmed ? `/${trimmed}` : '/';
}

function topicRoute(topic: HelpTopicId): SiteRoute & { page: 'help' } {
  const known = helpTopics.find((entry) => entry.id === topic) ?? helpTopics[0];
  return {
    page: 'help',
    path: helpPath(known.id),
    group: known.group,
    topic: known.id,
  };
}

/** Resolve a location pathname, or an app path, to a route and any canonical redirect. */
export function resolveWebsiteRoute(pathname: string, base = '/'): RouteResolution {
  const path = websitePath(pathname, base);
  if (path === '/') return { route: { page: 'home', path } };
  if (path === '/viewer') return { route: { page: 'viewer', path } };
  if (path === '/privacy') return { route: { page: 'privacy', path } };
  if (path === '/terms') return { route: { page: 'terms', path } };
  if (path === '/download') {
    return { route: { page: 'download', path, tab: 'download' } };
  }
  if (path === '/download/changelog') {
    return { route: { page: 'download', path, tab: 'changelog' } };
  }
  if (path === '/docs') return { route: { page: 'docs', path, doc: 'overview' } };
  if (path === '/docs/how-it-works') {
    return { route: { page: 'docs', path: DOCS_PATHS['how-it-works'], doc: 'how-it-works' } };
  }
  if (path === '/docs/note-format') {
    return { route: { page: 'docs', path: DOCS_PATHS['note-format'], doc: 'note-format' } };
  }
  if (path === '/help') {
    const route = topicRoute('overview');
    return { route, redirect: route.path };
  }
  const helpMatch = /^\/help\/([^/]+)(?:\/([^/]+))?$/.exec(path);
  if (helpMatch) {
    const groupId = helpMatch[1] as HelpGroupId;
    const group = helpGroups.find((entry) => entry.id === groupId);
    if (group) {
      const requestedTopic = helpMatch[2] as HelpTopicId | undefined;
      const topicInGroup = helpTopics.find(
        (entry) => entry.group === group.id && entry.id === requestedTopic,
      );
      if (requestedTopic && !topicInGroup) {
        const other = helpTopics.find((entry) => entry.id === requestedTopic);
        if (other) {
          const route = topicRoute(other.id);
          return { route, redirect: route.path };
        }
      }
      const topic = topicInGroup ?? helpTopics.find((entry) => entry.group === group.id);
      if (topic) {
        const route = topicRoute(topic.id);
        return route.path === path ? { route } : { route, redirect: route.path };
      }
    }
    const knownTopic = helpTopics.find((entry) => entry.id === helpMatch[2]);
    if (knownTopic) {
      const route = topicRoute(knownTopic.id);
      return route.path === path ? { route } : { route, redirect: route.path };
    }
  }
  return { route: { page: 'not-found', path } };
}

/** True for an in-site link that the router should handle instead of the browser. */
export function isInternalWebsitePath(
  href: string,
  origin: string,
  base = '/',
  currentOrigin = origin,
): string | null {
  if (!href || href.startsWith('#')) return null;
  let url: URL;
  try {
    url = new URL(href, origin);
  } catch {
    return null;
  }
  if (url.origin !== currentOrigin) return null;
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  const prefix = base.endsWith('/') ? base : `${base}/`;
  if (!url.pathname.startsWith(prefix) && url.pathname !== prefix.slice(0, -1)) return null;
  return `${url.pathname}${url.search}`;
}
