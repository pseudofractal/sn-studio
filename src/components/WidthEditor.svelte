<script lang="ts">
  /**
   * Edit a line width: a slider (spaced so fine widths get as much room as bold ones), the width
   * in millimetres to type, and a sample line drawn at printed size in the pen's ink.
   */
  import { MAX_PEN_WIDTH_MM, MIN_PEN_WIDTH_MM } from '../lib/edit/drawing';
  import { PAGE_UNITS_PER_WIDTH_MM } from '../lib/edit/settings';
  import { CSS_PIXELS_PER_PAGE_UNIT } from '../lib/render/view';

  let {
    widthMm,
    ink,
    onChange,
  }: {
    widthMm: number;
    /** The sample line's colour, as CSS. */
    ink: string;
    onChange: (widthMm: number) => void;
  } = $props();

  /** Slider positions from 0 to this; the width grows by the same ratio at every step. */
  const SLIDER_STEPS = 200;
  /** The sample line is never drawn thinner than a hairline, so it stays visible. */
  const MIN_SAMPLE_PX = 1;
  const WIDTH_STEP_MM = 0.05;

  const logRange = Math.log(MAX_PEN_WIDTH_MM / MIN_PEN_WIDTH_MM);
  const sliderValue = $derived(
    Math.round((Math.log(widthMm / MIN_PEN_WIDTH_MM) / logRange) * SLIDER_STEPS),
  );
  const samplePx = $derived(
    Math.max(MIN_SAMPLE_PX, widthMm * PAGE_UNITS_PER_WIDTH_MM * CSS_PIXELS_PER_PAGE_UNIT),
  );

  function fromSlider(position: number): number {
    return MIN_PEN_WIDTH_MM * Math.exp((position / SLIDER_STEPS) * logRange);
  }
</script>

<div class="width-editor">
  <div class="sample" aria-hidden="true">
    <span style:height={`${samplePx}px`} style:background={ink}></span>
  </div>
  <input
    class="range range-sm"
    type="range"
    min="0"
    max={SLIDER_STEPS}
    value={sliderValue}
    aria-label="Line width"
    oninput={(event) => onChange(fromSlider(Number(event.currentTarget.value)))}
  />
  <label class="mm">
    <input
      class="input input-sm"
      type="number"
      min={MIN_PEN_WIDTH_MM}
      max={MAX_PEN_WIDTH_MM}
      step={WIDTH_STEP_MM}
      value={widthMm}
      aria-label="Line width in millimetres"
      onchange={(event) => {
        const typed = Number(event.currentTarget.value);
        if (Number.isFinite(typed) && typed > 0) onChange(typed);
      }}
    />
    <span>mm</span>
  </label>
</div>

<style>
  .width-editor {
    display: grid;
    gap: 0.75rem;
    width: 14rem;
  }

  .sample {
    display: grid;
    place-items: center;
    height: 3rem;
    padding: 0 0.75rem;
    border-radius: var(--radius-field);
    background: var(--color-base-200);
  }

  .sample span {
    width: 100%;
    max-height: 2.5rem;
    border-radius: 999px;
  }

  .mm {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .mm input {
    width: 6rem;
  }
</style>
