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
 * The ticks come from the current `replays/full-run.json` (zone starts, checkpoint, boss intro, bridge strike, plus a
 * fixed offset per still). Before it opens a browser the script plays the replay
 * once in Node, with the game's own simulation, camera and lightning schedule, and checks every lab still against
 * what its name promises (the zone under the hero, a torch beside him, a strike just before, the boss whole in
 * view, six marchers on the ridge). A regenerated replay that moves a scene fails with a list of the stills to fix,
 * instead of writing a wrong picture. Each written still must also be more than a blank frame.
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
import { cameraFor, initialCamera } from '../src/app/camera';
import { createAtmosphere, updateAtmosphere } from '../src/render/atmosphere';
import { drainCoinAt, levelDecor, nodStateOf, splashAge } from '../src/render/decor';
import { MARCH_LOOP, MARCHERS, marchersAt, UMBRELLA_MARCHER } from '../src/render/eggs';
import { shrineCheckpointX, shrineThiefAt, stormGiantAt } from '../src/render/figures';
import { createEntityAnim, GOBLIN_ENTER, GOBLIN_WALK, updateEntityAnim } from '../src/render/entity-anim';
import { INITIAL_HERO_ANIM } from '../src/render/hero-anim';
import { stepNods } from '../src/render/world-draw';
import { atmosphereLightning } from '../src/render/atmosphere';
import { decodeInputs, runReplay, type Replay } from '../src/replay/replay';
import { parseLevel, zoneAt } from '../src/sim/level';
import { SUB } from '../src/sim/fixed';
import { step } from '../src/sim/world';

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

/** A still that compresses to less than this many bytes per pixel is taken for blank. */
const MIN_BYTES_PER_PIXEL = 0.03;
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

/** What the replay shows at a tick, worked out in Node with the game's own simulation, camera and lightning schedule. */
interface Scene {
  tick: number;
  /** The zone under the hero. */
  zone: string;
  hero: { x: number; y: number };
  /** The camera the still is drawn with (the shot's own, else the game's) and the view size, world px. */
  cam: { x: number; y: number };
  boss: { x0: number; x1: number; state: string } | null;
  /** Ticks since the latest lightning strike; null before the first. */
  sinceStrike: number | null;
  /** The lightning level (0 to 1) at the tick. */
  lightning: number;
  /** Horizontal distance from the hero to the nearest torch whose flame is in view; null when none is. */
  torchDistance: number | null;
}

/** A still of the replay: the world after `tick` ticks, optionally with the camera moved to `cam` (world px). */
interface LabShot {
  kind: 'lab';
  name: string;
  tick: number;
  cam?: { x: number; y: number };
  clip?: Clip;
  /** What the far figures have counted at this tick (the replay's hero does not stand still for minutes): ticks still, ticks rested by the shrine. */
  figures?: { still: number; resting: number };
  /** Ticks into the arrival flash (see `arrival.ts`); the still shows the flash and, in its first ticks, no hero. */
  arrival?: number;
  /**
   * What the still must show. The ticks are found in the current `replays/full-run.json`; when a regenerated
   * replay changes the scene, this fails loudly instead of writing a wrong picture. Returns what is wrong, or null.
   */
  expect: (s: Scene) => string | null;
}
/** A still of one of the game's own screens (the address picks it). */
interface ScreenShot {
  kind: 'screen';
  name: string;
  query: string;
  /** The page's own loop ticks to wait for before the still. */
  wait: number;
}
/** A still of a test room (`levels/<level>.txt`) with the camera at `cam` (world px), key and relics in hand. */
interface RoomShot {
  kind: 'room';
  name: string;
  level: string;
  cam: { x: number; y: number };
}
/**
 * A still of a place the replay never visits: the level, the hero put at `at` (feet, world px) with `weapon` in hand,
 * then `script` played (ticks and input bits), then drawn with the game's own camera.
 */
interface PlaceShot {
  kind: 'place';
  name: string;
  level: string;
  at: { x: number; y: number };
  weapon?: string;
  script: [number, number][];
}
type Shot = LabShot | ScreenShot | RoomShot | PlaceShot;

