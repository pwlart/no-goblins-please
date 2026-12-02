import { describe, expect, it } from 'vitest';
import { parseLevel } from '../../src/sim/level';
import { createHero } from '../../src/sim/hero';
import { parseSecrets, T, tileAt, zoneAt } from '../../src/sim/level';
import { stuckSpearPlatforms } from '../../src/sim/projectiles';
import { COIN_SCORE, RELIC_SCORE, SPIKES_OUT, SPIKES_PERIOD } from '../../src/sim/tuning';
import { createWorld, step, type World } from '../../src/sim/world';
import { A, calm, feetPx, heroCol, LEVEL1, mapRow, placeBit, play, propAt, startAt, until, walkTo } from './places';

/** The left edge of the hero's body in world pixels. */
const bx = (w: World): number => w.hero.body.x / 256;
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
/** The height (world px) of the top of a file row: where a hero standing on that row has his feet. */
const rowTop = (ty: number): number => ty * 16;

describe('the level file carries places 9 to 13', () => {
  it('has the secret areas, in file coordinates and in the right zones', () => {
    const secrets = parseSecrets(LEVEL1);
    for (let n = 9; n <= 13; n++) expect(secrets.has(n), `secret ${n}`).toBe(true);
    // Place 9 is the vault room (map row 16 to 19), cut into the rock under the shrine.
    expect(secrets.get(9)).toEqual({ x: 207, y: mapRow(16), w: 16, h: 4 });
    expect(zoneAt(LEVEL1, secrets.get(9)!.x)).toBe('shrine');
    expect(zoneAt(LEVEL1, secrets.get(10)!.x)).toBe('cliff');
    for (const n of [11, 12, 13]) expect(zoneAt(LEVEL1, secrets.get(n)!.x), `place ${n}`).toBe('bridge');
  });

  it('keeps the walkway of the bridge free: the cage, the chain and the hatch sit above or beside the walking hero', () => {
    const w = startAt(390, 9, calm());
    // Rows 12 and 13 are the two rows a standing hero fills; nothing solid is in them under the arch.
    for (let tx = 388; tx <= 440; tx++) {
      for (const ty of [12, 13]) expect([T.Empty, T.Chain], `tile ${tx},${ty}`).toContain(tileAt(w.map, tx, ty));
    }
    // The cage (the gate linked to the lever) hangs under the arch, above the walkway.
    const cage = w.props[propAt(w, 'lever', 275, mapRow(6)).link];
    expect(cage.kind).toBe('gate');
    expect(cage.ty + cage.h - 1).toBeLessThan(12);
  });
});

