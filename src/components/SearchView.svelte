<script lang="ts">
  /**
   * The side bar's search: words found in the PDF pages and typed text of the notebook on screen,
   * each with its page and the text around it. Enter goes to the next page with a hit.
   */
  import { Search } from '@lucide/svelte';
  import { reader } from '../lib/reader.svelte';
  import { notebookText } from '../lib/reading/notebookText.svelte';
  import type { SearchHit, TextSource } from '../lib/reading/search';
  import { studio } from '../lib/studio.svelte';
  import StarSpinner from './StarSpinner.svelte';

  /** Hits listed at most; past that the words are too common to be worth listing. */
  const MAX_HITS = 300;
  /** Searching waits for a pause in typing. */
  const TYPING_PAUSE_MS = 200;

  let input: HTMLInputElement;
  let isSearching = $state(false);
  let failure = $state<string | null>(null);
  let sources = $state<Record<TextSource, boolean>>({ pdf: true, typed: true });

  const open = $derived(studio.shownNotes[0]);
  const progress = $derived(open ? notebookText.progress.get(open.key) : undefined);
  const query = $derived(reader.searchQuery.trim());
  const shownHits = $derived(
    reader.searchNoteKey === open?.key
      ? reader.searchHits.filter((hit) => sources[hit.source])
      : [],
  );
  const positionOf = $derived(
    new Map(studio.pages.map((ref, position) => [ref.pageIndex, position])),
  );

  $effect(() => {
    if (!reader.isSearchFocusWanted || !input) return;
    input.focus();
    input.select();
    reader.isSearchFocusWanted = false;
  });

  // Search the notebook on screen again whenever the words, the notebook or its edits change.
  $effect(() => {
    const words = query;
    const note = open?.note;
    const noteKey = open?.key;
    if (!noteKey || !note) return;
    const removed = studio.removedFor(noteKey);
    if (!words) {
      reader.searchHits = [];
      reader.searchNoteKey = noteKey;
      return;
    }
    let isCurrent = true;
    const timer = setTimeout(async () => {
      isSearching = true;
      failure = null;
      try {
        const hits = await notebookText.search(noteKey, note, removed, words, MAX_HITS);
        if (!isCurrent) return;
        reader.searchHits = hits;
        reader.searchNoteKey = noteKey;
      } catch (error) {
        if (isCurrent) failure = (error as Error).message;
      } finally {
        if (isCurrent) isSearching = false;
      }
    }, TYPING_PAUSE_MS);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  });

  /** Go to the first page with a hit after the current one, wrapping to the start. */
  function goToNextHit() {
    const positions = [...new Set(shownHits.map((hit) => positionOf.get(hit.pageIndex)))]
      .filter((position): position is number => position !== undefined)
      .sort((first, second) => first - second);
    if (!positions.length) return;
    studio.currentPage =
      positions.find((position) => position > studio.currentPage) ?? positions[0];
  }

  function hitKey(hit: SearchHit, index: number): string {
    return `${hit.pageIndex}-${hit.source}-${index}`;
  }
</script>

<div class="search-head">
  <div class="search-box">
    <Search size={18} class="search-icon" />
    <input
      bind:this={input}
      class="input input-sm w-full"
      type="search"
      placeholder="Find in PDF text and typed text"
      aria-label="Search this notebook"
      bind:value={reader.searchQuery}
      onkeydown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          goToNextHit();
        } else if (event.key === 'Escape') {
          // A first Escape clears the words, a second gives the keys back to the page.
          if (reader.searchQuery) reader.searchQuery = '';
          else input?.blur();
        }
      }}
    />
  </div>
  <div class="sources" role="group" aria-label="Search in">
    <button class="tool" aria-pressed={sources.pdf} onclick={() => (sources.pdf = !sources.pdf)}>
      PDF text
    </button>
    <button
      class="tool"
      aria-pressed={sources.typed}
      onclick={() => (sources.typed = !sources.typed)}
    >
      Typed text
    </button>
  </div>
