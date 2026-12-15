/**
 * Colour handling: ARGB conversion, user remapping, and the print/greyscale modes.
 *
 * Notes store colours as 32-bit ARGB. Every colour on a page has a role, and the remap and print
 * transforms use it: the page fill, the template grid, ink (pen strokes and shape outlines,
 * highlighters included) and shape fills. Embedded images are never passed through here.
 * Greys are computed in OKLab so that perceived lightness is kept.
 */

export interface Rgba {
  /** 0-255 */
  r: number;
  g: number;
  b: number;
  /** 0-1 */
  a: number;
}

export type ColorRole = 'page' | 'grid' | 'ink' | 'fill';

export type PrintMode = 'colour' | 'greyscale' | 'print' | 'black';

export interface ColorSettings {
  /** `${role}:${#rrggbb}` -> replacement `#rrggbb`; alpha is kept from the original. */
  remap: Record<string, string>;
  printMode: PrintMode;
}

const BYTE = 255;
const OKLAB_DARK_PAGE = 0.5;
const WHITE: Rgba = { r: 255, g: 255, b: 255, a: 1 };
/** Black-ink mode greys, by role. */
const BLACK_MODE_HIGHLIGHTER_L = 0.8;
const BLACK_MODE_FILL_L = 0.9;
const BLACK_MODE_GRID_L = 0.8;
const PRINT_MODE_GRID_MIN_L = 0.75;
/** Highlighters are the translucent inks; opaque ink is drawn black in black-ink mode. */
const TRANSLUCENT_ALPHA = 0.99;

export function argbToRgba(argb: number): Rgba {
  return {
    r: (argb >>> 16) & 0xff,
    g: (argb >>> 8) & 0xff,
    b: argb & 0xff,
    a: ((argb >>> 24) & 0xff) / BYTE,
  };
}

function hexByte(value: number): string {
  return Math.round(Math.min(Math.max(value, 0), BYTE))
    .toString(16)
    .padStart(2, '0');
}

export function rgbHex(color: Rgba): string {
  return `#${hexByte(color.r)}${hexByte(color.g)}${hexByte(color.b)}`;
}

/** `#AARRGGBB`, as the app and the reference tools print colours. */
export function argbHex(argb: number): string {
  return `#${(argb >>> 0).toString(16).padStart(8, '0').toUpperCase()}`;
}

export function parseHex(hex: string): Rgba {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) throw new Error(`not a #rrggbb colour: ${hex}`);
  const value = parseInt(match[1], 16);
  return { r: (value >> 16) & 0xff, g: (value >> 8) & 0xff, b: value & 0xff, a: 1 };
}

export function cssColor(color: Rgba): string {
  return `rgb(${Math.round(color.r)} ${Math.round(color.g)} ${Math.round(color.b)} / ${color.a})`;
}

export function remapKey(role: ColorRole, color: Rgba): string {
  return `${role}:${rgbHex(color)}`;
}

// ---------------------------------------------------------------------------
// OKLab (Björn Ottosson's matrices)
// ---------------------------------------------------------------------------

