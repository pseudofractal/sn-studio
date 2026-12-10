/**
 * A reactive value that follows `read` once it has stopped changing for `delayMs`. Canvases use it
 * for their drawing size: while a panel is dragged they are only rescaled, then redrawn sharp.
 * Call it during component initialisation, as it creates an effect.
 */
export function settled<T>(read: () => T, delayMs: number): { readonly current: T } {
  let current = $state(read());
  $effect(() => {
    const next = read();
    const timer = setTimeout(() => (current = next), delayMs);
    return () => clearTimeout(timer);
  });
  return {
    get current() {
      return current;
    },
  };
}