describe('place 9: the vault under the shrine', () => {
  /** On the shrine floor left of the door (feet on row 19), the way the hero comes from the checkpoint. Starts beside the entrance. */
  const shrine = (setup?: (w: World) => void): World =>
    startAt(212, 14, (w) => {
      calm()(w);
      setup?.(w);
    });
  /** In the vault on its floor, at tile column `tx` (starts inside). */
  const inVault = (tx: number, setup?: (w: World) => void): World =>
    startAt(tx, 19, (w) => {
      calm()(w);
      setup?.(w);
    });

  it('needs the key from the cellar: without it the door stays shut and the hero walks over it', () => {
    const w = shrine();
    const door = propAt(w, 'door', 216, mapRow(15));
    expect(w.key).toBe(false);
    const events = playEvents(w, A.Right, 160);
    expect(events).not.toContain('doorOpen');
    expect(door.state).toBe('idle');
    expect(heroCol(w)).toBeGreaterThan(218);
    expect(feetPx(w)).toBe(rowTop(19));
    expect(w.found & placeBit(9)).toBe(0);
  });

  it('opens under a hero who carries the key, and he drops into the vault', () => {
    const w = shrine((q) => {
      q.key = true;
    });
    const door = propAt(w, 'door', 216, mapRow(15));
    const events = playEvents(w, A.Right, 60);
    expect(events).toContain('doorOpen');
    expect(door.state).toBe('open');
    expect(w.key).toBe(false);
    // He lands on the top of the chain that stands under the hole, and climbs down it to the floor of the vault.
    until(w, 0, (q) => q.hero.body.onGround && feetPx(q) > rowTop(19), 60);
    expect(feetPx(w)).toBe(rowTop(20));
    until(w, A.Down, (q) => q.hero.body.onGround && feetPx(q) > rowTop(23), 200);
    expect(feetPx(w)).toBe(rowTop(24));
    expect(w.found & placeBit(9)).toBe(placeBit(9));
  });

  it('has spikes between the landing and the relic that hurt while out, and a jump over them takes the relic', () => {
    expect(SPIKES_OUT).toBeLessThan(SPIKES_PERIOD);
    // Standing in the spikes costs armour once they are out.
    const hurt = inVault(211, (q) => {
      q.hero.armour = 1;
    });
    let out = false;
    for (let i = 0; i < SPIKES_PERIOD; i++) {
      step(hurt, 0);
      out = out || hasEvent(hurt, 'spikesOut');
    }
    expect(out).toBe(true);
    expect(hurt.hero.armour).toBe(0);

    // A jump over the spikes (column 211) takes the relic untouched.
    const w = inVault(215, (q) => {
      q.hero.armour = 1;
    });
    const score = w.score;
    until(w, A.Left, (q) => bx(q) <= 212 * 16 + 4, 200);
    step(w, A.Jump | A.Left);
    until(w, A.Left, (q) => q.hero.body.onGround, 60);
    expect(heroCol(w)).toBeLessThan(211);
    until(w, A.Left, (q) => q.relics === 1, 120);
    expect(w.relics).toBe(1);
    expect(w.score - score).toBeGreaterThanOrEqual(RELIC_SCORE);
    expect(w.hero.armour).toBe(1);
  });

  it('leads up a chain to the opened door, and the hero jumps out', () => {
    const w = shrine((q) => {
      q.key = true;
    });
    play(w, [[A.Right, 60]]);
    until(w, 0, (q) => q.hero.body.onGround && feetPx(q) > rowTop(23), 60);
    walkTo(w, 216);
    until(w, A.Up, (q) => q.hero.state === 'stand' && feetPx(q) < rowTop(22), 300);
    expect(feetPx(w)).toBe(rowTop(20));
    step(w, A.Jump | A.Left);
    until(w, A.Left, (q) => q.hero.body.onGround, 60);
    expect(feetPx(w)).toBe(rowTop(19));
  });

  it('opens the side door to a coin cache when a thrown spear hits the niche', () => {
    const w = inVault(209);
    const gate = propAt(w, 'gate', 223, mapRow(18));
    expect(gate.state).toBe('idle');
    step(w, A.Left | A.Throw);
    until(w, 0, () => gate.state === 'open', 40);
    expect(gate.state).toBe('open');
    expect(propAt(w, 'niche', 206, mapRow(18)).state).toBe('open');
    // The spear is spent on the niche: it is not stuck anywhere and the hero can throw again.
    expect(stuckSpearPlatforms(w)).toHaveLength(0);
    const before = w.score;
    until(w, A.Right, (q) => q.score - before >= 3 * COIN_SCORE, 400);
    expect(w.score - before).toBe(3 * COIN_SCORE);
    expect(heroCol(w)).toBeGreaterThanOrEqual(224);
  });
});

