/**
 * Measures the frame times of the game in a real, headed Chromium and writes a report.
 *
 *   npm run measure -- [options]
 *
 * It builds the game, serves it with `vite preview` and, for each combination of canvas size and render
 * quality, opens the page in lab mode and plays a window of `replays/full-run.json` in real time
 * (`window.lab.realtime`: the normal fixed loop on `requestAnimationFrame`, the replay's inputs as the
 * keys). The ticks before the window, minus a warm-up that is drawn but not recorded, pass without
 * drawing. The quality is pinned to the requested one: the automatic step-down runs on the side and is
 * only reported. Each frame also calls `gl.finish` for the cost column (under ANGLE it does not wait for the GPU); the automatic choice decides on the intervals.
 * A combination that fails (the browser does not start, the frame loop stops, no result after three times real time plus 60 s) becomes a "Failed" line in the report and the others go on; the exit code is then 1.
 *
 * Options (all `--name=value`):
 *   --from=6380       first recorded tick. Default: just before the bridge storm (the bridge starts at tick 6394).
 *   --ticks=2700      ticks recorded (45 s). The boss arena locks at tick 8631, so the default window ends
 *                     about seven and a half seconds into the boss fight (the replay ends at tick 10012).
 *   --warmup=180      ticks drawn before `from` and not recorded (at least 180, 3 s).
 *   --full            the whole run: from 0, to its end, no warm-up.
 *   --sizes=1080p,4k  canvas sizes. `1080p`: a 1920x1080 window. `4k`: the same window at a device scale
 *                     factor of 2, a 3840x2160 canvas.
 *   --qualities=high,standard,low
 *   --gpu=default|high  `high` starts Chromium so that it prefers the dedicated GPU (see below).
 *   --replay=full-run   a replay of `replays/`.
 *   --query=nopost    more address switches, `&` separated (for example `nopost` or `norain`: which pass is heavy).
 *   --out=build/measure the report folder; it writes `report.json` and `report.md` there (git-ignored).
 *   --raw             keep every frame time in `report.json`.
 *   --no-build        reuse `dist/`.
 *   --no-finish       do not wait for the GPU after each frame.
 *   --port=4181       the preview server's port.
 *
 * The dedicated GPU. Chromium gets the integrated GPU from Windows unless told otherwise. `--gpu=high`
 * adds `--force_high_performance_gpu` and `--use-angle=d3d11`. The report names the renderer each run
 * really got (`WEBGL_debug_renderer_info`), so check it. When the flag does not select the dedicated GPU,
 * set the browser's graphics preference once: Windows Settings, System, Display, Graphics, add the
 * Chromium executable (Playwright's `chrome.exe`), Options, High performance.
 *
 * On a machine where the browsers are not in Playwright's default folder, set `PLAYWRIGHT_BROWSERS_PATH`.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium } from '@playwright/test';
import { build, preview } from 'vite';
import { QUALITIES, type Quality } from '../src/render/quality';
import type { RealtimeResult } from '../src/app/lab';

const BUDGET_MS = 16.7;
const SIZES = { '1080p': { w: 1920, h: 1080, scale: 1 }, '4k': { w: 1920, h: 1080, scale: 2 } } as const;
type SizeName = keyof typeof SIZES;

const root = new URL('../', import.meta.url);
const rootPath = fileURLToPath(root);

function fail(msg: string): never {
  console.error(msg);
  process.exit(2);
}
const args = new Map<string, string>();
for (const a of process.argv.slice(2)) {
  const m = /^--([a-z-]+)(?:=(.*))?$/.exec(a);
  if (!m) fail(`Unknown argument "${a}"`);
  args.set(m[1], m[2] ?? '');
}
const opt = (name: string, def: string): string => args.get(name) ?? def;
const num = (name: string, def: number): number => {
  const v = Number(opt(name, String(def)));
  if (!Number.isInteger(v) || v < 0) fail(`--${name} must be a whole number`);
  return v;
};
const full = args.has('full');
const from = full ? 0 : num('from', 6380);
const ticks = full ? Infinity : num('ticks', 2700);
const warmup = full ? 0 : num('warmup', 180);
if (!full && warmup < 180) fail('--warmup must be at least 180 ticks (3 s)');
const sizes = opt('sizes', '1080p,4k').split(',') as SizeName[];
for (const s of sizes) if (!(s in SIZES)) fail(`Unknown size "${s}" (1080p, 4k)`);
const qualities = opt('qualities', QUALITIES.join(',')).split(',') as Quality[];
for (const q of qualities) if (!QUALITIES.includes(q)) fail(`Unknown quality "${q}"`);
const gpuMode = opt('gpu', 'default');
if (gpuMode !== 'default' && gpuMode !== 'high') fail('--gpu must be default or high');
const replayName = opt('replay', 'full-run');
const outDir = new URL(opt('out', 'build/measure').replace(/\/?$/, '/'), root);
const port = num('port', 4181);
const query = opt('query', '');
const finish = !args.has('no-finish');

/** Nearest-rank percentile of a sorted list. */
function pct(sorted: number[], p: number): number {
  return sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)];
}
const round = (v: number): number => Math.round(v * 100) / 100;

interface Row {
  size: SizeName;
  quality: Quality;
  gpu: string;
  canvas: string;
  frames: number;
  p50: number;
  p95: number;
  p99: number;
  max: number;
  over: number;
  overPct: number;
  costP95: number;
  autoQuality: Quality;
  wouldStepDown: boolean;
}

