#!/usr/bin/env node
/**
 * Decide whether a nightly release should be built and write its dated version and commit baseline
 * to GITHUB_OUTPUT.
 *
 * Manual workflow dispatch always builds. The scheduled run builds only when a previous nightly
 * exists, it is more than 7 days old, and the branch has commits since that nightly's tag. The
 * first nightly is therefore only made by a manual dispatch.
 */
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * The dated nightly semver for a UTC day, workflow run and rerun attempt.
 * @param {Date} now
 * @param {string} [run]
 * @param {string} [attempt]
 */
export function formatNightlyVersion(now, run = '1', attempt = '1') {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const day = String(now.getUTCDate()).padStart(2, '0');
  const attemptSuffix = attempt === '1' ? '' : `.${attempt}`;
  return `${year}.${month}${day}.0-nightly.${run}${attemptSuffix}`;
}

/**
 * Apply the nightly publication policy.
 *
 * `previous` and `lastStable` are GitHub release objects (or null); `commitCount` is the number of
 * commits since the previous nightly's tag; `readError` is set when releases could not be read.
 * @param {{
 *   now: Date,
 *   manual: boolean,
 *   previous: { tag_name?: string, published_at?: string } | null,
 *   lastStable: { tag_name?: string } | null,
 *   commitCount: number,
 *   readError?: string | null,
 * }} input
 * @returns {{ shouldBuild: boolean, previousTag: string, baseline: string, reason: string }}
 */
export function planNightly({ now, manual, previous, lastStable, commitCount, readError = null }) {
  let shouldBuild = false;
  let baseline = '';
  let previousTag = previous?.tag_name ?? '';
  let reason;

  if (manual) {
    shouldBuild = true;
    baseline = previousTag || lastStable?.tag_name || '';
    reason = readError
      ? `manual dispatch (could not read releases: ${readError})`
      : 'manual dispatch';
  } else if (readError) {
    reason = `could not read releases: ${readError}`;
  } else if (!previous) {
    reason = 'no previous nightly; the first nightly must be dispatched manually';
  } else {
    const age = now.getTime() - Date.parse(previous.published_at ?? '');
    baseline = previousTag;
    if (age <= WEEK_MS) {
      reason = `last nightly was ${Math.floor(age / (24 * 60 * 60 * 1000))} day(s) ago (needs more than 7)`;
    } else if (commitCount === 0) {
      reason = 'no new commits since the last nightly';
    } else {
      shouldBuild = true;
      reason = `${commitCount} new commit(s) since ${previousTag}`;
    }
  }
  return { shouldBuild, previousTag, baseline, reason };
}

async function main() {
  const repo = process.env.GITHUB_REPOSITORY ?? 'pseudofractal/sn-studio';
  const manual =
    process.env.GITHUB_EVENT_NAME === 'workflow_dispatch' || process.env.NIGHTLY_MANUAL === 'true';
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'sn-studio-nightly',
  };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

  function latestOf(releases, predicate) {
    return (
      releases
        .filter((release) => !release.draft && predicate(release))
        .sort((first, second) =>
          String(second.published_at ?? '').localeCompare(String(first.published_at ?? '')),
        )[0] ?? null
    );
  }

  function gitCount(range) {
    try {
      const output = execFileSync('git', ['rev-list', '--count', range], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      });
      return Number(output.trim()) || 0;
    } catch {
      return 0;
    }
  }

  const now = new Date();
  const version = formatNightlyVersion(
    now,
    process.env.GITHUB_RUN_NUMBER ?? '1',
    process.env.GITHUB_RUN_ATTEMPT ?? '1',
  );
  const tag = `v${version}`;
  let previous = null;
  let lastStable = null;
  let commitCount = 0;
  let readError = null;
  try {
    const response = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=100`, {
      headers,
    });
    if (!response.ok) throw new Error(`GitHub Releases returned ${response.status}`);
    const releases = await response.json();
    previous = latestOf(releases, (release) =>
      String(release.tag_name ?? '').includes('-nightly.'),
    );
    lastStable = latestOf(releases, (release) => !release.prerelease);
    if (previous) commitCount = gitCount(`${previous.tag_name}..HEAD`);
  } catch (error) {
    readError = error.message;
  }

  const plan = planNightly({ now, manual, previous, lastStable, commitCount, readError });
  const outputs = [
    `should_build=${plan.shouldBuild}`,
    `version=${version}`,
    `tag=${tag}`,
    `baseline=${plan.baseline}`,
    `previous=${plan.previousTag}`,
    `reason=${plan.reason}`,
  ];
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `${outputs.join('\n')}\n`);
  }
  console.log(outputs.join('\n'));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
