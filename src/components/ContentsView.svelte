<script lang="ts">
  /** The side bar's contents: the outline of the PDFs in the notebook, pointing at their pages. */
  import { notebookText } from '../lib/reading/notebookText.svelte';
  import { studio } from '../lib/studio.svelte';
  import StarSpinner from './StarSpinner.svelte';

  const open = $derived(studio.shownNotes[0]);
  const hasPdfPages = $derived(open?.note.pages.some((page) => page.pdf !== null) ?? false);
  const contents = $derived(open ? notebookText.contentsState(open.key) : undefined);

  $effect(() => {
    if (open && hasPdfPages) notebookText.loadContents(open.key, open.note);
  });

  /** Each entry with the position of its page in the page list, when the page is still there. */
  const entries = $derived.by(() => {
    if (contents?.status !== 'ready') return [];
    const positionOf = new Map(studio.pages.map((ref, position) => [ref.pageIndex, position]));
    return contents.entries.map((entry) => ({
      ...entry,
      position: entry.pageIndex === null ? undefined : positionOf.get(entry.pageIndex),
    }));
  });

  /** The entry the current page falls under: the last one starting at or before it. */
  const currentEntry = $derived(
    entries.findLastIndex(
      (entry) => entry.position !== undefined && entry.position <= studio.currentPage,
    ),
  );
</script>

{#if !hasPdfPages}
  <p class="empty">
    This notebook has no imported PDF, so it has no contents. Pages and Search still find your way
    around it.
  </p>
{:else if !contents || contents.status === 'loading'}
  <div class="empty flex justify-center"><StarSpinner label="Reading the contents" /></div>
{:else if contents.status === 'failed'}
  <p class="empty">The contents could not be read: {contents.message}</p>
{:else if entries.length === 0}
  <p class="empty">
    The PDF in this notebook has no contents list. Pages and Search still find your way around it.
  </p>
{:else}
  <ul class="contents-list">
    {#each entries as entry, index (index)}
      <li>
        <button
          class={['entry', index === currentEntry && 'is-current', entry.depth === 0 && 'is-top']}
          style:padding-left={`${0.5 + entry.depth * 1}rem`}
          disabled={entry.position === undefined}
          title={entry.position === undefined ? 'Page not in the notebook' : entry.title}
          aria-current={index === currentEntry ? 'location' : undefined}
          onclick={() => {
            if (entry.position !== undefined) studio.currentPage = entry.position;
          }}
        >
          <span class="entry-title">{entry.title}</span>
          {#if entry.position !== undefined}
            <span class="entry-page">{entry.position + 1}</span>
          {/if}
        </button>
      </li>
    {/each}
  </ul>
{/if}

<style>
  .empty {
    margin: 0;
    padding: 1.5rem 1rem;
    color: var(--muted);
    line-height: 1.5;
  }

  .contents-list {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.125rem;
    margin: 0;
    padding: 0 0 1rem;
    list-style: none;
  }

  .entry {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
    width: 100%;
    padding: 0.3125rem 0.5rem;
    border: 0;
    border-radius: var(--radius-field);
    background: transparent;
    color: var(--muted);
    font: inherit;
    text-align: left;
    transition:
      background-color 120ms ease,
      color 120ms ease;
  }

  .entry.is-top {
    color: var(--color-base-content);
    font-weight: 600;
  }

  .entry:hover:not(:disabled) {
    background: var(--hover);
    color: var(--color-base-content);
  }

  .entry:disabled {
    opacity: 0.5;
  }

  .entry:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: -2px;
  }

  .entry.is-current {
    background: color-mix(in oklab, var(--color-primary) 12%, transparent);
    color: var(--color-base-content);
  }

  .entry.is-current .entry-page {
    color: var(--color-primary);
    font-weight: 600;
  }

  .entry-title {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .entry-page {
    color: var(--muted);
    font-weight: 400;
    font-variant-numeric: tabular-nums;
  }

  @media (prefers-reduced-motion: reduce) {
    .entry {
      transition: none;
    }
  }
</style>
