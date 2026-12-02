import { describe, expect, it } from 'vitest';
import { restoreRespawn } from '../../src/sim/damage';
import { px } from '../../src/sim/fixed';
import { A } from '../../src/sim/input';
import { parseLevel, PROP_LETTERS, T, tileAt, type Level } from '../../src/sim/level';
import { isOneWayTile, TILE } from '../../src/sim/physics';
import {
  createProps,
  KEPT_PROPS,
  openProp,
  PROP_KINDS,
  PROP_STATES,
  propHit,
  setPropTiles,
  type Prop,
} from '../../src/sim/props';
import { PROJECTILE_OWNERS, type Projectile } from '../../src/sim/projectiles';
import { createWorld, hashWorld, step, type World } from '../../src/sim/world';

const FIXED = { jumpMode: 'fixed' } as const;

function level(rows: string[], header: string[] = []): Level {
  return parseLevel([...header, '---', ...rows].join('\n'));
}

function world(rows: string[], header: string[] = []): World {
  return createWorld(level(rows, header), 1, FIXED);
}

function run(w: World, input: number, n = 1): void {
  for (let i = 0; i < n; i++) step(w, input);
}

/** A long room: floor in row 7, a wall in column 20, the hero in column 3 (feet on row 7). A prop letter goes to (10, 5), in the spear's line. */
function room(propLetter = '.'): string[] {
  const rows: string[] = [];
  for (let i = 0; i < 7; i++) rows.push('#' + '.'.repeat(19) + '#' + '.'.repeat(18) + '#');
  rows[5] = '#' + '.'.repeat(9) + propLetter + '.'.repeat(9) + '#' + '.'.repeat(18) + '#';
  rows[6] = '#..P' + '.'.repeat(16) + '#' + '.'.repeat(18) + '#';
  rows.push('#'.repeat(40));
  return rows;
}

function stuckSpears(w: World): Projectile[] {
  return w.projectiles.filter((p) => p.kind === 'spear' && p.state === 'stuck');
}

function propAt(w: World, kind: string): Prop {
  const p = w.props.find((q) => q.kind === kind);
  if (p === undefined) throw new Error(`no ${kind}`);
  return p;
}

describe('props: creation', () => {
  it('keeps the enum arrays in step with the letter table', () => {
    expect(PROP_KINDS).toEqual([
      'hiddenLadder', 'breaking', 'crumbling', 'cracked', 'barricade', 'door', 'gate', 'lever', 'spikes', 'slab',
      'shooter', 'barrel', 'rock', 'switch', 'niche', 'rope', 'chandelier', 'bell', 'chest',
    ]);
    expect(PROP_STATES).toEqual(['idle', 'armed', 'triggered', 'open', 'gone']);
    expect(PROJECTILE_OWNERS).toEqual(['hero', 'enemy', 'trap']);
    for (const kind of Object.values(PROP_LETTERS)) expect(PROP_KINDS).toContain(kind);
    expect(new Set(Object.values(PROP_LETTERS))).toEqual(new Set(PROP_KINDS));
  });

  it('solid props write their tiles into the world map, not the level', () => {
    const w = world(['#######', '#.%%..#', '#.%X..#', '#P....#', '#######']);
    const cracked = propAt(w, 'cracked');
    const barricade = propAt(w, 'barricade');
    expect(cracked.tiles).toEqual([1 * 7 + 2, 1 * 7 + 3, 2 * 7 + 2]);
    expect(barricade.tiles).toEqual([2 * 7 + 3]);
    for (const i of [...cracked.tiles, ...barricade.tiles]) {
      expect(w.map.tiles[i]).toBe(T.Solid);
      expect(w.level.tiles[i]).toBe(T.Empty);
    }
    expect([cracked.tx, cracked.ty, cracked.w, cracked.h]).toEqual([2, 1, 2, 2]);
    expect(w.map.tiles).not.toBe(w.level.tiles);
  });

  it('turns a hidden ladder into a ladder only when opened', () => {
    const w = world(['#####', '#.+.#', '#.+.#', '#P..#', '#####']);
    const p = propAt(w, 'hiddenLadder');
    expect(p.tiles.every((i) => w.map.tiles[i] === T.Empty)).toBe(true);
    openProp(w, p);
    expect(p.state).toBe('open');
    expect(p.tiles.every((i) => w.map.tiles[i] === T.Ladder)).toBe(true);
    expect(w.level.tiles[p.tiles[0]]).toBe(T.Empty);
  });

  it('starts every prop idle with no link, no hit points and unseen', () => {
    const w = world(['#######', '#.~_..#', '#P....#', '#######']);
    expect(w.props.map((p) => [p.kind, p.state, p.timer, p.hp, p.link, p.seen])).toEqual([
      ['breaking', 'idle', 0, 0, -1, false],
      ['crumbling', 'idle', 0, 0, -1, false],
    ]);
    expect(w.props.map((p) => p.id)).toEqual([0, 1]);
  });

  it('resolves links between props', () => {
    const w = world(['#########', '#.l...p.#', '#P......#', '#########'], ['links: 2,1>6,1']);
    expect(propAt(w, 'lever').link).toBe(w.props.indexOf(propAt(w, 'gate')));
    expect(propAt(w, 'gate').link).toBe(-1);
  });

  it('throws when a link names a tile without a prop', () => {
    const rows = ['#########', '#.l...p.#', '#P......#', '#########'];
    expect(() => world(rows, ['links: 2,1>5,1'])).toThrow(/links/);
    expect(() => world(rows, ['links: 3,1>6,1'])).toThrow(/links/);
  });
});