describe('place 10: spear stairs against the rock above the cliff path', () => {
  /** On the top of the ladder of the tower (feet at the top of row 11), where the rock face is next to him. Starts beside the entrance. */
  const ladderTop = (setup?: (w: World) => void): World =>
    startAt(268, 6, (w) => {
      calm()(w);
      setup?.(w);
    });
  const spears = (w: World): number => stuckSpearPlatforms(w).length;

  it('is a rock mass above the route: the way below it stays free', () => {
    const w = ladderTop();
    for (let tx = 254; tx <= 268; tx++) {
      for (let ty = 10; ty <= 14; ty++) {
        if (tx === 268 && ty >= 11) continue;
        expect(tileAt(w.map, tx, ty), `tile ${tx},${ty}`).not.toBe(T.Solid);
      }
    }
  });

  it('is reached on spear stairs: he throws spears into the rock face and climbs them to the ledge', () => {
    const w = ladderTop();
    const climb = (rise: number): void => {
      const top = feetPx(w);
      step(w, A.Jump);
      until(w, 0, (q) => q.hero.body.onGround && feetPx(q) < top - rise + 1, 60);
    };
    step(w, A.Left | A.Throw);
    until(w, 0, () => spears(w) === 1, 40);
    climb(20);
    expect(feetPx(w)).toBe(154);
    // The second spear a little later, so the first one is still under his feet while the second flies (it stays stuck for 2 s).
    play(w, [[0, 24]]);
    step(w, A.Throw);
    until(w, 0, () => spears(w) === 2, 40);
    climb(20);
    expect(feetPx(w)).toBe(132);
    // The third spear right away: spears stuck in the rock no longer use up the two throw slots.
    play(w, [[0, 12]]);
    step(w, A.Throw);
    until(w, 0, () => spears(w) === 3, 40);
    climb(20);
    expect(feetPx(w)).toBe(110);
    // Up onto the rock.
    step(w, A.Jump | A.Left);
    until(w, A.Left, (q) => q.hero.body.onGround && feetPx(q) < 100, 60);
    expect(feetPx(w)).toBe(rowTop(6));
    expect(w.found & placeBit(10)).toBe(placeBit(10));
  });

  it('holds a chest with armour on top of the rock', () => {
    const w = startAt(260, 1, (q) => {
      calm()(q);
      q.hero.armour = 0;
    });
    expect(feetPx(w)).toBe(rowTop(6));
    const events = playEvents(w, A.Right, 40);
    expect(events).toContain('chestOpen');
    expect(w.hero.armour).toBe(1);
  });

  it('cannot be climbed from the path: a spear thrown there flies on under the rock', () => {
    const w = startAt(260, 10, calm());
    expect(feetPx(w)).toBe(rowTop(15));
    step(w, A.Throw | A.Right);
    play(w, [[0, 120]]);
    expect(stuckSpearPlatforms(w).every((r) => r.y / 256 > 160)).toBe(true);
  });
});

describe('place 11: the lever on the cliff path and the cage under the arch', () => {
  it('pulls the lever on the tower top; the cage under the arch opens', () => {
    const w = startAt(270, 6, calm());
    const cage = w.props[propAt(w, 'lever', 275, mapRow(6)).link];
    expect(cage.state).toBe('idle');
    expect(tileAt(w.map, cage.tx, cage.ty)).toBe(T.Solid);
    walkTo(w, 275);
    const events = playEvents(w, A.Up, 4);
    expect(events).toContain('lever');
    expect(events).toContain('gateOpen');
    expect(cage.state).toBe('open');
    for (const i of cage.tiles) expect(w.map.tiles[i]).toBe(T.Empty);
  });

  it('gives the armour to a hero who jumps into the open cage on the bridge', () => {
    const w = startAt(270, 6, calm());
    walkTo(w, 275);
    play(w, [[A.Up, 4]]);
    // The hero is now on the bridge under the cage (the long walk there is the main route; this test moves him).
    w.hero = createHero(w.map, 399, mapRow(9));
    w.hero.armour = 0;
    const events = playEvents(w, A.Jump, 30);
    expect(events).toContain('pickup');
    expect(w.hero.armour).toBe(1);
    expect(w.found & placeBit(11)).toBe(placeBit(11));
  });

  it('keeps the cage shut until the lever is pulled: jumping under it takes nothing', () => {
    const w = startAt(399, 9, (q) => {
      calm()(q);
      q.hero.armour = 0;
    });
    play(w, [
      [A.Jump, 20],
      [0, 40],
    ]);
    expect(w.hero.armour).toBe(0);
    expect(w.found & placeBit(11)).toBe(0);
    expect(feetPx(w)).toBe(rowTop(14));
  });
});

describe('place 12: the ledge under the bridge', () => {
  it('has a hatch in the walkway that is ground: the hero walks over the chain top', () => {
    const w = startAt(346, 9, calm());
    until(w, A.Right, (q) => heroCol(q) >= 358, 200);
    expect(feetPx(w)).toBe(rowTop(14));
    expect(w.found & placeBit(12)).toBe(0);
  });

  it('is reached down the chain; a chest with 3000 points lies on the ledge', () => {
    const w = startAt(350, 9, calm());
    walkTo(w, 352);
    until(w, A.Down, (q) => q.hero.state === 'climb', 20);
    expect(w.hero.state).toBe('climb');
    until(w, A.Down, (q) => q.hero.body.onGround && feetPx(q) > rowTop(20), 300);
    expect(feetPx(w)).toBe(rowTop(21));
    expect(w.found & placeBit(12)).toBe(placeBit(12));
    const before = w.score;
    const events = playEvents(w, A.Right, 60);
    expect(events).toContain('chestOpen');
    expect(w.score - before).toBe(3000);
  });

  it('lets the hero climb back up to the bridge', () => {
    const w = startAt(352, 16, calm());
    expect(feetPx(w)).toBe(rowTop(21));
    until(w, A.Up, (q) => q.hero.state === 'stand' && feetPx(q) < rowTop(15), 300);
    expect(feetPx(w)).toBe(rowTop(14));
  });
});

