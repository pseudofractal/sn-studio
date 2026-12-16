<script lang="ts">
  import { onMount } from 'svelte';
  import {
    ArrowUpRight,
    BookOpen,
    CalendarDays,
    Download,
    History,
    MonitorDown,
    Terminal,
  } from '@lucide/svelte';
  import { APP_NAME } from '../../src/lib/brand';
  import { siteUrl } from '../../src/lib/platform';
  import HelpText from '../../src/components/HelpText.svelte';
  import SiteShell from '../components/SiteShell.svelte';
  import {
    INSTALL_PLATFORMS,
    type InstallPlatform,
    type InstallPlatformId,
  } from '../content/install';
  import { STABLE_CHANGELOG } from '../content/changelog';
  import {
    RELEASES_PAGE,
    findAsset,
    latestRelease,
    releaseDateLabel,
    releasesFor,
    type AssetKey,
    type ReleaseChannel,
    type ReleaseInfo,
  } from '../lib/releases';
  import { detectSystem, type DetectedSystem, type DownloadPlatform } from '../lib/system';

  const { tab }: { tab: 'download' | 'changelog' } = $props();

  let channel = $state<ReleaseChannel>('stable');
  let platform = $state<DownloadPlatform>('linux');
  let system = $state<DetectedSystem | null>(null);

  const selectedRelease = $derived(latestRelease(channel));
  const stableReleases = $derived(releasesFor('stable'));
  const nightlyReleases = $derived(releasesFor('nightly'));
  const installPlatform = $derived(
    INSTALL_PLATFORMS.find((entry) => entry.id === platform) ?? INSTALL_PLATFORMS[0],
  );

  onMount(() => {
    void detectSystem().then((detected) => {
      system = detected;
      if (!detected.isOther) platform = detected.platform;
    });
  });

  function assetFor(key: AssetKey, release: ReleaseInfo | null = selectedRelease) {
    return findAsset(release, key);
  }

  function downloadHref(key: AssetKey): string {
    return assetFor(key)?.url ?? selectedRelease?.htmlUrl ?? RELEASES_PAGE;
  }

  function versionText(text: string): string {
    return text.replaceAll('<version>', selectedRelease?.version ?? '<version>');
  }

  function recommended(
    entry: InstallPlatform,
    download: InstallPlatform['downloads'][number],
  ): boolean {
    if (download.note === 'Recommended') return true;
    if (entry.id === 'windows') {
      return (system?.arch ?? 'x64') === download.arch;
    }
    if (entry.id === 'macos') {
      return (system?.arch ?? 'arm64') === download.arch;
    }
    if (entry.id === 'linux') return download.asset === 'linuxAppImage';
    return false;
  }

  function stableEntryRelease(version: string): ReleaseInfo | null {
    return stableReleases.find((release) => release.version === version) ?? null;
  }

  const platformIcon: Record<InstallPlatformId, typeof Download> = {
    windows: MonitorDown,
    macos: MonitorDown,
    linux: Terminal,
    nix: Terminal,
  };
</script>

