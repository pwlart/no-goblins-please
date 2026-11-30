import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Recorder, decodeInputs, encodeInputs, runReplay, type Replay } from '../../src/replay/replay';
import { A } from '../../src/sim/input';
import { createRng, nextInt } from '../../src/sim/rng';

const LEVEL = readFileSync(new URL('../../levels/test-room.txt', import.meta.url), 'utf8');
const CHOICES = [0, A.Left, A.Right, A.Right | A.Jump, A.Jump, A.Down, A.Up];

function randomInputs(n: number, seed: number): number[] {
  const r = createRng(seed);
  const out: number[] = [];
  // Hold each choice for a few ticks so the run has structure.
  while (out.length < n) {
    const v = CHOICES[nextInt(r, CHOICES.length)];
    const len = 1 + nextInt(r, 20);
    for (let i = 0; i < len && out.length < n; i++) out.push(v);
  }
  return out;
}

function record(inputs: number[]): Replay {
  const rec = new Recorder(LEVEL, 7, { jumpMode: 'fixed' });
  for (const i of inputs) rec.push(i);
  return rec.finish();
}

describe('input RLE', () => {
  it('round-trips 500 random frames', () => {
    const r = createRng(99);
    const frames: number[] = [];
    for (let i = 0; i < 500; i++) frames.push(nextInt(r, 3) === 0 ? nextInt(r, 128) : 0);
    expect(decodeInputs(encodeInputs(frames))).toEqual(frames);
  });

  it('encodes runs as [bits, count]', () => {
    expect(encodeInputs([0, 0, 2, 2, 2])).toEqual([
      [0, 2],
      [2, 3],
    ]);
    expect(encodeInputs([])).toEqual([]);
  });
});

describe('Recorder and runReplay', () => {
  it('records version, seed, options and RLE inputs', () => {
    const replay = record([0, 0, 2]);
    expect(replay.version).toBe(1);
    expect(replay.seed).toBe(7);
    expect(replay.options).toEqual({ jumpMode: 'fixed' });
    expect(replay.inputs).toEqual([
      [0, 2],
      [2, 1],
    ]);
  });

  it('gives identical hashes when run twice', () => {
    const replay = record(randomInputs(600, 9));
    const a = runReplay(LEVEL, replay);
    const b = runReplay(LEVEL, replay);
    expect(a.hashes).toHaveLength(10);
    expect(a.hashes).toEqual(b.hashes);
    expect(a.world.tick).toBe(600);
  });

  it('changes every later hash but no earlier one when one input changes', () => {
    // Pace back and forth inside the open part of the room, away from walls,
    // so a one-tick difference cannot be clamped away again.
    const inputs: number[] = Array.from({ length: 600 }, (_, i) => (i % 60 < 30 ? A.Right : A.Left));
    const changed = inputs.slice();
    changed[299] = 0;
    const a = runReplay(LEVEL, record(inputs)).hashes;
    const b = runReplay(LEVEL, record(changed)).hashes;
    // Tick 300 is the first to differ, so hashes at ticks 60..240 match.
    expect(b.slice(0, 4)).toEqual(a.slice(0, 4));
    for (let i = 4; i < a.length; i++) expect(b[i]).not.toBe(a[i]);
  });

  it('runs identically after a JSON round trip', () => {
    const replay = record(randomInputs(300, 3));
    const copy = JSON.parse(JSON.stringify(replay)) as Replay;
    expect(runReplay(LEVEL, copy).hashes).toEqual(runReplay(LEVEL, replay).hashes);
  });

  it('honours hashEvery and until', () => {
    const replay = record(randomInputs(300, 3));
    const r = runReplay(LEVEL, replay, { hashEvery: 100, until: (w) => w.tick >= 250 });
    expect(r.world.tick).toBe(250);
    expect(r.hashes).toHaveLength(2);
  });

  it('applies start: hero tile, checkpoint and lives', () => {
    const replay = { ...record([0]), start: { tx: 20, ty: 10, lives: 2 } };
    const w = runReplay(LEVEL, replay).world;
    expect(w.checkpoint).toEqual({ tx: 20, ty: 10 });
    expect(w.lives).toBe(2);
  });

  it('collects events of the whole run', () => {
    const replay = record(randomInputs(300, 5));
    const r = runReplay(LEVEL, replay);
    expect(Array.isArray(r.events)).toBe(true);
  });
});
