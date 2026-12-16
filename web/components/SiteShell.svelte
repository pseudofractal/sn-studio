<script lang="ts">
  import type { Snippet } from 'svelte';
  import { BookOpen, Download, FileText, House, Moon, Sun } from '@lucide/svelte';
  import { APP_NAME, DISCLAIMER } from '../../src/lib/brand';
  import { appearance } from '../../src/lib/appearance.svelte';
  import { siteUrl } from '../../src/lib/platform';
  import Logo from '../../src/components/Logo.svelte';

  const {
    path,
    children,
  }: {
    path: string;
    children: Snippet;
  } = $props();

  const links = [
    { href: '/', label: 'Home', icon: House, match: (value: string) => value === '/' },
    {
      href: '/viewer',
      label: 'Viewer',
      icon: BookOpen,
      match: (value: string) => value.startsWith('/viewer'),
    },
    {
      href: '/help',
      label: 'Help',
      icon: FileText,
      match: (value: string) => value.startsWith('/help'),
    },
    {
      href: '/download',
      label: 'Download',
      icon: Download,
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
          >
            <link.icon size={18} aria-hidden="true" />
            {link.label}
          </a>
        {/each}
        <a
          class="nav-link"
          href="https://github.com/pseudofractal/sn-studio"
          target="_blank"
          rel="noopener noreferrer"
        >
          GitHub
        </a>
      </nav>
      <button
        class="tool theme-button"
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
      <p class="muted">{DISCLAIMER}</p>
      <p class="footer-links">
        <a href={siteUrl('/viewer')}>Web viewer</a>
        <a href={siteUrl('/help/start/overview')}>Help</a>
        <a href={siteUrl('/download')}>Download</a>
        <a
          href="https://github.com/pseudofractal/sn-studio"
          target="_blank"
          rel="noopener noreferrer">Source code</a
        >
      </p>
    </div>
  </footer>
</div>

<style>
  .site {
    display: flex;
    min-height: 100%;
    flex-direction: column;
    background: var(--color-base-100);
    color: var(--color-base-content);
  }

  .site-header {
    position: sticky;
    z-index: 20;
    top: 0;
    border-bottom: 1px solid var(--line);
    background: color-mix(in srgb, var(--color-base-200) 92%, transparent);
    backdrop-filter: blur(12px);
  }

  .site-header-inner {
    display: flex;
    width: min(78rem, 100%);
    margin: 0 auto;
    padding: 0.625rem 1.25rem;
    align-items: center;
    gap: 0.75rem;
    flex-wrap: wrap;
  }

  .brand {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    color: inherit;
    font-size: 1.125rem;
    font-weight: 700;
    text-decoration: none;
    white-space: nowrap;
  }

  .brand :global(.brand-logo) {
    width: 2rem;
    height: 2rem;
  }

  .site-nav {
    display: flex;
    align-items: center;
    gap: 0.125rem;
    margin-left: auto;
    flex-wrap: wrap;
  }

  .nav-link {
    display: inline-flex;
    align-items: center;
    gap: 0.375rem;
    padding: 0.45rem 0.7rem;
    border-radius: var(--radius-field);
    color: var(--muted);
    text-decoration: none;
    font-weight: 500;
  }

  .nav-link:hover {
    background: var(--hover);
    color: var(--color-base-content);
  }

  .nav-link.is-active {
    background: color-mix(in oklab, var(--color-primary) 14%, transparent);
    color: var(--color-primary);
  }

  .theme-button {
    display: inline-grid;
    place-items: center;
    width: 2.25rem;
    height: 2.25rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-field);
    background: transparent;
    color: var(--color-base-content);
  }

  .site-main {
    flex: 1;
    min-height: 0;
  }

  .site-footer {
    border-top: 1px solid var(--line);
    background: var(--color-base-200);
  }

  .site-footer-inner {
    display: flex;
    width: min(78rem, 100%);
    margin: 0 auto;
    padding: 1.25rem;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    flex-wrap: wrap;
  }

  .site-footer p {
    margin: 0;
  }

  .footer-links {
    display: flex;
    gap: 1rem;
    flex-wrap: wrap;
  }

  .footer-links a {
    color: var(--muted);
    text-decoration: none;
  }

  .footer-links a:hover {
    color: var(--color-primary);
  }
</style>
