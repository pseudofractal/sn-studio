/** Number formatting shared by the PDF and SVG writers. */

/**
 * Fixed decimals (two by default: 1 µm in page units) without trailing zeros, to keep output
 * small. Transform scales need more: they multiply every coordinate.
 */
export function number(value: number, decimals = 2): string {
  // Values that round to zero print as "0", never "-0" or "-".
  const halfStep = 0.5 * 10 ** -decimals;
  if (Math.abs(value) < halfStep) return '0';
  return value.toFixed(decimals).replace(/\.?0+$/, '');
}
