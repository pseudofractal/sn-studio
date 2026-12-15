<script lang="ts">
  /** The side bar beside the pages: page thumbnails, the PDF's contents, or search results. */
  import { LayoutGrid, ListTree, Search } from '@lucide/svelte';
  import { reader, type RailView } from '../lib/reader.svelte';
  import { studio } from '../lib/studio.svelte';
  import ContentsView from './ContentsView.svelte';
  import PageList from './PageList.svelte';
  import ResizablePanel from './ResizablePanel.svelte';
  import SearchView from './SearchView.svelte';

  const VIEWS: { id: RailView; label: string; title: string; icon: typeof Search }[] = [
    { id: 'pages', label: 'Pages', title: 'Pages', icon: LayoutGrid },
    { id: 'contents', label: 'Contents', title: 'Contents', icon: ListTree },
    { id: 'search', label: 'Search', title: 'Search (Ctrl+F)', icon: Search },
  ];

  const active = $derived(VIEWS.find((view) => view.id === reader.railView) ?? VIEWS[0]);
</script>

<ResizablePanel
  panel="pageList"
  side="left"
  label="Side bar"
  class="border-r border-[var(--line)] bg-base-100"
>
  <div class="rail-tabs" role="tablist" aria-label="Side bar">
    {#each VIEWS as view (view.id)}
      <button
        class="tool rail-tab"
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
  <h2 class="rail-heading">
    {active.label}
    {#if reader.railView === 'pages'}<span class="muted">{studio.pages.length}</span>{/if}
  </h2>
  <div class="rail-body" role="tabpanel" aria-label={active.label}>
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
  .rail-tabs {
    display: flex;
    gap: 0.25rem;
    padding: 0.5rem 0.625rem 0;
  }

  .rail-tab {
    width: 2.5rem;
    height: 2.25rem;
  }

  .rail-tab[aria-selected='true'] {
    background: color-mix(in oklab, var(--color-primary) 12%, transparent);
    color: var(--color-primary);
  }

  .rail-heading {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
    margin: 0;
    padding: 0.75rem 1rem 0.5rem;
    font-size: 1rem;
    font-weight: 600;
    white-space: nowrap;
  }

  .rail-heading .muted {
    font-weight: 400;
  }

  .rail-body {
    min-height: 0;
    flex: 1;
    overflow-y: auto;
  }
</style>
