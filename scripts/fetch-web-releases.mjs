#!/usr/bin/env node
/**
 * Build the website's release list from GitHub Releases for the /download and changelog pages.
 *
 *   GITHUB_TOKEN=... node scripts/fetch-web-releases.mjs
 *
 * Stable releases and dated nightly prereleases are kept in the generated file. The GitHub token
 * is optional for a public repository but raises the API rate limit; the token is never sent to
 * the page. If the API cannot be reached, the existing generated file is left untouched.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = process.env.SN_STUDIO_REPO ?? 'pseudofractal/sn-studio';
const OUTPUT = join(
  fileURLToPath(new URL('..', import.meta.url)),
  'web',
  'generated',
  'releases.json',
);
const MAX_RELEASES = 100;

export function parseCommits(body) {
  if (!body) return [];
  const commits = [];
  for (const line of body.split(/\r?\n/)) {
    const match = /^-\s+(.*?)(?:\s+\((https?:\/\/[^)]+)\))?\s*$/.exec(line.trim());
    if (!match) continue;
    commits.push({ text: match[1], url: match[2] ?? null });
  }
  return commits;
}

async function fetchReleases() {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'sn-studio-website-build',
  };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const response = await fetch(
    `https://api.github.com/repos/${REPO}/releases?per_page=${MAX_RELEASES}`,
    { headers },
  );
  if (!response.ok) {
    throw new Error(`GitHub Releases returned ${response.status}`);
  }
  return response.json();
}

export function toRelease(release) {
  const channel = release.prerelease ? 'nightly' : 'stable';
  return {
    channel,
    tag: release.tag_name,
    version: String(release.tag_name).replace(/^v/, ''),
    publishedAt: release.published_at ?? release.created_at ?? '',
    htmlUrl: release.html_url,
    body: release.body ?? '',
    assets: (release.assets ?? []).map((asset) => ({
      name: asset.name,
      url: asset.browser_download_url,
      size: asset.size,
    })),
    commits: channel === 'nightly' ? parseCommits(release.body ?? '') : [],
  };
}

async function main() {
  try {
    const releases = (await fetchReleases())
      .filter((release) => !release.draft)
      .map(toRelease)
      .sort((first, second) => second.publishedAt.localeCompare(first.publishedAt));
    writeFileSync(OUTPUT, `${JSON.stringify({ releases }, null, 2)}\n`);
    console.log(`Wrote ${releases.length} release(s) to web/generated/releases.json`);
  } catch (error) {
    let existing = '{"releases":[]}';
    try {
      existing = readFileSync(OUTPUT, 'utf8');
    } catch {
      // Keep the empty fallback.
    }
    writeFileSync(OUTPUT, existing.endsWith('\n') ? existing : `${existing}\n`);
    console.warn(`Could not fetch releases (${error.message}); kept the existing release list.`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
