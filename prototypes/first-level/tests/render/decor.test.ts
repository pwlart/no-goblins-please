import { describe, expect, it } from 'vitest';
import { noAssets } from '../../src/render/assets';
import {
  bucketSplash,
  BUCKET_SPLASH_TICKS,
  createBucketMemory,
  createNodState,
  createSlugMemory,
  decorFor,
  drainCoinAt,
  drawDecor,
  noteSpawn,
  owlHeadTurn,
  rockWobble,
  runeGlow,
  slugRetreat,
  statueCrumble,
  type Decor,
} from '../../src/render/decor';
import { createLightsOut, collectLights, isOut, updateLightsOut, type LightDecor } from '../../src/render/light';
import { mirrorFrame, recordHeroFrame, type HeroSnap } from '../../src/render/hero-anim';
import { SUB, toPx } from '../../src/sim/fixed';
import { createHero } from '../../src/sim/hero';
import type { Projectile } from '../../src/sim/projectiles';
import { createWorld, hashWorld, type World } from '../../src/sim/world';
import type { Renderer, Tex } from '../../src/render/gl';
import { parseLevel, T, zoneAt, type Level } from '../../src/sim/level';

/** A floor of two solid rows under open air, 160 tiles long; the zones change along it. */
function longLevel(zones: string): Level {
  const rows = ['.'.repeat(160), '.'.repeat(160), '.'.repeat(160), '.'.repeat(160), '.'.repeat(160), '#'.repeat(160), '#'.repeat(160)];
  return parseLevel([`zones: ${zones}`, '---', ...rows].join('\n'));
}

