<script lang="ts">
  /**
   * The pen tools, floating at the bottom of the pages. At rest one round button shows the tool in
   * hand, ringed in the ink it writes with; opened (P, or a click) it unrolls into the tools, the
   * bar's inks and line widths, undo and redo. Putting it away (Esc) goes back to the hand, so
   * reading never writes by accident.
   *
   * The inks and widths are the bar's own (up to ten of each): a click picks one, a double click
   * (or its context menu) opens a panel over it to change it, and + adds one. The palette menu
   * fills the inks from a palette, a theme or a file.
   */
  import { tick, untrack } from 'svelte';
  import {
    ChevronDown,
    Eraser,
    Hand,
    Highlighter,
    Lasso,
    MousePointer2,
    Pencil,
    PenLine,
    Plus,
    Redo2,
    Settings2,
    SquareDashed,
    Trash2,
    Undo2,
  } from '@lucide/svelte';
  import { menu, type MenuEntry } from '../lib/contextMenu.svelte';
  import { rgbHex, argbToRgba } from '../lib/edit/color';
  import {
    MAX_PEN_WIDTH_MM,
    MIN_PEN_WIDTH_MM,
    noteInkColours,
    WRITING_PENS,
  } from '../lib/edit/drawing';
  import { MAX_BAR_SLOTS, nextInk, nextWidth } from '../lib/edit/penBar';
  import { ObjectKind } from '../lib/format/note';
  import { reader } from '../lib/reader.svelte';
  import { studio, type SelectMode } from '../lib/studio.svelte';
  import BarSlotEditor from './BarSlotEditor.svelte';
  import ColourWheel from './ColourWheel.svelte';
  import InkPalettesMenu from './InkPalettesMenu.svelte';
  import WidthEditor from './WidthEditor.svelte';

  const OPAQUE_ALPHA = 0xff000000;
  /** Notebook inks offered as quick picks in the colour panel. */
  const QUICK_PICK_COUNT = 10;
  /** Width dots grow from this diameter (the finest width) to `WIDEST_DOT_REM` (the boldest). */
  const FINEST_DOT_REM = 0.25;
  const WIDEST_DOT_REM = 1.125;
  /** Widths this close, in millimetres, count as the same width. */
  const WIDTH_MATCH_MM = 0.005;

  const SELECT_MODES: { id: SelectMode; label: string; icon: typeof Lasso }[] = [
    { id: 'click', label: 'Click to select', icon: MousePointer2 },
    { id: 'lasso', label: 'Freeform lasso', icon: Lasso },
    { id: 'rectangle', label: 'Rectangle select', icon: SquareDashed },
  ];

  type SlotKind = 'ink' | 'width';
  interface OpenEditor {
    kind: SlotKind;
    index: number;
    /** The pen the slot belongs to; the panel closes when another pen is taken up. */
    penKind: number;
    /** The slot's middle, in pixels from the bar's left edge. */
    left: number;
  }

  let bar: HTMLDivElement;
  let editor = $state<OpenEditor | null>(null);

  const pen = $derived(studio.pen);
  const isWidthChosen = (widthMm: number) => Math.abs(pen.widthMm - widthMm) < WIDTH_MATCH_MM;
  const isHighlighter = $derived(pen.kind === ObjectKind.Highlighter);
  const isWriting = $derived(studio.tool === 'pen');
  const open = $derived(studio.shownNotes[0]);
  const penKind = $derived(WRITING_PENS.find((candidate) => candidate.kind === pen.kind));
  const selectMode = $derived(
    SELECT_MODES.find((mode) => mode.id === studio.selectMode) ?? SELECT_MODES[0],
  );
  const inks = $derived(studio.penBarInks);
  const widths = $derived(studio.penBarWidths);
  const quickPicks = $derived(
    open ? noteInkColours(open.note, isHighlighter, QUICK_PICK_COUNT) : [],
  );
  /** The slot showing the pen's ink and width; the first when two slots hold the same one. */
  const chosenInk = $derived(inks.indexOf(pen.rgb));
  const chosenWidth = $derived(widths.findIndex((widthMm) => isWidthChosen(widthMm)));
  const shownEditor = $derived.by(() => {
    if (!editor || editor.penKind !== pen.kind) return null;
    const slotCount = editor.kind === 'ink' ? inks.length : widths.length;
    return editor.index < slotCount ? editor : null;
  });
  /** The writing pen last taken up, for the pen button while the highlighter is in hand. */
  let lastWritingKind = $state<number>(ObjectKind.Ballpoint);

  $effect(() => {
    if (!isHighlighter) lastWritingKind = pen.kind;
  });

  // A notebook shown before any pen was chosen: the pen writes in its ink.
  $effect(() => {
    if (open) untrack(() => studio.adoptNoteInk());
  });

  const toolLabel = $derived.by(() => {
    if (studio.tool === 'pan') return 'Hand';
    if (studio.tool === 'erase') return 'Eraser';
    if (studio.tool === 'select') return selectMode.label;
    return penKind?.label ?? 'Pen';
  });

  // Animation order of the items as the bar opens, after the five tools and a separator.
  const firstInkOrder = 6;
  const firstWidthOrder = $derived(firstInkOrder + inks.length + 2);
  const undoOrder = $derived(firstWidthOrder + widths.length + 2);

  function hex(rgb: number): string {
    return rgbHex(argbToRgba((OPAQUE_ALPHA | rgb) >>> 0));
  }

  /** A width dot's diameter, spaced by ratio so fine widths differ as much as bold ones. */
  function dotSize(widthMm: number): string {
    const share =
      Math.log(widthMm / MIN_PEN_WIDTH_MM) / Math.log(MAX_PEN_WIDTH_MM / MIN_PEN_WIDTH_MM);
    return `${FINEST_DOT_REM + share * (WIDEST_DOT_REM - FINEST_DOT_REM)}rem`;
  }

  function takePen(kind: number) {
    studio.tool = 'pen';
    studio.choosePen(kind);
  }

  function writeInHand() {
    if (studio.tool !== 'pen') takePen(pen.kind);
  }

  function cycleSelectMode() {
    if (studio.tool !== 'select') {
      studio.tool = 'select';
      return;
    }
    const index = SELECT_MODES.findIndex((mode) => mode.id === studio.selectMode);
    studio.selectMode = SELECT_MODES[(index + 1) % SELECT_MODES.length].id;
  }

  function putAway() {
    reader.isPenOpen = false;
    studio.tool = 'pan';
  }

  function pickInk(rgb: number) {
    studio.choosePenColour(rgb);
    writeInHand();
  }

  function pickWidth(widthMm: number) {
    studio.choosePenWidth(widthMm);
    writeInHand();
  }

  function openEditor(kind: SlotKind, index: number) {
    const slot = bar.querySelector(`[data-${kind}-slot="${index}"]`);
    if (!slot) return;
    const slotBounds = slot.getBoundingClientRect();
    const left = slotBounds.left + slotBounds.width / 2 - bar.getBoundingClientRect().left;
    editor = { kind, index, penKind: pen.kind, left };
  }

  /** Add a slot, pick it, and open its panel so it can be changed straight away. */
  async function addSlot(kind: SlotKind) {
    const index =
      kind === 'ink'
        ? studio.addBarInk(nextInk(inks, quickPicks))
        : studio.addBarWidth(nextWidth(widths));
    if (index < 0) return;
    if (kind === 'ink') pickInk(studio.penBarInks[index]);
    else pickWidth(studio.penBarWidths[index]);
    await tick();
    openEditor(kind, index);
  }

  function removeSlot(kind: SlotKind, index: number) {
    if (kind === 'ink') studio.removeBarInk(index);
    else studio.removeBarWidth(index);
    editor = null;
  }

  function slotMenu(kind: SlotKind, index: number): MenuEntry[] {
    const slotCount = kind === 'ink' ? inks.length : widths.length;
    return [
      {
        label: kind === 'ink' ? 'Change colour…' : 'Change width…',
        icon: Pencil,
        action: () => openEditor(kind, index),
      },
      {
        label: 'Remove',
        icon: Trash2,
        disabled: slotCount <= 1,
        action: () => removeSlot(kind, index),
      },
    ];
  }
