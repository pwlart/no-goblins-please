import { readFileSync } from 'node:fs';
import { describe, expect, test, vi } from 'vitest';
import type { Screen } from '../../src/app/flow';
import { DUCK_GAIN, createMusicDirector, createMusicPlayer, type FileTrackId, type PlayTrackId } from '../../src/audio/music-player';
import type { RenderJob } from '../../src/audio/music/jobs';
import type { RenderedTrack } from '../../src/audio/music/score';
import { MUSIC_SAMPLE_RATE, type TrackId } from '../../src/audio/music/tracks';
import { parseLevel } from '../../src/sim/level';
import { TILE } from '../../src/sim/physics';
import { BOSS_INTRO_ROAR } from '../../src/sim/tuning';
import { createWorld, type World } from '../../src/sim/world';

const LEVEL = readFileSync(new URL('../../levels/level1.txt', import.meta.url), 'utf8');
const fresh = (): World => createWorld(parseLevel(LEVEL), 1, { jumpMode: 'fixed' });
const moveTo = (w: World, column: number): void => {
  w.hero.body.x = column * TILE;
};

describe('music director', () => {
  test('title, monastery, storm from the cliff zone on, and the storm holds when the hero walks back', () => {
    const w = fresh();
    const direct = createMusicDirector(() => 'own');
    expect(direct('title', w)).toEqual({ track: 'title', duck: false, restart: false });
    expect(direct('play', w).track).toBe('monastery');
    moveTo(w, 210); // shrine
    expect(direct('play', w).track).toBe('monastery');
    moveTo(w, 230); // cliff
    expect(direct('play', w).track).toBe('storm');
    moveTo(w, 220);
    expect(direct('play', w).track).toBe('storm');
    moveTo(w, 330); // bridge
    expect(direct('play', w).track).toBe('storm');
  });

  test('the boss music starts at the roar, the intro ducks, and the boss death falls silent', () => {
    const w = fresh();
    const direct = createMusicDirector(() => 'own');
    moveTo(w, 430);
    const b = w.boss!;
    expect(direct('play', w)).toEqual({ track: 'storm', duck: false, restart: false });
    b.state = 'intro';
    b.timer = 0;
    expect(direct('play', w)).toEqual({ track: 'storm', duck: true, restart: false });
    b.timer = BOSS_INTRO_ROAR - 1;
    expect(direct('play', w).track).toBe('storm');
    b.timer = BOSS_INTRO_ROAR;
    expect(direct('play', w)).toEqual({ track: 'boss', duck: true, restart: false });
    b.state = 'idle';
    expect(direct('play', w)).toEqual({ track: 'boss', duck: false, restart: false });
    b.state = 'slam';
    expect(direct('play', w).track).toBe('boss');
    b.state = 'dying';
    expect(direct('play', w).track).toBeNull();
    expect(direct('ending', w).track).toBe('victory');
  });

  test('a respawn restarts the level track once, from the checkpoint zone', () => {
    const w = fresh();
    const direct = createMusicDirector(() => 'own');
    moveTo(w, 230);
    expect(direct('play', w).track).toBe('storm');
    // A respawn: a new hero at the shrine checkpoint.
    w.hero = { ...w.hero, body: { ...w.hero.body, x: 207 * TILE } };
    expect(direct('play', w)).toEqual({ track: 'monastery', duck: false, restart: true });
    expect(direct('play', w)).toEqual({ track: 'monastery', duck: false, restart: false });
  });

  test('pause ducks the level track; game over plays the sting; a new game starts over', () => {
    const w = fresh();
    const direct = createMusicDirector(() => 'own');
    expect(direct('play', w).track).toBe('monastery');
    expect(direct('pause', w)).toEqual({ track: 'monastery', duck: true, restart: false });
    expect(direct('gameover', w)).toEqual({ track: 'gameover', duck: false, restart: false });
    const next = fresh();
    expect(direct('title', next)).toEqual({ track: 'title', duck: false, restart: false });
  });
});

