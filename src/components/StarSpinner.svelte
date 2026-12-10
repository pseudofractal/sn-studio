<script lang="ts">
  /**
   * A loading spinner: the logo's star on a disc, turning on its centre. A dot circles more slowly
   * on a circle just outside the tips, so the star keeps overtaking it, and leaves a glowing arc that
   * fades out over π/2.5 behind it. With reduced motion nothing turns; the dot and arc pulse.
   */
  import { STAR_PATH } from '../lib/brand';

  let { label }: { label: string } = $props();
  const uid = $props.id();
</script>

<div class="star-spinner" role="status">
  <span class="sr-only">{label}</span>
  <!-- The dot and its arc turn together, so the arc always trails the dot. -->
  <div class="orbit" aria-hidden="true">
    <svg class="star" viewBox="-1 -1 2 2">
      <defs>
        <linearGradient id={`${uid}-star`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" style:stop-color="var(--spinner-star-start)" />
          <stop offset="100%" style:stop-color="var(--spinner-star-end)" />
        </linearGradient>
      </defs>
      <path d={STAR_PATH} fill={`url(#${uid}-star)`} />
    </svg>
    <div class="trail">
      <div class="glow"><div class="arc"></div></div>
      <span class="dot"></span>
    </div>
  </div>
</div>

<style>
  .star-spinner {
    /* The logo's star colours: Catppuccin yellow into peach. */
    --spinner-star-start: var(--color-warning);
    --spinner-star-end: color-mix(in oklab, var(--color-warning) 65%, var(--color-error));
    /* From the centre: to the star's tips, and to the circle the dot traces outside them. */
    --spinner-tip: 1rem;
    --spinner-orbit: 1.375rem;
    --spinner-dot: 6px;
    --spinner-arc-width: 3px;
    /* One turn of each; the dot is the slower, so it falls behind the star. */
    --spinner-star-turn: 1.1s;
    --spinner-dot-turn: 1.8s;
    /* π/2.5: the arc is gone, glow and all, this far behind the dot. */
    --spinner-arc-angle: 72deg;
    display: grid;
    place-items: center;
    width: 4rem;
    height: 4rem;
    border-radius: 50%;
    background: var(--color-base-200);
    box-shadow: 0 4px 16px rgb(0 0 0 / 0.25);
  }

  .orbit {
    position: relative;
    width: calc(2 * var(--spinner-orbit));
    height: calc(2 * var(--spinner-orbit));
  }

  .star {
    position: absolute;
    inset: calc(var(--spinner-orbit) - var(--spinner-tip));
    width: calc(2 * var(--spinner-tip));
    height: calc(2 * var(--spinner-tip));
    animation: turn var(--spinner-star-turn) linear infinite;
  }

  /* The dot and its arc, both turning clockwise. */
  .trail {
    position: absolute;
    inset: 0;
    animation: turn var(--spinner-dot-turn) linear infinite;
  }

  /*
   * The glow is drawn from the arc's own opacity, so it fades with it. It sits on a wrapper because
   * an element's mask would otherwise cut away its own glow.
   */
  .glow {
    position: absolute;
    inset: calc(var(--spinner-arc-width) / -2);
    filter: drop-shadow(0 0 2px var(--spinner-star-start))
      drop-shadow(0 0 5px color-mix(in srgb, var(--spinner-star-start) 60%, transparent));
  }

  /* A ring on the dot's path, clear except for the stretch just behind the dot (it turns clockwise). */
  .arc {
    width: 100%;
    height: 100%;
    border-radius: 50%;
    background: conic-gradient(
      from calc(-1 * var(--spinner-arc-angle)),
      transparent 0deg,
      color-mix(in srgb, var(--spinner-star-start) 25%, transparent)
        calc(var(--spinner-arc-angle) * 0.5),
      color-mix(in srgb, var(--spinner-star-start) 70%, transparent)
        calc(var(--spinner-arc-angle) * 0.85),
      var(--spinner-star-start) var(--spinner-arc-angle),
      transparent var(--spinner-arc-angle)
    );
    mask: radial-gradient(
      closest-side,
      transparent calc(100% - var(--spinner-arc-width)),
      #000 calc(100% - var(--spinner-arc-width) + 0.5px),
      #000 calc(100% - 0.5px),
      transparent 100%
    );
  }

  /* At the head of the arc. */
  .dot {
    position: absolute;
    top: 0;
    left: 50%;
    width: var(--spinner-dot);
    height: var(--spinner-dot);
    translate: -50% -50%;
    border-radius: 50%;
    background: var(--spinner-star-start);
    box-shadow:
      0 0 4px 1px var(--spinner-star-start),
      0 0 10px 2px color-mix(in srgb, var(--spinner-star-start) 50%, transparent);
  }

  @keyframes turn {
    to {
      rotate: 1turn;
    }
  }

  @keyframes pulse {
    50% {
      opacity: 0.35;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .star {
      animation: none;
    }

    /* At rest a little behind the top tip rather than on it. */
    .trail {
      animation: none;
      rotate: -25deg;
    }

    .glow,
    .dot {
      animation: pulse 1.6s ease-in-out infinite;
    }
  }
</style>
