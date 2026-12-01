/**
 * Writes stills of the game for a visual review.
 *
 *   npm run look -- [options]
 *
 * It builds the game, serves it with `vite preview` and opens it in Chromium. In lab mode it plays
 * `replays/full-run.json` up to fixed ticks and saves what the screen shows: each zone, the hidden niche,
 * the checkpoint, the boss intro and fight, and a frame for each background easter egg (full frame and a
 * close-up). The title and the ending are the game's own screens. Every still is written at 1920x1080
 * and at 3840x2160 (the same window at a device scale factor of 2), in both pixel grids, into
 * `build/look/` (git-ignored) as `<name>-<grid>-<size>.png`, for example `bridge-320-1080p.png`.
 *
 * Options (all `--name=value`):
 *   --out=build/look     the output folder.
 *   --grids=320,640      pixel grids.
 *   --sizes=1080p,4k     image sizes.
 *   --only=bridge,title  only the stills with these names.
 *   --quality=high       the render quality, pinned.
 *   --headed             show the browser window.
 *   --no-build           reuse `dist/`.
 *   --port=4182          the preview server's port.
 *
 * On a machine where the browsers are not in Playwright's default folder, set `PLAYWRIGHT_BROWSERS_PATH`.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { build, preview } from 'vite';
import { parseLevel } from '../src/sim/level';
import { MARCH_LOOP } from '../src/render/eggs';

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

const SIZES = { '1080p': 1, '4k': 2 } as const;
type SizeName = keyof typeof SIZES;
const WINDOW = { width: 1920, height: 1080 };
/** CSS px per world px: the view always shows 320 x 180 world px in the 1920 x 1080 window. */
const CSS_PER_WORLD = WINDOW.width / 320;

const grids = opt('grids', '320,640').split(',').map(Number);
for (const g of grids) if (g !== 320 && g !== 640) fail(`Unknown grid "${g}" (320, 640)`);
const sizes = opt('sizes', '1080p,4k').split(',') as SizeName[];
for (const s of sizes) if (!(s in SIZES)) fail(`Unknown size "${s}" (1080p, 4k)`);
const only = args.has('only') ? opt('only', '').split(',') : null;
const quality = opt('quality', 'high');
const port = Number(opt('port', '4182'));
const outDir = new URL(opt('out', 'build/look').replace(/\/?$/, '/'), root);

