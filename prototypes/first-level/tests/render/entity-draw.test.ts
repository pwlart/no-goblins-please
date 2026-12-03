import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { noAssets, type Assets } from '../../src/render/assets';
import {
  cellOrigin,
  drawBoss,
  drawEnemies,
  drawPickups,
  drawProjectiles,
  pickupBob,
  projectileAnimation,
  spearQuiver,
} from '../../src/render/entity-draw';
import {
  BOSS_ANIMATIONS,
  createEntityAnim,
  DEATH_ANIMATION,
  ENEMY_ANIMATIONS,
  resetEntityAnim,
  updateEntityAnim,
} from '../../src/render/entity-anim';
import {
  FALLBACK_SETS,
  fallbackFrameIndex,
  PROJECTILE_FALLBACK,
  type FallbackSet,
} from '../../src/render/fallback-sprites';
import type { Renderer } from '../../src/render/gl';
import { parseSheetMeta } from '../../src/render/sprites';
import { BOSS_STATES, weakSpot } from '../../src/sim/boss';
import { ENEMY_KINDS, ENEMY_STATES } from '../../src/sim/enemies';
import { PROJECTILE_KINDS, PROJECTILE_STATES } from '../../src/sim/projectiles';
import { parseLevel } from '../../src/sim/level';
import { createWorld, step } from '../../src/sim/world';
import { captureDrawState, lerpDrawState } from '../../src/render/snapshot';
import { BOSS_H, BOSS_WEAK_Y, FLASK_BURN, FLASK_BURN_W, FLASK_SPREAD_W } from '../../src/sim/tuning';
import { toPx } from '../../src/sim/fixed';
import { A } from '../../src/sim/input';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sheetJson = (name: string): Record<string, any> => JSON.parse(readFileSync(`assets/sprites/${name}.json`, 'utf8'));

const animationNames = (name: string): string[] => Object.keys(sheetJson(name).animations);

/** Kinds with code-drawn art only, until they get sheets. */
const SHEETLESS = ['mimic', 'guardian', 'thief'];

describe('state to animation tables', () => {
  it('cover every enemy state of the simulation, for the kind that has it', () => {
    expect([...ENEMY_KINDS].sort()).toEqual(Object.keys(ENEMY_ANIMATIONS).sort());
    const covered = new Set(Object.values(ENEMY_ANIMATIONS).flatMap((t) => Object.keys(t)));
    expect([...covered].sort()).toEqual([...ENEMY_STATES].sort());
  });

  it('name animations that exist in the sheet JSON and in the fallback', () => {
    for (const [kind, table] of Object.entries(ENEMY_ANIMATIONS)) {
      for (const n of [...Object.values(table), DEATH_ANIMATION]) {
        if (!SHEETLESS.includes(kind)) expect(animationNames(kind), `${kind} sheet ${n}`).toContain(n);
        expect(Object.keys(FALLBACK_SETS[kind].anims), `${kind} fallback ${n}`).toContain(n);
      }
    }
  });

  it('map every boss state, and the two slam animations, into the sheet and the fallback', () => {
    expect(Object.keys(BOSS_ANIMATIONS).sort()).toEqual([...BOSS_STATES].sort());
    const names = [...Object.values(BOSS_ANIMATIONS).filter((n): n is string => n !== null), 'slam-windup'];
    for (const n of names) {
      expect(animationNames('warden')).toContain(n);
      expect(Object.keys(FALLBACK_SETS.warden.anims)).toContain(n);
    }
  });

  it('have item animations for every pickup kind in the sheet and the fallback', () => {
    for (const n of ['armour', 'knives', 'flask', 'sickle', 'chicken']) {
      expect(animationNames('items')).toContain(n);
      expect(Object.keys(FALLBACK_SETS.items.anims)).toContain(n);
    }
  });

  it('draw the lure as the chicken, tumbling in flight and still at rest', () => {
    const anims = PROJECTILE_FALLBACK.lure.anims;
    expect(anims.fly.frames.length).toBeGreaterThan(1);
    expect(anims.rest.frames).toHaveLength(1);
    expect(anims.rest.frames[0]).toEqual(anims.fly.frames[0]);
    expect(projectileAnimation('lure', 'rest')).toBe('rest');
    expect(projectileAnimation('lure', 'fly')).toBe('fly');
  });

  it('give every projectile kind and state a fallback animation', () => {
    for (const kind of PROJECTILE_KINDS) {
      for (const state of PROJECTILE_STATES) {
        expect(Object.keys(PROJECTILE_FALLBACK[kind].anims)).toContain(projectileAnimation(kind, state));
      }
    }
  });
});

