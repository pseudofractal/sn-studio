/**
 * Everything the user can change about how notes are drawn. `ViewSettings` is plain JSON so it can
 * be saved as a preset; per-note manual removals are kept separately because they name objects.
 */
import { pageWidth, type PageObject } from '../format/note';
import { argbHex, type ColorSettings } from './color';

export type ErasedMode = 'hide' | 'show' | 'highlight';
export type TemplateMode = 'original' | 'none' | 'dots' | 'lines' | 'grid';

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
  /** `spacing` null keeps the note's own grid spacing. */
  template: { mode: TemplateMode; spacing: number | null };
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
    template: { mode: 'original', spacing: null },
    crop: { enabled: false, margin: 50 },
  };
}

/** The labels the app uses: pen widths are shown in mm at 11.81 page units per mm (300 dpi). */
export const PAGE_UNITS_PER_WIDTH_MM = 300 / 25.4;
/** Page coordinates are 0.1 mm (an A4 page is 2100 x 2970). */
export const PAGE_UNITS_PER_MM = 10;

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
    template: { ...defaults.template, ...partial.template },
    crop: { ...defaults.crop, ...partial.crop },
  };
}
