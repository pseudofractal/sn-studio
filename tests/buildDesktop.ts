/**
 * Compiles the main process (`desktop/*.cts`) before the tests, so `tests/desktop*.test.ts` load
 * what `npm run desktop` would run. Vite does not transform `.cts` files itself.
 */
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';

export default function setup(): void {
  const require = createRequire(import.meta.url);
  const tsc = require.resolve('typescript/bin/tsc');
  execFileSync(process.execPath, [tsc, '-p', 'desktop'], { stdio: 'inherit' });
}
