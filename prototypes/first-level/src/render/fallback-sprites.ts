import type { Renderer } from './gl';

/**
 * Code-drawn pixel art for the enemies, the boss, the items and every projectile: palette-indexed
 * strings, our own designs. Enemies, boss and items are used when their sheet is missing; the
 * projectiles are always drawn from here. Every sprite faces right; `.` is empty. The characters
 * stand on the bottom row, with the centre line at column `width >> 1`.
 */
export interface FallbackAnim {
  /** Frames as rows of equal length, all frames of an animation the same size. */
  frames: string[][];
  fps: number;
  loop: boolean;
}

export interface FallbackSet {
  /** Palette entries by letter, packed 0xRRGGBBAA. */
  palette: Record<string, number>;
  anims: Record<string, FallbackAnim>;
}

const OUTLINE = 0x141228ff;

/** Pads a row to `width`, centred (an odd rest goes to the right). */
function centre(row: string, width: number): string {
  const left = (width - row.length) >> 1;
  return '.'.repeat(left) + row + '.'.repeat(width - row.length - left);
}

const rows = (width: number, lines: string[]): string[] => lines.map((l) => centre(l, width));

/** Replaces the letters of every row (used for variants of one drawing). */
function recolour(frame: string[], from: string, to: string): string[] {
  return frame.map((l) => l.split(from).join(to));
}

/** Rotates a square frame by 90 degrees clockwise. */
function rotate(frame: string[]): string[] {
  const n = frame.length;
  return frame.map((_, y) => frame.map((_, x) => frame[n - 1 - x][y]).join(''));
}

/** Makes every frame of an animation the same size: short frames get empty rows on top, short rows empty cells on the right. */
function uniform(frames: string[][]): string[][] {
  const w = Math.max(...frames.flat().map((l) => l.length));
  const h = Math.max(...frames.map((f) => f.length));
  return frames.map((f) => [...Array<string>(h - f.length).fill(''), ...f].map((l) => l.padEnd(w, '.')));
}

function once(frames: string[][], fps: number): FallbackAnim {
  return { frames: uniform(frames), fps, loop: false };
}
function loop(frames: string[][], fps: number): FallbackAnim {
  return { frames: uniform(frames), fps, loop: true };
}

// ---------------------------------------------------------------------------------------------
// Hollow: a hooded, ragged walker. 16 wide.

const HOLLOW_HEAD = rows(16, [
  'oooooo',
  'ohhhhhho',
  'ohhhhhhhho',
  'ohhddddhho',
  'ohdeddedho',
  'ohhddddhho',
  'ohhhddhhho',
]);
const HOLLOW_TORSO = rows(16, [
  'orrhhhhrro',
  'orrrhhrrro',
  'orsrrrrrsrro',
  'orsrrddrrsro',
  'orrrrddrrrro',
  'orrrrrrrrrro',
  'orrrrrrrrrro',
  'orrrrrrrro',
  'orrrrrrrro',
]);
const HOLLOW_LEGS_A = rows(16, ['orrroooorrro', 'orro....orro', 'oso......oso', 'ooo......ooo']);
const HOLLOW_LEGS_B = rows(16, ['orrrrorrro', 'orrrorrro', 'osooosoo', 'oooooooo']);
const HOLLOW_WALK_A = [...HOLLOW_HEAD, ...HOLLOW_TORSO, ...HOLLOW_LEGS_A];
const HOLLOW_WALK_B = [...HOLLOW_HEAD, ...HOLLOW_TORSO, ...HOLLOW_LEGS_B];
const HOLLOW_MOUND = rows(16, ['oooo', 'oddddo', 'odrrrrdo', 'oooooooooo']);

export const HOLLOW_FALLBACK: FallbackSet = {
  palette: { o: OUTLINE, h: 0x4f6b4aff, d: 0x2a3f2eff, r: 0x6f8f6aff, e: 0xe8e060ff, s: 0xa8c096ff },
  anims: {
    rise: once(
      [
        [...HOLLOW_MOUND],
        [...HOLLOW_MOUND.slice(0, 1), ...HOLLOW_HEAD.slice(3, 4), ...HOLLOW_MOUND.slice(1)],
        [...HOLLOW_HEAD.slice(3), ...HOLLOW_TORSO.slice(0, 3), ...HOLLOW_MOUND.slice(3)],
        [...HOLLOW_HEAD, ...HOLLOW_TORSO.slice(0, 5), ...HOLLOW_MOUND.slice(3)],
        [...HOLLOW_HEAD, ...HOLLOW_TORSO, ...HOLLOW_LEGS_A.slice(2)],
        HOLLOW_WALK_A,
      ].map((f) => padTop(f, HOLLOW_WALK_A.length)),
      8,
    ),
    walk: loop([HOLLOW_WALK_A, HOLLOW_WALK_B], 4),
    die: once(
      [
        HOLLOW_WALK_A,
        [...HOLLOW_HEAD.slice(2), ...HOLLOW_TORSO.slice(4), ...HOLLOW_LEGS_A.slice(2)],
        [...HOLLOW_TORSO.slice(6), ...HOLLOW_LEGS_A.slice(2)],
        HOLLOW_MOUND,
      ].map((f) => padTop(f, HOLLOW_WALK_A.length)),
      8,
    ),
  },
};