function summarise(size: SizeName, r: RealtimeResult): Row {
  const f = [...r.frameMs].sort((a, b) => a - b);
  const c = [...r.costMs].sort((a, b) => a - b);
  const over = f.filter((v) => v > BUDGET_MS).length;
  return {
    size,
    quality: r.quality,
    gpu: r.gpu,
    canvas: `${r.canvas.w}x${r.canvas.h}`,
    frames: f.length,
    p50: round(pct(f, 0.5)),
    p95: round(pct(f, 0.95)),
    p99: round(pct(f, 0.99)),
    max: round(f[f.length - 1]),
    over,
    overPct: round((100 * over) / f.length),
    costP95: round(pct(c, 0.95)),
    autoQuality: r.autoQuality,
    wouldStepDown: r.autoQuality !== r.quality,
  };
}

function markdown(rows: Row[], errors: { size: SizeName; quality: Quality; error: string }[], meta: Record<string, unknown>): string {
  const lines = [
    '| Size | Canvas | Quality | GPU | Frames | p50 ms | p95 ms | p99 ms | max ms | Over 16.7 ms | Cost p95 ms | Auto step-down |',
    '| --- | --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |',
    ...rows.map(
      (r) =>
        `| ${r.size} | ${r.canvas} | ${r.quality} | ${r.gpu === 'unknown' ? 'unknown (not reported)' : r.gpu} | ${r.frames} | ${r.p50} | ${r.p95} | ${r.p99} | ${r.max} | ${r.over} (${r.overPct} %) | ${r.costP95} | ${r.wouldStepDown ? `to ${r.autoQuality}` : 'no'} |`,
    ),
  ];
  return [
    'Frame times by `requestAnimationFrame` delta. Cost p95 is the frame\'s CPU time plus the wait for the GPU, which the automatic quality choice sees.',
    '',
    `Run: ${JSON.stringify(meta)}`,
    '',
    ...lines,
    '',
    ...errors.map((e) => `Failed: ${e.size} ${e.quality}: ${e.error}`),
    ...(errors.length ? [''] : []),
  ].join('\n');
}

// Read the replay before the server starts, so a missing file cannot leave the port bound.
const replayJson = readFileSync(new URL(`replays/${replayName}.json`, root), 'utf8');
if (!args.has('no-build')) await build({ root: rootPath, logLevel: 'warn' });
const server = await preview({ root: rootPath, preview: { port, strictPort: true, open: false }, logLevel: 'warn' });

const launchArgs = gpuMode === 'high' ? ['--force_high_performance_gpu', '--use-angle=d3d11'] : [];
/** Closes a browser, giving up after 10 s (a hung browser must not keep the tool alive); the timer is cleared either way. */
const closeWithin = async (b: Browser | undefined): Promise<void> => {
  let t: NodeJS.Timeout | undefined;
  await Promise.race([b?.close().catch(() => undefined), new Promise((r) => (t = setTimeout(r, 10_000)))]);
  clearTimeout(t);
};
const rows: Row[] = [];
const errors: { size: SizeName; quality: Quality; error: string }[] = [];
const raw: Record<string, RealtimeResult> = {};
let browser: Browser | undefined;
let version = 'unknown';
/** Real time of the run plus a margin: past three times that, a frame loop has stopped (a lost context) and the combination fails. */
const timeoutMs = (full ? 600_000 : (ticks / 60) * 1000) * 3 + 60_000;
try {
  for (const size of sizes) {
    for (const quality of qualities) {
      const { w, h, scale } = SIZES[size];
      try {
        browser ??= await chromium.launch({ headless: false, args: launchArgs });
        version = browser.version();
        const context = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale });
        const page = await context.newPage();
        page.on('pageerror', (e) => console.error(String(e)));
        await page.goto(`http://localhost:${port}/?lab&quality=${quality}${query ? `&${query}` : ''}`);
        await page.waitForFunction(() => window.lab !== undefined, undefined, { timeout: 60_000 });
        let timer: NodeJS.Timeout | undefined;
        const watchdog = new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error(`no result after ${Math.round(timeoutMs / 1000)} s: the frame loop stopped`)), timeoutMs);
        });
        let result: RealtimeResult;
        try {
          result = await Promise.race([
            page.evaluate(
              ([json, o]) => {
                window.lab!.loadReplay(json);
                return window.lab!.realtime(o);
              },
              [replayJson, { from, to: from + ticks, warmup, finish }] as const,
            ),
            watchdog,
          ]);
        } finally {
          clearTimeout(timer);
        }
        const row = summarise(size, result);
        rows.push(row);
        raw[`${size}-${quality}`] = result;
        console.log(
          `${size} ${quality} ${row.gpu}: p50 ${row.p50}, p95 ${row.p95}, p99 ${row.p99}, over ${row.over}/${row.frames}, auto ${row.wouldStepDown ? row.autoQuality : 'stays'}`,
        );
        await context.close();
      } catch (e) {
        const error = e instanceof Error ? e.message : String(e);
        console.error(`${size} ${quality}: FAILED, ${error}`);
        errors.push({ size, quality, error });
        // The browser may hang or be gone: close it and start a new one for the next combination.
        const dead = browser;
        browser = undefined;
        await closeWithin(dead);
      }
    }
  }
} finally {
  await closeWithin(browser);
  await new Promise((resolve) => server.httpServer.close(resolve));
  const meta = { browser: `Chromium ${version}`, gpuMode, args: launchArgs, from, ticks: full ? 'all' : ticks, warmup, replay: replayName, query, finish };
  if (rows.length || errors.length) {
    mkdirSync(outDir, { recursive: true });
    writeFileSync(new URL('report.json', outDir), JSON.stringify({ meta, rows, errors, raw: args.has('raw') ? raw : undefined }, null, 2));
    writeFileSync(new URL('report.md', outDir), markdown(rows, errors, meta));
  }
  if (errors.length) process.exitCode = 1;
}
