<script lang="ts">
  /**
   * The open notebook: the reading toolbar, the side bar, the pages with the pen tools, and the
   * studio panels; or the print view, reached from the Export menu. Full screen keeps only the
   * pages.
   */
  import { X } from '@lucide/svelte';
  import { reader } from '../lib/reader.svelte';
  import { studio } from '../lib/studio.svelte';
  import { IS_WEB } from '../lib/platform';
  import PageView from './PageView.svelte';
  import PenPalette from './PenPalette.svelte';
  import ReaderRail from './ReaderRail.svelte';
  import ReaderToolbar from './ReaderToolbar.svelte';
  import SidePanel from './SidePanel.svelte';

  /** Below this width the side bar and Studio panels lie over the page instead of beside it. */
  const COMPACT_WORKSPACE_WIDTH = 704;

  const hasOpenPanel = $derived(
    !reader.isFullScreen && (reader.isRailOpen || studio.sidePanelSection !== null),
  );

  // Only one panel fits across a phone-sized window; opening one closes the other.
  let wasRailOpen = reader.isRailOpen;
  let wasStudioOpen = studio.sidePanelSection !== null;
  $effect(() => {
    const isRailOpen = reader.isRailOpen;
    const isStudioOpen = studio.sidePanelSection !== null;
    if (studio.windowWidth <= COMPACT_WORKSPACE_WIDTH && isRailOpen && isStudioOpen) {
      if (!wasRailOpen) studio.sidePanelSection = null;
      else if (!wasStudioOpen) reader.toggleRail();
      else reader.toggleRail();
    }
    wasRailOpen = reader.isRailOpen;
    wasStudioOpen = studio.sidePanelSection !== null;
  });

  function closePanels(): void {
    if (studio.sidePanelSection !== null) studio.sidePanelSection = null;
    if (reader.isRailOpen) reader.toggleRail();
  }
</script>

{#if studio.workspace === 'print'}
  <main class="flex min-h-0 flex-1">
    {#await Promise.all( [import('./PrintView.svelte'), import('./PrintPanel.svelte')] ) then [{ default: PrintView }, { default: PrintPanel }]}
      <PrintView />
      <PrintPanel />
    {/await}
  </main>
{:else}
  {#if !reader.isFullScreen}
    <ReaderToolbar />
  {/if}
  <main class="reader-main relative flex min-h-0 flex-1">
    {#if reader.isRailOpen && !reader.isFullScreen}
      <ReaderRail />
    {/if}
    <div class="relative flex min-w-0 flex-1">
      <PageView />
      {#if !IS_WEB}
        <PenPalette />
      {/if}
      {#if reader.isFullScreen}
        <div class="full-screen-hint">
          Full screen: <kbd class="kbd kbd-sm">F</kbd> or <kbd class="kbd kbd-sm">Esc</kbd> to leave
          <button
            class="tool"
            aria-label="Leave full screen"
            onclick={() => void reader.toggleFullScreen()}
          >
            <X size={18} />
          </button>
        </div>
      {/if}
    </div>
    {#if !reader.isFullScreen}
      <SidePanel />
    {/if}
    {#if hasOpenPanel && studio.windowWidth <= COMPACT_WORKSPACE_WIDTH}
      <button class="workspace-scrim" aria-label="Close panels" tabindex="-1" onclick={closePanels}
      ></button>
    {/if}
  </main>
{/if}

<style>
  .workspace-scrim {
    position: absolute;
    inset: 0;
    z-index: 15;
    padding: 0;
    border: 0;
    background: rgb(0 0 0 / 0.35);
    cursor: default;
  }

  /* Shown as full screen starts, then fades so the pages are alone. */
  .full-screen-hint {
    position: absolute;
    z-index: 6;
    top: 1rem;
    left: 50%;
    translate: -50% 0;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.375rem 0.5rem 0.375rem 1rem;
    border-radius: 999px;
    background: var(--color-base-100);
    box-shadow: var(--float-shadow);
    animation: hint-fades 4s ease-in forwards;
  }

  @keyframes hint-fades {
    0%,
    70% {
      opacity: 1;
    }
    100% {
      opacity: 0;
      visibility: hidden;
    }
  }

  /* Without motion the hint still leaves, all at once. */
  @media (prefers-reduced-motion: reduce) {
    .full-screen-hint {
      animation-timing-function: step-end;
    }
  }
</style>
