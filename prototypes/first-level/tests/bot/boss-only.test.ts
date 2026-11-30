import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodeInputs, runReplay, type Replay } from '../../src/replay/replay';
import { parseLevel } from '../../src/sim/level';
import { START_LIVES } from '../../src/sim/tuning';

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), 'utf8');
const LEVEL = read('../../levels/level1.txt');
const STORED = JSON.parse(read('../../replays/boss-only.json')) as Replay;

// A short golden replay for boss tests: regenerate with
// `npm run bot -- level1 --from-checkpoint --out replays/boss-only.json`.
describe('replays/boss-only.json', () => {
  const entities = parseLevel(LEVEL).entities;
  const checkpoint = entities.map((e) => e.kind).lastIndexOf('S');

  it('starts at the last checkpoint before the arena with full lives', () => {
    const s = entities[checkpoint];
    expect(STORED.start).toEqual({ tx: s.tx, ty: s.ty, lives: START_LIVES });
    expect(s.tx).toBeLessThan(entities.find((e) => e.kind === 'L')?.tx ?? 0);
  });

  it('touches that checkpoint first and wins with the bot after every one of its inputs', () => {
    const { world, events } = runReplay(LEVEL, STORED);
    const firstCheckpoint = events.find((e) => e.type === 'checkpoint');
    expect(firstCheckpoint?.data).toBe(checkpoint);
    expect(events.filter((e) => e.type === 'bossDie')).toHaveLength(1);
    expect(world.mode).toBe('won');
    expect(world.tick).toBe(decodeInputs(STORED.inputs).length);
  });
});
