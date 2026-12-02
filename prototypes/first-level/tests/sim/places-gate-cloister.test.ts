import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { levelDecor, windowLit } from '../../src/render/decor';
import { runReplay, type Replay } from '../../src/replay/replay';
import { enemyHitBy } from '../../src/sim/enemies';
import { parseDark, parseLinks, parseSecrets, T, tileAt, zoneAt } from '../../src/sim/level';
import { TILE } from '../../src/sim/physics';
import { HOLLOW_MAX_TOTAL, RELIC_SCORE } from '../../src/sim/tuning';
import { step, type World } from '../../src/sim/world';
import { A, ALLOWED_PLACES, calm, feetPx, heroCol, LEVEL1, mapRow, placeBit, play, press, propAt, startAt, until, walkTo } from './places';

/** The hero's centre x in world pixels. */
const cx = (w: World): number => (w.hero.body.x + (w.hero.body.w >> 1)) / 256;
const hasEvent = (w: World, type: string): boolean => w.events.some((e) => e.type === type);
/** Plays buttons and collects the event types of every tick. */
function playEvents(w: World, buttons: number, ticks: number): string[] {
  const seen: string[] = [];
  for (let i = 0; i < ticks; i++) {
    step(w, buttons);
    for (const e of w.events) seen.push(e.type);
  }
  return seen;
}
const unhiddenRelics = (w: World): number => w.pickups.filter((p) => p.kind === 'relic' && !p.hidden).length;

describe('the level file carries the places', () => {
  it('has the header keys for places 1 to 8, in file coordinates', () => {
    const secrets = parseSecrets(LEVEL1);
    for (let n = 1; n <= 8; n++) expect(secrets.has(n), `secret ${n}`).toBe(true);
    // Place 1 is the crypt room (map row 16 to 19), place 7 the dark cellar.
    expect(secrets.get(1)).toEqual({ x: 6, y: mapRow(16), w: 17, h: 4 });
    expect(secrets.get(7)).toEqual({ x: 148, y: mapRow(16), w: 29, h: 4 });
    expect(parseDark(LEVEL1)).toEqual([{ x: 148, y: mapRow(16), w: 29, h: 4 }]);
    // Four links of the gate and the cloister, the niche of the vault and the lever of the cliff path.
    expect(parseLinks(LEVEL1).length).toBe(6);
  });

  it('puts every secret area of the gate and the cloister into its zone', () => {
    const secrets = parseSecrets(LEVEL1);
    for (let n = 1; n <= 8; n++) {
      const a = secrets.get(n)!;
      expect(zoneAt(LEVEL1, a.x), `place ${n}`).toBe(n <= 2 ? 'gate' : 'cloister');
    }
  });

  it('places every arrow shooter exactly two rows above the floor of its slab', () => {
    const w = startAt(3, 14);
    const links = parseLinks(LEVEL1);
    let arrowTraps = 0;
    for (const [sx, sy, tx, ty] of links) {
      const src = w.props.find((p) => p.tiles.includes(sy * LEVEL1.w + sx))!;
      const dst = w.props.find((p) => p.tiles.includes(ty * LEVEL1.w + tx))!;
      if (src.kind !== 'slab') continue;
      arrowTraps++;
      expect(dst.kind).toBe('shooter');
      // The slab is the floor; the arrow flies in the row two above it.
      expect(dst.ty + dst.h + 1).toBe(src.ty);
      // The shooter sits in a wall: a solid tile on the side it faces away from.
      const dir = LEVEL1.props[dst.id].letter === '<' ? 1 : -1;
      expect(tileAt(w.map, dst.tx + dir, dst.ty)).toBe(T.Solid);
    }
    expect(arrowTraps).toBe(1);
  });

  it('measures the jump: about 40 px high and 45 px long on flat ground', () => {
    const w = startAt(30, 14, calm());
    const x0 = w.hero.body.x / 256;
    const f0 = feetPx(w);
    let top = f0;
    step(w, A.Right | A.Jump);
    for (let i = 0; i < 200 && !w.hero.body.onGround; i++) {
      step(w, A.Right);
      top = Math.min(top, feetPx(w));
    }
    expect(f0 - top).toBeGreaterThanOrEqual(38);
    expect(f0 - top).toBeLessThanOrEqual(42);
    expect(w.hero.body.x / 256 - x0).toBeGreaterThanOrEqual(44);
    expect(w.hero.body.x / 256 - x0).toBeLessThanOrEqual(48);
  });
});

