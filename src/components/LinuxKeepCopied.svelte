<script lang="ts">
  import type { LinuxSetupStatus } from '../lib/desktop/api';
  import {
    cronLine,
    enableTimerCommands,
    isNixMethod,
    timerCheckCommands,
    type InstallMethod,
  } from '../lib/desktop/linuxGuide';
  import { syncSetup } from '../lib/desktop/syncSetup.svelte';
  import { APP_NAME } from '../lib/brand';
  import CommandBlock from './CommandBlock.svelte';
  import SetupStep from './SetupStep.svelte';

  /**
   * Repeat the copy: a systemd user timer the app can add, the one in the Nix module, or a cron
   * line where systemd does not run.
   */
  const { status, method }: { status: LinuxSetupStatus; method: InstallMethod } = $props();

  const unitFolder = '~/.config/systemd/user';
</script>

<SetupStep
  title={`Keep the copy up to date every ${status.copyIntervalMinutes} minutes`}
  isDone={status.copyTimer === 'enabled'}
>
  {#if isNixMethod(method)}
    <p>The timer from your Nix module does this once it is applied. To see when it runs next:</p>
  {:else if !status.hasSystemd}
    <p>
      This computer does not run systemd, so repeat the copy with cron instead. Run
      <code>crontab -e</code> and add this line:
    </p>
    <CommandBlock text={cronLine(status)} language="" />
  {:else}
    <p>
      A systemd user timer runs the copy while you are logged in. {APP_NAME} can add its two files to
      <code>{unitFolder}</code>; it never replaces files of the same name.
    </p>
    <div class="flex flex-wrap items-center gap-2">
      <button
        class="btn btn-primary btn-sm"
        disabled={!status.rclonePath || status.copyTimer !== 'missing'}
        onclick={() => syncSetup.addCopyTimer()}
      >
        Add the timer
      </button>
      {#if !status.rclonePath}
        <span class="muted">Install rclone first.</span>
      {:else if status.copyTimer === 'added'}
        <span class="muted">Added.</span>
      {:else if status.copyTimer === 'enabled'}
        <span class="muted">Added and turned on.</span>
      {:else if status.copyTimer === 'different'}
        <span class="muted">
          Files named <code>{status.copyUnit}</code> already exist with other content; they were left
          alone.
        </span>
      {/if}
    </div>
    {#if status.copyTimer !== 'enabled'}
      <p>Then turn it on:</p>
      {#each enableTimerCommands(status) as command (command)}
        <CommandBlock text={command} />
      {/each}
    {/if}
    <details>
      <summary class="cursor-pointer">The two files, to add them yourself</summary>
      <div class="mt-2 flex flex-col gap-2">
        <p><code>{unitFolder}/{status.copyUnit}.service</code></p>
        <CommandBlock text={status.copyUnits.service} language="ini" />
        <p><code>{unitFolder}/{status.copyUnit}.timer</code></p>
        <CommandBlock text={status.copyUnits.timer} language="ini" />
      </div>
    </details>
    <p>To see when it runs next, and what the last copies did:</p>
  {/if}
  {#if status.hasSystemd}
    {#each timerCheckCommands(status) as command (command)}
      <CommandBlock text={command} />
    {/each}
  {/if}
</SetupStep>
