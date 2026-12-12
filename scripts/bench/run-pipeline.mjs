/**
 * Bundles `scripts/bench/pipeline.ts` with rolldown into a temp file and executes it directly on
 * Node. Supports `--cpu-prof` (passed to Node) for separate profiling runs and forwards all other
 * flags to `pipeline.ts`.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..', '..');
const args = process.argv.slice(2);

const nodeArgs = [];
const scriptArgs = [];
for (let i = 0; i < args.length; i++) {
  const arg = args[i];
  if (arg === '--cpu-prof' || arg.startsWith('--cpu-prof-')) {
    nodeArgs.push(arg);
    if ((arg === '--cpu-prof-dir' || arg === '--cpu-prof-name') && args[i + 1]) {
      nodeArgs.push(args[++i]);
    }
  } else {
    scriptArgs.push(arg);
  }
}

const tempDir = mkdtempSync(join(tmpdir(), 'sn-bench-'));
const outFile = join(tempDir, 'pipeline.mjs');

try {
  const rolldown = join(repoRoot, 'node_modules', '.bin', 'rolldown');
  const build = spawnSync(
    rolldown,
    [
      join(here, 'pipeline.ts'),
      '--format',
      'esm',
      '--platform',
      'node',
      '--external',
      'pdfjs-dist/build/pdf.worker.min.mjs?url',
      '--dir',
      tempDir,
      '--entry-file-names',
      'pipeline.mjs',
    ],
    { cwd: repoRoot, stdio: ['ignore', 'ignore', 'inherit'] },
  );
  if (build.status !== 0) process.exit(build.status ?? 1);

  const run = spawnSync(process.execPath, [...nodeArgs, outFile, ...scriptArgs], {
    cwd: repoRoot,
    stdio: 'inherit',
  });
  process.exit(run.status ?? 1);
} finally {
  rmSync(tempDir, { recursive: true, force: true });
}
