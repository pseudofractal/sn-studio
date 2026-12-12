/**
 * Core CPU/pipeline benchmark suite for SN Studio.
 *
 * Run via `npm run bench` (bundles with rolldown into a temp file and runs on Node directly so
 * timings reflect production JS with zero transpiler overhead and support `node --cpu-prof`).
 */
import { writeFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { defaultSettings, type ViewSettings } from '../../src/lib/edit/settings';
import { planNoteEdits } from '../../src/lib/edit/noteEdits';
import { readUnpackedNote } from '../../src/lib/format/note';
import { unpackNote } from '../../src/lib/format/noteArchive';
import { verifyEditedNote, writeEditedNote } from '../../src/lib/format/noteWriter';
import { applyChangeSet, emptySyncNotebook, readSyncNote } from '../../src/lib/format/syncFolder';
import { objectGeometry, type ObjectGeometry } from '../../src/lib/geometry/objects';
import { scenesToPdf } from '../../src/lib/render/pdf';
import { buildScene, objectsNeedingGeometry, type PageScene } from '../../src/lib/render/scene';
import { buildBenchmarkFixture } from './fixture';

// Minimal text-measurement stub for Node so `scenesToPdf` can lay out text ops without DOM.
if (typeof globalThis.OffscreenCanvas === 'undefined') {
  class StubOffscreenCanvas {
    getContext() {
      return {
        font: '',
        measureText(text: string) {
          return { width: text.length * 60 };
        },
      };
    }
  }
  (globalThis as unknown as { OffscreenCanvas: typeof StubOffscreenCanvas }).OffscreenCanvas =
    StubOffscreenCanvas;
}

interface StageResult {
  name: string;
  runs: number;
  medianMs: number;
  minMs: number;
  maxMs: number;
  p95Ms: number;
  samplesMs: number[];
  work: string;
  errors: number;
}

function parseArg(flag: string): string | undefined {
  const index = process.argv.indexOf(flag);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function hasFlag(flag: string): boolean {
  return process.argv.includes(flag);
}

function stats(samples: number[]): {
  medianMs: number;
  minMs: number;
  maxMs: number;
  p95Ms: number;
} {
  const sorted = [...samples].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const medianMs = sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  const p95Index = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.95) - 1);
  return {
    medianMs,
    minMs: sorted[0],
    maxMs: sorted[sorted.length - 1],
    p95Ms: sorted[p95Index],
  };
}

async function measure(
  name: string,
  runs: number,
  warmup: number,
  fn: () => Promise<string> | string,
): Promise<StageResult> {
  let work = '';
  let errors = 0;
  for (let i = 0; i < warmup; i++) {
    work = await fn();
  }
  const samplesMs: number[] = [];
  for (let i = 0; i < runs; i++) {
    const start = performance.now();
    try {
      work = await fn();
    } catch (error) {
      errors++;
      console.error(`[${name}] error:`, error);
    }
    samplesMs.push(performance.now() - start);
  }
  return { name, runs, ...stats(samplesMs), samplesMs, work, errors };
}