describe('place 13: the second rubber chicken above the arch', () => {
  /** The bridge walkway under the arch, left of the chain (starts beside the entrance). */
  const walkway = (setup?: (w: World) => void): World =>
    startAt(394, 9, (w) => {
      calm()(w);
      setup?.(w);
    });
  const crumbles = (w: World): string[] => w.props.filter((p) => p.kind === 'crumbling' && p.tx > 390).map((p) => p.state);

  /** Walks to the right end of the ledge the hero stands on (body left edge `edgeX`), then jumps right. */
  function hop(w: World, edgeX: number): void {
    until(w, A.Right, () => bx(w) >= edgeX, 60);
    step(w, A.Jump | A.Right);
    until(w, A.Right, (q) => q.hero.body.onGround, 60);
  }

  it('climbs the chain, jumps through the hatch and takes the ledges to the chicken', () => {
    const w = walkway();
    expect(w.chicken2).toBe(false);
    walkTo(w, 396);
    until(w, A.Up, (q) => q.hero.state === 'stand' && feetPx(q) < rowTop(12), 200);
    expect(feetPx(w)).toBe(rowTop(11));
    step(w, A.Jump);
    until(w, 0, (q) => q.hero.body.onGround, 60);
    expect(feetPx(w)).toBe(rowTop(10));
    until(w, A.Right, () => bx(w) >= 6355, 100);
    step(w, A.Jump | A.Right);
    until(w, A.Right, (q) => q.hero.body.onGround, 60);
    expect(feetPx(w)).toBe(rowTop(8));
    hop(w, 6403);
    expect(feetPx(w)).toBe(rowTop(6));
    hop(w, 6451);
    expect(feetPx(w)).toBe(rowTop(4));
    expect(w.found & placeBit(13)).toBe(placeBit(13));
    hop(w, 6499);
    expect(feetPx(w)).toBe(rowTop(3));
    until(w, A.Right, (q) => q.chicken2, 100);
    expect(w.chicken2).toBe(true);
    expect(w.chicken).toBe(false);
  });

  it('counts the chicken at the far end as the second one and the chicken of the niche as the first', () => {
    const w = walkway();
    const at = (kind: string): number[] => w.pickups.filter((p) => p.kind === kind).map((p) => Math.floor(p.x / 256 / 16));
    expect(at('chicken')).toEqual([142]);
    expect(at('chicken2')).toEqual([409]);
  });

  it('lets a ledge fall half a second after the first step, and the hero lands on the bridge, not in the abyss', () => {
    // Standing on the second ledge, the hero waits until it crumbles under him.
    const w = startAt(402, 1, calm());
    expect(feetPx(w)).toBe(rowTop(6));
    let lowest = 0;
    const events: string[] = [];
    for (let i = 0; i < 400; i++) {
      step(w, 0);
      for (const e of w.events) events.push(e.type);
      lowest = Math.max(lowest, feetPx(w));
    }
    expect(events).toContain('crumble');
    expect(crumbles(w)).toContain('gone');
    // He ends on the arch or on the walkway, never below the deck of the bridge, and is still alive.
    expect(w.mode).toBe('play');
    expect(w.hero.body.onGround).toBe(true);
    expect([rowTop(10), rowTop(14)]).toContain(feetPx(w));
    expect(lowest).toBeLessThanOrEqual(rowTop(14));
  });

  it.each([
    ['first', 400, 3, [144, 160]],
    ['third', 405, -1, [160]],
  ])('lets the %s crumbling ledge fall under a waiting hero, who lands on the arch, not in the abyss', (_name, tx, mapY, ends) => {
    const w = startAt(tx, mapY, calm());
    const start = feetPx(w);
    let lowest = 0;
    const events: string[] = [];
    for (let i = 0; i < 300; i++) {
      step(w, 0);
      for (const e of w.events) events.push(e.type);
      lowest = Math.max(lowest, feetPx(w));
    }
    expect(events).toContain('crumble');
    expect(w.mode).toBe('play');
    expect(w.hero.body.onGround).toBe(true);
    expect(feetPx(w)).toBeGreaterThan(start);
    expect(ends).toContain(feetPx(w));
    expect(lowest).toBeLessThanOrEqual(rowTop(14));
  });

  it('drops a hero on the top ledge past the end of the arch onto the walkway', () => {
    const w = startAt(409, -2, calm());
    expect(feetPx(w)).toBe(rowTop(3));
    until(w, A.Right, (q) => q.hero.body.onGround && feetPx(q) > rowTop(4), 200);
    expect(feetPx(w)).toBe(rowTop(14));
    expect(w.mode).toBe('play');
  });
});

