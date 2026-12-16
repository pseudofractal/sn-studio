#!/usr/bin/env node
/**
 * Copy platform installers in release/ to stable download names, next to the versioned files.
 *
 *   node scripts/release-assets.mjs
 *
 * The website links to these aliases from the latest stable or latest nightly release. Running on
 * a platform's runner copies the files that platform built; missing other-platform files are
 * skipped.
 */
import { chmodSync, copyFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const releaseDir = resolve(root, process.argv[2] ?? 'release');

const copies = [
  { alias: 'sn-studio-linux-x86_64.AppImage', match: /-linux-x86_64\.AppImage$/ },
  { alias: 'sn-studio-linux-x64.tar.gz', match: /-linux-x64\.tar\.gz$/ },
  { alias: 'sn-studio-windows-x64-setup.exe', match: /-windows-x64-setup\.exe$/ },
  { alias: 'sn-studio-windows-arm64-setup.exe', match: /-windows-arm64-setup\.exe$/ },
  { alias: 'sn-studio-macos-arm64.dmg', match: /-macos-arm64\.dmg$/ },
  { alias: 'sn-studio-macos-x64.dmg', match: /-macos-x64\.dmg$/ },
  { alias: 'install-desktop-entry.sh', match: /^install-desktop-entry\.sh$/ },
];

if (!existsSync(releaseDir)) {
  console.error(`No release folder at ${releaseDir}`);
  process.exit(1);
}

const files = readdirSync(releaseDir).filter((name) => {
  try {
    return statSync(join(releaseDir, name)).isFile();
  } catch {
    return false;
  }
});

const copied = [];
for (const { alias, match } of copies) {
  const source = files.find((name) => name !== alias && match.test(name));
  if (!source) continue;
  const destination = join(releaseDir, alias);
  copyFileSync(join(releaseDir, source), destination);
  chmodSync(destination, statSync(join(releaseDir, source)).mode);
  copied.push(`${source} -> ${alias}`);
}

if (copied.length === 0) {
  console.error('No platform installers found in release/.');
  process.exit(1);
}
console.log(copied.join('\n'));
