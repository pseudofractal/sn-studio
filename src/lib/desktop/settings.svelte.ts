/**
 * The desktop app's settings as the page shows them: the sync, save and export folders and the
 * recent shelf. The main process keeps them; every change goes through it and comes back here.
 */
import { studio } from '../studio.svelte';
import { desktop, type AppSettings, type ChoosableFolder } from './api';

/** Electron prefixes errors from the main process; the message after it is what matters. */
export function mainProcessMessage(error: unknown): string {
  return (error as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
}

class Settings {
  current = $state.raw<AppSettings | null>(null);

  async load(): Promise<void> {
    await this.run(() => desktop().settings());
  }

  chooseFolder(folder: ChoosableFolder): Promise<void> {
    return this.run(() => desktop().chooseFolder(folder));
  }

  resetFolder(folder: ChoosableFolder): Promise<void> {
    return this.run(() => desktop().resetFolder(folder));
  }

  setRemembersRecent(remembers: boolean): Promise<void> {
    return this.run(() => desktop().setRemembersRecent(remembers));
  }

  async showFolder(path: string): Promise<void> {
    try {
      await desktop().showFolder(path);
    } catch (error) {
      studio.report('error', `Could not show ${path}: ${mainProcessMessage(error)}`);
    }
  }

  private async run(change: () => Promise<AppSettings | null>): Promise<void> {
    try {
      const settings = await change();
      if (settings) this.current = settings;
    } catch (error) {
      studio.report('error', `Could not change the settings: ${mainProcessMessage(error)}`);
    }
  }
}

export const settings = new Settings();
