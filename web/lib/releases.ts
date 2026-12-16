/** Release metadata generated into `web/generated/releases.json` before a website build. */
import generated from '../generated/releases.json';

export type ReleaseChannel = 'stable' | 'nightly';

export interface ReleaseAsset {
  name: string;
  url: string;
  size: number;
}

export interface ReleaseCommit {
  text: string;
  url: string | null;
}

export interface ReleaseInfo {
  channel: ReleaseChannel;
  tag: string;
  version: string;
  publishedAt: string;
  htmlUrl: string;
  body: string;
  assets: ReleaseAsset[];
  commits: ReleaseCommit[];
}

export interface ReleasesFile {
  releases: ReleaseInfo[];
}

const releaseData = generated as ReleasesFile;

export const RELEASES_PAGE = 'https://github.com/pseudofractal/sn-studio/releases';

export function releases(): readonly ReleaseInfo[] {
  return Array.isArray(releaseData.releases) ? releaseData.releases : [];
}

export function releasesFor(channel: ReleaseChannel): ReleaseInfo[] {
  return releases()
    .filter((release) => release.channel === channel)
    .sort((first, second) => second.publishedAt.localeCompare(first.publishedAt));
}

export function latestRelease(channel: ReleaseChannel): ReleaseInfo | null {
  return releasesFor(channel)[0] ?? null;
}

export type AssetKey =
  | 'linuxAppImage'
  | 'linuxTar'
  | 'linuxScript'
  | 'windowsX64'
  | 'windowsArm64'
  | 'macosArm64'
  | 'macosX64';

const ASSET_ALIASES: Record<AssetKey, { aliases: string[]; suffixes: string[] }> = {
  linuxAppImage: {
    aliases: ['sn-studio-linux-x86_64.AppImage'],
    suffixes: ['-linux-x86_64.AppImage', '.AppImage'],
  },
  linuxTar: {
    aliases: ['sn-studio-linux-x64.tar.gz'],
    suffixes: ['-linux-x64.tar.gz', '.tar.gz'],
  },
  linuxScript: {
    aliases: ['install-desktop-entry.sh'],
    suffixes: ['install-desktop-entry.sh'],
  },
  windowsX64: {
    aliases: ['sn-studio-windows-x64-setup.exe'],
    suffixes: ['-windows-x64-setup.exe'],
  },
  windowsArm64: {
    aliases: ['sn-studio-windows-arm64-setup.exe'],
    suffixes: ['-windows-arm64-setup.exe'],
  },
  macosArm64: {
    aliases: ['sn-studio-macos-arm64.dmg'],
    suffixes: ['-macos-arm64.dmg'],
  },
  macosX64: {
    aliases: ['sn-studio-macos-x64.dmg'],
    suffixes: ['-macos-x64.dmg'],
  },
};

/** Find an installer by its stable alias, or by the end of a versioned file name. */
export function findAsset(release: ReleaseInfo | null, key: AssetKey): ReleaseAsset | null {
  if (!release) return null;
  const match = ASSET_ALIASES[key];
  for (const alias of match.aliases) {
    const exact = release.assets.find((asset) => asset.name === alias);
    if (exact) return exact;
  }
  for (const suffix of match.suffixes) {
    const found = release.assets.find((asset) => asset.name.endsWith(suffix));
    if (found) return found;
  }
  return null;
}

/** A readable date and release label for a dated version such as 2026.1216.0-nightly.1. */
export function releaseDateLabel(release: ReleaseInfo): string {
  const match = /^(\d{4})\.(\d{2})(\d{2})\.(\d+)(?:-(.+))?$/.exec(release.version);
  if (!match) return release.version;
  const [, year, month, day, revision, suffix] = match;
  const date = `${year}-${month}-${day}`;
  const suffixLabel = suffix ? ` · ${suffix}` : revision !== '0' ? ` · r${revision}` : '';
  return `${date}${suffixLabel}`;
}
