/**
 * Real Electron end-to-end performance benchmark for SN Studio.
 *
 * Launches the built desktop app (`dist/` + `dist-desktop/main.cjs`) with a fresh scratch
 * `--user-data-dir` and connects over Chrome DevTools Protocol (`--remote-debugging-port=0`).
 * Never uses the Vite dev server. Measures:
 *   1. Cold start to Welcome ready (DOMContentLoaded, FCP, Welcome painted, RSS, JS heap)
 *   2. Idle Welcome overhead over 1.5s (Script/Layout/Style/Task durations, compositor wakeups)
 *   3. Open dense synthetic `.note` (spawn -> first non-blank page canvas painted)
 *   4. Continuous scroll (20 wheel steps: frame median/p95/max, >16.7ms/>33ms frames, pixel delta)
 *   5. Zoom + settle repaint (ctrl+wheel + wait for sharp settle)
 *   6. Theme restyle (switch theme & wait for canvas restyle)
 *   7. Eraser hover sweep (30 pointer moves across dense strokes)
 *   8. Process tree RSS & JS heap with dense notebook open
 *
 * Supports `--app <dir>` (to compare a baseline worktree against the working tree) and
 * `--profile-dir <dir>` (separate profiling run; never mix with timing runs).
 */
import { spawn, spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const defaultAppDir = resolve(here, '..', '..');

function parseArg(flag) {
  const index = process.argv.indexOf(flag);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function hasFlag(flag) {
  return process.argv.includes(flag);
}

function sleep(ms) {
  return new Promise((resolvePromise) => setTimeout(resolvePromise, ms));
}

function stats(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  const p95Index = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1);
  return {
    median,
    min: sorted[0],
    max: sorted[sorted.length - 1],
    p95: sorted[p95Index],
  };
}

/** Sum VmRSS and PSS (MB) across an Electron process and all its Linux descendants. */
function processTreeMemoryMb(rootPid) {
  if (process.platform !== 'linux') return { totalMb: 0, pssMb: 0, processCount: 0 };
  const children = new Map();
  for (const entry of readdirSync('/proc')) {
    if (!/^\d+$/.test(entry)) continue;
    try {
      const stat = readFileSync(`/proc/${entry}/stat`, 'utf8');
      const rparen = stat.lastIndexOf(')');
      if (rparen === -1) continue;
      const fields = stat.slice(rparen + 2).split(' ');
      const ppid = Number(fields[1]);
      const pid = Number(entry);
      if (!children.has(ppid)) children.set(ppid, []);
      children.get(ppid).push(pid);
    } catch {
      // Process exited while scanning.
    }
  }
  const visited = new Set();
  const queue = [rootPid];
  let totalKb = 0;
  let totalPssKb = 0;
  while (queue.length) {
    const pid = queue.shift();
    if (visited.has(pid)) continue;
    visited.add(pid);
    try {
      const status = readFileSync(`/proc/${pid}/status`, 'utf8');
      const match = /^VmRSS:\s+(\d+)\s+kB$/m.exec(status);
      if (match) totalKb += Number(match[1]);
      try {
        const smaps = readFileSync(`/proc/${pid}/smaps_rollup`, 'utf8');
        const pssMatch = /^Pss:\s+(\d+)\s+kB$/m.exec(smaps);
        if (pssMatch) totalPssKb += Number(pssMatch[1]);
      } catch {
        // smaps_rollup unavailable on some kernels.
      }
    } catch {
      // Process exited.
    }
    for (const child of children.get(pid) ?? []) queue.push(child);
  }
  return { totalMb: totalKb / 1024, pssMb: totalPssKb / 1024, processCount: visited.size };
}

class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
  }

  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolvePromise, reject) => {
      this.ws.addEventListener('open', resolvePromise, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id) {
        const entry = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (!entry) return;
        if (msg.error) entry.reject(new Error(`${msg.error.message} (${msg.error.code})`));
        else entry.resolve(msg.result);
      } else if (msg.method) {
        for (const fn of this.listeners.get(msg.method) ?? []) fn(msg.params);
      }
    });
  }

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolvePromise, reject) => {
      this.pending.set(id, { resolve: resolvePromise, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  async eval(expression) {
    const res = await this.send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (res.exceptionDetails) {
      throw new Error(
        res.exceptionDetails.exception?.description ?? res.exceptionDetails.text ?? 'Eval failed',
      );
    }
    return res.result?.value;
  }

  async metrics() {
    const { metrics } = await this.send('Performance.getMetrics');
    const out = {};
    for (const m of metrics) out[m.name] = m.value;
    return out;
  }

  close() {
    try {
      this.ws?.close();
    } catch {
      // Ignore close errors.
    }
  }
}

async function launchElectron(appDir, userDataDir, extraArgs = []) {
  const electronBin = join(appDir, 'node_modules', '.bin', 'electron');
  if (!existsSync(electronBin)) {
    throw new Error(`Electron binary not found at ${electronBin}`);
  }
  const spawnedAt = performance.now();
  const childEnv = { ...process.env, ELECTRON_ENABLE_LOGGING: '0' };
  delete childEnv.ELECTRON_RUN_AS_NODE;
  const child = spawn(
    electronBin,
    [appDir, '--remote-debugging-port=0', `--user-data-dir=${userDataDir}`, ...extraArgs],
    {
      cwd: appDir,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: childEnv,
    },
  );

  const debugPort = await new Promise((resolvePromise, reject) => {
    let stderrBuf = '';
    const timer = setTimeout(() => {
      reject(new Error(`Timed out waiting for Electron DevTools port.\nstderr:\n${stderrBuf}`));
    }, 20_000);
    child.stderr.on('data', (chunk) => {
      stderrBuf += chunk.toString();
      const match = /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//.exec(stderrBuf);
      if (match) {
        clearTimeout(timer);
        resolvePromise(Number(match[1]));
      }
    });
    child.once('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Electron exited early with code ${code}.\nstderr:\n${stderrBuf}`));
    });
  });

  // Poll /json/list until our app://studio/ page target appears.
  let pageTarget = null;
  const deadline = performance.now() + 20_000;
  while (performance.now() < deadline) {
    try {
      const list = await fetch(`http://127.0.0.1:${debugPort}/json/list`).then((r) => r.json());
      pageTarget = list.find(
        (t) => t.type === 'page' && t.webSocketDebuggerUrl && t.url.startsWith('app://'),
      );
      if (pageTarget) break;
    } catch {
      // Retry until HTTP endpoint responds.
    }
    await sleep(15);
  }
  if (!pageTarget) throw new Error('Timed out waiting for app:// page target');

  const cdp = new CdpClient(pageTarget.webSocketDebuggerUrl);
  await cdp.connect();
  const errors = [];
  cdp.on('Runtime.exceptionThrown', (params) => {
    errors.push(params.exceptionDetails?.exception?.description ?? params.exceptionDetails?.text);
  });
  cdp.on('Runtime.consoleAPICalled', (params) => {
    if (params.type === 'error') {
      errors.push(params.args.map((a) => a.value ?? a.description ?? '').join(' '));
    }
  });
  await Promise.all([
    cdp.send('Runtime.enable'),
    cdp.send('Performance.enable'),
    cdp.send('Page.enable'),
  ]);

  const shutdown = async () => {
    cdp.close();
    if (child.exitCode === null) {
      child.kill('SIGTERM');
      await Promise.race([
        new Promise((r) => child.once('exit', r)),
        sleep(3000).then(() => {
          if (child.exitCode === null) child.kill('SIGKILL');
        }),
      ]);
    }
  };

  return { child, cdp, spawnedAt, debugPort, errors, shutdown };
}

async function waitFor(fn, timeoutMs = 30_000, intervalMs = 20) {
  const deadline = performance.now() + timeoutMs;
  while (performance.now() < deadline) {
    const val = await fn();
    if (val) return val;
    await sleep(intervalMs);
  }
  throw new Error(`Timed out after ${timeoutMs}ms`);
}

async function runWelcomeTrial(appDir, profileDir, trialIndex) {
  const userDataDir = mkdtempSync(join(tmpdir(), 'sn-bench-welcome-'));
  const session = await launchElectron(appDir, userDataDir);
  try {
    const { cdp, spawnedAt, child, debugPort } = session;
    const readyInfo = await waitFor(async () => {
      return cdp.eval(`(() => {
        const sheet = document.querySelector('.start');
        if (!sheet) return null;
        const rect = sheet.getBoundingClientRect();
        if (rect.width < 100 || rect.height < 100) return null;
        const nav = performance.getEntriesByType('navigation')[0];
        const paints = performance.getEntriesByType('paint');
        const fcp = paints.find((p) => p.name === 'first-contentful-paint')?.startTime ?? null;
        if (fcp === null) return null;
        return {
          domContentLoadedMs: nav ? nav.domContentLoadedEventEnd : null,
          fcpMs: fcp,
          starSvgCount: document.querySelectorAll('.sky svg').length,
          twinkleCount: document.querySelectorAll('.sky .twinkle').length,
        };
      })()`);
    });
    const welcomeReadyMs = performance.now() - spawnedAt;

    // Count active worker targets spawned at cold start.
    const targets = await fetch(`http://127.0.0.1:${debugPort}/json/list`).then((r) => r.json());
    const workerCount = targets.filter((t) => t.type === 'worker').length;

    // Measure true idle Welcome overhead for 1.5s without running a rAF loop that wakes main thread.
    await sleep(300);
    if (profileDir) {
      await cdp.send('Profiler.enable');
      await cdp.send('Profiler.start');
    }
    const m0 = await cdp.metrics();
    await sleep(1500);
    const m1 = await cdp.metrics();
    if (profileDir) {
      const { profile } = await cdp.send('Profiler.stop');
      writeFileSync(
        join(profileDir, `welcome-idle-${trialIndex}.cpuprofile`),
        JSON.stringify(profile),
      );
    }

    const mem = processTreeMemoryMb(child.pid);
    return {
      welcomeReadyMs,
      domContentLoadedMs: readyInfo.domContentLoadedMs,
      fcpMs: readyInfo.fcpMs,
      workerCount,
      starSvgCount: readyInfo.starSvgCount,
      twinkleCount: readyInfo.twinkleCount,
      idleScriptMs: (m1.ScriptDuration - m0.ScriptDuration) * 1000,
      idleLayoutMs: (m1.LayoutDuration - m0.LayoutDuration) * 1000,
      idleRecalcStyleMs: (m1.RecalcStyleDuration - m0.RecalcStyleDuration) * 1000,
      idleTaskMs: (m1.TaskDuration - m0.TaskDuration) * 1000,
      rssMb: mem.totalMb,
      pssMb: mem.pssMb,
      processCount: mem.processCount,
      jsHeapMb: (m1.JSHeapUsedSize ?? 0) / (1024 * 1024),
      errors: session.errors.length,
      errorMessages: session.errors,
    };
  } finally {
    await session.shutdown();
    rmSync(userDataDir, { recursive: true, force: true });
  }
}

async function runNotebookTrial(appDir, fixturePath, profileDir, trialIndex) {
  const userDataDir = mkdtempSync(join(tmpdir(), 'sn-bench-note-'));
  const session = await launchElectron(appDir, userDataDir, [fixturePath]);
  try {
    const { cdp, spawnedAt, child, debugPort } = session;

    // Wait until the page canvas is rendered with non-white ink pixels and loading overlay is gone.
    const paintInfo = await waitFor(
      async () => {
        return cdp.eval(`(() => {
          const loading = document.querySelector('.fades-in-when-slow');
          if (loading) return null;
          const canvases = [...document.querySelectorAll('main canvas')];
          // Find the main PageView canvas (largest canvas in main).
          const mainCanvas = canvases.sort((a, b) => b.width * b.height - a.width * a.height)[0];
          if (!mainCanvas || mainCanvas.width < 300 || mainCanvas.height < 300) return null;
          const ctx = mainCanvas.getContext('2d');
          if (!ctx) return null;
          const w = mainCanvas.width;
          const h = mainCanvas.height;
          const sample = ctx.getImageData(
            Math.floor(w * 0.25),
            Math.floor(h * 0.15),
            Math.floor(w * 0.5),
            Math.floor(h * 0.5),
          ).data;
          let darkPixels = 0;
          let checksum = 0;
          for (let i = 0; i < sample.length; i += 16) {
            const r = sample[i];
            const g = sample[i + 1];
            const b = sample[i + 2];
            const a = sample[i + 3];
            checksum = (checksum * 31 + r + g + b) | 0;
            if (a > 200 && (r < 230 || g < 230 || b < 230)) darkPixels++;
          }
          if (darkPixels < 50) return null;
          const rect = mainCanvas.getBoundingClientRect();
          const pageButtons = document.querySelectorAll('aside ol li, nav ol li, ol[aria-label="Pages"] li').length;
          return {
            darkPixels,
            checksum,
            canvasWidth: mainCanvas.width,
            canvasHeight: mainCanvas.height,
            cx: Math.round(rect.left + rect.width / 2),
            cy: Math.round(rect.top + rect.height / 2),
            pageButtons,
          };
        })()`);
      },
      45_000,
      25,
    );
    const openToPaintMs = performance.now() - spawnedAt;

    // Wait a moment for initial tile prerender to settle before measuring interactive actions.
    await sleep(500);

    const targets = await fetch(`http://127.0.0.1:${debugPort}/json/list`).then((r) => r.json());
    const workerCount = targets.filter((t) => t.type === 'worker').length;

    // Helper to record rAF deltas while running an async action.
    async function recordFramesDuring(action) {
      await cdp.eval(`(() => {
        window.__benchFrames = [];
        window.__benchRecording = true;
        let last = performance.now();
        function loop(now) {
          if (!window.__benchRecording) return;
          window.__benchFrames.push(now - last);
          last = now;
          requestAnimationFrame(loop);
        }
        requestAnimationFrame(loop);
      })()`);
      const m0 = await cdp.metrics();
      const t0 = performance.now();
      await action();
      const elapsedMs = performance.now() - t0;
      const m1 = await cdp.metrics();
      const frames = await cdp.eval(`(() => {
        window.__benchRecording = false;
        return window.__benchFrames.slice(1);
      })()`);
      const frameStats = frames.length ? stats(frames) : { median: 0, min: 0, max: 0, p95: 0 };
      return {
        elapsedMs,
        frameCount: frames.length,
        frameMedianMs: frameStats.median,
        frameP95Ms: frameStats.p95,
        frameMaxMs: frameStats.max,
        framesOver16ms: frames.filter((f) => f > 18).length,
        framesOver33ms: frames.filter((f) => f > 34).length,
        scriptMs: (m1.ScriptDuration - m0.ScriptDuration) * 1000,
        taskMs: (m1.TaskDuration - m0.TaskDuration) * 1000,
      };
    }

    async function canvasChecksum() {
      return cdp.eval(`(() => {
        const canvases = [...document.querySelectorAll('main canvas')];
        const c = canvases.sort((a, b) => b.width * b.height - a.width * a.height)[0];
        const ctx = c.getContext('2d');
        const d = ctx.getImageData(
          Math.floor(c.width * 0.25),
          Math.floor(c.height * 0.15),
          Math.floor(c.width * 0.5),
          Math.floor(c.height * 0.5),
        ).data;
        let sum = 0;
        for (let i = 0; i < d.length; i += 32) sum = (sum * 31 + d[i] + d[i + 1] + d[i + 2]) | 0;
        return sum;
      })()`);
    }

    if (profileDir) {
      await cdp.send('Profiler.enable');
      await cdp.send('Profiler.start');
    }

    // 1. Continuous scroll (25 smooth wheel steps down through pages).
    const beforeScrollSum = await canvasChecksum();
    const scroll = await recordFramesDuring(async () => {
      for (let step = 0; step < 25; step++) {
        await cdp.send('Input.dispatchMouseEvent', {
          type: 'mouseWheel',
          x: paintInfo.cx,
          y: paintInfo.cy,
          deltaX: 0,
          deltaY: 180,
        });
        await sleep(24);
      }
      await sleep(250);
    });
    const afterScrollSum = await canvasChecksum();
    const scrollMoved = afterScrollSum !== beforeScrollSum;

    // 2. Zoom in and settle repaint.
    const beforeZoomSum = afterScrollSum;
    const zoom = await recordFramesDuring(async () => {
      for (let step = 0; step < 6; step++) {
        await cdp.send('Input.dispatchMouseEvent', {
          type: 'mouseWheel',
          x: paintInfo.cx,
          y: paintInfo.cy,
          deltaX: 0,
          deltaY: -120,
          modifiers: 2, // Ctrl
        });
        await sleep(30);
      }
      await sleep(350);
    });
    const afterZoomSum = await canvasChecksum();
    const zoomChanged = afterZoomSum !== beforeZoomSum;

    // 3. Theme restyle (click "Apply" in the Colours panel to apply the selected dark theme).
    // The studio panels start closed; open them (on Colours) first.
    await cdp.eval(`(() => {
      if (document.querySelector('button[aria-label="Swap light and dark of every colour"]')) return;
      document.querySelector('button[aria-label="Studio panels"]')?.click();
    })()`);
    await sleep(350);
    const beforeRestyleSum = afterZoomSum;
    const restyleStart = performance.now();
    const restyleClicked = await cdp.eval(`(() => {
      const buttons = [...document.querySelectorAll('button')];
      const applyBtn = buttons.find((b) => b.textContent?.trim() === 'Apply');
      if (applyBtn) { applyBtn.click(); return 'Apply'; }
      const swapBtn = document.querySelector('button[aria-label="Swap light and dark of every colour"]');
      if (swapBtn) { swapBtn.click(); return 'Swap'; }
      return null;
    })()`);
    let restyleChanged = false;
    if (restyleClicked) {
      await waitFor(
        async () => {
          const sum = await canvasChecksum();
          if (sum !== beforeRestyleSum) {
            restyleChanged = true;
            return true;
          }
          return false;
        },
        10_000,
        16,
      );
    }
    const restyleMs = performance.now() - restyleStart;

    // 4. Eraser hover sweep (switch to eraser with 'e', sweep 30 points across the page).
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'e', text: 'e' });
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'e' });
    await sleep(50);
    const eraserSweep = await recordFramesDuring(async () => {
      for (let i = 0; i < 30; i++) {
        const px = Math.round(paintInfo.cx - 220 + ((i * 37) % 440));
        const py = Math.round(paintInfo.cy - 200 + Math.floor(i / 6) * 75);
        await cdp.send('Input.dispatchMouseEvent', {
          type: 'mouseMoved',
          x: px,
          y: py,
        });
        await sleep(16);
      }
      await sleep(100);
    });

    if (profileDir) {
      const { profile } = await cdp.send('Profiler.stop');
      writeFileSync(
        join(profileDir, `notebook-interact-${trialIndex}.cpuprofile`),
        JSON.stringify(profile),
      );
    }

    const mEnd = await cdp.metrics();
    const mem = processTreeMemoryMb(child.pid);

    return {
      openToPaintMs,
      pageCount: paintInfo.pageButtons,
      darkPixels: paintInfo.darkPixels,
      workerCount,
      scroll,
      scrollMoved,
      zoom,
      zoomChanged,
      restyleMs,
      restyleTheme: restyleClicked,
      restyleChanged,
      eraserSweep,
      rssMb: mem.totalMb,
      pssMb: mem.pssMb,
      processCount: mem.processCount,
      jsHeapMb: (mEnd.JSHeapUsedSize ?? 0) / (1024 * 1024),
      errors: session.errors.length,
      errorMessages: session.errors,
    };
  } finally {
    await session.shutdown();
    rmSync(userDataDir, { recursive: true, force: true });
  }
}

