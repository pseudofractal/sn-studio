<script lang="ts">
  import GuideLink from './GuideLink.svelte';
  import SetupStep from './SetupStep.svelte';

  /**
   * The Linux guide's step for a Google sign-in client of the user's own: rclone's shared one is
   * being retired during 2026, and Google limits it heavily before then.
   */
</script>

<SetupStep title="Make your own Google sign-in for rclone">
  <p>
    rclone, the free tool that copies the folder, needs a sign-in client of your own from Google
    Cloud. It costs nothing and takes about ten minutes, once. Use any Google account; the one
    StarNote syncs to is simplest.
  </p>
  <ol>
    <li>
      Open the <GuideLink link="googleCloudDriveApi">Google Drive API</GuideLink> page. Create a project
      when asked (any name, for example "SN Studio sync"), then click <strong>Enable</strong>.
    </li>
    <li>
      Open <GuideLink link="googleCloudAuth">Google Auth Platform</GuideLink> and click
      <strong>Get started</strong>. Enter an app name and your email, choose
      <strong>External</strong> as the audience, then finish.
    </li>
    <li>
      Under <strong>Data Access</strong>, click <strong>Add or remove scopes</strong>, tick
      <code>…/auth/drive.readonly</code> (see and download all your Google Drive files), and save. rclone
      asks for this read-only access only.
    </li>
    <li>
      Open <GuideLink link="googleCloudBranding">Branding</GuideLink> and complete the required fields.
      Add your app's home page link and a privacy policy link on the same site, put the site's domain
      under <strong>Authorized domains</strong>, and check that your developer contact email is
      filled in. Save. Google keeps <strong>Publish app</strong> disabled until Branding is complete.
    </li>
    <li>
      Open <GuideLink link="googleCloudAudience">Audience</GuideLink> and click
      <strong>Publish app</strong>, then confirm. An app left in testing makes you sign in again
      every week.
    </li>
    <li>
      Open <GuideLink link="googleCloudClients">Clients</GuideLink>, click
      <strong>Create client</strong>, choose <strong>Desktop app</strong> and click
      <strong>Create</strong>. Keep the window with the <strong>Client ID</strong> and
      <strong>Client secret</strong> open for the next steps.
    </li>
  </ol>
  <p class="muted">
    Google does not review an app only you use, so signing in later shows "Google hasn't verified
    this app". That is expected for your own client: click <strong>Advanced</strong>, then
    <strong>Go to</strong> your app. rclone's own guide has more detail:
    <GuideLink link="rcloneClientId">Making your own client ID</GuideLink>.
  </p>
</SetupStep>
