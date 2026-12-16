<script lang="ts">
  /**
   * The toolbar over the open notebook: the side bar, the page field, zoom and the reading
   * options on the left; search, the status spot, the studio panels and the Export menu on the
   * right.
   */
  import {
    BookOpen,
    Check,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Download,
    Expand,
    FileDown,
    Film,
    GalleryVertical,
    Moon,
    MoveHorizontal,
    PanelLeft,
    Printer,
    RectangleVertical,
    Save,
    Search,
    SlidersHorizontal,
    ZoomIn,
    ZoomOut,
  } from '@lucide/svelte';
  import { reader } from '../lib/reader.svelte';
  import { IS_WEB } from '../lib/platform';
  import { studio } from '../lib/studio.svelte';
  import { exportCurrent, printCurrent, saveNoteCopy, toggleStudio } from './readerActions';
  import PageField from './PageField.svelte';
  import Popover from './Popover.svelte';
  import StatusSpot from './StatusSpot.svelte';

  const isStudioOpen = $derived(studio.sidePanelSection !== null);
</script>

{#snippet keys(names: string[])}
  <span class="menu-keys">
    {#each names as name (name)}<kbd class="kbd kbd-sm">{name}</kbd>{/each}
  </span>
{/snippet}

<div class="toolbar" role="toolbar" aria-label="Reading">
  <button
    class="tool"
    aria-pressed={reader.isRailOpen}
    aria-label="Show or hide the side bar"
    title="Side bar (Ctrl+B)"
    onclick={() => reader.toggleRail()}
  >
    <PanelLeft size={18} />
  </button>
  <span class="tool-separator"></span>
  <button
    class="tool"
    aria-label="Previous page"
    title="Previous page (Page Up)"
    disabled={studio.currentPage === 0}
    onclick={() => studio.currentPage--}
  >
    <ChevronLeft size={18} />
  </button>
  <PageField />
  <button
    class="tool"
    aria-label="Next page"
    title="Next page (Page Down)"
    disabled={studio.currentPage >= studio.pages.length - 1}
    onclick={() => studio.currentPage++}
  >
    <ChevronRight size={18} />
  </button>
  <span class="tool-separator"></span>
  <button
    class="tool"
    aria-label="Zoom out"
    title="Zoom out (Ctrl+−)"
    onclick={() => reader.zoomOut()}
  >
    <ZoomOut size={18} />
  </button>
  <button
    class="tool zoom-value"
    aria-label={`Zoom ${reader.zoomPercent}%; show at printed size`}
    title="Printed size (Ctrl+0)"
    onclick={() => reader.actualSize()}
  >
    {reader.zoomPercent}%
  </button>
  <button
    class="tool"
    aria-label="Zoom in"
    title="Zoom in (Ctrl+=)"
    onclick={() => reader.zoomIn()}
  >
    <ZoomIn size={18} />
  </button>
  <button
    class="tool"
    aria-label="Fit width"
    title="Fit width (W)"
    onclick={() => reader.fitWidth()}
  >
    <MoveHorizontal size={18} />
  </button>
  <button
    class="tool fit-page"
    aria-label="Fit page"
    title="Fit page (Shift+W)"
    onclick={() => reader.fitPage()}
  >
    <RectangleVertical size={18} />
  </button>
  <Popover label="Reading options" align="start">
    {#snippet trigger()}
      <BookOpen size={18} /><ChevronDown size={14} />
    {/snippet}
    {#snippet children(close)}
      <ul class="menu w-72 p-0">
        <li>
          <button
            role="menuitemcheckbox"
            aria-checked={reader.twoPages}
            onclick={() => reader.setTwoPages(!reader.twoPages)}
          >
            <BookOpen size={18} /> Two pages side by side {@render keys(['T'])}
            <Check size={18} class={['menu-check', !reader.twoPages && 'invisible']} />
          </button>
        </li>
        <li>
          <button
            role="menuitemcheckbox"
            aria-checked={studio.continuousScroll}
            onclick={() => reader.setContinuousScroll(!studio.continuousScroll)}
          >
            <GalleryVertical size={18} /> Scroll through pages
            <Check size={18} class={['menu-check', !studio.continuousScroll && 'invisible']} />
          </button>
        </li>
        <li>
          <button
            role="menuitemcheckbox"
            aria-checked={reader.darkPages}
            onclick={() => reader.setDarkPages(!reader.darkPages)}
          >
            <Moon size={18} /> Dark pages {@render keys(['D'])}
            <Check size={18} class={['menu-check', !reader.darkPages && 'invisible']} />
          </button>
        </li>
        <li class="menu-separator" aria-hidden="true"></li>
        <li>
          <button
            role="menuitem"
            onclick={() => {
              close();
              void reader.toggleFullScreen();
            }}
          >
            <Expand size={18} /> Full screen {@render keys(['F'])}
          </button>
        </li>
      </ul>
    {/snippet}
  </Popover>

  <div class="flex-1"></div>

  <button
    class="tool"
    aria-label="Search this notebook"
    title="Search notebook (Ctrl+F)"
    aria-pressed={reader.isRailOpen && reader.railView === 'search'}
    onclick={() => reader.openSearch()}
  >
    <Search size={18} />
  </button>
  {#if !IS_WEB}
    <StatusSpot />
    <span class="tool-separator"></span>
  {/if}
  <button
    class="tool"
    aria-pressed={isStudioOpen}
    aria-label="Studio panels"
    title="Studio panels (Ctrl+.)"
    onclick={toggleStudio}
  >
    <SlidersHorizontal size={18} /><span class="studio-word">Studio</span>
  </button>
  <Popover label="Export" triggerClass="btn btn-sm btn-primary ml-1" panelClass="w-[21rem]">
    {#snippet trigger()}
      <Download size={18} /><span class="export-word">Export</span><ChevronDown size={14} />
    {/snippet}
    {#snippet children(close)}
      <ul class="menu w-full p-0">
        <li>
          <button role="menuitem" onclick={() => (close(), exportCurrent())}>
            <FileDown size={18} /> Export PDF or images {@render keys(['Ctrl', 'E'])}
          </button>
        </li>
        <li>
          <button role="menuitem" onclick={() => (close(), printCurrent())}>
            <Printer size={18} /> Print {@render keys(['Ctrl', 'P'])}
          </button>
        </li>
        {#if !IS_WEB}
          <li>
            <button role="menuitem" onclick={() => (close(), saveNoteCopy())}>
              <Save size={18} /> Save .note copy {@render keys(['Ctrl', 'S'])}
            </button>
          </li>
        {/if}
        <li>
          <button
            role="menuitem"
            disabled={!studio.current}
            onclick={() => (close(), (studio.isReplayOpen = true))}
          >
            <Film size={18} /> Replay as video
          </button>
        </li>
      </ul>
    {/snippet}
  </Popover>
</div>

<style>
  .toolbar {
    display: flex;
    align-items: center;
    gap: 0.125rem;
    min-width: 0;
    height: 2.875rem;
    padding: 0 0.625rem;
    background: var(--color-base-100);
    border-bottom: 1px solid var(--line);
  }

  .zoom-value {
    min-width: 3.75rem;
    font-variant-numeric: tabular-nums;
  }

  :global(.menu-keys) {
    display: flex;
    gap: 0.25rem;
    margin-left: auto;
  }

  .toolbar :global(.menu button) {
    white-space: nowrap;
  }

  :global(.menu-check) {
    color: var(--color-primary);
  }

  .menu-separator {
    height: 1px;
    margin: 0.375rem 0.5rem;
    background: var(--line);
  }

  @media (max-width: 1240px) {
    .studio-word,
    .export-word {
      display: none;
    }
  }

  /* A large interface size in a narrow window: drop spacing and fit page before wrapping. */
  @media (max-width: 760px) {
    .tool-separator {
      display: none;
      margin: 0;
    }

    .fit-page {
      display: none;
    }
  }

  @media (max-width: 560px) {
    .toolbar {
      flex-wrap: wrap;
      height: auto;
      min-height: 2.875rem;
      padding: 0.25rem 0.5rem;
      row-gap: 0.125rem;
    }
  }
</style>