describe('place 1: the crypt under the graveyard', () => {
  const floor = (w: World) => propAt(w, 'breaking', 12, mapRow(15));

  it('lets a hero walk, jump and even crouch for 29 ticks over the ground between the graves', () => {
    const w = startAt(8, 14, calm());
    // The low wall at column 10 needs a jump on the way.
    until(w, A.Right, (q) => cx(q) > 10 * 16 - 12, 200);
    play(w, [[A.Right | A.Jump, 1]]);
    until(w, A.Right, (q) => heroCol(q) >= 13, 200);
    expect(floor(w).state).toBe('idle');
    expect(playEvents(w, A.Down, 29)).not.toContain('floorBreak');
    // One tick standing resets the count: a crouch-throw pattern never adds up.
    play(w, [[0, 1]]);
    expect(playEvents(w, A.Down, 29)).not.toContain('floorBreak');
    expect(floor(w).state).not.toBe('gone');
    expect(w.found & placeBit(1)).toBe(0);
  });

  it('gives way after 30 crouching ticks and drops the hero into the crypt', () => {
    const w = startAt(11, 14, calm('mimic'));
    walkTo(w, 13);
    expect(playEvents(w, A.Down, 30)).toContain('floorBreak');
    play(w, [[0, 60]]);
    expect(floor(w).state).toBe('gone');
    expect(feetPx(w)).toBe(24 * 16);
    expect(w.found & placeBit(1)).toBe(placeBit(1));
  });

  it('holds a relic, a sleeping mimic and a falling rock, and a chain leads back up', () => {
    const w = startAt(11, 14, calm('mimic'));
    walkTo(w, 13);
    play(w, [[A.Down, 30], [0, 60]]);
    const mimic = w.enemies.find((e) => e.kind === 'mimic')!;
    expect(mimic.state).toBe('sleep');
    expect(Math.floor(mimic.body.x / TILE)).toBe(18);
    expect(mimic.hp).toBe(3);

    // To the relic under the rock: the rock wobbles and falls behind the hero.
    const rock = propAt(w, 'rock', 10, mapRow(16));
    const before = w.score;
    expect(until(w, A.Left, (q) => q.relics === 1, 400)).toBe(true);
    expect(w.score - before).toBeGreaterThanOrEqual(RELIC_SCORE);
    play(w, [[0, 60]]);
    expect(rock.state).toBe('gone');

    // The mimic wakes when the hero comes near and takes three hits.
    until(w, A.Right, (q) => cx(q) >= 16 * 16 + 8, 400);
    expect(mimic.state).not.toBe('sleep');
    enemyHitBy(w, mimic, null);
    enemyHitBy(w, mimic, null);
    enemyHitBy(w, mimic, null);
    expect(mimic.hp).toBe(0);
  });

  it('has a chain up to a trapdoor that opens only from below', () => {
    expect(tileAt(LEVEL1, 22, mapRow(15))).toBe(T.OneWay);
    for (let ty = mapRow(16); ty <= mapRow(19); ty++) expect(tileAt(LEVEL1, 22, ty)).toBe(T.Chain);
    // From above the trapdoor is ground: a hero walks over it.
    const top = startAt(20, 14, calm());
    until(top, A.Right, (q) => heroCol(q) >= 25, 300);
    expect(feetPx(top)).toBe(19 * 16);
    // From below he climbs the chain and jumps through.
    const w = startAt(21, 19, calm());
    walkTo(w, 22);
    until(w, A.Up, (q) => q.hero.state === 'stand' && feetPx(q) < 330, 200);
    expect(feetPx(w)).toBe(20 * 16);
    step(w, A.Jump);
    play(w, [[0, 60]]);
    expect(feetPx(w)).toBe(19 * 16);
    expect(heroCol(w)).toBe(22);
  });
});

describe('hidden ladder at the graveyard gate', () => {
  it('appears when every Hollow of the gate is spent and dead, and leads to a coin cache', () => {
    const w = startAt(58, 14, (q) => {
      q.enemies = q.enemies.filter((e) => e.kind !== 'hollow');
      for (const s of q.spawners) if (s.kind === 'hollow' && zoneAt(q.level, s.tx) === 'gate') s.spawned = HOLLOW_MAX_TOTAL;
    });
    const ladder = propAt(w, 'hiddenLadder', 59, mapRow(8));
    expect(ladder.state).toBe('idle');
    expect(tileAt(w.map, 59, mapRow(14))).toBe(T.Empty);
    step(w, 0);
    expect(ladder.state).toBe('open');
    expect(hasEvent(w, 'ladderReveal')).toBe(true);
    for (let ty = mapRow(8); ty <= mapRow(14); ty++) expect(tileAt(w.map, 59, ty)).toBe(T.Ladder);

    walkTo(w, 59);
    const before = w.score;
    until(w, A.Up, (q) => q.hero.state === 'stand' && feetPx(q) < 200, 300);
    expect(feetPx(w)).toBe(mapRow(8) * 16);
    until(w, A.Right, (q) => cx(q) > 63 * 16, 300);
    // Four coins lie on the ledge.
    expect(w.score - before).toBe(200);
  });

  it('stays hidden while a Hollow spawner of the gate has not run dry', () => {
    const w = startAt(58, 14, (q) => {
      q.enemies = q.enemies.filter((e) => e.kind !== 'hollow');
    });
    play(w, [[0, 30]]);
    expect(propAt(w, 'hiddenLadder', 59, mapRow(8)).state).toBe('idle');
  });
});