const levelText = readFileSync(new URL('levels/level1.txt', root), 'utf8');
const level = parseLevel(levelText);
// The rubber chicken of the niche is the left one of the two (the second lies above the arch of the bridge).
const niche = level.entities.filter((e) => e.kind === 'R').sort((a, b) => a.tx - b.tx)[0];
if (!niche) fail('level1 has no rubber chicken');
const nicheCam = {
  x: Math.max(0, niche.tx * 16 + 8 - 160),
  y: Math.min(level.h * 16 - 180, Math.max(0, niche.ty * 16 + 8 - 90)),
};
/**
 * Where the replay stands at the named moments. They are read from `replays/full-run.json` by playing it once in Node
 * (the game's own simulation, camera and lightning schedule), so a regenerated replay moves the stills with it.
 */
interface Marks {
  /** First tick the hero's centre is in each zone. */
  zoneStart: Map<string, number>;
  /** Tick of the first checkpoint touched. */
  checkpoint: number;
  /** Tick the boss intro starts (the arena locks). */
  bossIntro: number;
  /** Tick of the first lightning strike while the hero is on the bridge. */
  bridgeStrike: number;
  /** Tick the bucket over the cloister door starts to fall on the hero. */
  bucket: number;
  /** Tick the first crumbling statue starts to crumble. */
  crumble: number;
  /** Tick the first dead Hollow's corpse starts (the goblin comes for it after `GOBLIN_ENTER`). */
  hollowDeath: number;
}

