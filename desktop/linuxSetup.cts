/**
 * What the Linux sync setup guide needs to know about this computer, and the systemd timer it
 * can add.
 *
 * Google makes no Drive for desktop for Linux, and GNOME 50 dropped its Google Drive integration,
 * so the guide uses rclone: a read-only `rclone copy` of My Drive's StarNote folder into
 * `~/StarNote`, repeated by a systemd user timer. A copy, not `rclone mount`: files on a FUSE mount
 * that change on Drive raise no inotify events, so the app's watcher would never see new pages.
 *
 * Nothing here runs a program or reads rclone's config (it holds the Drive token). Detection only
 * reads `os-release`, the environment and whether files exist. `rcloneSync.cts` runs rclone when
 * the user asks for a notebook to be brought up to date.
 */
import { lstat, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { delimiter, join } from 'node:path';
import type { LinuxDistro, LinuxPackaging, LinuxSetupStatus } from '../src/lib/desktop/types';

/** The rclone remote the guide creates, kept apart from any remote the user already has. */
export const RCLONE_REMOTE = 'starnote';
/** The folder in My Drive that StarNote syncs to. */
export const DRIVE_FOLDER = 'StarNote';
/** The folder in the home folder that the copy fills. */
export const COPY_FOLDER_NAME = 'StarNote';
export const COPY_UNIT = 'sn-studio-starnote-copy';
/** How often the timer copies new changes from Drive. */
const COPY_INTERVAL_MINUTES = 2;
const COPY_INTERVAL = `${COPY_INTERVAL_MINUTES}min`;
/** Used when rclone is not found; where distribution packages install it. */
const DEFAULT_RCLONE_PATH = '/usr/bin/rclone';

/** `os-release` as key-value pairs, with quotes removed. */
export function parseOsRelease(text: string): Record<string, string> {
  const fields: Record<string, string> = {};
  for (const line of text.split('\n')) {
    const match = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
    if (!match) continue;
    fields[match[1]] = match[2].replace(/^(["'])(.*)\1$/, '$2');
  }
  return fields;
}

/**
 * The distribution family whose commands apply: by `ID` first, then each `ID_LIKE` in order, so
 * Linux Mint (`ubuntu debian`) and Manjaro (`arch`) get their parent's commands.
 */
export function distroFamily(osRelease: Record<string, string>): LinuxDistro {
  const ids = [osRelease.ID, ...(osRelease.ID_LIKE ?? '').split(/\s+/)].filter(Boolean);
  for (const id of ids) {
    if (id === 'nixos') return 'nixos';
    if (id === 'arch') return 'arch';
    if (id === 'ubuntu' || id === 'debian') return 'ubuntu';
    if (id === 'fedora') return 'fedora';
  }
  return 'other';
}

export function linuxPackaging(env: NodeJS.ProcessEnv, isInFlatpak: boolean): LinuxPackaging {
  if (isInFlatpak) return 'flatpak';
  if (env.APPIMAGE) return 'appimage';
  return 'other';
}

async function exists(path: string): Promise<boolean> {
  try {
    await lstat(path);
    return true;
  } catch {
    return false;
  }
}

async function isFile(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

async function readOptional(path: string): Promise<string | null> {
  try {
    return await readFile(path, 'utf8');
  } catch {
    return null;
  }
}

/**
 * Where rclone may be: the `PATH` entries, then the profiles Nix and the distributions use, since
 * a window started from the desktop often has a shorter `PATH` than a terminal. Paths inside
 * `/nix/store` are skipped: they disappear when Nix collects garbage, which would break the timer.
 */
export function rcloneCandidates(env: NodeJS.ProcessEnv, home: string): string[] {
  const pathFolders = (env.PATH ?? '').split(delimiter).filter(Boolean);
  const profileFolders = [
    join(home, '.nix-profile', 'bin'),
    join(home, '.local', 'state', 'nix', 'profile', 'bin'),
    ...(env.USER ? [join('/etc/profiles/per-user', env.USER, 'bin')] : []),
    '/run/current-system/sw/bin',
    '/nix/var/nix/profiles/default/bin',
    '/usr/local/bin',
    '/usr/bin',
  ];
  const folders = [...new Set([...pathFolders, ...profileFolders])];
  return folders
    .filter((folder) => !folder.startsWith('/nix/store/'))
    .map((folder) => join(folder, 'rclone'));
}

/** The first rclone in `rcloneCandidates`, or null. */
export async function findRclone(env: NodeJS.ProcessEnv, home: string): Promise<string | null> {
  for (const candidate of rcloneCandidates(env, home)) {
    if (await isFile(candidate)) return candidate;
  }
  return null;
}

const SERVICE_DESCRIPTION = 'Copy the StarNote folder from Google Drive for SN Studio';
const TIMER_DESCRIPTION = `Copy the StarNote folder from Google Drive every ${COPY_INTERVAL_MINUTES} minutes`;
/** First copy a minute after login, then every `COPY_INTERVAL` after the last one ran. */
const FIRST_COPY_DELAY = '1min';
/** rclone's arguments after the program; `%h` is the home folder in systemd units. */
const COPY_ARGUMENTS = `copy ${RCLONE_REMOTE}:${DRIVE_FOLDER} %h/${COPY_FOLDER_NAME} --fast-list`;

/** The systemd user units that copy StarNote from Drive every `COPY_INTERVAL`. */
export function copyUnits(rclonePath: string): { service: string; timer: string } {
  const service = `[Unit]
Description=${SERVICE_DESCRIPTION}

[Service]
Type=oneshot
ExecStart=${rclonePath} ${COPY_ARGUMENTS}
`;
  const timer = `[Unit]
Description=${TIMER_DESCRIPTION}

[Timer]
OnStartupSec=${FIRST_COPY_DELAY}
OnUnitActiveSec=${COPY_INTERVAL}

[Install]
WantedBy=timers.target
`;
  return { service, timer };
}

/**
 * The same timer, with rclone, as Nix: a home-manager module and a NixOS module. rclone's config
 * stays outside Nix, since rclone rewrites it whenever the Drive token is refreshed.
 */
export function nixSnippets(): { homeManager: string; nixos: string } {
  const execStart = `"\${pkgs.rclone}/bin/rclone ${COPY_ARGUMENTS}"`;
  const homeManager = `{ pkgs, ... }:
{
  home.packages = [ pkgs.rclone ];

  systemd.user.services.${COPY_UNIT} = {
    Unit.Description = "${SERVICE_DESCRIPTION}";
    Service = {
      Type = "oneshot";
      ExecStart = ${execStart};
    };
  };

  systemd.user.timers.${COPY_UNIT} = {
    Unit.Description = "${TIMER_DESCRIPTION}";
    Timer = {
      OnStartupSec = "${FIRST_COPY_DELAY}";
      OnUnitActiveSec = "${COPY_INTERVAL}";
    };
    Install.WantedBy = [ "timers.target" ];
  };
}
`;
  const nixos = `{ pkgs, ... }:
{
  environment.systemPackages = [ pkgs.rclone ];

  # A user timer runs for every user who logs in; it does nothing useful for a user without the
  # ${RCLONE_REMOTE} remote, and logs an error each time instead.
  systemd.user.services.${COPY_UNIT} = {
    description = "${SERVICE_DESCRIPTION}";
    serviceConfig = {
      Type = "oneshot";
      ExecStart = ${execStart};
    };
  };

  systemd.user.timers.${COPY_UNIT} = {
    description = "${TIMER_DESCRIPTION}";
    wantedBy = [ "timers.target" ];
    timerConfig = {
      OnStartupSec = "${FIRST_COPY_DELAY}";
      OnUnitActiveSec = "${COPY_INTERVAL}";
    };
  };
}
`;
  return { homeManager, nixos };
}

function userUnitFolder(env: NodeJS.ProcessEnv, home: string): string {
  return join(env.XDG_CONFIG_HOME || join(home, '.config'), 'systemd', 'user');
}

function unitPaths(folder: string): { service: string; timer: string } {
  return {
    service: join(folder, `${COPY_UNIT}.service`),
    timer: join(folder, `${COPY_UNIT}.timer`),
  };
}

/**
 * Whether the timer is set up: `enabled` when systemd links it from `timers.target.wants`, whether
 * by `systemctl --user enable`, home-manager or NixOS; `added` when its files are there but it is
 * not enabled; `different` when files of that name hold something else.
 */
async function copyTimerState(
  env: NodeJS.ProcessEnv,
  home: string,
  units: { service: string; timer: string },
): Promise<LinuxSetupStatus['copyTimer']> {
  const folder = userUnitFolder(env, home);
  const wantsFolders = [folder, '/etc/systemd/user'].map((base) =>
    join(base, 'timers.target.wants', `${COPY_UNIT}.timer`),
  );
  for (const link of wantsFolders) if (await exists(link)) return 'enabled';
  const paths = unitPaths(folder);
  const [service, timer] = await Promise.all([
    readOptional(paths.service),
    readOptional(paths.timer),
  ]);
  if (service === null && timer === null) return 'missing';
  return service === units.service && timer === units.timer ? 'added' : 'different';
}

/** Whether the app runs in a Flatpak sandbox, where it cannot start the host's programs. */
export async function isInFlatpakSandbox(env: NodeJS.ProcessEnv): Promise<boolean> {
  return Boolean(env.FLATPAK_ID) || (await exists('/.flatpak-info'));
}

/** Everything the Linux guide shows about this computer. */
export async function linuxSetupStatus(
  env: NodeJS.ProcessEnv,
  home: string,
): Promise<LinuxSetupStatus> {
  const isInFlatpak = await isInFlatpakSandbox(env);
  // In a Flatpak sandbox, /etc/os-release describes the runtime; the host's is under /run/host.
  const osReleasePaths = isInFlatpak
    ? ['/run/host/os-release']
    : ['/etc/os-release', '/usr/lib/os-release'];
  let osRelease: Record<string, string> = {};
  for (const path of osReleasePaths) {
    const text = await readOptional(path);
    if (text !== null) {
      osRelease = parseOsRelease(text);
      break;
    }
  }
  const rclonePath = isInFlatpak ? null : await findRclone(env, home);
  const units = copyUnits(rclonePath ?? DEFAULT_RCLONE_PATH);
  return {
    distro: distroFamily(osRelease),
    distroName: osRelease.PRETTY_NAME || osRelease.NAME || 'Linux',
    packaging: linuxPackaging(env, isInFlatpak),
    flatpakId: env.FLATPAK_ID ?? null,
    hasNix: await exists('/nix/store'),
    hasHomeManager:
      (await exists(join(home, '.config', 'home-manager'))) ||
      (await exists(join(home, '.local', 'state', 'home-manager'))),
    hasSystemd: await exists('/run/systemd/system'),
    rclonePath,
    rcloneRemote: RCLONE_REMOTE,
    driveFolder: DRIVE_FOLDER,
    copyFolder: join(home, COPY_FOLDER_NAME),
    copyIntervalMinutes: COPY_INTERVAL_MINUTES,
    copyUnit: COPY_UNIT,
    copyUnits: units,
    nixSnippets: nixSnippets(),
    copyTimer: await copyTimerState(env, home, units),
  };
}

/**
 * Write the timer's unit files to the user's systemd folder. Files already there are kept: the
 * same content is left alone, different content is an error, so nothing the user wrote is lost.
 */
export async function addCopyTimer(env: NodeJS.ProcessEnv, home: string): Promise<void> {
  const rclonePath = await findRclone(env, home);
  if (!rclonePath) throw new Error('rclone was not found. Install it first, then add the timer.');
  const units = copyUnits(rclonePath);
  const folder = userUnitFolder(env, home);
  const paths = unitPaths(folder);
  for (const kind of ['service', 'timer'] as const) {
    const current = await readOptional(paths[kind]);
    if (current !== null && current !== units[kind]) {
      throw new Error(`${paths[kind]} already exists with other content; it was left as it is.`);
    }
  }
  await mkdir(folder, { recursive: true });
  for (const kind of ['service', 'timer'] as const) {
    await writeFile(paths[kind], units[kind], { flag: 'w' });
  }
}