// A fake Web Audio graph: just enough to see which sources play, how they loop and where gains head.

class FakeParam {
  /** Where the latest automation leads. */
  target: number;
  constructor(public value: number) {
    this.target = value;
  }
  setValueAtTime(v: number): this {
    this.value = v;
    this.target = v;
    return this;
  }
  linearRampToValueAtTime(v: number): this {
    this.target = v;
    return this;
  }
  setTargetAtTime(v: number): this {
    this.target = v;
    return this;
  }
  cancelScheduledValues(): this {
    return this;
  }
}

class FakeNode {
  outputs: FakeNode[] = [];
  connect<T extends FakeNode>(n: T): T {
    this.outputs.push(n);
    return n;
  }
  disconnect(): void {
    this.outputs = [];
  }
}

class FakeGain extends FakeNode {
  gain = new FakeParam(1);
}

class FakeBuffer {
  constructor(
    readonly numberOfChannels: number,
    readonly length: number,
    readonly sampleRate: number,
  ) {}
  get duration(): number {
    return this.length / this.sampleRate;
  }
  copyToChannel(): void {}
}

class FakeSource extends FakeNode {
  buffer: FakeBuffer | null = null;
  loop = false;
  loopStart = 0;
  loopEnd = 0;
  started: number | null = null;
  stopped: number | null = null;
  onended: (() => void) | null = null;
  start(t = 0): void {
    this.started = t;
  }
  stop(t = 0): void {
    this.stopped = t;
  }
}

class FakeContext {
  state: AudioContextState = 'running';
  currentTime = 0;
  destination = new FakeNode();
  gains: FakeGain[] = [];
  sources: FakeSource[] = [];
  buffers: FakeBuffer[] = [];
  /** Calls of createBuffer, failed ones included. */
  bufferCalls = 0;
  /** createBuffer throws for a buffer of this length. */
  failLength = -1;
  createGain(): FakeGain {
    const g = new FakeGain();
    this.gains.push(g);
    return g;
  }
  createBuffer(channels: number, length: number, rate: number): FakeBuffer {
    this.bufferCalls++;
    if (length === this.failLength) throw new Error('out of memory');
    const b = new FakeBuffer(channels, length, rate);
    this.buffers.push(b);
    return b;
  }
  /** Byte lengths that decodeAudioData refuses (a browser without FLAC), and the buffers it makes per byte length. */
  undecodable = new Set<number>();
  decodeCalls = 0;
  decodeAudioData(bytes: ArrayBuffer): Promise<FakeBuffer> {
    this.decodeCalls++;
    if (this.undecodable.has(bytes.byteLength)) return Promise.reject(new Error('EncodingError'));
    const b = new FakeBuffer(2, FILE_LENGTH[bytes.byteLength], 48000);
    this.buffers.push(b);
    return Promise.resolve(b);
  }
  createBufferSource(): FakeSource {
    const s = new FakeSource();
    this.sources.push(s);
    return s;
  }
  /** Sources started and not told to stop. */
  live(): FakeSource[] {
    return this.sources.filter((s) => s.started !== null && s.stopped === null);
  }
  /** The music's duck gain: the one feeding the gain that feeds the speakers. */
  duck(): FakeGain {
    const master = this.gains.find((g) => g.outputs.includes(this.destination));
    return this.gains.find((g) => master !== undefined && g.outputs.includes(master))!;
  }
}

/** A different length per track, so a buffer tells which track it holds. */
const LENGTH: Record<TrackId, number> = { title: 100, monastery: 200, storm: 300, boss: 400, gameover: 500, victory: 600 };
/** The decoded MAM files: their byte length in the fake download picks the buffer length. */
const FILE_BYTES: Record<FileTrackId, number> = { 'mam-vespers': 7, 'mam-span': 8 };
const FILE_LENGTH: Record<number, number> = { 7: 700, 8: 800 };
const FILES: Record<FileTrackId, string> = { 'mam-vespers': 'vespers.flac', 'mam-span': 'span.flac' };
const fetchBytes = (url: string): Promise<ArrayBuffer> =>
  Promise.resolve(new ArrayBuffer(url === FILES['mam-vespers'] ? 7 : 8));

