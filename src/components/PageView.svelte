<script lang="ts">
  import {
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    Copy,
    Download,
    Eraser,
    Hand,
    EyeOff,
    Lasso,
    Maximize,
    MousePointer2,
    MoveHorizontal,
    PenLine,
    Pipette,
    Redo2,
    RotateCcw,
    Scan,
    SquareDashed,
    Trash2,
    Undo2,
    X,
    ZoomIn,
    ZoomOut,
  } from '@lucide/svelte';
  import { pageKey, studio, type SelectMode, type Tool } from '../lib/studio.svelte';
  import { userFonts } from '../lib/userFonts.svelte';
  import { menu, type MenuEntry } from '../lib/contextMenu.svelte';
  import { argbToRgba, rgbHex } from '../lib/edit/color';
  import { WRITING_PENS } from '../lib/edit/drawing';
  import { groupKey, widthMm, type ViewSettings } from '../lib/edit/settings';
  import { copyPageImage, copyText, exportOnly } from './pageActions.svelte';
  import { ObjectKind, type Brush, type InkPoint, type Point } from '../lib/format/note';
  import type { GeometryFailure } from '../lib/geometry/objects';
  import { liveOutline, type LivePoint } from '../lib/geometry/pens';
  import {
    inkPoint,
    noteBrush,
    strokeArgb,
    strokeObject,
    type PenChoice,
  } from '../lib/edit/drawing';
  import { cssColor, type Rgba } from '../lib/edit/color';
  import { drawOp, PENCIL_GRAIN_MEAN } from '../lib/render/canvas';
  import { objectAt, objectsAt, objectsInLasso } from '../lib/render/hit';
  import { LiveInkLayer, type InkTransform } from '../lib/render/liveInk';
  import {
    picturesFor,
    prefetchPdfPage,
    preparePdfPages,
    prepareScene,
  } from '../lib/render/pipeline';
  import { pdfPagesOf } from '../lib/render/pdfPages';
  import { pdfPictureKey } from '../lib/render/canvas';
  import { pagePainter, type FillOp, type PageScene, type PdfPageOp } from '../lib/render/scene';
  import { sceneChange, type SceneInputs } from '../lib/render/sceneChange';
  import { CSS_PIXELS_PER_PAGE_UNIT, PageRenderer } from '../lib/render/view';
  import StarSpinner from './StarSpinner.svelte';

  const MIN_ZOOM = 0.05; // CSS pixels per page unit
  const MAX_ZOOM = 8;
  const ZOOM_STEP = 1.25;
  const WHEEL_ZOOM_RATE = 0.002; // per wheel pixel
  const FIT_PADDING = 24; // CSS pixels around the page when fitting
  const ERASER_TOLERANCE = 4; // CSS pixels
  /** A sharp page is rendered once the zoom has not changed for this long. */
  const ZOOM_SETTLE_MS = 150;
  /** Wheel deltas in lines (Firefox) and pages, converted to CSS pixels. */
  const WHEEL_LINE_PIXELS = 40;
  /**
   * Wheel steps at least this large come from notched mouse wheels and are eased; touchpads send
   * many small steps, which are applied directly so the page follows the fingers.
   */
  const NOTCHED_WHEEL_PIXELS = 50;
  /** Share of the remaining distance an eased scroll covers per 60 Hz frame. */
  const SCROLL_EASING = 0.3;
  const CLICK_CYCLE_TOLERANCE_PX = 8;
  const FRAME_MS = 1000 / 60;

  interface Offset {
    x: number;
    y: number;
  }

  /** The stroke under the pen. Its outline is drawn by the live ink layer. */
  interface InkStroke {
    noteKey: string;
    pageIndex: number;
    uuid: string;
    pen: PenChoice;
    brush: Brush;
    colour: Rgba;
    /** `PointerEvent.timeStamp` of the first point. */
    startMs: number;
    createdMs: number;
    points: InkPoint[];
    pointerId: number;
    /** Canvas position when the stroke started; the view does not move while writing. */
    bounds: DOMRect;
    /** Where the browser expects the pen to go next; drawn, never stored. */
    predicted: LivePoint[];
  }

  /** A written stroke shown on top of the page until a scene with it arrives. */
  interface WaitingStroke {
    noteKey: string;
    pageIndex: number;
    op: FillOp;
  }

  let container: HTMLDivElement;
  let canvas: HTMLCanvasElement;
  let inkGroup: HTMLDivElement;
  let settledInkCanvas: HTMLCanvasElement;
  let tailInkCanvas: HTMLCanvasElement;
  let liveInk: LiveInkLayer | null = null;
  let size = $state({ width: 0, height: 0 });
  let zoom = $state(0.3);
  /** CSS pixel of the viewport's top-left corner within the canvas. */
  let offset = $state<Offset>({ x: 0, y: 0 });
  let scene = $state.raw<PageScene | null>(null);
  let progress = $state<number | null>(null);
  /**
   * A page being prepared: the first one, with nothing on screen yet, or another one while the
   * previous page stays up ('turn').
   */
  let pageLoading = $state<'first' | 'turn' | null>(null);
  let failures = $state.raw<GeometryFailure[]>([]);
  let hovered = $state<string | null>(null);
  let lasso = $state.raw<Point[]>([]);
  let rectStart: Point | null = null;
  let lastSelectClick: { clientX: number; clientY: number } | null = null;
  let selectMenuOpen = $state(false);
  let selectMenuGroup: HTMLDivElement;
  let drag: { startX: number; startY: number; offsetX: number; offsetY: number } | null = null;
  let generation = 0;
  let fittedPage = '';
  let writing: InkStroke | null = null;
  /** The kind of pointer last pressed on the page, to tell a stylus long press from a click. */
  let lastPointerType = 'mouse';
  let waitingStrokes: WaitingStroke[] = [];
  /** A finished stroke moves from the live ink layer to the page canvas in the next paint. */
  let isInkHandoverPending = false;
  let isInkFrameQueued = false;
  let pdfRequestsInFlight = 0;
  const NO_PICTURES = new Map();

  const renderer = new PageRenderer(requestPaint);
  /** The scene on screen and what it was built from. */
  let shown: { inputs: SceneInputs; scene: PageScene } | null = null;
  let isPaintQueued = false;
  let isZoomSettled = true;
  let zoomSettleTimer: ReturnType<typeof setTimeout> | undefined;
  let scrollTarget: Offset | null = null;
  let scrollFrame = 0;

  const tools: { id: Exclude<Tool, 'select'>; label: string; key: string; icon: typeof Hand }[] = [
    { id: 'pan', label: 'Move', key: 'V', icon: Hand },
    { id: 'pen', label: 'Write', key: 'P', icon: PenLine },
    { id: 'erase', label: 'Erase a stroke', key: 'E', icon: Eraser },
  ];
  const SELECT_MODES: { id: SelectMode; label: string; icon: typeof MousePointer2 }[] = [
    { id: 'click', label: 'Click to select', icon: MousePointer2 },
    { id: 'lasso', label: 'Freeform lasso', icon: Lasso },
    { id: 'rectangle', label: 'Rectangle select', icon: SquareDashed },
  ];
  const activeSelectMode = $derived(
    SELECT_MODES.find((mode) => mode.id === studio.selectMode) ?? SELECT_MODES[0],
  );

  $effect(() => {
    void [studio.currentPage, studio.tool, studio.selectMode];
    lastSelectClick = null;
    rectStart = null;
    lasso = [];
  });

  $effect(() => {
    if (!selectMenuOpen) return;
    const onOutsideDown = (event: PointerEvent) => {
      if (!selectMenuGroup?.contains(event.target as Node)) selectMenuOpen = false;
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') selectMenuOpen = false;
    };
    window.addEventListener('pointerdown', onOutsideDown);
    window.addEventListener('keydown', onEscape);
    return () => {
      window.removeEventListener('pointerdown', onOutsideDown);
      window.removeEventListener('keydown', onEscape);
    };
  });

  $effect(() => {
    // The toolbar above can wrap onto another row (the pen options, a selection's buttons); the
    // page stays where it is on screen instead of jumping with the view's top edge.
    let viewTop: number | null = null;
    const observer = new ResizeObserver(([entry]) => {
      size = { width: entry.contentRect.width, height: entry.contentRect.height };
      const top = container.getBoundingClientRect().top;
      const shift = viewTop === null ? 0 : top - viewTop;
      viewTop = top;
      if (scrollTarget) scrollTarget = { ...scrollTarget, y: scrollTarget.y - shift };
      offset = clampOffset({ x: offset.x, y: offset.y - shift });
    });
    observer.observe(container);
    liveInk = new LiveInkLayer(settledInkCanvas, tailInkCanvas, inkGroup);
    return () => {
      observer.disconnect();
      clearTimeout(zoomSettleTimer);
      cancelAnimationFrame(scrollFrame);
    };
  });

  /**
   * Keep the page in view like a document viewer: a page narrower (or shorter) than the view is
   * centred, a larger one can be scrolled up to `FIT_PADDING` past its edges.
   */
  function clampAxis(position: number, pageLength: number, viewLength: number): number {
    const fitsInView = pageLength + 2 * FIT_PADDING <= viewLength;
    if (fitsInView) return (viewLength - pageLength) / 2;
    return Math.min(FIT_PADDING, Math.max(viewLength - pageLength - FIT_PADDING, position));
  }

  function clampOffset(candidate: Offset, atZoom = zoom): Offset {
    if (!scene || !size.width) return candidate;
    const { left, top, right, bottom } = scene.viewport;
    return {
      x: clampAxis(candidate.x, (right - left) * atZoom, size.width),
      y: clampAxis(candidate.y, (bottom - top) * atZoom, size.height),
    };
  }

  function stopScrollAnimation() {
    cancelAnimationFrame(scrollFrame);
    scrollTarget = null;
  }

  function fit() {
    if (!scene || !size.width) return;
    stopScrollAnimation();
    const { left, top, right, bottom } = scene.viewport;
    const fitted = Math.min(
      (size.width - 2 * FIT_PADDING) / (right - left),
      (size.height - 2 * FIT_PADDING) / (bottom - top),
    );
    zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, fitted));
    offset = clampOffset({ x: 0, y: 0 });
  }

  /** The shown page in CSS pixels within the view, and its visible part's centre. */
  const shownPageBox = $derived.by(() => {
    if (!scene) return null;
    const { left, top, right, bottom } = scene.viewport;
    const box = {
      left: offset.x,
      top: offset.y,
      width: (right - left) * zoom,
      height: (bottom - top) * zoom,
    };
    const visibleLeft = Math.max(0, box.left);
    const visibleTop = Math.max(0, box.top);
    const visibleRight = Math.min(size.width, box.left + box.width);
    const visibleBottom = Math.min(size.height, box.top + box.height);
    return {
      ...box,
      centreX: (visibleLeft + visibleRight) / 2,
      centreY: (visibleTop + visibleBottom) / 2,
    };
  });

  /** The zoom at which `width` page units fill the view's width (the current zoom before layout). */
  function fitWidthZoom(width: number): number {
    if (!size.width) return zoom;
    return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, (size.width - 2 * FIT_PADDING) / width));
  }

  function fitWidth() {
    if (!scene || !size.width) return;
    stopScrollAnimation();
    zoom = fitWidthZoom(scene.viewport.right - scene.viewport.left);
    offset = clampOffset({ x: 0, y: FIT_PADDING });
  }

  // Recompute the scene whenever the page, settings or removals change.
  $effect(() => {
    const current = studio.current;
    const settings = $state.snapshot(studio.settings);
    if (!current) {
      scene = null;
      shown = null;
      pageLoading = null;
      return;
    }
    const removed = studio.removedFor(current.ref.noteKey);
    const inputs: SceneInputs = {
      pageKey: `${current.ref.noteKey}/${current.ref.pageIndex}`,
      settingsKey: `${JSON.stringify(settings)}|fonts:${userFonts.revision}`,
      removed,
      objects: current.page.objects,
    };
    const run = ++generation;
    progress = 0;
    const isAnotherPage = shown !== null && shown.inputs.pageKey !== inputs.pageKey;
    pageLoading = shown === null ? 'first' : isAnotherPage ? 'turn' : null;
    prepareScene(studio.geometry, current.open, current.page, settings, removed, 'pieces', {
      onProgress: (fraction) => {
        if (run === generation) progress = fraction;
      },
    })
      .then(async (result) => {
        if (run !== generation) return;
        const pageKey = `${current.ref.noteKey}/${current.ref.pageIndex}/${settings.crop.enabled}`;
        const willFitWidth = pageKey !== fittedPage;
        const { left, right } = result.scene.viewport;
        const shownZoom = willFitWidth ? fitWidthZoom(right - left) : zoom;
        const ratio = window.devicePixelRatio || 1;
        // The previous page stays up until the PDF page is ready, so a page never shows its ink
        // first and its PDF page a moment later. Pages next to it are rendered ahead of time.
        const pdfProblems = await preparePdfPages(current.open, result.scene, shownZoom * ratio, {
          priority: 'view',
        });
        if (run !== generation) return;
        renderer.setScene(result.scene, sceneChange(shown, inputs, result.scene));
        pageLoading = null;
        shown = { inputs, scene: result.scene };
        const shownUuids = new Set(inputs.objects.map((object) => object.uuid));
        waitingStrokes = waitingStrokes.filter((stroke) => !shownUuids.has(stroke.op.uuid));
        scene = result.scene;
        failures = result.failures;
        progress = null;
        for (const path of result.missingPictures) {
          studio.report(
            'error',
            `${current.open.fileName}: picture ${path} is missing from the note.`,
          );
        }
        for (const problem of pdfProblems) {
          studio.report('error', `${current.open.fileName}: ${problem}`);
        }
        prefetchNeighbourPdfPages(settings);
        if (willFitWidth) {
          fittedPage = pageKey;
          fitWidth();
        } else {
          offset = clampOffset(offset);
        }
      })
      .catch((error: Error) => {
        if (run !== generation) return;
        progress = null;
        pageLoading = null;
        studio.report('error', `Could not draw this page: ${error.message}`);
      });
  });

  // Show a rescaled page while zooming and a sharp one once the zoom settles.
  $effect(() => {
    void zoom;
    isZoomSettled = false;
    clearTimeout(zoomSettleTimer);
    zoomSettleTimer = setTimeout(() => {
      isZoomSettled = true;
      requestPaint();
      requestPdfPages();
    }, ZOOM_SETTLE_MS);
  });

  // Any visual change asks for one paint in the next animation frame.
  $effect(() => {
    void [scene, zoom, offset, size, hovered, lasso, studio.selection, studio.tool];
    requestPaint();
  });

  /**
   * Render the PDF pages of the pages before and after the current one at the zoom they open at
   * (fitted to the view's width), so turning the page does not wait for them. Cropped pages open
   * a little larger and may still wait for a sharper rendering.
   */
  function prefetchNeighbourPdfPages(settings: ViewSettings) {
    const ratio = window.devicePixelRatio || 1;
    for (const index of [studio.currentPage + 1, studio.currentPage - 1]) {
      const ref = studio.pages[index];
      const found = ref ? studio.pageOf(ref) : null;
      if (!found?.page.pdf) continue;
      const scale = fitWidthZoom(found.page.width) * ratio;
      prefetchPdfPage(found.open, found.page, settings, scale);
    }
  }

  /**
   * Render the shown page's PDF page as sharp as the settled zoom needs, then redraw the page with
   * it. The scene effect reports problems; this runs again on every zoom.
   */
  function requestPdfPages() {
    const current = studio.current;
    const shownScene = scene;
    if (!current || !shownScene) return;
    const ops = pdfPagesOf(shownScene);
    if (!ops.length) return;
    const pictures = picturesFor(current.ref.noteKey);
    const bitmapWidth = (op: PdfPageOp) =>
      pictures.get(pdfPictureKey(op.path, op.pageIndex))?.width ?? 0;
    const widthsBefore = ops.map(bitmapWidth);
    const scale = zoom * (window.devicePixelRatio || 1);
    pdfRequestsInFlight++;
    void preparePdfPages(current.open, shownScene, scale, { priority: 'view' }).then(() => {
      pdfRequestsInFlight--;
      if (scene !== shownScene) return;
      const sharper = ops.filter((op, index) => bitmapWidth(op) !== widthsBefore[index]);
      if (!sharper.length) return;
      renderer.setScene(shownScene, { kind: 'objects', dirty: sharper.map((op) => op.rect) });
      requestPaint();
    });
  }

  function requestPaint() {
    if (isPaintQueued) return;
    isPaintQueued = true;
    requestAnimationFrame(paint);
  }

  function devicePixels() {
    const ratio = window.devicePixelRatio || 1;
    return {
      ratio,
      width: Math.round(size.width * ratio),
      height: Math.round(size.height * ratio),
      origin: { x: Math.round(offset.x * ratio), y: Math.round(offset.y * ratio) },
    };
  }

  /** Page units to the canvases' device pixels, as the page renderer draws them. */
  function inkTransform(pageScene: PageScene): InkTransform {
    const { ratio, origin } = devicePixels();
    const scale = zoom * ratio;
    return {
      scale,
      offsetX: origin.x - pageScene.viewport.left * scale,
      offsetY: origin.y - pageScene.viewport.top * scale,
    };
  }

  function paint() {
    isPaintQueued = false;
    const { ratio, width, height, origin } = devicePixels();
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const context = canvas.getContext('2d')!;
    const current = studio.current;
    if (isInkHandoverPending) {
      // The page canvas shows the finished stroke from this frame on.
      isInkHandoverPending = false;
      if (!writing) liveInk?.clear();
    }
    if (!scene || !current) {
      context.clearRect(0, 0, width, height);
      return;
    }
    const pictures = picturesFor(current.ref.noteKey);
    const isPdfBitmapDropped = pdfPagesOf(scene).some(
      (op) => !pictures.has(pdfPictureKey(op.path, op.pageIndex)),
    );
    if (isPdfBitmapDropped && pdfRequestsInFlight === 0) requestPdfPages();
    const highlighted = new Set(studio.selection);
    if (hovered && studio.tool === 'erase') highlighted.add(hovered);
    renderer.paint(
      context,
      {
        scene,
        pictures,
        pixelRatio: ratio,
        scale: zoom * ratio,
        origin,
        highlighted,
        lasso,
        drawOverlay: (overlay) => drawWaiting(overlay, current.ref.noteKey, current.ref.pageIndex),
      },
      isZoomSettled,
    );
    // The view moved while writing (a wheel, a resize): the live stroke follows it.
    if (writing) drawLiveInk();
  }

  /** Written strokes the page does not have yet. */
  function drawWaiting(context: CanvasRenderingContext2D, noteKey: string, pageIndex: number) {
    for (const stroke of waitingStrokes) {
      if (stroke.noteKey !== noteKey || stroke.pageIndex !== pageIndex || !scene) continue;
      drawOp(context, stroke.op, { scale: zoom, pictures: NO_PICTURES }, scene);
    }
  }

  function requestInkFrame() {
    if (isInkFrameQueued) return;
    isInkFrameQueued = true;
    requestAnimationFrame(() => {
      isInkFrameQueued = false;
      drawLiveInk();
    });
  }

  function drawLiveInk() {
    if (!writing || !scene || !liveInk) return;
    const { width, height } = devicePixels();
    liveInk.draw(inkTransform(scene), width, height, writing.predicted);
  }

  function samplePoint(event: PointerEvent, stroke: InkStroke): InkPoint {
    const viewport = scene?.viewport ?? { left: 0, top: 0 };
    const sample = {
      x: (event.clientX - stroke.bounds.left - offset.x) / zoom + viewport.left,
      y: (event.clientY - stroke.bounds.top - offset.y) / zoom + viewport.top,
      pressure: event.pressure,
      pointerType: event.pointerType,
      timeMs: event.timeStamp,
    };
    return inkPoint(sample, stroke.startMs, stroke.brush);
  }

  function addInkPoint(event: PointerEvent) {
    if (!writing) return;
    const point = samplePoint(event, writing);
    writing.points.push(point);
    liveInk?.add(point);
  }

  function startStroke(event: PointerEvent) {
    const current = studio.current;
    if (!current || !liveInk) return;
    // A stroke finished this frame moves to the page canvas first, so it never blinks out.
    if (isInkHandoverPending) paint();
    const settings = $state.snapshot(studio.settings);
    const pen = $state.snapshot(studio.pen);
    const brush = noteBrush(current.open.source, current.open.note, pen.kind);
    const colour = pagePainter(current.page, settings)(strokeArgb(pen), 'ink');
    const isPencil = pen.kind === ObjectKind.Pencil;
    writing = {
      noteKey: current.ref.noteKey,
      pageIndex: current.ref.pageIndex,
      uuid: crypto.randomUUID(),
      pen,
      brush,
      colour,
      startMs: event.timeStamp,
      createdMs: Date.now(),
      points: [],
      pointerId: event.pointerId,
      bounds: canvas.getBoundingClientRect(),
      predicted: [],
    };
    const first = samplePoint(event, writing);
    const template = strokeObject({
      uuid: writing.uuid,
      pen,
      brush,
      points: [first],
      createdMs: 0,
    });
    // Drawn opaque; the layer's opacity gives the ink's alpha (and the pencil's average grain).
    const opacity = colour.a * (isPencil ? PENCIL_GRAIN_MEAN : 1);
    liveInk.start(
      liveOutline(template, settings.widthScale),
      cssColor({ ...colour, a: 1 }),
      opacity,
    );
    writing.points.push(first);
    liveInk.add(first);
    requestInkFrame();
  }

  function finishStroke() {
    const stroke = writing;
    writing = null;
    const rings = liveInk?.finish();
    if (!stroke || !rings || stroke.points.length === 0) {
      liveInk?.clear();
      return;
    }
    const object = strokeObject({
      uuid: stroke.uuid,
      pen: stroke.pen,
      brush: stroke.brush,
      points: stroke.points,
      createdMs: stroke.createdMs,
    });
    waitingStrokes = [
      ...waitingStrokes,
      {
        noteKey: stroke.noteKey,
        pageIndex: stroke.pageIndex,
        op: {
          kind: 'fill',
          uuid: stroke.uuid,
          rings,
          color: stroke.colour,
          grain: object.kind === ObjectKind.Pencil,
          layer: '',
        },
      },
    ];
    isInkHandoverPending = true;
    requestPaint();
    studio.addStroke(stroke.noteKey, stroke.pageIndex, object);
  }

  function toPage(event: PointerEvent | WheelEvent): Point {
    const bounds = canvas.getBoundingClientRect();
    const viewport = scene?.viewport ?? { left: 0, top: 0 };
    return [
      (event.clientX - bounds.left - offset.x) / zoom + viewport.left,
      (event.clientY - bounds.top - offset.y) / zoom + viewport.top,
    ];
  }

  function zoomAt(factor: number, cssX: number, cssY: number) {
    stopScrollAnimation();
    const next = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom * factor));
    const anchored = {
      x: cssX - ((cssX - offset.x) * next) / zoom,
      y: cssY - ((cssY - offset.y) * next) / zoom,
    };
    offset = clampOffset(anchored, next);
    zoom = next;
  }

  function wheelPixels(event: WheelEvent): Offset {
    const unit =
      event.deltaMode === WheelEvent.DOM_DELTA_LINE
        ? WHEEL_LINE_PIXELS
        : event.deltaMode === WheelEvent.DOM_DELTA_PAGE
          ? size.height
          : 1;
    // Shift turns a vertical wheel into horizontal scrolling, as in other apps.
    const isShiftScroll = event.shiftKey && event.deltaX === 0;
    return isShiftScroll
      ? { x: event.deltaY * unit, y: 0 }
      : { x: event.deltaX * unit, y: event.deltaY * unit };
  }

  function animateScroll() {
    cancelAnimationFrame(scrollFrame);
    let last = performance.now();
    const step = (now: number) => {
      if (!scrollTarget) return;
      const share = 1 - Math.pow(1 - SCROLL_EASING, (now - last) / FRAME_MS);
      last = now;
      const next = {
        x: offset.x + (scrollTarget.x - offset.x) * share,
        y: offset.y + (scrollTarget.y - offset.y) * share,
      };
      const isClose =
        Math.abs(scrollTarget.x - next.x) < 0.5 && Math.abs(scrollTarget.y - next.y) < 0.5;
      offset = isClose ? scrollTarget : next;
      if (isClose) scrollTarget = null;
      else scrollFrame = requestAnimationFrame(step);
    };
    scrollFrame = requestAnimationFrame(step);
  }

  function onWheel(event: WheelEvent) {
    event.preventDefault();
    const delta = wheelPixels(event);
    if (event.ctrlKey || event.metaKey) {
      // Touchpad pinches arrive as ctrl+wheel too.
      const bounds = canvas.getBoundingClientRect();
      zoomAt(
        Math.exp(-delta.y * WHEEL_ZOOM_RATE),
        event.clientX - bounds.left,
        event.clientY - bounds.top,
      );
      return;
    }
    const isNotched =
      event.deltaMode !== WheelEvent.DOM_DELTA_PIXEL ||
      Math.max(Math.abs(delta.x), Math.abs(delta.y)) >= NOTCHED_WHEEL_PIXELS;
    if (!isNotched) {
      stopScrollAnimation();
      offset = clampOffset({ x: offset.x - delta.x, y: offset.y - delta.y });
      return;
    }
    const start = scrollTarget ?? offset;
    scrollTarget = clampOffset({ x: start.x - delta.x, y: start.y - delta.y });
    animateScroll();
  }

  function selectAtPoint(event: PointerEvent) {
    if (!scene) return;
    const [x, y] = toPage(event);
    const hits = objectsAt(scene, x, y, ERASER_TOLERANCE / zoom);
    const isSameSpot =
      lastSelectClick !== null &&
      Math.hypot(
        event.clientX - lastSelectClick.clientX,
        event.clientY - lastSelectClick.clientY,
      ) <= CLICK_CYCLE_TOLERANCE_PX;
    if (event.shiftKey) {
      if (hits.length === 0) return;
      const next = new Set(studio.selection);
      const target = hits[0];
      if (next.has(target)) next.delete(target);
      else next.add(target);
      studio.selection = next;
      lastSelectClick = { clientX: event.clientX, clientY: event.clientY };
      return;
    }
    if (hits.length === 0) {
      studio.selection = new Set();
      lastSelectClick = null;
      return;
    }
    let picked = hits[0];
    if (isSameSpot && studio.selection.size === 1) {
      const [currentId] = studio.selection;
      const index = hits.indexOf(currentId);
      if (index !== -1) picked = hits[(index + 1) % hits.length];
    }
    studio.selection = new Set([picked]);
    lastSelectClick = { clientX: event.clientX, clientY: event.clientY };
  }

  function onPointerDown(event: PointerEvent) {
    // A second pointer while writing (a palm, a finger) is ignored.
    if (writing) return;
    lastPointerType = event.pointerType;
    // The right button opens the menu; it must not erase, write or start a selection first.
    if (event.button === RIGHT_BUTTON) return;
    canvas.setPointerCapture(event.pointerId);
    // With the pen tool, a stylus or mouse writes; a finger moves the page unless fingers write.
    const fingerPans = event.pointerType === 'touch' && !studio.fingerWrites;
    const isWriting = studio.tool === 'pen' && !fingerPans && event.button === 0;
    const panning =
      studio.tool === 'pan' || event.button === 1 || (studio.tool === 'pen' && fingerPans);
    if (isWriting) {
      startStroke(event);
    } else if (panning) {
      stopScrollAnimation();
      drag = { startX: event.clientX, startY: event.clientY, offsetX: offset.x, offsetY: offset.y };
    } else if (studio.tool === 'select') {
      if (studio.selectMode === 'click') {
        if (event.button === 0) selectAtPoint(event);
      } else if (studio.selectMode === 'rectangle') {
        rectStart = toPage(event);
        lasso = [];
        studio.selection = new Set();
      } else {
        lasso = [toPage(event)];
        studio.selection = new Set();
      }
    } else if (studio.tool === 'erase' && scene && studio.current) {
      const [x, y] = toPage(event);
      const uuid = objectAt(scene, x, y, ERASER_TOLERANCE / zoom);
      const object = uuid ? studio.current.page.objects.find((o) => o.uuid === uuid) : undefined;
      if (object) studio.remove(studio.current.ref.noteKey, [object]);
      hovered = null;
    }
  }

  function onPointerMove(event: PointerEvent) {
    if (writing) {
      if (event.pointerId !== writing.pointerId) return;
      // Coalesced events carry the stylus samples between frames, so curves stay smooth.
      const samples = event.getCoalescedEvents?.() ?? [];
      for (const sample of samples.length ? samples : [event]) addInkPoint(sample);
      // Drawing a little ahead of the pen hides some of the screen's latency.
      const stroke = writing;
      stroke.predicted = (event.getPredictedEvents?.() ?? []).map((sample) =>
        samplePoint(sample, stroke),
      );
      requestInkFrame();
    } else if (drag) {
      offset = clampOffset({
        x: drag.offsetX + event.clientX - drag.startX,
        y: drag.offsetY + event.clientY - drag.startY,
      });
    } else if (studio.tool === 'select' && event.buttons) {
      if (studio.selectMode === 'rectangle' && rectStart) {
        const [x0, y0] = rectStart;
        const [x1, y1] = toPage(event);
        lasso = [
          [x0, y0],
          [x1, y0],
          [x1, y1],
          [x0, y1],
        ];
      } else if (studio.selectMode === 'lasso' && lasso.length) {
        lasso = [...lasso, toPage(event)];
      }
    } else if (studio.tool === 'erase' && scene) {
      const [x, y] = toPage(event);
      hovered = objectAt(scene, x, y, ERASER_TOLERANCE / zoom);
    }
  }

  function onPointerUp(event: PointerEvent) {
    if (writing) {
      if (event.pointerId === writing.pointerId) finishStroke();
      return;
    }
    drag = null;
    if (studio.tool === 'select' && scene) {
      if (studio.selectMode === 'rectangle' && rectStart) {
        rectStart = null;
        studio.selection = lasso.length >= 4 ? objectsInLasso(scene, lasso) : new Set();
        lasso = [];
      } else if (studio.selectMode === 'lasso' && lasso.length) {
        studio.selection = objectsInLasso(scene, lasso);
        lasso = [];
      }
    }
  }

  const RGB_MASK = 0xffffff;
  const RIGHT_BUTTON = 2;

  /** Write with the pen, colour and width of a stroke on the page. */
  function writeLike(kind: number, argb: number, width: number) {
    studio.choosePen(kind);
    studio.choosePenColour((argb & RGB_MASK) >>> 0);
    studio.choosePenWidth(width);
    studio.tool = 'pen';
  }

  function hideLike(key: string) {
    if (!studio.settings.hiddenGroups.includes(key)) studio.settings.hiddenGroups.push(key);
  }

  /**
   * The page's menu: for the stroke or object under the pointer, the lasso selection, then the
   * page. A long press with a stylus or finger while writing, erasing or lassoing opens nothing.
   */
  function pageMenu(event: MouseEvent): MenuEntry[] | null {
    const current = studio.current;
    const isTouchGesture = lastPointerType !== 'mouse' && studio.tool !== 'pan';
    if (writing || isTouchGesture || !current) return null;
    const [x, y] = toPage(event as PointerEvent);
    const uuid = scene ? objectAt(scene, x, y, ERASER_TOLERANCE / zoom) : null;
    const object = uuid ? current.page.objects.find((candidate) => candidate.uuid === uuid) : null;
    const entries: MenuEntry[] = [];
    if (studio.selection.size) {
      entries.push(
        {
          label: `Remove ${studio.selection.size} selected`,
          icon: Trash2,
          danger: true,
          action: removeSelection,
        },
        { label: 'Clear selection', icon: X, action: () => (studio.selection = new Set()) },
        'separator',
      );
    }
    if (object) {
      const hex = rgbHex(argbToRgba(object.argb));
      const isWritingPen = WRITING_PENS.some((pen) => pen.kind === object.kind);
      entries.push(
        {
          label: 'Erase this',
          icon: Eraser,
          action: () => studio.remove(current.ref.noteKey, [object]),
        },
        {
          label: 'Write with this pen',
          icon: Pipette,
          disabled: !isWritingPen,
          action: () => writeLike(object.kind, object.argb, widthMm(object)),
        },
        {
          label: 'Hide everything like this',
          icon: EyeOff,
          action: () => hideLike(groupKey(object)),
        },
        { label: `Copy colour ${hex}`, icon: Copy, action: () => void copyText(hex) },
        'separator',
      );
    }
    const position = studio.currentPage;
    entries.push(
      {
        label: 'Undo',
        icon: Undo2,
        shortcut: 'Ctrl+Z',
        disabled: !studio.canUndo,
        action: () => studio.undo(),
      },
      {
        label: 'Redo',
        icon: Redo2,
        shortcut: 'Ctrl+Shift+Z',
        disabled: !studio.canRedo,
        action: () => studio.redo(),
      },
      'separator',
      { label: 'Fit page', icon: Maximize, action: fit },
      { label: 'Fit width', icon: MoveHorizontal, action: fitWidth },
      {
        label: 'Actual size (100%)',
        icon: Scan,
        action: () => zoomAt(CSS_PIXELS_PER_PAGE_UNIT / zoom, size.width / 2, size.height / 2),
      },
      {
        label: 'Previous page',
        icon: ChevronLeft,
        shortcut: '←',
        disabled: position === 0,
        action: () => studio.currentPage--,
      },
      {
        label: 'Next page',
        icon: ChevronRight,
        shortcut: '→',
        disabled: position >= studio.pages.length - 1,
        action: () => studio.currentPage++,
      },
      'separator',
      { label: 'Copy page as image', icon: Copy, action: () => void copyPageImage(current.ref) },
      {
        label: 'Export this page…',
        icon: Download,
        action: () => exportOnly(new Set([pageKey(current.ref)])),
      },
      {
        label: 'Delete page',
        icon: Trash2,
        danger: true,
        disabled: studio.pages.length === 1,
        action: () => studio.deletePages(new Set([pageKey(current.ref)])),
      },
    );
    return entries;
  }

  function removeSelection() {
    const current = studio.current;
    if (!current) return;
    const objects = current.page.objects.filter((object) => studio.selection.has(object.uuid));
    studio.remove(current.ref.noteKey, objects);
  }

  const cursor = $derived(
    studio.tool === 'pan'
      ? drag
        ? 'grabbing'
        : 'grab'
      : studio.tool === 'erase'
        ? 'pointer'
        : studio.tool === 'select' && studio.selectMode === 'click'
          ? 'default'
          : 'crosshair',
  );
