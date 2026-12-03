import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { runReplay, type Replay } from '../../src/replay/replay';
import { px } from '../../src/sim/fixed';
import { createHero } from '../../src/sim/hero';
import { A } from '../../src/sim/input';
import { parseInscriptions, parseLevel, rainStart, T, tileAt, zoneAt, type Level, type LevelEntity } from '../../src/sim/level';
import { TILE } from '../../src/sim/physics';
import { BELLBAT_DROP, BELLBAT_TRIGGER, CENSER_RANGE, FIEND_PERCH_RANGE, HOLLOW_RANGE } from '../../src/sim/tuning';
import { createWorld, step, type SimOptions, type World } from '../../src/sim/world';

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8');
const TEXT = read('../../levels/level1.txt');
const LEVEL = parseLevel(TEXT);
const PARTS = ['gate', 'cloister', 'shrine', 'cliff', 'bridge', 'arena'] as const;
type Part = (typeof PARTS)[number];

/** The entities of one kind inside a part. */
function inPart(part: Part, kind: string): LevelEntity[] {
  return LEVEL.entities.filter((e) => e.kind === kind && zoneAt(LEVEL, e.tx) === part);
}

/** First column of a part. */
function partStart(part: Part): number {
  let tx = 0;
  while (zoneAt(LEVEL, tx) !== part) tx++;
  return tx;
}

/** Runs of empty columns in row `ty` between columns `from` and `to` (inclusive), as [start, width]. */
function gaps(level: Level, ty: number, from: number, to: number): [number, number][] {
  const out: [number, number][] = [];
  for (let tx = from; tx <= to; tx++) {
    if (tileAt(level, tx, ty) !== T.Empty) continue;
    const start = tx;
    while (tx <= to && tileAt(level, tx, ty) === T.Empty) tx++;
    out.push([start, tx - start]);
  }
  return out;
}

describe('level1', () => {
  it('is 25 tiles high, with the six parts in order and rain from the cliff path on', () => {
    expect(LEVEL.h).toBe(25);
    const starts = PARTS.map(partStart);
    expect(starts[0]).toBe(0);
    expect([...starts].sort((a, b) => a - b)).toEqual(starts);
    expect(zoneAt(LEVEL, LEVEL.w - 1)).toBe('arena');
    expect(rainStart(LEVEL)).toBe(partStart('cliff'));
  });

  it('still kills in every pit column of 1.0: the three new bottom rows are empty there', () => {
    const old = parseLevel(read('../fixtures/level1-1.0.txt'));
    expect(old.h).toBe(18);
    const pits: number[] = [];
    // The ledge of place 12 hangs under solid bridge deck, so nothing falls onto it from above.
    for (let tx = 0; tx < old.w; tx++) if (tileAt(old, tx, old.h - 1) === T.Empty && !(tx >= 347 && tx <= 358)) pits.push(tx);
    expect(pits.length).toBeGreaterThan(0);
    for (const tx of pits) {
      for (let ty = LEVEL.h - 3; ty < LEVEL.h; ty++) expect(tileAt(LEVEL, tx, ty), `pit ${tx},${ty}`).toBe(T.Empty);
      const w = createWorld(LEVEL, 1, { jumpMode: 'fixed' });
      w.hero = createHero(w.map, tx, LEVEL.h - 5);
      const lives = w.lives;
      let fell = false;
      for (let i = 0; i < 400 && !fell; i++) {
        step(w, 0);
        fell = w.hero.body.y >= w.map.h * TILE || w.lives < lives;
      }
      expect(fell, `a hero falling in column ${tx} dies`).toBe(true);
    }
  });

  it('puts the encounters of the design into their parts', () => {
    expect(inPart('gate', 'P')).toHaveLength(1);
    expect(inPart('gate', 'h').length).toBeGreaterThan(0);
    expect(inPart('gate', 'k')).toHaveLength(1);
    expect(inPart('cloister', 'v').length).toBeGreaterThan(0);
    expect(inPart('cloister', 'c')).toHaveLength(2);
    // The original armour of the cloister and the one at the top of the roof gallery (place 4).
    expect(inPart('cloister', 'A')).toHaveLength(2);
    expect(inPart('cloister', 'R')).toHaveLength(1);
    const cloister = [partStart('cloister'), partStart('shrine') - 1];
    let ladders = 0;
    for (let i = 0; i < LEVEL.tiles.length; i++) {
      const tx = i % LEVEL.w;
      if (LEVEL.tiles[i] === T.Ladder && tx >= cloister[0] && tx <= cloister[1]) ladders++;
    }
    expect(ladders).toBeGreaterThan(0);
    expect(inPart('shrine', 'S')).toHaveLength(1);
    expect(LEVEL.entities.filter((e) => e.kind === 'S')).toHaveLength(1);
    expect(inPart('cliff', 'F')).toHaveLength(1);
    expect(inPart('cliff', 'f')).toHaveLength(1);
    expect(inPart('bridge', 'h').length).toBeGreaterThan(0);
    expect(inPart('bridge', 's')).toHaveLength(1);
    expect(inPart('bridge', 'F')).toHaveLength(1);
    // The boss ends the level; there is no level end `E`.
    expect(LEVEL.entities.filter((e) => e.kind === 'E')).toEqual([]);
  });

  it('has a bridge deck with at least three gaps of 2 to 3 tiles', () => {
    const deckRow = inPart('bridge', 's')[0].ty + 1;
    const deck = gaps(LEVEL, deckRow, partStart('bridge'), partStart('arena') - 1);
    expect(deck.length).toBeGreaterThanOrEqual(3);
    for (const [, width] of deck) {
      expect(width).toBeGreaterThanOrEqual(2);
      expect(width).toBeLessThanOrEqual(3);
    }
  });

  it('has an arena with the lock line, gates on both sides of the boss and a flat floor of at least 20 tiles', () => {
    const [w] = inPart('arena', 'W');
    const [lock] = inPart('arena', 'L');
    const gates = inPart('arena', 'G');
    const left = Math.max(...gates.filter((g) => g.tx < w.tx).map((g) => g.tx));
    const right = Math.min(...gates.filter((g) => g.tx > w.tx).map((g) => g.tx));
    expect(lock.tx).toBeGreaterThan(left + 1);
    expect(lock.tx).toBeLessThan(w.tx);
    const floor = w.ty + 1;
    for (let tx = left + 1; tx < right; tx++) {
      expect(tileAt(LEVEL, tx, floor)).toBe(T.Solid);
      expect(tileAt(LEVEL, tx, floor - 1)).not.toBe(T.Solid);
    }
    expect(right - left - 1).toBeGreaterThanOrEqual(20);
  });
});

