<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { helpTopics } from '../src/lib/help/content';
  import type { HelpGroupId, HelpTopicId } from '../src/lib/help/types';
  import { appearance } from '../src/lib/appearance.svelte';
  import { siteUrl } from '../src/lib/platform';
  import Viewer from '../src/App.svelte';
  import SiteShell from './components/SiteShell.svelte';
  import HomePage from './pages/HomePage.svelte';
  import HelpPage from './pages/HelpPage.svelte';
  import DownloadPage from './pages/DownloadPage.svelte';
  import DocsPage from './pages/DocsPage.svelte';
  import PrivacyPage from './pages/PrivacyPage.svelte';
  import TermsPage from './pages/TermsPage.svelte';
  import { docsMeta } from './content/docs';
  import type { DocsPageId } from './lib/docs-routes';
  import { isInternalWebsitePath, resolveWebsiteRoute, type SiteRoute } from './lib/routes';

  type PageKey = SiteRoute['page'];

  const BASE = import.meta.env.BASE_URL || '/';
  const PREFETCH_PATHS = [
    '/',
    '/viewer',
    '/help',
    '/download',
    '/docs',
    '/privacy',
    '/terms',
  ] as const;

  const initialResolution = resolveWebsiteRoute(window.location.pathname, BASE);
  const initialRoute = initialResolution.route;
  if (initialResolution.redirect) {
    history.replaceState(null, '', siteUrl(initialResolution.redirect));
  }

  let route = $state<SiteRoute>(initialRoute);
  let helpRoute = $state<{ group: HelpGroupId; topic: HelpTopicId }>(
    initialRoute.page === 'help'
      ? { group: initialRoute.group, topic: initialRoute.topic }
      : { group: 'start', topic: 'overview' },
  );
  let downloadTab = $state<'download' | 'changelog'>(
    initialRoute.page === 'download' ? initialRoute.tab : 'download',
  );
  let docsPage = $state<DocsPageId>(initialRoute.page === 'docs' ? initialRoute.doc : 'overview');

  /*
   * Pages stay mounted once visited (and the main tabs are mounted in idle time after the first
   * paint), so switching tabs is a swap of hidden panes. Viewer state, help search and the selected
   * download platform/channel all survive a visit to another page.
   */
  let visited = $state<Record<PageKey, boolean>>({
    home: initialRoute.page === 'home',
    viewer: initialRoute.page === 'viewer',
    help: initialRoute.page === 'help',
    docs: initialRoute.page === 'docs',
    download: initialRoute.page === 'download',
    privacy: initialRoute.page === 'privacy',
    terms: initialRoute.page === 'terms',
    'not-found': initialRoute.page === 'not-found',
  });

  const scrollByPath = new Map<string, number>();

  function applyRoute(next: SiteRoute): void {
    const previous = route;
    if (previous.page !== 'viewer' && previous.path !== next.path) {
      scrollByPath.set(previous.path, window.scrollY);
    }
    route = next;
    if (next.page === 'help') {
      helpRoute = { group: next.group, topic: next.topic };
    } else if (next.page === 'download') {
      downloadTab = next.tab;
    } else if (next.page === 'docs') {
      docsPage = next.doc;
    }
    visited[next.page] = true;
    const scrollTop = next.page === 'viewer' ? 0 : (scrollByPath.get(next.path) ?? 0);
    void tick().then(() => window.scrollTo(0, scrollTop));
  }

  function previewRoute(path: string): SiteRoute {
    return resolveWebsiteRoute(path, BASE).route;
  }

  /** Mount a tab's page ahead of a click; called on nav hover/focus and in idle time. */
  function prefetchPath(path: string): void {
    visited[previewRoute(path).page] = true;
  }

  function navigate(path: string, replace = false): void {
    const resolution = resolveWebsiteRoute(path, BASE);
    const next = resolution.route;
    const samePage =
      next.page === route.page &&
      next.path === route.path &&
      (next.page !== 'help' || (helpRoute.group === next.group && helpRoute.topic === next.topic));
    if (samePage) return;
    const canonical = resolution.redirect ?? next.path;
    if (replace) history.replaceState(null, '', siteUrl(canonical));
    else history.pushState({ site: true }, '', siteUrl(canonical));
    applyRoute(next);
  }

  function onPopState(): void {
    const resolution = resolveWebsiteRoute(window.location.pathname, BASE);
    if (resolution.redirect) {
      history.replaceState(null, '', siteUrl(resolution.redirect));
    }
    applyRoute(resolution.route);
  }

  function onSiteNavigate(event: Event): void {
    const path = (event as CustomEvent<string>).detail;
    if (typeof path === 'string' && path.startsWith('/')) navigate(path);
  }

  function onClick(event: MouseEvent): void {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    const target = event.target;
    if (!(target instanceof Element)) return;
    const anchor = target.closest('a');
    if (!anchor) return;
    if (anchor.target && anchor.target !== '_self') return;
    if (anchor.hasAttribute('download')) return;
    const path = isInternalWebsitePath(anchor.href, window.location.origin, BASE);
    if (!path) return;
    event.preventDefault();
    navigate(path);
  }

  onMount(() => {
    window.addEventListener('popstate', onPopState);
    window.addEventListener('click', onClick);
    window.addEventListener('sn-site-navigate', onSiteNavigate);
    let idleId: number | undefined;
    let timeoutId: number | undefined;
    const prefetchAll = () => {
      for (const path of PREFETCH_PATHS) prefetchPath(path);
    };
    if (typeof window.requestIdleCallback === 'function') {
      idleId = window.requestIdleCallback(prefetchAll, { timeout: 900 });
    } else {
      timeoutId = window.setTimeout(prefetchAll, 250);
    }
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('click', onClick);
      window.removeEventListener('sn-site-navigate', onSiteNavigate);
      if (idleId !== undefined) window.cancelIdleCallback(idleId);
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    };
  });

  $effect(() => {
    document.documentElement.dataset.theme = appearance.theme;
  });

  $effect(() => {
    let title = 'SN Studio';
    if (route.page === 'help') {
      const topic = helpTopics.find((entry) => entry.id === helpRoute.topic);
      title = `${topic?.title ?? 'Help'} | Help | SN Studio`;
    } else if (route.page === 'docs') {
      title = `${docsMeta(docsPage).title} | Docs | SN Studio`;
    } else if (route.page === 'download') {
      title = route.tab === 'changelog' ? 'Changelog | SN Studio' : 'Download | SN Studio';
    } else if (route.page === 'viewer') {
      title = 'Viewer | SN Studio';
    } else if (route.page === 'privacy') {
      title = 'Privacy policy | SN Studio';
    } else if (route.page === 'terms') {
      title = "StarNote's terms | SN Studio";
    } else if (route.page === 'not-found') {
      title = 'Page not found | SN Studio';
    }
    document.title = title;
  });

  const shellPath = $derived(route.page === 'viewer' ? '/viewer' : route.path);
