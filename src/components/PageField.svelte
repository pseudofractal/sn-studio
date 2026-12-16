<script lang="ts">
  /**
   * The page field: shows "14 / 235", takes a page number to go to, and takes words too. Words
   * list the contents headings they match and offer to search the notebook for them.
   */
  import { BookMarked, Search } from '@lucide/svelte';
  import { reader } from '../lib/reader.svelte';
  import type { ContentsEntry } from '../lib/reading/contents';
  import { notebookText } from '../lib/reading/notebookText.svelte';
  import { matchTitles } from '../lib/reading/search';
  import { studio } from '../lib/studio.svelte';

  /** Headings listed under the field while typing words. */
  const MAX_HEADINGS = 6;

  let input: HTMLInputElement;
  let text = $state('');
  let isEditing = $state(false);
  let highlighted = $state(0);

  const open = $derived(studio.shownNotes[0]);
  const pageNumberText = $derived(String(studio.currentPage + 1));
  const isNumber = $derived(/^\s*\d+\s*$/.test(text));
  const words = $derived(isEditing && !isNumber ? text.trim() : '');

  /** Headings that point to a page still in the page list, with that page's position. */
  const headings = $derived.by(() => {
    if (!open) return [];
    const contents = notebookText.contentsState(open.key);
    if (contents?.status !== 'ready') return [];
    const positionOf = new Map(studio.pages.map((ref, position) => [ref.pageIndex, position]));
    return contents.entries.flatMap((entry: ContentsEntry) => {
      const position = entry.pageIndex === null ? undefined : positionOf.get(entry.pageIndex);
      return position === undefined ? [] : [{ ...entry, position }];
    });
  });

  type Suggestion =
    { kind: 'heading'; title: string; position: number } | { kind: 'search'; query: string };

  const suggestions = $derived.by((): Suggestion[] => {
    if (!words) return [];
    const matching = matchTitles(headings, words, (heading) => heading.title)
      .slice(0, MAX_HEADINGS)
      .map((heading) => ({
        kind: 'heading' as const,
        title: heading.title,
        position: heading.position,
      }));
    return [...matching, { kind: 'search', query: words }];
  });

  $effect(() => {
    void suggestions.length;
    highlighted = 0;
  });

  // The contents are read once the field is used, so the headings are there to match.
  $effect(() => {
    if (isEditing && open) notebookText.loadContents(open.key, open.note);
  });

  $effect(() => {
    if (!reader.isPageFieldFocusWanted) return;
    input.focus();
    input.select();
    reader.isPageFieldFocusWanted = false;
  });

  function startEditing() {
    text = pageNumberText;
    isEditing = true;
    requestAnimationFrame(() => input.select());
  }

  function stopEditing() {
    isEditing = false;
    text = '';
  }

  function goToPage(numberText: string) {
    const count = studio.pages.length;
    const number = Number(numberText.trim());
    studio.currentPage = Math.max(0, Math.min(count - 1, number - 1));
  }

  function choose(suggestion: Suggestion) {
    if (suggestion.kind === 'heading') studio.currentPage = suggestion.position;
    else reader.searchFor(suggestion.query);
    input.blur();
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.preventDefault();
      input.blur();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (isNumber) {
        goToPage(text);
        input.blur();
      } else if (suggestions[highlighted]) {
        choose(suggestions[highlighted]);
      }
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      if (!suggestions.length) return;
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      highlighted = (highlighted + step + suggestions.length) % suggestions.length;
    }
  }
</script>

<div class="page-field">
  <label class="field" title="Page number, heading or words (Ctrl+G)">
    <input
      bind:this={input}
      value={isEditing ? text : pageNumberText}
      oninput={(event) => (text = event.currentTarget.value)}
      onfocus={startEditing}
      onblur={stopEditing}
      onkeydown={onKeydown}
      aria-label="Page number, heading or words to find"
      aria-expanded={suggestions.length > 0}
      aria-controls="page-field-suggestions"
      role="combobox"
      aria-autocomplete="list"
      class:is-wide={isEditing && !isNumber}
    />
    <span class="total">/ {studio.pages.length}</span>
  </label>
  {#if suggestions.length}
    <ul id="page-field-suggestions" class="suggestions menu" role="listbox">
      {#each suggestions as suggestion, index (suggestion.kind === 'heading' ? `h${index}` : 'search')}
        <li role="none">
          <button
            role="option"
            aria-selected={index === highlighted}
            class={[index === highlighted && 'menu-active']}
            onpointerdown={(event) => event.preventDefault()}
            onclick={() => choose(suggestion)}
          >
            {#if suggestion.kind === 'heading'}
              <BookMarked size={18} />
              <span class="truncate">{suggestion.title}</span>
              <span class="muted tabular-nums">p. {suggestion.position + 1}</span>
            {:else}
              <Search size={18} />
              <span class="truncate">Find “{suggestion.query}” in this notebook</span>
            {/if}
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .page-field {
    position: relative;
  }

  .field {
    display: flex;
    align-items: center;
    gap: 0.375rem;
    height: 2rem;
    padding: 0 0.625rem 0 0.25rem;
    border-radius: var(--radius-field);
    color: var(--muted);
    font-variant-numeric: tabular-nums;
    transition: background-color 120ms ease;
  }

  .field:hover,
  .field:focus-within {
    background: var(--hover);
  }

  input {
    width: 3.75rem;
    height: 1.75rem;
    padding: 0 0.375rem;
    border: 1px solid var(--join-outline);
    border-radius: calc(var(--radius-field) - 0.125rem);
    background: var(--color-base-100);
    color: var(--color-base-content);
    font: inherit;
    font-variant-numeric: tabular-nums;
    text-align: right;
    transition: width 160ms ease;
  }

  input.is-wide {
    width: 16rem;
    text-align: left;
  }

  input:focus {
    outline: 2px solid var(--color-primary);
    outline-offset: -1px;
    border-color: transparent;
  }

  .total {
    white-space: nowrap;
  }

  .suggestions {
    position: absolute;
    z-index: 30;
    top: calc(100% + 0.375rem);
    left: 0;
    width: 26rem;
    max-width: calc(100vw - 2rem);
    padding: 0.375rem;
    border-radius: calc(var(--radius-field) + 0.25rem);
    background: var(--color-base-100);
    box-shadow: var(--float-shadow);
  }

  .suggestions li {
    min-width: 0;
  }

  .suggestions button {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    align-items: center;
    gap: 0.625rem;
    min-width: 0;
  }

  @media (max-width: 760px) {
    .field {
      padding-right: 0.125rem;
    }

    .total {
      display: none;
    }

    input.is-wide {
      width: 11rem;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .field,
    input {
      transition: none;
    }
  }
</style>