/** A rectangle in world px of the 320 x 180 view, for a close-up. */
interface Clip {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A still of the replay: the world after `tick` ticks, optionally with the camera moved to `cam` (world px). */
interface LabShot {
  kind: 'lab';
  name: string;
  tick: number;
  cam?: { x: number; y: number };
  clip?: Clip;
}
/** A still of one of the game's own screens (the address picks it). */
interface ScreenShot {
  kind: 'screen';
  name: string;
  query: string;
  /** The page's own loop ticks to wait for before the still. */
  wait: number;
}
type Shot = LabShot | ScreenShot;

const levelText = readFileSync(new URL('levels/level1.txt', root), 'utf8');
const level = parseLevel(levelText);
const niche = level.entities.find((e) => e.kind === 'R');
if (!niche) fail('level1 has no rubber chicken');
const nicheCam = {
  x: Math.max(0, niche.tx * 16 + 8 - 160),
  y: Math.min(level.h * 16 - 180, Math.max(0, niche.ty * 16 + 8 - 90)),
};
// Ticks of the golden replay: the zones start at 0, 1823, 4410, 4640, 6615 and 9017; the checkpoint is at 4503, the boss intro at 9051.
// The marchers' loop repeats every `MARCH_LOOP` ticks; 290 into a lap, six figures stand on the ridge, the first at the edge.
const MARCH_TICK = 3 * MARCH_LOOP + 290;
const MARCH_CAM = { x: 6500, y: 20 };

const SHOTS: Shot[] = [
  { kind: 'screen', name: 'title', query: '', wait: 30 },
  { kind: 'lab', name: 'gate', tick: 900 },
  { kind: 'lab', name: 'cloister', tick: 2600 },
  { kind: 'lab', name: 'niche', tick: 3300, cam: nicheCam },
  { kind: 'lab', name: 'shrine', tick: 4430 },
  { kind: 'lab', name: 'checkpoint', tick: 4520 },
  { kind: 'lab', name: 'cliff', tick: 5400 },
  { kind: 'lab', name: 'bridge', tick: 7300 },
  { kind: 'lab', name: 'boss-intro', tick: 9100 },
  { kind: 'lab', name: 'boss-fight', tick: 9800 },
  { kind: 'screen', name: 'ending', query: '&screen=ending&age=40', wait: 2 },
  { kind: 'screen', name: 'credits', query: '&screen=ending&age=420', wait: 2 },
  // Hero right under a torch on the bridge: his colours must stay cool silver in warm light.
  { kind: 'lab', name: 'bridge-torch', tick: 6720 },
  // The cuboctahedron hangs at the top left of the first zone's sky. The marchers walk the far ridge, which the
  // camera shows at x 6500 (a bridge view; the hero is elsewhere). Each egg has a full frame and a close-up.
  { kind: 'lab', name: 'egg-cuboctahedron', tick: 900 },
  { kind: 'lab', name: 'egg-cuboctahedron-close', tick: 900, clip: { x: 20, y: 0, w: 160, h: 90 } },
  { kind: 'lab', name: 'egg-marchers', tick: MARCH_TICK, cam: MARCH_CAM },
  { kind: 'lab', name: 'egg-marchers-close', tick: MARCH_TICK, cam: MARCH_CAM, clip: { x: 60, y: 40, w: 120, h: 68 } },
];
const wanted = only ? SHOTS.filter((s) => only.includes(s.name)) : SHOTS;
if (only && wanted.length === 0) fail(`No still is named ${only.join(', ')}`);

if (!args.has('no-build')) await build({ root: rootPath, logLevel: 'warn' });
const server = await preview({ root: rootPath, preview: { port, strictPort: true, open: false }, logLevel: 'warn' });
const browser = await chromium.launch({ headless: !args.has('headed') });
mkdirSync(outDir, { recursive: true });
const replayJson = readFileSync(new URL('replays/full-run.json', root), 'utf8');
let written = 0;
try {
  for (const grid of grids) {
    for (const size of sizes) {
      const context = await browser.newContext({ viewport: WINDOW, deviceScaleFactor: SIZES[size] });
      const page = await context.newPage();
      page.on('pageerror', (e) => console.error(String(e)));
      page.on('console', (m) => {
        if (m.type() === 'error') console.error(m.text());
      });
      let labReady = false;
      for (const shot of wanted) {
        const file = `${shot.name}-${grid}-${size}.png`;
        const path = fileURLToPath(new URL(file, outDir));
        if (shot.kind === 'screen') {
          await page.goto(`http://localhost:${port}/?debug&grid=${grid}${shot.query}`);
          await page.waitForFunction((w) => (window.__ui?.ticks ?? 0) >= w, shot.wait, { timeout: 240_000 });
          labReady = false;
        } else {
          if (!labReady) {
            await page.goto(`http://localhost:${port}/?lab&grid=${grid}&quality=${quality}`);
            await page.waitForFunction(() => window.lab !== undefined, undefined, { timeout: 60_000 });
            await page.evaluate((json) => window.lab!.loadReplay(json), replayJson);
            labReady = true;
          }
          await page.evaluate(
            ([tick, cam]) => {
              const lab = window.lab!;
              lab.playReplay(tick as number);
              if (cam) lab.renderAt((cam as { x: number }).x, (cam as { y: number }).y, 'all');
              else lab.render(1);
            },
            [shot.tick, shot.cam ?? null] as const,
          );
        }
        const clip = shot.kind === 'lab' && shot.clip
          ? { x: shot.clip.x * CSS_PER_WORLD, y: shot.clip.y * CSS_PER_WORLD, width: shot.clip.w * CSS_PER_WORLD, height: shot.clip.h * CSS_PER_WORLD }
          : undefined;
        await page.screenshot({ path, clip, timeout: 180_000 });
        written++;
        console.log(file);
      }
      await context.close();
    }
  }
} finally {
  await browser.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}
console.log(`${written} stills in ${fileURLToPath(outDir)}`);