function checkSet(name: string, set: FallbackSet): void {
  for (const [anim, a] of Object.entries(set.anims)) {
    const w = a.frames[0][0].length;
    const h = a.frames[0].length;
    expect(a.frames.length, `${name}/${anim}`).toBeGreaterThan(0);
    for (const [i, f] of a.frames.entries()) {
      expect(f.length, `${name}/${anim}#${i} height`).toBe(h);
      for (const row of f) {
        expect(row.length, `${name}/${anim}#${i} row width`).toBe(w);
        for (const ch of row) {
          expect(ch === '.' || ch in set.palette, `${name}/${anim}#${i} letter ${ch}`).toBe(true);
        }
      }
    }
  }
}

describe('fallback sprites', () => {
  it('have consistent row lengths and only palette letters', () => {
    for (const [name, set] of Object.entries(FALLBACK_SETS)) checkSet(name, set);
    for (const [name, set] of Object.entries(PROJECTILE_FALLBACK)) checkSet(name, set);
  });

  it('draw the Warden as large as its simulation body', () => {
    expect(FALLBACK_SETS.warden.anims.idle.frames[0].length).toBe(BOSS_H);
    expect(FALLBACK_SETS.warden.anims.idle.frames[0][0].length).toBe(40);
  });

  it('draw projectile frames as large as their bodies', () => {
    const size = (k: string, a = 'fly'): number[] => [
      PROJECTILE_FALLBACK[k].anims[a].frames[0][0].length,
      PROJECTILE_FALLBACK[k].anims[a].frames[0].length,
    ];
    expect(size('spear')).toEqual([16, 3]);
    expect(size('knives')).toEqual([10, 3]);
    expect(size('flask')).toEqual([6, 6]);
    expect(size('flask', 'burn')).toEqual([24, 10]);
    expect(size('sickle')).toEqual([10, 10]);
    expect(size('ember')).toEqual([6, 6]);
    expect(size('shockwave')).toEqual([16, 10]);
    expect(size('shard')).toEqual([6, 6]);
  });

  it('turn the sickle in four steps, every 4 ticks', () => {
    const a = PROJECTILE_FALLBACK.sickle.anims.fly;
    expect(a.frames).toHaveLength(4);
    expect(new Set(a.frames.map((f) => f.join('\n'))).size).toBe(4);
    expect([0, 4, 8, 12, 16].map((t) => fallbackFrameIndex(a, t))).toEqual([0, 1, 2, 3, 0]);
  });
});

describe('the Warden art against the simulation weak spot', () => {
  it('has its core within the simulation weak spot box (offset 5 px across, 4 px up)', () => {
    const art = sheetJson('warden').weakSpot.x1 as [number, number];
    // The sim's weak spot centre relative to the anchor (bottom centre of the body): x 0, 54 px up.
    const simY = -(BOSS_H - BOSS_WEAK_Y);
    expect(art[0]).toBe(5);
    expect(art[1] - simY).toBe(-4);
    // Hits are judged by height only, and the 16 x 16 box still contains the art's core centre.
    expect(Math.abs(art[1] - simY)).toBeLessThan(8);
  });
});

describe('sheet metadata', () => {
  it('parses for every enemy sheet and the items', () => {
    for (const n of ['hollow', 'bellbat', 'censer', 'fiend', 'warden', 'items']) {
      expect(parseSheetMeta(sheetJson(n), 1)).toBeDefined();
    }
  });
});

describe('pickup bob', () => {
  it('is 0 or 1 pixel and changes slowly', () => {
    const v = Array.from({ length: 200 }, (_, t) => pickupBob(t, 0));
    expect(new Set(v)).toEqual(new Set([0, 1]));
    expect(v.filter((x, i) => i > 0 && x !== v[i - 1]).length).toBeLessThan(8);
  });
});

/** A renderer that records its rects. */
function recorder(density: 1 | 2 = 1): { r: Renderer; rects: number[][] } {
  const rects: number[][] = [];
  const r = {
    density,
    grid: { w: 320 * density, h: 180 * density },
    view: { w: 320, h: 180 },
    rect: (x: number, y: number, w: number, h: number, c: number) => rects.push([x, y, w, h, c]),
    sprite: () => undefined,
  } as unknown as Renderer;
  return { r, rects };
}