/** Adds empty rows on top so the frame is `height` rows tall (the feet stay on the bottom row). */
function padTop(frame: string[], height: number): string[] {
  const empty = '.'.repeat(frame[0].length);
  return [...Array<string>(Math.max(0, height - frame.length)).fill(empty), ...frame];
}

// ---------------------------------------------------------------------------------------------
// Bellbat: a bell-shaped bat. 16 wide.

const BAT_HANG = rows(16, [
  'oo',
  'obbo',
  'obbbbo',
  'obebbebo',
  'obbbbbbo',
  'owbbmmbbwo',
  'owwbmmmmbwwo',
  'owwwommowwwo',
  'oowwo..owwoo',
]);
const BAT_FLY_UP = rows(16, [
  'oo............oo',
  'owo....oo....owo',
  'owwo..obbo..owwo',
  'owwwoobbbboowwwo',
  'owwwwbebbebwwwwo',
  '.oowwobbbbowwoo.',
  '...oooobmmbooo..',
  '......obmmbo',
]);
const BAT_FLY_DOWN = rows(16, [
  'oo',
  'obbo',
  'obbbbo',
  '.oooobebbeboooo.',
  'owwwobbbbbbowwwo',
  'owwwwobbbbowwwwo',
  '.owwwombmowwwo',
  '..oowwombmowwoo',
  '....oo.omo.oo',
]);
const BAT_SPLAT = rows(16, ['oooooo', 'obbbbbbo', 'owmmmmwo', 'oooooooo']);

export const BELLBAT_FALLBACK: FallbackSet = {
  palette: { o: OUTLINE, b: 0x7a5a8cff, w: 0x5a4070ff, m: 0xc8a850ff, e: 0xff5050ff },
  anims: {
    hang: loop([BAT_HANG, recolour(BAT_HANG, 'e', 'b')], 3),
    fly: loop([BAT_FLY_UP, BAT_FLY_DOWN], 8),
    die: once([BAT_FLY_DOWN, BAT_SPLAT, rows(16, ['oooo'])], 10),
  },
};

// ---------------------------------------------------------------------------------------------
// Censer: a hanging incense burner on a stand. 16 wide.

const CENSER_BASE = rows(16, ['oooooooooo', 'omggggggmo', 'omggggggmo', 'ooommmmooo', 'oaao', 'oaaaao', 'oooooooooo']);
const CENSER_LID_CLOSED = rows(16, ['oo', 'oggo', 'ommmmo', 'ommggmmo', 'ogmmmmmmgo', 'oooooooooo']);
const CENSER_LID_OPEN = rows(16, ['o...ff...o', 'of.fyyf.fo', 'ofyfyyfyfo', 'oyyffffyyo', 'oooooooooo']);
const CENSER_LID_HALF = rows(16, ['', 'of.f', 'omfyyfmo', 'ommmmmmmmo', 'ogmmmmmmgo', 'oooooooooo']);
const CENSER_BODY = rows(16, ['ommmmmmmmmmo', 'ommggggggmmo', 'omgmmmmmmgmo']);

const CENSER_CLOSED_FRAME = [...CENSER_LID_CLOSED, ...CENSER_BODY, ...CENSER_BASE];

export const CENSER_FALLBACK: FallbackSet = {
  palette: { o: OUTLINE, m: 0x6a5a40ff, g: 0x8a7650ff, h: 0xb09a68ff, a: 0x3a3020ff, f: 0xf09030ff, y: 0xffd060ff },
  anims: {
    closed: loop([CENSER_CLOSED_FRAME, recolour(CENSER_CLOSED_FRAME, 'g', 'h')], 4),
    opening: once(
      [
        [...CENSER_LID_HALF, ...CENSER_BODY, ...CENSER_BASE],
        [...CENSER_LID_OPEN.slice(0, 1), ...CENSER_LID_HALF.slice(1), ...CENSER_BODY, ...CENSER_BASE],
        [...padTop(CENSER_LID_OPEN, 5), ...CENSER_BODY, ...CENSER_BASE],
      ].map((f) => padTop(f, 16)),
      10,
    ),
    open: loop(
      [
        padTop([...padTop(CENSER_LID_OPEN, 5), ...CENSER_BODY, ...CENSER_BASE], 16),
        padTop([...padTop(recolour(CENSER_LID_OPEN, 'y', 'f'), 5), ...CENSER_BODY, ...CENSER_BASE], 16),
      ],
      6,
    ),
    die: once(
      [
        padTop([...CENSER_LID_HALF, ...CENSER_BODY, ...CENSER_BASE], 16),
        padTop([...CENSER_BODY, ...CENSER_BASE], 16),
        padTop(CENSER_BASE, 16),
      ],
      8,
    ),
  },
};

