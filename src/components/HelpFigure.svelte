<script lang="ts">
  /** A small, theme-aware illustration for a help page, with its caption underneath. */
  import type { HelpFigureId } from '../lib/help/types';
  import HelpReadingFigure from './HelpReadingFigure.svelte';
  import HelpSyncFigure from './HelpSyncFigure.svelte';

  const { figure, caption }: { figure: HelpFigureId; caption: string } = $props();

  const SYNC_FIGURES: readonly HelpFigureId[] = [
    'sync-flow',
    'sync-ring',
    'windows-drive',
    'mac-drive',
    'linux-rclone',
  ];
  const isSyncFigure = $derived(SYNC_FIGURES.includes(figure));
</script>

<figure class="help-figure">
  <div class="stage" aria-hidden="true">
    {#if isSyncFigure}
      <HelpSyncFigure
        figure={figure as
          'sync-flow' | 'sync-ring' | 'windows-drive' | 'mac-drive' | 'linux-rclone'}
      />
    {:else}
      <HelpReadingFigure
        figure={figure as
          | 'toolbar'
          | 'start-page'
          | 'page-field'
          | 'position-rail'
          | 'reading-options'
          | 'conflict'
          | 'edits-panel'
          | 'status-spot'
          | 'export-menu'
          | 'save-layout'
          | 'pen-bar'}
      />
    {/if}
  </div>
  <figcaption>{caption}</figcaption>
</figure>

<style>
  .help-figure {
    margin: 0;
    display: grid;
    gap: 0.5rem;
  }

  .stage {
    padding: 1rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-box);
    background: var(--color-base-200);
    overflow: hidden;
  }

  figcaption {
    color: var(--muted);
    line-height: 1.45;
  }
</style>