function findMarks(): Marks {
  const replay = JSON.parse(readFileSync(new URL('replays/full-run.json', root), 'utf8')) as Replay;
  const world = runReplay(levelText, { ...replay, inputs: [] }).world;
  const atmosphere = createAtmosphere({ quality: 'high', rain: true });
  let cam = initialCamera(world, 320, 180);
  const zoneStart = new Map<string, number>();
  let checkpoint = -1;
  let bossIntro = -1;
  let bridgeStrike = -1;
  let lastStrike: number | null = null;
  let bucket = -1;
  let crumble = -1;
  let hollowDeath = -1;
  const entities = createEntityAnim();
  for (const input of decodeInputs(replay.inputs)) {
    step(world, input);
    cam = cameraFor(world, cam, 320, 180);
    updateAtmosphere(atmosphere, world, cam.x, cam.y, 320, 180);
    stepNods(world, INITIAL_HERO_ANIM);
    updateEntityAnim(entities, world);
    if (hollowDeath < 0 && entities.corpses.some((c) => c.kind === 'hollow' && c.start === world.tick)) hollowDeath = world.tick;
    if (bucket < 0) for (const m of nodStateOf(world).buckets.values()) if (splashAge(m, world.tick) === 0) bucket = world.tick;
    if (crumble < 0) for (const at of nodStateOf(world).crumbles.values()) crumble = at;
    const zone = zoneAt(world.level, Math.floor((world.hero.body.x + world.hero.body.w / 2) / SUB) >> 4);
    if (!zoneStart.has(zone)) zoneStart.set(zone, world.tick);
    if (checkpoint < 0 && world.checkpointsReached.length > 0) checkpoint = world.tick;
    if (bossIntro < 0 && world.events.some((ev) => ev.type === 'bossIntro' && ev.data === 0)) bossIntro = world.tick;
    // A new strike while the hero is on the bridge (the field keeps the latest strike, which may be an older one from the cliff).
    const strike = atmosphere.lightning.strike;
    if (bridgeStrike < 0 && zone === 'bridge' && strike !== null && strike !== lastStrike) bridgeStrike = strike;
    lastStrike = strike;
  }
  for (const [name, tick] of Object.entries({ checkpoint, bossIntro, bridgeStrike, bucket, crumble, hollowDeath })) if (tick < 0) fail(`The replay has no ${name}; look.ts cannot place its stills.`);
  for (const zone of ['gate', 'cloister', 'shrine', 'cliff', 'bridge', 'arena']) if (!zoneStart.has(zone)) fail(`The replay never enters zone "${zone}".`);
  return { zoneStart, checkpoint, bossIntro, bridgeStrike, bucket, crumble, hollowDeath };
}
const marks = findMarks();
const zoneAtTick = (zone: string, offset: number): number => marks.zoneStart.get(zone)! + offset;
// The marchers' loop repeats every `MARCH_LOOP` ticks; 290 into a lap, six figures stand on the ridge, the first at the edge.
const MARCH_TICK = 3 * MARCH_LOOP + 290;
const MARCH_CAM = { x: 6500, y: 20 };
// Lightning strikes on the bridge at `marks.bridgeStrike`: two ticks later the bolt and the afterglow are at their brightest.
const STRIKE_TICK = marks.bridgeStrike + 2;
// The boss waits at the right edge of the view during his intro (the camera follows the hero); this camera shows him whole.
const BOSS_CAM = { x: 6806, y: 14 };
const VIEW = { w: 320, h: 180 };
/*
 * The far figures are small details on the far parallax layer, which the nearer layers mostly cover. Each still says why its
 * camera and tick were chosen and how a player meets the figure in normal play:
 *
 * - nod-shrine-thief: the shrine zone with the camera centred on the checkpoint (the thief's walk is laid out from there), 420
 *   ticks into the walk, so he is on the snowy slope by the statue. He sets out after the hero has stood still within 3 tiles of
 *   the checkpoint for 2 s and crosses the skyline in about 9 s: a player who stops at the shrine to read the map or wait
 *   sees a small figure with a lantern walk across the far hills. The -real-cam still uses the replay's own camera instead.
 * - nod-peak-watcher(-away, -unforced): two statues stand on the two far peaks (one copy alone was hidden by the mid layer over most
 *   of the monastery). Sampled every 80 px of camera x from 0 to 3500 at camera y 20 and 60 (red-marked statue pixels counted on
 *   the finished frame): the statues show (10+ pixels) at x 0 to 1440 except ~560/800/1200, at 2080 to 3360, and at y 60 also
 *   1760 to 2240; they are hidden only at x ~1440 to 2000 (y 20) and ~1600 to 1700 (y 60) where the mid layer's ruins cover both
 *   peaks. The shrine view (x ~3300) is one where both show. It turns one step per 1.5 s the hero stands still and
 *   snaps back when he moves, so a player who pauses for 10 s sees it face him with glinting eyes. The forced stills show the
 *   first and the last step; the unforced one is what a hurried run shows.
 * - nod-storm-giant: the tick of a bridge strike (2 ticks after it) and a camera whose far layer shows column 18 to 33 of the
 *   storm picture a third into the view. The giant shows only while lightning is above 0.5, so a player who watches the sky on
 *   the cliff or the bridge catches it in a flash behind the parapet.
 * - nod-umbrella: 70 ticks into the fall of the fourth marcher at the cliff edge (the camera of egg-marchers, close-up). One
 *   marcher per 40 s lap floats down under a pale umbrella while the others drop: anyone watching the marchers' edge for a
 *   lap sees it.
 */
/*
 * The gate nods (owl, slugs, drainpipe coin) and the arrival flash:
 *
 * - nod-gate: the camera shows the whole gate stretch (owl at tile 8, pipe at 20, slugs at 25) at the floor, and the tick is the first
 *   one in the gate zone, after tick 300, at which the drainpipe's coin is in its bounce, so all three show. A player meets them on
 *   the first walk right from the start: the owl sits on a gravestone a few steps from the start and turns its head as he passes, the
 *   pipe drops a coin about once every 15 s, and the slugs by the grass pull in when he comes near.
 * - nod-slugs-out / nod-slugs-pulled: a camera centred on the slugs (tile 25), clipped round them, at two ticks of the walk. At tick 300
 *   the hero is 9 tiles to their left and they are out; at tick 530 he passes beside them and they have pulled in.
 * - nod-gate-real-cam: the same tick with the game's own camera, to see what the owl shows in normal play.
 * - nod-arrival: 12 ticks into the arrival with the game's own camera at tick 1 (the start screen of a run): the hero has stepped
 *   out, the white is at about 0.6 and clearing. A player sees this at every start from the title.
 */