/** Columns without any tile: falling there is death. */
function pitColumns(): number[] {
  const out: number[] = [];
  for (let tx = 0; tx < LEVEL.w; tx++) {
    let empty = true;
    for (let ty = 0; ty < LEVEL.h && empty; ty++) empty = tileAt(LEVEL, tx, ty) === T.Empty;
    if (empty) out.push(tx);
  }
  return out;
}

/** The 3 columns after each pit, where the hero lands when he walks right. */
function landings(): number[] {
  const pits = pitColumns();
  const out: number[] = [];
  for (let i = 0; i < pits.length; i++) {
    if (pits.includes(pits[i] + 1)) continue;
    out.push(pits[i] + 1, pits[i] + 2, pits[i] + 3);
  }
  return out;
}

/** True when an enemy at column `tx` reacts to a hero standing in column `heroTx` (horizontal range in px). */
const inRange = (tx: number, heroTx: number, rangePx: number): boolean => Math.abs(tx - heroTx) * 16 <= rangePx;
const all = (kind: string): LevelEntity[] => LEVEL.entities.filter((e) => e.kind === kind);

describe('fairness rules of level1', () => {
  it('keeps turrets and waking fliers away from the 3 tiles after every pit landing', () => {
    const zone = landings();
    expect(zone.length).toBeGreaterThanOrEqual(3 * 7);
    for (const tx of zone) {
      for (const c of all('c')) expect(inRange(c.tx, tx, CENSER_RANGE), `Censer at ${c.tx}, landing ${tx}`).toBe(false);
      for (const v of all('v')) expect(inRange(v.tx, tx, BELLBAT_TRIGGER), `Bellbat at ${v.tx}, landing ${tx}`).toBe(false);
      for (const f of all('F')) expect(inRange(f.tx, tx, FIEND_PERCH_RANGE), `Fiend at ${f.tx}, landing ${tx}`).toBe(false);
    }
  });

  it('wakes no Hollow spawner while the hero is on a ladder', () => {
    const ladders = new Set<number>();
    for (let i = 0; i < LEVEL.tiles.length; i++) if (LEVEL.tiles[i] === T.Ladder) ladders.add(i % LEVEL.w);
    expect(ladders.size).toBeGreaterThanOrEqual(4);
    for (const tx of ladders) {
      for (const h of all('h')) expect(inRange(h.tx, tx, HOLLOW_RANGE), `spawner at ${h.tx}, ladder ${tx}`).toBe(false);
    }
  });

  it('gives the first Spire Fiend ground of its own: no Censer in reach and no pit within 16 tiles', () => {
    const [fiend] = inPart('cliff', 'F');
    for (let tx = fiend.tx - FIEND_PERCH_RANGE / 16; tx <= fiend.tx + FIEND_PERCH_RANGE / 16; tx++) {
      for (const c of all('c')) expect(inRange(c.tx, tx, CENSER_RANGE), `Censer at ${c.tx}`).toBe(false);
    }
    for (const tx of pitColumns()) expect(Math.abs(tx - fiend.tx)).toBeGreaterThan(16);
  });
});

