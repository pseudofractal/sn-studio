<script lang="ts">
  import { onMount } from 'svelte';
  import { ArrowUpRight, Download } from '@lucide/svelte';
  import { siteUrl } from '../../src/lib/platform';
  import HelpText from '../../src/components/HelpText.svelte';
  import { INSTALL_PLATFORMS, type InstallPlatform } from '../content/install';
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
</script>

<div class="page site-page">
  <header class="page-head">
    <h1>{tab === 'changelog' ? 'Changelog' : 'Download'}</h1>
    <nav class="section-tabs" aria-label="Download sections">
      <a
        class:active={tab === 'download'}
        href={siteUrl('/download')}
        aria-current={tab === 'download' ? 'page' : undefined}>Download</a
      >
      <a
        class:active={tab === 'changelog'}
        href={siteUrl('/download/changelog')}
        aria-current={tab === 'changelog' ? 'page' : undefined}>Changelog</a
      >
    </nav>
  </header>

  <div class="controls">
    <div class="channel-switch" role="radiogroup" aria-label="Release channel">
      <button
        class:active={channel === 'stable'}
        role="radio"
        aria-checked={channel === 'stable'}
        onclick={() => (channel = 'stable')}
      >
        Stable
      </button>
      <button
        class:active={channel === 'nightly'}
        role="radio"
        aria-checked={channel === 'nightly'}
        onclick={() => (channel = 'nightly')}
      >
        Nightly
      </button>
    </div>
    <div class="release-meta">
      {#if selectedRelease}
        <span>{releaseDateLabel(selectedRelease)}</span>
      {:else}
        <span>
          No {channel} release yet.
          <a href={RELEASES_PAGE} target="_blank" rel="noopener noreferrer">GitHub Releases</a>
        </span>
      {/if}
      {#if tab === 'download' && system && !system.isOther}
        <span class="detected">{system.label} {system.arch}</span>
      {/if}
    </div>
  </div>

  {#if tab === 'download'}
    <p class="viewer-line">
      No install needed — <a href={siteUrl('/viewer')}>open the web viewer</a>.
    </p>

    {#if system?.isOther}
      <p class="notice" role="note">
        Could not tell if this is a desktop ({system.label}). Pick your platform, or use the
        <a href={siteUrl('/viewer')}>web viewer</a>.
      </p>
    {/if}

    <div class="platform-tabs" role="tablist" aria-label="Platform">
      {#each INSTALL_PLATFORMS as entry (entry.id)}
        <button
          class:active={platform === entry.id}
          role="tab"
          aria-selected={platform === entry.id}
          onclick={() => (platform = entry.id)}
        >
          {entry.label}
        </button>
      {/each}
    </div>

    <section class="platform-panel" aria-label={`Install ${installPlatform.label}`}>
      {#if installPlatform.downloads.length}
        {#if selectedRelease}
          <div class="download-list">
            {#each installPlatform.downloads as download (download.asset)}
              {@const recommendedAsset = recommended(installPlatform, download)}
              {@const asset = assetFor(download.asset)}
              <a
                class={['download-row', recommendedAsset && 'is-recommended']}
                href={downloadHref(download.asset)}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span class="download-main">
                  <span class="download-name">
                    {download.label}
                    {#if recommendedAsset}<span class="tag">Recommended</span>{/if}
                  </span>
                  <span class="download-file">
                    {asset?.name ?? `${download.label} — available on GitHub Releases`}
                  </span>
                  {#if download.note && download.note !== 'Recommended'}
                    <span class="download-note">{download.note}</span>
                  {/if}
                </span>
                <Download size={20} aria-hidden="true" />
              </a>
            {/each}
          </div>
        {:else}
          <p class="empty-release">
            No {channel} release is published yet.
            <a href={RELEASES_PAGE} target="_blank" rel="noopener noreferrer"
              >Check GitHub Releases <ArrowUpRight size={15} aria-hidden="true" /></a
            >
          </p>
        {/if}
      {:else}
        <div class="command-line">
          <code>nix run github:pseudofractal/sn-studio</code>
        </div>
      {/if}

      <details class="install-notes">
        <summary>Install notes for {installPlatform.label}</summary>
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
      </details>
    </section>
  {:else}
    <section class="changelog" aria-label="Changelog">
      {#if channel === 'stable'}
        {#each STABLE_CHANGELOG as entry (entry.version)}
          {@const release = stableEntryRelease(entry.version)}
          <article class="release">
            <header class="release-head">
              <div>
                <h2>{entry.title}</h2>
                <p class="release-info">
                  <span>{entry.date}</span>
                  <span class="version">{entry.version}</span>
                </p>
              </div>
              {#if release}
                <a
                  class="site-button"
                  href={release.htmlUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <Download size={17} aria-hidden="true" /> Download
                </a>
              {/if}
            </header>
            <p class="release-summary">{entry.summary}</p>
            <div class="release-sections">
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
            </div>
          </article>
        {/each}
        {#if STABLE_CHANGELOG.length === 0}
          <p class="muted">No stable release notes yet.</p>
        {/if}
      {:else if nightlyReleases.length}
        {#each nightlyReleases as release (release.tag)}
          <article class="release is-nightly">
            <header class="release-head">
              <div>
                <h2>Nightly {release.version}</h2>
                <p class="release-info">
                  <span>{release.publishedAt.slice(0, 10)}</span>
                  <span class="version">{release.tag}</span>
                </p>
              </div>
              <a
                class="site-button"
                href={release.htmlUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                View release <ArrowUpRight size={16} aria-hidden="true" />
              </a>
            </header>
            <p class="release-summary">Commits since the previous nightly.</p>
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
          <p>No nightly builds yet.</p>
          <p class="muted">Nightlies are built on demand, or weekly when there are new commits.</p>
        </div>
      {/if}
    </section>
  {/if}
</div>

<style>
  .page {
    padding-top: clamp(2.5rem, 5vw, 4.25rem);
    padding-bottom: 5rem;
  }

  .page-head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: 1rem 2rem;
  }

  h1 {
    margin: 0;
    font-size: clamp(3rem, 6.5vw, 5.4rem);
    font-weight: 800;
    line-height: 0.95;
    letter-spacing: -0.06em;
  }

  .section-tabs {
    display: flex;
    gap: 1.5rem;
    padding-bottom: 0.25rem;
  }

  .section-tabs a {
    padding-bottom: 0.2rem;
    border-bottom: 2px solid transparent;
    color: var(--site-muted);
    font-weight: 600;
    text-decoration: none;
  }

  .section-tabs a:hover {
    color: var(--site-ink);
  }

  .section-tabs a.active {
    border-color: var(--site-accent);
    color: var(--site-ink);
  }

  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.85rem 1.25rem;
    margin-top: 2rem;
  }

  .channel-switch {
    display: inline-flex;
    overflow: hidden;
    border: 1px solid var(--site-line-strong);
    border-radius: 0.45rem;
  }

  .channel-switch button {
    min-height: 2.45rem;
    padding: 0.35rem 1rem;
    border: 0;
    background: transparent;
    color: var(--site-muted);
    font: inherit;
    font-weight: 600;
  }

  .channel-switch button:hover {
    color: var(--site-ink);
  }

  .channel-switch button.active {
    background: var(--site-accent);
    color: var(--site-accent-ink);
  }

  .release-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem 0.9rem;
    color: var(--site-muted);
  }

  .detected {
    padding-left: 0.9rem;
    border-left: 1px solid var(--site-line-strong);
  }

  .viewer-line {
    margin: 1.35rem 0 0;
    color: var(--site-muted);
  }

  .notice {
    margin: 1.25rem 0 0;
    padding-left: 0.85rem;
    border-left: 2px solid var(--site-warn);
    color: var(--site-muted);
    line-height: 1.55;
  }

  .platform-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 1.6rem;
    margin: 1.75rem 0 0;
    border-bottom: 1px solid var(--site-line);
  }

  .platform-tabs button {
    margin-bottom: -1px;
    padding: 0.55rem 0;
    border: 0;
    border-bottom: 2px solid transparent;
    background: transparent;
    color: var(--site-muted);
    font: inherit;
    font-weight: 600;
  }

  .platform-tabs button:hover {
    color: var(--site-ink);
  }

  .platform-tabs button.active {
    border-color: var(--site-accent);
    color: var(--site-ink);
  }

  .platform-panel {
    padding-top: 1.6rem;
  }

  .download-list {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    max-width: 52rem;
  }

  .download-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 1rem 1.15rem;
    border: 1px solid var(--site-line-strong);
    border-radius: 0.55rem;
    background: var(--site-surface);
    color: var(--site-ink);
    text-decoration: none;
    transition:
      border-color 140ms ease-out,
      background-color 140ms ease-out;
  }

  .download-row:hover {
    border-color: var(--site-ink);
    color: var(--site-ink);
  }

  .download-row.is-recommended {
    border-color: var(--site-accent);
    background: var(--site-accent-soft);
  }

  .download-row:focus-visible {
    outline: 2px solid var(--site-accent);
    outline-offset: 2px;
  }

  .download-row :global(svg) {
    flex: none;
    color: var(--site-muted);
  }

  .download-row.is-recommended :global(svg) {
    color: var(--site-accent);
  }

  .download-main {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 0.2rem;
  }

  .download-name {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.55rem;
    font-weight: 650;
  }

  .tag {
    color: var(--site-accent);
    font-weight: 600;
  }

  .download-row.is-recommended .tag {
    color: var(--site-ink);
  }

  .download-file,
  .download-note {
    overflow: hidden;
    color: var(--site-muted);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .empty-release {
    margin: 0;
    max-width: 52rem;
    padding: 1rem 0;
    color: var(--site-muted);
    line-height: 1.55;
  }

  .empty-release a {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    font-weight: 600;
    white-space: nowrap;
  }

  .command-line {
    max-width: 52rem;
    padding: 1rem 1.15rem;
    border: 1px solid var(--site-line-strong);
    border-radius: 0.55rem;
    background: var(--site-surface);
    overflow-x: auto;
  }

  .command-line code {
    font-family: var(--site-mono);
    white-space: nowrap;
  }

  .install-notes {
    max-width: 52rem;
    margin-top: 1.5rem;
    border-top: 1px solid var(--site-line);
  }

  .install-notes summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.9rem 0;
    cursor: pointer;
    font-weight: 600;
    list-style: none;
  }

  .install-notes summary::-webkit-details-marker {
    display: none;
  }

  .install-notes summary::after {
    content: '+';
    color: var(--site-muted);
    font-size: 1.35rem;
    line-height: 1;
  }

  .install-notes[open] summary::after {
    content: '−';
  }

  .install-copy {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
    padding: 0.25rem 0 0.75rem;
    color: var(--site-muted);
    line-height: 1.7;
  }

  .install-copy p {
    margin: 0;
    max-width: 68ch;
  }

  .install-copy :global(strong) {
    color: var(--site-ink);
  }

  .install-copy :global(code) {
    padding: 0.08rem 0.3rem;
    border-radius: 0.25rem;
    background: var(--site-raised);
    color: var(--site-ink);
    font-family: var(--site-mono);
  }

  .code-block {
    overflow: hidden;
    border: 1px solid var(--site-line);
    border-radius: 0.5rem;
    background: var(--site-raised);
  }

  .code-label {
    padding: 0.6rem 0.9rem 0;
    color: var(--site-muted);
    font-weight: 600;
  }

  .code-block pre {
    margin: 0;
    padding: 0.85rem 0.9rem 0.95rem;
    overflow-x: auto;
    font-size: 1rem;
    line-height: 1.6;
  }

  .code-block code {
    font-family: var(--site-mono);
    white-space: pre;
  }

  .changelog {
    margin-top: 2.5rem;
  }

  .release {
    padding: 2.25rem 0 2.5rem;
    border-top: 1px solid var(--site-line);
  }

  .release-head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: 1rem;
  }

  .release-head h2 {
    margin: 0 0 0.45rem;
    font-size: clamp(1.8rem, 3.4vw, 2.6rem);
    font-weight: 750;
    line-height: 1.08;
    letter-spacing: -0.04em;
  }

  .release-info {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 0.85rem;
    margin: 0;
    color: var(--site-muted);
  }

  .version {
    padding: 0.15rem 0.5rem;
    border: 1px solid var(--site-line-strong);
    border-radius: 0.35rem;
    font-family: var(--site-mono);
    font-variant-numeric: tabular-nums;
  }

  .release-summary {
    margin: 1.1rem 0 1.4rem;
    max-width: 58ch;
    color: var(--site-muted);
    font-size: 1.05rem;
    line-height: 1.6;
  }

  .release-sections {
    display: flex;
    flex-direction: column;
    gap: 1.1rem;
    max-width: 60rem;
  }

  .release-section {
    padding-left: 1rem;
    border-left: 2px solid var(--site-accent);
  }

  .release-section.tone-fix {
    border-left-color: var(--site-ok);
  }

  .release-section.tone-improvement {
    border-left-color: var(--site-ink);
  }

  .release-section.tone-note {
    border-left-color: var(--site-warn);
  }

  .release-section h3 {
    margin: 0 0 0.35rem;
    font-size: 1.05rem;
    font-weight: 650;
  }

  .release-section ul,
  .commit-list {
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
    margin: 0;
    padding-left: 1.25rem;
    line-height: 1.55;
  }

  .release-section li::marker,
  .commit-list li::marker {
    color: var(--site-accent);
  }

  .release-section li strong {
    font-weight: 600;
  }

  .commit-list {
    max-width: 60rem;
  }

  .commit-list a {
    text-decoration: none;
  }

  .commit-list a:hover {
    text-decoration: underline;
  }

  @media (max-width: 640px) {
    .detected {
      padding-left: 0;
      border-left: 0;
    }

    .download-row {
      padding: 0.9rem 1rem;
    }
  }
</style>