<SiteShell path="/download">
  <div class="page">
    <header class="page-head">
      <p class="kicker">Get {APP_NAME}</p>
      <h1>{tab === 'changelog' ? 'Changelog' : 'Download'}</h1>
      <p class="page-lead">
        {#if tab === 'changelog'}
          Stable release notes and nightly build logs. Stable entries are handwritten; nightly
          entries list the commits included since the previous nightly.
        {:else}
          Use the viewer in your browser, or install the desktop app for writing, editing and
          StarNote sync. Choose <strong>Stable</strong> for regular releases or
          <strong>Nightly</strong>
          for dated development builds.
        {/if}
      </p>
      <div class="tab-row" role="tablist" aria-label="Download sections">
        <a
          class={['btn btn-sm', tab === 'download' ? 'btn-primary' : 'btn-ghost']}
          href={siteUrl('/download')}
          role="tab"
          aria-selected={tab === 'download'}
        >
          <Download size={17} /> Download
        </a>
        <a
          class={['btn btn-sm', tab === 'changelog' ? 'btn-primary' : 'btn-ghost']}
          href={siteUrl('/download/changelog')}
          role="tab"
          aria-selected={tab === 'changelog'}
        >
          <History size={17} /> Changelog
        </a>
      </div>
    </header>

    <div class="channel-row">
      <div class="join" role="radiogroup" aria-label="Release channel">
        <button
          class={['btn btn-sm join-item', channel === 'stable' && 'btn-primary']}
          role="radio"
          aria-checked={channel === 'stable'}
          onclick={() => (channel = 'stable')}
        >
          Stable
        </button>
        <button
          class={['btn btn-sm join-item', channel === 'nightly' && 'btn-primary']}
          role="radio"
          aria-checked={channel === 'nightly'}
          onclick={() => (channel = 'nightly')}
        >
          Nightly
        </button>
      </div>
      {#if selectedRelease}
        <span class="release-label">
          <CalendarDays size={16} aria-hidden="true" />
          {channel === 'nightly' ? 'Latest nightly' : 'Latest stable'}:
          <strong>{releaseDateLabel(selectedRelease)}</strong>
        </span>
      {:else}
        <span class="muted">
          {channel === 'nightly'
            ? 'No nightly builds published yet.'
            : 'No stable release published yet.'}
          <a href={RELEASES_PAGE} target="_blank" rel="noopener noreferrer">View releases</a>
        </span>
      {/if}
    </div>

    {#if tab === 'download'}
      <div class="viewer-callout">
        <div>
          <strong>No install needed.</strong>
          <span class="muted">Open .note files directly in your browser.</span>
        </div>
        <a class="btn btn-sm" href={siteUrl('/viewer')}>
          <BookOpen size={17} /> Open the web viewer
        </a>
      </div>

      {#if system?.isOther}
        <div class="notice" role="note">
          We could not tell whether this is a desktop computer ({system.label}). Pick your platform
          below, or use the web viewer.
        </div>
      {:else if system}
        <p class="detected muted">
          Detected {system.label}
          {system.arch}. The recommended installer for your system is marked below.
        </p>
      {/if}

      <div class="platform-tabs" role="tablist" aria-label="Platform">
        {#each INSTALL_PLATFORMS as entry (entry.id)}
          {@const Icon = platformIcon[entry.id]}
          <button
            class={['platform-tab', platform === entry.id && 'is-active']}
            role="tab"
            aria-selected={platform === entry.id}
            onclick={() => (platform = entry.id)}
          >
            <Icon size={18} aria-hidden="true" />
            {entry.label}
          </button>
        {/each}
      </div>

      <section class="platform-panel" aria-label={`Install ${installPlatform.label}`}>
        <div class="panel-head">
          <h2>{installPlatform.label}</h2>
          <p class="muted">{installPlatform.summary}</p>
        </div>

        {#if installPlatform.downloads.length}
          {#if selectedRelease}
            <div class="download-list">
              {#each installPlatform.downloads as download (download.asset)}
                {@const recommendedAsset = recommended(installPlatform, download)}
                {@const asset = assetFor(download.asset)}
                <a
                  class={['download-card', recommendedAsset && 'is-recommended']}
                  href={downloadHref(download.asset)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span class="download-icon"><Download size={20} aria-hidden="true" /></span>
                  <span class="download-text">
                    <span class="download-name">
                      {download.label}
                      {#if recommendedAsset}<span class="tag">Recommended</span>{/if}
                    </span>
                    <span class="muted download-file"
                      >{asset?.name ?? `${download.label} — available on GitHub Releases`}</span
                    >
                    {#if download.note && download.note !== 'Recommended'}
                      <span class="muted">{download.note}</span>
                    {/if}
                  </span>
                  <ArrowUpRight size={18} aria-hidden="true" />
                </a>
              {/each}
            </div>
          {:else}
            <div class="empty-release">
              <p>
                <strong>No {channel} release is published yet.</strong>
                The installers will appear here automatically once a release is published on GitHub.
              </p>
              <a class="btn btn-sm" href={RELEASES_PAGE} target="_blank" rel="noopener noreferrer">
                Open GitHub Releases <ArrowUpRight size={16} />
              </a>
              <p class="muted">
                The instructions below match the installers that the release workflow builds.
              </p>
            </div>
          {/if}
        {/if}

        <div class="install-copy">
          {#each installPlatform.blocks as block, index (index)}
            {#if block.kind === 'p'}
              <p><HelpText text={versionText(block.text)} /></p>
            {:else}
              <div class="code-block">
                {#if block.label}<p class="code-label">{block.label}</p>{/if}
                <pre><code>{block.text}</code></pre>
              </div>
            {/if}
          {/each}
        </div>
      </section>
    {:else}
      <section class="changelog" aria-label="Changelog">
        {#if channel === 'stable'}
          {#each STABLE_CHANGELOG as entry (entry.version)}
            {@const release = stableEntryRelease(entry.version)}
            <article class="release-card">
              <header class="release-head">
                <div>
                  <p class="release-date">{entry.date}</p>
                  <h2>{entry.title}</h2>
                </div>
                <div class="release-side">
                  <span class="version-pill">{entry.version}</span>
                  {#if release}
                    <a
                      class="btn btn-sm"
                      href={release.htmlUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Download size={16} /> Download {entry.date}
                    </a>
                  {/if}
                </div>
              </header>
              <p class="release-summary">{entry.summary}</p>
              {#each entry.sections as section (section.title)}
                <section class={['release-section', `tone-${section.tone ?? 'feature'}`]}>
                  <h3>{section.title}</h3>
                  <ul>
                    {#each section.items as item (item.text)}
                      <li>
                        <strong>{item.text}</strong>
                        {#if item.detail}<span class="muted"> — {item.detail}</span>{/if}
                      </li>
                    {/each}
                  </ul>
                </section>
              {/each}
            </article>
          {/each}
          {#if STABLE_CHANGELOG.length === 0}
            <p class="muted">No stable release notes have been written yet.</p>
          {/if}
        {:else if nightlyReleases.length}
          {#each nightlyReleases as release (release.tag)}
            <article class="release-card is-nightly">
              <header class="release-head">
                <div>
                  <p class="release-date">{release.publishedAt.slice(0, 10)}</p>
                  <h2>Nightly {release.version}</h2>
                </div>
                <div class="release-side">
                  <span class="version-pill">{release.tag}</span>
                  <a
                    class="btn btn-sm"
                    href={release.htmlUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    View release <ArrowUpRight size={16} />
                  </a>
                </div>
              </header>
              <p class="release-summary">
                Development build from main. The commits included since the previous nightly:
              </p>
              {#if release.commits.length}
                <ul class="commit-list">
                  {#each release.commits as commit (commit.text)}
                    <li>
                      {#if commit.url}
                        <a href={commit.url} target="_blank" rel="noopener noreferrer"
                          >{commit.text}</a
                        >
                      {:else}
                        {commit.text}
                      {/if}
                    </li>
                  {/each}
                </ul>
              {:else}
                <p class="muted">No commit list was included with this nightly.</p>
              {/if}
            </article>
          {/each}
        {:else}
          <div class="empty-release">
            <p><strong>No nightly builds have been published yet.</strong></p>
            <p class="muted">
              Nightlies are built manually or when a week has passed since the last nightly and main
              has new commits.
            </p>
          </div>
        {/if}
      </section>
    {/if}
  </div>
</SiteShell>

<style>
  .page {
    width: min(72rem, 100%);
    margin: 0 auto;
    padding: 2.5rem 1.25rem 4rem;
  }

  .page-head {
    max-width: 50rem;
  }

  .kicker {
    margin: 0 0 0.4rem;
    color: var(--color-primary);
    font-weight: 650;
  }

  h1 {
    margin: 0 0 0.75rem;
    font-size: clamp(2rem, 3.6vw, 2.8rem);
    line-height: 1.15;
    letter-spacing: -0.03em;
  }

  .page-lead {
    margin: 0 0 1.25rem;
    color: var(--muted);
    font-size: 1.075rem;
    line-height: 1.65;
  }

  .tab-row {
    display: flex;
    gap: 0.5rem;
    margin-bottom: 1.5rem;
  }

  .channel-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 1rem;
    margin-bottom: 1.5rem;
  }

  .release-label {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    color: var(--muted);
  }

  .viewer-callout {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    margin-bottom: 1rem;
    padding: 1rem 1.25rem;
    border: 1px solid color-mix(in oklab, var(--color-secondary) 35%, var(--line));
    border-radius: var(--radius-box);
    background: color-mix(in oklab, var(--color-secondary) 8%, var(--color-base-200));
  }

  .viewer-callout div {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }

  .notice,
  .empty-release {
    padding: 1rem 1.25rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-box);
    background: var(--color-base-200);
    line-height: 1.55;
  }

  .notice {
    margin-bottom: 1rem;
  }

  .empty-release {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.75rem;
    margin-bottom: 1.25rem;
  }

  .empty-release p {
    margin: 0;
  }

  .detected {
    margin: 0 0 0.75rem;
  }

  .platform-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 0.375rem;
    margin-bottom: 1rem;
  }

  .platform-tab {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding: 0.5rem 0.85rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-field);
    background: var(--color-base-200);
    color: var(--muted);
    font-weight: 550;
  }

  .platform-tab:hover {
    color: var(--color-base-content);
  }

  .platform-tab.is-active {
    border-color: color-mix(in oklab, var(--color-primary) 55%, var(--line));
    background: color-mix(in oklab, var(--color-primary) 14%, var(--color-base-100));
    color: var(--color-primary);
  }

  .platform-panel {
    padding: 1.5rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-box);
    background: var(--color-base-200);
  }

  .panel-head h2 {
    margin: 0 0 0.25rem;
    font-size: 1.5rem;
  }

  .panel-head p {
    margin: 0 0 1rem;
  }

  .download-list {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(18rem, 1fr));
    gap: 0.75rem;
    margin-bottom: 1.25rem;
  }

  .download-card {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.9rem 1rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-field);
    background: var(--color-base-100);
    color: inherit;
    text-decoration: none;
    transition:
      border-color 140ms ease-out,
      translate 140ms ease-out;
  }

  .download-card:hover {
    border-color: var(--color-primary);
    translate: 0 -1px;
  }

  .download-card.is-recommended {
    border-color: color-mix(in oklab, var(--color-primary) 55%, var(--line));
    box-shadow: 0 0 0 1px color-mix(in oklab, var(--color-primary) 25%, transparent);
  }

  .download-icon {
    display: grid;
    place-items: center;
    width: 2.25rem;
    height: 2.25rem;
    flex: none;
    border-radius: var(--radius-field);
    background: color-mix(in oklab, var(--color-primary) 15%, transparent);
    color: var(--color-primary);
  }

  .download-text {
    display: flex;
    min-width: 0;
    flex: 1;
    flex-direction: column;
    gap: 0.15rem;
  }

  .download-name {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    font-weight: 650;
  }

  .download-file {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .tag {
    padding: 0.1rem 0.45rem;
    border-radius: 999px;
    background: var(--color-primary);
    color: var(--color-primary-content);
    font-size: 0.88rem;
    font-weight: 650;
  }

  .install-copy {
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
    line-height: 1.65;
  }

  .install-copy p {
    margin: 0;
  }

  .code-block {
    overflow: hidden;
    border: 1px solid var(--line);
    border-radius: var(--radius-field);
    background: var(--color-base-300);
  }

  .code-label {
    padding: 0.5rem 0.85rem 0;
    color: var(--muted);
    font-weight: 600;
  }

  .code-block pre {
    margin: 0;
    padding: 0.85rem;
    overflow-x: auto;
    font-size: 0.95rem;
    line-height: 1.55;
  }

  .release-card {
    margin-bottom: 1.5rem;
    padding: 1.5rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-box);
    background: var(--color-base-200);
  }

  .release-card.is-nightly {
    border-color: color-mix(in oklab, var(--color-secondary) 35%, var(--line));
  }

  .release-head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 1rem;
  }

  .release-date {
    margin: 0 0 0.25rem;
    color: var(--muted);
    font-weight: 550;
  }

  .release-head h2 {
    margin: 0;
    font-size: 1.65rem;
    line-height: 1.2;
  }

  .release-side {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }

  .version-pill {
    padding: 0.3rem 0.65rem;
    border: 1px solid var(--line);
    border-radius: 999px;
    background: var(--color-base-100);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  .release-summary {
    margin: 0.75rem 0 1.25rem;
    color: var(--muted);
    line-height: 1.65;
    max-width: 62ch;
  }

  .release-section {
    margin-top: 1rem;
    padding: 0.85rem 1rem;
    border-left: 3px solid var(--color-primary);
    border-radius: 0 var(--radius-field) var(--radius-field) 0;
    background: var(--color-base-100);
  }

  .release-section.tone-fix {
    border-left-color: var(--color-success);
  }

  .release-section.tone-improvement {
    border-left-color: var(--color-secondary);
  }

  .release-section.tone-note {
    border-left-color: var(--color-warning);
  }

  .release-section h3 {
    margin: 0 0 0.5rem;
    font-size: 1.05rem;
    font-weight: 650;
  }

  .release-section ul {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    margin: 0;
    padding-left: 1.25rem;
    line-height: 1.55;
  }

  .release-section li::marker {
    color: var(--color-primary);
  }

  .commit-list {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    margin: 0;
    padding-left: 1.25rem;
    line-height: 1.5;
  }

  .commit-list a {
    color: var(--color-secondary);
  }

  .commit-list a:hover {
    text-decoration: underline;
  }

  @media (max-width: 700px) {
    .release-head {
      flex-direction: column;
    }

    .download-list {
      grid-template-columns: 1fr;
    }
  }
</style>