describe('place 2: the statue at the gate', () => {
  it('has a statue beside a cracked wall that holds a relic', () => {
    // The second statue stands in the vault of place 9.
    expect(LEVEL1.decor.filter((d) => d.kind === 'm').map((d) => [d.tx, d.ty])).toEqual([[51, mapRow(14)], [220, mapRow(19)]]);
    const w = startAt(50, 14, calm());
    // The relic lies inside the block, which is solid until it is broken.
    const relic = LEVEL1.entities.find((e) => e.kind === '$' && e.tx === 55)!;
    expect(relic.ty).toBe(mapRow(14));
    for (let tx = 54; tx <= 57; tx++) expect(tileAt(w.map, tx, mapRow(13)), `tile ${tx}`).toBe(T.Solid);
    expect(tileAt(w.map, 54, mapRow(14))).toBe(T.Solid);
  });

  it('breaks after three hits and gives up the relic', () => {
    const w = startAt(50, 14, calm());
    walkTo(w, 52);
    const wall = propAt(w, 'cracked', 54, mapRow(13));
    for (let n = 0; n < 5 && wall.state !== 'gone'; n++) play(w, [[A.Right | A.Throw, 1], [A.Right, 15]]);
    expect(wall.state).toBe('gone');
    expect(until(w, A.Right, (q) => q.relics === 1, 300)).toBe(true);
    expect(w.found & placeBit(2)).toBe(placeBit(2));
  });

  it('stays optional: the block is only two tiles high, so a jump takes the hero over it', () => {
    const w = startAt(51, 14, calm());
    until(w, A.Right, (q) => cx(q) > 54 * 16 - 20, 200);
    play(w, [[A.Right | A.Jump, 1]]);
    // He lands on top of the block and walks on over it.
    until(w, A.Right, (q) => cx(q) > 58 * 16 + 8 && q.hero.state === 'walk', 300);
    expect(feetPx(w)).toBe(19 * 16);
    expect(w.relics).toBe(0);
    expect(w.found & placeBit(2)).toBe(0);
  });
});

