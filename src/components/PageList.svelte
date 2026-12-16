<script lang="ts">
  /**
   * The side bar's page thumbnails. A click shows a page; Ctrl+click and Shift+click pick several
   * for the right-click menu (move, leave out of exports, export, print, delete); dragging moves
   * a page; Delete deletes the picked pages.
   */
  import {
    ArrowDown,
    ArrowDownToLine,
    ArrowUp,
    ArrowUpToLine,
    Copy,
    Download,
    Eye,
    EyeOff,
    Film,
    ListChecks,
    Printer,
    RotateCcw,
    Trash2,
    X,
  } from '@lucide/svelte';
  import { pageKey, studio, type PageRef } from '../lib/studio.svelte';
  import { menu, type MenuEntry } from '../lib/contextMenu.svelte';
  import { reader } from '../lib/reader.svelte';
  import { IS_WEB } from '../lib/platform';
  import { copyPageImage, exportOnly, printOnly, replay } from './pageActions.svelte';
  import Thumbnail from './Thumbnail.svelte';

  let dragFrom = $state<number | null>(null);
  let dropTarget = $state<number | null>(null);
  /** Where a Shift+click range starts: the page last clicked without Shift. */
  let anchor = $state<string | null>(null);
  let list: HTMLOListElement;

  const open = $derived(studio.shownNotes[0]);
  const deletedCount = $derived(open ? studio.deletedPageCount(open.key) : 0);

  function plural(count: number, word: string): string {
    return `${count} ${word}${count === 1 ? '' : 's'}`;
  }

  // The current page's thumbnail is kept in view as the pages are read.
  $effect(() => {
    const position = studio.currentPage;
    const item = list?.children[position] as HTMLElement | undefined;
    item?.scrollIntoView({ block: 'nearest' });
  });

  function onDrop(index: number) {
    if (IS_WEB) return;
    if (dragFrom !== null) studio.movePage(dragFrom, index);
    dragFrom = null;
    dropTarget = null;
  }

  /** Click shows a page; Ctrl+click adds or removes it, Shift+click picks a range. */
  function onPageClick(event: MouseEvent, index: number) {
    const key = pageKey(studio.pages[index]);
    const anchorIndex = anchor
      ? studio.pages.findIndex((ref) => pageKey(ref) === anchor)
      : studio.currentPage;
    if (event.shiftKey && anchorIndex >= 0) {
      const [first, last] = [Math.min(anchorIndex, index), Math.max(anchorIndex, index)];
      studio.pageSelection = new Set(studio.pages.slice(first, last + 1).map(pageKey));
    } else if (event.ctrlKey || event.metaKey) {
      const next = new Set(studio.pageSelection);
      const current = studio.pages[studio.currentPage];
      if (next.size === 0 && current) next.add(pageKey(current));
      if (next.has(key)) next.delete(key);
      else next.add(key);
      studio.pageSelection = next;
      anchor = key;
    } else {
      studio.pageSelection = new Set([key]);
      anchor = key;
    }
    studio.currentPage = index;
  }

  /** The pages a menu or key acts on: the picked ones, or the one under the pointer. */
  function targetKeys(ref: PageRef): ReadonlySet<string> {
    const key = pageKey(ref);
    if (studio.pageSelection.has(key)) return studio.pageSelection;
    studio.pageSelection = new Set([key]);
    anchor = key;
    return studio.pageSelection;
  }

  function deletePages(keys: ReadonlySet<string>) {
    if (!studio.deletePages(keys))
      studio.report('info', 'At least one page stays in the notebook.');
  }

  function pageMenu(ref: PageRef): MenuEntry[] {
    const keys = targetKeys(ref);
    const count = keys.size;
    const isSingle = count === 1;
    const position = studio.pages.indexOf(ref);
    const picked = studio.pages.filter((candidate) => keys.has(pageKey(candidate)));
    const allIncluded = picked.every((candidate) => candidate.included);
    const these = isSingle ? 'this page' : `these ${count} pages`;
    const singleOnly: MenuEntry[] = [
      { label: 'Show page', icon: Eye, action: () => (studio.currentPage = position) },
      ...(IS_WEB
        ? []
        : [
            {
              label: 'Move up',
              icon: ArrowUp,
              disabled: position === 0,
              action: () => studio.movePage(position, position - 1),
            },
            {
              label: 'Move down',
              icon: ArrowDown,
              disabled: position === studio.pages.length - 1,
              action: () => studio.movePage(position, position + 1),
            },
          ]),
    ];
    const singleOutputs: MenuEntry[] = [
      { label: 'Copy as image', icon: Copy, action: () => void copyPageImage(ref) },
      { label: 'Replay page', icon: Film, action: () => replay(ref) },
    ];
    return [
      ...(isSingle ? singleOnly : []),
      ...(IS_WEB
        ? []
        : [
            {
              label: 'Move to top',
              icon: ArrowUpToLine,
              action: () => studio.movePagesTo(keys, 'top'),
            },
            {
              label: 'Move to bottom',
              icon: ArrowDownToLine,
              action: () => studio.movePagesTo(keys, 'bottom'),
            },
            'separator' as const,
          ]),
      {
        label: allIncluded ? 'Leave out of exports' : 'Include in exports',
        icon: allIncluded ? EyeOff : ListChecks,
        action: () => picked.forEach((candidate) => (candidate.included = !allIncluded)),
      },
      { label: `Export ${these}…`, icon: Download, action: () => exportOnly(keys) },
      { label: `Print ${these}…`, icon: Printer, action: () => printOnly(keys) },
      ...(isSingle ? singleOutputs : []),
      ...(IS_WEB
        ? []
        : [
            'separator' as const,
            {
              label: isSingle ? 'Delete page' : `Delete ${count} pages`,
              icon: Trash2,
              shortcut: 'Del',
              danger: true,
              disabled: count === studio.pages.length,
              action: () => deletePages(keys),
            },
          ]),
    ];
  }

  function onListKeydown(event: KeyboardEvent) {
    if (IS_WEB) return;
    const isDelete = event.key === 'Delete' || event.key === 'Backspace';
    const ref = studio.pages[studio.currentPage];
    if (!isDelete || !ref) return;
    event.preventDefault();
    deletePages(targetKeys(ref));
  }