// ---------------------------------------------------------------------------------------------
// Spire Fiend: a winged imp. 20 wide.

const FIEND_HEAD = rows(20, [
  'o........o',
  'oto....oto',
  'ottooootto',
  'otetttteto',
  'otttttttto',
  'ottddddtto',
  'otttttto',
]);
const FIEND_WINGS_UP = rows(20, [
  'ow....otto....wo',
  'owwoottttoowwo',
  'owwwotddtowwwo',
  '.owwwottttowwwo.',
  '..oowottttowoo..',
  'oottoo',
  'ot..to',
  'oo..oo',
]);
const FIEND_WINGS_DOWN = rows(20, [
  'oottttoo',
  'owwottttowwo',
  'owwwotddtowwwo',
  'owwwwottttowwwwo',
  '.oowwotddtowwoo.',
  'ooottttooo',
  'ot..to',
  'oo..oo',
]);
const FIEND_WINGS_FOLD = rows(20, ['oottttoo', 'owwottttowwo', 'owwotddtowwo', 'owottttowo', 'oottoo', 'ot..to', 'oo..oo']);
const FIEND_HOVER_A = [...FIEND_HEAD, ...FIEND_WINGS_UP];
const FIEND_HOVER_B = [...FIEND_HEAD, ...FIEND_WINGS_DOWN];
const FIEND_PERCH = [...FIEND_HEAD, ...FIEND_WINGS_FOLD];

export const FIEND_FALLBACK: FallbackSet = {
  palette: { o: OUTLINE, t: 0x4a8a8cff, d: 0x2e5a62ff, e: 0xffe060ff, r: 0xd05a5aff, w: 0x78b0b0ff },
  anims: {
    perch: loop([FIEND_PERCH, recolour(FIEND_PERCH, 'e', 't')], 3),
    hover: loop([FIEND_HOVER_A, FIEND_HOVER_B], 8),
    windup: once([recolour(FIEND_HOVER_A, 'e', 'r'), recolour(FIEND_HOVER_B, 'e', 'r')], 8),
    dive: loop([recolour(FIEND_PERCH, 'e', 'r'), recolour(FIEND_PERCH, 'e', 'w')], 10),
    die: once([FIEND_HOVER_B, FIEND_PERCH.slice(4), FIEND_PERCH.slice(8), rows(20, ['oooooooooooooooo'])], 8),
  },
};

// ---------------------------------------------------------------------------------------------
// Bell Warden: a bronze bell-bodied giant, 40 x 96 like the simulation body. Built from boxes.

const WARDEN_W = 40;
const WARDEN_H = 96;

type Grid = string[][];

function box(g: Grid, x0: number, y0: number, x1: number, y1: number, ch: string): void {
  for (let y = Math.max(0, y0); y <= Math.min(WARDEN_H - 1, y1); y++) {
    for (let x = Math.max(0, x0); x <= Math.min(WARDEN_W - 1, x1); x++) g[y][x] = ch;
  }
}

/** A filled box with an outline. */
function solid(g: Grid, x0: number, y0: number, x1: number, y1: number, ch: string): void {
  box(g, x0, y0, x1, y1, 'o');
  box(g, x0 + 1, y0 + 1, x1 - 1, y1 - 1, ch);
}

interface WardenPose {
  /** Bell arm: raised overhead (windup), down at the floor (slam) or at the side. */
  arm: 'side' | 'up' | 'slam' | 'out';
  core: 'c' | 'y';
  /** Rows the whole figure sinks (death, stagger), cut at the bottom. */
  sink?: number;
  lean?: number;
}

