<script lang="ts">
  /**
   * The studio panels beside the pages, opened on demand: Colours, Show and hide, Page, Write,
   * Edits and Info, picked from the icons across the top. The Export menu opens Export here too.
   */
  import {
    Download,
    Eye,
    Info,
    Layers,
    LayoutTemplate,
    Palette,
    PenLine,
    RotateCcw,
    X,
  } from '@lucide/svelte';
  import { studio, type SidePanelSection } from '../lib/studio.svelte';
  import { IS_WEB } from '../lib/platform';
  import ColourPanel from './ColourPanel.svelte';
  import FilterPanel from './FilterPanel.svelte';
  import LayoutPanel from './LayoutPanel.svelte';
  import InfoPanel from './InfoPanel.svelte';
  import ExportPanel from './ExportPanel.svelte';
  import EditsPanel from './EditsPanel.svelte';
  import WritePanel from './WritePanel.svelte';
  import PanelExpandButton from './PanelExpandButton.svelte';
  import ResizablePanel from './ResizablePanel.svelte';
  import { toggleStudio } from './readerActions';

  const loadPresetsMenu = () => import('./PresetsMenu.svelte');

  const allSections: { id: SidePanelSection; label: string; icon: typeof Info }[] = [
    { id: 'colour', label: 'Colours', icon: Palette },
    { id: 'pens', label: 'Show and hide', icon: Eye },
    { id: 'page', label: 'Page', icon: LayoutTemplate },
    { id: 'write', label: 'Write', icon: PenLine },
    { id: 'edits', label: 'Edits', icon: Layers },
    { id: 'info', label: 'Info', icon: Info },
  ];
  const sections = $derived(
    IS_WEB
      ? allSections.filter((section) => section.id !== 'write' && section.id !== 'edits')
      : allSections,
  );
  const EXPORT_SECTION = { id: 'export' as const, label: 'Export', icon: Download };
  /** Sections whose settings the reset button restores and presets keep. */
  const VIEW_SETTING_SECTIONS: SidePanelSection[] = ['colour', 'pens', 'page'];

  const active = $derived(studio.sidePanelSection);
  const activeSection = $derived(
    active === 'export' ? EXPORT_SECTION : sections.find((section) => section.id === active),
  );
  const isViewSetting = $derived(active !== null && VIEW_SETTING_SECTIONS.includes(active));
</script>

{#if activeSection}
  <ResizablePanel
    panel="sidePanel"
    side="right"
    label="Studio"
    class="border-l border-[var(--line)] bg-base-100"
  >
    <div class="studio-tabs" role="tablist" aria-label="Studio panels">
      {#each sections as section (section.id)}
        {@const hasConflicts = section.id === 'edits' && studio.conflictCount > 0}
        {@const label = hasConflicts
          ? `${section.label}: ${studio.conflictCount} ${studio.conflictCount === 1 ? 'conflict' : 'conflicts'} with StarNote`
          : section.label}
        <button
          class="tool studio-tab relative"
          role="tab"
          title={label}
          aria-label={label}
          aria-selected={active === section.id}
          onclick={() => (studio.sidePanelSection = section.id)}
        >
          <section.icon size={18} />
          {#if hasConflicts}
            <span class="conflict-dot"></span>
          {/if}
        </button>
      {/each}
      <div class="flex-1"></div>
      <PanelExpandButton />
      <button
        class="tool"
        title="Close the studio panels (Ctrl+.)"
        aria-label="Close the studio panels"
        onclick={toggleStudio}
      >
        <X size={18} />
      </button>
    </div>
    <header class="studio-heading">
      <h2 class="flex-1">{activeSection.label}</h2>
      {#if isViewSetting}
        {#await loadPresetsMenu() then { default: PresetsMenu }}
          <PresetsMenu />
        {/await}
        <button
          class="tool"
          title="Reset all view settings"
          aria-label="Reset all view settings"
          onclick={() => studio.resetSettings()}
        >
          <RotateCcw size={16} />
        </button>
      {/if}
    </header>
    <div class="@container min-h-0 flex-1 overflow-y-auto px-4 pb-4">
      {#if active === 'colour'}
        <ColourPanel />
      {:else if active === 'pens'}
        <FilterPanel />
      {:else if active === 'page'}
        <LayoutPanel />
      {:else if active === 'write'}
        <WritePanel />
      {:else if active === 'edits'}
        <EditsPanel />
      {:else if active === 'export'}
        <ExportPanel />
      {:else}
        <InfoPanel />
      {/if}
    </div>
  </ResizablePanel>
{/if}

<style>
  .studio-tabs {
    display: flex;
    align-items: center;
    gap: 0.125rem;
    padding: 0.5rem 0.5rem 0 0.625rem;
  }

  .studio-tab[aria-selected='true'] {
    background: color-mix(in oklab, var(--color-primary) 12%, transparent);
    color: var(--color-primary);
  }

  .conflict-dot {
    position: absolute;
    top: 0.25rem;
    right: 0.25rem;
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 999px;
    background: var(--color-warning);
  }

  .studio-heading {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    padding: 0.75rem 0.75rem 0.5rem 1rem;
  }

  h2 {
    margin: 0;
    font-size: 1rem;
    font-weight: 600;
  }
</style>
