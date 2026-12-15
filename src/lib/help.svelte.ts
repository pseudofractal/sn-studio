/**
 * Whether the Help dialog is open and which topic it shows. Shared so the toolbar, the status
 * popover, About and the keyboard shortcut can all open a specific page.
 */
import type { HelpTopicId } from './help/types';

class HelpState {
  isOpen = $state(false);
  topicId = $state<HelpTopicId>('overview');

  /**
   * Open Help on `topicId`, or on the overview when none is given. Passing a topic chooses it;
   * opening the dialog again without one returns to the overview.
   */
  open(topicId: HelpTopicId = 'overview'): void {
    this.topicId = topicId;
    this.isOpen = true;
  }

  close(): void {
    this.isOpen = false;
  }
}

export const help = new HelpState();
