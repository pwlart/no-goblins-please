import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import {
  BELL_GAP_MAX,
  BELL_GAP_MIN,
  THUNDER_DELAY_MAX,
  THUNDER_DELAY_MIN,
  bellGap,
  createAmbienceDirector,
  createAmbiencePlayer,
  thunderDelay,
} from '../../src/audio/ambience';
import { loopFold, renderAmbience, renderBell, renderRain, renderThunder, renderWind, type Rendered } from '../../src/audio/ambience-sounds';
import { runJob } from '../../src/audio/music/jobs';
import { createLightning, updateLightning } from '../../src/render/weather';
import { parseLevel } from '../../src/sim/level';
import { TILE } from '../../src/sim/physics';
import { createWorld, type World } from '../../src/sim/world';

const LEVEL = readFileSync(new URL('../../levels/level1.txt', import.meta.url), 'utf8');
const fresh = (): World => createWorld(parseLevel(LEVEL), 1, { jumpMode: 'fixed' });
const moveTo = (w: World, column: number): void => {
  w.hero.body.x = column * TILE;
};

describe('ambience scheduling', () => {
  test('the bell gap is 20 to 40 s for every tick, and varies', () => {
    const seen = new Set<number>();
    for (let t = 0; t < 5000; t++) {
      const g = bellGap(t);
      expect(g).toBeGreaterThanOrEqual(BELL_GAP_MIN);
      expect(g).toBeLessThanOrEqual(BELL_GAP_MAX);
      seen.add(g);
    }
    expect(seen.size).toBeGreaterThan(500);
    expect([BELL_GAP_MIN, BELL_GAP_MAX]).toEqual([1200, 2400]);
  });

  test('the thunder delay is 0.3 to 1.5 s for every strike tick', () => {
    for (let t = 0; t < 5000; t++) {
      const d = thunderDelay(t);
      expect(d).toBeGreaterThanOrEqual(THUNDER_DELAY_MIN);
      expect(d).toBeLessThanOrEqual(THUNDER_DELAY_MAX);
    }
    expect([THUNDER_DELAY_MIN, THUNDER_DELAY_MAX]).toEqual([18, 90]);
    expect(thunderDelay(777)).toBe(thunderDelay(777));
  });

  test('thunder sounds exactly the strike delay after each strike of the render-side schedule', () => {
    const w = fresh();
    moveTo(w, 230); // cliff: a storm zone
    const l = createLightning();
    const direct = createAmbienceDirector();
    const strikes: number[] = [];
    const thunders: { tick: number; delay: number }[] = [];
    for (w.tick = 0; w.tick < 4000; w.tick++) {
      const before = l.strike;
      updateLightning(l, w.tick, true, false);
      if (l.strike !== before) strikes.push(l.strike!);
      const cue = direct(w, l, 'play');
      if (cue.thunder !== null) thunders.push({ tick: w.tick, delay: cue.thunder });
    }
    expect(strikes.length).toBeGreaterThanOrEqual(4);
    // Every strike has its thunder, except one not yet answered at the end.
    const answered = strikes.filter((s) => s + thunderDelay(s) < 4000);
    expect(thunders.map((t) => t.tick)).toEqual(answered.map((s) => s + thunderDelay(s)));
    expect(thunders.map((t) => t.delay)).toEqual(answered.map(thunderDelay));
  });

  test('the bell rings 20 to 40 s apart in the monastery, and not on the cliff', () => {
    const w = fresh();
    const l = createLightning();
    const direct = createAmbienceDirector();
    const rings: number[] = [];
    for (w.tick = 0; w.tick < 20000; w.tick++) if (direct(w, l, 'play').bell) rings.push(w.tick);
    expect(rings.length).toBeGreaterThanOrEqual(8);
    expect(rings[0]).toBeGreaterThanOrEqual(BELL_GAP_MIN);
    for (let i = 1; i < rings.length; i++) {
      expect(rings[i] - rings[i - 1]).toBeGreaterThanOrEqual(BELL_GAP_MIN);
      expect(rings[i] - rings[i - 1]).toBeLessThanOrEqual(BELL_GAP_MAX);
    }
    moveTo(w, 230);
    let cliffRings = 0;
    for (w.tick = 20000; w.tick < 30000; w.tick++) if (direct(w, l, 'play').bell) cliffRings++;
    expect(cliffRings).toBe(0);
  });

  test('wind in every zone and stronger on the bridge; rain only after the rain column; the ending is silent', () => {
    const w = fresh();
    const l = createLightning();
    const direct = createAmbienceDirector();
    const at = (col: number) => {
      moveTo(w, col);
      w.tick++;
      return direct(w, l, 'play');
    };
    const gate = at(10);
    const cliff = at(230);
    const bridge = at(330);
    expect(gate.wind).toBeGreaterThan(0);
    expect(cliff.wind).toBeGreaterThan(gate.wind);
    expect(bridge.wind).toBeGreaterThan(cliff.wind);
    expect(gate.rain).toBe(0);
    expect(at(300).rain).toBe(1);
    w.tick++;
    expect(direct(w, l, 'ending')).toEqual({ wind: 0, rain: 0, thunder: null, bell: false });
  });

  test('a new game (the tick goes back) forgets the schedule', () => {
    const w = fresh();
    const l = createLightning();
    const direct = createAmbienceDirector();
    // A strike at 100 is pending (its thunder is due after tick 118) when a new game starts.
    l.strike = 100;
    w.tick = 101;
    direct(w, l, 'play');
    // The new game's tick goes back while the lightning still shows the old strike.
    for (w.tick = 0; w.tick < 300; w.tick++) expect(direct(w, l, 'play').thunder).toBeNull();
    // A strike of the new game is answered again.
    l.strike = 350;
    let sounded = 0;
    for (w.tick = 300; w.tick < 450; w.tick++) if (direct(w, l, 'play').thunder !== null) sounded++;
    expect(sounded).toBe(1);
  });

  test('a forced strike (the boss intro) gets no ambient thunder; a regular one does', () => {
    const w = fresh();
    const l = createLightning();
    const direct = createAmbienceDirector();
    const thunders = (from: number, to: number): number => {
      let n = 0;
      for (w.tick = from; w.tick < to; w.tick++) if (direct(w, l, 'play').thunder !== null) n++;
      return n;
    };
    w.tick = 0;
    updateLightning(l, 10, false, true);
    expect(l.forced).toBe(true);
    expect(thunders(0, 300)).toBe(0);
    l.next = 500;
    updateLightning(l, 500, true, false);
    expect(l.forced).toBe(false);
    expect(thunders(300, 800)).toBe(1);
  });

  test('a strike before the pending thunder has sounded does not drop it; at most two wait', () => {
    const w = fresh();
    const l = createLightning();
    const direct = createAmbienceDirector();
    const sounded: number[] = [];
    // Strikes 5 ticks apart, closer than the shortest delay (18): the first thunder is still pending.
    const strikes = [100, 105, 110];
    for (w.tick = 0; w.tick < 400; w.tick++) {
      const s = strikes.filter((t) => t <= w.tick).at(-1);
      l.strike = s ?? null;
      l.forced = false;
      const cue = direct(w, l, 'play');
      if (cue.thunder !== null) sounded.push(cue.thunder);
    }
    expect(sounded.sort((a, b) => a - b)).toEqual([thunderDelay(100), thunderDelay(105)].sort((a, b) => a - b));
  });
});

