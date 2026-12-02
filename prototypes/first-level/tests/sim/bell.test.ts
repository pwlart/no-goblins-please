import { describe, expect, it } from 'vitest';
import { hurtHero } from '../../src/sim/damage';
import { enemyHitBy } from '../../src/sim/enemies';
import { px } from '../../src/sim/fixed';
import { A } from '../../src/sim/input';
import { parseLevel } from '../../src/sim/level';
import { TILE } from '../../src/sim/physics';
import { tollBell } from '../../src/sim/props';
import { BELL_SWARM, BELL_TOLLS } from '../../src/sim/tuning';
import { createWorld, step, type World } from '../../src/sim/world';

const FIXED = { jumpMode: 'fixed' } as const;
const COLS = 30;
const BELL_X = 10;

/** Floor in rows 10-11; the bell hangs in (10, 2) with its chain in column 10, rows 3-9; the hero stands in column 3. */
function room(): World {
  const rows: string[][] = [];
  for (let r = 0; r < 12; r++) rows.push(Array.from({ length: COLS }, (_, c) => (c === 0 || c === COLS - 1 || r >= 10 ? '#' : '.')));
  rows[9][3] = 'P';
  rows[2][BELL_X] = 'b';
  for (let r = 3; r <= 9; r++) rows[r][BELL_X] = '|';
  return createWorld(parseLevel(['links: 10,2>10,3', '---', ...rows.map((r) => r.join(''))].join('\n')), 1, FIXED);
}

const bellOf = (w: World) => w.props.find((p) => p.kind === 'bell')!;
const tolls = (w: World): number => bellOf(w).hp;
const swarm = (w: World) => w.enemies.filter((e) => e.kind === 'bellbat' && e.placed === -1 && e.aux.length > 1);

/** A hero spear in flight, just left of the bell, flying right. */
function spearAtBell(w: World): void {
  const b = bellOf(w);
  w.projectiles.push({
    id: w.nextId++,
    kind: 'spear',
    body: { x: b.tx * TILE - px(10), y: b.ty * TILE + px(6), w: px(16), h: px(4), vx: 512, vy: 0, onGround: false, onLadder: false },
    dir: 1,
    state: 'fly',
    timer: 0,
    owner: 'hero',
    volley: w.nextId,
    hits: [],
  });
}

function dieAndRespawn(w: World): void {
  w.hero.armour = 0;
  w.hero.invuln = 0;
  hurtHero(w, 0);
  for (let i = 0; i < 600 && !(w.mode === 'play' && w.hero.state !== 'dead'); i++) step(w, 0);
  expect(w.mode).toBe('play');
}

