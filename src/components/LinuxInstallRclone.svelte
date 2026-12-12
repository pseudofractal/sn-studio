<script lang="ts">
  import type { LinuxSetupStatus } from '../lib/desktop/api';
  import {
    installCommand,
    isNixMethod,
    nixApplyCommand,
    type InstallMethod,
  } from '../lib/desktop/linuxGuide';
  import CommandBlock from './CommandBlock.svelte';
  import GuideLink from './GuideLink.svelte';
  import SetupStep from './SetupStep.svelte';

  /**
   * Install rclone: one package manager command, or a Nix module that also adds the timer, so the
   * Nix methods need no separate timer step.
   */
  const { status, method }: { status: LinuxSetupStatus; method: InstallMethod } = $props();

  const packageCommand = $derived(installCommand(method));
  const applyCommand = $derived(nixApplyCommand(method));
  const title = $derived(
    isNixMethod(method) ? 'Add rclone and the copy timer to Nix' : 'Install rclone',
  );
</script>

<SetupStep {title} isDone={status.rclonePath !== null && !isNixMethod(method)}>
  {#if packageCommand}
    <p>Run this in a terminal:</p>
    <CommandBlock text={packageCommand} />
    {#if method === 'ubuntu'}
      <p class="muted">
        Ubuntu's rclone can be a few versions behind; it does all this guide needs. For the newest,
        use <GuideLink link="rcloneInstall">rclone's own install</GuideLink>.
      </p>
    {/if}
  {:else if method === 'homeManager'}
    <p>
      Add this module to your Home Manager configuration, for example as
      <code>sn-studio-sync.nix</code> listed in <code>imports</code>. It installs rclone and a timer
      that copies StarNote every {status.copyIntervalMinutes} minutes.
    </p>
    <CommandBlock text={status.nixSnippets.homeManager} language="nix" />
    <p>Then apply it:</p>
    <CommandBlock text={applyCommand!} />
    <p class="muted">
      If Home Manager runs as a NixOS module, rebuild NixOS instead. The timer fails until rclone is
      connected in the next step, then copies on its next run.
    </p>
  {:else if method === 'nixos'}
    <p>
      Add this module to your NixOS configuration, for example as
      <code>sn-studio-sync.nix</code> in <code>imports</code>. It installs rclone and a user timer
      that copies StarNote every {status.copyIntervalMinutes} minutes.
    </p>
    <CommandBlock text={status.nixSnippets.nixos} language="nix" />
    <p>Then apply it:</p>
    <CommandBlock text={applyCommand!} />
    <p class="muted">
      The timer fails until rclone is connected in the next step, then copies on its next run.
    </p>
  {:else}
    <p>
      Install rclone with your distribution's package manager, or follow
      <GuideLink link="rcloneInstall">rclone's install guide</GuideLink>.
    </p>
  {/if}
  {#if status.rclonePath}
    <p class="muted">Found on this computer: <code>{status.rclonePath}</code>.</p>
  {/if}
</SetupStep>
