<script lang="ts">
  import type { Snippet } from 'svelte';
  import { Moon, Sun } from '@lucide/svelte';
  import { APP_NAME, DISCLAIMER } from '../../src/lib/brand';
  import { appearance } from '../../src/lib/appearance.svelte';
  import { siteUrl } from '../../src/lib/platform';
  import Logo from '../../src/components/Logo.svelte';

  const {
    path,
    onPrefetch,
    children,
  }: {
    path: string;
    onPrefetch?: (path: string) => void;
    children: Snippet;
  } = $props();

  const links = [
    { href: '/', label: 'Home', match: (value: string) => value === '/' },
    { href: '/viewer', label: 'Viewer', match: (value: string) => value.startsWith('/viewer') },
    { href: '/docs', label: 'Docs', match: (value: string) => value.startsWith('/docs') },
    { href: '/help', label: 'Help', match: (value: string) => value.startsWith('/help') },
    {
      href: '/download',
      label: 'Download',
      match: (value: string) => value.startsWith('/download'),
    },
  ];
</script>

<div class="site">
  <header class="site-header">
    <div class="site-header-inner">
      <a class="brand" href={siteUrl('/')} aria-label={`${APP_NAME} home`}>
        <Logo theme={appearance.theme} class="brand-logo" />
        <span>{APP_NAME}</span>
      </a>
      <nav class="site-nav" aria-label="Website">
        {#each links as link (link.href)}
          <a
            class={['nav-link', link.match(path) && 'is-active']}
            href={siteUrl(link.href)}
            aria-current={link.match(path) ? 'page' : undefined}
            onpointerenter={() => onPrefetch?.(link.href)}
            onfocus={() => onPrefetch?.(link.href)}
          >
            {link.label}
          </a>
        {/each}
        <a
          class="nav-link nav-external"
          href="https://github.com/pseudofractal/sn-studio"
          target="_blank"
          rel="noopener noreferrer"
        >
          GitHub
        </a>
      </nav>
      <button
        class="theme-toggle"
        onclick={() => appearance.toggle()}
        aria-label={appearance.theme === 'mocha' ? 'Use light theme' : 'Use dark theme'}
        title={appearance.theme === 'mocha' ? 'Use light theme' : 'Use dark theme'}
      >
        {#if appearance.theme === 'mocha'}<Sun size={18} />{:else}<Moon size={18} />{/if}
      </button>
    </div>
  </header>

  <main class="site-main">
    {@render children()}
  </main>

  <footer class="site-footer">
    <div class="site-footer-inner">
      <div class="footer-brand">
        <Logo theme={appearance.theme} class="footer-logo" />
        <span>{APP_NAME}</span>
      </div>
      <p class="footer-disclaimer">{DISCLAIMER}</p>
      <p class="footer-links">
        <a href={siteUrl('/viewer')}>Viewer</a>
        <a href={siteUrl('/docs')}>Docs</a>
        <a href={siteUrl('/help/start/overview')}>Help</a>
        <a href={siteUrl('/download')}>Download</a>
        <a href={siteUrl('/privacy')}>Privacy</a>
        <a href={siteUrl('/terms')}>StarNote terms</a>
        <a
          href="https://github.com/pseudofractal/sn-studio/issues"
          target="_blank"
          rel="noopener noreferrer">Issues</a
        >
        <a
          href="https://github.com/pseudofractal/sn-studio"
          target="_blank"
          rel="noopener noreferrer">Source</a
        >
      </p>
    </div>
  </footer>
</div>

<style>
  .site-header {
    position: sticky;
    z-index: 20;
    top: 0;
    border-bottom: 1px solid var(--site-line);
    background: color-mix(in srgb, var(--site-bg) 88%, transparent);
    backdrop-filter: blur(16px);
  }

  .site-header-inner {
    display: flex;
    width: min(var(--site-width), 100%);
    min-height: 4.25rem;
    margin: 0 auto;
    padding: 0.65rem 1.5rem;
    align-items: center;
    gap: 1rem;
    flex-wrap: wrap;
  }

  .brand {
    display: inline-flex;
    align-items: center;
    gap: 0.55rem;
    color: var(--site-ink);
    font-size: 1.05rem;
    font-weight: 750;
    letter-spacing: -0.02em;
    text-decoration: none;
    white-space: nowrap;
  }

  .site .brand,
  .site .brand:hover {
    color: var(--site-ink);
  }

  .brand :global(.brand-logo) {
    width: 1.9rem;
    height: 1.9rem;
  }

  .site-nav {
    display: flex;
    align-items: center;
    gap: 0.15rem;
    margin-left: auto;
    flex-wrap: wrap;
  }

  .nav-link {
    position: relative;
    display: inline-flex;
    align-items: center;
    padding: 0.45rem 0.75rem;
    border-radius: 0.4rem;
    color: var(--site-muted);
    font-weight: 550;
    text-decoration: none;
  }

  .site .nav-link,
  .site .nav-link:hover {
    color: var(--site-muted);
  }

  .nav-link:hover {
    background: var(--site-hover);
  }

  .site .nav-link:hover {
    color: var(--site-ink);
  }

  .site .nav-link.is-active {
    color: var(--site-ink);
  }

  .nav-link.is-active::after {
    content: '';
    position: absolute;
    right: 0.75rem;
    bottom: 0.15rem;
    left: 0.75rem;
    height: 2px;
    border-radius: 2px;
    background: var(--site-accent);
  }

  .nav-external {
    color: var(--site-muted);
  }

  .theme-toggle {
    display: inline-grid;
    place-items: center;
    width: 2.35rem;
    height: 2.35rem;
    flex: none;
    border: 1px solid var(--site-line-strong);
    border-radius: 0.45rem;
    background: transparent;
    color: var(--site-ink);
  }

  .theme-toggle:hover {
    border-color: var(--site-ink);
    background: var(--site-hover);
  }

  .site-main {
    flex: 1;
    min-height: 0;
  }

  .site-footer {
    border-top: 1px solid var(--site-line);
  }

  .site-footer-inner {
    display: flex;
    width: min(var(--site-width), 100%);
    margin: 0 auto;
    padding: 1.5rem 1.5rem 2rem;
    align-items: center;
    justify-content: space-between;
    gap: 0.9rem 1.5rem;
    flex-wrap: wrap;
  }

  .footer-brand {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    font-weight: 650;
  }

  .footer-brand :global(.footer-logo) {
    width: 1.4rem;
    height: 1.4rem;
  }

  .footer-disclaimer {
    margin: 0;
    flex: 1 1 20rem;
    color: var(--site-muted);
    line-height: 1.45;
  }

  .footer-links {
    display: flex;
    gap: 1.15rem;
    flex-wrap: wrap;
    margin: 0;
  }

  .site .footer-links a {
    color: var(--site-muted);
    text-decoration: none;
  }

  .site .footer-links a:hover {
    color: var(--site-ink);
  }

  @media (max-width: 640px) {
    .site-header-inner {
      padding: 0.65rem 1.1rem;
      gap: 0.5rem;
    }

    .site-nav {
      order: 3;
      width: 100%;
      margin-left: 0;
      justify-content: flex-start;
      gap: 0;
      overflow-x: auto;
      flex-wrap: nowrap;
    }

    .nav-link {
      padding: 0.4rem 0.55rem;
      white-space: nowrap;
    }

    .nav-external {
      display: none;
    }

    .site-footer-inner {
      padding: 1.25rem 1.1rem 1.75rem;
    }
  }
</style>
