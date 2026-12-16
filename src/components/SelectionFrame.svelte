<script lang="ts">
  /**
   * The frame around the objects selected on a page: drag inside it to move them, drag a corner to
   * resize them about the opposite corner, keeping their proportions. The frame follows the pointer
   * while dragging; the objects move once it is let go, as one edit. Positions are CSS pixels in
   * the page view.
   */
  interface Box {
    left: number;
    top: number;
    width: number;
    height: number;
  }
  type Corner = 'nw' | 'ne' | 'sw' | 'se';

  let {
    box,
    onMove,
    onResize,
  }: {
    box: Box;
    onMove: (dx: number, dy: number) => void;
    onResize: (scale: number, anchor: { x: number; y: number }) => void;
  } = $props();

  /** Drags shorter than this are clicks, and move nothing. */
  const CLICK_TOLERANCE_PX = 3;
  const MIN_SCALE = 0.05;
  const CORNERS: Corner[] = ['nw', 'ne', 'sw', 'se'];

  let drag = $state<{
    corner: Corner | null;
    pointerId: number;
    startX: number;
    startY: number;
    x: number;
    y: number;
  } | null>(null);

  function cornerPoint(corner: Corner): { x: number; y: number } {
    return {
      x: corner.endsWith('w') ? box.left : box.left + box.width,
      y: corner.startsWith('n') ? box.top : box.top + box.height,
    };
  }

  function opposite(corner: Corner): Corner {
    const vertical = corner.startsWith('n') ? 's' : 'n';
    const horizontal = corner.endsWith('w') ? 'e' : 'w';
    return `${vertical}${horizontal}` as Corner;
  }

  /**
   * The resize after dragging a corner by (dx, dy): how far the corner is from the anchor now,
   * against how far it was.
   */
  function scaleOf(corner: Corner, dx: number, dy: number): number {
    const anchor = cornerPoint(opposite(corner));
    const start = cornerPoint(corner);
    const before = Math.hypot(start.x - anchor.x, start.y - anchor.y);
    const after = Math.hypot(start.x + dx - anchor.x, start.y + dy - anchor.y);
    return before > 0 ? Math.max(after / before, MIN_SCALE) : 1;
  }

  /** The frame as it is drawn: moved or resized by the drag in progress. */
  const shown = $derived.by((): Box => {
    if (!drag) return box;
    if (!drag.corner) {
      return { ...box, left: box.left + drag.x - drag.startX, top: box.top + drag.y - drag.startY };
    }
    const scale = scaleOf(drag.corner, drag.x - drag.startX, drag.y - drag.startY);
    const anchor = cornerPoint(opposite(drag.corner));
    return {
      left: anchor.x + (box.left - anchor.x) * scale,
      top: anchor.y + (box.top - anchor.y) * scale,
      width: box.width * scale,
      height: box.height * scale,
    };
  });

  function start(event: PointerEvent, corner: Corner | null) {
    if (event.button !== 0) return;
    event.stopPropagation();
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
    const position = { x: event.clientX, y: event.clientY };
    drag = {
      corner,
      pointerId: event.pointerId,
      startX: position.x,
      startY: position.y,
      ...position,
    };
  }

  function follow(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    drag = { ...drag, x: event.clientX, y: event.clientY };
  }

  function finish(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const { corner, startX, startY, x, y } = drag;
    drag = null;
    const distance = Math.hypot(x - startX, y - startY);
    if (distance < CLICK_TOLERANCE_PX) return;
    if (!corner) {
      onMove(x - startX, y - startY);
      return;
    }
    onResize(scaleOf(corner, x - startX, y - startY), cornerPoint(opposite(corner)));
  }

  function cancel() {
    drag = null;
  }
</script>

<div
  class="selection-frame"
  role="presentation"
  style:left={`${shown.left}px`}
  style:top={`${shown.top}px`}
  style:width={`${shown.width}px`}
  style:height={`${shown.height}px`}
  title="Drag to move. Drag a corner to resize."
  onpointerdown={(event) => start(event, null)}
  onpointermove={follow}
  onpointerup={finish}
  onpointercancel={cancel}
>
  {#each CORNERS as corner (corner)}
    <span
      class={['handle', corner]}
      role="presentation"
      onpointerdown={(event) => start(event, corner)}
      onpointermove={follow}
      onpointerup={finish}
      onpointercancel={cancel}
    ></span>
  {/each}
</div>

<style>
  .selection-frame {
    position: absolute;
    cursor: move;
    touch-action: none;
    outline: 1.5px dashed var(--color-primary);
    outline-offset: 3px;
  }

  .handle {
    --handle-size: 0.75rem;
    position: absolute;
    width: var(--handle-size);
    height: var(--handle-size);
    border: 1.5px solid var(--color-primary);
    border-radius: 2px;
    background: var(--color-base-100);
    touch-action: none;
  }

  .nw,
  .sw {
    left: calc(-3px - var(--handle-size) / 2);
  }

  .ne,
  .se {
    right: calc(-3px - var(--handle-size) / 2);
  }

  .nw,
  .ne {
    top: calc(-3px - var(--handle-size) / 2);
  }

  .sw,
  .se {
    bottom: calc(-3px - var(--handle-size) / 2);
  }

  .nw,
  .se {
    cursor: nwse-resize;
  }

  .ne,
  .sw {
    cursor: nesw-resize;
  }
</style>