/** Tracks arrive when the test says so; `hurried` records what the player asked to render next. */
function fakeRender() {
  const waiting = new Map<TrackId, { resolve(t: RenderedTrack): void; reject(e: Error): void }>();
  const hurried: TrackId[] = [];
  const service = {
    track: (id: TrackId) => new Promise<RenderedTrack>((resolve, reject) => waiting.set(id, { resolve, reject })),
    hurry: (job: RenderJob) => {
      hurried.push(job.id as TrackId);
    },
  };
  const arrive = (id: TrackId, loopStart: number | null = 0): void => {
    const n = LENGTH[id];
    waiting.get(id)!.resolve({ left: new Float32Array(n), right: new Float32Array(n), loopStart });
  };
  const fail = (id: TrackId): void => waiting.get(id)!.reject(new Error('render failed'));
  return { service, arrive, fail, hurried };
}

/** Lets the callbacks of arrived tracks run. */
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

const trackOf = (s: FakeSource): PlayTrackId | undefined =>
  (Object.keys(LENGTH) as TrackId[]).find((id) => LENGTH[id] === s.buffer?.length) ??
  (Object.keys(FILE_BYTES) as FileTrackId[]).find((id) => FILE_LENGTH[FILE_BYTES[id]] === s.buffer?.length);

/** A player on a fake context, locked until `unlock` when `unlocked` is false. */
function rig(unlocked = true, soundtrack: 'own' | 'mam' = 'own') {
  const w = fresh();
  const choice = { soundtrack };
  const ctx = new FakeContext();
  const render = fakeRender();
  let open = unlocked;
  const master = ctx.createGain();
  master.connect(ctx.destination);
  const player = createMusicPlayer({
    enabled: true,
    render: render.service,
    context: () => (open ? (ctx as unknown as AudioContext) : null),
    output: () => (open ? (master as unknown as AudioNode) : null),
    soundtrack: () => choice.soundtrack,
    files: FILES,
    fetchBytes,
  });
  return {
    w,
    choice,
    ctx,
    render,
    unlock(): void {
      open = true;
    },
    /** One tick; it never throws, and afterwards at most one source plays. */
    tick(screen: Screen): void {
      expect(() => player.tick(w, screen)).not.toThrow();
      expect(ctx.live().length).toBeLessThanOrEqual(1);
    },
    /** The track of the one live source, or null. */
    playing(): PlayTrackId | null {
      const live = ctx.live();
      return live.length === 0 ? null : (trackOf(live[0]) ?? null);
    },
  };
}