/*
 * The goblin, the pulley and the pause line:
 *
 * - nod-goblin: 70 ticks after the first Hollow of the replay dies (it steps in 16 ticks after the death, walks 40 ticks to the corpse
 *   and has dragged it for 14 of its 90): the replay's own camera, so this is what a player who kills a Hollow with room around him sees.
 *   He sees the little green figure at the edge of the view take the body away.
 * - nod-pulley: the camera on the first rubber chicken (the niche), where the pulley stands on the same ledge. A player who goes for
 *   the chicken, a hidden place, stands next to it.
 * - pause-10min: the pause screen 36000 ticks in (the address starts it there): the line under the menu.
 */
/*
 * The cloister and crypt nods, all with the game's own camera (no hand-picked view), because each is something a player walks past:
 *
 * - nod-cloister: tick 1978 of the replay, the hero walking the cloister's lower corridor past the mirror niche between two torches
 *   (the mirror stands 88 tiles in; the hero is within 10 px of it from tick 1971 to 1986). The glass shows his frame of 12 ticks ago,
 *   turned round, so it lags and faces the other way; a player who walks the corridor sees himself in it.
 * - nod-runes: tick 2182, the hero at the rune slab in the same corridor (within 10 px from tick 2175): the glyphs light up as he
 *   comes within 56 px and glow fully within 16.
 * - nod-gold: tick 3830, the corridor with the first Hollow spawner and its statue, the alcove with gold behind bars a few tiles on.
 * - nod-statue-whole / -crumble / -rubble: the cracked statue next to the first spawner of the corridor, 12 ticks before its Hollow
 *   rises, 15 ticks into the crumbling and 80 ticks after; the camera is the replay's, so the hero walks towards it from the left.
 * - nod-bucket: 12 ticks after the pail over the door by the shrine falls (the hero drops into the shaft and walks right: the door
 *   is the first thing in his way). The drops reach to either side of him.
 * - nod-crypt: the crypt of the first hidden place with the hero put beside the rocks (the replay never goes in), the camera settled;
 *   the rocks next to him sway and gems glint under their edges.
 * - nod-lights-out: the hero in the shrine with knives throws one to the left along the candles: two of them are out and smoke.
 */
const GATE_CAM = { x: 100, y: Math.max(0, Math.min(level.h * 16 - VIEW.h, 19 * 16 - 130)) };
const SLUG_CAM = { x: 230, y: GATE_CAM.y };
const gatePipe = levelDecor(level).find((d) => d.kind === 'drainpipe');
if (!gatePipe) fail('level1 has no drainpipe');
const GATE_TICK = (() => {
  for (let t = 300; t < 1500; t++) if (drainCoinAt(gatePipe, t)?.age === 20) return t;
  return fail('no coin falls at the gate in the first 1500 ticks');
})();
// The far figures. The thief walks while the hero rests by the shrine checkpoint (420 ticks into his walk here: he is on the slope right of the statue); the camera is centred on it.
const SHRINE_X = shrineCheckpointX(level);
const SHRINE_CAM = { x: Math.max(0, (SHRINE_X ?? 0) - 160), y: 20 };
const THIEF_REST = 120 + 420;
// The storm giant strides at picture column 18 or so of the storm's far layer; this camera puts it a third into the view (the layer moves at 0.15 of the camera).
const GIANT_CAM = { x: Math.round((398 + 480) / 0.15), y: 20 };
// 70 ticks into the floater's fall (it sets out with the fourth marcher, who reaches the edge 469 ticks into a lap).
const UMBRELLA_TICK = 3 * MARCH_LOOP + 469 + 70;

/** The check of a still that must be in `zone`. */
const inZone =
  (zone: string) =>
  (s: Scene): string | null =>
    s.zone === zone ? null : `expected the hero in zone "${zone}", found "${s.zone}"`;
/** In `zone`, with a flame within `reach` world px of the hero. */
const beside =
  (zone: string, reach: number) =>
  (s: Scene): string | null =>
    inZone(zone)(s) ??
    (s.torchDistance !== null && s.torchDistance <= reach ? null : `expected a torch within ${reach} px of the hero, found ${s.torchDistance ?? 'none in view'}`);
