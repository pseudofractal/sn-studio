/** Install instructions copied from README.md, shown on /download for each platform. */
import type { AssetKey } from '../lib/releases';

export type InstallPlatformId = 'windows' | 'macos' | 'linux' | 'nix';

export interface InstallBlock {
  kind: 'p' | 'code';
  text: string;
  label?: string;
}

export interface InstallDownload {
  asset: AssetKey;
  label: string;
  arch?: 'x64' | 'arm64';
  note?: string;
}

export interface InstallPlatform {
  id: InstallPlatformId;
  label: string;
  summary: string;
  blocks: InstallBlock[];
  downloads: InstallDownload[];
}

export const INSTALL_PLATFORMS: readonly InstallPlatform[] = [
  {
    id: 'windows',
    label: 'Windows',
    summary: 'Installer for Windows 10 and 11, x64 or ARM64.',
    downloads: [
      { asset: 'windowsX64', label: 'Windows x64 installer', arch: 'x64' },
      { asset: 'windowsArm64', label: 'Windows ARM64 installer', arch: 'arm64' },
    ],
    blocks: [
      {
        kind: 'p',
        text: 'Run `sn-studio-<version>-windows-x64-setup.exe` (or `arm64` for ARM PCs). It installs for the current user, with no administrator rights. If SmartScreen stops it, choose **More info**, then **Run anyway**.',
      },
    ],
  },
  {
    id: 'macos',
    label: 'macOS',
    summary: 'Disk image for Apple silicon or Intel Macs.',
    downloads: [
      { asset: 'macosArm64', label: 'macOS Apple silicon DMG', arch: 'arm64' },
      { asset: 'macosX64', label: 'macOS Intel DMG', arch: 'x64' },
    ],
    blocks: [
      {
        kind: 'p',
        text: 'Open `sn-studio-<version>-macos-arm64.dmg` (Apple silicon) or `-x64.dmg` (Intel) and drag SN Studio to Applications. The first time, right-click the app and choose **Open**, or allow it under **System Settings, Privacy & Security**.',
      },
    ],
  },
  {
    id: 'linux',
    label: 'Linux',
    summary: 'AppImage or tarball; includes the menu-entry installer script.',
    downloads: [
      { asset: 'linuxAppImage', label: 'Linux AppImage', note: 'Recommended' },
      { asset: 'linuxTar', label: 'Linux .tar.gz', note: 'Includes the menu-entry script' },
      { asset: 'linuxScript', label: 'install-desktop-entry.sh' },
    ],
    blocks: [
      {
        kind: 'p',
        text: 'Make `sn-studio-<version>-linux-x86_64.AppImage` executable and run it. To add it to the application menu and let it open `.note` files, run `./install-desktop-entry.sh path/to/the.AppImage` (the script is attached to each release). The `.tar.gz` build has the script inside: unpack it anywhere and run `./install-desktop-entry.sh`. `--uninstall` removes the menu entry. Both builds start Chromium with `--no-sandbox`, as electron-builder’s Linux builds do by default.',
      },
    ],
  },
  {
    id: 'nix',
    label: 'Nix',
    summary: 'Build and run from the flake, with Home Manager and NixOS modules.',
    downloads: [],
    blocks: [
      {
        kind: 'p',
        text: 'The flake builds SN Studio from source and runs it with nixpkgs’ Electron. `nix run github:pseudofractal/sn-studio` tries it. To install it with the menu entry, the icon and the `.note` file type, add the flake as an input and import a module:',
      },
      {
        kind: 'code',
        label: 'flake.nix',
        text: `# flake.nix
inputs.sn-studio.url = "github:pseudofractal/sn-studio";

# Home Manager (homeManagerModules.default) or NixOS (nixosModules.default)
imports = [ inputs.sn-studio.homeManagerModules.default ];
programs.sn-studio = {
  enable = true;
  sync.enable = true; # copy Drive's StarNote folder to ~/StarNote every 2 minutes
};`,
      },
      {
        kind: 'p',
        text: '`sync.enable` installs rclone and adds the systemd user timer from the Linux sync guide (below). The `starnote` rclone remote is still made once by hand, as the guide shows, because rclone rewrites its config whenever the Drive token is refreshed. The NixOS module starts the timer for every user who logs in, so the Home Manager module suits a computer where only some users sync. `overlays.default` adds `pkgs.sn-studio`. Set `NIXOS_OZONE_WL=1` to run it on Wayland.',
      },
      {
        kind: 'p',
        text: 'Installed builds offer to open `.note` files, without taking over StarNote’s own association. Opening a `.note` file while SN Studio is running adds it to the open window.',
      },
    ],
  },
];