describe('doors keep their rules', () => {
  /** A corridor with a door in the wall and a key in front of it (side touch). */
  const corridor = (mid: string): World =>
    createWorld(parseLevel(['---', '########', '#......#', '#......#', mid, '########'].join('\n')), 1, { jumpMode: 'fixed' });

  it('still opens by touch from the side with the key, and stays shut without it', () => {
    const keyed = corridor('#PK.D..#');
    const events = playEvents(keyed, A.Right, 120);
    expect(events).toContain('doorOpen');
    expect(keyed.key).toBe(false);
    const bare = corridor('#P..D..#');
    expect(playEvents(bare, A.Right, 120)).not.toContain('doorOpen');
    expect(bare.props[0].state).toBe('idle');
  });
});

describe('the key from the cellar opens the vault, end to end', () => {
  it('takes the real key in the cellar, leaves by the switch and the gate, crosses the tower and opens the door of the vault', () => {
    // One world, one start tile (the hall, beside the hole of place 7): no flag set, no teleport.
    const w = startAt(154, 14, calm());
    const door = propAt(w, 'door', 216, mapRow(15));
    expect(w.key).toBe(false);
    // The flask lies near the hole; the hero crouches on the breaking floor and drops into the cellar.
    until(w, A.Right, (q) => heroCol(q) >= 161, 400);
    expect(playEvents(w, A.Down, 30)).toContain('floorBreak');
    play(w, [[0, 60]]);
    expect(w.found & placeBit(7)).toBe(placeBit(7));
    // A flask burns the barricade, and the key (the K of the level) is his.
    until(w, A.Right, (q) => bx(q) >= 164 * 16, 200);
    play(w, [[A.Right | A.Throw, 1], [0, 90]]);
    expect(until(w, A.Right, (q) => q.key, 400)).toBe(true);
    // Out the legitimate way: a throw at the wall switch opens the gate beyond the hole, a chain leads up to it.
    const gate = propAt(w, 'gate', 165, mapRow(15));
    until(w, A.Left, (q) => bx(q) <= 152 * 16, 800);
    expect(until(w, A.Left | A.Throw, () => gate.state === 'open', 120)).toBe(true);
    play(w, [[0, 40]]);
    until(w, A.Right, (q) => bx(q) >= 165 * 16 + 8, 800);
    until(w, A.Up, (q) => q.hero.state === 'stand' && feetPx(q) < 330, 200);
    play(w, [[A.Right | A.Jump, 1], [A.Right, 60]]);
    expect(feetPx(w)).toBe(rowTop(19));
    // Along the hall, up the ladder of the tower, over its top and down to the shrine.
    until(w, A.Right, (q) => heroCol(q) >= 183, 600);
    until(w, A.Up, (q) => q.hero.state === 'stand' && feetPx(q) < 240, 300);
    until(w, A.Right, (q) => heroCol(q) >= 187, 300);
    until(w, A.Up, (q) => q.hero.state === 'stand' && feetPx(q) < 180, 300);
    until(w, A.Right, (q) => heroCol(q) >= 205, 600);
    until(w, A.Right, (q) => q.hero.body.onGround && feetPx(q) > 290, 300);
    expect(w.key).toBe(true);
    expect(door.state).toBe('idle');
    // The door opens under his feet and he drops into the vault.
    const events = playEvents(w, A.Right, 120);
    expect(events).toContain('doorOpen');
    expect(door.state).toBe('open');
    expect(w.key).toBe(false);
    until(w, A.Down, (q) => q.hero.body.onGround && feetPx(q) > rowTop(23), 200);
    expect(w.found & placeBit(9)).toBe(placeBit(9));
  });
});