</script>

{#if deletedCount || studio.pageSelection.size > 1}
  <div class="list-notes">
    {#if deletedCount && open}
      <button class="tool" onclick={() => studio.restoreDeletedPages(open.key)}>
        <RotateCcw size={16} /> Restore {plural(deletedCount, 'deleted page')}
      </button>
    {/if}
    {#if studio.pageSelection.size > 1}
      <button
        class="tool"
        title="Clear selection"
        onclick={() => (studio.pageSelection = new Set())}
      >
        {studio.pageSelection.size} picked <X size={16} />
      </button>
    {/if}
  </div>
{/if}
<!-- Delete removes the picked pages while focus is in the list. -->
<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<ol
  bind:this={list}
  class={['thumbs', reader.pageColumns === 1 && 'is-single']}
  aria-label="Pages"
  onkeydown={onListKeydown}
>
  {#each studio.pages as ref, index (pageKey(ref))}
    {@const isCurrent = index === studio.currentPage}
    {@const isPicked = studio.pageSelection.size > 1 && studio.pageSelection.has(pageKey(ref))}
    {@const label = studio.pageLabel(ref)}
    <li
      class={[
        'thumb',
        isCurrent && 'is-current',
        isPicked && 'is-picked',
        dropTarget === index && dragFrom !== index && 'is-drop-target',
        !ref.included && 'is-left-out',
      ]}
      draggable={!IS_WEB}
      {@attach menu(() => pageMenu(ref))}
      ondragstart={(event) => {
        dragFrom = index;
        event.dataTransfer?.setData('text/plain', String(index));
      }}
      ondragover={(event) => {
        if (dragFrom === null) return;
        event.preventDefault();
        event.stopPropagation();
        dropTarget = index;
      }}
      ondrop={(event) => {
        if (dragFrom === null) return;
        event.preventDefault();
        event.stopPropagation();
        onDrop(index);
      }}
      ondragend={() => {
        dragFrom = null;
        dropTarget = null;
      }}
    >
      <button
        class="thumb-button"
        onclick={(event) => onPageClick(event, index)}
        aria-label={`Show ${label}${ref.included ? '' : ', left out of exports'}`}
        aria-current={isCurrent ? 'page' : undefined}
        aria-pressed={isPicked}
        title={ref.included ? label : `${label}, left out of exports`}
      >
        <span class="sheet"><Thumbnail pageRef={ref} /></span>
        <span class="number">
          {#if !ref.included}<EyeOff size={14} />{/if}
          {index + 1}
        </span>
      </button>
    </li>
  {/each}
</ol>

<style>
  .list-notes {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
    padding: 0 0.25rem 0.5rem;
  }

  .thumbs {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.875rem 0.75rem;
    margin: 0;
    padding: 0 0 1rem;
    list-style: none;
  }

  .thumbs.is-single {
    grid-template-columns: minmax(0, 1fr);
    gap: 1rem;
  }

  .thumb {
    border-radius: 0.375rem;
  }

  .thumb-button {
    display: grid;
    justify-items: center;
    gap: 0.375rem;
    width: 100%;
    padding: 0;
    border: 0;
    border-radius: 0.375rem;
    background: transparent;
    color: var(--muted);
    font: inherit;
    font-variant-numeric: tabular-nums;
    transition: color 120ms ease;
  }

  .thumb-button:hover {
    color: var(--color-base-content);
  }

  .thumb-button:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }

  .sheet {
    display: block;
    width: 100%;
    border-radius: 2px;
    box-shadow:
      0 0 0 1px var(--line),
      0 0.25rem 0.5rem -0.25rem rgb(0 0 0 / 0.2);
    transition: box-shadow 140ms ease;
  }

  .number {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
  }

  .thumb-button:hover .sheet,
  .is-current .thumb-button:hover .sheet {
    box-shadow:
      0 0 0 2px var(--color-primary),
      0 0.375rem 0.75rem -0.25rem rgb(0 0 0 / 0.25);
  }

  .is-current .thumb-button {
    color: var(--color-primary);
    font-weight: 600;
  }

  .is-current .sheet {
    box-shadow:
      0 0 0 2px var(--color-primary),
      0 0.375rem 0.75rem -0.25rem rgb(0 0 0 / 0.25);
  }

  .is-picked .sheet {
    box-shadow:
      0 0 0 2px color-mix(in oklab, var(--color-primary) 55%, transparent),
      0 0.375rem 0.75rem -0.25rem rgb(0 0 0 / 0.25);
  }

  .is-drop-target {
    outline: 2px dashed var(--color-secondary);
    outline-offset: 3px;
  }

  .is-left-out .sheet {
    opacity: 0.5;
  }

  @media (prefers-reduced-motion: reduce) {
    .thumb-button,
    .sheet {
      transition: none;
    }
  }
</style>
