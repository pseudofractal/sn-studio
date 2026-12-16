<script lang="ts">
  import { DOCS_PAGES, docsMeta } from '../content/docs';
  import type { DocsPageId } from '../lib/docs-routes';
  import { siteUrl } from '../../src/lib/platform';
  import DocsOverview from '../docs/DocsOverview.svelte';
  import DocsHowItWorks from '../docs/DocsHowItWorks.svelte';
  import DocsNoteFormat from '../docs/DocsNoteFormat.svelte';
  import '../docs/docs.css';

  const { page }: { page: DocsPageId } = $props();
  const meta = $derived(docsMeta(page));
</script>

<div class="docs-page site-page">
  <div class="docs-layout">
    <aside class="docs-side" aria-label="Documentation navigation">
      <p class="docs-nav-title">Docs</p>
      <nav class="docs-nav" aria-label="Documentation pages">
        {#each DOCS_PAGES as entry (entry.id)}
          <a
            class={['docs-nav-link', entry.id === page && 'is-active']}
            href={siteUrl(entry.path)}
            aria-current={entry.id === page ? 'page' : undefined}
          >
            <span class="docs-nav-name">{entry.navTitle}</span>
            {#if entry.id === page}
              <span class="docs-nav-summary">{entry.summary}</span>
            {/if}
          </a>
        {/each}
      </nav>
      <div class="docs-side-links">
        <a href={siteUrl('/help/start/overview')}>Help pages</a>
        <a href={siteUrl('/download')}>Download</a>
        <a
          href="https://github.com/pseudofractal/sn-studio"
          target="_blank"
          rel="noopener noreferrer">Source code</a
        >
      </div>
    </aside>

    <article class="docs-article">
      <header class="docs-head">
        <h1>{meta.title}</h1>
        <p class="docs-summary">{meta.summary}</p>
      </header>
      {#if page === 'overview'}
        <DocsOverview />
      {:else if page === 'how-it-works'}
        <DocsHowItWorks />
      {:else}
        <DocsNoteFormat />
      {/if}
    </article>
  </div>
</div>
