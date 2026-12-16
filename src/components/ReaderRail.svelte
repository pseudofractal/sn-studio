<script lang="ts">
  /** The side bar beside the pages: page thumbnails, the PDF's contents, or search results. */
  import { Columns2, LayoutGrid, ListTree, RectangleVertical, Search } from '@lucide/svelte';
  import { reader, type RailView } from '../lib/reader.svelte';
  import { studio } from '../lib/studio.svelte';
  import ContentsView from './ContentsView.svelte';
  import PageList from './PageList.svelte';
  import ResizablePanel from './ResizablePanel.svelte';
  import SearchView from './SearchView.svelte';

  const VIEWS: { id: RailView; label: string; title: string; icon: typeof Search }[] = [
    { id: 'pages', label: 'Pages', title: 'Pages', icon: LayoutGrid },
    { id: 'contents', label: 'Contents', title: 'Contents', icon: ListTree },
    { id: 'search', label: 'Search', title: 'Search', icon: Search },
  ];

  const active = $derived(VIEWS.find((view) => view.id === reader.railView) ?? VIEWS[0]);
</script>

<ResizablePanel
  panel="pageList"
  side="left"
  label="Side bar"
  class="border-r border-[var(--line)] bg-base-100"
>
  <div class="panel-tabs" role="tablist" aria-label="Side bar">
    {#each VIEWS as view (view.id)}
      <button
        class="tool panel-tab"
        role="tab"
        aria-selected={reader.railView === view.id}
        aria-label={view.label}
        title={view.title}
        onclick={() => (reader.railView = view.id)}
      >
        <view.icon size={18} />
      </button>
    {/each}
  </div>
  <h2 class="panel-heading-row">
    <span>{active.label}</span>
    {#if reader.railView === 'pages'}
      <span class="muted">{studio.pages.length}</span>
      <span class="spacer"></span>
      <span class="column-switch" role="group" aria-label="Page thumbnail layout">
        <button
          class="tool"
          aria-label="Single column"
          aria-pressed={reader.pageColumns === 1}
          title="Single column"
          onclick={() => reader.setPageColumns(1)}
        >
          <RectangleVertical size={16} />
        </button>
        <button
          class="tool"
          aria-label="Two columns"
          aria-pressed={reader.pageColumns === 2}
          title="Two columns"
          onclick={() => reader.setPageColumns(2)}
        >
          <Columns2 size={16} />
        </button>
      </span>
    {/if}
  </h2>
  <div class="panel-body" role="tabpanel" aria-label={active.label}>
    {#if reader.railView === 'pages'}
      <PageList />
    {:else if reader.railView === 'contents'}
      <ContentsView />
    {:else}
      <SearchView />
    {/if}
  </div>
</ResizablePanel>

<style>
  .column-switch {
    display: inline-flex;
    gap: 0.125rem;
  }

  .column-switch .tool[aria-pressed='true'],
  .column-switch .tool[aria-pressed='true']:hover:not(:disabled) {
    background: color-mix(in oklab, var(--color-primary) 12%, transparent);
    color: var(--color-primary);
  }
</style>
