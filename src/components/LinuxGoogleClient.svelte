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
    Cloud. It costs nothing and takes about five minutes, once. Use the Google account StarNote
    syncs to: Google's Personal mode works only with the account that created it.
  </p>
  <ol>
    <li>
      Open <GuideLink link="googleCloudPersonal">Personal mode</GuideLink> with the Google account StarNote
      syncs to. Keep <strong>Create a new project</strong> (the default name
      <code>personal-mode-app</code> is fine) or choose an existing Personal mode project. Set
      <strong>Application type</strong> to <strong>Desktop app</strong>, leave
      <strong>Use this client for an AI-powered agent</strong> unticked, tick the terms box, then
      click <strong>Continue</strong>.
    </li>
    <li>
      In the <strong>OAuth client created</strong> window, copy the <strong>Client ID</strong> and
      <strong>Client secret</strong>, or click <strong>Download JSON</strong>. Google shows the full
      secret only once; if you lose it, open
      <GuideLink link="googleCloudClients">Clients</GuideLink> and add a new secret.
    </li>
    <li>
      Open the <GuideLink link="googleCloudDriveApi">Google Drive API</GuideLink> page. Check that the
      project selector at the top is the Personal mode project you just used, then click
      <strong>Enable</strong>. If the page shows <strong>Manage</strong>, the API is already on.
    </li>
  </ol>
  <p class="muted">
    Personal mode works only with the Google account that created it. It needs no Branding page,
    publishing or verification, has no 7-day testing expiry and shows no unverified-app warning.
    rclone's own guide has more detail:
    <GuideLink link="rcloneClientId">Making your own client ID</GuideLink>.
  </p>
  <p class="muted">
    Already made an External app? Existing External projects cannot be switched to Personal mode.
    Create a new Personal mode project, or complete
    <GuideLink link="googleCloudBranding">Branding</GuideLink> (home page link, privacy policy link, authorized
    domain and developer contact email) and publish it under
    <GuideLink link="googleCloudAudience">Audience</GuideLink>.
  </p>
</SetupStep>