describe('ambience sounds', () => {
  const maxStep = (x: Float32Array): number => {
    let m = 0;
    for (let i = 1; i < x.length; i++) m = Math.max(m, Math.abs(x[i] - x[i - 1]));
    return m;
  };

  test('loopFold meets its end with its start without a step', () => {
    const n = 4000;
    const x = new Float32Array(n + 500);
    let s = 1;
    for (let i = 0; i < x.length; i++) {
      s = (Math.imul(s, 1103515245) + 12345) | 0;
      x[i] = (s >> 8) / 2 ** 23 / 4 + (i > n ? 0.3 : 0); // a level jump past the loop end
    }
    const loop = loopFold(x, n);
    expect(loop.length).toBe(n);
    // The step across the join is the step between the source's samples n - 1 and n.
    expect(Math.abs(loop[0] - loop[n - 1])).toBeLessThanOrEqual(Math.abs(x[n] - x[n - 1]) + 1e-6);
  });

  for (const [name, render] of [
    ['wind', renderWind],
    ['rain', renderRain],
  ] as const) {
    test(`${name} is a finite stereo loop whose end continues into its start`, () => {
      const { left, right } = render();
      expect(left.length).toBe(right.length);
      for (const c of [left, right]) {
        let peak = 0;
        let bad = 0;
        for (let i = 0; i < c.length; i++) {
          if (!Number.isFinite(c[i])) bad++;
          peak = Math.max(peak, Math.abs(c[i]));
        }
        expect(bad).toBe(0);
        expect(peak).toBeGreaterThan(0.3);
        expect(peak).toBeLessThanOrEqual(0.5);
        // The join is no bigger a step than the loop has inside.
        expect(Math.abs(c[0] - c[c.length - 1])).toBeLessThanOrEqual(maxStep(c) * 1.5);
      }
      expect(left).not.toEqual(right);
    });
  }

  test('thunder and the bell are finite, audible and end in silence', () => {
    for (const render of [renderThunder, renderBell]) {
      const { left, right } = render();
      let peak = 0;
      let bad = 0;
      for (const c of [left, right]) {
        for (let i = 0; i < c.length; i++) {
          if (!Number.isFinite(c[i])) bad++;
          peak = Math.max(peak, Math.abs(c[i]));
        }
        expect(Math.abs(c[c.length - 1])).toBe(0);
      }
      expect(bad).toBe(0);
      expect(peak).toBeGreaterThan(0.4);
      expect(peak).toBeLessThanOrEqual(0.9);
    }
  });
});