async function main() {
  const writeFixturePath = parseArg('--write-fixture');
  const pages = Number(parseArg('--pages') ?? 12);
  const objectsPerPage = Number(parseArg('--objects') ?? 150);
  const fixture = buildBenchmarkFixture({ pages, objectsPerPage });

  if (writeFixturePath) {
    writeFileSync(writeFixturePath, fixture.noteBytes);
    console.log(
      JSON.stringify({
        path: writeFixturePath,
        bytes: fixture.noteBytes.byteLength,
        pages: fixture.pageCount,
        objects: fixture.objectCount,
        points: fixture.pointCount,
      }),
    );
    return;
  }

  const runs = Number(parseArg('--runs') ?? 7);
  const warmup = Number(parseArg('--warmup') ?? 2);
  const only = parseArg('--only');
  const asJson = hasFlag('--json');
  const want = (name: string) => !only || only.split(',').includes(name);

  // Pre-build shared inputs outside timed loops so each stage measures only its own work.
  const unpacked = unpackNote(fixture.noteBytes);
  const decoded = readUnpackedNote(unpacked);
  const defaultView = defaultSettings();
  const printView: ViewSettings = {
    ...defaultSettings(),
    color: {
      remap: { 'ink:#1e1e2e': '#cdd6f4', 'ink:#1e66f5': '#89b4fa', 'page:#ffffff': '#1e1e2e' },
      printMode: 'print',
    },
  };
  const emptyRemoved = new Set<string>();

  // Precompute pieces geometry for all pages once for scene.build benchmarks.
  const page0Objects = objectsNeedingGeometry(decoded.pages[0], defaultView, emptyRemoved);
  const allGeometry = new Map<string, ObjectGeometry>();
  for (const page of decoded.pages) {
    for (const obj of objectsNeedingGeometry(page, defaultView, emptyRemoved)) {
      allGeometry.set(obj.uuid, objectGeometry(obj, 1, 'pieces'));
    }
  }

  // Subset for union + PDF export so each iteration completes in reasonable time while still heavy.
  const unionObjects = page0Objects.slice(0, 60);
  const unionGeometry = new Map<string, ObjectGeometry>();
  for (const obj of unionObjects) {
    unionGeometry.set(obj.uuid, objectGeometry(obj, 1, 'union'));
  }
  const pdfScenes: PageScene[] = [];
  for (let p = 0; p < Math.min(4, decoded.pages.length); p++) {
    const geom = new Map<string, ObjectGeometry>();
    for (const obj of objectsNeedingGeometry(decoded.pages[p], defaultView, emptyRemoved).slice(
      0,
      40,
    )) {
      geom.set(obj.uuid, objectGeometry(obj, 1, 'union'));
    }
    pdfScenes.push(buildScene(decoded.pages[p], defaultView, emptyRemoved, geom));
  }

  const results: StageResult[] = [];

  if (want('note.unpack')) {
    results.push(
      await measure('note.unpack', runs, warmup, () => {
        const result = unpackNote(fixture.noteBytes);
        return `${result.files.size} files, ${result.objectLists.size} lists (${(fixture.noteBytes.byteLength / 1024).toFixed(0)} KB)`;
      }),
    );
  }

  if (want('note.decode')) {
    results.push(
      await measure('note.decode', runs, warmup, () => {
        const note = readUnpackedNote(unpacked);
        const objs = note.pages.reduce((s, p) => s + p.objects.length, 0);
        return `${note.pages.length} pages, ${objs} objects, ${fixture.pointCount} pts`;
      }),
    );
  }

  if (want('sync.replay')) {
    results.push(
      await measure('sync.replay', runs, warmup, () => {
        const notebook = emptySyncNotebook(decoded.uuid);
        let touched = 0;
        for (const cs of fixture.syncChangeSets) {
          touched += applyChangeSet(notebook, cs.id, cs.bytes).objects.size;
        }
        const note = readSyncNote(notebook, fixture.syncFiles, 'Synthetic Sync');
        return `${fixture.syncChangeSets.length} change sets, ${note.pages.length} pages, ${touched} objs`;
      }),
    );
  }

  if (want('geometry.pieces')) {
    results.push(
      await measure('geometry.pieces', runs, warmup, () => {
        let vertices = 0;
        let rings = 0;
        for (const obj of page0Objects) {
          const g = objectGeometry(obj, 1, 'pieces');
          vertices += g.stroke.coords.length / 2;
          rings += g.stroke.lengths.length;
        }
        return `${page0Objects.length} objs -> ${rings} rings, ${vertices} verts`;
      }),
    );
  }

  if (want('geometry.union')) {
    results.push(
      await measure('geometry.union', runs, warmup, () => {
        let vertices = 0;
        let rings = 0;
        for (const obj of unionObjects) {
          const g = objectGeometry(obj, 1, 'union');
          vertices += g.stroke.coords.length / 2;
          rings += g.stroke.lengths.length;
        }
        return `${unionObjects.length} objs -> ${rings} rings, ${vertices} verts`;
      }),
    );
  }

  if (want('scene.build.colour')) {
    results.push(
      await measure('scene.build.colour', runs, warmup, () => {
        let ops = 0;
        for (const page of decoded.pages) {
          ops += buildScene(page, defaultView, emptyRemoved, allGeometry).ops.length;
        }
        return `${decoded.pages.length} pages -> ${ops} ops`;
      }),
    );
  }

  if (want('scene.build.print')) {
    results.push(
      await measure('scene.build.print', runs, warmup, () => {
        let ops = 0;
        for (const page of decoded.pages) {
          ops += buildScene(page, printView, emptyRemoved, allGeometry).ops.length;
        }
        return `${decoded.pages.length} pages -> ${ops} ops`;
      }),
    );
  }

  if (want('note.writeAndVerify')) {
    const deleteUuids = new Set(decoded.pages[0].objects.slice(0, 10).map((o) => o.uuid));
    const recolorView: ViewSettings = {
      ...defaultSettings(),
      color: {
        remap: { 'ink:#1e1e2e': '#d20f39', 'ink:#1e66f5': '#89b4fa' },
        printMode: 'colour',
      },
    };
    const { plan, summary } = planNoteEdits(decoded, recolorView, deleteUuids, {
      deleteHidden: false,
    });
    results.push(
      await measure('note.writeAndVerify', runs, warmup, () => {
        const written = writeEditedNote(fixture.noteBytes, plan, 1_700_005_000_000);
        verifyEditedNote(decoded, written, plan);
        return `${(written.byteLength / 1024).toFixed(0)} KB verified (${summary.deleted} del, ${summary.recoloured} recolor)`;
      }),
    );
  }

  if (want('pdf.export')) {
    results.push(
      await measure('pdf.export', runs, warmup, async () => {
        const bytes = await scenesToPdf(
          pdfScenes.map((scene) => ({ scene, note: decoded, noteKey: 'bench' })),
          'Synthetic Benchmark',
        );
        return `${pdfScenes.length} pages -> ${(bytes.byteLength / 1024).toFixed(0)} KB PDF`;
      }),
    );
  }

  if (asJson) {
    console.log(JSON.stringify({ fixture: { pages, objectsPerPage }, results }, null, 2));
    return;
  }

  console.log(
    `\nSN Studio Pipeline Benchmark (${fixture.pageCount} pages, ${fixture.objectCount} objects, ${fixture.pointCount} points; ${runs} runs, ${warmup} warmup)\n`,
  );
  const pad = (s: string, n: number) => s.padEnd(n);
  const rpad = (s: string, n: number) => s.padStart(n);
  console.log(
    `${pad('Stage', 22)} ${rpad('Median', 10)} ${rpad('Min', 10)} ${rpad('Max', 10)} ${rpad('p95', 10)} ${rpad('Err', 4)}  Work`,
  );
  console.log('-'.repeat(110));
  for (const r of results) {
    console.log(
      `${pad(r.name, 22)} ${rpad(r.medianMs.toFixed(1) + ' ms', 10)} ${rpad(r.minMs.toFixed(1) + ' ms', 10)} ${rpad(r.maxMs.toFixed(1) + ' ms', 10)} ${rpad(r.p95Ms.toFixed(1) + ' ms', 10)} ${rpad(String(r.errors), 4)}  ${r.work}`,
    );
  }
  const totalErrors = results.reduce((sum, r) => sum + r.errors, 0);
  if (totalErrors > 0) process.exitCode = 1;
}

void main();
