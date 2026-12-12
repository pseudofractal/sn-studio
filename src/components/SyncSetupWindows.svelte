<script lang="ts">
  import GuideLink from './GuideLink.svelte';
  import SetupStep from './SetupStep.svelte';

  /** The Windows steps of the sync setup guide: install Drive for desktop, keep StarNote offline. */
  const { isDriveInstalled }: { isDriveInstalled: boolean } = $props();
</script>

<SetupStep title="Install Google Drive for desktop" isDone={isDriveInstalled}>
  <ol>
    <li>
      <GuideLink link="driveDownload">Download Drive for desktop</GuideLink> from Google and run
      <code>GoogleDriveSetup.exe</code>.
    </li>
    <li>Follow the installer, then choose <strong>Sign in with browser</strong>.</li>
    <li>Sign in with the Google account StarNote syncs to.</li>
  </ol>
  <p class="muted">
    Drive for desktop starts with Windows and shows its icon in the notification area of the
    taskbar. Google's guide: <GuideLink link="driveHelp">Use Google Drive for desktop</GuideLink>.
  </p>
</SetupStep>

<SetupStep title="Keep the StarNote folder on this computer">
  <p>
    Drive for desktop streams files at first: they show in File Explorer but download only when
    opened. Make the StarNote folder available offline, so every change StarNote makes downloads as
    it arrives.
  </p>
  <ol>
    <li>Open File Explorer and click <strong>Google Drive (G:)</strong> in the sidebar.</li>
    <li>Open <strong>My Drive</strong>.</li>
    <li>
      Right-click <strong>StarNote</strong>, then choose <strong>Offline access</strong> and
      <strong>Available offline</strong>. On Windows 11, choose <strong>Show more options</strong>
      first if the menu does not list it.
    </li>
    <li>
      Wait for the first download to finish. The Drive icon in the taskbar shows its progress.
    </li>
  </ol>
  <p class="muted">
    The drive letter can differ from G: if another drive has it. Instead of one folder, Drive can
    also mirror all of My Drive (Drive for desktop's settings, <strong>Preferences</strong>,
    <strong>Mirror files</strong>), which uses as much disk space as your whole My Drive. Google's
    guides: <GuideLink link="driveOffline">Use files offline</GuideLink>,
    <GuideLink link="driveStreamMirror">Stream and mirror files</GuideLink>.
  </p>
</SetupStep>
