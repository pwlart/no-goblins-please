import { readFileSync } from 'node:fs';
import { beforeAll, describe, expect, it } from 'vitest';
import { runBot } from '../../src/bot/bot';
import { runReplay, type Replay } from '../../src/replay/replay';
import { ALLOWED_PLACES, placeBit } from '../sim/places';
import { START_LIVES } from '../../src/sim/tuning';
import { hashWorld, type World } from '../../src/sim/world';

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8');
const LEVEL = read('../../levels/level1.txt');
const STORED = JSON.parse(read('../../replays/full-run.json')) as Replay;
const OPTIONS = { jumpMode: 'fixed' } as const;
/** 2:30 and 4:30 minutes of play. */
const MIN_TICKS = 9000;
const MAX_TICKS = 16200;

// The bot plays the whole level once (about 15 s here); every test reuses that run.
describe('the golden full run: the bot on level1, seed 1, fixed jump arc', () => {
  let run: ReturnType<typeof runBot>;
  let stored: World;

  beforeAll(() => {
    run = runBot(LEVEL, 1, OPTIONS);
    stored = runReplay(LEVEL, STORED).world;
  }, 300_000);

  it('beats the boss in 2:30 to 4:30 minutes of play', () => {
    expect(run.result, `the bot ended "${run.result}" at tick ${run.ticks}`).toBe('won');
    expect(run.ticks).toBeGreaterThanOrEqual(MIN_TICKS);
    expect(run.ticks).toBeLessThanOrEqual(MAX_TICKS);
  });

  it('matches replays/full-run.json (regenerate with `npm run bot -- level1 --out replays/full-run.json`)', () => {
    expect(STORED.seed).toBe(1);
    expect(STORED.options).toEqual(OPTIONS);
    expect(STORED.start).toBeUndefined();
    expect(STORED.inputs).toEqual(run.replay.inputs);
    expect(stored.mode).toBe('won');
    expect(stored.tick).toBe(run.ticks);
    expect(hashWorld(stored)).toBe(run.hash);
  });

  it('loses no life on the way', () => {
    expect(stored.lives).toBe(START_LIVES);
  });

  it('the full run breaks no floor and needs no hidden place', () => {
    const events: string[] = [];
    const replay = runReplay(LEVEL, STORED, {
      until: (w) => {
        for (const e of w.events) events.push(e.type);
        return false;
      },
    });
    expect(replay.world.mode).toBe('won');
    expect(events).not.toContain('floorBreak');
    expect(events).not.toContain('crumble');
    expect(stored.tick).toBeGreaterThanOrEqual(MIN_TICKS);
    expect(stored.tick).toBeLessThanOrEqual(MAX_TICKS);
    expect(stored.found & ~ALLOWED_PLACES.reduce((bits, n) => bits | placeBit(n), 0)).toBe(0);
  });
});
