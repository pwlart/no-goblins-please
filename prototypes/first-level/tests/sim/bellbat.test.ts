import { describe, expect, it } from 'vitest';
import { snapshotRespawn } from '../../src/sim/damage';
import type { Enemy } from '../../src/sim/enemies';
import { createSummonedBellbat } from '../../src/sim/enemies/bellbat';
import { px } from '../../src/sim/fixed';
import { A } from '../../src/sim/input';
import { killHero } from '../../src/sim/hero';
import { parseLevel, type Level } from '../../src/sim/level';
import { chestLineY } from '../../src/sim/projectiles';
import { isin } from '../../src/sim/trig';
import { BELLBAT_DROP, BELLBAT_SCORE, BELLBAT_SPEED, BELLBAT_SWING, DEATH_TICKS } from '../../src/sim/tuning';
import { createWorld, step, type SimOptions, type World } from '../../src/sim/world';

const TILE = px(16);
const FIXED: SimOptions = { jumpMode: 'fixed' };

/** 60 tiles wide, floor in row 7, hero at column `heroCol` in row 6; `row2` (bats) replaces the start of row 2. */
function room(heroCol: number, row2 = ''): Level {
  const width = 60;
  const rows: string[] = [];
  for (let i = 0; i < 6; i++) rows.push('#' + '.'.repeat(width - 2) + '#');
  if (row2) rows[2] = row2.padEnd(width - 1, '.') + '#';
  rows.push('#' + '.'.repeat(heroCol - 1) + 'P' + '.'.repeat(width - heroCol - 2) + '#');
  rows.push('#'.repeat(width));
  return parseLevel(['---', ...rows].join('\n'));
}

function bellbats(w: World): Enemy[] {
  return w.enemies.filter((e) => e.kind === 'bellbat');
}

function run(w: World, input: number, n: number): void {
  for (let i = 0; i < n; i++) {
    step(w, input);
    w.hero.invuln = 99;
  }
}

