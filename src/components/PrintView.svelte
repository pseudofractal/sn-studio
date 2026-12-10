<script lang="ts">
  import { studio } from '../lib/studio.svelte';
  import SheetPreview from './SheetPreview.svelte';

  const MAX_SHEET_WIDTH = 820; // CSS pixels
  const SIDE_PADDING = 48;

  let containerWidth = $state(0);
  let showGuides = $state(true);

  const sheets = $derived(studio.pages.filter((ref) => ref.included));
  const sheetWidth = $derived(
    Math.max(120, Math.min(MAX_SHEET_WIDTH, containerWidth - 2 * SIDE_PADDING)),
  );
</script>

<section class="flex min-w-0 flex-1 flex-col bg-base-300">
  <div class="flex items-center gap-3 border-b border-[var(--line)] bg-base-200 px-3 py-1.5">
    <span class="muted">{sheets.length} sheet{sheets.length === 1 ? '' : 's'}</span>
    <div class="flex-1"></div>
    <label class="flex cursor-pointer items-center gap-2">
      <input type="checkbox" class="toggle toggle-primary toggle-xs" bind:checked={showGuides} />
      Margin guides
    </label>
  </div>
  <div class="min-h-0 flex-1 overflow-y-auto py-6" bind:clientWidth={containerWidth}>
    {#if sheets.length === 0}
      <p class="muted mt-20 text-center">Tick pages in the list on the left to print them.</p>
    {:else if containerWidth}
      <div class="space-y-6">
        {#each sheets as ref, index (`${ref.noteKey}/${ref.pageIndex}`)}
          <SheetPreview
            pageRef={ref}
            {index}
            count={sheets.length}
            width={sheetWidth}
            {showGuides}
          />
        {/each}
      </div>
    {/if}
  </div>
</section>
