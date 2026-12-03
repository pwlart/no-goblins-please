import { describe, expect, it } from 'vitest';
import { drawFallbackHero, fallbackPose, POSE_WIDTH } from '../../src/render/fallback-hero';
import type { Renderer } from '../../src/render/gl';
import { createImpatience, heroAnimation, heroSpriteOrigin, impatientSwing, INITIAL_HERO_ANIM, stepImpatience, type HeroAnimState, type ImpatienceMemory } from '../../src/render/hero-anim';
import { createWorld, hashWorld } from '../../src/sim/world';
import type { SheetMeta } from '../../src/render/sprites';
import type { SimEvent } from '../../src/sim/events';
import { px } from '../../src/sim/fixed';
import { createHero, type Hero, type HeroState } from '../../src/sim/hero';
import { parseLevel } from '../../src/sim/level';

const level = parseLevel(['---', '#####', '#.P.#', '#####'].join('\n'));
const THROW: SimEvent = { type: 'throw', x: 0, y: 0, data: 0 };

function hero(state: HeroState, patch: Partial<Hero> = {}, vy = 0): Hero {
  const h = createHero({ w: level.w, h: level.h, tiles: level.tiles.slice() }, 2, 1);
  h.state = state;
  h.body.vy = vy;
  return Object.assign(h, patch);
}

function run(h: Hero, from: HeroAnimState, tick: number, events: SimEvent[] = []): HeroAnimState {
  return heroAnimation(h, events, from, tick);
}

describe('state to animation', () => {
  const cases: [HeroState, number, string][] = [
    ['stand', 0, 'idle'],
    ['walk', 0, 'run'],
    ['jump', -100, 'jump-up'],
    ['jump', 100, 'jump-down'],
    ['fall', -1, 'jump-up'],
    ['fall', 0, 'jump-down'],
    ['crouch', 0, 'crouch'],
    ['climb', 0, 'climb'],
    ['hurt', 0, 'hurt'],
    ['dead', 0, 'death'],
  ];
  for (const [state, vy, name] of cases) {
    it(`${state} with vy ${vy} plays ${name}`, () => {
      expect(run(hero(state, {}, vy), { name: 'x', startTick: 0, variant: 'armour' }, 5).name).toBe(name);
    });
  }

  it('restarts only when the animation changes', () => {
    const a = run(hero('walk'), INITIAL_HERO_ANIM, 10);
    expect(a.startTick).toBe(10);
    expect(run(hero('walk'), a, 11).startTick).toBe(10);
  });
});

describe('throw overlay', () => {
  it('plays throw for its duration, then returns to the state animation', () => {
    let a = run(hero('stand'), INITIAL_HERO_ANIM, 20, [THROW]);
    expect(a).toMatchObject({ name: 'throw', startTick: 20 });
    for (let t = 21; t < 32; t++) a = run(hero('stand'), a, t);
    expect(a.name).toBe('throw');
    a = run(hero('stand'), a, 32);
    expect(a).toMatchObject({ name: 'idle', startTick: 32 });
  });

  it('uses crouch-throw while crouching and the sheet length when given', () => {
    const meta = { animations: { 'crouch-throw': { frames: [1, 2], fps: 6, loop: false } } } as unknown as SheetMeta;
    let a = heroAnimation(hero('crouch'), [THROW], INITIAL_HERO_ANIM, 0, meta);
    expect(a.name).toBe('crouch-throw');
    a = heroAnimation(hero('crouch'), [], a, 19, meta);
    expect(a.name).toBe('crouch-throw');
    a = heroAnimation(hero('crouch'), [], a, 20, meta);
    expect(a.name).toBe('crouch');
  });

  it('works in the air and is cut short by a hurt state', () => {
    const a = run(hero('jump', {}, -5), INITIAL_HERO_ANIM, 0, [THROW]);
    expect(a.name).toBe('throw');
    expect(run(hero('hurt'), a, 3).name).toBe('hurt');
  });
});

describe('variant', () => {
  it('follows the armour and is always shirt when dead', () => {
    expect(run(hero('stand'), INITIAL_HERO_ANIM, 0).variant).toBe('armour');
    const bare = run(hero('hurt', { armour: 0 }), INITIAL_HERO_ANIM, 1);
    expect(bare.variant).toBe('shirt');
    expect(run(hero('dead', { armour: 1 }), bare, 2).variant).toBe('shirt');
  });

  it('does not restart the animation on a variant change', () => {
    const a = run(hero('walk'), INITIAL_HERO_ANIM, 4);
    const b = run(hero('walk', { armour: 0 }), a, 9);
    expect(b).toEqual({ name: 'run', startTick: 4, variant: 'shirt' });
  });
});