function summarizeNumbers(items, pick) {
  return stats(items.map(pick));
}

async function main() {
  const appDir = resolve(parseArg('--app') ?? defaultAppDir);
  const runs = Number(parseArg('--runs') ?? 5);
  const asJson = hasFlag('--json');
  const profileDir = parseArg('--profile-dir');
  if (profileDir) mkdirSync(profileDir, { recursive: true });

  // Verify production build exists.
  if (
    !existsSync(join(appDir, 'dist', 'index.html')) ||
    !existsSync(join(appDir, 'dist-desktop', 'main.cjs'))
  ) {
    throw new Error(
      `Production build missing in ${appDir}. Run "npm run build && npx tsc -p desktop" first.`,
    );
  }

  let fixturePath = parseArg('--fixture');
  let tempFixtureDir = null;
  if (!fixturePath) {
    tempFixtureDir = mkdtempSync(join(tmpdir(), 'sn-bench-fixture-'));
    fixturePath = join(tempFixtureDir, 'synthetic-benchmark.note');
    const gen = spawnSync(
      process.execPath,
      [join(here, 'run-pipeline.mjs'), '--write-fixture', fixturePath],
      { cwd: defaultAppDir, stdio: ['ignore', 'pipe', 'inherit'] },
    );
    if (gen.status !== 0) process.exit(gen.status ?? 1);
  }

  try {
    const welcomeTrials = [];
    const notebookTrials = [];
    for (let i = 0; i < runs; i++) {
      welcomeTrials.push(await runWelcomeTrial(appDir, profileDir, i));
      notebookTrials.push(await runNotebookTrial(appDir, fixturePath, profileDir, i));
    }

    const totalErrors =
      welcomeTrials.reduce((s, t) => s + t.errors, 0) +
      notebookTrials.reduce((s, t) => s + t.errors, 0);

    const summary = {
      appDir,
      runs,
      totalErrors,
      welcome: {
        welcomeReadyMs: summarizeNumbers(welcomeTrials, (t) => t.welcomeReadyMs),
        domContentLoadedMs: summarizeNumbers(welcomeTrials, (t) => t.domContentLoadedMs),
        fcpMs: summarizeNumbers(welcomeTrials, (t) => t.fcpMs),
        idleScriptMs: summarizeNumbers(welcomeTrials, (t) => t.idleScriptMs),
        idleLayoutMs: summarizeNumbers(welcomeTrials, (t) => t.idleLayoutMs),
        idleRecalcStyleMs: summarizeNumbers(welcomeTrials, (t) => t.idleRecalcStyleMs),
        idleTaskMs: summarizeNumbers(welcomeTrials, (t) => t.idleTaskMs),
        rssMb: summarizeNumbers(welcomeTrials, (t) => t.rssMb),
        pssMb: summarizeNumbers(welcomeTrials, (t) => t.pssMb),
        jsHeapMb: summarizeNumbers(welcomeTrials, (t) => t.jsHeapMb),
        workerCount: welcomeTrials[0].workerCount,
        starSvgCount: welcomeTrials[0].starSvgCount,
        twinkleCount: welcomeTrials[0].twinkleCount,
        processCount: welcomeTrials[0].processCount,
      },
      notebook: {
        openToPaintMs: summarizeNumbers(notebookTrials, (t) => t.openToPaintMs),
        scrollFrameP95Ms: summarizeNumbers(notebookTrials, (t) => t.scroll.frameP95Ms),
        scrollFrameMaxMs: summarizeNumbers(notebookTrials, (t) => t.scroll.frameMaxMs),
        scrollFramesOver16ms: summarizeNumbers(notebookTrials, (t) => t.scroll.framesOver16ms),
        scrollScriptMs: summarizeNumbers(notebookTrials, (t) => t.scroll.scriptMs),
        scrollTaskMs: summarizeNumbers(notebookTrials, (t) => t.scroll.taskMs),
        zoomFrameP95Ms: summarizeNumbers(notebookTrials, (t) => t.zoom.frameP95Ms),
        zoomFrameMaxMs: summarizeNumbers(notebookTrials, (t) => t.zoom.frameMaxMs),
        zoomTaskMs: summarizeNumbers(notebookTrials, (t) => t.zoom.taskMs),
        restyleMs: summarizeNumbers(notebookTrials, (t) => t.restyleMs),
        eraserFrameP95Ms: summarizeNumbers(notebookTrials, (t) => t.eraserSweep.frameP95Ms),
        eraserScriptMs: summarizeNumbers(notebookTrials, (t) => t.eraserSweep.scriptMs),
        eraserTaskMs: summarizeNumbers(notebookTrials, (t) => t.eraserSweep.taskMs),
        rssMb: summarizeNumbers(notebookTrials, (t) => t.rssMb),
        pssMb: summarizeNumbers(notebookTrials, (t) => t.pssMb),
        jsHeapMb: summarizeNumbers(notebookTrials, (t) => t.jsHeapMb),
        workerCount: notebookTrials[0].workerCount,
        pageCount: notebookTrials[0].pageCount,
        scrollMovedAll: notebookTrials.every((t) => t.scrollMoved),
        zoomChangedAll: notebookTrials.every((t) => t.zoomChanged),
        restyleChangedAll: notebookTrials.every((t) => t.restyleChanged),
      },
      trials: { welcomeTrials, notebookTrials },
    };

    if (asJson) {
      console.log(JSON.stringify(summary, null, 2));
    } else {
      const fmt = (s, unit = 'ms') =>
        `${s.median.toFixed(1)} ${unit} (min ${s.min.toFixed(1)}, max ${s.max.toFixed(1)})`;
      console.log(`\nSN Studio Electron E2E Benchmark (${runs} runs, errors: ${totalErrors})`);
      console.log(`App: ${appDir}\n`);
      console.log('Welcome (cold start & 1.5s idle):');
      console.log(`  Ready to interactive:   ${fmt(summary.welcome.welcomeReadyMs)}`);
      console.log(`  DOMContentLoaded:       ${fmt(summary.welcome.domContentLoadedMs)}`);
      console.log(`  First Contentful Paint: ${fmt(summary.welcome.fcpMs)}`);
      console.log(
        `  Idle 1.5s Task / Script:${fmt(summary.welcome.idleTaskMs)} / ${fmt(summary.welcome.idleScriptMs)}`,
      );
      console.log(
        `  Idle 1.5s Layout/Style: ${fmt(summary.welcome.idleLayoutMs)} / ${fmt(summary.welcome.idleRecalcStyleMs)}`,
      );
      console.log(
        `  Workers / Stars / Mem:  ${summary.welcome.workerCount} workers, ${summary.welcome.starSvgCount} SVGs (${summary.welcome.twinkleCount} twinkle), PSS ${fmt(summary.welcome.pssMb, 'MB')}, RSS ${fmt(summary.welcome.rssMb, 'MB')}, heap ${fmt(summary.welcome.jsHeapMb, 'MB')}`,
      );
      console.log('\nDense Notebook (12 pages, 1800 objects):');
      console.log(
        `  Launch -> 1st paint:    ${fmt(summary.notebook.openToPaintMs)} (${summary.notebook.pageCount} pages, ${summary.notebook.workerCount} workers)`,
      );
      console.log(
        `  Scroll frame p95 / max: ${fmt(summary.notebook.scrollFrameP95Ms)} / ${fmt(summary.notebook.scrollFrameMaxMs)} (moved=${summary.notebook.scrollMovedAll})`,
      );
      console.log(
        `  Scroll Task / Script:   ${fmt(summary.notebook.scrollTaskMs)} / ${fmt(summary.notebook.scrollScriptMs)}`,
      );
      console.log(
        `  Zoom frame p95 / max:   ${fmt(summary.notebook.zoomFrameP95Ms)} / ${fmt(summary.notebook.zoomFrameMaxMs)} (changed=${summary.notebook.zoomChangedAll})`,
      );
      console.log(
        `  Theme restyle:          ${fmt(summary.notebook.restyleMs)} (changed=${summary.notebook.restyleChangedAll})`,
      );
      console.log(
        `  Eraser sweep p95 / scr: ${fmt(summary.notebook.eraserFrameP95Ms)} / ${fmt(summary.notebook.eraserScriptMs)}`,
      );
      console.log(
        `  PSS / RSS / JS Heap:    ${fmt(summary.notebook.pssMb, 'MB')} / ${fmt(summary.notebook.rssMb, 'MB')} / ${fmt(summary.notebook.jsHeapMb, 'MB')}`,
      );
    }

    if (totalErrors > 0) {
      console.error('Errors recorded during benchmark runs!');
      process.exitCode = 1;
    }
  } finally {
    if (tempFixtureDir) rmSync(tempFixtureDir, { recursive: true, force: true });
  }
}

void main();
