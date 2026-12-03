import { describe, expect, it } from 'vitest';
import { GOBLIN_ENTER, GOBLIN_END, createEntityAnim, goblinDragAt, updateEntityAnim, type Corpse } from '../../src/render/entity-anim';
import { px } from '../../src/sim/fixed';
import { parseLevel } from '../../src/sim/level';
import { createWorld, step } from '../../src/sim/world';

const corpse = (kind: string, x = 100): Corpse => ({ kind, dir: 1, x: px(x), y: px(100), start: 0, ticks: 20 });
const EDGE_RIGHT = 260;
const EDGE_LEFT = -20;

describe('a goblin drags a dead Hollow away', () => {
  it('comes only for Hollows, not for a Bellbat, the boss or any other kind', () => {
    for (const kind of ['bellbat', 'warden', 'censer', 'mimic', 'fiend', 'thief', 'guardian']) {
      for (let age = 0; age < GOBLIN_END + 10; age += 5) expect(goblinDragAt(corpse(kind), age, EDGE_RIGHT)).toBeNull();
    }
    expect(goblinDragAt(corpse('hollow'), GOBLIN_ENTER + 5, EDGE_RIGHT)).not.toBeNull();
  });

  it('shows up at the nearer screen edge within 20 ticks and is not there before', () => {
    expect(GOBLIN_ENTER).toBeLessThanOrEqual(20);
    expect(goblinDragAt(corpse('hollow'), GOBLIN_ENTER - 1, EDGE_RIGHT)).toBeNull();
    const first = goblinDragAt(corpse('hollow'), GOBLIN_ENTER, EDGE_RIGHT)!;
    expect(first.x).toBeGreaterThanOrEqual(EDGE_RIGHT);
    const left = goblinDragAt(corpse('hollow'), GOBLIN_ENTER, EDGE_LEFT)!;
    expect(left.x).toBeLessThanOrEqual(EDGE_LEFT);
  });

  it('takes the corpse with it: it moves, follows the goblin and leaves the view', () => {
    const c = corpse('hollow');
    const start = 100;
    let moved = false;
    let last = goblinDragAt(c, GOBLIN_ENTER, EDGE_RIGHT)!;
    expect(last.corpseX).toBe(start);
    for (let age = GOBLIN_ENTER; age < GOBLIN_END; age++) {
      const g = goblinDragAt(c, age, EDGE_RIGHT)!;
      expect(g).not.toBeNull();
      if (g.corpseX !== start) moved = true;
      if (moved) expect(Math.abs(g.x - g.corpseX)).toBeLessThan(24);
      last = g;
    }
    expect(moved).toBe(true);
    expect(last.corpseX).toBeGreaterThan(EDGE_RIGHT);
    expect(goblinDragAt(c, GOBLIN_END, EDGE_RIGHT)).toBeNull();
  });

  it('drags in about 90 ticks', () => {
    const c = corpse('hollow');
    let grab = -1;
    for (let age = GOBLIN_ENTER; age < GOBLIN_END; age++) {
      if (grab < 0 && goblinDragAt(c, age, EDGE_RIGHT)!.corpseX !== 100) grab = age;
    }
    expect(GOBLIN_END - grab).toBeGreaterThanOrEqual(80);
    expect(GOBLIN_END - grab).toBeLessThanOrEqual(100);
  });

  it('keeps a dead Hollow around until the goblin is done, a dead Bellbat only for its death animation', () => {
    const ROOM = ['---', '#########################', '#.P....v..c..F..........#', '#.......................#', '#########################'].join('\n');
    const w = createWorld(parseLevel(ROOM), 1, { jumpMode: 'fixed' });
    for (let i = 0; i < 3; i++) step(w, 0);
    const st = createEntityAnim();
    updateEntityAnim(st, w);
    const e = w.enemies.find((q) => q.kind === 'hollow') ?? w.enemies[0];
    const b = e.body;
    w.enemies = w.enemies.filter((q) => q !== e);
    w.tick++;
    w.events = [{ type: 'enemyDie', x: b.x + (b.w >> 1), y: b.y + (b.h >> 1), data: 0 }];
    updateEntityAnim(st, w);
    expect(st.corpses).toHaveLength(1);
    w.events = [];
    w.tick += 100;
    updateEntityAnim(st, w);
    expect(st.corpses).toHaveLength(e.kind === 'hollow' ? 1 : 0);
    w.tick += 100;
    updateEntityAnim(st, w);
    expect(st.corpses).toHaveLength(0);
  });
});