const SIM = { jumpMode: 'fixed' } as const;
const ROOM = ['---', '#########################', '#.P....v..c..F..........#', '#.......................#', '#########################'].join('\n');
const ARENA = ['---', '###########', '#PA.k....W#', '#....L....#', '###########'].join('\n');

describe('drawing without assets', () => {
  it('draws code-drawn sprites for enemies and nothing in greybox colours', () => {
    const w = createWorld(parseLevel(ROOM), 1, SIM);
    for (let i = 0; i < 3; i++) step(w, 0);
    expect(w.enemies.length).toBeGreaterThan(0);
    const { r, rects } = recorder();
    const st = createEntityAnim();
    updateEntityAnim(st, w);
    drawEnemies(r, w, noAssets(), st, 0, 0);
    expect(rects.length).toBeGreaterThan(30);
    const colours = new Set(rects.map((x) => x[4]));
    // Pixel art has an outline and several shades, unlike a single greybox box.
    expect(colours.size).toBeGreaterThanOrEqual(8);
  });

  it('draws pickups, the boss and projectiles', () => {
    const w = createWorld(parseLevel(ARENA), 1, SIM);
    const { r, rects } = recorder();
    drawPickups(r, w, noAssets(), 0, 0);
    expect(rects.length).toBeGreaterThan(10);
    rects.length = 0;
    const st = createEntityAnim();
    updateEntityAnim(st, w);
    drawBoss(r, w, noAssets(), st, 0, 0);
    expect(rects.length).toBeGreaterThan(20);
    rects.length = 0;
    w.projectiles.push({
      id: 1,
      kind: 'spear',
      body: { x: 256 * 20, y: 256 * 20, w: 256 * 16, h: 256 * 3, vx: 0, vy: 0, onGround: false, onLadder: false },
      dir: 1,
      state: 'fly',
      timer: 0,
      owner: 'hero',
      volley: 0,
      hits: [],
    });
    drawProjectiles(r, w, 0, 0);
    expect(rects.length).toBeGreaterThan(3);
    expect(Math.min(...rects.map((x) => x[0]))).toBeGreaterThanOrEqual(20);
  });

  it('draws bodies between two ticks when it is given a draw state, and at the tick without or at alpha 1', () => {
    const w = createWorld(parseLevel(ROOM), 1, SIM);
    for (let i = 0; i < 3; i++) step(w, 0);
    const st = createEntityAnim();
    updateEntityAnim(st, w);
    const prev = captureDrawState(w, { x: 0, y: 0 });
    for (const e of w.enemies) e.body.x += 8 * 256;
    const cur = captureDrawState(w, { x: 0, y: 0 });
    const minX = (ds?: ReturnType<typeof captureDrawState>): number => {
      const { r, rects } = recorder();
      drawEnemies(r, w, noAssets(), st, 0, 0, ds);
      return Math.min(...rects.map((x) => x[0]));
    };
    const now = minX();
    expect(minX(lerpDrawState(prev, cur, 1))).toBe(now);
    expect(minX(lerpDrawState(prev, cur, 0))).toBe(now - 8);
    expect(minX(lerpDrawState(prev, cur, 0.5))).toBe(now - 4);
  });

  it('starts a corpse where an enemy dies and removes it after the death animation', () => {
    const w = createWorld(parseLevel(ROOM), 1, SIM);
    for (let i = 0; i < 3; i++) step(w, 0);
    const st = createEntityAnim();
    updateEntityAnim(st, w);
    const e = w.enemies[0];
    const gone = e.body;
    w.enemies = [];
    w.tick++;
    w.events = [{ type: 'enemyDie', x: gone.x + (gone.w >> 1), y: gone.y + (gone.h >> 1), data: 0 }];
    updateEntityAnim(st, w);
    expect(st.corpses).toHaveLength(1);
    expect(st.corpses[0].kind).toBe(e.kind);
    expect(st.corpses[0].y).toBe(gone.y + gone.h);
    w.events = [];
    w.tick += 200;
    updateEntityAnim(st, w);
    expect(st.corpses).toHaveLength(0);
  });
});