describe('crimson ivy and banners', () => {
  const level = longLevel('gate:0, cloister:40, shrine:80, bridge:100, arena:130');
  const decor = decorFor(level);
  const of = (k: string): Decor[] => decor.filter((d) => d.kind === k);
  const solid = (tx: number, ty: number): boolean => tx >= 0 && ty >= 0 && tx < level.w && ty < level.h && level.tiles[ty * level.w + tx] === T.Solid;

  it('is deterministic', () => {
    expect(decorFor(level)).toEqual(decor);
  });

  it('puts ivy over the top of walls in the monastery zones only', () => {
    expect(of('ivy').length).toBeGreaterThan(10);
    for (const d of of('ivy')) {
      expect(['gate', 'cloister', 'shrine']).toContain(zoneAt(level, Math.floor(d.x / 16)));
      expect(d.variant).toBeGreaterThanOrEqual(0);
      expect(d.variant).toBeLessThan(8);
      // Over a wall top: the tile under its edge is solid and the one above is open.
      if (d.variant < 4) {
        expect(solid(Math.floor(d.x / 16), d.y / 16)).toBe(true);
        expect(solid(Math.floor(d.x / 16), d.y / 16 - 1)).toBe(false);
      }
    }
  });

  it('hangs ivy from undersides: the wall above the edge, open air below it', () => {
    const roof = parseLevel(['zones: gate:0', '---', '.'.repeat(60), '#'.repeat(60), '.'.repeat(60), '.'.repeat(60), '#'.repeat(60)].join('\n'));
    const hung = decorFor(roof).filter((d) => d.kind === 'ivy' && d.variant >= 4);
    expect(hung.length).toBeGreaterThan(3);
    for (const d of hung) {
      const tx = Math.floor(d.x / 16);
      expect(roof.tiles[(d.y / 16 - 1) * roof.w + tx]).toBe(T.Solid);
      expect(roof.tiles[(d.y / 16) * roof.w + tx]).toBe(T.Empty);
    }
  });

  it('stands banners on the floor with air around the pole, spaced apart, in the monastery only', () => {
    const banners = of('banner');
    expect(banners.length).toBeGreaterThan(3);
    for (const b of banners) {
      const tx = Math.floor(b.x / 16);
      const floorRow = b.y / 16;
      expect(['gate', 'cloister', 'shrine']).toContain(zoneAt(level, tx));
      expect(solid(tx, floorRow)).toBe(true);
      for (let k = 1; k <= 3; k++) expect(solid(tx, floorRow - 1 - k)).toBe(false);
      expect(b.variant === 0 || b.variant === 1).toBe(true);
    }
    const cols = banners.map((b) => Math.floor(b.x / 16)).sort((a, b) => a - b);
    for (let i = 1; i < cols.length; i++) expect(cols[i] - cols[i - 1]).toBeGreaterThanOrEqual(6);
    expect(of('torch')).toHaveLength(0);
  });

  it('keeps banners away from marked torches', () => {
    const torchRow = '.'.repeat(40) + 'i' + '.'.repeat(39);
    const marked = parseLevel(['zones: gate:0', '---', '.'.repeat(80), '.'.repeat(80), torchRow, '.'.repeat(80), '.'.repeat(80), '#'.repeat(80), '#'.repeat(80)].join('\n'));
    const banners = decorFor(marked).filter((d) => d.kind === 'banner');
    expect(banners.length).toBeGreaterThan(0);
    for (const b of banners) expect(Math.abs(Math.floor(b.x / 16) - 40)).toBeGreaterThan(1);
  });

  it('draws ivy as one cell and a banner as a cloth on a pole of three cells, from inside the sheet', () => {
    for (const d of [1, 2] as const) {
      const sprites: { tex: Tex; sx: number; sy: number; sw: number; sh: number }[] = [];
      const r = {
        density: d,
        grid: { w: 320 * d, h: 180 * d },
        view: { w: 320, h: 180 },
        createTexture: (img: ImageData): Tex => ({ tex: {} as WebGLTexture, w: img.width, h: img.height }),
        sprite: (tex: Tex, sx: number, sy: number, sw: number, sh: number) => sprites.push({ tex, sx, sy, sw, sh }),
        rect: () => undefined,
      } as unknown as Renderer;
      const one: Decor[] = [{ kind: 'banner', x: 100, y: 96, variant: 1, flip: false }];
      drawDecor(r, level, noAssets(d), one, 0, 0, 0);
      // The pole's foot and middle, and the cloth.
      expect(sprites).toHaveLength(3);
      sprites.length = 0;
      const ivy: Decor[] = [{ kind: 'ivy', x: 100, y: 96, variant: 2, flip: true }];
      drawDecor(r, level, noAssets(d), ivy, 0, 0, 0);
      expect(sprites).toHaveLength(1);
      for (const s of sprites) {
        expect(s.sx + s.sw).toBeLessThanOrEqual(s.tex.w);
        expect(s.sy + s.sh).toBeLessThanOrEqual(s.tex.h);
      }
    }
  });
});

describe('the gate nods: owl, slugs, drainpipe', () => {
  const owl = { x: 100, y: 288 };

  it('the owl turns its head with the hero', () => {
    expect(owlHeadTurn(owl, 80)).toBe(-1);
    expect(owlHeadTurn(owl, 120)).toBe(1);
    expect(owlHeadTurn(owl, 100)).toBe(0);
    expect(owlHeadTurn(owl, 92)).toBe(0);
    expect(owlHeadTurn(owl, 108)).toBe(0);
    expect(owlHeadTurn(owl, 91)).toBe(-1);
    expect(owlHeadTurn(owl, 109)).toBe(1);
  });

  it('slugs pull back', () => {
    const slug = createSlugMemory(200, 288);
    expect(slugRetreat(slug, 0, 288, 0)).toBe(0);
    expect(slugRetreat(slug, 220, 288, 10)).toBe(1);
    expect(slugRetreat(slug, 232, 288, 11)).toBe(1);
    // He leaves: back out within 60 ticks, gradually.
    const mid = slugRetreat(slug, 400, 288, 41);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    expect(slugRetreat(slug, 400, 288, 71)).toBe(0);
    expect(slugRetreat(slug, 400, 288, 500)).toBe(0);
  });

  it('a coin tumbles now and then', () => {
    for (const pipe of [{ x: 280, y: 288 }, { x: 8, y: 288 }, { x: 1000, y: 100 }]) {
      let coins = 0;
      let visible = 0;
      let longest = 0;
      for (let t = 0; t < 3600; t++) {
        const c = drainCoinAt(pipe, t);
        expect(drainCoinAt(pipe, t)).toEqual(c);
        if (c) {
          visible++;
          if (visible === 1) coins++;
          longest = Math.max(longest, visible);
          expect(c.y).toBeLessThanOrEqual(pipe.y);
        } else visible = 0;
      }
      expect(coins).toBeGreaterThanOrEqual(2);
      expect(coins).toBeLessThanOrEqual(6);
      expect(longest).toBeLessThanOrEqual(40);
    }
  });

  it('no coin is a pickup: the world is unchanged', () => {
    const level = parseLevel(['zones: gate:0', '---', '.d.P..', '######'].join('\n'));
    const w = createWorld(level, 1, { jumpMode: 'fixed' });
    const before = JSON.stringify(w.pickups);
    for (let t = 0; t < 3600; t++) drainCoinAt({ x: 8, y: 16 }, t);
    expect(JSON.stringify(w.pickups)).toBe(before);
    expect(w.level.entities.map((e) => e.kind)).toEqual(['P']);
  });
});