/** A just-enough AudioContext: records the nodes the player makes. */
class FakeNode {
  gain = {
    value: 1,
    targets: [] as { value: number; timeConstant: number }[],
    setTargetAtTime(value: number, _time: number, timeConstant: number) {
      this.targets.push({ value, timeConstant });
    },
  };
  buffer: unknown = null;
  loop = false;
  started = 0;
  onended: (() => void) | null = null;
  connect(): void {}
  disconnect(): void {}
  start(): void {
    this.started++;
  }
}
class FakeAudioBuffer {
  constructor(readonly length: number) {}
  copyToChannel(): void {}
}
class FakeContext {
  state = 'running';
  currentTime = 1;
  nodes: FakeNode[] = [];
  createGain(): FakeNode {
    const n = new FakeNode();
    this.nodes.push(n);
    return n;
  }
  createBufferSource(): FakeNode {
    const n = new FakeNode();
    this.nodes.push(n);
    return n;
  }
  createBuffer(_channels: number, length: number): FakeAudioBuffer {
    return new FakeAudioBuffer(length);
  }
}

describe('ambience player', () => {
  const sound = (): Rendered => ({ left: new Float32Array(8), right: new Float32Array(8), rate: 16000 });

  function rig() {
    const ctx = new FakeContext();
    const bus = new FakeNode();
    let unlocked: ((c: AudioContext) => void) | null = null;
    const mixer = {
      unlock() {},
      resume() {},
      onUnlock: (fn: (c: AudioContext) => void) => (unlocked = fn),
      context: () => ctx as unknown as AudioContext,
      bus: () => bus as unknown as AudioNode,
      setVolume() {},
      volume: () => 6,
    };
    const pending = new Map<string, (r: Rendered) => void>();
    const render = (id: string): Promise<Rendered> => new Promise((resolve) => pending.set(id, resolve));
    const player = createAmbiencePlayer({ enabled: true, mixer, render });
    unlocked!(ctx as unknown as AudioContext);
    const w = fresh();
    moveTo(w, 300); // raining
    const l = createLightning();
    const tick = (): void => {
      w.tick++;
      player.tick(w, l, 'play');
    };
    /** The loops: the looping buffer sources and the gains that follow them. */
    const loops = (): FakeNode[] => ctx.nodes.filter((n) => n.loop);
    const gains = (): FakeNode[] => ctx.nodes.filter((n) => n.gain.targets.length > 0);
    return { ctx, pending, tick, loops, gains };
  }
  const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

  test('each loop starts on its own when its sound arrives, and fades in to the cue level', async () => {
    const { pending, tick, loops, gains } = rig();
    expect([...pending.keys()]).toEqual(['wind', 'rain', 'thunder', 'bell']);
    tick();
    expect(loops()).toHaveLength(0);

    // The rain is ready first (the wind render could even have failed): it plays alone.
    pending.get('rain')!(sound());
    await flush();
    tick();
    expect(loops()).toHaveLength(1);
    expect(loops()[0].started).toBe(1);
    expect(gains()).toHaveLength(1);
    expect(gains()[0].gain.value).toBe(0); // starts silent
    expect(gains()[0].gain.targets.at(-1)).toEqual({ value: 1, timeConstant: 0.8 }); // fades up to full rain

    pending.get('wind')!(sound());
    await flush();
    tick();
    expect(loops()).toHaveLength(2);
    expect(loops().every((n) => n.started === 1)).toBe(true);
    // A loop is started once, however many ticks follow.
    tick();
    tick();
    expect(loops()).toHaveLength(2);
    expect(gains()).toHaveLength(2);
    for (const g of gains()) expect(g.gain.targets.at(-1)!.timeConstant).toBe(0.8);
  });

  test('a sound that fails to render leaves the others playing', async () => {
    const ctx = new FakeContext();
    let unlocked: ((c: AudioContext) => void) | null = null;
    const mixer = {
      unlock() {},
      resume() {},
      onUnlock: (fn: (c: AudioContext) => void) => (unlocked = fn),
      context: () => ctx as unknown as AudioContext,
      bus: () => new FakeNode() as unknown as AudioNode,
      setVolume() {},
      volume: () => 6,
    };
    const player = createAmbiencePlayer({
      enabled: true,
      mixer,
      render: (id) => (id === 'rain' ? Promise.reject(new Error('boom')) : Promise.resolve(sound())),
    });
    unlocked!(ctx as unknown as AudioContext);
    await flush();
    const w = fresh();
    player.tick(w, createLightning(), 'play');
    expect(ctx.nodes.filter((n) => n.loop)).toHaveLength(1);
  });
});

describe('ambience as a render job', () => {
  test('the worker job renders the same sound as the direct call, and an unknown id throws', () => {
    const a = runJob({ kind: 'ambience', id: 'bell' }) as Rendered;
    const b = renderAmbience('bell');
    expect(a.rate).toBe(b.rate);
    expect(a.left).toEqual(b.left);
    expect(() => renderAmbience('gong')).toThrow(/gong/);
  });
});
