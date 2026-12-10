<script lang="ts">
  import type { Brush, InkPoint } from '../lib/format/note';
  import { strokeArgb, strokeObject, type PenChoice } from '../lib/edit/drawing';
  import type { Rgba } from '../lib/edit/color';
  import { objectGeometry } from '../lib/geometry/objects';
  import { drawScene } from '../lib/render/canvas';
  import { ObjectKind } from '../lib/format/note';
  import type { Paint, PageScene } from '../lib/render/scene';

  /**
   * A wave written with `pen` by the real pen engine, on the page's colour: what a stroke will look
   * like. `pixelsPerUnit` sets the size (CSS pixels per page unit). It is decorative; the controls
   * around it name the pen.
   */
  let {
    pen,
    brush,
    paint,
    paper,
    pixelsPerUnit,
    height,
  }: {
    pen: PenChoice;
    brush: Brush;
    /** The page's painter, so the ink shows as it will on the page. */
    paint: Paint;
    paper: Rgba;
    pixelsPerUnit: number;
    /** CSS pixels. */
    height: number;
  } = $props();

  const POINT_COUNT = 64;
  /** The wave fills this share of the height and leaves this share of the width at each end. */
  const AMPLITUDE_SHARE = 0.28;
  const END_MARGIN_SHARE = 0.08;
  const WAVES = 1.25;
  /** Pressure rises from this share to full and falls back, so pressure pens show their taper. */
  const LIGHT_PRESSURE_SHARE = 0.35;
  const FULL_PRESSURE = 32767;
  const SAMPLE_INTERVAL_MS = 8;
  const NO_PICTURES = new Map();

  let canvas: HTMLCanvasElement;
  let cssWidth = $state(0);

  function samplePoints(widthUnits: number, heightUnits: number): InkPoint[] {
    const margin = widthUnits * END_MARGIN_SHARE;
    const span = widthUnits - 2 * margin;
    const maxPressure = brush.maxPressure ?? FULL_PRESSURE;
    return Array.from({ length: POINT_COUNT }, (_, index) => {
      const progress = index / (POINT_COUNT - 1);
      const swell = Math.sin(Math.PI * progress);
      const pressureShare = LIGHT_PRESSURE_SHARE + (1 - LIGHT_PRESSURE_SHARE) * swell;
      return {
        x: margin + span * progress,
        y:
          heightUnits / 2 -
          heightUnits * AMPLITUDE_SHARE * Math.sin(2 * Math.PI * WAVES * progress),
        tiltX: 0,
        tiltY: 0,
        pressure: Math.round(pressureShare * maxPressure),
        timeMs: index * SAMPLE_INTERVAL_MS,
      };
    });
  }

  $effect(() => {
    if (cssWidth === 0) return;
    const ratio = window.devicePixelRatio || 1;
    const widthUnits = cssWidth / pixelsPerUnit;
    const heightUnits = height / pixelsPerUnit;
    canvas.width = Math.round(cssWidth * ratio);
    canvas.height = Math.round(height * ratio);
    const object = strokeObject({
      uuid: 'sample',
      pen,
      brush,
      points: samplePoints(widthUnits, heightUnits),
      createdMs: 0,
    });
    const geometry = objectGeometry(object, 1, 'pieces');
    const scene: PageScene = {
      width: widthUnits,
      height: heightUnits,
      viewport: { left: 0, top: 0, right: widthUnits, bottom: heightUnits },
      ops: [
        { kind: 'background', color: paper },
        {
          kind: 'fill',
          uuid: object.uuid,
          rings: geometry.stroke,
          color: paint(strokeArgb(pen), 'ink'),
          grain: pen.kind === ObjectKind.Pencil,
          layer: '',
        },
      ],
      missingFonts: [],
    };
    const context = canvas.getContext('2d')!;
    context.clearRect(0, 0, canvas.width, canvas.height);
    drawScene(context, scene, { scale: pixelsPerUnit * ratio, pictures: NO_PICTURES });
  });
</script>

<div bind:clientWidth={cssWidth} class="w-full">
  <canvas
    bind:this={canvas}
    class="block w-full rounded"
    style:height={`${height}px`}
    aria-hidden="true"
  ></canvas>
</div>