describe('place 3: the bell on the high column', () => {
  it('rings thirteen tolls from two climbs, releases six Bellbats and drops a relic', () => {
    const w = startAt(82, 10, (q) => {
      q.enemies = q.enemies.filter((e) => e.kind !== 'bellbat');
    });
    const bell = propAt(w, 'bell', 76, mapRow(-1));
    // From the roof the hero climbs the chain at column 78.
    until(w, A.Left, (q) => heroCol(q) <= 78, 400);
    // The first climb stops at the top and rings nine tolls; the second one rings the thirteenth, and the swarm
    // that bursts out knocks the hero off the chain.
    until(w, A.Up, (q) => q.hero.state === 'stand' && feetPx(q) < 100, 400);
    expect(feetPx(w)).toBe(6 * 16);
    expect(bell.state).toBe('idle');
    until(w, A.Down, (q) => q.hero.state === 'stand' && feetPx(q) > 230, 400);
    until(w, A.Up, (q) => bell.state !== 'idle', 400);
    expect(bell.state).toBe('triggered');
    expect(bell.hp).toBe(13);
    expect(w.found & placeBit(3)).toBe(placeBit(3));
    const bats = w.enemies.filter((e) => e.kind === 'bellbat');
    expect(bats).toHaveLength(6);
    const relics = unhiddenRelics(w);
    for (const b of bats) enemyHitBy(w, b, null);
    expect(unhiddenRelics(w)).toBe(relics + 1);
  });

  /** Rings the thirteenth toll from the second climb, as the design wants it, with the hero's own hands. */
  function ringFromChain(setup?: (w: World) => void): World {
    const w = startAt(82, 10, (q) => {
      q.enemies = q.enemies.filter((e) => e.kind !== 'bellbat');
      setup?.(q);
    });
    until(w, A.Left, (q) => heroCol(q) <= 78, 400);
    until(w, A.Up, (q) => q.hero.state === 'stand' && feetPx(q) < 100, 400);
    until(w, A.Down, (q) => q.hero.state === 'stand' && feetPx(q) > 230, 400);
    until(w, A.Up, (q) => q.props.some((p) => p.kind === 'bell' && p.state !== 'idle'), 400);
    return w;
  }
  const swarmOf = (w: World) => w.enemies.filter((e) => e.kind === 'bellbat' && e.aux.length > 1 && e.hp > 0);

  it('brings the swarm within reach of a hero on the roof: thrown spears kill all six and the relic can be taken', () => {
    const w = ringFromChain((q) => {
      q.hero.armour = 2;
    });
    expect(swarmOf(w)).toHaveLength(6);
    // Real play: drop to the roof, walk away from the bell for a while (the bats are faster, so they follow in a
    // stream), then turn round, face the nearest bat and throw.
    let i = 0;
    for (; i < 3000 && swarmOf(w).length > 0 && w.hero.state !== 'dead'; i++) {
      if (w.hero.state === 'climb') step(w, A.Down);
      else if (i < 160) step(w, A.Right);
      else {
        const bat = swarmOf(w).sort((a, b) => Math.abs(a.body.x - w.hero.body.x) - Math.abs(b.body.x - w.hero.body.x))[0];
        step(w, (bat.body.x >= w.hero.body.x ? A.Right : A.Left) | (i % 2 === 0 ? A.Throw : 0));
      }
    }
    expect(swarmOf(w)).toHaveLength(0);
    expect(w.hero.state).not.toBe('dead');
    expect(w.lives).toBe(3);
    const relic = w.pickups.filter((p) => p.kind === 'relic' && !p.hidden).pop()!;
    const relics = w.relics;
    until(w, cx(w) * 256 < relic.x ? A.Right : A.Left, (q) => q.relics > relics, 600);
    expect(w.relics).toBe(relics + 1);
  });

  it('lets go of a hero who gets away: the swarm is gone, the bell is back at 12 tolls and the relic is not lost', () => {
    const w = ringFromChain();
    const bell = propAt(w, 'bell', 76, mapRow(-1));
    expect(bell.state).toBe('triggered');
    // The roof is a dead end under the gallery, so the way out is stood in for by a jump of the hero to the hall floor
    // far to the right (the only teleport here: nothing else about the leash is faked).
    w.hero.body.x = 100 * TILE;
    w.hero.body.y = (mapRow(14) + 1) * TILE - w.hero.body.h;
    w.hero.body.vx = 0;
    w.hero.invuln = 99;
    play(w, [[0, 2]]);
    expect(swarmOf(w)).toHaveLength(0);
    expect(bell.state).toBe('idle');
    expect(bell.hp).toBe(12);
    // Back on the chain, one more toll releases a new swarm.
    w.hero.body.x = 78 * TILE + 2 * 256;
    w.hero.body.y = (mapRow(10) + 1) * TILE - w.hero.body.h;
    until(w, A.Up, (q) => bell.state !== 'idle', 400);
    expect(swarmOf(w)).toHaveLength(6);
  });

  it('hangs its chain down to the roof, where the hero can grab it', () => {
    const chain = [];
    for (let ty = 0; ty < LEVEL1.h; ty++) if (tileAt(LEVEL1, 78, ty) === T.Chain) chain.push(ty);
    expect(chain).toEqual([6, 7, 8, 9, 10, 11, 12, 13, 14]);
    // The bottom tile is the row the hero stands in on the roof, so he can grab it from the roof.
    expect(tileAt(LEVEL1, 78, 15)).toBe(T.Solid);
  });
});