function wardenFrame(p: WardenPose): string[] {
  const g: Grid = Array.from({ length: WARDEN_H }, () => Array<string>(WARDEN_W).fill('.'));
  const lean = p.lean ?? 0;
  // Legs, bell body, shoulders, head with a cowl.
  solid(g, 8, 80, 17, 95, 'g');
  solid(g, 22, 80, 31, 95, 'g');
  solid(g, 5, 36, 34, 82, 'b');
  solid(g, 8, 28, 31, 40, 'm');
  solid(g, 12 + lean, 6, 27 + lean, 28, 'b');
  box(g, 15 + lean, 12, 24 + lean, 20, 'g');
  box(g, 16 + lean, 15, 17 + lean, 16, 'y');
  box(g, 22 + lean, 15, 23 + lean, 16, 'y');
  // The glowing core, centred 42 rows below the top (the simulation's weak spot).
  solid(g, 12, 34, 27, 49, 'c');
  box(g, 16, 38, 23, 45, p.core);
  // Bronze rim of the bell and rivets.
  box(g, 6, 76, 33, 78, 'm');
  box(g, 9, 54, 10, 55, 'h');
  box(g, 29, 54, 30, 55, 'h');
  // The arm that swings the bell, on the right.
  if (p.arm === 'side') solid(g, 33, 40, 39, 68, 'b');
  if (p.arm === 'up') {
    solid(g, 33, 4, 39, 40, 'b');
    solid(g, 31, 0, 39, 8, 'm');
  }
  if (p.arm === 'slam') {
    solid(g, 33, 40, 39, 90, 'b');
    solid(g, 30, 84, 39, 95, 'm');
  }
  if (p.arm === 'out') solid(g, 33, 40, 39, 56, 'b');
  const out = g.map((r) => r.join(''));
  if (!p.sink) return out;
  const empty = '.'.repeat(WARDEN_W);
  return [...Array<string>(p.sink).fill(empty), ...out.slice(0, WARDEN_H - p.sink)];
}

const WARDEN_IDLE_A = wardenFrame({ arm: 'side', core: 'y' });
const WARDEN_IDLE_B = wardenFrame({ arm: 'side', core: 'c' });
const WARDEN_UP = wardenFrame({ arm: 'up', core: 'y' });
const WARDEN_SLAM = wardenFrame({ arm: 'slam', core: 'y' });
const WARDEN_OUT = wardenFrame({ arm: 'out', core: 'y' });

export const WARDEN_FALLBACK: FallbackSet = {
  palette: {
    o: OUTLINE,
    b: 0x4a2f3aff,
    m: 0x8a6a3aff,
    g: 0x2a1a26ff,
    h: 0x6a4a58ff,
    c: 0xff6a3aff,
    y: 0xffc080ff,
  },
  anims: {
    idle: loop([WARDEN_IDLE_A, WARDEN_IDLE_B], 4),
    stagger: once([wardenFrame({ arm: 'side', core: 'c', lean: -2 }), wardenFrame({ arm: 'side', core: 'y', lean: -3, sink: 2 })], 6),
    summon: once([wardenFrame({ arm: 'out', core: 'c' }), WARDEN_OUT], 4),
    'slam-windup': once([WARDEN_IDLE_A, wardenFrame({ arm: 'out', core: 'y' }), WARDEN_UP], 6),
    slam: once([WARDEN_UP, WARDEN_SLAM], 10),
    throw: once([WARDEN_UP, WARDEN_OUT, wardenFrame({ arm: 'side', core: 'c' })], 8),
    die: once(
      [
        wardenFrame({ arm: 'side', core: 'y', lean: -2 }),
        wardenFrame({ arm: 'side', core: 'c', lean: -3, sink: 6 }),
        wardenFrame({ arm: 'side', core: 'y', lean: -3, sink: 16 }),
        wardenFrame({ arm: 'side', core: 'c', lean: -3, sink: 30 }),
        wardenFrame({ arm: 'side', core: 'c', lean: -3, sink: 46 }),
        wardenFrame({ arm: 'side', core: 'c', lean: -3, sink: 62 }),
      ],
      5,
    ),
  },
};

// ---------------------------------------------------------------------------------------------
// Items: 12 x 12, the size of a pickup box.

const item = (lines: string[]): FallbackAnim => once([rows(12, lines)], 1);