</div>

{#if progress}
  <div class="note flex items-center gap-3">
    <StarSpinner label="Reading the PDF text" />
    <span>Reading the PDF text, page {progress.done} of {progress.total}</span>
  </div>
{:else if failure}
  <p class="note text-error">The search failed: {failure}</p>
{:else if !query}
  <p class="note">
    Finds words in the PDF pages and in typed text boxes. Handwriting has no text, so it is not
    searched.
  </p>
{:else if !isSearching && shownHits.length === 0}
  <p class="note">No matches for “{query}”.</p>
{:else}
  <p class="count">
    {shownHits.length}{shownHits.length >= MAX_HITS ? '+' : ''}
    {shownHits.length === 1 ? 'match' : 'matches'}
  </p>
  <ul class="hits">
    {#each shownHits as hit, index (hitKey(hit, index))}
      {@const position = positionOf.get(hit.pageIndex)}
      <li>
        <button
          class={['hit', position === studio.currentPage && 'is-current']}
          disabled={position === undefined}
          onclick={() => {
            if (position !== undefined) studio.currentPage = position;
          }}
        >
          <span class="hit-page">{position === undefined ? '–' : position + 1}</span>
          <span class="hit-text">{hit.before}<mark>{hit.match}</mark>{hit.after}</span>
          <span class="hit-source">{hit.source === 'pdf' ? 'PDF text' : 'Typed text'}</span>
        </button>
      </li>
    {/each}
  </ul>
{/if}

<style>
  /* The field stays in view above the hits as they scroll. */
  .search-head {
    position: sticky;
    top: 0;
    z-index: 1;
    background: var(--color-base-100);
  }

  .search-box {
    position: relative;
    margin: 0 0 0.5rem;
  }

  .search-box :global(.search-icon) {
    position: absolute;
    left: 0.625rem;
    top: 50%;
    z-index: 1;
    translate: 0 -50%;
    color: var(--muted);
    pointer-events: none;
  }

  .search-box input {
    padding-left: 2.25rem;
  }

  .sources {
    display: flex;
    gap: 0.25rem;
    margin: 0 0 0.75rem;
  }

  .sources .tool {
    flex: 1 1 0;
    min-width: 0;
    padding: 0 0.375rem;
    border: 1px solid var(--line);
  }

  .sources .tool[aria-pressed='false'] {
    color: var(--muted);
  }

  .sources .tool[aria-pressed='true'] {
    border-color: transparent;
  }

  .note {
    margin: 0;
    padding: 0.75rem 0 1rem;
    color: var(--muted);
    line-height: 1.5;
  }

  .count {
    margin: 0;
    padding: 0 0 0.375rem;
    color: var(--muted);
  }

  .hits {
    display: grid;
    gap: 0.125rem;
    margin: 0;
    padding: 0 0 1rem;
    list-style: none;
  }

  .hit {
    display: grid;
    grid-template-columns: 2.5rem 1fr;
    gap: 0.25rem 0.5rem;
    width: 100%;
    padding: 0.5rem;
    border: 0;
    border-radius: var(--radius-field);
    background: transparent;
    color: inherit;
    font: inherit;
    line-height: 1.4;
    text-align: left;
    transition: background-color 120ms ease;
  }

  .hit:hover:not(:disabled) {
    background: var(--hover);
  }

  .hit:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: -2px;
  }

  .hit.is-current {
    background: color-mix(in oklab, var(--color-primary) 12%, transparent);
  }

  .hit-page {
    color: var(--muted);
    font-variant-numeric: tabular-nums;
    text-align: right;
  }

  .hit-text {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .hit-source {
    grid-column: 2;
    color: var(--muted);
  }

  mark {
    padding: 0 1px;
    border-radius: 2px;
    background: color-mix(in oklab, var(--color-warning) 38%, transparent);
    color: inherit;
  }

  @media (prefers-reduced-motion: reduce) {
    .hit {
      transition: none;
    }
  }
</style>