/** In `zone`, within `ticks` of a lightning strike. */
const struck =
  (zone: string, ticks: number) =>
  (s: Scene): string | null =>
    inZone(zone)(s) ?? (s.sinceStrike !== null && s.sinceStrike <= ticks ? null : `expected a lightning strike within ${ticks} ticks, latest was ${s.sinceStrike ?? 'never'} ago`);
/** The boss stands whole in the view. */
const bossWhole = (s: Scene): string | null => {
  if (!s.boss) return 'expected the boss in the world';
  const right = s.cam.x + VIEW.w;
  return s.boss.x0 >= s.cam.x && s.boss.x1 <= right ? null : `the boss (${s.boss.x0} to ${s.boss.x1}) is not whole in the view (${Math.round(s.cam.x)} to ${Math.round(right)})`;
};
/** The boss is in `state` (for example `intro`). */
const inState =
  (state: string) =>
  (s: Scene): string | null =>
    s.boss?.state === state ? null : `expected the boss in state "${state}", found "${s.boss?.state ?? 'no boss'}"`;
/** The fight runs: after the intro, before the boss starts dying. */
const fighting = (s: Scene): string | null =>
  s.boss && !['dormant', 'intro', 'dying', 'dead'].includes(s.boss.state) ? null : `expected the boss fight, found the boss "${s.boss?.state ?? 'no boss'}"`;
const thiefWalking = (s: Scene): string | null => (shrineThiefAt(s.tick, THIEF_REST) ? null : 'the thief is not walking at this rest');
const umbrellaFloating = (s: Scene): string | null => (marchersAt(s.tick).some((m) => m.index === UMBRELLA_MARCHER && m.umbrella) ? null : 'expected the floating marcher');
const marchersOnRidge = (s: Scene): string | null =>
  marchersAt(s.tick).length === MARCHERS ? null : `expected ${MARCHERS} marchers on the ridge, found ${marchersAt(s.tick).length}`;