export const ITEMS_FALLBACK: FallbackSet = {
  palette: {
    o: OUTLINE,
    i: 0xc8ccd8ff,
    s: 0x8a90a8ff,
    k: 0xe0e8f0ff,
    h: 0x8a6a3aff,
    f: 0xe08030ff,
    l: 0xa8d0e0ff,
    c: 0xf0e040ff,
    r: 0xd03030ff,
    y: 0xffd060ff,
    w: 0xfff4c0ff,
    u: 0xb08420ff,
    p: 0xe0a0c0ff,
    g: 0x58c8a0ff,
  },
  anims: {
    armour: item([
      'oooooooooo',
      'oiiiooiiio',
      'oiissssiio',
      'oiisiisiio',
      'oiisiisiio',
      'oiiisssiio',
      '.oiiiiiio',
      '..oiiiio',
      '...oiio',
      '....oo',
    ]),
    knives: item(['......oo', '.....okko', '....okko', '..o.okko', '.okoko', '.okkoo', 'ohhoo', 'ohho', '.oo']),
    flask: item(['..oooo', '..olo', '..olo', '.ollllo', 'olfffllo', 'offfffflo', 'offyffflo', 'offfffflo', '.offfflo', '..oooo']),
    sickle: item(['..oooooo', '.okkkkkko', 'okko...okko', 'oko.....oko', 'o........ok', '.........ok', '....ohh.ok', '....ohho', '....ohho', '.....oo']),
    chicken: item(['..oooo', '.occcco', '.occrco', 'oocccco', 'occcccco', 'occcccccco', 'occcccccco', '.occccco', '..oooo', '..o..o', '.oo.oo']),
    // The second rubber chicken: the same bird in pink.
    chicken2: item(['..oooo', '.opppro', '.opprpo', 'ooppppo', 'opppppppo', 'opppppppppo', 'opppppppppo', '.oppppppo', '..oooo', '..o..o', '.oo.oo']),
    // A relic: a golden reliquary with a green stone.
    relic: item(['...oooo...', '..owyyyo..', '.owyggyyo.', '.oyyggyyo.', '..oyyyuo..', '...oyuo...', '...oyuo...', '..oyyyuo..', '.owyyyyuo.', '.oouuuuoo.']),
    // A coin, seen edge on a little: a bright rim and a shaded side.
    coin: item(['..oooo..', '.owwyyo.', 'owyyyyuo', 'oyyuyyuo', 'oyyuyyuo', 'oyyyyuuo', '.ouuuuo.', '..oooo..']),
    // A key: a round bow, a long shank and two teeth.
    key: item(['.ooo........', 'oyyyo.......', 'oy.yoooooooo', 'oy.yyyyyyyyo', 'oyyyooooyoyo', '.ooo...oyoyo', '.......oooo.']),
    // The golden spear, slanted: a bright head and a dark gold shaft.
    golden: item(['.........oo.', '........oyyo', '.......oyywo', '......ouyyo.', '.....ouuo...', '....ouuo....', '...ouuo.....', '..ouuo......', '.ouuo.......', '.ooo........']),
  },
};

// ---------------------------------------------------------------------------------------------
// Projectiles, always code-drawn. Each frame is the size of the projectile's body.

const SICKLE_A = [
  '....oooo..',
  '..okkkko..',
  'okko..oko.',
  '...oko....',
  '...oko....',
  '...oho....',
  '...ohho...',
  '...oho....',
  '....oo....',
  '..........',
];
const SICKLE_STEPS = [SICKLE_A, rotate(SICKLE_A), rotate(rotate(SICKLE_A)), rotate(rotate(rotate(SICKLE_A)))];

const SHARD_A = ['..oo..', '.obbo.', 'obmbbo', '.obbo.', '..oo..', '......'];
const SHARD_STEPS = [SHARD_A, rotate(SHARD_A)];

const BURN_A = [
  '..............o..o......',
  '.......o....of.o...o....',
  '......ofo..ofyfo..ofo...',
  '....offfoofyyyfoofffo...',
  '...offyfffyyyyffffyfo...',
  '..offyyffyyyyyyffyyfo...',
  '..offyyyyyyyyyyyyyyfo...',
  '..ofyyyyyyyyyyyyyyyfo...',
  '..ooffyyyyyyyyyyyffoo...',
  '....oooooooooooooooo....',
];
const BURN_B = [
  '...............o.o......',
  '.........o...ofo..o.....',
  '......o.ofo.ofyo.ofo....',
  '....ofooffoofyfoofffo...',
  '...offyfffyyyyffffyfo...',
  '..offyyffyyyyyyffyyfo...',
  '..offyyyyyyyyyyyyyyfo...',
  '..ofyyyyyyyyyyyyyyyfo...',
  '..ooffyyyyyyyyyyyffoo...',
  '....oooooooooooooooo....',
];

const SPEAR_FLY = ['ffoooooooooooo..', 'ffhhhhhhhhhhhmmo', 'ffoooooooooooo..'];
/** Frames of a stuck spear: the last `depth` columns (the tip) are inside the wall and hidden. */
function hideTip(frame: string[], depth: number): string[] {
  return frame.map((l) => l.slice(0, l.length - depth) + '.'.repeat(depth));
}
/** How far the tip of a stuck spear reaches into the wall (the simulation's TIP_DEPTH). */
export const SPEAR_TIP_HIDDEN = 4;