describe('chains', () => {
  it('is climbed like a ladder', () => {
    const climb = (c: string) => {
      const rows = ['#######', `#..${c}..#`, `#..${c}..#`, `#..${c}..#`, `#.P${c}..#`, '#######'];
      const w = world(rows);
      run(w, A.Right, 12);
      const trail: number[] = [];
      for (let i = 0; i < 80; i++) {
        step(w, A.Up);
        trail.push(w.hero.body.x, w.hero.body.y, w.hero.state === 'climb' ? 1 : 0);
      }
      return { trail, w };
    };
    const ladder = climb('H');
    const chain = climb('|');
    expect(chain.trail).toEqual(ladder.trail);
    expect(chain.trail).toContain(1);
    expect(chain.w.hero.body.y + chain.w.hero.body.h).toBeLessThan(4 * TILE);
  });

  it('has a one-way top tile and a passable body', () => {
    const w = world(['#####', '#...#', '#...#', '#...#', '#.|.#', '#.|.#', '#.|.#', '#P..#', '#####']);
    expect(tileAt(w.map, 2, 4)).toBe(T.Chain);
    expect(isOneWayTile(w.map, 2, 4)).toBe(true);
    expect(isOneWayTile(w.map, 2, 5)).toBe(false);
    expect(isOneWayTile(w.map, 2, 6)).toBe(false);
    // A body falling from above lands on the top tile.
    const h = w.hero;
    h.body.x = 2 * TILE + ((TILE - h.body.w) >> 1);
    h.body.y = px(16);
    h.state = 'fall';
    run(w, 0, 30);
    expect(h.body.onGround).toBe(true);
    expect(h.body.y + h.body.h).toBe(4 * TILE);
  });
});

describe('stuck spears and props', () => {
  it('removes a stuck spear whose tip lies in a tile that becomes empty', () => {
    const w = world(room('D'));
    run(w, A.Throw);
    run(w, 0, 100);
    expect(stuckSpears(w)).toHaveLength(1);
    const door = propAt(w, 'door');
    setPropTiles(w, door, T.Empty);
    expect(w.projectiles).toHaveLength(0);
    expect(w.map.tiles[door.tiles[0]]).toBe(T.Empty);
  });

  it('keeps a stuck spear while the tile stays solid', () => {
    const w = world(room('D'));
    run(w, A.Throw);
    run(w, 0, 100);
    setPropTiles(w, propAt(w, 'door'), T.Solid);
    expect(stuckSpears(w)).toHaveLength(1);
  });

  it.each(['%', 'x', 'N', 'b'])('a spear that hits the prop %s is spent and does not stick', (letter) => {
    const w = world(room(letter));
    const events: string[] = [];
    for (let i = 0; i < 100; i++) {
      step(w, i === 0 ? A.Throw : 0);
      events.push(...w.events.map((e) => e.type));
    }
    expect(stuckSpears(w)).toHaveLength(0);
    expect(w.projectiles).toHaveLength(0);
    expect(events).not.toContain('spearStick');
  });

  it('a spear still sticks in a solid prop that does not act on hits', () => {
    const w = world(room('~'));
    run(w, A.Throw);
    run(w, 0, 100);
    expect(stuckSpears(w)).toHaveLength(1);
  });

  it('a knife that hits a cracked wall is spent', () => {
    const w = world(room('%'));
    w.weapon = 'knives';
    run(w, A.Throw);
    run(w, 0, 40);
    expect(w.projectiles).toHaveLength(0);
  });

  it('propHit ignores enemy and trap projectiles', () => {
    const w = world(room('%'));
    const cracked = propAt(w, 'cracked');
    const body = {
      x: cracked.tx * TILE,
      y: cracked.ty * TILE,
      w: TILE,
      h: TILE,
      vx: 0,
      vy: 0,
      onGround: false,
      onLadder: false,
    };
    const make = (owner: Projectile['owner']): Projectile => ({
      id: 99, kind: 'ember', body, dir: 1, state: 'fly', timer: 0, owner, volley: 99, hits: [],
    });
    expect(propHit(w, make('enemy'))).toBe(false);
    expect(propHit(w, make('trap'))).toBe(false);
    expect(propHit(w, make('hero'))).toBe(true);
  });
});

