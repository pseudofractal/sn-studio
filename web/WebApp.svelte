<script lang="ts">
  import { appearance } from '../src/lib/appearance.svelte';
  import { helpGroups, helpTopics } from '../src/lib/help/content';
  import { helpPath } from '../src/lib/help/routes';
  import { siteUrl } from '../src/lib/platform';
  import type { HelpGroupId, HelpTopicId } from '../src/lib/help/types';
  import Viewer from '../src/App.svelte';
  import SiteShell from './components/SiteShell.svelte';
  import HomePage from './pages/HomePage.svelte';
  import HelpPage from './pages/HelpPage.svelte';
  import DownloadPage from './pages/DownloadPage.svelte';

  type ResolvedRoute =
    | { page: 'home'; path: string }
    | { page: 'viewer'; path: string }
    | { page: 'help'; path: string; group: HelpGroupId; topic: HelpTopicId }
    | { page: 'download'; path: string; tab: 'download' | 'changelog' }
    | { page: 'not-found'; path: string };

  function currentPath(): string {
    const base = import.meta.env.BASE_URL || '/';
    const prefix = base.endsWith('/') ? base : `${base}/`;
    const pathname = window.location.pathname;
    if (pathname === prefix.slice(0, -1)) return '/';
    const relative = pathname.startsWith(prefix)
      ? pathname.slice(prefix.length)
      : pathname.replace(/^\/+/, '');
    const trimmed = relative.replace(/\/+$/, '');
    return trimmed ? `/${trimmed}` : '/';
  }

  function resolveRoute(): ResolvedRoute {
    const path = currentPath();
    if (path === '/') return { page: 'home', path };
    if (path === '/viewer') return { page: 'viewer', path };
    if (path === '/download') return { page: 'download', path, tab: 'download' };
    if (path === '/download/changelog') return { page: 'download', path, tab: 'changelog' };
    if (path === '/help') {
      history.replaceState(null, '', siteUrl('/help/start/overview'));
      return { page: 'help', path: '/help/start/overview', group: 'start', topic: 'overview' };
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
            history.replaceState(null, '', siteUrl(helpPath(other.id)));
            return { page: 'help', path: helpPath(other.id), group: other.group, topic: other.id };
          }
        }
        const topic = topicInGroup ?? helpTopics.find((entry) => entry.group === group.id);
        if (topic) {
          if (!requestedTopic || topic.id !== requestedTopic) {
            history.replaceState(null, '', siteUrl(helpPath(topic.id)));
          }
          return { page: 'help', path: helpPath(topic.id), group: group.id, topic: topic.id };
        }
      }
      const knownTopic = helpTopics.find((entry) => entry.id === helpMatch[2]);
      if (knownTopic) {
        history.replaceState(null, '', siteUrl(helpPath(knownTopic.id)));
        return {
          page: 'help',
          path: helpPath(knownTopic.id),
          group: knownTopic.group,
          topic: knownTopic.id,
        };
      }
    }
    return { page: 'not-found', path };
  }

  const route = resolveRoute();

  $effect(() => {
    document.documentElement.dataset.theme = appearance.theme;
  });
</script>

{#if route.page === 'viewer'}
  <Viewer />
{:else if route.page === 'home'}
  <HomePage />
{:else if route.page === 'help'}
  <HelpPage group={route.group} topicId={route.topic} />
{:else if route.page === 'download'}
  <DownloadPage tab={route.tab} />
{:else}
  <SiteShell path={route.path}>
    <div class="not-found">
      <p class="kicker">404</p>
      <h1>Page not found</h1>
      <p class="muted">That page does not exist. Try the home page or the help pages.</p>
      <div class="actions">
        <a class="btn btn-primary" href={siteUrl('/')}>Home</a>
        <a class="btn" href={siteUrl('/help/start/overview')}>Help</a>
        <a class="btn" href={siteUrl('/viewer')}>Web viewer</a>
      </div>
    </div>
  </SiteShell>
{/if}

<style>
  .not-found {
    width: min(40rem, 100%);
    margin: 0 auto;
    padding: 4rem 1.25rem;
  }

  .kicker {
    margin: 0 0 0.4rem;
    color: var(--color-primary);
    font-weight: 650;
  }

  h1 {
    margin: 0 0 0.75rem;
    font-size: 2.2rem;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 1.25rem;
  }
</style>
