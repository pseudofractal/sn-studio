<script lang="ts">
  import type { LinuxSetupStatus } from '../lib/desktop/api';
  import {
    checkCommand,
    connectCommand,
    firstCopyCommand,
    reconnectCommand,
    type InstallMethod,
  } from '../lib/desktop/linuxGuide';
  import { APP_NAME } from '../lib/brand';
  import CommandBlock from './CommandBlock.svelte';
  import LinuxGoogleClient from './LinuxGoogleClient.svelte';
  import LinuxInstallRclone from './LinuxInstallRclone.svelte';
  import LinuxKeepCopied from './LinuxKeepCopied.svelte';
  import SetupStep from './SetupStep.svelte';

  /**
   * The Linux steps: a Google client of your own, rclone, a read-only remote, a first copy into
   * `~/StarNote`, and a timer that repeats it. Render inside the guide's `<ol>`.
   */
  const { status, method }: { status: LinuxSetupStatus; method: InstallMethod } = $props();

  // Pasted only to fill in the command below; never stored or sent anywhere.
  let clientId = $state('');
  let clientSecret = $state('');
</script>

<LinuxGoogleClient />

<LinuxInstallRclone {status} {method} />

<SetupStep title="Connect rclone to Google Drive">
  <p data-guide-skip>Paste the client ID and secret from Google Cloud to fill in the command:</p>
  <div class="grid gap-2 sm:grid-cols-2" data-guide-skip>
    <label class="flex flex-col gap-1">
      <span>Client ID</span>
      <input
        class="input input-sm w-full"
        bind:value={clientId}
        autocomplete="off"
        spellcheck="false"
      />
    </label>
    <label class="flex flex-col gap-1">
      <span>Client secret</span>
      <input
        class="input input-sm w-full"
        type="password"
        bind:value={clientSecret}
        autocomplete="off"
        spellcheck="false"
      />
    </label>
  </div>
  <CommandBlock
    text={connectCommand(status.rcloneRemote, clientId, clientSecret)}
    guideText={connectCommand(status.rcloneRemote, '', '')}
  />
  <ol>
    <li>Run the command. Your browser opens to sign in to Google.</li>
    <li>Choose the account StarNote syncs to.</li>
    <li>
      At "Google hasn't verified this app", click <strong>Advanced</strong>, then
      <strong>Go to</strong> your app, and allow it to see your Drive files.
    </li>
    <li>When the browser says "Success", go back to the terminal.</li>
  </ol>
  <p class="muted">
    The remote is called <code>{status.rcloneRemote}</code>, apart from any remote you already have,
    and can only read. If the browser does not open, or signing in fails later, run:
  </p>
  <CommandBlock text={reconnectCommand(status.rcloneRemote)} />
  <p>Check that rclone sees StarNote's folders (<code>sync</code> among them):</p>
  <CommandBlock text={checkCommand(status)} />
</SetupStep>

<SetupStep title="Make the first copy">
  <p>
    This downloads the whole StarNote folder, which can be a gigabyte or more, so the first run
    takes a while. Later copies only fetch what changed.
  </p>
  <CommandBlock text={firstCopyCommand(status)} />
  <p class="muted">
    <code>rclone copy</code> only adds and updates files here; it never deletes anything in
    <code>{status.copyFolder}</code>, so {APP_NAME}'s own folder inside it is safe. Do not use
    <code>rclone sync</code>, which would delete it, or <code>rclone mount</code>, whose changes
    {APP_NAME} cannot see as they arrive.
  </p>
</SetupStep>

<LinuxKeepCopied {status} {method} />