const SHOTS: Shot[] = [
  { kind: 'screen', name: 'title', query: '', wait: 30 },
  { kind: 'lab', name: 'gate', tick: 900, expect: inZone('gate') },
  { kind: 'lab', name: 'cloister', tick: zoneAtTick('cloister', 780), expect: inZone('cloister') },
  { kind: 'lab', name: 'niche', tick: zoneAtTick('cloister', 1480), cam: nicheCam, expect: inZone('cloister') },
  { kind: 'lab', name: 'shrine', tick: zoneAtTick('shrine', 25), expect: inZone('shrine') },
  { kind: 'lab', name: 'checkpoint', tick: marks.checkpoint + 17, expect: inZone('shrine') },
  { kind: 'lab', name: 'cliff', tick: zoneAtTick('cliff', 980), expect: inZone('cliff') },
  // The bridge in a strike: the bolt, the lit sky and the wet deck. The same place a moment of calm later.
  { kind: 'lab', name: 'bridge', tick: STRIKE_TICK, expect: struck('bridge', 4) },
  { kind: 'lab', name: 'bridge-calm', tick: STRIKE_TICK + 106, expect: inZone('bridge') },
  { kind: 'lab', name: 'boss-intro', tick: marks.bossIntro + 100, cam: BOSS_CAM, expect: (s) => inState('intro')(s) ?? bossWhole(s) },
  { kind: 'lab', name: 'boss-fight', tick: marks.bossIntro + 570, expect: (s) => inZone('arena')(s) ?? fighting(s) ?? bossWhole(s) },
  { kind: 'screen', name: 'ending', query: '&screen=ending&age=40&summary=10800,5000,3,7,1,1', wait: 2 },
  { kind: 'screen', name: 'credits', query: '&screen=ending&age=420&summary=10800,5000,3,7,1,1', wait: 2 },
  // The credits late in the roll with no chicken found: the "still waiting" line sits under Assets.
  { kind: 'screen', name: 'credits-late', query: '&screen=ending&age=720&summary=10800,5000,3,7,0', wait: 2 },
  // The controls page as a player opens it from the title or the pause menu: the rubber chicken line under the table.
  { kind: 'screen', name: 'controls', query: '&screen=controls', wait: 2 },
  // Hero right under a torch on the bridge: his colours must stay cool silver in warm light.
  { kind: 'lab', name: 'bridge-torch', tick: zoneAtTick('bridge', 111), expect: beside('bridge', 36) },
  // The cuboctahedron hangs at the top left of the first zone's sky. The marchers walk the far ridge, which the
  // camera shows at x 6500 (a bridge view; the hero is elsewhere). Each egg has a full frame and a close-up.
  { kind: 'lab', name: 'egg-cuboctahedron', tick: 900, expect: inZone('gate') },
  { kind: 'lab', name: 'egg-cuboctahedron-close', tick: 900, clip: { x: 20, y: 0, w: 160, h: 90 }, expect: inZone('gate') },
  { kind: 'lab', name: 'egg-marchers', tick: MARCH_TICK, cam: MARCH_CAM, expect: marchersOnRidge },
  // The test room with every new block: its two screens, and the HUD with the key and relics in hand.
  { kind: 'room', name: 'props-room-1', level: 'props-test', cam: { x: 0, y: 0 } },
  { kind: 'room', name: 'props-room-2', level: 'props-test', cam: { x: 320, y: 0 } },
  // The far figures: the thief on the hills while the hero rests by the shrine, the giant in a bridge strike, the umbrella marcher, the statue.
  { kind: 'lab', name: 'nod-shrine-thief', tick: marks.checkpoint + 17, cam: SHRINE_CAM, figures: { still: THIEF_REST, resting: THIEF_REST }, expect: (s) => (SHRINE_X === null ? 'level1 has no shrine checkpoint' : inZone('shrine')(s) ?? thiefWalking(s)) },
  { kind: 'lab', name: 'nod-storm-giant', tick: STRIKE_TICK, cam: GIANT_CAM, expect: (s) => struck('bridge', 4)(s) ?? (stormGiantAt(s.tick, s.lightning) ? null : `no storm giant at lightning ${s.lightning}`) },
  { kind: 'lab', name: 'nod-umbrella', tick: UMBRELLA_TICK, cam: MARCH_CAM, clip: { x: 96, y: 62, w: 64, h: 36 }, expect: umbrellaFloating },
  // The statue: the same view, looking away (no still ticks) and looking back at the player (630 still ticks: the last turn step).
  { kind: 'lab', name: 'nod-peak-watcher-away', tick: marks.checkpoint + 17, cam: SHRINE_CAM, clip: { x: 140, y: 40, w: 160, h: 90 }, figures: { still: 0, resting: 0 }, expect: inZone('shrine') },
  { kind: 'lab', name: 'nod-peak-watcher', tick: marks.checkpoint + 17, cam: SHRINE_CAM, clip: { x: 140, y: 40, w: 160, h: 90 }, figures: { still: 630, resting: 0 }, expect: inZone('shrine') },
  // Unforced: the replay's own camera and hero (who has not stood still), nothing set by hand.
  { kind: 'lab', name: 'nod-peak-watcher-unforced', tick: marks.checkpoint + 17, expect: inZone('shrine') },
  // The thief with the game's own camera near the checkpoint (rest forced: the replay never rests for 9 s).
  { kind: 'lab', name: 'nod-shrine-thief-real-cam', tick: marks.checkpoint + 17, figures: { still: THIEF_REST, resting: THIEF_REST }, expect: inZone('shrine') },
  // The gate nods and the arrival.
  { kind: 'lab', name: 'nod-gate', tick: GATE_TICK, cam: GATE_CAM, expect: inZone('gate') },
  { kind: 'lab', name: 'nod-slugs-out', tick: 300, cam: SLUG_CAM, clip: { x: 90, y: 80, w: 120, h: 68 }, expect: inZone('gate') },
  { kind: 'lab', name: 'nod-slugs-pulled', tick: 530, cam: SLUG_CAM, clip: { x: 90, y: 80, w: 120, h: 68 }, expect: inZone('gate') },
  { kind: 'lab', name: 'nod-gate-real-cam', tick: GATE_TICK, expect: inZone('gate') },
  { kind: 'lab', name: 'nod-arrival', tick: 1, arrival: 12, expect: inZone('gate') },
  // The cloister and crypt nods.
  { kind: 'lab', name: 'nod-cloister', tick: 2000, expect: inZone('cloister') },
  { kind: 'lab', name: 'nod-runes', tick: 2155, expect: inZone('cloister') },
  { kind: 'lab', name: 'nod-gold', tick: 3795, expect: inZone('cloister') },
  { kind: 'lab', name: 'nod-statue-whole', tick: marks.crumble - 12, expect: inZone('cloister') },
  { kind: 'lab', name: 'nod-statue-crumble', tick: marks.crumble + 15, expect: inZone('cloister') },
  { kind: 'lab', name: 'nod-statue-rubble', tick: marks.crumble + 80, expect: inZone('cloister') },
  { kind: 'lab', name: 'nod-bucket', tick: marks.bucket + 6, expect: inZone('shrine') },
  { kind: 'lab', name: 'nod-bucket-splash', tick: marks.bucket + 22, expect: inZone('shrine') },
  { kind: 'place', name: 'nod-crypt', level: 'level1', at: { x: 200, y: 384 }, script: [[90, 0]] },
  { kind: 'place', name: 'nod-lights-out', level: 'level1', at: { x: 3476, y: 304 }, weapon: 'knives', script: [[2, 1], [1, 32], [16, 0]] },
  { kind: 'lab', name: 'nod-goblin', tick: marks.hollowDeath + GOBLIN_ENTER + GOBLIN_WALK + 14, expect: () => null },
  { kind: 'lab', name: 'nod-goblin-coming', tick: marks.hollowDeath + GOBLIN_ENTER + 10, expect: () => null },
  { kind: 'lab', name: 'nod-pulley', tick: 900, cam: nicheCam, expect: () => null },
  { kind: 'screen', name: 'pause-10min', query: '&screen=pause&age=36000', wait: 2 },
  { kind: 'lab', name: 'egg-marchers-close', tick: MARCH_TICK, cam: MARCH_CAM, clip: { x: 60, y: 40, w: 120, h: 68 }, expect: marchersOnRidge },
];
const wanted = only ? SHOTS.filter((s) => only.includes(s.name)) : SHOTS;
if (only && wanted.length === 0) fail(`No still is named ${only.join(', ')}`);