describe('the cloister and crypt nods', () => {
  const door = { x: 200, y: 304 };

  it('the bucket splashes once per approach', () => {
    const mem = createBucketMemory();
    let tick = 0;
    const starts: number[] = [];
    const visit = (heroX: number): void => {
      if (bucketSplash(door, heroX, tick, mem) === 0) starts.push(tick);
      tick++;
    };
    // Walking in from the left, through the door tile and a little way out on the other side.
    for (let x = 100; x <= 230; x += 2) visit(x);
    expect(starts).toHaveLength(1);
    // Standing in the doorway for 300 ticks does not start a second.
    for (let i = 0; i < 300; i++) visit(door.x);
    expect(starts).toHaveLength(1);
    // Leaving 64 px and returning does.
    visit(door.x + 64);
    visit(door.x);
    expect(starts).toHaveLength(2);
    // Hanging about nearer than 64 px does not.
    for (let i = 0; i < 100; i++) visit(door.x + 40);
    visit(door.x);
    expect(starts).toHaveLength(2);
  });

  it('reports the splash age while it runs and -1 after', () => {
    const mem = createBucketMemory();
    expect(bucketSplash(door, 0, 0, mem)).toBe(-1);
    expect(bucketSplash(door, door.x, 1, mem)).toBe(0);
    expect(bucketSplash(door, door.x, 11, mem)).toBe(10);
    expect(bucketSplash(door, door.x, 1 + BUCKET_SPLASH_TICKS, mem)).toBe(-1);
  });

  it("the hero's health is untouched by the splash", () => {
    const level = parseLevel(['zones: cloister:0', '---', '.e.P..', '######'].join('\n'));
    const w = createWorld(level, 1, { jumpMode: 'fixed' });
    const before = hashWorld(w);
    const mem = createBucketMemory();
    for (let t = 0; t < 200; t++) bucketSplash({ x: 24, y: 32 }, 24, t, mem);
    expect(hashWorld(w)).toBe(before);
    expect(w.level.entities.map((e) => e.kind)).toEqual(['P']);
  });

  it('the statue crumbles when its spawner raises a Hollow', () => {
    const nods = createNodState();
    const statue: Decor = { kind: 'crumblingStatue', x: 168, y: 304, variant: 0, flip: false };
    const far: Decor = { kind: 'crumblingStatue', x: 400, y: 304, variant: 0, flip: false };
    const decor = [statue, far];
    expect(statueCrumble(nods, statue, 100)).toEqual({ stage: 'whole', age: 0 });
    // A spawner two tiles away does nothing.
    noteSpawn(nods, decor, 168 + 40, 304, 100);
    expect(statueCrumble(nods, statue, 101).stage).toBe('whole');
    // The one beside it: 30 ticks of crumbling, then rubble for good.
    noteSpawn(nods, decor, 168 - 16, 304, 120);
    expect(statueCrumble(nods, statue, 120)).toEqual({ stage: 'crumbling', age: 0 });
    expect(statueCrumble(nods, statue, 135)).toEqual({ stage: 'crumbling', age: 15 });
    expect(statueCrumble(nods, statue, 149).stage).toBe('crumbling');
    expect(statueCrumble(nods, statue, 150).stage).toBe('rubble');
    expect(statueCrumble(nods, statue, 9000).stage).toBe('rubble');
    // The other statue stood too far away.
    expect(statueCrumble(nods, far, 9000).stage).toBe('whole');
  });

  it('runes light near the hero', () => {
    const rune = { x: 300, y: 304 };
    expect(runeGlow(rune, 300)).toBe(1);
    expect(runeGlow(rune, 300 + 16)).toBe(1);
    expect(runeGlow(rune, 300 - 400)).toBe(0);
    expect(runeGlow(rune, 300 + 56)).toBe(0);
    const mid = runeGlow(rune, 300 + 36);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
    // Nearer is brighter, either side.
    expect(runeGlow(rune, 300 - 30)).toBeGreaterThan(runeGlow(rune, 300 - 40));
  });

  it('the mirror lags', () => {
    const trail: HeroSnap[] = [];
    const hero = createHero({ w: 4, h: 4, tiles: new Uint8Array(16) }, 2, 1);
    for (let t = 1; t <= 40; t++) {
      hero.facing = t < 20 ? 1 : -1;
      hero.body.x = t * 256;
      recordHeroFrame(trail, hero, { name: t < 30 ? 'run' : 'idle', startTick: t < 30 ? 1 : 30, variant: 'armour' }, t);
    }
    // Twelve ticks before tick 40 is tick 28: still running, still facing left (-1), flipped to the right.
    const m = mirrorFrame(trail)!;
    expect(m.tick).toBe(28);
    expect(m.name).toBe('run');
    expect(m.facing).toBe(1);
    expect(m.x).toBe(toPx(28 * 256 + (hero.body.w >> 1)));
    // A different delay reads further back; before the history reaches that far there is no reflection yet.
    expect(mirrorFrame(trail, 14)!.tick).toBe(26);
    expect(mirrorFrame(trail, 14)!.facing).toBe(1);
    expect(mirrorFrame(trail, 30)).toBeNull();
    expect(mirrorFrame(trail.slice(-5))).toBeNull();
    expect(mirrorFrame([])).toBeNull();
    // The history is bounded and starts over when the world's clock goes back.
    expect(trail.length).toBeLessThanOrEqual(16);
    recordHeroFrame(trail, hero, { name: 'idle', startTick: 0, variant: 'armour' }, 3);
    expect(trail).toHaveLength(1);
  });

  it('rocks wobble only near the hero', () => {
    const rock = { x: 120, y: 368 };
    let moved = 0;
    for (let t = 0; t < 120; t++) {
      expect(rockWobble(rock, 120 + 49, 368, t)).toBe(0);
      expect(rockWobble(rock, 120, 368 - 49, t)).toBe(0);
      expect(rockWobble(rock, 9999, 0, t)).toBe(0);
      const s = rockWobble(rock, 120 + 20, 368, t);
      expect(Math.abs(s)).toBeLessThanOrEqual(2);
      expect(Number.isInteger(s)).toBe(true);
      if (s !== 0) moved++;
    }
    expect(moved).toBeGreaterThan(30);
    // Deterministic: the same tick gives the same sway.
    expect(rockWobble(rock, 130, 368, 77)).toBe(rockWobble(rock, 130, 368, 77));
  });

  it('the new letters change neither tiles nor entities nor props of the level', () => {
    const plain = parseLevel(['zones: cloister:0', '---', '..P........', '###########'].join('\n'));
    const nodded = parseLevel(['zones: cloister:0', '---', '.eIUyQOP...', '###########'].join('\n'));
    // The nodded row has the P one tile further right, so compare what the letters leave behind.
    expect(nodded.tiles.slice(0, 11).every((t) => t === T.Empty)).toBe(true);
    expect(nodded.entities.map((e) => e.kind)).toEqual(plain.entities.map((e) => e.kind));
    expect(nodded.props).toEqual(plain.props);
    expect(nodded.decor.map((d) => d.kind)).toEqual(['e', 'I', 'U', 'y', 'Q', 'O']);
  });
});

