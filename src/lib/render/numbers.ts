/** Number formatting shared by the PDF and SVG writers. */

const POWERS = [1, 10, 100, 1_000, 10_000, 100_000, 1_000_000];

/**
 * Fixed decimals (two by default: 1 µm in page units) without trailing zeros, to keep output
 * small. Transform scales need more: they multiply every coordinate.
 */
export function number(value: number, decimals = 2): string {
  if (decimals >= 0 && decimals < POWERS.length && Math.abs(value) < 1e14) {
    const factor = POWERS[decimals];
    const rounded = Math.round(value * factor);
    if (rounded === 0) return '0';
    return String(rounded / factor);
  }
  const halfStep = 0.5 * 10 ** -decimals;
  if (Math.abs(value) < halfStep) return '0';
  return value.toFixed(decimals).replace(/\.?0+$/, '');
}
