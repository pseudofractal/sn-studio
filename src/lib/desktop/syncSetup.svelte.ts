/**
 * State of the Google Drive sync setup guide: the platform, whether Drive for desktop is
 * installed, and the StarNote folders found on this computer.
 */
import { studio } from '../studio.svelte';
import { desktop, type DriveSetupStatus, type GuideLink } from './api';
import { mainProcessMessage } from './settings.svelte';

class SyncSetup {
  status = $state.raw<DriveSetupStatus | null>(null);
  /** Null until searched. */
  foundFolders = $state.raw<string[] | null>(null);
  isSearching = $state(false);

  async load(): Promise<void> {
    try {
      this.status = await desktop().driveSetupStatus();
    } catch (error) {
      studio.report('error', `Could not check for Google Drive: ${mainProcessMessage(error)}`);
    }
  }

  async findStarNoteFolders(): Promise<void> {
    this.isSearching = true;
    try {
      this.foundFolders = await desktop().findStarNoteFolders();
    } catch (error) {
      studio.report('error', `Could not look for StarNote: ${mainProcessMessage(error)}`);
    } finally {
      this.isSearching = false;
    }
  }

  /** Add the Linux copy timer's unit files; the status then shows them as added. */
  async addCopyTimer(): Promise<void> {
    try {
      this.status = await desktop().addCopyTimer();
    } catch (error) {
      studio.report('error', `Could not add the timer: ${mainProcessMessage(error)}`);
    }
  }

  async openLink(link: GuideLink): Promise<void> {
    try {
      await desktop().openGuideLink(link);
    } catch (error) {
      studio.report('error', `Could not open the browser: ${mainProcessMessage(error)}`);
    }
  }
}

export const syncSetup = new SyncSetup();