describe('knives put out lights', () => {
  const torch: LightDecor = { kind: 'torch', x: 100, y: 80 };
  const candle: LightDecor = { kind: 'candle', x: 200, y: 80 };
  const decor: LightDecor[] = [torch, candle, { kind: 'grave', x: 300, y: 80 }];
  const shot = (kind: Projectile['kind'], x: number, y: number, state: Projectile['state'] = 'fly'): Projectile => ({
    id: 900,
    kind,
    body: { x: x * SUB, y: y * SUB, w: 8 * SUB, h: 2 * SUB, vx: 0, vy: 0, onGround: false, onLadder: false },
    dir: 1,
    state,
    timer: 0,
    owner: 'hero',
    volley: 0,
    hits: [],
  });
  const lit = (w: World, mem: ReturnType<typeof createLightsOut>, tick: number): number =>
    collectLights(w, w.level, decor, [], tick, undefined, mem).length;

  it('a knife through the flame puts a torch out, and it relights after 1800 ticks', () => {
    const level = parseLevel(['zones: cloister:0', '---', '.P....', '######'].join('\n'));
    const w = createWorld(level, 1, { jumpMode: 'fixed' });
    const mem = createLightsOut();
    const hashBefore = hashWorld(w);
    expect(lit(w, mem, 10)).toBe(2);
    // Near it but not in it.
    updateLightsOut(mem, [shot('knives', 100, 60)], decor, 10);
    expect(isOut(mem, 0, 10)).toBe(false);
    // Through it.
    updateLightsOut(mem, [shot('knives', 96, 79)], decor, 20);
    expect(isOut(mem, 0, 20)).toBe(true);
    expect(isOut(mem, 1, 20)).toBe(false);
    expect(lit(w, mem, 20)).toBe(1);
    expect(isOut(mem, 0, 20 + 1799)).toBe(true);
    expect(isOut(mem, 0, 20 + 1800)).toBe(false);
    expect(lit(w, mem, 20 + 1800)).toBe(2);
    expect(hashWorld(w)).toBe(hashBefore);
  });

  it('puts a candle out too, but not a spear, a sickle or a flask, and not a knife stuck in the wall', () => {
    const level = parseLevel(['zones: cloister:0', '---', '.P....', '######'].join('\n'));
    const w = createWorld(level, 1, { jumpMode: 'fixed' });
    for (const kind of ['spear', 'sickle', 'flask', 'golden'] as const) {
      const mem = createLightsOut();
      updateLightsOut(mem, [shot(kind, 98, 79), shot(kind, 198, 79)], decor, 5);
      expect(isOut(mem, 0, 5), kind).toBe(false);
      expect(isOut(mem, 1, 5), kind).toBe(false);
      expect(lit(w, mem, 5)).toBe(2);
    }
    const mem = createLightsOut();
    updateLightsOut(mem, [shot('knives', 194, 80)], decor, 5);
    expect(isOut(mem, 1, 5)).toBe(true);
    expect(lit(w, mem, 5)).toBe(1);
    // A grave gives no light and cannot go out.
    updateLightsOut(mem, [shot('knives', 296, 79)], decor, 6);
    expect(isOut(mem, 2, 6)).toBe(false);
    // A knife that is stuck is not flying.
    const stuck = createLightsOut();
    updateLightsOut(stuck, [shot('knives', 96, 79, 'stuck')], decor, 5);
    expect(isOut(stuck, 0, 5)).toBe(false);
  });
});