</script>

<div
  bind:this={bar}
  class={['palette', reader.isPenOpen && 'is-open']}
  style:--ink={hex(pen.rgb)}
  role="toolbar"
  aria-label="Pen tools"
>
  {#if !reader.isPenOpen}
    <button
      class="palette-button resting"
      class:is-writing={isWriting}
      aria-label={`Open pen tools; in hand: ${toolLabel}`}
      title="Pen tools (P)"
      onclick={() => (reader.isPenOpen = true)}
    >
      {#if studio.tool === 'pan'}<Hand size={22} />
      {:else if studio.tool === 'erase'}<Eraser size={22} />
      {:else if studio.tool === 'select'}<selectMode.icon size={22} />
      {:else if isHighlighter}<Highlighter size={22} />
      {:else}<PenLine size={22} />{/if}
    </button>
  {:else}
    <div class="group">
      <button
        class="palette-button item"
        style:--i={0}
        aria-pressed={studio.tool === 'pan'}
        aria-label="Hand: scroll and turn pages"
        title="Hand (V)"
        onclick={() => (studio.tool = 'pan')}
      >
        <Hand size={20} />
      </button>
      <button
        class="palette-button item"
        style:--i={1}
        aria-pressed={isWriting && !isHighlighter}
        aria-label={`Pen: ${WRITING_PENS.find((candidate) => candidate.kind === lastWritingKind)?.label ?? 'Ballpoint'}`}
        title="Pen (P)"
        onclick={() => takePen(lastWritingKind)}
      >
        <PenLine size={20} />
      </button>
      <button
        class="palette-button item"
        style:--i={2}
        aria-pressed={isWriting && isHighlighter}
        aria-label="Highlighter"
        title="Highlighter (6)"
        onclick={() => takePen(ObjectKind.Highlighter)}
      >
        <Highlighter size={20} />
      </button>
      <button
        class="palette-button item"
        style:--i={3}
        aria-pressed={studio.tool === 'erase'}
        aria-label="Eraser: erase a stroke"
        title="Eraser (E)"
        onclick={() => (studio.tool = 'erase')}
      >
        <Eraser size={20} />
      </button>
      <button
        class="palette-button item"
        style:--i={4}
        aria-pressed={studio.tool === 'select'}
        aria-label={`Select: ${selectMode.label}`}
        title={studio.tool === 'select' ? `${selectMode.label} (L)` : 'Select (L)'}
        onclick={cycleSelectMode}
      >
        <selectMode.icon size={20} />
      </button>
    </div>
    <span class="separator item" style:--i={5}></span>
    <div class="group" role="group" aria-label="Ink colour">
      {#each inks as rgb, index (index)}
        <button
          class="ink item"
          data-ink-slot={index}
          style:--i={firstInkOrder + index}
          style:--swatch={hex(rgb)}
          aria-pressed={index === chosenInk}
          aria-label={`Ink ${hex(rgb)}`}
          title={`${hex(rgb)}. Double-click to change`}
          onclick={() => pickInk(rgb)}
          ondblclick={() => openEditor('ink', index)}
          {@attach menu(() => slotMenu('ink', index))}
        >
          <span></span>
        </button>
      {/each}
      {#if inks.length < MAX_BAR_SLOTS}
        <button
          class="palette-button add item"
          style:--i={firstInkOrder + inks.length}
          aria-label="Add an ink"
          title="Add an ink"
          onclick={() => void addSlot('ink')}
        >
          <Plus size={16} />
        </button>
      {/if}
      <InkPalettesMenu style={`--i: ${firstInkOrder + inks.length + 1}`} />
    </div>
    <span class="separator item" style:--i={firstWidthOrder - 1}></span>
    <div class="group" role="group" aria-label="Line width">
      {#each widths as widthMm, index (index)}
        <button
          class="palette-button width item"
          data-width-slot={index}
          style:--i={firstWidthOrder + index}
          style:--dot={dotSize(widthMm)}
          aria-pressed={index === chosenWidth}
          aria-label={`Line width ${widthMm} mm`}
          title={`${widthMm} mm. Double-click to change`}
          onclick={() => pickWidth(widthMm)}
          ondblclick={() => openEditor('width', index)}
          {@attach menu(() => slotMenu('width', index))}
        >
          <span></span>
        </button>
      {/each}
      {#if widths.length < MAX_BAR_SLOTS}
        <button
          class="palette-button add item"
          style:--i={firstWidthOrder + widths.length}
          aria-label="Add a line width"
          title="Add a line width"
          onclick={() => void addSlot('width')}
        >
          <Plus size={16} />
        </button>
      {/if}
    </div>
    <span class="separator item" style:--i={undoOrder - 1}></span>
    <button
      class="palette-button item"
      style:--i={undoOrder}
      disabled={!studio.canUndo}
      aria-label="Undo"
      title="Undo (Ctrl+Z)"
      onclick={() => studio.undo()}
    >
      <Undo2 size={20} />
    </button>
    <button
      class="palette-button item"
      style:--i={undoOrder + 1}
      disabled={!studio.canRedo}
      aria-label="Redo"
      title="Redo (Ctrl+Shift+Z)"
      onclick={() => studio.redo()}
    >
      <Redo2 size={20} />
    </button>
    <button
      class="palette-button item"
      style:--i={undoOrder + 2}
      aria-label="All pens, colours and widths"
      title="Open the Write panel"
      onclick={() => (studio.sidePanelSection = 'write')}
    >
      <Settings2 size={20} />
    </button>
    <span class="separator item" style:--i={undoOrder + 3}></span>
    <button
      class="palette-button item"
      style:--i={undoOrder + 4}
      aria-label="Put the pen tools away"
      title="Put pens away (Esc)"
      onclick={putAway}
    >
      <ChevronDown size={20} />
    </button>

    {#if shownEditor?.kind === 'ink'}
      {@const index = shownEditor.index}
      {#key `${shownEditor.penKind}-${index}`}
        <BarSlotEditor
          label="Ink colour"
          left={shownEditor.left}
          canRemove={inks.length > 1}
          onRemove={() => removeSlot('ink', index)}
          onClose={() => (editor = null)}
        >
          <ColourWheel
            rgb={inks[index]}
            swatches={quickPicks}
            swatchesLabel="This notebook's inks"
            onChange={(rgb) => {
              studio.setBarInk(index, rgb);
              studio.choosePenColour(rgb);
            }}
          />
        </BarSlotEditor>
      {/key}
    {:else if shownEditor?.kind === 'width'}
      {@const index = shownEditor.index}
      {#key `${shownEditor.penKind}-${index}`}
        <BarSlotEditor
          label="Line width"
          left={shownEditor.left}
          canRemove={widths.length > 1}
          onRemove={() => removeSlot('width', index)}
          onClose={() => (editor = null)}
        >
          <WidthEditor
            widthMm={widths[index]}
            ink={hex(pen.rgb)}
            onChange={(widthMm) => {
              studio.setBarWidth(index, widthMm);
              studio.choosePenWidth(widthMm);
            }}
          />
        </BarSlotEditor>
      {/key}
    {/if}
  {/if}
</div>

<style>
  .palette {
    position: absolute;
    z-index: 5;
    left: 50%;
    bottom: 1.5rem;
    translate: -50% 0;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: center;
    gap: 0.125rem;
    width: max-content;
    max-width: calc(100% - 3rem);
    padding: 0.3125rem;
    /* A pill on one row; with every slot filled on a narrow view it wraps onto a second. */
    border-radius: 1.625rem;
    background: var(--color-base-100);
    box-shadow: var(--float-shadow);
  }

  .group {
    display: flex;
    gap: 0.125rem;
  }

  .palette-button {
    position: relative;
    display: grid;
    place-items: center;
    flex: none;
    width: 2.625rem;
    height: 2.625rem;
    border: 0;
    border-radius: 999px;
    background: transparent;
    color: inherit;
    transition:
      background-color 120ms ease,
      color 120ms ease,
      box-shadow 120ms ease;
  }

  .palette-button:hover:not(:disabled) {
    background: var(--hover);
  }

  .palette-button:disabled {
    opacity: 0.4;
  }

  .palette-button:focus-visible,
  .ink:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 1px;
  }

  .palette-button[aria-pressed='true'],
  .palette-button[aria-pressed='true']:hover:not(:disabled) {
    background: color-mix(in oklab, var(--ink) 16%, var(--color-base-100));
    box-shadow: inset 0 0 0 1.5px color-mix(in oklab, var(--ink) 45%, transparent);
  }

  /* The resting button: the tool in hand, ringed in the ink while writing. */
  .resting {
    width: 3rem;
    height: 3rem;
  }

  .resting.is-writing::after {
    content: '';
    position: absolute;
    inset: 0.1875rem;
    border-radius: 999px;
    box-shadow: inset 0 0 0 2.5px var(--ink);
  }

  .separator {
    flex: none;
    width: 1px;
    height: 1.5rem;
    margin: 0 0.375rem;
    background: var(--line);
  }

  .ink {
    display: grid;
    place-items: center;
    width: 2.25rem;
    height: 2.625rem;
    padding: 0;
    border: 0;
    border-radius: 999px;
    background: transparent;
  }

  .ink span {
    width: 1.25rem;
    height: 1.25rem;
    border-radius: 999px;
    background: var(--swatch);
    box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--color-base-content) 30%, transparent);
    transition:
      transform 180ms,
      box-shadow 180ms;
  }

  .ink:hover span {
    transform: scale(1.12);
  }

  .ink[aria-pressed='true'] span {
    transform: scale(1.08);
    box-shadow:
      0 0 0 2px var(--color-base-100),
      0 0 0 4px var(--swatch);
  }

  .width {
    width: 2.25rem;
  }

  .add {
    width: 2rem;
    color: var(--muted);
  }

  .width span {
    display: block;
    width: var(--dot);
    height: var(--dot);
    border-radius: 999px;
    background: currentColor;
    transition: transform 180ms;
  }

  .width:hover span {
    transform: scale(1.12);
  }

  /* Items rise into place one after another as the palette opens. */
  .is-open .item {
    animation: rise 300ms cubic-bezier(0.3, 1.4, 0.5, 1) both;
    animation-delay: calc(40ms + var(--i) * 18ms);
  }

  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(0.375rem) scale(0.9);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .is-open .item {
      animation: none;
    }

    .palette-button,
    .ink span,
    .width span {
      transition: none;
    }
  }
</style>