describe('the bell', () => {
  it('has the tuning of the plan', () => {
    expect(BELL_TOLLS).toBe(13);
    expect(BELL_SWARM).toBe(6);
  });

  it('a hero projectile on the bell tolls once and is spent', () => {
    const w = room();
    spearAtBell(w);
    const seen: number[] = [];
    for (let i = 0; i < 6; i++) {
      step(w, 0);
      for (const e of w.events) if (e.type === 'toll') seen.push(e.data);
    }
    expect(seen).toEqual([1]);
    expect(tolls(w)).toBe(1);
    expect(w.projectiles).toHaveLength(0);
  });

  it("climbing the bell's chain tolls once per new tile reached upwards", () => {
    const w = room();
    w.hero.body.x = BELL_X * TILE + px(2);
    const rows = new Set<number>();
    let got: number[] = [];
    for (let i = 0; i < 120; i++) {
      step(w, A.Up);
      if (w.hero.state === 'climb') {
        const row = Math.floor((w.hero.body.y + (w.hero.body.h >> 1)) / TILE);
        if (row >= 3 && row <= 9) rows.add(row);
      }
      got = got.concat(w.events.filter((e) => e.type === 'toll').map((e) => e.data));
    }
    expect(rows.size).toBeGreaterThan(3);
    expect(got).toEqual(Array.from({ length: rows.size }, (_, i) => i + 1));
  });

  it('going down and up the same chain tiles tolls nothing new', () => {
    const w = room();
    w.hero.body.x = BELL_X * TILE + px(2);
    for (let i = 0; i < 24; i++) step(w, A.Up);
    expect(w.hero.state).toBe('climb');
    const before = tolls(w);
    expect(before).toBeGreaterThan(0);
    for (let i = 0; i < 8; i++) step(w, A.Down);
    for (let i = 0; i < 8; i++) step(w, A.Up);
    expect(w.hero.state).toBe('climb');
    expect(tolls(w)).toBe(before);
  });

  it('the 13th toll releases six Bellbats at the bell; the last one to die drops a relic', () => {
    const w = room();
    const relic = w.pickups[w.pickups.length - 1];
    expect(relic.kind).toBe('relic');
    expect(relic.hidden).toBe(true);
    for (let i = 0; i < BELL_TOLLS - 1; i++) tollBell(w, bellOf(w));
    expect(swarm(w)).toHaveLength(0);
    tollBell(w, bellOf(w));
    expect(w.events.some((e) => e.type === 'swarm')).toBe(true);
    const bats = swarm(w);
    expect(bats).toHaveLength(BELL_SWARM);
    for (const e of bats) {
      expect(e.state).toBe('swoop');
      expect(e.spawner).toBe(-1);
      expect(Math.abs(e.body.x - BELL_X * TILE)).toBeLessThan(3 * TILE);
    }
    // More tolls during the swarm change nothing.
    tollBell(w, bellOf(w));
    expect(swarm(w)).toHaveLength(BELL_SWARM);
    for (let i = 0; i < BELL_SWARM - 1; i++) enemyHitBy(w, bats[i], null);
    expect(relic.hidden).toBe(true);
    enemyHitBy(w, bats[BELL_SWARM - 1], null);
    expect(relic.hidden).toBe(false);
    step(w, 0);
    expect(swarm(w)).toHaveLength(0);
  });

  it('hangs the swarm wave at the foot of the chain, wherever the hero is on the chain at the 13th toll', () => {
    const waves = [9, 5].map((feetRow) => {
      const w = room();
      w.hero.body.x = BELL_X * TILE + px(2);
      w.hero.body.y = (feetRow + 1) * TILE - w.hero.body.h;
      for (let i = 0; i < BELL_TOLLS; i++) tollBell(w, bellOf(w));
      return swarm(w).map((e) => e.originY);
    });
    expect(waves[0]).toHaveLength(BELL_SWARM);
    expect(waves[1]).toEqual(waves[0]);
  });

  it('the swarm bats follow the hero and never despawn', () => {
    const w = room();
    for (let i = 0; i < BELL_TOLLS; i++) tollBell(w, bellOf(w));
    for (let i = 0; i < 300; i++) {
      w.hero.invuln = 99;
      step(w, 0);
    }
    expect(swarm(w)).toHaveLength(BELL_SWARM);
  });

  it('a death during the swarm: bats gone, bell at 12 tolls, one more toll releases a new swarm, the relic still drops', () => {
    const w = room();
    for (let i = 0; i < BELL_TOLLS; i++) tollBell(w, bellOf(w));
    expect(swarm(w)).toHaveLength(BELL_SWARM);
    dieAndRespawn(w);
    expect(swarm(w)).toHaveLength(0);
    expect(tolls(w)).toBe(BELL_TOLLS - 1);
    tollBell(w, bellOf(w));
    const bats = swarm(w);
    expect(bats).toHaveLength(BELL_SWARM);
    for (const e of bats) enemyHitBy(w, e, null);
    const relic = w.pickups[w.pickups.length - 1];
    expect(relic.hidden).toBe(false);
    w.hero.body.x = relic.x;
    w.hero.body.y = relic.y + px(6) - w.hero.body.h;
    step(w, 0);
    expect(relic.taken).toBe(true);
    expect(w.relics).toBe(1);
  });

  it('the tolls stay after a respawn', () => {
    const w = room();
    for (let i = 0; i < 5; i++) tollBell(w, bellOf(w));
    dieAndRespawn(w);
    expect(tolls(w)).toBe(5);
  });

  it('a revealed relic stays revealed after a respawn', () => {
    const w = room();
    for (let i = 0; i < BELL_TOLLS; i++) tollBell(w, bellOf(w));
    for (const e of swarm(w)) enemyHitBy(w, e, null);
    const relic = w.pickups[w.pickups.length - 1];
    const x = relic.x;
    dieAndRespawn(w);
    expect(relic.hidden).toBe(false);
    expect(relic.x).toBe(x);
  });
});
