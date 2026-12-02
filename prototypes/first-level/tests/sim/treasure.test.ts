import { describe, expect, it } from 'vitest';
import { foundPlace, hurtHero } from '../../src/sim/damage';
import { A } from '../../src/sim/input';
import { parseLevel } from '../../src/sim/level';
import { TILE } from '../../src/sim/physics';
import { COIN_SCORE, DEATH_TICKS, RELIC_SCORE } from '../../src/sim/tuning';
import { createWorld, hashWorld, step, type World } from '../../src/sim/world';

const FIXED = { jumpMode: 'fixed' } as const;

/** A corridor: the hero in row 3 (file tiles), two rows of air and a wall above, the floor below. */
function corridor(mid: string, header: string[] = []): World {
  const wall = '#'.repeat(mid.length);
  const air = '#' + '.'.repeat(mid.length - 2) + '#';
  const text = [...header, '---', wall, air, air, mid, wall].join('\n');
  return createWorld(parseLevel(text), 1, FIXED);
}

function run(w: World, input: number, n = 1): void {
  for (let i = 0; i < n; i++) step(w, input);
}

function countEvents(w: World, type: string, n: number, input: number): number {
  let count = 0;
  for (let i = 0; i < n; i++) {
    step(w, input);
    count += w.events.filter((e) => e.type === type).length;
  }
  return count;
}

describe('relics and coins', () => {
  it('a relic gives 1000 points and counts', () => {
    const w = corridor('#P.$..#');
    expect(RELIC_SCORE).toBe(1000);
    run(w, A.Right, 40);
    expect(w.score).toBe(1000);
    expect(w.relics).toBe(1);
    expect(w.pickups[0].kind).toBe('relic');
    expect(w.pickups[0].taken).toBe(true);
  });

  it('a coin gives 50', () => {
    const w = corridor('#P.*..#');
    expect(COIN_SCORE).toBe(50);
    run(w, A.Right, 40);
    expect(w.score).toBe(50);
    expect(w.relics).toBe(0);
  });

  it('a hidden pickup cannot be taken', () => {
    const w = corridor('#P.*..#');
    w.pickups[0].hidden = true;
    run(w, A.Right, 40);
    expect(w.score).toBe(0);
    expect(w.pickups[0].taken).toBe(false);
  });

  it('the key and the golden spear are pickups; the key is held', () => {
    const w = corridor('#PK.Y..#');
    expect(w.pickups.map((p) => [p.kind, p.hidden])).toEqual([['key', false], ['golden', false]]);
    run(w, A.Right, 60);
    expect(w.key).toBe(true);
    expect(w.pickups.every((p) => p.taken)).toBe(true);
  });
});

describe('chests', () => {
  const chestRow = '#P.C..#';

  function chestWorld(content: string): World {
    return corridor(chestRow, [`chests: 3,3=${content}`]);
  }

  it('opens on touch and gives points once', () => {
    const w = chestWorld('points:2000');
    expect(countEvents(w, 'chestOpen', 40, A.Right)).toBe(1);
    expect(w.score).toBe(2000);
    expect(w.props[0].state).toBe('open');
    expect(countEvents(w, 'chestOpen', 40, A.Left) + countEvents(w, 'chestOpen', 40, A.Right)).toBe(0);
    expect(w.score).toBe(2000);
  });

  it('opens on touch and gives armour once', () => {
    const w = chestWorld('armour');
    w.hero.armour = 0;
    run(w, A.Right, 40);
    expect(w.hero.armour).toBe(1);
    run(w, A.Left, 40);
    run(w, A.Right, 40);
    expect(w.hero.armour).toBe(1);
  });

  it('opens on touch and gives a relic once', () => {
    const w = chestWorld('relic');
    run(w, A.Right, 40);
    expect(w.relics).toBe(1);
    expect(w.score).toBe(RELIC_SCORE);
    run(w, A.Left, 40);
    run(w, A.Right, 40);
    expect(w.relics).toBe(1);
    expect(w.score).toBe(RELIC_SCORE);
  });

  it('opens on touch and gives a weapon once', () => {
    const w = chestWorld('weapon:knives');
    run(w, A.Right, 40);
    expect(w.weapon).toBe('knives');
    expect(w.spare).toBe('spear');
    run(w, A.Left, 40);
    run(w, A.Right, 40);
    expect(w.weapon).toBe('knives');
    expect(w.score).toBe(0);
  });

  it('fails when the header is malformed, at world creation', () => {
    expect(() => chestWorld('gold')).toThrow(/chests/);
    expect(() => corridor('#P.....#', ['secrets: 14=1,3,1,1'])).toThrow(/secrets/);
    expect(() => corridor('#P.....#', ['secrets: 1=1,3,1'])).toThrow(/secrets/);
  });

  it('fails when a chest has no content or a content has no chest', () => {
    expect(() => corridor(chestRow)).toThrow(/chests/);
    expect(() => corridor('#P.....#', ['chests: 3,3=armour'])).toThrow(/chests/);
  });
});