describe('place 4: the roof gallery over the cloister', () => {
  it('climbs from ledge to ledge, a solid stone in the wide gap, to an armour pickup and a coin trail', () => {
    const w = startAt(83, 10, calm());
    const crumble = propAt(w, 'crumbling', 89, mapRow(8));
    const hop = (): void => {
      step(w, A.Right | A.Jump);
      until(w, A.Right, (q) => q.hero.state === 'stand', 80);
    };
    const walkX = (x: number): void => {
      until(w, A.Right, (q) => cx(q) >= x, 400);
    };
    walkX(84 * 16 - 8);
    hop();
    expect(feetPx(w)).toBe(13 * 16);
    walkX(89 * 16 - 6);
    hop();
    // On the crumbling ledge, which gives way half a second later.
    expect(feetPx(w)).toBe(12 * 16);
    expect(crumble.state).toBe('triggered');
    hop();
    expect(feetPx(w)).toBe(11 * 16);
    // Ledge 2 to the stone, then on: two one-tile hops, mid-window presses.
    walkX(96 * 16 - 8);
    hop();
    expect(feetPx(w)).toBe(10 * 16);
    walkX(97 * 16 + 13);
    hop();
    expect(feetPx(w)).toBe(9 * 16);
    walkX(105 * 16 - 6);
    hop();
    expect(feetPx(w)).toBe(7 * 16);
    expect(crumble.state).toBe('gone');
    const armour = w.hero.armour;
    walkX(110 * 16 + 4);
    expect(w.hero.armour).toBe(armour + 1);
    expect(w.score).toBeGreaterThanOrEqual(200);
    expect(w.found & placeBit(4)).toBe(placeBit(4));
  });

  it('gives each hop a margin of at least 10 px: a run-up jump works from a wide stretch of the ledge', () => {
    // Press Jump at every half pixel from `from` to `to` while running right; count those that land on `feet`.
    const margin = (tx: number, mapY: number, from: number, to: number, feet: number): number => {
      let n = 0;
      for (let x = from; x <= to; x += 0.5) {
        const w = startAt(tx, mapY, calm());
        until(w, A.Right, (q) => cx(q) >= x, 600);
        step(w, A.Right | A.Jump);
        until(w, A.Right, (q) => q.hero.state === 'stand' && q.hero.body.onGround, 120);
        if (Math.abs(feetPx(w) - feet) < 1) n++;
      }
      return n / 2;
    };
    // Ledge 2 to the stone, the stone to ledge 3, and ledge 3 to ledge 4 (single tile gap, no stone).
    expect(margin(91, 6, 91 * 16 + 8, 97 * 16 + 4, 10 * 16)).toBeGreaterThanOrEqual(10);
    expect(margin(97, 5, 97 * 16 + 1, 99 * 16 + 4, 9 * 16)).toBeGreaterThanOrEqual(10);
    expect(margin(99, 4, 99 * 16 + 8, 106 * 16 + 4, 7 * 16)).toBeGreaterThanOrEqual(10);
  });

  it('can still be jumped once the crumbling ledge has fallen: the gap is two tiles', () => {
    const w = startAt(87, 8, calm());
    expect(feetPx(w)).toBe(13 * 16);
    // The crumbling ledge is gone (it fell half a second after it was stood on): its tiles are empty again.
    const crumble = propAt(w, 'crumbling', 89, mapRow(8));
    crumble.state = 'gone';
    for (const i of crumble.tiles) w.map.tiles[i] = T.Empty;
    until(w, A.Right, (q) => cx(q) >= 89 * 16 - 4, 100);
    step(w, A.Right | A.Jump);
    until(w, A.Right, (q) => q.hero.state === 'stand', 80);
    expect(feetPx(w)).toBe(11 * 16);
  });

  it('leaves the roof walkway open in both directions: he walks under the stair from the ladder to the bell column and back', () => {
    // The roof floor is row 11 (map): he walks along row 10, feet at the top of the floor.
    const left = startAt(111, 10, calm());
    const feet = feetPx(left);
    const toLeft = until(left, A.Left, (q) => cx(q) <= 80 * 16, 1200);
    expect(toLeft).toBe(true);
    expect(feetPx(left)).toBe(feet);
    const right = startAt(80, 10, calm());
    expect(until(right, A.Right, (q) => cx(q) >= 111 * 16, 1200)).toBe(true);
    expect(feetPx(right)).toBe(feet);
  });

  it('can be jumped onto from the roof floor from either side with a wide window (first ledge)', () => {
    // Walk along the roof floor and press Jump at every half pixel; count the take-offs that land on the first ledge.
    const window = (startCol: number, dir: 1 | -1, from: number, to: number): number => {
      let n = 0;
      for (let x = from; dir === 1 ? x <= to : x >= to; x += dir * 0.5) {
        const w = startAt(startCol, 10, calm());
        const key = dir === 1 ? A.Right : A.Left;
        until(w, key, (q) => (dir === 1 ? cx(q) >= x : cx(q) <= x), 900);
        step(w, key | A.Jump);
        until(w, key, (q) => q.hero.state === 'stand' && q.hero.body.onGround, 120);
        if (feetPx(w) === 13 * 16) n++;
      }
      return n / 2;
    };
    // The ledge spans x 1344..1424; a stone hangs over the roof just right of it (it is no ceiling for a jump from its right).
    expect(window(80, 1, 80 * 16 + 8, 84 * 16 - 8)).toBeGreaterThanOrEqual(20);
    expect(window(100, -1, 100 * 16 + 8, 87 * 16)).toBeGreaterThanOrEqual(20);
  });

  it('has a solid stone that stays: ledge 2 to the stone and on to ledge 3 works any number of times', () => {
    const w = startAt(97, 5, calm());
    const area = w.secrets.get(4)!;
    for (const c of [97, 98]) {
      expect(w.map.tiles[mapRow(6) * w.map.w + c]).toBe(T.Solid);
      const x = c * TILE;
      const y = mapRow(6) * TILE;
      expect(x >= area.x && x + TILE <= area.x + area.w && y >= area.y && y + TILE <= area.y + area.h).toBe(true);
    }
    // No prop stands on the stone: it is plain level tiles.
    expect(w.props.some((p) => p.tiles.includes(mapRow(6) * w.map.w + 97))).toBe(false);
    for (let round = 0; round < 3; round++) {
      const q = startAt(91, 6, calm());
      until(q, A.Right, (r) => cx(r) >= 96 * 16 - 8, 400);
      step(q, A.Right | A.Jump);
      until(q, A.Right, (r) => r.hero.state === 'stand', 80);
      expect(feetPx(q)).toBe(10 * 16);
      // Stand on it as long as you like.
      play(q, [[0, 120 + round * 60]]);
      expect(feetPx(q)).toBe(10 * 16);
      until(q, A.Right, (r) => cx(r) >= 97 * 16 + 13, 400);
      step(q, A.Right | A.Jump);
      until(q, A.Right, (r) => r.hero.state === 'stand', 80);
      expect(feetPx(q)).toBe(9 * 16);
    }
  });
});