describe('density 2', () => {
  it('places a cell by its anchor, scaled, for both facings', () => {
    const anchor: [number, number] = [10, 30];
    const cell: [number, number] = [34, 36];
    // x2 art at density 2: scale 1, the world position is doubled.
    expect(cellOrigin(anchor, cell, 100, 50, 1, 2, 1)).toEqual({ x: 190, y: 70 });
    expect(cellOrigin(anchor, cell, 100, 50, -1, 2, 1)).toEqual({ x: 200 - 24, y: 70 });
    // x1 art at density 2: scale 2 enlarges the cell and its anchor.
    expect(cellOrigin(anchor, cell, 100, 50, 1, 2, 2)).toEqual({ x: 180, y: 40 });
    expect(cellOrigin(anchor, cell, 100, 50, -1, 2, 2)).toEqual({ x: 200 - 48, y: 40 });
    // Density 1 is the plain world position.
    expect(cellOrigin(anchor, cell, 100, 50, 1, 1, 1)).toEqual({ x: 90, y: 20 });
  });

  it('draws code-drawn sprites shifted by the whole layer camera', () => {
    const w = createWorld(parseLevel(ROOM), 1, SIM);
    for (let i = 0; i < 3; i++) step(w, 0);
    const st = createEntityAnim();
    updateEntityAnim(st, w);
    const base = recorder(2);
    drawEnemies(base.r, w, noAssets(2), st, 0, 0);
    const k = 7;
    const moved = recorder(2);
    drawEnemies(moved.r, w, noAssets(2), st, 2 * k, 2 * k);
    expect(moved.rects).toHaveLength(base.rects.length);
    expect(base.rects.length).toBeGreaterThan(30);
    // A world pixel is 2 layer pixels; camera 2k layer pixels = k world pixels = 2k layer pixels of shift.
    base.rects.forEach((q, i) => {
      expect(moved.rects[i].slice(0, 2)).toEqual([q[0] - 2 * k, q[1] - 2 * k]);
      expect(moved.rects[i].slice(2)).toEqual(q.slice(2));
    });
    // Sizes are doubled against density 1.
    const one = recorder(1);
    drawEnemies(one.r, w, noAssets(1), st, 0, 0);
    expect(base.rects.map((q) => q[2])).toEqual(one.rects.map((q) => q[2] * 2));
  });
});

describe('corpses', () => {
  it('give two enemies of different kinds dying in one tick their own kinds', () => {
    const w = createWorld(parseLevel(ROOM), 1, SIM);
    for (let i = 0; i < 3; i++) step(w, 0);
    const bat = w.enemies.find((e) => e.kind === 'bellbat')!;
    const fiend = w.enemies.find((e) => e.kind === 'fiend')!;
    expect(bat && fiend).toBeTruthy();
    const st = createEntityAnim();
    updateEntityAnim(st, w);
    const mid = (b: typeof bat.body) => ({ x: b.x + (b.w >> 1), y: b.y + (b.h >> 1) });
    // Both events carry the fiend's position: the second must not reuse the first match.
    const ef = mid(fiend.body);
    w.enemies = w.enemies.filter((e) => e !== bat && e !== fiend);
    w.tick++;
    w.events = [
      { type: 'enemyDie', ...ef, data: 0 },
      { type: 'enemyDie', ...ef, data: 0 },
    ];
    updateEntityAnim(st, w);
    expect(st.corpses.map((c) => c.kind)).toEqual(['fiend', 'bellbat']);
  });

  it('are all dropped when a new world starts, also without a tick going back', () => {
    const w = createWorld(parseLevel(ROOM), 1, SIM);
    for (let i = 0; i < 3; i++) step(w, 0);
    const st = createEntityAnim();
    updateEntityAnim(st, w);
    st.corpses.push({ kind: 'hollow', dir: 1, x: 0, y: 0, start: 0, ticks: 99999 });
    resetEntityAnim(st);
    expect(st.corpses).toEqual([]);
    expect(st.enemies.size).toBe(0);
    expect(st.tick).toBe(0);
  });
});

describe('stuck spears', () => {
  it('look different from flying spears: the tip is in the wall', () => {
    const fly = PROJECTILE_FALLBACK.spear.anims[projectileAnimation('spear', 'fly')].frames[0];
    const stuck = PROJECTILE_FALLBACK.spear.anims[projectileAnimation('spear', 'stuck')].frames[0];
    expect(stuck).not.toEqual(fly);
    expect(stuck.every((l) => l.endsWith('....'))).toBe(true);
    expect(fly.some((l) => l.endsWith('mmo'))).toBe(true);
  });

  it('quiver for a few ticks, then rest', () => {
    const q = Array.from({ length: 12 }, (_, t) => spearQuiver(t));
    expect(q).toEqual([0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 0, 0]);
  });

  it('are drawn shifted while quivering and still afterwards', () => {
    const w = createWorld(parseLevel(ROOM), 1, SIM);
    const spear = (timer: number) => ({
      id: 2,
      kind: 'spear' as const,
      body: { x: 256 * 40, y: 256 * 40, w: 256 * 16, h: 256 * 3, vx: 0, vy: 0, onGround: false, onLadder: false },
      dir: 1 as const,
      state: 'stuck' as const,
      timer,
      owner: 'hero' as const,
      volley: 0,
      hits: [],
    });
    const draw = (timer: number): number[][] => {
      w.projectiles = [spear(timer)];
      const rec = recorder();
      drawProjectiles(rec.r, w, 0, 0);
      return rec.rects;
    };
    const fresh = draw(120);
    const shaking = draw(118);
    const rest = draw(100);
    expect(shaking[0][1]).toBe(fresh[0][1] + 1);
    expect(rest[0][1]).toBe(fresh[0][1]);
  });
});

