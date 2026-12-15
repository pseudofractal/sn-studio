<script lang="ts">
  /**
   * Where a synced notebook stands with Google Drive, as a ring; a click syncs it.
   *
   * One arc does everything, so each state grows out of the last. While rclone checks, a short arc
   * turns. Once it copies, the arc's length is the share copied. When the notebook is up to date
   * the arc closes into a green ring over a green disc; when the sync fails it turns red around an
   * exclamation mark. A notebook not checked yet shows only the faint track.
   *
   * While the pointer is over the ring, its tooltip counts down to the copy timer's next run.
   */
  import { notebookSync, syncLabel } from '../lib/desktop/notebookSync.svelte';

  let { notebookId }: { notebookId: string } = $props();

  const RADIUS = 8.5;
  const CIRCUMFERENCE = 2 * Math.PI * RADIUS;
  /** The share of the ring the turning arc covers while checking. */
  const CHECKING_SHARE = 0.25;

  const record = $derived(notebookSync.record(notebookId));
  const syncState = $derived(record?.state);
  const isRunning = $derived(syncState?.kind === 'checking' || syncState?.kind === 'copying');
  const arcShare = $derived.by(() => {
    switch (syncState?.kind) {
      case 'checking':
        return CHECKING_SHARE;
      case 'copying':
        return syncState.fraction;
      case 'synced':
      case 'failed':
        return 1;
      default:
        return 0;
    }
  });
  const TICK_MS = 1_000;
  let isHovered = $state(false);
  let now = $state(new Date());
  let nextCopyAt = $state<Date | null>(null);
  let isAskingNextCopy = false;

  async function refreshNextCopy(): Promise<void> {
    if (isAskingNextCopy) return;
    isAskingNextCopy = true;
    try {
      nextCopyAt = await notebookSync.nextTimerCopy();
    } finally {
      isAskingNextCopy = false;
    }
    now = new Date();
  }

  // The countdown ticks only while the tooltip can be seen. Once the timer's run is due, systemd
  // is asked again for the run after it.
  $effect(() => {
    if (!isHovered) return;
    now = new Date();
    void refreshNextCopy();
    const ticker = setInterval(() => {
      now = new Date();
      if (nextCopyAt && now >= nextCopyAt) void refreshNextCopy();
    }, TICK_MS);
    return () => clearInterval(ticker);
  });

  const label = $derived(syncLabel(record, now, nextCopyAt));
</script>

<button
  class={['btn btn-sm btn-ghost sync-ring px-1.5', `is-${syncState?.kind ?? 'idle'}`]}
  onclick={() => void notebookSync.sync(notebookId)}
  onpointerenter={() => (isHovered = true)}
  onpointerleave={() => (isHovered = false)}
  onfocus={() => (isHovered = true)}
  onblur={() => (isHovered = false)}
  title={label}
  aria-label={label}
  aria-busy={isRunning}
>
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    <circle class="disc" cx="12" cy="12" r={RADIUS} />
    <circle class="track" cx="12" cy="12" r={RADIUS} />
    <g class="spin">
      <circle
        class="arc"
        cx="12"
        cy="12"
        r={RADIUS}
        stroke-dasharray={CIRCUMFERENCE}
        stroke-dashoffset={CIRCUMFERENCE * (1 - arcShare)}
      />
    </g>
    {#if syncState?.kind === 'failed'}
      <path class="mark" d="M12 7.6v5.4" />
      <circle class="mark-dot" cx="12" cy="16" r="1.15" />
    {/if}
  </svg>
</button>

<style>
  .sync-ring {
    --ring-colour: var(--color-base-content);
    --ring-fill: transparent;
  }

  .sync-ring.is-checking,
  .sync-ring.is-copying {
    --ring-colour: var(--color-info);
  }

  .sync-ring.is-copying {
    --ring-fill: color-mix(in oklab, var(--color-info) 12%, transparent);
  }

  .sync-ring.is-synced {
    --ring-colour: var(--color-success);
    --ring-fill: color-mix(in oklab, var(--color-success) 24%, transparent);
  }

  .sync-ring.is-failed {
    --ring-colour: var(--color-error);
    --ring-fill: color-mix(in oklab, var(--color-error) 20%, transparent);
  }

  circle,
  path {
    fill: none;
  }

  .disc {
    fill: var(--ring-fill);
    transition: fill 300ms ease;
  }

  .track {
    stroke: color-mix(in oklab, var(--color-base-content) 22%, transparent);
    stroke-width: 2;
  }

  .arc {
    stroke: var(--ring-colour);
    stroke-width: 2.25;
    stroke-linecap: round;
    /* The arc starts at twelve o'clock and grows clockwise. */
    transform: rotate(-90deg);
    transform-origin: 12px 12px;
    transition:
      stroke-dashoffset 400ms cubic-bezier(0.3, 0.7, 0.4, 1),
      stroke 300ms ease;
  }

  .is-idle .arc {
    stroke-linecap: butt;
  }

  .spin {
    transform-origin: 12px 12px;
  }

  .is-checking .spin {
    animation: turn 0.9s linear infinite;
  }

  .mark {
    stroke: var(--color-error);
    stroke-width: 2.25;
    stroke-linecap: round;
  }

  .mark-dot {
    fill: var(--color-error);
  }

  @keyframes turn {
    to {
      transform: rotate(360deg);
    }
  }

  @keyframes pulse {
    50% {
      opacity: 0.35;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .arc,
    .disc {
      transition: none;
    }

    .is-checking .spin {
      animation: pulse 1.6s ease-in-out infinite;
    }
  }
</style>
