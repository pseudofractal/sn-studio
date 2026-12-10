/**
 * The app's own right-click menu. An element gets one with `{@attach menu(() => entries)}`; the
 * rest of the app falls back to a general menu (see `App.svelte`). Shift+right-click, text fields
 * and selected text keep the browser's menu. The menu key and Shift+F10 open the menu of the
 * focused element.
 */
import type { Component } from 'svelte';
import type { Attachment } from 'svelte/attachments';

export interface MenuItem {
  label: string;
  action: () => void;
  icon?: Component<{ size?: number }>;
  /** Shown at the right, such as "Del" or "Ctrl+Z". */
  shortcut?: string;
  disabled?: boolean;
  /** Destructive or hard to see undone; shown in the error colour. */
  danger?: boolean;
}

export type MenuEntry = MenuItem | 'separator';

interface OpenMenu {
  x: number;
  y: number;
  entries: MenuEntry[];
  /** Where focus goes back to when the menu closes. */
  returnFocus: HTMLElement | null;
}

/** A menu key press opens a menu within this long; the event that follows has no position. */
const KEYBOARD_MENU_WINDOW_MS = 300;

class ContextMenu {
  open = $state.raw<OpenMenu | null>(null);
  private keyboardMenuAt = 0;

  show(x: number, y: number, entries: MenuEntry[], returnFocus: HTMLElement | null): void {
    const hasItems = entries.some((entry) => entry !== 'separator');
    if (hasItems) this.open = { x, y, entries, returnFocus };
  }

  close(): void {
    const returnFocus = this.open?.returnFocus;
    this.open = null;
    returnFocus?.focus({ preventScroll: true });
  }

  /** Note a menu key or Shift+F10 press; call from a window keydown listener. */
  noteKeyboardMenu(event: KeyboardEvent): void {
    const isMenuKey = event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10');
    if (isMenuKey) this.keyboardMenuAt = performance.now();
  }

  /** Whether a contextmenu event came from the keyboard rather than a pointer. */
  isFromKeyboard(): boolean {
    return performance.now() - this.keyboardMenuAt < KEYBOARD_MENU_WINDOW_MS;
  }

  /**
   * Whether the browser's own menu should open: Shift+right-click, and text the user may copy or
   * paste.
   */
  wantsBrowserMenu(event: MouseEvent): boolean {
    if (event.shiftKey && !this.isFromKeyboard()) return true;
    const target = event.target as HTMLElement | null;
    const isEditable =
      target?.closest(
        'input:not([type=checkbox]):not([type=radio]):not([type=range]), textarea',
      ) !== null || target?.isContentEditable === true;
    const hasSelectedText = (window.getSelection()?.toString().length ?? 0) > 0;
    return isEditable || hasSelectedText;
  }

  /** Open `entries` for a contextmenu event, at the pointer or, from the keyboard, at `element`. */
  showFor(event: MouseEvent, element: HTMLElement, entries: MenuEntry[]): void {
    const focused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (this.isFromKeyboard() || (event.clientX === 0 && event.clientY === 0)) {
      // The menu opens under the focused control, and focus goes back to it.
      const anchor = focused && element.contains(focused) ? focused : element;
      const box = anchor.getBoundingClientRect();
      this.show(box.left, box.bottom, entries, anchor);
    } else {
      const target = event.target as HTMLElement;
      const clicked = target.closest<HTMLElement>('button, [tabindex], a, input');
      this.show(event.clientX, event.clientY, entries, clicked ?? focused);
    }
  }
}

export const contextMenu = new ContextMenu();

/**
 * Give an element its own menu. `entries` is called when the menu opens, with the event, so the
 * menu can depend on what was clicked. It returns null for no menu at all, not even the general
 * one, such as for a long press while writing.
 */
export function menu(entries: (event: MouseEvent) => MenuEntry[] | null): Attachment<HTMLElement> {
  return (element) => {
    const open = (event: MouseEvent) => {
      if (event.defaultPrevented || contextMenu.wantsBrowserMenu(event)) return;
      const chosen = entries(event);
      event.preventDefault();
      if (chosen) contextMenu.showFor(event, element, chosen);
    };
    element.addEventListener('contextmenu', open);
    return () => element.removeEventListener('contextmenu', open);
  };
}