describe('music player', () => {
  test('waits for the first key press and for each track, then plays one track at a time', async () => {
    const r = rig(false);
    r.tick('title');
    r.render.arrive('title');
    await settle();
    r.tick('title');
    expect(r.ctx.sources).toHaveLength(0); // audio is still locked
    r.unlock();
    r.tick('title');
    expect(r.playing()).toBe('title');
    expect(r.ctx.live()[0].loop).toBe(true);

    // The level starts before the monastery has rendered: silence, and it renders next.
    r.tick('play');
    expect(r.playing()).toBeNull();
    expect(r.render.hurried).toEqual(['title', 'monastery']); // each was wanted before it rendered
    r.tick('play');
    r.render.arrive('monastery');
    await settle();
    r.tick('play');
    expect(r.playing()).toBe('monastery');

    r.render.arrive('storm');
    await settle();
    moveTo(r.w, 230);
    r.tick('play');
    expect(r.playing()).toBe('storm');
    expect(r.render.hurried).toEqual(['title', 'monastery']); // the storm was ready
    expect(r.ctx.sources.map(trackOf)).toEqual(['title', 'monastery', 'storm']);
  });

  test('ducks by 9 dB while paused and during the boss intro, and comes back', async () => {
    const r = rig();
    r.render.arrive('monastery');
    r.render.arrive('storm');
    r.render.arrive('boss');
    await settle();
    r.tick('play');
    expect(r.ctx.duck().gain.target).toBe(1);
    r.tick('pause');
    expect(DUCK_GAIN).toBeCloseTo(0.355, 3);
    expect(r.ctx.duck().gain.target).toBe(DUCK_GAIN);
    r.tick('play');
    expect(r.ctx.duck().gain.target).toBe(1);

    moveTo(r.w, 430);
    const b = r.w.boss!;
    b.state = 'intro';
    b.timer = 0;
    r.tick('play');
    expect(r.playing()).toBe('storm');
    expect(r.ctx.duck().gain.target).toBe(DUCK_GAIN);
    b.timer = BOSS_INTRO_ROAR;
    r.tick('play');
    expect(r.playing()).toBe('boss');
    expect(r.ctx.duck().gain.target).toBe(DUCK_GAIN);
    b.state = 'idle';
    r.tick('play');
    expect(r.ctx.duck().gain.target).toBe(1);
    b.state = 'dying';
    r.tick('play');
    expect(r.playing()).toBeNull();
  });

  test('plays the game-over sting once, and the victory fanfare once into its loop', async () => {
    const r = rig();
    r.render.arrive('gameover', null);
    r.render.arrive('victory', 250);
    await settle();
    for (let i = 0; i < 5; i++) r.tick('gameover');
    const stings = r.ctx.sources.filter((s) => trackOf(s) === 'gameover');
    expect(stings).toHaveLength(1);
    expect(stings[0].loop).toBe(false);
    stings[0].onended?.(); // the sting ends on its own
    r.tick('gameover');
    expect(r.ctx.sources.filter((s) => trackOf(s) === 'gameover')).toHaveLength(1);

    for (let i = 0; i < 5; i++) r.tick('ending');
    const victory = r.ctx.sources.filter((s) => trackOf(s) === 'victory');
    expect(victory).toHaveLength(1);
    expect(victory[0].loop).toBe(true);
    expect(victory[0].loopStart).toBeCloseTo(250 / MUSIC_SAMPLE_RATE, 9);
    expect(victory[0].loopEnd).toBeCloseTo(600 / MUSIC_SAMPLE_RATE, 9);
    expect(r.playing()).toBe('victory');
  });

  test('a respawn starts the level track again', async () => {
    const r = rig();
    r.render.arrive('monastery');
    await settle();
    r.tick('play');
    r.tick('play');
    expect(r.ctx.sources).toHaveLength(1);
    r.w.hero = { ...r.w.hero };
    r.tick('play');
    expect(r.ctx.sources).toHaveLength(2);
    expect(r.ctx.sources[0].stopped).not.toBeNull();
    expect(r.playing()).toBe('monastery');
  });

  test('a track that cannot render or cannot become a buffer stays silent; the others play on', async () => {
    const r = rig();
    r.ctx.failLength = LENGTH.storm;
    r.render.fail('title');
    r.render.arrive('monastery');
    r.render.arrive('storm');
    r.render.arrive('boss');
    await settle();
    r.tick('title');
    expect(r.playing()).toBeNull();
    r.tick('play');
    expect(r.playing()).toBe('monastery');
    moveTo(r.w, 230);
    r.tick('play');
    expect(r.playing()).toBeNull();
    const attempts = r.ctx.bufferCalls;
    for (let i = 0; i < 5; i++) r.tick('play'); // no new attempt every tick
    expect(r.ctx.bufferCalls).toBe(attempts);

    r.w.boss!.state = 'idle';
    r.tick('play');
    expect(r.playing()).toBe('boss');
  });

  test('never throws when the audio graph itself fails', async () => {
    const r = rig();
    r.render.arrive('title');
    await settle();
    r.ctx.createGain = () => {
      throw new Error('no more nodes');
    };
    r.tick('title');
    r.tick('title');
    expect(r.ctx.sources).toHaveLength(0);
  });

  test('makes an AudioBuffer only for a track that plays', async () => {
    const r = rig();
    for (const id of Object.keys(LENGTH) as TrackId[]) r.render.arrive(id, id === 'gameover' ? null : 0);
    await settle();
    r.tick('title');
    r.tick('title');
    expect(r.ctx.buffers.map((b) => b.length)).toEqual([LENGTH.title]);
  });

  test('is silent when disabled or without a render service', () => {
    const w = fresh();
    const ctx = new FakeContext();
    const context = (): AudioContext => ctx as unknown as AudioContext;
    createMusicPlayer({ enabled: false, render: fakeRender().service, context, output: () => null, soundtrack: () => 'own' }).tick(w, 'title');
    createMusicPlayer({ enabled: true, context, output: () => null, soundtrack: () => 'own' }).tick(w, 'title');
    expect(ctx.gains).toHaveLength(0);
    expect(ctx.sources).toHaveLength(0);
  });
});