describe('climb', () => {
  it('advances frames only while moving vertically', () => {
    let a = run(hero('climb', {}, 100), INITIAL_HERO_ANIM, 0);
    a = run(hero('climb', {}, 100), a, 1);
    expect(a.startTick).toBe(0);
    a = run(hero('climb', {}, 0), a, 2);
    a = run(hero('climb', {}, 0), a, 3);
    expect(a.startTick).toBe(2);
    expect(3 - a.startTick).toBe(1);
  });
});

describe('sprite anchor', () => {
  const meta: SheetMeta = { cell: [48, 48], anchor: [20, 46], grid: { columns: 8, rows: 4 }, animations: {} };
  const body = { x: px(100), y: px(50), w: px(12), h: px(32), vx: 0, vy: 0, onGround: true, onLadder: false };

  it('puts the anchor on the bottom centre facing right', () => {
    expect(heroSpriteOrigin(meta, body, 1)).toEqual({ x: 106 - 20, y: 82 - 46 });
  });

  it('mirrors the cell around the anchor facing left', () => {
    expect(heroSpriteOrigin(meta, body, -1)).toEqual({ x: 106 - (48 - 20), y: 82 - 46 });
  });
});

describe('fallback hero', () => {
  const names = ['idle', 'run', 'jump-up', 'jump-down', 'crouch', 'throw', 'crouch-throw', 'climb', 'hurt', 'death'];

  it('has a well-formed pose for every animation', () => {
    for (const n of names) {
      for (const t of [0, 6]) {
        const pose = fallbackPose(n, t);
        expect(pose.length, n).toBeGreaterThan(18);
        for (const row of pose) expect(row.length, n).toBe(POSE_WIDTH);
      }
    }
    expect(fallbackPose('idle', 0).length).toBeGreaterThanOrEqual(36);
    expect(fallbackPose('idle', 0).length).toBeLessThanOrEqual(40);
    expect(fallbackPose('run', 0)).not.toEqual(fallbackPose('run', 6));
  });

  it('draws without any PNG, mirrored when facing left', () => {
    const draw = (facing: 1 | -1): { x: number; w: number }[] => {
      const rects: { x: number; w: number }[] = [];
      const r = { rect: (x: number, _y: number, w: number) => rects.push({ x, w }) } as unknown as Renderer;
      drawFallbackHero(r, fallbackPose('throw', 0), 'armour', facing, 100, 80);
      return rects;
    };
    const right = draw(1);
    const left = draw(-1);
    expect(right.length).toBeGreaterThan(30);
    expect(left.length).toBe(right.length);
    expect(Math.max(...right.map((q) => q.x + q.w))).toBe(100 + 8);
    expect(Math.min(...left.map((q) => q.x))).toBe(100 - 8);
  });
});

describe('the hero swings impatiently', () => {
  const idle = (): Hero => hero('stand');
  const swinging = (m: ImpatienceMemory, tick: number) => impatientSwing(m, tick) !== null;

  it('after 600 ticks standing still with no input the throw frames play once, then again every 600 ticks', () => {
    const m = createImpatience();
    const h = idle();
    const starts: number[] = [];
    for (let tick = 1; tick <= 1500; tick++) {
      const before = swinging(m, tick - 1);
      stepImpatience(m, h, tick);
      if (swinging(m, tick) && !before) starts.push(tick);
    }
    expect(starts).toEqual([600, 1200]);
  });

  it('plays the throw animation for its length and then stops', () => {
    const m = createImpatience();
    const h = idle();
    for (let tick = 1; tick <= 600; tick++) stepImpatience(m, h, tick);
    expect(impatientSwing(m, 600)).toEqual({ name: 'throw', elapsed: 0 });
    expect(impatientSwing(m, 605)?.elapsed).toBe(5);
    expect(impatientSwing(m, 600 + 12)).toBeNull();
  });

  it('is not started by any input, a step, or a state other than standing; and it ends when he moves', () => {
    const m = createImpatience();
    const h = idle();
    for (let tick = 1; tick <= 599; tick++) stepImpatience(m, h, tick);
    h.prevInput = 1; // a button is down
    stepImpatience(m, h, 600);
    expect(swinging(m, 600)).toBe(false);
    h.prevInput = 0;
    for (let tick = 601; tick <= 1199; tick++) stepImpatience(m, h, tick);
    expect(swinging(m, 1199)).toBe(false);
    stepImpatience(m, h, 1200);
    expect(swinging(m, 1200)).toBe(true);
    h.state = 'walk';
    stepImpatience(m, h, 1201);
    expect(swinging(m, 1201)).toBe(false);
  });

  it('throws nothing: it only draws, the world is untouched', () => {
    const w = createWorld(level, 1, { jumpMode: 'fixed' });
    const m = createImpatience();
    const before = hashWorld(w);
    for (let tick = 1; tick <= 1300; tick++) stepImpatience(m, w.hero, tick);
    expect(w.projectiles).toHaveLength(0);
    expect(hashWorld(w)).toBe(before);
  });
});
