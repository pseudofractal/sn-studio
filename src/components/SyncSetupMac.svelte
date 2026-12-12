<script lang="ts">
  import GuideLink from './GuideLink.svelte';
  import SetupStep from './SetupStep.svelte';

  /** The macOS steps of the sync setup guide: install and enable Drive, keep StarNote offline. */
  const { isDriveInstalled }: { isDriveInstalled: boolean } = $props();
</script>

<SetupStep title="Install Google Drive for desktop" isDone={isDriveInstalled}>
  <ol>
    <li>
      <GuideLink link="driveDownload">Download Drive for desktop</GuideLink> from Google and open
      <code>GoogleDrive.dmg</code>.
    </li>
    <li>
      Double-click <code>GoogleDrive.pkg</code> and follow the installer. It asks for your Mac's password.
    </li>
    <li>
      Open Google Drive from Applications and sign in with the Google account StarNote syncs to.
    </li>
    <li>
      Open Finder, click <strong>Google Drive</strong> under <strong>Locations</strong> in the
      sidebar, and click <strong>Enable</strong> at the top right if Finder shows it. Without this, macOS
      does not show your Drive files.
    </li>
  </ol>
  <p class="muted">
    Google's guide: <GuideLink link="driveMacHelp">Use Drive for desktop on macOS</GuideLink>.
  </p>
</SetupStep>

<SetupStep title="Keep the StarNote folder on this Mac">
  <p>
    Drive for desktop streams files at first: they show in Finder but download only when opened.
    Make the StarNote folder available offline, so every change StarNote makes downloads as it
    arrives.
  </p>
  <ol>
    <li>
      In Finder, click <strong>Google Drive</strong> in the sidebar and open
      <strong>My Drive</strong>.
    </li>
    <li>
      Control-click <strong>StarNote</strong>, then choose <strong>Offline access</strong> and
      <strong>Available offline</strong>.
    </li>
    <li>
      Wait for the first download to finish. The Drive icon in the menu bar shows its progress.
    </li>
  </ol>
  <p class="muted">
    Instead of one folder, Drive can also mirror all of My Drive (Drive for desktop's settings,
    <strong>Preferences</strong>, <strong>Mirror files</strong>), which uses as much disk space as
    your whole My Drive.
  </p>
  <p class="muted">
    Google's guides: <GuideLink link="driveOffline">Use files offline</GuideLink>,
    <GuideLink link="driveStreamMirror">Stream and mirror files</GuideLink>.
  </p>
</SetupStep>
