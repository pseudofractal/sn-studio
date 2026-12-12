<script lang="ts">
  import { Check, Copy, X } from '@lucide/svelte';
  import { CopyFeedback } from '../lib/copyFeedback.svelte';
  import { guideMarkdown } from '../lib/guideMarkdown';
  import type { SetupPlatform } from '../lib/desktop/api';
  import { syncSetup } from '../lib/desktop/syncSetup.svelte';
  import { APP_NAME } from '../lib/brand';
  import FindStarNoteFolder from './FindStarNoteFolder.svelte';
  import GuideLink from './GuideLink.svelte';
  import SetupStep from './SetupStep.svelte';
  import {
    defaultInstallMethod,
    INSTALL_METHODS,
    type InstallMethod,
  } from '../lib/desktop/linuxGuide';
  import LinuxSetupSummary from './LinuxSetupSummary.svelte';
  import SyncSetupLinux from './SyncSetupLinux.svelte';
  import SyncSetupMac from './SyncSetupMac.svelte';
  import SyncSetupWindows from './SyncSetupWindows.svelte';

  /**
   * How to bring StarNote's Google Drive folder to this computer, for the platform it runs on:
   * set up sync on the tablet, bring the folder here (Drive for desktop on Windows and macOS, an
   * rclone copy on Linux), then choose it.
   */
  const { onClose }: { onClose: () => void } = $props();

  type GuidePlatform = Exclude<SetupPlatform, 'other'>;
  const PLATFORM_TABS: { platform: GuidePlatform; label: string }[] = [
    { platform: 'windows', label: 'Windows' },
    { platform: 'macos', label: 'macOS' },
    { platform: 'linux', label: 'Linux' },
  ];
  /** Where Drive for desktop puts the StarNote folder by default. */
  const STAR_NOTE_PATHS: Record<Exclude<GuidePlatform, 'linux'>, string> = {
    windows: 'G:\\My Drive\\StarNote',
    macos: 'Google Drive › My Drive › StarNote',
  };

  let dialog: HTMLDialogElement;
  /** Everything the guide shows below its title, copied as Markdown by "Copy guide". */
  let guideContent: HTMLElement;
  const guideCopy = new CopyFeedback();
  /** The tab picked by hand; until then, the platform this computer runs. */
  let pickedPlatform = $state<GuidePlatform | null>(null);

  const detectedPlatform = $derived(syncSetup.status?.platform ?? null);
  const shownPlatform = $derived.by((): GuidePlatform => {
    if (pickedPlatform) return pickedPlatform;
    return detectedPlatform === 'macos' || detectedPlatform === 'linux'
      ? detectedPlatform
      : 'windows';
  });
  const isShownPlatformDetected = $derived(shownPlatform === detectedPlatform);
  /** Searching looks in this computer's folders, so it fits only the platform it runs. */
  const canSearch = $derived(isShownPlatformDetected);
  /** Set only when the guide runs on Linux. */
  const linuxStatus = $derived(syncSetup.status?.linux ?? null);
  /** The Linux install method picked by hand; until then, the one that fits this computer. */
  let pickedMethod = $state<InstallMethod | null>(null);
  const linuxMethod = $derived(
    pickedMethod ?? (linuxStatus ? defaultInstallMethod(linuxStatus) : 'other'),
  );
  const isLinuxShown = $derived(shownPlatform === 'linux');
  const isDriveInstalledHere = $derived(
    isShownPlatformDetected && syncSetup.status?.isDriveInstalled === true,
  );

  /** The guide as shown, as Markdown for a chat or an agent, with the choices that shaped it. */
  function copyGuide() {
    const platformLabel = PLATFORM_TABS.find((tab) => tab.platform === shownPlatform)!.label;
    const methodLabel = INSTALL_METHODS.find((option) => option.method === linuxMethod)!.label;
    const shownFor =
      isLinuxShown && linuxStatus
        ? `${platformLabel}, installing with ${methodLabel}`
        : platformLabel;
    const heading = `# Set up StarNote's Google Drive sync for ${APP_NAME} (${shownFor})`;
    void guideCopy.copy(`${heading}\n\n${guideMarkdown(guideContent)}`);
  }

  $effect(() => {
    dialog.showModal();
    void syncSetup.load();
  });
</script>