describe('Bellbat', () => {
  it('is placed by the level at the top of its tile, hanging', () => {
    const w = createWorld(room(4, '#...............v'), 1, FIXED);
    const b = bellbats(w)[0];
    expect(b.state).toBe('hang');
    expect(b.hp).toBe(1);
    expect(b.body.y).toBe(2 * TILE);
    expect(b.body.w).toBe(px(12));
    expect(b.body.h).toBe(px(10));
    expect(b.spawner).toBe(-1);
  });

  it('hangs still while the hero is further than 128 px away', () => {
    const w = createWorld(room(4, '#...............v'), 1, FIXED); // 12 tiles = 192 px
    const before = { ...bellbats(w)[0].body };
    run(w, 0, 90);
    const b = bellbats(w)[0];
    expect(b.state).toBe('hang');
    expect(b.body.x).toBe(before.x);
    expect(b.body.y).toBe(before.y);
  });

  it('swoops towards the hero once he is within 128 px, and never hangs again', () => {
    const w = createWorld(room(4, '#.........v'), 1, FIXED); // 6 tiles = 96 px away, bat on the right
    const x0 = bellbats(w)[0].body.x;
    run(w, 0, BELLBAT_DROP + 10);
    const b = bellbats(w)[0];
    expect(b.state).toBe('swoop');
    expect(b.body.vx).toBe(-BELLBAT_SPEED);
    expect(b.body.x).toBe(x0 - 10 * BELLBAT_SPEED);

    // It turns when the hero is on the other side, and keeps swooping.
    w.hero.body.x = b.body.x + px(100);
    run(w, 0, 1);
    expect(b.state).toBe('swoop');
    expect(b.body.vx).toBe(BELLBAT_SPEED);
  });

  it('wakes into drop, then swoops', () => {
    const w = createWorld(room(4, '#.........v'), 1, FIXED);
    run(w, 0, BELLBAT_DROP);
    expect(bellbats(w)[0].state).toBe('drop');
    run(w, 0, 1);
    expect(bellbats(w)[0].state).toBe('swoop');
  });

  it("drops straight down from its hanging height to its wave's lowest point, centred on the throwing line", () => {
    const w = createWorld(room(4, '#.........v'), 1, FIXED);
    const b = bellbats(w)[0];
    const x0 = b.body.x;
    const y0 = b.body.y;
    let prev = y0;
    for (let n = 1; n <= BELLBAT_DROP; n++) {
      run(w, 0, 1);
      expect(b.state).toBe('drop');
      expect(b.body.x).toBe(x0);
      expect(b.body.y).toBeGreaterThan(prev);
      prev = b.body.y;
    }
    // The wave's lowest point (isin 256), and the bat's centre on the line of a level throw.
    expect(b.body.y).toBe(b.originY + 256 * BELLBAT_SWING);
    expect(b.body.y + (b.body.h >> 1)).toBe(chestLineY(w.hero));
    expect(b.body.y).toBeGreaterThan(y0);
  });

  it('swoops on from the lowest point without a jump: the wave starts at phase 16, one phase step per tick', () => {
    const w = createWorld(room(4, '#.........v'), 1, FIXED);
    run(w, 0, BELLBAT_DROP);
    const b = bellbats(w)[0];
    const origin = b.originY;
    const dropEnd = b.body.y;
    expect(isin(16)).toBe(256);
    for (let n = 1; n <= 40; n++) {
      const before = b.body.y;
      run(w, 0, 1);
      expect(b.state).toBe('swoop');
      expect(b.body.y).toBe(origin + isin(16 + n - 1) * BELLBAT_SWING);
      // No step larger than one step of the sine table.
      expect(Math.abs(b.body.y - before)).toBeLessThanOrEqual(25 * BELLBAT_SWING);
    }
    // Its first swoop tick is where the drop ended.
    const again = createWorld(room(4, '#.........v'), 1, FIXED);
    run(again, 0, BELLBAT_DROP + 1);
    expect(bellbats(again)[0].body.y).toBe(dropEnd);
  });

  it('the lowest point of each swing crosses the throwing line, once every 64 ticks', () => {
    const w = createWorld(room(4, '#.........v'), 1, FIXED);
    run(w, 0, 1);
    const line = chestLineY(w.hero);
    const b = bellbats(w)[0];
    run(w, 0, BELLBAT_DROP - 1);
    const lowest: number[] = [];
    for (let n = 0; n < 128; n++) {
      run(w, 0, 1);
      expect(b.state).toBe('swoop');
      if (b.body.y === b.originY + 256 * BELLBAT_SWING) {
        lowest.push(n);
        expect(b.body.y).toBeLessThanOrEqual(line);
        expect(b.body.y + b.body.h).toBeGreaterThan(line);
      }
    }
    expect(lowest).toEqual([0, 64]);
  });

  it('a summoned Bellbat still passes without a drop', () => {
    const w = createWorld(room(4, '#.........v'), 1, FIXED);
    const b = createSummonedBellbat(w, 99, 10, 2);
    expect(b.state).toBe('pass');
    w.enemies = [b];
    const origin = b.originY;
    for (let n = 1; n <= 20; n++) {
      run(w, 0, 1);
      expect(b.state).toBe('pass');
      expect(b.body.y).toBe(origin + isin(Math.floor((n - 1) / 2)) * 24);
    }
  });

  it('flies through tiles', () => {
    // A wall tile in row 2 between bat and hero.
    const w = createWorld(room(4, '#.........v'), 1, FIXED);
    w.map.tiles[2 * w.map.w + 7] = 1;
    const x0 = bellbats(w)[0].body.x;
    run(w, 0, BELLBAT_DROP + 50);
    const b = bellbats(w)[0];
    expect(b.body.x + b.body.w).toBeLessThanOrEqual(7 * TILE);
    expect(b.body.x).toBe(x0 - 50 * BELLBAT_SPEED);
  });

  it('is removed when more than 320 px from the hero', () => {
    const w = createWorld(room(4, '#.........v'), 1, FIXED);
    run(w, 0, 3);
    expect(bellbats(w)).toHaveLength(1);
    w.hero.body.x += px(600);
    run(w, 0, 1);
    expect(bellbats(w)).toHaveLength(0);
  });

  it('dies to one spear and scores', () => {
    const w = createWorld(room(4, '#.........v'), 1, FIXED);
    const b = bellbats(w)[0];
    // On the line of the spear, just in front of the hero.
    b.body.y = b.originY = w.hero.body.y + px(8);
    b.body.x = w.hero.body.x + w.hero.body.w + px(24);
    const events: string[] = [];
    step(w, A.Throw);
    for (let i = 0; i < 20; i++) {
      step(w, 0);
      w.hero.invuln = 99;
      for (const e of w.events) events.push(e.type);
    }
    expect(events).toContain('enemyDie');
    expect(bellbats(w)).toHaveLength(0);
    expect(w.score).toBe(BELLBAT_SCORE);
  });

  it('hurts the hero on touch', () => {
    const w = createWorld(room(4, '#.........v'), 1, FIXED);
    const b = bellbats(w)[0];
    b.body.x = w.hero.body.x;
    b.body.y = b.originY = w.hero.body.y;
    step(w, 0);
    expect(w.hero.armour).toBe(0);
  });

  it('is restored after a respawn with a new id, unless killed before the checkpoint', () => {
    const w = createWorld(room(4, '#.........v.v'), 1, FIXED);
    const [first, second] = bellbats(w);
    const oldIds = [first.id, second.id];
    const start = { x: second.body.x, y: second.body.y };

    // The first bat dies before the checkpoint.
    w.placed[0].killed = true;
    w.enemies = w.enemies.filter((e) => e.id !== first.id);
    w.respawn = snapshotRespawn(w);

    // The second one swoops about, then the hero dies.
    run(w, 0, BELLBAT_DROP + 5);
    expect(bellbats(w)[0].state).toBe('swoop');
    w.lives = 2;
    killHero(w);
    for (let i = 0; i < DEATH_TICKS && w.mode !== 'play'; i++) step(w, 0);
    expect(w.mode).toBe('play');

    const after = bellbats(w);
    expect(after).toHaveLength(1);
    expect(after[0].state).toBe('hang');
    expect(after[0].body.x).toBe(start.x);
    expect(after[0].body.y).toBe(start.y);
    expect(oldIds).not.toContain(after[0].id);
    expect(after[0].id).toBeLessThan(w.nextId);
  });
});