describe('MAM soundtrack: director', () => {
  test('MAM replaces the level pieces only', () => {
    const w = fresh();
    const direct = createMusicDirector(() => 'mam');
    expect(direct('title', w).track).toBe('title');
    expect(direct('play', w).track).toBe('mam-vespers'); // gate
    moveTo(w, 100); // cloister
    expect(direct('play', w).track).toBe('mam-vespers');
    moveTo(w, 210); // shrine
    expect(direct('play', w).track).toBe('mam-vespers');
    moveTo(w, 230); // cliff
    expect(direct('play', w).track).toBe('mam-span');
    moveTo(w, 330); // bridge
    expect(direct('play', w).track).toBe('mam-span');
    moveTo(w, 430); // arena, before the fight
    expect(direct('play', w).track).toBe('mam-span');
    const b = w.boss!;
    b.state = 'intro';
    b.timer = BOSS_INTRO_ROAR - 1;
    expect(direct('play', w).track).toBe('mam-span');
    b.timer = BOSS_INTRO_ROAR;
    expect(direct('play', w).track).toBe('boss');
    b.state = 'dying';
    expect(direct('play', w).track).toBeNull();
    expect(direct('ending', w).track).toBe('victory');
    expect(direct('gameover', w).track).toBe('gameover');
  });

  test('the pause screen keeps the level piece, and a respawn restarts it', () => {
    const w = fresh();
    const direct = createMusicDirector(() => 'mam');
    moveTo(w, 230);
    expect(direct('play', w).track).toBe('mam-span');
    expect(direct('pause', w)).toEqual({ track: 'mam-span', duck: true, restart: false });
    w.hero = { ...w.hero, body: { ...w.hero.body, x: 207 * TILE } };
    expect(direct('play', w)).toEqual({ track: 'mam-vespers', duck: false, restart: true });
  });

  test('the choice is read at every call, so a switch takes effect at the next cue', () => {
    const w = fresh();
    let choice: 'own' | 'mam' = 'own';
    const direct = createMusicDirector(() => choice);
    expect(direct('play', w).track).toBe('monastery');
    choice = 'mam';
    expect(direct('play', w).track).toBe('mam-vespers');
    choice = 'own';
    expect(direct('play', w).track).toBe('monastery');
  });
});