describe('burning fire', () => {
  /** A room with a floor: the hero throws a flask from the ground, and it bursts into fire on the floor. */
  const FLOOR = ['---', '#'.repeat(30), ...Array.from({ length: 6 }, () => '#'.padEnd(29, '.') + '#'), '#.P'.padEnd(29, '.') + '#', '#'.repeat(30)].join('\n');

  /** The columns (world px) the drawn flames cover, and the body's left and right edge in world px. */
  function drawnFire(w: ReturnType<typeof createWorld>): { covered: Set<number>; left: number; right: number; xs: number[] } {
    const { r, rects } = recorder();
    drawProjectiles(r, w, 0, 0);
    const fire = w.projectiles.find((p) => p.state === 'burn')!;
    const covered = new Set<number>();
    for (const [x, , wPx] of rects) for (let c = x; c < x + wPx; c++) covered.add(c);
    return { covered, left: toPx(fire.body.x), right: toPx(fire.body.x + fire.body.w), xs: rects.map((q) => q[0]) };
  }

  it('is drawn across the whole width of its body, from the first tick of the burn to the last, as it spreads', () => {
    const w = createWorld(parseLevel(FLOOR), 1, SIM);
    w.weapon = 'flask';
    step(w, A.Throw);
    for (let i = 0; i < 120 && !w.projectiles.some((p) => p.state === 'burn'); i++) step(w, 0);
    const widths: number[] = [];
    while (w.projectiles.some((p) => p.state === 'burn')) {
      const { covered, left, right, xs } = drawnFire(w);
      widths.push(right - left);
      // Every column of the body has flames, and nothing is drawn outside it.
      for (let c = left; c < right; c++) expect(covered.has(c), `column ${c} of ${left} to ${right}`).toBe(true);
      expect(Math.min(...xs)).toBe(left);
      expect(Math.max(...covered)).toBe(right - 1);
      step(w, 0);
    }
    // The first and the last tick of the burn: FLASK_BURN_W and FLASK_SPREAD_W.
    expect(widths[0]).toBe(FLASK_BURN_W);
    expect(widths[widths.length - 1]).toBe(FLASK_SPREAD_W);
    expect(widths).toHaveLength(FLASK_BURN);
  });

  it('keeps its pixel art: only the fire palette, and more flame tongues as it spreads', () => {
    const fireAt = (wPx: number): number[][] => {
      const w = createWorld(parseLevel(ROOM), 1, SIM);
      w.projectiles = [
        {
          id: 1,
          kind: 'flask',
          body: { x: 256 * 40, y: 256 * 40, w: 256 * wPx, h: 256 * 10, vx: 0, vy: 0, onGround: true, onLadder: false },
          dir: 1,
          state: 'burn',
          timer: 30,
          owner: 'hero',
          volley: 1,
          hits: [],
        },
      ];
      const { r, rects } = recorder();
      drawProjectiles(r, w, 0, 0);
      return rects;
    };
    const palette = new Set(Object.values(PROJECTILE_FALLBACK.flask.palette));
    for (const width of [FLASK_BURN_W, 36, FLASK_SPREAD_W]) {
      const rects = fireAt(width);
      for (const q of rects) expect(palette.has(q[4]), `colour ${q[4].toString(16)}`).toBe(true);
      // The top rows hold separate tongues, not one flat block.
      const top = rects.filter((q) => q[1] <= 42);
      expect(top.length, `tongues at ${width} px`).toBeGreaterThanOrEqual(2);
      // Wider fire, more tongues.
      if (width === FLASK_SPREAD_W) expect(top.length).toBeGreaterThan(fireAt(FLASK_BURN_W).filter((q) => q[1] <= 42).length);
    }
  });
});