describe('respawn', () => {
  const ALL = ['#########################', '#.+~_%XDpl^t<>BoxNr@bC..#', '#P......................#', '#########################'];

  it('keeps exactly the listed props', () => {
    expect([...KEPT_PROPS].sort()).toEqual(
      ['barrel', 'barricade', 'bell', 'cracked', 'chest', 'door', 'gate', 'hiddenLadder', 'lever', 'niche', 'switch'].sort(),
    );
  });

  it('restores reset props and keeps kept props (one of each)', () => {
    const w = world(ALL, ['chests: 21,1=armour']);
    expect(new Set(w.props.map((p) => p.kind))).toEqual(new Set(PROP_KINDS));
    const initial = w.map.tiles.slice();
    for (const p of w.props) {
      p.state = 'gone';
      p.timer = 7;
      p.hp = 3;
      p.seen = true;
      setPropTiles(w, p, T.Empty);
    }
    restoreRespawn(w);
    for (const p of w.props) {
      if (KEPT_PROPS.has(p.kind)) {
        expect([p.kind, p.state, p.timer, p.hp]).toEqual([p.kind, 'gone', 7, 3]);
        for (const i of p.tiles) expect(w.map.tiles[i]).toBe(T.Empty);
      } else {
        expect([p.kind, p.state, p.timer, p.hp]).toEqual([p.kind, 'idle', 0, 0]);
        for (const i of p.tiles) expect(w.map.tiles[i]).toBe(initial[i]);
      }
    }
    // The slab stays seen although the slab itself resets.
    expect(propAt(w, 'slab').seen).toBe(true);
  });

  it('restores the state taken at the checkpoint, not the start', () => {
    const w = world(['#########', '#.~.....#', '#P......#', '#########']);
    const floor = propAt(w, 'breaking');
    floor.timer = 4;
    floor.state = 'armed';
    w.respawn = { ...w.respawn, props: w.props.map((p) => ({ state: p.state, timer: p.timer, hp: p.hp })) };
    floor.state = 'gone';
    floor.timer = 0;
    setPropTiles(w, floor, T.Empty);
    restoreRespawn(w);
    expect([floor.state, floor.timer]).toEqual(['armed', 4]);
    expect(w.map.tiles[floor.tiles[0]]).toBe(T.Solid);
  });

  it('clears trap projectiles', () => {
    const w = world(room('.'));
    w.projectiles.push({
      id: 50, kind: 'ember', body: { x: 0, y: 0, w: 16, h: 16, vx: 0, vy: 0, onGround: false, onLadder: false },
      dir: 1, state: 'fly', timer: 0, owner: 'trap', volley: 50, hits: [],
    });
    restoreRespawn(w);
    expect(w.projectiles).toHaveLength(0);
  });
});

describe('hash', () => {
  const rows = ['#########', '#.~.t...#', '#P......#', '#########'];

  it('covers prop state, timer, hit points and the seen flag', () => {
    const base = hashWorld(world(rows));
    expect(hashWorld(world(rows))).toBe(base);
    const edits: ((p: Prop) => void)[] = [
      (p) => { p.state = 'armed'; },
      (p) => { p.timer = 1; },
      (p) => { p.hp = 1; },
      (p) => { p.seen = true; },
    ];
    const seen = new Set<number>([base]);
    for (const edit of edits) {
      const w = world(rows);
      edit(w.props[1]);
      const h = hashWorld(w);
      expect(seen.has(h)).toBe(false);
      seen.add(h);
    }
  });

  it('covers the prop snapshot of the respawn', () => {
    const base = hashWorld(world(rows));
    const w = world(rows);
    w.respawn.props[0].state = 'triggered';
    expect(hashWorld(w)).not.toBe(base);
  });

  it('tells trap projectiles from enemy ones', () => {
    const a = world(room('.'));
    const b = world(room('.'));
    const make = (owner: Projectile['owner']): Projectile => ({
      id: 50, kind: 'ember', body: { x: 0, y: 0, w: 16, h: 16, vx: 0, vy: 0, onGround: false, onLadder: false },
      dir: 1, state: 'fly', timer: 0, owner, volley: 50, hits: [],
    });
    a.projectiles.push(make('enemy'));
    b.projectiles.push(make('trap'));
    expect(hashWorld(a)).not.toBe(hashWorld(b));
  });
});

describe('createProps', () => {
  it('can be called on a fresh world and gives one prop per group', () => {
    const w = world(['#######', '#.%.%.#', '#P....#', '#######']);
    expect(createProps(w)).toHaveLength(2);
  });
});
