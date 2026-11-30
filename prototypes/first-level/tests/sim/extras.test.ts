import { describe, expect, it } from 'vitest';
import { hurtHero } from '../../src/sim/damage';
import { DEATH_LINES } from '../../src/sim/lines';
import { parseLevel, rainStart, zoneAt, type Level } from '../../src/sim/level';
import { DEATH_TICKS } from '../../src/sim/tuning';
import { createWorld, hashWorld, step, type SimOptions, type World } from '../../src/sim/world';

const FIXED: SimOptions = { jumpMode: 'fixed' };

function room(header: string[], row6: string): Level {
  const width = row6.length;
  const rows: string[] = [];
  for (let i = 0; i < 6; i++) rows.push('#' + '.'.repeat(width - 2) + '#');
  rows.push(row6);
  rows.push('#'.repeat(width));
  return parseLevel([...header, '---', ...rows].join('\n'));
}

describe('rubber chicken', () => {
  it('is taken like any pickup: score, pickup event with data -1, chicken flag', () => {
    const w = createWorld(room([], '#P.R......#'), 1, FIXED);
    expect(w.pickups).toHaveLength(1);
    expect(w.chicken).toBe(false);
    const before = hashWorld(w);
    // Put the hero on it.
    w.hero.body.x = w.pickups[0].x;
    step(w, 0);
    const ev = w.events.filter((e) => e.type === 'pickup');
    expect(ev).toHaveLength(1);
    expect(ev[0].data).toBe(-1);
    expect(w.score).toBe(1);
    expect(w.chicken).toBe(true);
    expect(hashWorld(w)).not.toBe(before);
  });
});

describe('death lines', () => {
  it('has the 14 lines', () => {
    expect(DEATH_LINES).toHaveLength(14);
  });

  it('never repeats the previous index over 50 deaths', () => {
    const w: World = createWorld(room([], '#P........#'), 7, FIXED);
    expect(w.deathLine).toBe(-1);
    let prev = -1;
    for (let n = 0; n < 50; n++) {
      w.lives = 99;
      w.hero.invuln = 0;
      hurtHero(w, 0);
      if (w.hero.armour) hurtHero(w, 0);
      // Armour breaks first; make sure the hero is dead.
      w.hero.invuln = 0;
      if (w.mode !== 'dying') hurtHero(w, 0);
      expect(w.mode).toBe('dying');
      expect(w.deathLine).toBeGreaterThanOrEqual(0);
      expect(w.deathLine).toBeLessThan(DEATH_LINES.length);
      expect(w.deathLine).not.toBe(prev);
      prev = w.deathLine;
      for (let i = 0; i < DEATH_TICKS + 1 && w.mode === 'dying'; i++) step(w, 0);
      expect(w.mode).toBe('play');
    }
  });
});

describe('zones and rain', () => {
  const lvl = room(['zones: gate:0, cloister : 40,crypt:20'], '#P........#');

  it('resolves boundaries', () => {
    expect(zoneAt(lvl, 0)).toBe('gate');
    expect(zoneAt(lvl, 19)).toBe('gate');
    expect(zoneAt(lvl, 20)).toBe('crypt');
    expect(zoneAt(lvl, 39)).toBe('crypt');
    expect(zoneAt(lvl, 40)).toBe('cloister');
    expect(zoneAt(lvl, 999)).toBe('cloister');
  });

  it('before the first start gives the first zone', () => {
    const l = room(['zones: a:5,b:10'], '#P........#');
    expect(zoneAt(l, 0)).toBe('a');
  });

  it('header keys are optional', () => {
    const l = room([], '#P........#');
    expect(zoneAt(l, 0)).toBe('gate');
    expect(zoneAt(l, 50)).toBe('gate');
    expect(rainStart(l)).toBeNull();
  });

  it('parses the rain column', () => {
    expect(rainStart(room(['rain: 120'], '#P........#'))).toBe(120);
    expect(rainStart(room(['rain: x'], '#P........#'))).toBeNull();
  });
});