</script>

<div class="web-app">
  <div class="viewer-pane" hidden={route.page !== 'viewer'}>
    {#if visited.viewer}
      <Viewer active={route.page === 'viewer'} />
    {/if}
  </div>

  <div class="site-pane" hidden={route.page === 'viewer'}>
    <SiteShell path={shellPath} onPrefetch={prefetchPath}>
      {#if visited.home}
        <div class="route-pane" hidden={route.page !== 'home'}>
          <HomePage />
        </div>
      {/if}
      {#if visited.help}
        <div class="route-pane" hidden={route.page !== 'help'}>
          <HelpPage group={helpRoute.group} topicId={helpRoute.topic} />
        </div>
      {/if}
      {#if visited.docs}
        <div class="route-pane" hidden={route.page !== 'docs'}>
          <DocsPage page={docsPage} />
        </div>
      {/if}
      {#if visited.download}
        <div class="route-pane" hidden={route.page !== 'download'}>
          <DownloadPage tab={downloadTab} />
        </div>
      {/if}
      {#if visited.privacy}
        <div class="route-pane" hidden={route.page !== 'privacy'}>
          <PrivacyPage />
        </div>
      {/if}
      {#if visited.terms}
        <div class="route-pane" hidden={route.page !== 'terms'}>
          <TermsPage />
        </div>
      {/if}
      {#if visited['not-found']}
        <div class="route-pane" hidden={route.page !== 'not-found'}>
          <div class="not-found site-page">
            <p class="code">404</p>
            <h1>Page not found.</h1>
            <p class="lead">
              That page does not exist. Try the home page, documentation or help pages.
            </p>
            <div class="actions">
              <a class="site-button is-primary" href={siteUrl('/')}>Home</a>
              <a class="site-button" href={siteUrl('/docs')}>Docs</a>
              <a class="site-button" href={siteUrl('/privacy')}>Privacy</a>
              <a class="site-button" href={siteUrl('/terms')}>StarNote terms</a>
              <a class="site-button" href={siteUrl('/help/start/overview')}>Help</a>
              <a class="site-button" href={siteUrl('/viewer')}>Open the viewer</a>
            </div>
          </div>
        </div>
      {/if}
    </SiteShell>
  </div>
</div>

<style>
  .web-app {
    height: 100%;
  }

  .viewer-pane {
    height: 100%;
  }

  /* Pages that are loaded behind the current one must take no space and no clicks. */
  .viewer-pane[hidden],
  .site-pane[hidden],
  .route-pane[hidden] {
    display: none !important;
  }

  .not-found {
    padding-top: clamp(4rem, 12vw, 8rem);
    padding-bottom: 6rem;
  }

  .code {
    margin: 0 0 0.75rem;
    color: var(--site-accent);
    font-family: var(--site-mono);
    font-weight: 600;
  }

  h1 {
    margin: 0 0 0.85rem;
    font-size: clamp(2.8rem, 6vw, 5rem);
    font-weight: 800;
    line-height: 1;
    letter-spacing: -0.055em;
  }

  .lead {
    margin: 0;
    max-width: 44ch;
    color: var(--site-muted);
    font-size: 1.1rem;
    line-height: 1.55;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.65rem;
    margin-top: 1.75rem;
  }
</style>
