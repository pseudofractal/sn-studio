/**
 * Copy text to the clipboard and say "Copied" on the button for a moment. One per button.
 */
import { studio } from './studio.svelte';

/** How long a button says "Copied". */
const COPIED_MS = 2000;

export class CopyFeedback {
  isCopied = $state(false);
  #timer: ReturnType<typeof setTimeout> | undefined;

  async copy(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
    } catch (error) {
      studio.report('error', `Could not copy: ${(error as Error).message}`);
      return;
    }
    this.isCopied = true;
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => (this.isCopied = false), COPIED_MS);
  }
}