<dialog bind:this={dialog} class="modal" onclose={onClose}>
  <div class="modal-box flex max-h-[90vh] max-w-3xl flex-col gap-5">
    <div class="flex items-center gap-2">
      <h2 class="text-lg font-semibold">Set up Google Drive sync</h2>
      <span class="flex-1"></span>
      <button
        class="btn btn-ghost btn-sm"
        title="Copy this guide as Markdown, for example to paste into a chat or an AI agent"
        onclick={copyGuide}
      >
        {#if guideCopy.isCopied}
          <Check size={16} aria-hidden="true" /> Copied
        {:else}
          <Copy size={16} aria-hidden="true" /> Copy guide
        {/if}
      </button>
      <button
        class="btn btn-ghost btn-sm btn-square"
        aria-label="Close"
        onclick={() => dialog.close()}
      >
        <X size={18} />
      </button>
    </div>

    <div bind:this={guideContent} class="flex flex-col gap-5">
      <p>
        StarNote syncs your notebooks to a StarNote folder in your Google Drive. {APP_NAME} reads a copy
        of that folder on this computer, which a sync tool such as Google Drive for desktop keeps up to
        date. {APP_NAME} itself never connects to the internet.
      </p>

      <div role="tablist" aria-label="Computer" class="tabs tabs-box w-fit">
        {#each PLATFORM_TABS as tab (tab.platform)}
          <button
            role="tab"
            class={['tab', tab.platform === shownPlatform && 'tab-active']}
            aria-selected={tab.platform === shownPlatform}
            onclick={() => (pickedPlatform = tab.platform)}
          >
            {tab.label}{tab.platform === detectedPlatform ? ' (this computer)' : ''}
          </button>
        {/each}
      </div>

      <div role="tabpanel" class="flex flex-col gap-5">
        {#if isLinuxShown && linuxStatus}
          <LinuxSetupSummary
            status={linuxStatus}
            method={linuxMethod}
            onPick={(method) => (pickedMethod = method)}
          />
        {:else if isLinuxShown}
          <p>
            Google makes no Drive for desktop for Linux, so the guide sets up the free tool rclone.
            Open this guide on your Linux computer: it finds the distribution and gives the commands
            for it.
          </p>
        {/if}
        <ol class="steps-list">
          <SetupStep title="Turn on Google Drive sync in StarNote">
            <p>
              On your tablet, turn on syncing with Google Drive in StarNote's settings and sign in
              with your Google account. Leave the tablet online until it has synced.
            </p>
            <p class="muted">
              To check, open <GuideLink link="myDrive">My Drive</GuideLink> in your browser: it should
              have a StarNote folder with a <code>sync</code> folder inside.
            </p>
          </SetupStep>

          {#if shownPlatform === 'windows'}
            <SyncSetupWindows isDriveInstalled={isDriveInstalledHere} />
          {:else if shownPlatform === 'macos'}
            <SyncSetupMac isDriveInstalled={isDriveInstalledHere} />
          {:else if linuxStatus}
            <SyncSetupLinux status={linuxStatus} method={linuxMethod} />
          {/if}

          <SetupStep title={`Choose the folder in ${APP_NAME}`}>
            <p>
              {#if shownPlatform === 'linux' && linuxStatus}
                The copy is <code>{linuxStatus.copyFolder}</code>.
                {APP_NAME} can look for it.
              {:else if shownPlatform === 'linux'}
                Choose the StarNote folder your sync tool keeps.
              {:else}
                The folder is usually <code>{STAR_NOTE_PATHS[shownPlatform]}</code>.
                {#if canSearch}{APP_NAME} can look for it.{/if}
              {/if}
            </p>
            <FindStarNoteFolder {canSearch} onFollowed={() => dialog.close()} />
          </SetupStep>
        </ol>
      </div>

      <section class="flex flex-col gap-2" aria-labelledby="sync-setup-after">
        <h3 id="sync-setup-after" class="font-semibold">Once it is set up</h3>
        <ul class="list-disc pl-5">
          <li>
            Notebooks update in {APP_NAME} as soon as your sync tool downloads StarNote's changes. Google
            Drive for desktop does this while it runs.
          </li>
          <li>{APP_NAME} only reads the StarNote folder; it never changes StarNote's files.</li>
          <li>
            Your edits are kept in <code>StarNote/{APP_NAME}</code> by default.
            {#if isLinuxShown}
              <code>rclone copy</code> only downloads, so they stay on this computer.
            {:else}
              Drive for desktop uploads that folder to your Google Drive beside StarNote's files. To
              keep your edits on this computer only, choose another folder in Settings.
            {/if}
          </li>
        </ul>
      </section>
    </div>
  </div>
  <form method="dialog" class="modal-backdrop">
    <button>close</button>
  </form>
</dialog>

<style>
  .steps-list {
    counter-reset: setup-step;
    display: flex;
    flex-direction: column;
    gap: 1.5rem;
    list-style: none;
    padding-left: 0;
  }
</style>