describe('the hidden niche in the cloister', () => {
  const [chicken] = inPart('cloister', 'R');
  /** The niche floor: the top of the tile row below the chicken, in sub-units. */
  const NICHE_FLOOR = (chicken.ty + 1) * TILE;
  /** The reachable floor below: the gallery, whose right end is 5 tiles left of the chicken. */
  const GALLERY = { tx: chicken.tx - 5, ty: chicken.ty + 3 };

  function onGallery(options: SimOptions, x?: number): World {
    const w = createWorld(LEVEL, 1, options);
    w.hero = createHero(w.map, GALLERY.tx, GALLERY.ty);
    if (x !== undefined) w.hero.body.x = x;
    return w;
  }

  /** Plays `inputs`; true if the hero ever stood on the niche floor or took the chicken. */
  function reachesNiche(w: World, inputs: number[]): boolean {
    for (const input of inputs) {
      step(w, input);
      const b = w.hero.body;
      if (w.chicken || (b.onGround && b.y + b.h === NICHE_FLOOR)) return true;
    }
    return false;
  }

  it('is 3 to 4 tiles above the gallery, with no ladder nearby', () => {
    const w = onGallery({ jumpMode: 'fixed' });
    const feet = w.hero.body.y + w.hero.body.h;
    expect(w.hero.body.onGround).toBe(true);
    expect(feet - NICHE_FLOOR).toBeGreaterThanOrEqual(3 * TILE);
    expect(feet - NICHE_FLOOR).toBeLessThanOrEqual(4 * TILE);
    for (let ty = 0; ty < LEVEL.h; ty++) {
      for (let tx = GALLERY.tx - 8; tx <= chicken.tx + 3; tx++) expect(tileAt(LEVEL, tx, ty)).not.toBe(T.Ladder);
    }
  });

  it('cannot be reached by a normal jump from anywhere on the gallery, in either jump mode', () => {
    const jumps = [A.Jump, A.Right | A.Jump, A.Left | A.Jump];
    for (const jumpMode of ['fixed', 'air'] as const) {
      const x0 = onGallery({ jumpMode }).hero.body.x;
      for (let x = x0 - px(8 * 16); x <= x0 + px(2); x += px(2)) {
        for (const jump of jumps) {
          const hold = jump & (A.Left | A.Right);
          const inputs = [jump, ...Array<number>(90).fill(hold)];
          expect(reachesNiche(onGallery({ jumpMode }, x), inputs), `${jumpMode} jump ${jump} from x ${x}`).toBe(false);
        }
      }
    }
  });

  it('is reached on the golden route with the spear still in hand: the knives lie off the path, in a sunken crypt', () => {
    const [knives] = inPart('gate', 'k');
    expect(tileAt(LEVEL, knives.tx - 1, knives.ty)).toBe(T.Solid);
    const route = JSON.parse(read('../../replays/full-run.json')) as Replay;
    const feet = (GALLERY.ty + 1) * TILE;
    let weapon: string | null = null;
    runReplay(TEXT, route, {
      until: (w) => {
        const b = w.hero.body;
        const tx = Math.floor((b.x + (b.w >> 1)) / TILE);
        if (b.onGround && b.y + b.h === feet && zoneAt(LEVEL, tx) === 'cloister') weapon = w.weapon;
        return weapon !== null;
      },
    });
    expect(weapon).toBe('spear');
  });

  it('is reached by a spear step: throw into the wall below it, jump onto the spear, jump in', () => {
    const w = onGallery({ jumpMode: 'fixed' });
    step(w, A.Throw);
    expect(w.projectiles).toHaveLength(1);
    // Jump across the shaft; the spear sticks in the wall on the way and catches the hero.
    step(w, A.Right | A.Jump);
    for (let i = 0; i < 60 && !(w.hero.body.onGround && w.hero.state !== 'jump'); i++) step(w, A.Right);
    const spear = w.projectiles[0];
    expect(spear.state).toBe('stuck');
    expect(w.hero.body.onGround).toBe(true);
    expect(w.hero.body.y + w.hero.body.h).toBe(spear.body.y);
    step(w, 0);
    step(w, A.Right | A.Jump);
    for (let i = 0; i < 60; i++) step(w, A.Right);
    expect(w.chicken).toBe(true);
    expect(w.pickups.filter((p) => p.taken).map((p) => p.kind)).toEqual(['armour', 'chicken']);
    expect(w.hero.body.y + w.hero.body.h).toBe(NICHE_FLOOR);
  });
});

