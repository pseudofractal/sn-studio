<script lang="ts">
  import { X } from '@lucide/svelte';
  import { settings } from '../lib/desktop/settings.svelte';
  import { DISCLAIMER } from '../lib/brand';
  import SettingsFolders from './SettingsFolders.svelte';
  import SettingsPreferences from './SettingsPreferences.svelte';

  const { onClose }: { onClose: () => void } = $props();

  let dialog: HTMLDialogElement;

  $effect(() => {
    dialog.showModal();
    void settings.load();
  });
</script>

<dialog bind:this={dialog} class="modal" onclose={onClose}>
  <div class="modal-box flex max-h-[90vh] max-w-2xl flex-col gap-6">
    <div class="flex items-center justify-between">
      <h2 class="text-lg font-semibold">Settings</h2>
      <button
        class="btn btn-ghost btn-sm btn-square"
        aria-label="Close"
        onclick={() => dialog.close()}
      >
        <X size={18} />
      </button>
    </div>

    {#if settings.current}
      <SettingsFolders current={settings.current} />
      <hr class="border-base-300" />
      <SettingsPreferences current={settings.current} />
    {/if}
    <p class="muted">{DISCLAIMER}</p>
  </div>
  <form method="dialog" class="modal-backdrop">
    <button>close</button>
  </form>
</dialog>