/** The rubber chicken of the items sheet as a square frame, so that it can tumble in quarter turns. */
const LURE_CHICKEN = ['............', ...ITEMS_FALLBACK.anims.chicken.frames[0]];
const LURE_SPIN = [LURE_CHICKEN, rotate(LURE_CHICKEN), rotate(rotate(LURE_CHICKEN)), rotate(rotate(rotate(LURE_CHICKEN)))];

export const PROJECTILE_FALLBACK: Record<string, FallbackSet> = {
  // The lure is the chicken: tumbling in flight, upright at rest.
  lure: {
    palette: ITEMS_FALLBACK.palette,
    anims: { fly: loop(LURE_SPIN, 12), rest: loop([LURE_CHICKEN], 1) },
  },
  spear: {
    palette: { o: OUTLINE, h: 0x8a6a3aff, m: 0xe0e8f0ff, f: 0xb04040ff },
    anims: {
      fly: loop([SPEAR_FLY], 1),
      stuck: loop([hideTip(SPEAR_FLY, SPEAR_TIP_HIDDEN)], 1),
    },
  },
  golden: {
    palette: { o: OUTLINE, h: 0x8a6a3aff, m: 0xf0c840ff, f: 0xfff0a0ff },
    anims: {
      fly: loop([SPEAR_FLY], 1),
      stuck: loop([hideTip(SPEAR_FLY, SPEAR_TIP_HIDDEN)], 1),
    },
  },
  knives: {
    palette: { o: OUTLINE, k: 0xc0c8d8ff, w: 0xffffffff, h: 0x8a6a3aff },
    anims: {
      fly: loop(
        [
          ['..ooooooo.', 'hhkkkkkkw.', '..ooooooo.'],
          ['..ooooooo.', 'hhkkwkkkk.', '..ooooooo.'],
        ],
        30,
      ),
    },
  },
  flask: {
    palette: { o: OUTLINE, l: 0xa8d0e0ff, f: 0xe08030ff, y: 0xffd060ff, g: 0xf06020ff },
    anims: {
      fly: loop(
        [
          ['..yg..', '..oo..', '.olfl.', '.offf.', '.olfo.', '..oo..'],
          ['...g..', '..oo..', '.olfl.', '.offf.', '.olfo.', '..oo..'],
        ],
        10,
      ),
      burn: loop([BURN_A, BURN_B], 10),
    },
  },
  sickle: {
    palette: { o: OUTLINE, k: 0xa0b0c0ff, h: 0x8a6a3aff },
    anims: { fly: loop(SICKLE_STEPS, 15) },
  },
  ember: {
    palette: { o: 0x7a2a10ff, f: 0xff7a30ff, y: 0xffd060ff },
    anims: {
      fly: loop(
        [
          ['...o..', '..ofo.', '.ofyfo', '.ofyfo', '..ofo.', '...o..'],
          ['..o...', '.ofo..', 'ofyyo.', 'ofyyfo', '.ofyo.', '..oo..'],
        ],
        10,
      ),
    },
  },
  shockwave: {
    palette: { o: 0x5a4a30ff, d: 0xd8c8a0ff, s: 0xa89870ff },
    anims: {
      fly: loop(
        [
          [
            '................',
            '................',
            '..........dd....',
            '........dsdd....',
            '.......dsssdd...',
            '.....ddsssssd...',
            '....dsdddsssdd..',
            '...dsdd.ddsssd..',
            '..dddd...ddddd..',
            'oooooooooooooooo',
          ],
          [
            '................',
            '...........d....',
            '..........dd....',
            '.......d.dsdd...',
            '.....dsdddsdd...',
            '....ddssssssdd..',
            '...dsddddsssdd..',
            '...dd...dddsd...',
            '..dd.....ddddd..',
            'oooooooooooooooo',
          ],
        ],
        10,
      ),
    },
  },
  shard: {
    palette: { o: 0x5a3a14ff, b: 0xb08a50ff, m: 0xe0c070ff },
    anims: { fly: loop(SHARD_STEPS, 15) },
  },
  // Placeholder art of the traps (12x3 and 12x12 px): the arrow flies to the right, the rock is a rough grey stone.
  arrow: {
    palette: { o: OUTLINE, h: 0x8a6a3aff, m: 0xe0e8f0ff },
    anims: { fly: loop([['.ooooooooo..', 'hhhhhhhhhmmo', '.ooooooooo..']], 1) },
  },
  chandelier: {
    palette: { o: OUTLINE, b: 0x8a6a3aff, y: 0xf0c840ff },
    anims: {
      fly: loop(
        [['......oo......', '.....obbo.....', '..oooobboooo..', '.obbbbbbbbbbo.', '..oooooooooo..', '..oy.oyyo.yo..', '..oy.oyyo.yo..', '...o..oo..o...']],
        1,
      ),
    },
  },
  rock: {
    palette: { o: OUTLINE, g: 0x8a8a96ff, l: 0xb4b4c0ff },
    anims: {
      fly: loop(
        [['....oooo....', '..ooggllo...', '.oglllggoo..', '.ogllgggggo.', 'oggggggggggo', 'oggggggggggo', 'oggggggggggo', 'oggggggggggo', '.oggggggggo.', '.oggggggggo.', '..ooggggoo..', '....oooo....']],
        1,
      ),
    },
  },
};

