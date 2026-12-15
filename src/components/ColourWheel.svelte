<script lang="ts">
  /**
   * A colour picker: a wheel for hue (around) and saturation (out from the middle), a brightness
   * slider, a hex field, and quick picks. It starts from `rgb` and reports each change through
   * `onChange`; the hue is its own, so greys and black keep the hue they were dragged from.
   */
  import { untrack } from 'svelte';
  import { hsvToRgb, parseTypedHex, rgbToHsv, type Hsv } from '../lib/edit/color';

  let {
    rgb,
    onChange,
    swatches = [],
    swatchesLabel = 'Quick picks',
  }: {
    rgb: number;
    onChange: (rgb: number) => void;
    /** Colours offered as one-click picks under the wheel. */
    swatches?: readonly number[];
    swatchesLabel?: string;
  } = $props();

  /** Arrow keys turn the hue this many degrees, and move saturation and brightness this much. */
  const HUE_KEY_STEP = 5;
  const SHARE_KEY_STEP = 0.05;
  const PERCENT = 100;

  let hsv = $state<Hsv>(untrack(() => rgbToHsv(rgb)));
  let disc: HTMLDivElement;
  let hexText = $state(untrack(() => hexOf(rgb)));
  let isTypingHex = $state(false);

  const current = $derived(hsvToRgb(hsv));
  const fullBrightness = $derived(hexOf(hsvToRgb({ ...hsv, v: 1 })));
  const markerAngle = $derived((hsv.h * Math.PI) / 180);
  const shownHex = $derived(isTypingHex ? hexText : hexOf(current));

  function hexOf(colour: number): string {
    return `#${colour.toString(16).padStart(6, '0')}`;
  }

  function update(next: Hsv) {
    hsv = next;
    onChange(hsvToRgb(next));
  }

  function pick(colour: number) {
    update(rgbToHsv(colour));
  }

  /** Hue from the angle clockwise from the top, saturation from the distance from the middle. */
  function pointAt(event: PointerEvent) {
    const bounds = disc.getBoundingClientRect();
    const radius = bounds.width / 2;
    const dx = event.clientX - (bounds.left + radius);
    const dy = event.clientY - (bounds.top + radius);
    const degrees = (Math.atan2(dx, -dy) * 180) / Math.PI;
    update({
      h: (degrees + 360) % 360,
      s: Math.min(1, Math.hypot(dx, dy) / radius),
      v: hsv.v === 0 ? 1 : hsv.v,
    });
  }

  function onDiscPointerDown(event: PointerEvent) {
    disc.setPointerCapture(event.pointerId);
    pointAt(event);
  }

  function onDiscKeydown(event: KeyboardEvent) {
    const hueSteps: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1 };
    const saturationSteps: Record<string, number> = { ArrowDown: -1, ArrowUp: 1 };
    if (event.key in hueSteps) {
      update({ ...hsv, h: (hsv.h + hueSteps[event.key] * HUE_KEY_STEP + 360) % 360 });
    } else if (event.key in saturationSteps) {
      const s = hsv.s + saturationSteps[event.key] * SHARE_KEY_STEP;
      update({ ...hsv, s: Math.min(1, Math.max(0, s)) });
    } else {
      return;
    }
    event.preventDefault();
  }

  function onHexInput(text: string) {
    hexText = text;
    const typed = parseTypedHex(text);
    if (typed !== null) pick(typed);
  }
</script>

<div class="wheel-picker">
  <div
    bind:this={disc}
    class="disc"
    role="slider"
    tabindex="0"
    aria-label="Hue and saturation"
    aria-valuenow={Math.round(hsv.h)}
    aria-valuetext={`Hue ${Math.round(hsv.h)} degrees, saturation ${Math.round(hsv.s * PERCENT)}%`}
    onpointerdown={onDiscPointerDown}
    onpointermove={(event) => {
      if (disc.hasPointerCapture(event.pointerId)) pointAt(event);
    }}
    onkeydown={onDiscKeydown}
  >
    <span
      class="marker"
      style:left={`${50 + 50 * hsv.s * Math.sin(markerAngle)}%`}
      style:top={`${50 - 50 * hsv.s * Math.cos(markerAngle)}%`}
      style:background={hexOf(current)}
    ></span>
  </div>

  <label class="brightness">
    <span class="sr-only">Brightness</span>
    <input
      type="range"
      min="0"
      max={PERCENT}
      value={Math.round(hsv.v * PERCENT)}
      style:--full={fullBrightness}
      aria-label="Brightness"
      oninput={(event) => update({ ...hsv, v: Number(event.currentTarget.value) / PERCENT })}
    />
  </label>

  <div class="hex-row">
    <span class="preview" style:background={hexOf(current)}></span>
    <input
      class="input input-sm hex"
      value={shownHex}
      spellcheck="false"
      aria-label="Hex colour code"
      onfocus={() => {
        hexText = hexOf(current);
        isTypingHex = true;
      }}
      onblur={() => (isTypingHex = false)}
      oninput={(event) => onHexInput(event.currentTarget.value)}
    />
  </div>

  {#if swatches.length}
    <div class="swatches" role="group" aria-label={swatchesLabel}>
      {#each swatches as swatch (swatch)}
        <button
          class="swatch"
          style:background={hexOf(swatch)}
          aria-label={`Use ${hexOf(swatch)}`}
          title={hexOf(swatch)}
          onclick={() => pick(swatch)}
        ></button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .wheel-picker {
    display: grid;
    gap: 0.75rem;
    width: 12rem;
  }

  /*
   * White in the middle fading out to the pure hues around the edge. It stays at full brightness,
   * so dark colours can still be steered by hue; the slider below sets the brightness.
   */
  .disc {
    position: relative;
    width: 12rem;
    aspect-ratio: 1;
    border-radius: 999px;
    background:
      radial-gradient(closest-side, #fff, transparent),
      conic-gradient(#f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00);
    cursor: crosshair;
    touch-action: none;
  }

  .disc:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 3px;
  }

  .marker {
    position: absolute;
    z-index: 1;
    width: 1.125rem;
    height: 1.125rem;
    border: 2px solid #fff;
    border-radius: 999px;
    box-shadow: 0 0 0 1px rgb(0 0 0 / 0.5);
    translate: -50% -50%;
    pointer-events: none;
  }

  .brightness input {
    width: 100%;
    height: 0.875rem;
    border-radius: 999px;
    background: linear-gradient(to right, #000, var(--full));
    appearance: none;
  }

  .brightness input::-webkit-slider-thumb {
    width: 1.125rem;
    height: 1.125rem;
    border: 2px solid #fff;
    border-radius: 999px;
    background: transparent;
    box-shadow: 0 0 0 1px rgb(0 0 0 / 0.5);
    appearance: none;
  }

  .brightness input:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }

  .hex-row {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .preview {
    flex: none;
    width: 2rem;
    height: 2rem;
    border-radius: var(--radius-field);
    box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--color-base-content) 25%, transparent);
  }

  .hex {
    min-width: 0;
    flex: 1;
    font-family: inherit;
    font-variant-numeric: tabular-nums;
  }

  .swatches {
    display: flex;
    flex-wrap: wrap;
    gap: 0.375rem;
  }

  .swatch {
    width: 1.5rem;
    height: 1.5rem;
    padding: 0;
    border: 0;
    border-radius: 999px;
    box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--color-base-content) 25%, transparent);
  }

  .swatch:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
  }
</style>
