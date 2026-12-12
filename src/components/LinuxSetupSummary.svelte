<script lang="ts">
  import type { LinuxSetupStatus } from '../lib/desktop/api';
  import {
    defaultInstallMethod,
    INSTALL_METHODS,
    type InstallMethod,
  } from '../lib/desktop/linuxGuide';
  import { syncSetup } from '../lib/desktop/syncSetup.svelte';
  import { APP_NAME } from '../lib/brand';
  import CommandBlock from './CommandBlock.svelte';
  import GuideLink from './GuideLink.svelte';

  /**
   * What the Linux guide found on this computer, and the tabs that choose how rclone is installed.
   */
  const {
    status,
    method,
    onPick,
  }: { status: LinuxSetupStatus; method: InstallMethod; onPick: (method: InstallMethod) => void } =
    $props();

  const PACKAGING_NAMES = { appimage: 'an AppImage', flatpak: 'a Flatpak', other: null } as const;

  const recommendedMethod = $derived(defaultInstallMethod(status));
  const packagingName = $derived(PACKAGING_NAMES[status.packaging]);
  const nixNote = $derived.by(() => {
    if (status.distro === 'nixos') return status.hasHomeManager ? ', with Home Manager' : '';
    if (!status.hasNix) return '';
    return status.hasHomeManager ? ', with Nix and Home Manager' : ', with Nix';
  });
</script>

<div class="flex flex-col gap-3">
  <p>
    This computer runs <strong>{status.distroName}</strong>{nixNote}.
    {#if packagingName}{APP_NAME} runs as {packagingName}.{/if}
    Google makes no Drive for desktop for Linux, so the free tool rclone keeps a read-only copy of StarNote
    in <code>{status.copyFolder}</code>. If you prefer an app with a window,
    <GuideLink link="insync">Insync</GuideLink> (paid) syncs Google Drive too; choose its StarNote folder
    in the last step.
  </p>
  <div class="flex flex-wrap items-center gap-2" data-guide-skip>
    <button class="btn btn-sm btn-ghost" onclick={() => syncSetup.load()}>
      Check this computer again
    </button>
    <span class="muted">after installing rclone or turning on the timer.</span>
  </div>
  {#if status.packaging === 'flatpak'}
    <div role="note" class="alert alert-warning alert-soft flex-col items-start gap-1">
      <p>
        {APP_NAME} runs in a Flatpak sandbox, so it cannot see rclone or add the timer. Run the commands
        below in a terminal, then let {APP_NAME} read the copy:
      </p>
      <CommandBlock
        text={`flatpak override --user --filesystem=${status.copyFolder} ${status.flatpakId ?? 'APP_ID'}`}
      />
    </div>
  {/if}
  <div class="flex flex-wrap items-center gap-2" data-guide-skip>
    <span>Install with</span>
    <div role="tablist" aria-label="Install with" class="tabs tabs-box flex-wrap">
      {#each INSTALL_METHODS as option (option.method)}
        <button
          role="tab"
          class={['tab', option.method === method && 'tab-active']}
          aria-selected={option.method === method}
          onclick={() => onPick(option.method)}
        >
          {option.label}{option.method === recommendedMethod ? ' (this computer)' : ''}
        </button>
      {/each}
    </div>
  </div>
</div>