/** Plays the replay once in Node and records the scene at each tick of the wanted lab stills. */
function sampleScenes(shots: LabShot[]): Map<string, Scene> {
  const replay = JSON.parse(readFileSync(new URL('replays/full-run.json', root), 'utf8')) as Replay;
  const world = runReplay(levelText, { ...replay, inputs: [] }).world;
  const want = new Map<number, LabShot[]>();
  for (const sh of shots) want.set(sh.tick, [...(want.get(sh.tick) ?? []), sh]);
  const last = Math.max(...want.keys());
  const torches = levelDecor(world.level).filter((d) => d.kind === 'torch');
  const atmosphere = createAtmosphere({ quality: 'high', rain: true });
  let cam = initialCamera(world, VIEW.w, VIEW.h);
  const out = new Map<string, Scene>();
  for (const input of decodeInputs(replay.inputs)) {
    if (world.tick >= last) break;
    step(world, input);
    cam = cameraFor(world, cam, VIEW.w, VIEW.h);
    updateAtmosphere(atmosphere, world, cam.x, cam.y, VIEW.w, VIEW.h);
    const here = want.get(world.tick);
    if (!here) continue;
    const hx = Math.floor((world.hero.body.x + world.hero.body.w / 2) / SUB);
    const b = world.boss;
    for (const sh of here) {
      const view = sh.cam ?? cam;
      const near = torches.filter((d) => d.x >= view.x && d.x <= view.x + VIEW.w && d.y >= view.y && d.y <= view.y + VIEW.h).map((d) => Math.abs(d.x - hx));
      out.set(sh.name, {
        tick: world.tick,
        zone: zoneAt(world.level, hx >> 4),
        hero: { x: hx, y: Math.floor(world.hero.body.y / SUB) },
        cam: { x: view.x, y: view.y },
        boss: b ? { x0: Math.floor(b.body.x / SUB), x1: Math.floor((b.body.x + b.body.w) / SUB), state: b.state } : null,
        lightning: atmosphereLightning(atmosphere, world.tick),
        sinceStrike: atmosphere.lightning.strike === null ? null : world.tick - atmosphere.lightning.strike,
        torchDistance: near.length > 0 ? Math.min(...near) : null,
      });
    }
  }
  return out;
}

