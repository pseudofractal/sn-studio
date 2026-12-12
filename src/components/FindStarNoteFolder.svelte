<script lang="ts">
  import { Search } from '@lucide/svelte';
  import { syncLibrary } from '../lib/desktop/syncLibrary.svelte';
  import { syncSetup } from '../lib/desktop/syncSetup.svelte';
  import { APP_NAME } from '../lib/brand';

  /**
   * The guide's last step: look for the StarNote folder where Drive for desktop keeps My Drive,
   * or choose it by hand. `onFollowed` runs once a folder is followed.
   */
  const { canSearch, onFollowed }: { canSearch: boolean; onFollowed: () => void } = $props();

  const isMac = $derived(syncSetup.status?.platform === 'macos');
  const isLinux = $derived(syncSetup.status?.platform === 'linux');

  async function follow(pick: () => Promise<boolean>) {
    if (await pick()) onFollowed();
  }
</script>

<div class="flex flex-wrap gap-2">
  {#if canSearch}
    <button
      class="btn btn-primary btn-sm"
      disabled={syncSetup.isSearching}
      onclick={() => syncSetup.findStarNoteFolders()}
    >
      {#if syncSetup.isSearching}
        <span class="loading loading-spinner loading-xs"></span> Looking…
      {:else}
        <Search size={16} aria-hidden="true" /> Find my StarNote folder
      {/if}
    </button>
  {/if}
  <button class="btn btn-sm" onclick={() => follow(() => syncLibrary.choose())}>
    Choose it myself…
  </button>
</div>

{#if syncSetup.foundFolders?.length}
  <ul class="found" aria-label="StarNote folders found">
    {#each syncSetup.foundFolders as folder (folder)}
      <li class="flex items-center gap-2">
        <span class="folder" title={folder}>{folder}</span>
        <button
          class="btn btn-primary btn-sm shrink-0"
          onclick={() => follow(() => syncLibrary.useFound(folder))}
        >
          Use this folder
        </button>
      </li>
    {/each}
  </ul>
{:else if syncSetup.foundFolders}
  <div role="note" class="alert alert-warning alert-soft flex-col items-start gap-1">
    <p>No StarNote folder with synced notebooks was found yet. Check that:</p>
    <ul class="list-disc pl-5">
      {#if isLinux}
        <li>
          The first rclone copy to <code>~/StarNote</code> has finished. With many notebooks it takes
          a few minutes.
        </li>
      {:else}
        <li>Drive for desktop is running and signed in to the account StarNote syncs to.</li>
      {/if}
      <li>
        StarNote has synced at least once, so My Drive has a StarNote folder with sync inside.
      </li>
      {#if isMac}
        <li>If macOS asked whether {APP_NAME} may open files in Google Drive, you allowed it.</li>
      {/if}
    </ul>
    <p>Or choose the StarNote folder yourself.</p>
  </div>
{/if}

<style>
  .found {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    list-style: none;
    padding-left: 0;
  }

  .folder {
    min-width: 0;
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: var(--font-mono, ui-monospace, monospace);
  }
</style>