describe('MAM soundtrack: player', () => {
  test('decodes the file with decodeAudioData and loops it whole', async () => {
    const r = rig(true, 'mam');
    r.tick('play');
    expect(r.playing()).toBeNull(); // still downloading and decoding
    await settle();
    r.tick('play');
    expect(r.playing()).toBe('mam-vespers');
    const src = r.ctx.live()[0];
    expect(src.loop).toBe(true);
    expect(src.loopStart).toBe(0);
    expect(src.loopEnd).toBeCloseTo(src.buffer!.duration, 9);
    expect(r.ctx.decodeCalls).toBe(1);
    r.tick('play');
    expect(r.ctx.decodeCalls).toBe(1); // once
  });

  test('plays the storm piece from the cliff on and the title in its own sound', async () => {
    const r = rig(true, 'mam');
    r.render.arrive('title');
    await settle();
    r.tick('title');
    expect(r.playing()).toBe('title');
    moveTo(r.w, 230);
    r.tick('play');
    await settle();
    r.tick('play');
    expect(r.playing()).toBe('mam-span');
  });

  test('does not download or decode anything while the own soundtrack plays', async () => {
    const r = rig(true, 'own');
    r.render.arrive('monastery');
    await settle();
    r.tick('play');
    r.tick('play');
    expect(r.playing()).toBe('monastery');
    expect(r.ctx.decodeCalls).toBe(0);
  });

  test('switching during play takes effect at the next cue', async () => {
    const r = rig(true, 'own');
    r.render.arrive('monastery');
    await settle();
    r.tick('play');
    expect(r.playing()).toBe('monastery');
    r.choice.soundtrack = 'mam';
    r.tick('pause'); // the options screen opened from the pause menu: the pause cue
    await settle();
    r.tick('pause');
    expect(r.playing()).toBe('mam-vespers');
    expect(r.ctx.sources[0].stopped).not.toBeNull(); // the own piece fades out
    r.choice.soundtrack = 'own';
    r.tick('play');
    expect(r.playing()).toBe('monastery');
    expect(r.ctx.sources.map(trackOf)).toEqual(['monastery', 'mam-vespers', 'monastery']);
  });

  test('a failed decode falls back to the own track and never throws or logs louder than info', async () => {
    const r = rig(true, 'mam');
    r.ctx.undecodable.add(FILE_BYTES['mam-vespers']);
    const loud = vi.spyOn(console, 'error');
    const warn = vi.spyOn(console, 'warn');
    r.render.arrive('monastery');
    await settle();
    r.tick('play');
    await settle();
    r.tick('play');
    expect(r.playing()).toBe('monastery');
    for (let i = 0; i < 5; i++) r.tick('play');
    expect(r.ctx.decodeCalls).toBe(1); // no retry every tick
    expect(loud).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
    // The other piece still decodes.
    moveTo(r.w, 230);
    r.render.arrive('storm');
    r.tick('play');
    await settle();
    r.tick('play');
    expect(r.playing()).toBe('mam-span');
    loud.mockRestore();
    warn.mockRestore();
  });

  test('a download that fails falls back too, and so does a player without files', async () => {
    const w = fresh();
    const ctx = new FakeContext();
    const render = fakeRender();
    const master = ctx.createGain();
    master.connect(ctx.destination);
    const player = createMusicPlayer({
      enabled: true,
      render: render.service,
      context: () => ctx as unknown as AudioContext,
      output: () => master as unknown as AudioNode,
      soundtrack: () => 'mam',
      files: FILES,
      fetchBytes: () => Promise.reject(new Error('404')),
    });
    render.arrive('monastery');
    await settle();
    player.tick(w, 'play');
    await settle();
    player.tick(w, 'play');
    expect(ctx.live().map(trackOf)).toEqual(['monastery']);

    const bare = rig(true, 'mam');
    const noFiles = createMusicPlayer({
      enabled: true,
      render: bare.render.service,
      context: () => bare.ctx as unknown as AudioContext,
      output: () => null,
      soundtrack: () => 'mam',
    });
    expect(() => noFiles.tick(bare.w, 'play')).not.toThrow();
  });
});