describe('place 5: the picture window in the hall', () => {
  it('shows its picture in torchlight and is found by walking in front of it', () => {
    const decor = levelDecor(LEVEL1);
    const win = decor.find((d) => d.kind === 'window')!;
    expect(Math.floor(win.x / 16)).toBe(95);
    expect(windowLit(win, decor)).toBe(true);
    const w = startAt(90, 14, calm());
    expect(w.found & placeBit(5)).toBe(0);
    until(w, A.Right, (q) => cx(q) > 96 * 16, 400);
    expect(w.found & placeBit(5)).toBe(placeBit(5));
  });
});

describe('place 6: the chapel in the wall block', () => {
  it('opens through a false wall, holds the golden spear and a guardian of six hits', () => {
    // Two rows of the door are empty in the simulation: the false wall.
    for (const ty of [mapRow(13), mapRow(14)]) expect(tileAt(LEVEL1, 137, ty)).toBe(T.Empty);
    expect(LEVEL1.decor.filter((d) => d.kind === 'w' && d.tx === 137)).toHaveLength(2);
    const w = startAt(139, 14, calm('guardian'));
    const guardian = w.enemies.find((e) => e.kind === 'guardian')!;
    expect(guardian.hp).toBe(6);
    expect(w.weapon).not.toBe('golden');
    expect(until(w, A.Left, (q) => q.weapon === 'golden', 400)).toBe(true);
    expect(w.found & placeBit(6)).toBe(placeBit(6));
  });

  it('lets the hero leave through the false wall again, with the golden spear and without a teleport', () => {
    // The guardian is left out (his fight has its own tests); armour pays for the arrows of the slab (in and out).
    const w = startAt(139, 14, (q) => {
      calm()(q);
      q.hero.armour = 3;
    });
    expect(until(w, A.Left, (q) => q.weapon === 'golden', 400)).toBe(true);
    // Back out the way he came in: walk right, jumping when something is in the way.
    const lives = w.lives;
    let out = false;
    for (let i = 0; i < 600 && !out; i++) {
      step(w, A.Right | (i % 40 === 0 ? A.Jump : 0));
      out = cx(w) > 141 * 16;
    }
    expect(out).toBe(true);
    play(w, [[0, 40]]);
    expect(feetPx(w)).toBe(19 * 16);
    expect(w.lives).toBe(lives);
  });

  it('keeps the guardian in his room, even with the door open', () => {
    const w = startAt(150, 14, calm('guardian'));
    const guardian = w.enemies.find((e) => e.kind === 'guardian')!;
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i < 1500; i++) {
      step(w, 0);
      lo = Math.min(lo, guardian.body.x / TILE);
      hi = Math.max(hi, (guardian.body.x + guardian.body.w) / TILE);
    }
    expect(lo).toBeGreaterThanOrEqual(125);
    expect(hi).toBeLessThanOrEqual(137);
  });

  it('fires an arrow when the hero steps on the slab: it hits a standing hero and passes over a crouching one', () => {
    for (const duck of [false, true]) {
      const w = startAt(137, 14, calm());
      expect(until(w, A.Left, (q) => q.projectiles.some((p) => p.kind === 'arrow'), 300)).toBe(true);
      const armour = w.hero.armour;
      expect(w.hero.body.x / TILE).toBeGreaterThan(133);
      for (let i = 0; i < 80; i++) step(w, duck ? A.Down : 0);
      expect(w.hero.armour, duck ? 'crouching' : 'standing').toBe(duck ? armour : armour - 1);
      // After the first shot the slab shows itself.
      expect(propAt(w, 'slab', 134, mapRow(15)).seen).toBe(true);
    }
  });

  it('lets a sickle cut the rope: the chandelier falls on the guardian and takes four of his six hits', () => {
    const w = startAt(128, 14, (q) => {
      calm('guardian')(q);
      q.weapon = 'sickle';
    });
    const rope = propAt(w, 'rope', 130, mapRow(12));
    const lamp = propAt(w, 'chandelier', 131, mapRow(12));
    const guardian = w.enemies.find((e) => e.kind === 'guardian')!;
    expect(lamp.state).toBe('idle');
    play(w, [[A.Right, 1], [A.Right | A.Throw, 1], [0, 80]]);
    expect(rope.state).toBe('gone');
    expect(lamp.state).toBe('gone');
    expect(guardian.hp).toBe(2);
    // The lamp is gone from the world: no chandelier hangs or falls any more.
    expect(w.projectiles.some((p) => p.kind === 'chandelier')).toBe(false);
  });
});