describe('key and door', () => {
  it('a door stays shut when touched without the key', () => {
    const w = corridor('#P..D..#');
    run(w, A.Right, 80);
    expect(w.props[0].state).toBe('idle');
    expect(w.hero.body.x + w.hero.body.w).toBeLessThanOrEqual(4 * TILE);
    expect(countEvents(w, 'doorOpen', 10, A.Right)).toBe(0);
  });

  it('with the key it opens and the key is used', () => {
    const w = corridor('#PK.D..#');
    let opened = 0;
    for (let i = 0; i < 120; i++) {
      step(w, A.Right);
      opened += w.events.filter((e) => e.type === 'doorOpen').length;
    }
    expect(opened).toBe(1);
    expect(w.props[0].state).toBe('open');
    expect(w.key).toBe(false);
    expect(w.hero.body.x).toBeGreaterThan(5 * TILE);
  });
});

describe('found places', () => {
  it('counts as found the first time the body overlaps its area, once', () => {
    const w = corridor('#P.....#', ['secrets: 3=4,3,1,1']);
    expect(w.found).toBe(0);
    expect(countEvents(w, 'found', 60, A.Right)).toBe(1);
    expect(w.found).toBe(1 << 2);
    expect(countEvents(w, 'found', 60, A.Left) + countEvents(w, 'found', 60, A.Right)).toBe(0);
    expect(w.found).toBe(1 << 2);
  });

  it('foundPlace emits found with the place number once', () => {
    const w = corridor('#P.....#');
    foundPlace(w, 5);
    foundPlace(w, 5);
    expect(w.events.filter((e) => e.type === 'found').map((e) => e.data)).toEqual([5]);
    expect(w.found).toBe(1 << 4);
  });
});

describe('the second chicken', () => {
  it('counts on its own', () => {
    const w = corridor('#PR..R.#');
    expect(w.pickups.map((p) => p.kind)).toEqual(['chicken', 'chicken2']);
    run(w, A.Right, 20);
    expect(w.chicken).toBe(true);
    expect(w.chicken2).toBe(false);
    run(w, A.Right, 60);
    expect(w.chicken2).toBe(true);
  });

  it('reports data -2 in its pickup event', () => {
    const w = corridor('#PRR..#');
    const data: number[] = [];
    for (let i = 0; i < 60; i++) {
      step(w, A.Right);
      for (const e of w.events) if (e.type === 'pickup') data.push(e.data);
    }
    expect(data).toEqual([-1, -2]);
  });
});

describe('respawn', () => {
  const header = ['chests: 9,3=points:2000', 'secrets: 1=11,3,1,1'];
  const row = '#PS*.$.K.C.R.R.#';

  function dieAtEnd(w: World): void {
    w.hero.armour = 0;
    hurtHero(w, 0);
    run(w, 0, DEATH_TICKS);
    expect(w.mode).toBe('play');
  }

  it('keeps relics, the key, opened chests and found places', () => {
    const w = corridor(row, header);
    run(w, A.Right, 200);
    const score = w.score;
    expect(score).toBe(COIN_SCORE + RELIC_SCORE + 2000 + 2);
    expect(w.relics).toBe(1);
    expect(w.key).toBe(true);
    expect(w.found).toBe(1);
    expect(w.chicken && w.chicken2).toBe(true);
    dieAtEnd(w);
    expect(w.relics).toBe(1);
    expect(w.key).toBe(true);
    expect(w.found).toBe(1);
    expect(w.score).toBe(score);
    const kinds = Object.fromEntries(w.pickups.map((p) => [p.kind, p.taken]));
    expect(kinds).toMatchObject({ relic: true, key: true, chicken: true, chicken2: true });
    expect(w.props[0].state).toBe('open');
    // Walking over the spots again pays nothing but the coin.
    run(w, A.Right, 200);
    expect(w.score).toBe(score + COIN_SCORE);
    expect(w.relics).toBe(1);
  });

  it('brings coins back', () => {
    const w = corridor(row, header);
    run(w, A.Right, 200);
    const coin = w.pickups.find((p) => p.kind === 'coin');
    expect(coin?.taken).toBe(true);
    dieAtEnd(w);
    expect(coin?.taken).toBe(false);
  });

  it('changes the hash when the new state changes', () => {
    const a = corridor(row, header);
    const b = corridor(row, header);
    expect(hashWorld(a)).toBe(hashWorld(b));
    b.relics = 1;
    expect(hashWorld(a)).not.toBe(hashWorld(b));
    b.relics = 0;
    b.key = true;
    expect(hashWorld(a)).not.toBe(hashWorld(b));
    b.key = false;
    b.found = 1;
    expect(hashWorld(a)).not.toBe(hashWorld(b));
    b.found = 0;
    b.chicken2 = true;
    expect(hashWorld(a)).not.toBe(hashWorld(b));
    b.chicken2 = false;
    b.pickups[0].hidden = true;
    expect(hashWorld(a)).not.toBe(hashWorld(b));
  });
});