/** Fails (exit code 2) when a lab still would not show what its name promises. */
function checkScenes(shots: LabShot[]): void {
  if (shots.length === 0) return;
  const scenes = sampleScenes(shots);
  const problems: string[] = [];
  for (const sh of shots) {
    const scene = scenes.get(sh.name);
    if (!scene) {
      problems.push(`${sh.name}: the replay ends before tick ${sh.tick}`);
      continue;
    }
    const wrong = sh.expect(scene);
    if (wrong) problems.push(`${sh.name} (tick ${sh.tick}): ${wrong}`);
  }
  if (problems.length > 0) {
    fail(`The stills no longer match the replay:\n  ${problems.join('\n  ')}\nPick other offsets in tools/look.ts.`);
  }
}
checkScenes(wanted.filter((s): s is LabShot => s.kind === 'lab'));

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
        } else if (shot.kind === 'room') {
          await page.goto(`http://localhost:${port}/?lab&grid=${grid}&quality=${quality}`);
          await page.waitForFunction(() => window.lab !== undefined, undefined, { timeout: 60_000 });
          await page.evaluate(
            ([name, cam]) => {
              const lab = window.lab!;
              lab.loadLevel(name as string);
              lab.give({ key: true, relics: 2 });
              lab.step(2);
              lab.renderAt((cam as { x: number }).x, (cam as { y: number }).y, 'all');
            },
            [shot.level, shot.cam] as const,
          );
          labReady = false;
        } else if (shot.kind === 'place') {
          await page.goto(`http://localhost:${port}/?lab&grid=${grid}&quality=${quality}`);
          await page.waitForFunction(() => window.lab !== undefined, undefined, { timeout: 60_000 });
          await page.evaluate(
            ([name, at, weapon, script]) => {
              const lab = window.lab!;
              lab.loadLevel(name as string);
              if (weapon) lab.give({ weapon: weapon as 'knives' });
              lab.place((at as { x: number }).x, (at as { y: number }).y);
              for (const [n, input] of script as [number, number][]) lab.step(n, input);
              lab.render(1);
            },
            [shot.level, shot.at, shot.weapon ?? null, shot.script] as const,
          );
          labReady = false;
        } else {
          if (!labReady) {
            await page.goto(`http://localhost:${port}/?lab&grid=${grid}&quality=${quality}`);
            await page.waitForFunction(() => window.lab !== undefined, undefined, { timeout: 60_000 });
            await page.evaluate((json) => window.lab!.loadReplay(json), replayJson);
            labReady = true;
          }
          await page.evaluate(
            ([tick, cam, figures, arrival]) => {
              const lab = window.lab!;
              lab.setArrival(arrival as number | null);
              lab.playReplay(tick as number);
              if (figures) lab.setFigureRest((figures as { still: number }).still, (figures as { resting: number }).resting);
              if (cam) lab.renderAt((cam as { x: number }).x, (cam as { y: number }).y, 'all');
              else lab.render(1);
            },
            [shot.tick, shot.cam ?? null, shot.figures ?? null, shot.arrival ?? null] as const,
          );
        }
        const clip = shot.kind === 'lab' && shot.clip
          ? { x: shot.clip.x * CSS_PER_WORLD, y: shot.clip.y * CSS_PER_WORLD, width: shot.clip.w * CSS_PER_WORLD, height: shot.clip.h * CSS_PER_WORLD }
          : undefined;
        const png = await page.screenshot({ path, clip, timeout: 180_000 });
        // A blank or black frame compresses to almost nothing; a real still (grain included) is far above this.
        const pixels = (clip ? clip.width * clip.height : WINDOW.width * WINDOW.height) * SIZES[size] ** 2;
        if (png.length / pixels < MIN_BYTES_PER_PIXEL) fail(`${file} is blank or nearly so (${png.length} bytes for ${pixels} pixels)`);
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