// Art of the chest and the treasure enemies (code-drawn; no sheets). A mimic asleep is the shut chest, pixel for pixel.
const CHEST_PALETTE = {
  o: OUTLINE,
  b: 0x8a5a2aff,
  l: 0xb07a3cff,
  d: 0x5a3a1aff,
  y: 0xf0c840ff,
  u: 0xa88418ff,
  r: 0xc03030ff,
  t: 0xf0f0e0ff,
};
const CHEST_CLOSED = [
  '..oooooooooooo..',
  '.obbbbbbbbbbbbo.',
  'oblllllllllllbbo',
  'oblbbbbbbbbbblbo',
  'obbbbbbbbbbbbbbo',
  'oyyyyyyyyyyyyyyo',
  'obbbbbyyyybbbbbo',
  'obbbbbyddybbbbbo',
  'obbbbbbbbbbbbbbo',
  'obbbbbbbbbbbbbbo',
  'oddddddddddddddo',
  'oooooooooooooooo',
];
/** The chest open: the lid stands up behind, gold lies inside. */
const CHEST_OPEN = [
  '.oooooooooooooo.',
  'oddddddddddddddo',
  'oddddddddddddddo',
  'oldddddddddddldo',
  'oyyoyyyyoyyyyyyo',
  'oywyyyyyyywyyyyo',
  'oyyyyuyyyyyyuyyo',
  'obbbbbbbbbbbbbbo',
  'oyyyyyyyyyyyyyyo',
  'obbbbbbbbbbbbbbo',
  'oddddddddddddddo',
  'oooooooooooooooo',
];
/** The mimic awake: the lid snaps up on teeth and a red tongue. */
const MIMIC_OPEN = [
  'oooo........oooo',
  'obbo........obbo',
  'oblbooooooooblbo',
  'obbotototototbbo',
  'obbbrrrrrrrrrbbo',
  'obbbrrrtrrrrrbbo',
  'oyotototototoyoo',
  'obbbbbbbbbbbbbbo',
  'obbbbbbbbbbbbbbo',
  'obbbbbbbbbbbbbbo',
  'oddddddddddddddo',
  'oooooooooooooooo',
];
export const MIMIC_FALLBACK: FallbackSet = {
  palette: CHEST_PALETTE,
  anims: {
    sleep: loop([CHEST_CLOSED], 1),
    hop: loop([MIMIC_OPEN, CHEST_CLOSED], 6),
    die: once([MIMIC_OPEN, CHEST_CLOSED, rows(16, ['oooooooooooooo'])], 8),
  },
};

/** Props drawn as sprites (the rest are tiles of the zone's tileset). Frames stand on the bottom of the prop's tile. */
export const PROP_FALLBACK: Record<string, FallbackSet> = {
  chest: { palette: CHEST_PALETTE, anims: { closed: loop([CHEST_CLOSED], 1), open: loop([CHEST_OPEN], 1) } },
};

