/** The commands the Linux sync setup guide shows. */
import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import {
  connectCommand,
  defaultInstallMethod,
  firstCopyCommand,
  installCommand,
  shellWord,
} from '../src/lib/desktop/linuxGuide';
import type { LinuxSetupStatus } from '../src/lib/desktop/types';

function status(overrides: Partial<LinuxSetupStatus> = {}): LinuxSetupStatus {
  return {
    distro: 'arch',
    distroName: 'Arch Linux',
    packaging: 'appimage',
    flatpakId: null,
    hasNix: false,
    hasHomeManager: false,
    hasSystemd: true,
    rclonePath: '/usr/bin/rclone',
    rcloneRemote: 'starnote',
    driveFolder: 'StarNote',
    copyFolder: '/home/me/StarNote',
    copyIntervalMinutes: 2,
    copyUnit: 'sn-studio-starnote-copy',
    copyUnits: { service: '', timer: '' },
    nixSnippets: { homeManager: '', nixos: '' },
    copyTimer: 'missing',
    ...overrides,
  };
}

describe('linuxGuide', () => {
  it('quotes a word only when the shell needs it, and the shell reads it back unchanged', () => {
    expect(shellWord('starnote:StarNote')).toBe('starnote:StarNote');
    for (const value of ['/home/me/My Notes/StarNote', "it's", 'a$b `c`']) {
      const echoed = execFileSync('bash', ['-c', `printf %s ${shellWord(value)}`], {
        encoding: 'utf8',
      });
      expect(echoed).toBe(value);
    }
  });

  it('fills the connect command with the pasted client, or placeholders', () => {
    expect(connectCommand('starnote', ' 123-abc.apps.googleusercontent.com ', 'GOCSPX-x_y')).toBe(
      'rclone config create starnote drive client_id 123-abc.apps.googleusercontent.com client_secret GOCSPX-x_y scope drive.readonly',
    );
    expect(connectCommand('starnote', '', '')).toContain('client_id YOUR_CLIENT_ID');
  });

  it('prefers Home Manager when it is installed, else the distribution', () => {
    expect(defaultInstallMethod(status())).toBe('arch');
    expect(defaultInstallMethod(status({ hasNix: true, hasHomeManager: true }))).toBe(
      'homeManager',
    );
    expect(defaultInstallMethod(status({ distro: 'nixos' }))).toBe('nixos');
    expect(installCommand('fedora')).toBe('sudo dnf install rclone');
    expect(installCommand('nixos')).toBeNull();
  });

  it('copies into a folder with spaces as one argument', () => {
    expect(firstCopyCommand(status({ copyFolder: '/home/me/My StarNote' }))).toBe(
      "rclone copy starnote:StarNote '/home/me/My StarNote' --fast-list --progress",
    );
  });
});
