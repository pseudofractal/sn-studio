<script lang="ts" module>
  /** A place marked along the rail: a contents heading, or a page with search hits. */
  export interface PositionMark {
    kind: 'heading' | 'hit';
    /** Where the page starts, from 0 at the top of the notebook to 1 at its end. */
    fraction: number;
    /** The page's position in the page list. */
    position: number;
    label: string;
  }
</script>

<script lang="ts">
  /**
   * A slim scroll bar beside the pages that shows where you are in the notebook, with a tick for
   * each contents heading and a dot for each page with search hits. Clicking or dragging along it
   * moves there; hovering names the page and the heading it falls under.
   */
  let {
    marks,
    thumb,
    pageCount,
    onScrub,
  }: {
    marks: PositionMark[];
    /** The part of the notebook on screen, as fractions of the whole. */
    thumb: { start: number; end: number };
    pageCount: number;
    onScrub: (fraction: number) => void;
  } = $props();

  let track = $state<HTMLDivElement>();
  let hoverFraction = $state<number | null>(null);
  let isDragging = $state(false);

  /** One page's share of the rail, for stepping with the keyboard. */
  const pageShare = $derived(pageCount ? 1 / pageCount : 0);
  const currentPageNumber = $derived(Math.min(pageCount, Math.floor(thumb.start * pageCount) + 1));
  const isEverythingShown = $derived(thumb.start <= 0 && thumb.end >= 1);
  const headings = $derived(
    marks.filter((mark) => mark.kind === 'heading').sort((a, b) => a.fraction - b.fraction),
  );

  /** "Page 66 · 4.2 Harmonic slicing": the page at `fraction` and the heading it falls under. */
  const hoverLabel = $derived.by(() => {
    if (hoverFraction === null || !pageCount) return null;
    const fraction = hoverFraction;
    const pageNumber = Math.min(pageCount, Math.floor(fraction * pageCount) + 1);
    const heading = headings.findLast((mark) => mark.fraction <= fraction + pageShare / 2);
    return heading ? `Page ${pageNumber} · ${heading.label}` : `Page ${pageNumber}`;
  });

  function fractionAt(clientY: number): number {
    const rect = track!.getBoundingClientRect();
    return Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
  }

  function onPointerDown(event: PointerEvent) {
    if (event.button !== 0) return;
    track?.setPointerCapture(event.pointerId);
    isDragging = true;
    onScrub(fractionAt(event.clientY));
  }

  function onPointerMove(event: PointerEvent) {
    hoverFraction = fractionAt(event.clientY);
    if (isDragging) onScrub(hoverFraction);
  }

  function onPointerUp(event: PointerEvent) {
    isDragging = false;
    if (track?.hasPointerCapture(event.pointerId)) track.releasePointerCapture(event.pointerId);
  }

  function onKeydown(event: KeyboardEvent) {
    const steps: Record<string, number> = { ArrowDown: 1, ArrowUp: -1, PageDown: 5, PageUp: -5 };
    const step = steps[event.key];
    if (step === undefined) return;
    event.preventDefault();
    event.stopPropagation();
    onScrub(Math.max(0, Math.min(1, thumb.start + step * pageShare + pageShare / 2)));
  }
</script>

{#if pageCount > 1}
  <div
    bind:this={track}
    class={['rail', isDragging && 'is-dragging']}
    role="slider"
    tabindex="0"
    aria-label="Position in the notebook"
    aria-orientation="vertical"
    aria-valuemin={1}
    aria-valuemax={pageCount}
    aria-valuenow={currentPageNumber}
    aria-valuetext={`Page ${currentPageNumber} of ${pageCount}`}
    onpointerdown={onPointerDown}
    onpointermove={onPointerMove}
    onpointerup={onPointerUp}
    onpointercancel={onPointerUp}
    onpointerleave={() => (hoverFraction = null)}
    onkeydown={onKeydown}
  >
    <div class="spine"></div>
    {#if !isEverythingShown}
      <div
        class="thumb"
        style:top={`${thumb.start * 100}%`}
        style:height={`max(0.75rem, ${(thumb.end - thumb.start) * 100}%)`}
      ></div>
    {/if}
    {#each marks as mark (`${mark.kind}-${mark.position}-${mark.label}`)}
      <div class={['mark', `is-${mark.kind}`]} style:top={`${mark.fraction * 100}%`}></div>
    {/each}
    {#if hoverLabel && hoverFraction !== null}
      <div class="flag" style:top={`${hoverFraction * 100}%`}>{hoverLabel}</div>
    {/if}
  </div>
{/if}

<style>
  .rail {
    position: absolute;
    z-index: 4;
    top: 0.75rem;
    bottom: 0.75rem;
    right: 0.25rem;
    width: 1rem;
    cursor: pointer;
    touch-action: none;
    border-radius: 999px;
  }

  .rail:focus-visible {
    outline: 2px solid var(--color-primary);
  }

  .spine {
    position: absolute;
    inset: 0 auto 0 50%;
    width: 2px;
    translate: -50% 0;
    border-radius: 1px;
    background: color-mix(in oklab, var(--color-base-content) 14%, transparent);
  }

  .thumb {
    position: absolute;
    left: 50%;
    width: 0.375rem;
    translate: -50% 0;
    border-radius: 999px;
    background: color-mix(in oklab, var(--color-base-content) 38%, transparent);
    transition: width 120ms;
  }

  .rail:hover .thumb,
  .rail.is-dragging .thumb {
    width: 0.5rem;
    background: color-mix(in oklab, var(--color-primary) 70%, transparent);
  }

  .mark {
    position: absolute;
    left: 50%;
    translate: -50% -50%;
    pointer-events: none;
  }

  .mark.is-heading {
    width: 0.625rem;
    height: 2px;
    border-radius: 1px;
    background: color-mix(in oklab, var(--color-base-content) 45%, transparent);
  }

  .mark.is-hit {
    width: 0.4375rem;
    height: 0.4375rem;
    border-radius: 999px;
    background: var(--color-warning);
    box-shadow: 0 0 0 1.5px var(--color-base-100);
  }

  .flag {
    position: absolute;
    right: calc(100% + 0.5rem);
    translate: 0 -50%;
    padding: 0.25rem 0.625rem;
    border-radius: var(--radius-field);
    background: var(--color-neutral);
    color: var(--color-neutral-content);
    white-space: nowrap;
    pointer-events: none;
    box-shadow: 0 0.375rem 1rem -0.375rem rgb(0 0 0 / 0.35);
  }
</style>
