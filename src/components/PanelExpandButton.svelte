<script lang="ts">
  import { Maximize2, Minimize2 } from '@lucide/svelte';
  import { studio } from '../lib/studio.svelte';

  const isExpanded = $derived(studio.layoutPreferences.sidePanelExpanded);
  const label = $derived(isExpanded ? 'Narrow panel' : 'Widen panel');
</script>

<button
  class="tool"
  title={label}
  aria-label={label}
  aria-pressed={isExpanded}
  onclick={() => studio.toggleSidePanelExpanded()}
>
  {#if isExpanded}<Minimize2 size={16} />{:else}<Maximize2 size={16} />{/if}
</button>