describe('the knives crypt', () => {
  const [knives] = inPart('gate', 'k');
  /** The crypt is the pit the knives lie in: its open columns, with the floor row below the knives. */
  const FLOOR_ROW = knives.ty;
  const OPEN = [knives.tx, knives.tx + 1];
  const SURFACE = (FLOOR_ROW - 1) * TILE;

  function inCrypt(options: SimOptions, x: number): World {
    const w = createWorld(LEVEL, 1, options);
    w.hero = createHero(w.map, OPEN[0], FLOOR_ROW);
    w.hero.body.x = x;
    return w;
  }

  /** True when the hero stands on the surface outside the crypt, at the side the input holds, within 3 seconds. */
  function climbsOut(w: World, dir: number): boolean {
    const inputs = [dir | A.Jump, ...Array<number>(180).fill(dir)];
    for (const input of inputs) {
      step(w, input);
      const b = w.hero.body;
      const outside = dir === A.Left ? b.x + b.w <= OPEN[0] * TILE : b.x >= (OPEN[1] + 1) * TILE;
      if (outside && b.onGround && b.y + b.h === SURFACE) return true;
    }
    return false;
  }

  it('is a pit two tiles wide whose rim is one tile above the knives', () => {
    expect(tileAt(LEVEL, OPEN[0] - 1, FLOOR_ROW)).toBe(T.Solid);
    expect(tileAt(LEVEL, OPEN[1] + 1, FLOOR_ROW)).toBe(T.Solid);
    expect(tileAt(LEVEL, OPEN[0], FLOOR_ROW + 1)).toBe(T.Solid);
    expect(tileAt(LEVEL, OPEN[0], FLOOR_ROW - 1)).toBe(T.Empty);
    expect(tileAt(LEVEL, OPEN[0] - 1, FLOOR_ROW - 1)).toBe(T.Solid);
  });

  it('can be left to the left and to the right by a jump from every x inside, in both jump modes', () => {
    for (const jumpMode of ['fixed', 'air'] as const) {
      const lo = OPEN[0] * TILE;
      const hi = (OPEN[1] + 1) * TILE - inCrypt({ jumpMode }, lo).hero.body.w;
      expect(hi, 'the hero fits into the crypt').toBeGreaterThanOrEqual(lo);
      for (let x = lo; x <= hi; x += px(1)) {
        for (const dir of [A.Left, A.Right]) {
          expect(climbsOut(inCrypt({ jumpMode }, x), dir), `${jumpMode} from x ${x} towards ${dir}`).toBe(true);
        }
      }
    }
  });
});

describe('the Bellbats of level1', () => {
  it('each drops down when a hero standing on the floor below wakes it', () => {
    const bats = LEVEL.entities.filter((e) => e.kind === 'v');
    expect(bats.length).toBeGreaterThan(0);
    for (const v of bats) {
      // The first floor below the bat's column, and the hero standing on it there.
      let floor = v.ty + 1;
      while (tileAt(LEVEL, v.tx, floor) === T.Empty) floor++;
      const w = createWorld(LEVEL, 1, { jumpMode: 'fixed' });
      w.hero = createHero(w.map, v.tx, floor - 1);
      const bat = w.enemies.find((e) => e.kind === 'bellbat' && w.placed[e.placed].tx === v.tx && w.placed[e.placed].ty === v.ty);
      if (!bat) throw new Error(`No Bellbat at ${v.tx},${v.ty}`);
      const hanging = bat.body.y;
      for (let i = 0; i < BELLBAT_DROP; i++) {
        step(w, 0);
        w.hero.invuln = 99;
      }
      expect(w.hero.state, `hero below the Bellbat at ${v.tx},${v.ty}`).toBe('stand');
      expect(bat.state, `Bellbat at ${v.tx},${v.ty}`).toBe('drop');
      expect(bat.body.y - hanging, `drop of the Bellbat at ${v.tx},${v.ty}`).toBeGreaterThan(0);
    }
  });
});

describe('the inscriptions of level1', () => {
  it('has at least two, in empty tiles, with no semicolon in the text', () => {
    const list = parseInscriptions(LEVEL);
    expect(list.length).toBeGreaterThanOrEqual(2);
    for (const i of list) {
      expect(tileAt(LEVEL, i.x, i.y)).toBe(T.Empty);
      expect(i.text).not.toContain(';');
    }
  });
});