</script>

<section class="flex min-w-0 flex-1 flex-col bg-base-300">
  <div
    class="flex flex-wrap items-center gap-1 border-b border-[var(--line)] bg-base-200 px-2 py-1"
  >
    <div class="relative" bind:this={selectMenuGroup}>
      <div class="join">
        {#each tools as tool (tool.id)}
          <button
            class={['btn btn-sm join-item', studio.tool === tool.id && 'btn-active btn-primary']}
            onclick={() => (studio.tool = tool.id)}
            title={`${tool.label} (${tool.key})`}
            aria-label={tool.label}
            aria-pressed={studio.tool === tool.id}
          >
            <tool.icon size={18} />
          </button>
        {/each}
        <button
          class={['btn btn-sm join-item', studio.tool === 'select' && 'btn-active btn-primary']}
          onclick={() => (studio.tool = 'select')}
          title={`${activeSelectMode.label} (L)`}
          aria-label={activeSelectMode.label}
          aria-pressed={studio.tool === 'select'}
        >
          <activeSelectMode.icon size={18} />
        </button>
        <button
          class={[
            'btn btn-sm join-item px-1.5',
            studio.tool === 'select' && 'btn-active btn-primary',
          ]}
          onclick={() => (selectMenuOpen = !selectMenuOpen)}
          title="Select mode"
          aria-label="Choose select mode"
          aria-haspopup="menu"
          aria-expanded={selectMenuOpen}
        >
          <ChevronDown size={14} />
        </button>
      </div>
      {#if selectMenuOpen}
        <ul
          class="menu absolute right-0 top-full z-30 mt-1 w-52 rounded-box border border-[var(--line)] bg-base-200 p-1 shadow-lg"
          role="menu"
          aria-label="Select mode"
        >
          {#each SELECT_MODES as mode (mode.id)}
            <li role="none">
              <button
                role="menuitemradio"
                aria-checked={studio.selectMode === mode.id}
                class={[studio.selectMode === mode.id && 'menu-active']}
                onclick={() => {
                  studio.selectMode = mode.id;
                  studio.tool = 'select';
                  selectMenuOpen = false;
                }}
              >
                <mode.icon size={16} />
                <span>{mode.label}</span>
              </button>
            </li>
          {/each}
        </ul>
      {/if}
    </div>
    <div class="join">
      <button
        class="btn btn-sm join-item"
        onclick={() => studio.undo()}
        disabled={!studio.canUndo}
        title="Undo the last erase or stroke (Ctrl+Z)"
        aria-label="Undo"
      >
        <Undo2 size={18} />
      </button>
      <button
        class="btn btn-sm join-item"
        onclick={() => studio.redo()}
        disabled={!studio.canRedo}
        title="Redo (Ctrl+Shift+Z)"
        aria-label="Redo"
      >
        <Redo2 size={18} />
      </button>
    </div>
    {#if studio.removedCount}
      <button
        class="btn btn-sm btn-ghost"
        onclick={() => studio.restoreAll()}
        title="Bring back every erased-by-hand object"
      >
        <RotateCcw size={18} /> Restore {studio.removedCount}
      </button>
    {/if}
    {#if studio.selection.size}
      <button class="btn btn-sm btn-error" onclick={removeSelection}>
        Remove {studio.selection.size} selected
      </button>
      <button class="btn btn-sm btn-ghost" onclick={() => (studio.selection = new Set())}
        >Cancel</button
      >
    {/if}
    <div class="flex-1"></div>
    {#if progress !== null}
      <progress class="progress progress-primary w-24" value={progress} max="1"></progress>
    {/if}
    {#if failures.length}
      <span
        class="badge badge-warning"
        title={failures.map((failure) => `${failure.uuid}: ${failure.message}`).join('\n')}
      >
        {failures.length} object{failures.length === 1 ? '' : 's'} not drawn
      </span>
    {/if}
    <button
      class="btn btn-sm btn-ghost btn-square"
      aria-label="Zoom out"
      onclick={() => zoomAt(1 / ZOOM_STEP, size.width / 2, size.height / 2)}
    >
      <ZoomOut size={18} />
    </button>
    <span class="w-12 text-center tabular-nums"
      >{Math.round((zoom / CSS_PIXELS_PER_PAGE_UNIT) * 100)}%</span
    >
    <button
      class="btn btn-sm btn-ghost btn-square"
      aria-label="Zoom in"
      onclick={() => zoomAt(ZOOM_STEP, size.width / 2, size.height / 2)}
    >
      <ZoomIn size={18} />
    </button>
    <button
      class="btn btn-sm btn-ghost btn-square"
      aria-label="Fit page"
      title="Fit page"
      onclick={fit}
    >
      <Maximize size={18} />
    </button>
    <button
      class="btn btn-sm btn-ghost btn-square"
      aria-label="Fit width"
      title="Fit width"
      onclick={fitWidth}
    >
      <MoveHorizontal size={18} />
    </button>
    <div class="join">
      <button
        class="btn btn-sm join-item"
        aria-label="Previous page"
        disabled={studio.currentPage === 0}
        onclick={() => studio.currentPage--}
      >
        <ChevronLeft size={18} />
      </button>
      <span class="join-item flex items-center bg-base-100 px-2 tabular-nums">
        {studio.currentPage + 1} / {studio.pages.length}
      </span>
      <button
        class="btn btn-sm join-item"
        aria-label="Next page"
        disabled={studio.currentPage >= studio.pages.length - 1}
        onclick={() => studio.currentPage++}
      >
        <ChevronRight size={18} />
      </button>
    </div>
  </div>
  <div bind:this={container} class="relative min-h-0 flex-1 overflow-hidden">
    <canvas
      bind:this={canvas}
      class="absolute inset-0 h-full w-full touch-none"
      style:cursor
      onwheel={onWheel}
      onpointerdown={onPointerDown}
      onpointermove={onPointerMove}
      onpointerup={onPointerUp}
      onpointercancel={onPointerUp}
      onpointerleave={() => (hovered = null)}
      {@attach menu(pageMenu)}
    ></canvas>
    <div bind:this={inkGroup} class="pointer-events-none absolute inset-0">
      <canvas bind:this={settledInkCanvas} class="absolute inset-0 h-full w-full"></canvas>
      <canvas bind:this={tailInkCanvas} class="absolute inset-0 h-full w-full"></canvas>
    </div>
    {#if pageLoading === 'first'}
      <!-- Shown at once: it takes over from the opening screen, and the view is empty meanwhile. -->
      <div class="page-loading grid place-items-center" aria-live="polite">
        <StarSpinner label={`Loading page ${studio.currentPage + 1}`} />
      </div>
    {:else if pageLoading === 'turn' && shownPageBox}
      <div class="page-loading fades-in-when-slow" aria-live="polite">
        <div
          class="turning-page-shade"
          style:left={`${shownPageBox.left}px`}
          style:top={`${shownPageBox.top}px`}
          style:width={`${shownPageBox.width}px`}
          style:height={`${shownPageBox.height}px`}
        ></div>
        <div
          class="turning-page-spinner"
          style:left={`${shownPageBox.centreX}px`}
          style:top={`${shownPageBox.centreY}px`}
        >
          <StarSpinner label={`Loading page ${studio.currentPage + 1}`} />
        </div>
      </div>
    {/if}
  </div>
</section>

<style>
  /* The view stays usable underneath while a page loads. */
  .page-loading {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }

  .turning-page-shade {
    position: absolute;
    background: rgb(0 0 0 / 0.35);
  }

  .turning-page-spinner {
    position: absolute;
    translate: -50% -50%;
  }
</style>
