/**
 * The flake's home-manager and NixOS modules (nix/sync.nix) must make the same StarNote copy timer
 * as the Linux guide, so the guide recognises it and both copy the same folder.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { linuxSetup } from './desktopModules';

const syncNix = readFileSync(new URL('../nix/sync.nix', import.meta.url), 'utf8');
const { homeManager } = linuxSetup.nixSnippets();

/** Every quoted value of `key = "…"` in the guide's home-manager snippet, in order. */
function snippetValues(key: string): string[] {
  const assignment = new RegExp(`${key.replaceAll('.', '\\.')} = "([^"]*)"`, 'g');
  return [...homeManager.matchAll(assignment)].map((match) => match[1]);
}

describe('nix/sync.nix', () => {
  it('uses the guide unit name', () => {
    const unit = /systemd\.user\.services\.([\w-]+)/.exec(homeManager)?.[1];
    expect(syncNix).toContain(`unit = "${unit}";`);
  });

  it('describes the units as the guide does', () => {
    const [serviceDescription, timerDescription] = snippetValues('Unit.Description');
    expect(syncNix).toContain(`serviceDescription = "${serviceDescription}";`);
    expect(syncNix).toContain(`timerDescription = "${timerDescription}";`);
  });

  it('keeps the guide schedule', () => {
    expect(syncNix).toContain(`firstCopyDelay = "${snippetValues('OnStartupSec')[0]}";`);
    expect(syncNix).toContain(`copyInterval = "${snippetValues('OnUnitActiveSec')[0]}";`);
  });

  it('runs the same rclone copy', () => {
    const execStart = snippetValues('ExecStart')[0].replace('${pkgs.rclone}', '${rclone}');
    expect(syncNix).toContain(`execStart = "${execStart}";`);
  });
});
