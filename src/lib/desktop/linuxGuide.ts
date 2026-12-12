/**
 * Commands the Linux sync setup guide shows, built from what the main process found on this
 * computer (`LinuxSetupStatus`). Every command is one line that bash, zsh and fish all accept.
 */
import type { LinuxDistro, LinuxSetupStatus } from './types';

/** How rclone and the timer get installed: a distribution's package manager, or Nix. */
export type InstallMethod = LinuxDistro | 'homeManager';

export const INSTALL_METHODS: { method: InstallMethod; label: string }[] = [
  { method: 'arch', label: 'Arch' },
  { method: 'ubuntu', label: 'Ubuntu, Debian' },
  { method: 'fedora', label: 'Fedora' },
  { method: 'nixos', label: 'NixOS' },
  { method: 'homeManager', label: 'Home Manager' },
  { method: 'other', label: 'Other' },
];

/** Methods whose Nix module adds rclone and the timer together. */
export function isNixMethod(method: InstallMethod): boolean {
  return method === 'nixos' || method === 'homeManager';
}

/**
 * The method to show first. Someone with home-manager most likely installs user programs with it,
 * on NixOS or beside another distribution (for example Arch with Nix).
 */
export function defaultInstallMethod(status: LinuxSetupStatus): InstallMethod {
  if (status.hasHomeManager) return 'homeManager';
  return status.distro;
}

/** The package manager command that installs rclone; null for Nix and unknown distributions. */
export function installCommand(method: InstallMethod): string | null {
  switch (method) {
    case 'arch':
      return 'sudo pacman -S --needed rclone';
    case 'ubuntu':
      return 'sudo apt install rclone';
    case 'fedora':
      return 'sudo dnf install rclone';
    default:
      return null;
  }
}

/** The command that applies the Nix module. */
export function nixApplyCommand(method: InstallMethod): string | null {
  if (method === 'nixos') return 'sudo nixos-rebuild switch';
  if (method === 'homeManager') return 'home-manager switch';
  return null;
}

const SHELL_SAFE = /^[A-Za-z0-9._\-/:@%+=~]+$/;

/** `value` as one shell word, quoted only when it needs to be; works in bash, zsh and fish. */
export function shellWord(value: string): string {
  if (SHELL_SAFE.test(value)) return value;
  return `'${value.replaceAll("'", `'"'"'`)}'`;
}

/** Placeholders shown until the client ID and secret are pasted. */
export const CLIENT_ID_PLACEHOLDER = 'YOUR_CLIENT_ID';
export const CLIENT_SECRET_PLACEHOLDER = 'YOUR_CLIENT_SECRET';

/**
 * Create the read-only rclone remote with the user's own Google client. rclone opens the browser
 * to sign in, since its default answer to "use a web browser" is yes.
 */
export function connectCommand(remote: string, clientId: string, clientSecret: string): string {
  const id = clientId.trim() || CLIENT_ID_PLACEHOLDER;
  const secret = clientSecret.trim() || CLIENT_SECRET_PLACEHOLDER;
  return `rclone config create ${shellWord(remote)} drive client_id ${shellWord(id)} client_secret ${shellWord(secret)} scope drive.readonly`;
}

/** Sign in again, for example when the browser did not open. */
export function reconnectCommand(remote: string): string {
  return `rclone config reconnect ${shellWord(`${remote}:`)}`;
}

/** List the StarNote folder on Drive: proves the remote works and the folder is there. */
export function checkCommand(status: LinuxSetupStatus): string {
  return `rclone lsd ${shellWord(`${status.rcloneRemote}:${status.driveFolder}`)}`;
}

/** The first copy, with progress; the timer repeats it without. */
export function firstCopyCommand(status: LinuxSetupStatus): string {
  const source = shellWord(`${status.rcloneRemote}:${status.driveFolder}`);
  return `rclone copy ${source} ${shellWord(status.copyFolder)} --fast-list --progress`;
}

export function enableTimerCommands(status: LinuxSetupStatus): string[] {
  return [
    'systemctl --user daemon-reload',
    `systemctl --user enable --now ${status.copyUnit}.timer`,
  ];
}

export function timerCheckCommands(status: LinuxSetupStatus): string[] {
  return [
    `systemctl --user list-timers ${status.copyUnit}.timer`,
    `journalctl --user -u ${status.copyUnit}.service -n 20`,
  ];
}

/** A crontab line for systems without systemd: the same copy as the timer, as often. */
export function cronLine(status: LinuxSetupStatus): string {
  const rclone = status.rclonePath ?? 'rclone';
  const source = shellWord(`${status.rcloneRemote}:${status.driveFolder}`);
  return `*/${status.copyIntervalMinutes} * * * * ${shellWord(rclone)} copy ${source} ${shellWord(status.copyFolder)} --fast-list`;
}