/** The treasure guardian: a gilded suit of armour, 14 x 28 px like its body. */
const GUARDIAN_TOP = [
  '..oooooo..',
  '.oyyyyyyo.',
  'oyyyyyyyyo',
  'oyyoeeoyyo',
  'oyyyyyyyyo',
  '.oyyooyyo.',
  '..oyyyyo..',
  '.oooooooo.',
];
const GUARDIAN_BODY_ROWS = [
  'ooyyoggggoyyoo',
  'oyyyoggggoyyyo',
  'oygyogyygoygyo',
  'oggyoggggoyggo',
  'oggyoyyyyoyggo',
  'ogg.oggggo.ggo',
  'oog.oyyyyo.goo',
  '.oo.oggggo.oo.',
  '....oyyyyo....',
  '....oggggo....',
];
const GUARDIAN_LEGS_A = ['..oggo.oggo..', '..oggo.oggo..', '..oggo.oggo..', '..oyyo.oyyo..', '.oyyyo.oyyyo.', '.oooooo.oooooo'];
const GUARDIAN_LEGS_B = ['..oggo.oggo..', '..oggo..oggo.', '..oggo..oggo.', '..oyyo..oyyo.', '.oyyyo..oyyyo', '.oooooo..ooooo'];
const GUARDIAN_FRAME = (legs: string[]): string[] => rows(14, [...GUARDIAN_TOP, ...GUARDIAN_BODY_ROWS, ...legs, ...legs.slice(0, 4)]);
export const GUARDIAN_FALLBACK: FallbackSet = {
  palette: { o: OUTLINE, g: 0x6a6e82ff, y: 0xf0c840ff, e: 0xc03030ff },
  anims: {
    walk: loop([GUARDIAN_FRAME(GUARDIAN_LEGS_A), GUARDIAN_FRAME(GUARDIAN_LEGS_B)], 4),
    die: once([GUARDIAN_FRAME(GUARDIAN_LEGS_A), rows(14, ['oooooooooo'])], 8),
  },
};

/** The thief: a hooded runner with a sack over his shoulder, 12 x 24 px like his body. */
const THIEF_UP = [
  '...oooo...',
  '..okkkko..',
  '.okkkkkko.',
  '.okkeekko.',
  '.okkkkkko.',
  '..okkkko..',
  '.ookkkkoo.',
  'oppokkkkko',
  'opppokkkko',
  'opppokkkko',
  'oppppkkkko',
  'oppokkkkko',
  '.ookkkkkko',
  '..okkkkko.',
  '..okkkkko.',
  '..okkkkko.',
  '..okkkkko.',
  '..oookkoo.',
];
const THIEF_LEGS_A = ['..okko.okko.', '..okko.okko.', '.okko...okko', '.okko...okko', 'ookko...okko', 'ooo.....oooo'];
const THIEF_LEGS_B = ['...okkkko...', '...okkkko...', '...okoookko.', '...okoookko.', '..ookoookoo.', '..ooo..ooo..'];
const THIEF_FRAME = (legs: string[]): string[] => rows(12, [...THIEF_UP, ...legs]);
export const THIEF_FALLBACK: FallbackSet = {
  palette: { o: OUTLINE, k: 0x3a3a52ff, e: 0xf0e060ff, p: 0x8a6a3aff },
  anims: {
    perch: loop([THIEF_FRAME(THIEF_LEGS_B)], 1),
    run: loop([THIEF_FRAME(THIEF_LEGS_A), THIEF_FRAME(THIEF_LEGS_B)], 10),
    die: once([THIEF_FRAME(THIEF_LEGS_B), rows(12, ['oooooooo'])], 8),
  },
};

/** Sheet name to fallback, for the enemies, the boss and the items. */
export const FALLBACK_SETS: Record<string, FallbackSet> = {
  hollow: HOLLOW_FALLBACK,
  bellbat: BELLBAT_FALLBACK,
  censer: CENSER_FALLBACK,
  fiend: FIEND_FALLBACK,
  mimic: MIMIC_FALLBACK,
  guardian: GUARDIAN_FALLBACK,
  thief: THIEF_FALLBACK,
  warden: WARDEN_FALLBACK,
  items: ITEMS_FALLBACK,
};

/** Index of the frame shown `elapsed` ticks after the start, looping or holding the last. */
export function fallbackFrameIndex(a: Pick<FallbackAnim, 'frames' | 'fps' | 'loop'>, elapsed: number): number {
  const n = a.frames.length;
  const step = Math.floor((Math.max(0, elapsed) * a.fps) / 60);
  return a.loop ? step % n : Math.min(step, n - 1);
}

/**
 * Draws a frame with its top left at (`x0`, `y0`) in the pixel units of `r`. `flipX` mirrors it
 * within its own width; `white` paints every pixel white (hit flash). Runs of one colour become
 * one rectangle.
 */
export function drawFallbackFrame(
  r: Renderer,
  frame: string[],
  palette: Record<string, number>,
  flipX: boolean,
  x0: number,
  y0: number,
  white = false,
  actor = false,
): void {
  for (let j = 0; j < frame.length; j++) {
    const line = frame[j];
    let i = 0;
    while (i < line.length) {
      const ch = line[i];
      let n = 1;
      while (i + n < line.length && line[i + n] === ch) n++;
      const colour = palette[ch];
      if (colour !== undefined) {
        const x = flipX ? x0 + line.length - i - n : x0 + i;
        r.rect(x, y0 + j, n, 1, white ? 0xffffffff : colour, actor);
      }
      i += n;
    }
  }
}