describe('place 7: the dark cellar under the hall', () => {
  /** A hero in the hall, dropped into the cellar through the breaking floor; the fire flask lies in the cellar, by the way to the barricade. */
  function intoCellar(): World {
    const w = startAt(154, 14, calm());
    until(w, A.Right, (q) => heroCol(q) >= 161, 400);
    expect(w.weapon).not.toBe('flask');
    expect(playEvents(w, A.Down, 30)).toContain('floorBreak');
    play(w, [[0, 60]]);
    expect(until(w, A.Right, (q) => q.weapon === 'flask', 200)).toBe(true);
    return w;
  }

  it('lies in the dark, with a fire flask near the hole', () => {
    expect(parseDark(LEVEL1)).toHaveLength(1);
    // Every flask of the level lies inside the cellar: the main route carries none (it gives what 1.0 gave).
    const flasks = LEVEL1.entities.filter((e) => e.kind === 'f');
    const inCellar = flasks.filter((e) => e.tx >= 148 && e.tx < 177 && e.ty >= 20);
    expect(inCellar).toHaveLength(1);
    expect(flasks.filter((e) => e.ty < 20 && e.tx >= 148 && e.tx < 177)).toHaveLength(0);
    expect(Math.abs(inCellar[0].tx - 160)).toBeLessThanOrEqual(4);
    const w = intoCellar();
    expect(feetPx(w)).toBe(24 * 16);
    expect(w.found & placeBit(7)).toBe(placeBit(7));
  });

  it('burns the barricade for the key and blows up a cracked wall with the barrel', () => {
    const w = intoCellar();
    const barricade = propAt(w, 'barricade', 168, mapRow(16));
    const wall = propAt(w, 'cracked', 177, mapRow(18));
    const barrel = propAt(w, 'barrel', 176, mapRow(19));
    expect(barricade.state).not.toBe('gone');
    until(w, A.Right, (q) => cx(q) >= 164 * 16, 200);
    play(w, [[A.Right | A.Throw, 1], [0, 90]]);
    expect(barricade.state).toBe('gone');
    expect(until(w, A.Right, (q) => q.key, 400)).toBe(true);

    // From a safe distance a flask sets the barrel off; the blast breaks the wall and a coin cache lies behind.
    until(w, A.Right, (q) => cx(q) >= 171 * 16, 200);
    const armour = w.hero.armour;
    play(w, [[A.Right | A.Throw, 1], [0, 120]]);
    expect(barrel.state).toBe('gone');
    expect(wall.state).toBe('gone');
    expect(w.hero.armour).toBe(armour);
    const before = w.score;
    until(w, A.Right, (q) => cx(q) >= 181 * 16, 300);
    expect(w.score - before).toBe(150);
  });

  it('has a way back from the cellar: the switch opens the gate and the hero climbs out beyond the hole', () => {
    const w = startAt(152, 19, calm());
    expect(feetPx(w)).toBe(24 * 16);
    const gate = propAt(w, 'gate', 165, mapRow(15));
    // Shut, the gate is ground: the hero climbs the chain and cannot leave.
    until(w, A.Right, (q) => cx(q) >= 165 * 16 + 8, 400);
    until(w, A.Up, (q) => q.hero.state === 'stand' && feetPx(q) < 330, 200);
    play(w, [[A.Right | A.Jump, 1], [A.Right, 60]]);
    expect(feetPx(w)).toBeGreaterThan(304);
    // A knife or spear at the switch in the wall opens it.
    until(w, A.Left, (q) => cx(q) <= 152 * 16, 800);
    expect(until(w, A.Left | A.Throw, (q) => gate.state === 'open', 60)).toBe(true);
    play(w, [[0, 40]]);
    until(w, A.Right, (q) => cx(q) >= 165 * 16 + 8, 800);
    until(w, A.Up, (q) => q.hero.state === 'stand' && feetPx(q) < 330, 200);
    play(w, [[A.Right | A.Jump, 1], [A.Right, 60]]);
    expect(feetPx(w)).toBe(19 * 16);
    expect(heroCol(w)).toBeGreaterThanOrEqual(167);
  });

  it('also has a chain at column 149 back to the hall behind the hole', () => {
    const w = startAt(152, 19, calm());
    until(w, A.Left, (q) => heroCol(q) <= 149, 400);
    until(w, A.Up, (q) => q.hero.state === 'stand' && feetPx(q) < 330, 200);
    step(w, A.Jump);
    play(w, [[0, 60]]);
    expect(feetPx(w)).toBe(19 * 16);
    expect(heroCol(w)).toBe(149);
  });
});

