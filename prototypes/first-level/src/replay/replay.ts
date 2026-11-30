import type { SimEvent } from '../sim/events';
import { createHero } from '../sim/hero';
import { parseLevel } from '../sim/level';
import { createWorld, hashWorld, step, type SimOptions, type World } from '../sim/world';

/** A start override: hero tile, checkpoint and lives. Put on an `S` tile, the run starts at that checkpoint. */
export interface ReplayStart {
  tx: number;
  ty: number;
  lives: number;
}

export interface Replay {
  version: 1;
  level: string;
  seed: number;
  options: SimOptions;
  /** Optional start override. */
  start?: ReplayStart;
  /** Pairs of input bits and repeat count. */
  inputs: [number, number][];
}

export function encodeInputs(frames: number[]): [number, number][] {
  const out: [number, number][] = [];
  for (const f of frames) {
    const last = out[out.length - 1];
    if (last && last[0] === f) last[1]++;
    else out.push([f, 1]);
  }
  return out;
}

export function decodeInputs(rle: [number, number][]): number[] {
  const out: number[] = [];
  for (const [bits, count] of rle) for (let i = 0; i < count; i++) out.push(bits);
  return out;
}

export class Recorder {
  private readonly frames: number[] = [];

  constructor(
    private readonly level: string,
    private readonly seed: number,
    private readonly options: SimOptions,
    private readonly start?: ReplayStart,
  ) {}

  push(input: number): void {
    this.frames.push(input);
  }

  finish(): Replay {
    const replay: Replay = {
      version: 1,
      level: this.level,
      seed: this.seed,
      options: { ...this.options },
      inputs: encodeInputs(this.frames),
    };
    if (this.start) replay.start = { ...this.start };
    return replay;
  }
}

/** Moves a fresh world's hero to the start tile, makes it the checkpoint and sets the lives. */
export function applyStart(w: World, start: ReplayStart): void {
  w.hero = createHero(w.map, start.tx, start.ty);
  w.checkpoint = { tx: start.tx, ty: start.ty };
  w.lives = start.lives;
}

export interface RunOptions {
  hashEvery?: number;
  until?: (w: World) => boolean;
}

export function runReplay(
  levelText: string,
  replay: Replay,
  opts: RunOptions = {},
): { world: World; hashes: number[]; events: SimEvent[] } {
  const hashEvery = opts.hashEvery ?? 60;
  const w = createWorld(parseLevel(levelText), replay.seed, replay.options);
  if (replay.start) applyStart(w, replay.start);
  const hashes: number[] = [];
  const events: SimEvent[] = [];
  for (const input of decodeInputs(replay.inputs)) {
    step(w, input);
    for (const e of w.events) events.push({ ...e });
    if (w.tick % hashEvery === 0) hashes.push(hashWorld(w));
    if (opts.until?.(w)) break;
  }
  return { world: w, hashes, events };
}
