import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { noAssets } from '../../src/render/assets';
import {
  drawBoss,
  drawEnemies,
  drawPickups,
  drawProjectiles,
  pickupBob,
  projectileAnimation,
} from '../../src/render/entity-draw';
import {
  BOSS_ANIMATIONS,
  createEntityAnim,
  DEATH_ANIMATION,
  ENEMY_ANIMATIONS,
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
import { BOSS_H, BOSS_WEAK_Y } from '../../src/sim/tuning';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sheetJson = (name: string): Record<string, any> => JSON.parse(readFileSync(`assets/sprites/${name}.json`, 'utf8'));

const animationNames = (name: string): string[] => Object.keys(sheetJson(name).animations);

describe('state to animation tables', () => {
  it('cover every enemy state of the simulation, for the kind that has it', () => {
    expect([...ENEMY_KINDS].sort()).toEqual(Object.keys(ENEMY_ANIMATIONS).sort());
    const covered = new Set(Object.values(ENEMY_ANIMATIONS).flatMap((t) => Object.keys(t)));
    expect([...covered].sort()).toEqual([...ENEMY_STATES].sort());
  });

  it('name animations that exist in the sheet JSON and in the fallback', () => {
    for (const [kind, table] of Object.entries(ENEMY_ANIMATIONS)) {
      for (const n of [...Object.values(table), DEATH_ANIMATION]) {
        expect(animationNames(kind), `${kind} sheet ${n}`).toContain(n);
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
      kind: 'spear',
      body: { x: 256 * 20, y: 256 * 20, w: 256 * 16, h: 256 * 3, vx: 0, vy: 0, onGround: false, onLadder: false },
      dir: 1,
      state: 'fly',
      timer: 0,
      owner: 'hero',
      hits: [],
    });
    drawProjectiles(r, w, 0, 0);
    expect(rects.length).toBeGreaterThan(3);
    expect(Math.min(...rects.map((x) => x[0]))).toBeGreaterThanOrEqual(20);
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
