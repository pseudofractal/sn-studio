/**
 * Everything the user can change about how notes are drawn. `ViewSettings` is plain JSON so it can
 * be saved as a preset; per-note manual removals are kept separately because they name objects.
 */
import { pageWidth, type PageObject } from '../format/note';
import { argbHex, type ColorSettings } from './color';

export type ErasedMode = 'hide' | 'show' | 'highlight';
export type TemplateMode = 'original' | 'none' | 'dots' | 'lines' | 'grid';
export type TemplateSizing = 'spacing' | 'count';

/** The labels the app uses: pen widths are shown in mm at 11.81 page units per mm (300 dpi). */
export const PAGE_UNITS_PER_WIDTH_MM = 300 / 25.4;
/** Page coordinates are 0.1 mm (an A4 page is 2100 x 2970). */
export const PAGE_UNITS_PER_MM = 10;

/** The app's default dot spacing (5 mm), used when a page has no spacing of its own. */
export const DEFAULT_TEMPLATE_SPACING = 49.82;
export const MIN_TEMPLATE_SPACING = 2 * PAGE_UNITS_PER_MM;
export const MAX_TEMPLATE_SPACING = 30 * PAGE_UNITS_PER_MM;
export const MIN_TEMPLATE_LINES = 2;
export const MAX_TEMPLATE_COUNT = 200;

/** A replacement page template: its style, whether it is sized by gap or by count, and the values. */
export interface TemplateSettings {
  mode: TemplateMode;
  sizing: TemplateSizing;
  /** In spacing mode, use the page's own spacing on both axes instead of `spacing`. */
  useNoteSpacing: boolean;
  /** Spacing in page units for replacement patterns. */
  spacing: { horizontal: number; vertical: number };
  /** Counts for replacement patterns, when `sizing` is `count`. */
  count: { lines: number; columns: number; rows: number };
}

export interface ViewSettings {
  color: ColorSettings;
  erased: ErasedMode;
  /** Multiplies every stroke width; 1 reproduces the note. */
  widthScale: number;
  /** `pdf`: the PDF page under a page imported from a PDF. */
  show: {
    pageColor: boolean;
    /** The dots, ruled lines or grid behind the page. */
    template: boolean;
    /** Full-page template pictures, such as a notebook's cover art. */
    coverPictures: boolean;
    pdf: boolean;
    images: boolean;
    shapes: boolean;
  };
  /** Pen kinds (ObjectKind values) not drawn. */
  hiddenKinds: number[];
  /** `groupKey`s not drawn. */
  hiddenGroups: string[];
  template: TemplateSettings;
  /** Shrink exported pages to their content plus `margin` page units. */
  crop: { enabled: boolean; margin: number };
}

export function defaultSettings(): ViewSettings {
  return {
    color: { remap: {}, printMode: 'colour' },
    erased: 'hide',
    widthScale: 1,
    show: {
      pageColor: true,
      template: true,
      coverPictures: true,
      pdf: true,
      images: true,
      shapes: true,
    },
    hiddenKinds: [],
    hiddenGroups: [],
    template: {
      mode: 'original',
      sizing: 'spacing',
      useNoteSpacing: true,
      spacing: {
        horizontal: DEFAULT_TEMPLATE_SPACING,
        vertical: DEFAULT_TEMPLATE_SPACING,
      },
      // About 42 columns and 60 rows on A4 at the default 5 mm spacing.
      count: { lines: 60, columns: 42, rows: 60 },
    },
    crop: { enabled: false, margin: 50 },
  };
}

export function widthMm(object: PageObject): number {
  return Math.round((pageWidth(object) / PAGE_UNITS_PER_WIDTH_MM) * 100) / 100;
}

/** Page objects never change once read, so their group keys are kept (scenes are built often). */
const groupKeys = new WeakMap<PageObject, string>();

/** Objects that look the same in the app's pen menu share a group: kind, colour, width, style. */
export function groupKey(object: PageObject): string {
  let key = groupKeys.get(object);
  if (key === undefined) {
    key = `${object.kind}|${argbHex(object.argb)}|${widthMm(object).toFixed(2)}|${object.lineStyle}`;
    groupKeys.set(object, key);
  }
  return key;
}

function clampSpacing(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_TEMPLATE_SPACING;
  return Math.min(Math.max(value, MIN_TEMPLATE_SPACING), MAX_TEMPLATE_SPACING);
}

function clampCount(value: number, minimum: number): number {
  if (!Number.isFinite(value)) return minimum;
  return Math.min(Math.max(Math.round(value), minimum), MAX_TEMPLATE_COUNT);
}

interface LegacyTemplate {
  mode?: TemplateMode;
  spacing?: number | null | { horizontal?: number; vertical?: number };
  sizing?: TemplateSizing;
  useNoteSpacing?: boolean;
  count?: Partial<TemplateSettings['count']>;
}

/** Merge a stored template; the first presets kept one `spacing` number or null for both axes. */
function normaliseTemplate(value: unknown, defaults: TemplateSettings): TemplateSettings {
  if (typeof value !== 'object' || value === null) return defaults;
  const partial = value as LegacyTemplate;
  const hasSpacingObject = typeof partial.spacing === 'object' && partial.spacing !== null;
  const legacySpacing =
    typeof partial.spacing === 'number' || partial.spacing === null ? partial.spacing : undefined;
  const isLegacy =
    legacySpacing !== undefined ||
    (partial.spacing === undefined &&
      partial.sizing === undefined &&
      partial.useNoteSpacing === undefined);
  const spacing = isLegacy
    ? {
        horizontal: legacySpacing ?? defaults.spacing.horizontal,
        vertical: legacySpacing ?? defaults.spacing.vertical,
      }
    : {
        horizontal:
          (partial.spacing as { horizontal?: number } | undefined)?.horizontal ??
          defaults.spacing.horizontal,
        vertical:
          (partial.spacing as { vertical?: number } | undefined)?.vertical ??
          defaults.spacing.vertical,
      };
  return {
    mode: partial.mode ?? defaults.mode,
    sizing: isLegacy ? defaults.sizing : (partial.sizing ?? defaults.sizing),
    useNoteSpacing: isLegacy
      ? legacySpacing === null || legacySpacing === undefined
      : (partial.useNoteSpacing ?? (hasSpacingObject ? false : defaults.useNoteSpacing)),
    spacing: {
      horizontal: clampSpacing(spacing.horizontal),
      vertical: clampSpacing(spacing.vertical),
    },
    count: {
      lines: clampCount(partial.count?.lines ?? defaults.count.lines, MIN_TEMPLATE_LINES),
      columns: clampCount(partial.count?.columns ?? defaults.count.columns, 1),
      rows: clampCount(partial.count?.rows ?? defaults.count.rows, 1),
    },
  };
}

/** Merge a possibly older or hand-edited preset over the defaults. */
export function normaliseSettings(value: unknown): ViewSettings {
  const defaults = defaultSettings();
  if (typeof value !== 'object' || value === null) throw new Error('preset is not an object');
  const partial = value as Partial<ViewSettings>;
  const show = { ...defaults.show, ...partial.show };
  // Older presets had one Template switch for both the pattern and full-page cover pictures.
  if (partial.show?.coverPictures === undefined) {
    show.coverPictures = partial.show?.template ?? defaults.show.coverPictures;
  }
  return {
    ...defaults,
    ...partial,
    // The editor always shows colour; print modes belong to the print settings.
    color: { ...defaults.color, ...partial.color, printMode: 'colour' },
    show,
    template: normaliseTemplate(partial.template, defaults.template),
    crop: { ...defaults.crop, ...partial.crop },
  };
}
