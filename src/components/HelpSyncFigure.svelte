<script lang="ts">
  /** Illustrations for the sync help pages: the flow into SN Studio, the sync ring and each platform's folder path. */
  import {
    ArrowDown,
    ArrowRight,
    BookOpen,
    ChevronRight,
    CircleCheck,
    Cloud,
    FolderOpen,
    FolderSync,
    HardDrive,
    Laptop,
    Monitor,
    RefreshCw,
    Tablet,
    Terminal,
  } from '@lucide/svelte';

  const {
    figure,
  }: {
    figure: 'sync-flow' | 'sync-ring' | 'windows-drive' | 'mac-drive' | 'linux-rclone';
  } = $props();
</script>

{#if figure === 'sync-flow'}
  <div class="flow-list">
    <div class="flow-step">
      <span class="flow-icon"><Tablet size={20} /></span>
      <div>
        <strong>StarNote on your tablet or phone</strong>
        <span>You write, and StarNote syncs the notebook to Google Drive.</span>
      </div>
    </div>
    <span class="flow-arrow"><ArrowDown size={18} /></span>
    <div class="flow-step">
      <span class="flow-icon"><Cloud size={20} /></span>
      <div>
        <strong>Google Drive</strong>
        <span>The StarNote folder in your Drive holds the latest synced version.</span>
      </div>
    </div>
    <span class="flow-arrow"><ArrowDown size={18} /></span>
    <div class="flow-step">
      <span class="flow-icon"><FolderSync size={20} /></span>
      <div>
        <strong>Sync tool on this computer</strong>
        <span>Drive for desktop (Windows, macOS) or rclone copy (Linux) downloads new files.</span>
      </div>
    </div>
    <span class="flow-arrow"><ArrowDown size={18} /></span>
    <div class="flow-step">
      <span class="flow-icon"><HardDrive size={20} /></span>
      <div>
        <strong>StarNote folder on this computer</strong>
        <span>Your local copy, with <code>sync/</code>, backups and SN Studio’s save folder.</span>
      </div>
    </div>
    <span class="flow-arrow"><ArrowDown size={18} /></span>
    <div class="flow-step is-app">
      <span class="flow-icon"><BookOpen size={20} /></span>
      <div>
        <strong>SN Studio reads the notebook</strong>
        <span>It watches this folder and never writes back to it or to Google Drive.</span>
      </div>
    </div>
  </div>
{:else if figure === 'sync-ring'}
  <div class="rings">
    <div class="ring-item">
      <span class="ring checking"><span class="ring-inner"></span></span>
      <span>Checking</span>
    </div>
    <div class="ring-item">
      <span class="ring copying"><span class="ring-inner"></span></span>
      <span>Copying</span>
    </div>
    <div class="ring-item">
      <span class="ring synced"><span class="ring-inner"></span></span>
      <span>Synced</span>
    </div>
    <div class="ring-item">
      <span class="ring failed"><span class="ring-inner">!</span></span>
      <span>Failed</span>
    </div>
  </div>
{:else if figure === 'windows-drive'}
  <div class="path-mock">
    <p class="path-head"><Monitor size={18} /> Windows · Google Drive for desktop</p>
    <div class="path-chain">
      <div class="path-step">
        <span class="path-icon"><HardDrive size={18} /></span>
        <strong>Google Drive (G:)</strong>
        <span>in File Explorer</span>
      </div>
      <span class="path-arrow"><ChevronRight size={18} aria-hidden="true" /></span>
      <div class="path-step">
        <span class="path-icon"><FolderOpen size={18} /></span>
        <strong>My Drive</strong>
        <span>your Google Drive</span>
      </div>
      <span class="path-arrow"><ChevronRight size={18} aria-hidden="true" /></span>
      <div class="path-step is-goal">
        <span class="path-icon"><FolderOpen size={18} /></span>
        <strong>StarNote</strong>
        <span class="ok"><CircleCheck size={15} /> Available offline</span>
      </div>
    </div>
  </div>
{:else if figure === 'mac-drive'}
  <div class="path-mock">
    <p class="path-head"><Laptop size={18} /> macOS · Google Drive for desktop</p>
    <div class="path-chain">
      <div class="path-step">
        <span class="path-icon"><HardDrive size={18} /></span>
        <strong>Google Drive</strong>
        <span>in Finder › Locations</span>
      </div>
      <span class="path-arrow"><ChevronRight size={18} aria-hidden="true" /></span>
      <div class="path-step">
        <span class="path-icon"><FolderOpen size={18} /></span>
        <strong>My Drive</strong>
        <span>your Google Drive</span>
      </div>
      <span class="path-arrow"><ChevronRight size={18} aria-hidden="true" /></span>
      <div class="path-step is-goal">
        <span class="path-icon"><FolderOpen size={18} /></span>
        <strong>StarNote</strong>
        <span class="ok"><CircleCheck size={15} /> Available offline</span>
      </div>
    </div>
  </div>
{:else if figure === 'linux-rclone'}
  <div class="path-mock">
    <p class="path-head"><Terminal size={18} /> Linux · rclone copy</p>
    <div class="path-chain">
      <div class="path-step">
        <span class="path-icon"><Cloud size={18} /></span>
        <strong>Google Drive</strong>
        <span><code>starnote:StarNote</code>, read-only</span>
      </div>
      <span class="path-arrow"><ArrowRight size={18} aria-hidden="true" /></span>
      <div class="path-step">
        <span class="path-icon"><RefreshCw size={18} /></span>
        <strong>rclone copy</strong>
        <span>every 2 minutes, or click the ring</span>
      </div>
      <span class="path-arrow"><ArrowRight size={18} aria-hidden="true" /></span>
      <div class="path-step is-goal">
        <span class="path-icon"><FolderOpen size={18} /></span>
        <strong><code>~/StarNote</code></strong>
        <span class="ok"><CircleCheck size={15} /> Watched by SN Studio</span>
      </div>
    </div>
  </div>
{/if}

<style>
  .flow-list {
    display: grid;
    gap: 0.25rem;
    max-width: 34rem;
    margin: 0 auto;
  }

  .flow-step {
    display: grid;
    grid-template-columns: 2.25rem minmax(0, 1fr);
    gap: 0.75rem;
    align-items: center;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-field);
    background: var(--color-base-100);
    line-height: 1.4;
  }

  .flow-step.is-app {
    border-color: color-mix(in oklab, var(--color-primary) 45%, var(--line));
    background: color-mix(in oklab, var(--color-primary) 8%, var(--color-base-100));
  }

  .flow-icon {
    display: grid;
    place-items: center;
    width: 2.25rem;
    height: 2.25rem;
    border-radius: var(--radius-field);
    background: color-mix(in oklab, var(--color-primary) 14%, transparent);
    color: var(--color-primary);
  }

  .flow-step strong {
    display: block;
    font-weight: 600;
  }

  .flow-step div > span {
    color: var(--muted);
  }

  .flow-arrow {
    display: grid;
    place-items: center;
    height: 1.25rem;
    color: var(--muted);
  }

  .rings {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-around;
    gap: 0.75rem 1.25rem;
  }

  .ring-item {
    display: grid;
    justify-items: center;
    gap: 0.375rem;
    min-width: 4.5rem;
  }

  .ring {
    display: grid;
    place-items: center;
    width: 2.75rem;
    height: 2.75rem;
    border-radius: 999px;
    background: color-mix(in oklab, var(--color-base-content) 16%, transparent);
  }

  .ring-inner {
    display: grid;
    place-items: center;
    width: 2rem;
    height: 2rem;
    border-radius: 999px;
    background: var(--color-base-100);
    font-weight: 700;
  }

  .ring.checking {
    background: conic-gradient(
      var(--color-info) 0 25%,
      color-mix(in oklab, var(--color-base-content) 16%, transparent) 0
    );
  }

  .ring.copying {
    background: conic-gradient(
      var(--color-info) 0 62%,
      color-mix(in oklab, var(--color-base-content) 16%, transparent) 0
    );
  }

  .ring.copying .ring-inner {
    background: color-mix(in oklab, var(--color-info) 14%, var(--color-base-100));
  }

  .ring.synced {
    background: var(--color-success);
  }

  .ring.synced .ring-inner {
    background: color-mix(in oklab, var(--color-success) 35%, var(--color-base-100));
  }

  .ring.failed {
    background: var(--color-error);
  }

  .ring.failed .ring-inner {
    color: var(--color-error);
  }

  .path-mock {
    display: grid;
    gap: 0.625rem;
  }

  .path-head {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin: 0;
    font-weight: 600;
    line-height: 1.3;
  }

  .path-head :global(svg) {
    flex: none;
    color: var(--color-primary);
  }

  .path-chain {
    display: flex;
    flex-wrap: wrap;
    align-items: stretch;
    justify-content: center;
    gap: 0.5rem;
  }

  .path-step {
    display: flex;
    flex: 1 1 8.5rem;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.125rem;
    min-width: 8rem;
    max-width: 13rem;
    padding: 0.625rem 0.75rem;
    border: 1px solid var(--line);
    border-radius: var(--radius-field);
    background: var(--color-base-100);
    line-height: 1.35;
  }

  .path-step.is-goal {
    border-color: color-mix(in oklab, var(--color-primary) 45%, var(--line));
  }

  .path-icon {
    color: var(--muted);
    margin-bottom: 0.125rem;
  }

  .path-step > span:not(.path-icon):not(.ok) {
    color: var(--muted);
  }

  .path-step .ok {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    color: var(--color-success);
    font-weight: 500;
  }

  .path-arrow {
    display: grid;
    flex: none;
    place-items: center;
    align-self: center;
    color: var(--muted);
  }

  code {
    font-family: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace;
    font-size: 1rem;
  }
</style>