function toLinear(channel: number): number {
  const c = channel / BYTE;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function fromLinear(value: number): number {
  const c = Math.min(Math.max(value, 0), 1);
  return BYTE * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
}

export function oklab(color: Rgba): [number, number, number] {
  const r = toLinear(color.r);
  const g = toLinear(color.g);
  const b = toLinear(color.b);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

export function fromOklab([lightness, a, b]: [number, number, number], alpha = 1): Rgba {
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return {
    r: fromLinear(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    g: fromLinear(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    b: fromLinear(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
    a: alpha,
  };
}

function grey(lightness: number, alpha: number): Rgba {
  return fromOklab([Math.min(Math.max(lightness, 0), 1), 0, 0], alpha);
}

export function isDark(color: Rgba): boolean {
  return oklab(color)[0] < OKLAB_DARK_PAGE;
}

/**
 * The colour a role is painted with. `pageColor` is the page fill after remapping; the print modes
 * use it to decide whether a dark page should be inverted for paper. `overPicture` marks ink drawn
 * on a template picture: the picture is never recoloured and the ink was chosen to stand out
 * against it, so a remap there keeps its hue but not a swap between light and dark.
 */
export function resolveColor(
  original: Rgba,
  role: ColorRole,
  settings: ColorSettings,
  pageColor: Rgba | null,
  overPicture = false,
): Rgba {
  const replacement = settings.remap[remapKey(role, original)];
  const remapped = replacement ? { ...parseHex(replacement), a: original.a } : original;
  const isInk = role === 'ink' || role === 'fill';
  const losesContrastWithPicture =
    overPicture && isInk && replacement !== undefined && isDark(remapped) !== isDark(original);
  const color = losesContrastWithPicture ? invertLightness(remapped) : remapped;
  switch (settings.printMode) {
    case 'colour':
      return color;
    case 'greyscale':
      return grey(oklab(color)[0], color.a);
    case 'print': {
      if (role === 'page') return WHITE;
      const lightness = oklab(color)[0];
      const pageIsDark = pageColor !== null && isDark(pageColor);
      const printed = pageIsDark ? 1 - lightness : lightness;
      // Grids stay faint on paper even when inverting would make them black.
      return grey(role === 'grid' ? Math.max(printed, PRINT_MODE_GRID_MIN_L) : printed, color.a);
    }
    case 'black':
      if (role === 'page') return WHITE;
      if (role === 'grid') return grey(BLACK_MODE_GRID_L, color.a);
      if (role === 'fill') return grey(BLACK_MODE_FILL_L, color.a);
      return color.a < TRANSLUCENT_ALPHA ? grey(BLACK_MODE_HIGHLIGHTER_L, color.a) : grey(0, 1);
  }
}

/** Lightness-inverted colour with the same hue and chroma: a generic dark-to-light theme swap. */
export function invertLightness(color: Rgba): Rgba {
  const [lightness, a, b] = oklab(color);
  return fromOklab([1 - lightness, a, b], color.a);
}

/** Catppuccin Mocha -> Latte, by palette name. https://catppuccin.com/palette */
export const MOCHA_TO_LATTE: Record<string, string> = {
  '#f5e0dc': '#dc8a78', // rosewater
  '#f2cdcd': '#dd7878', // flamingo
  '#f5c2e7': '#ea76cb', // pink
  '#cba6f7': '#8839ef', // mauve
  '#f38ba8': '#d20f39', // red
  '#eba0ac': '#e64553', // maroon
  '#fab387': '#fe640b', // peach
  '#f9e2af': '#df8e1d', // yellow
  '#a6e3a1': '#40a02b', // green
  '#94e2d5': '#179299', // teal
  '#89dceb': '#04a5e5', // sky
  '#74c7ec': '#209fb5', // sapphire
  '#89b4fa': '#1e66f5', // blue
  '#b4befe': '#7287fd', // lavender
  '#cdd6f4': '#4c4f69', // text
  '#bac2de': '#5c5f77', // subtext 1
  '#a6adc8': '#6c6f85', // subtext 0
  '#9399b2': '#7c7f93', // overlay 2
  '#7f849c': '#8c8fa1', // overlay 1
  '#6c7086': '#9ca0b0', // overlay 0
  '#585b70': '#acb0be', // surface 2
  '#45475a': '#bcc0cc', // surface 1
  '#313244': '#ccd0da', // surface 0
  '#1e1e2e': '#eff1f5', // base
  '#181825': '#e6e9ef', // mantle
  '#11111b': '#dce0e8', // crust
};

/** The reverse mapping, Latte -> Mocha. */
export const LATTE_TO_MOCHA: Record<string, string> = Object.fromEntries(
  Object.entries(MOCHA_TO_LATTE).map(([mocha, latte]) => [latte, mocha]),
);

/** Hue in degrees (0 to 360), saturation and value from 0 to 1. */
export interface Hsv {
  h: number;
  s: number;
  v: number;
}

const DEGREES_PER_TURN = 360;
const HUE_SECTOR_DEGREES = 60;

/** A `0xRRGGBB` colour as hue, saturation and value. Greys keep hue 0. */
export function rgbToHsv(rgb: number): Hsv {
  const r = ((rgb >> 16) & 0xff) / BYTE;
  const g = ((rgb >> 8) & 0xff) / BYTE;
  const b = (rgb & 0xff) / BYTE;
  const max = Math.max(r, g, b);
  const chroma = max - Math.min(r, g, b);
  let hueSector = 0;
  if (chroma > 0) {
    if (max === r) hueSector = ((g - b) / chroma + 6) % 6;
    else if (max === g) hueSector = (b - r) / chroma + 2;
    else hueSector = (r - g) / chroma + 4;
  }
  return { h: hueSector * HUE_SECTOR_DEGREES, s: max === 0 ? 0 : chroma / max, v: max };
}

/** Hue, saturation and value as a `0xRRGGBB` colour. */
export function hsvToRgb({ h, s, v }: Hsv): number {
  const hue = ((h % DEGREES_PER_TURN) + DEGREES_PER_TURN) % DEGREES_PER_TURN;
  const channel = (offset: number) => {
    const k = (offset + hue / HUE_SECTOR_DEGREES) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  const byte = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * BYTE);
  return ((byte(channel(5)) << 16) | (byte(channel(3)) << 8) | byte(channel(1))) >>> 0;
}

/** `#rrggbb`, `rrggbb` or `#rgb` typed by hand as `0xRRGGBB`, or null when it is not one. */
export function parseTypedHex(text: string): number | null {
  const match = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text.trim());
  if (!match) return null;
  const digits =
    match[1].length === 3 ? [...match[1]].map((digit) => digit + digit).join('') : match[1];
  return parseInt(digits, 16);
}