describe('which draws count as actors (light capped and cooled)', () => {
  /** A renderer that records the actor mark of every rect and sprite. */
  function marks(): { r: Renderer; rects: boolean[]; sprites: boolean[] } {
    const rects: boolean[] = [];
    const sprites: boolean[] = [];
    const r = {
      density: 1,
      grid: { w: 320, h: 180 },
      view: { w: 320, h: 180 },
      rect: (_x: number, _y: number, _w: number, _h: number, _c: number, actor?: boolean) => rects.push(actor === true),
      sprite: (...a: unknown[]) => sprites.push(a[11] === true),
    } as unknown as Renderer;
    return { r, rects, sprites };
  }
  /** Assets with an art sheet for the given names (a cell of 16 px with every animation). */
  function artFor(names: string[], world: ReturnType<typeof createWorld>): Assets {
    const sheets: Assets['sheets'] = {};
    for (const n of names) {
      const animations: Record<string, { frames: number[]; fps: number; loop: boolean }> = {};
      for (const anim of [...Object.values(ENEMY_ANIMATIONS).flatMap((t) => Object.values(t)), ...Object.keys(BOSS_ANIMATIONS), 'knives', 'armour']) {
        animations[anim] = { frames: [0], fps: 1, loop: true };
      }
      for (const k of world.pickups.map((p) => p.kind)) animations[k] = { frames: [0], fps: 1, loop: false };
      sheets[n] = { tex: {} as never, meta: { cell: [16, 16], anchor: [8, 16], grid: { columns: 1, rows: 1 }, animations } };
    }
    return { density: 1, sheets };
  }

  it('marks enemies and the boss, not pickups, in the code-drawn fallback', () => {
    const w = createWorld(parseLevel(ROOM), 1, SIM);
    for (let i = 0; i < 3; i++) step(w, 0);
    const st = createEntityAnim();
    updateEntityAnim(st, w);
    const e = marks();
    drawEnemies(e.r, w, noAssets(), st, 0, 0);
    expect(e.rects.length).toBeGreaterThan(0);
    expect(e.rects.every(Boolean)).toBe(true);
    const arena = createWorld(parseLevel(ARENA), 1, SIM);
    const bst = createEntityAnim();
    updateEntityAnim(bst, arena);
    const b = marks();
    drawBoss(b.r, arena, noAssets(), bst, 0, 0);
    expect(b.rects.length).toBeGreaterThan(0);
    expect(b.rects.every(Boolean)).toBe(true);
    const p = marks();
    drawPickups(p.r, arena, noAssets(), 0, 0);
    expect(p.rects.length).toBeGreaterThan(0);
    expect(p.rects.some(Boolean)).toBe(false);
  });

  it('marks enemies and the boss, not pickups, when they come from a sheet', () => {
    const w = createWorld(parseLevel(ROOM), 1, SIM);
    for (let i = 0; i < 3; i++) step(w, 0);
    const st = createEntityAnim();
    updateEntityAnim(st, w);
    const e = marks();
    drawEnemies(e.r, w, artFor([...ENEMY_KINDS], w), st, 0, 0);
    expect(e.sprites.length).toBeGreaterThan(0);
    expect(e.sprites.every(Boolean)).toBe(true);
    const arena = createWorld(parseLevel(ARENA), 1, SIM);
    const bst = createEntityAnim();
    updateEntityAnim(bst, arena);
    const b = marks();
    drawBoss(b.r, arena, artFor(['warden'], arena), bst, 0, 0);
    expect(b.sprites.length).toBeGreaterThan(0);
    expect(b.sprites.every(Boolean)).toBe(true);
    const p = marks();
    drawPickups(p.r, arena, artFor(['items'], arena), 0, 0);
    expect(p.sprites.length).toBeGreaterThan(0);
    expect(p.sprites.some(Boolean)).toBe(false);
  });

  it('leaves projectiles unmarked', () => {
    const w = createWorld(parseLevel(ARENA), 1, SIM);
    w.projectiles.push({
      id: 1,
      kind: 'spear',
      body: { x: 256 * 20, y: 256 * 20, w: 256 * 16, h: 256 * 3, vx: 0, vy: 0, onGround: false, onLadder: false },
      dir: 1,
      state: 'fly',
      timer: 0,
      owner: 'hero',
      volley: 0,
      hits: [],
    });
    const m = marks();
    drawProjectiles(m.r, w, 0, 0);
    expect(m.rects.length).toBeGreaterThan(0);
    expect(m.rects.some(Boolean)).toBe(false);
  });
});
