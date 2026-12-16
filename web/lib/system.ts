/** Which desktop system a visitor is on, for preselecting the right download. */
export type DownloadPlatform = 'windows' | 'macos' | 'linux' | 'nix';
export type DownloadArch = 'x64' | 'arm64';

export interface DetectedSystem {
  platform: DownloadPlatform;
  arch: DownloadArch;
  /** True for phones, tablets, Chrome OS or anything that looks non-desktop. */
  isOther: boolean;
  /** Human-readable platform name for the notice. */
  label: string;
}

interface UserAgentData {
  platform?: string;
  getHighEntropyValues?: (hints: string[]) => Promise<{
    architecture?: string;
    bitness?: string;
    platform?: string;
  }>;
}

function userAgentData(): UserAgentData | undefined {
  return (navigator as Navigator & { userAgentData?: UserAgentData }).userAgentData;
}

function platformName(value: string): string {
  return value.toLowerCase();
}

function inferPlatform(): { platform: DownloadPlatform; isOther: boolean; label: string } {
  const uaData = userAgentData();
  const dataPlatform = uaData?.platform ?? '';
  const ua = navigator.userAgent;
  const source = dataPlatform || ua;
  const name = platformName(source);

  if (/android|iphone|ipad|ipod/.test(ua.toLowerCase())) {
    return { platform: 'linux', isOther: true, label: 'this device' };
  }
  if (name.includes('win')) return { platform: 'windows', isOther: false, label: 'Windows' };
  if (name.includes('mac') || /macintosh|mac os x/i.test(ua)) {
    return { platform: 'macos', isOther: false, label: 'macOS' };
  }
  if (name.includes('chrome os') || name.includes('cros')) {
    return { platform: 'linux', isOther: true, label: 'Chrome OS' };
  }
  if (name.includes('linux') || /linux/i.test(ua)) {
    return { platform: 'linux', isOther: false, label: 'Linux' };
  }
  return { platform: 'linux', isOther: true, label: 'this device' };
}

export async function detectSystem(): Promise<DetectedSystem> {
  const inferred = inferPlatform();
  let arch: DownloadArch = inferred.platform === 'macos' ? 'arm64' : 'x64';
  const uaData = userAgentData();
  if (!inferred.isOther && uaData?.getHighEntropyValues) {
    try {
      const values = await uaData.getHighEntropyValues(['architecture', 'bitness']);
      const architecture = (values.architecture ?? '').toLowerCase();
      const bitness = values.bitness ?? '';
      if (architecture === 'arm' || architecture.includes('arm64')) arch = 'arm64';
      else if (architecture === 'x86' && (bitness === '64' || bitness === '32')) arch = 'x64';
      if (inferred.platform === 'macos' && architecture === '') arch = 'arm64';
    } catch {
      // Keep the best guess from the platform.
    }
  }
  return { ...inferred, arch };
}
