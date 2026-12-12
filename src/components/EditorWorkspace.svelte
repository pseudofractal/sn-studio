<script lang="ts">
  import { studio } from '../lib/studio.svelte';
  import PageList from './PageList.svelte';
  import PageView from './PageView.svelte';
  import SidePanel from './SidePanel.svelte';
</script>

<main class="flex min-h-0 flex-1">
  <PageList />
  {#if studio.workspace === 'edit'}
    <PageView />
    <SidePanel />
  {:else}
    {#await Promise.all( [import('./PrintView.svelte'), import('./PrintPanel.svelte')] ) then [{ default: PrintView }, { default: PrintPanel }]}
      <PrintView />
      <PrintPanel />
    {/await}
  {/if}
</main>