describe('place 8: the treasure on the stone beam', () => {
  it('reaches the beam by a chain through a hatch to a relic and a chest of 2000 points', () => {
    const w = startAt(190, 5, calm());
    expect(feetPx(w)).toBe(10 * 16);
    until(w, A.Up, (q) => q.hero.state === 'stand' && feetPx(q) < 120, 300);
    step(w, A.Jump);
    play(w, [[0, 50]]);
    expect(feetPx(w)).toBe(6 * 16);
    expect(w.found & placeBit(8)).toBe(placeBit(8));
    const before = w.score;
    expect(until(w, A.Right, (q) => q.relics === 1, 300)).toBe(true);
    until(w, A.Right, (q) => cx(q) >= 199 * 16 + 8, 300);
    expect(w.score - before).toBe(RELIC_SCORE + 2000);
    expect(propAt(w, 'chest', 199, mapRow(1)).state).toBe('open');
  });
});

describe('the thief in the cloister', () => {
  it('runs from the hero to the wall by the ladder, turns, and drops armour when he is hit', () => {
    const w = startAt(98, 14, (q) => {
      q.enemies = q.enemies.filter((e) => e.kind === 'thief');
      q.spawners = [];
    });
    const thief = w.enemies.find((e) => e.kind === 'thief')!;
    const x0 = thief.body.x;
    expect(thief.state).toBe('perch');
    const armour = w.pickups.filter((p) => p.kind === 'armour' && !p.hidden).length;
    step(w, A.Right);
    expect(thief.state).toBe('run');
    // The hero walks on and throws a spear every 24 ticks.
    for (let i = 1; i < 120 && w.enemies.includes(thief); i++) step(w, A.Right | (i % 24 === 0 ? A.Throw : 0));
    expect(w.enemies.includes(thief)).toBe(false);
    expect(thief.body.x).toBeGreaterThan(x0);
    expect(w.pickups.filter((p) => p.kind === 'armour' && !p.hidden).length).toBe(armour + 1);
  });
});

describe('every place reached is optional', () => {
  const LEVEL_TEXT = readFileSync(new URL('../../levels/level1.txt', import.meta.url), 'utf8');
  const REPLAY = JSON.parse(readFileSync(new URL('../../replays/full-run.json', import.meta.url), 'utf8')) as Replay;
  const ALLOWED = ALLOWED_PLACES;

  it('lets the bot win without a floor breaking, a bell tolling, a chest opening or a secret entered, except the window and by chance the statue', () => {
    const events: string[] = [];
    const entered = new Set<number>();
    const run = runReplay(LEVEL_TEXT, REPLAY, {
      until: (w) => {
        for (const e of w.events) events.push(e.type);
        const b = w.hero.body;
        const x = b.x + (b.w >> 1);
        const y = b.y + (b.h >> 1);
        for (const [n, r] of w.secrets) if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) entered.add(n);
        return false;
      },
    });
    const w = run.world;
    expect(w.mode).toBe('won');
    for (const type of ['floorBreak', 'crumble', 'toll', 'chestOpen', 'doorOpen', 'gateOpen']) expect(events, type).not.toContain(type);
    expect([...entered].filter((n) => !ALLOWED.includes(n))).toEqual([]);
    expect(w.found & ~ALLOWED.reduce((bits, n) => bits | placeBit(n), 0)).toBe(0);
    // The relic of place 2 is the only one the bot can come by.
    expect(w.relics).toBeLessThanOrEqual(1);
  });

  it('keeps the bot out of the places of the shrine, the cliff path and the bridge: no key, lever, chain, chest or chicken', () => {
    const events: string[] = [];
    const climbCols = new Set<number>();
    const entered = new Set<number>();
    const run = runReplay(LEVEL_TEXT, REPLAY, {
      until: (w) => {
        for (const e of w.events) events.push(e.type);
        const b = w.hero.body;
        const x = b.x + (b.w >> 1);
        const y = b.y + (b.h >> 1);
        if (w.hero.state === 'climb') climbCols.add(Math.floor(x / TILE));
        for (const [n, r] of w.secrets) if (n >= 9 && x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) entered.add(n);
        return false;
      },
    });
    const w = run.world;
    expect(w.mode).toBe('won');
    for (const type of ['doorOpen', 'lever', 'gateOpen', 'crumble', 'floorBreak', 'chestOpen', 'ropeCut']) expect(events, type).not.toContain(type);
    // The only ladder past the shrine is the one of the tower (column 268); no chain of places 9 to 13 is climbed.
    expect([...climbCols].filter((c) => c > 206 && c !== 268)).toEqual([]);
    expect([...entered]).toEqual([]);
    expect(w.chicken2).toBe(false);
    expect(w.key).toBe(false);
  });
});
