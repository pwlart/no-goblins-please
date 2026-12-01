/**
 * The ambience: wind and rain loops, thunder after each lightning strike, a distant bell.
 *
 * - Wind plays in every zone, stronger at the cliff and the bridge. Rain follows the level's `rain`
 *   column (and its fade-in), like the drawn rain.
 * - Thunder follows the render-side lightning schedule (`render/weather.ts`): each strike the
 *   screen flashes for is answered 0.3 to 1.5 s later (a delay hashed from the strike's tick, so a
 *   strike always sounds the same and a farther one is a little quieter).
 * - In the monastery zones a bell rings far away every 20 to 40 s (gap hashed from the tick).
 * - The loops and one-shots are rendered once with the synthesizer (noise through filters, slow
 *   modulation added here), the loops folded so that they repeat without a click.
 *
 * The scheduling is pure (`createAmbienceDirector`, tested in Node); the player plays the cue on the
 * mixer's ambience bus. Disabled (`?mute`, lab mode, no Web Audio) every call is a no-op, and nothing
 * here throws into the game loop. The sounds are rendered on the main thread, one per timer task,
 * after the first key press (together they take well under a second).
 */
import type { Screen } from '../app/flow';
import { hash32 } from '../render/sky';
import { rainAmount, type Lightning } from '../render/weather';
import { zoneAt } from '../sim/level';
import { SUB } from '../sim/fixed';
import { TILE } from '../sim/physics';
import type { World } from '../sim/world';
import type { Mixer } from './mixer';
import type { Rack, RackNode } from './synth/rack';
import { renderRack } from './synth/render';

/** The parts of the world the ambience reads. */
export type AmbienceView = Pick<World, 'level' | 'hero' | 'tick'>;

// ---------------------------------------------------------------------------
// Scheduling (pure)

const TICKS_PER_SECOND = 60;
/** Thunder follows a strike by 0.3 to 1.5 s. */
export const THUNDER_DELAY_MIN = 18;
export const THUNDER_DELAY_MAX = 90;
/** The bell rings every 20 to 40 s. */
export const BELL_GAP_MIN = 20 * TICKS_PER_SECOND;
export const BELL_GAP_MAX = 40 * TICKS_PER_SECOND;

/** Ticks from the strike at `strikeTick` to its thunder. */
export function thunderDelay(strikeTick: number): number {
  return THUNDER_DELAY_MIN + (hash32(strikeTick ^ 0x7a31c5e9) % (THUNDER_DELAY_MAX - THUNDER_DELAY_MIN + 1));
}

/** Ticks from the bell (or from the hero entering the monastery) at `tick` to the next bell. */
export function bellGap(tick: number): number {
  return BELL_GAP_MIN + (hash32(tick ^ 0x3b9d2e71) % (BELL_GAP_MAX - BELL_GAP_MIN + 1));
}

/** Zones where the bell rings. */
const MONASTERY_ZONES: ReadonlySet<string> = new Set(['gate', 'cloister', 'shrine']);
/** Wind level by zone (0 to 1); the cliff and the bridge are the most exposed. */
const WIND: Readonly<Record<string, number>> = { gate: 0.3, cloister: 0.3, shrine: 0.4, cliff: 0.85, bridge: 1, arena: 0.8 };
const DEFAULT_WIND = 0.3;

export interface AmbienceCue {
  /** Wind and rain loop levels, 0 to 1. */
  wind: number;
  rain: number;
  /** Thunder starts now, with the delay (in ticks) its strike had; null for none. */
  thunder: number | null;
  /** The bell rings now. */
  bell: boolean;
}

/**
 * Returns a function to call once per loop tick with the world, the lightning schedule the renderer
 * runs, and the screen. A tick that goes backwards (a new game) forgets the schedule.
 */
export function createAmbienceDirector(): (w: AmbienceView, lightning: Lightning, screen: Screen) => AmbienceCue {
  let lastTick = -1;
  let seenStrike: number | null = null;
  let thunderAt: number | null = null;
  let thunderDelayTicks = 0;
  let bellNext: number | null = null;
  return (w, lightning, screen) => {
    const tick = w.tick;
    if (tick < lastTick) {
      seenStrike = null;
      thunderAt = null;
      bellNext = null;
    }
    lastTick = tick;

    const body = w.hero.body;
    const cx = body.x + (body.w >> 1);
    const zone = zoneAt(w.level, Math.floor(cx / TILE));

    let thunder: number | null = null;
    if (lightning.strike !== null && lightning.strike !== seenStrike) {
      seenStrike = lightning.strike;
      thunderDelayTicks = thunderDelay(seenStrike);
      thunderAt = seenStrike + thunderDelayTicks;
    }
    if (thunderAt !== null && tick >= thunderAt) {
      thunder = thunderDelayTicks;
      thunderAt = null;
    }

    let bell = false;
    if (screen === 'play' && MONASTERY_ZONES.has(zone)) {
      if (bellNext === null) bellNext = tick + bellGap(tick);
      else if (tick >= bellNext) {
        bell = true;
        bellNext = tick + bellGap(tick);
      }
    } else {
      bellNext = null;
    }

    const silent = screen === 'ending';
    return {
      wind: silent ? 0 : (WIND[zone] ?? DEFAULT_WIND),
      rain: silent ? 0 : rainAmount(w.level, cx / SUB),
      thunder: silent ? null : thunder,
      bell: silent ? false : bell,
    };
  };
}

// ---------------------------------------------------------------------------
// Rendering

/** Render rate of the one-shots and the rain; the wind has no content above 3 kHz and renders at half of it, to cost less. */
export const AMBIENCE_SAMPLE_RATE = 32000;
export const WIND_SAMPLE_RATE = 16000;
const WIND_SECONDS = 8;
const RAIN_SECONDS = 6;
/** Crossfade that folds the end of a loop into its start. */
const FOLD_SECONDS = 0.5;

interface Filter {
  mode: 'lp' | 'hp' | 'bp';
  cutoff: number;
  q?: number;
}

/** `seconds` of noise through the filters, as one mono array. */
function noiseLayer(seed: number, filters: Filter[], seconds: number, rate: number): Float32Array {
  const nodes: RackNode[] = [{ id: 'n', type: 'ngp-osc', params: { wave: 'noise' } }];
  let last = 'n';
  filters.forEach((f, i) => {
    const id = `f${i}`;
    nodes.push({ id, type: 'ngp-filter', input: last, params: { mode: f.mode, cutoff: f.cutoff, q: f.q ?? 0.7 } });
    last = id;
  });
  const rack: Rack = {
    sampleRate: rate,
    nodes,
    mixer: { masterPercent: 100, inputs: [{ id: last, gainPercent: 100 }] },
    commands: [{ sampleTime: 0, nodeId: 'n', type: 'Trigger' }],
  };
  return renderRack(rack, { sampleRate: rate, durationMs: seconds * 1000, seed }).left;
}

/**
 * Folds a render of `n + fold` samples into a loop of `n`: the last `fold` samples (which continue
 * the signal past the loop end) fade out into the first `fold` as they fade in, so the loop's end
 * meets its start without a step.
 */
export function loopFold(x: Float32Array, n: number): Float32Array {
  const fold = x.length - n;
  const out = x.slice(0, n);
  for (let i = 0; i < fold; i++) {
    const t = (i / fold) * (Math.PI / 2);
    out[i] = x[i] * Math.sin(t) + x[n + i] * Math.cos(t);
  }
  return out;
}

/** A looping layer: noise through `filters`, folded. */
function loopLayer(seed: number, filters: Filter[], seconds: number, rate: number): Float32Array {
  const n = Math.round(seconds * rate);
  return loopFold(noiseLayer(seed, filters, seconds + FOLD_SECONDS, rate), n);
}

/** 0 to 1, `cycles` whole cycles over `n` samples, so a loop that uses it stays periodic. */
function slow(i: number, n: number, cycles: number, phase: number): number {
  return 0.5 + 0.5 * Math.sin(2 * Math.PI * (cycles * (i / n) + phase));
}

function scaleToPeak(channels: Float32Array[], peak: number): void {
  let max = 1e-9;
  for (const c of channels) for (let i = 0; i < c.length; i++) max = Math.max(max, Math.abs(c[i]));
  const k = peak / max;
  for (const c of channels) for (let i = 0; i < c.length; i++) c[i] *= k;
}

export interface Rendered {
  left: Float32Array;
  right: Float32Array;
  rate: number;
}

/** The wind loop: a low body, a gust band and a thin whistle, each swelling at its own slow rate. */
export function renderWind(): Rendered {
  const channel = (seed: number): Float32Array => {
    const body = loopLayer(seed, [{ mode: 'lp', cutoff: 380 }], WIND_SECONDS, WIND_SAMPLE_RATE);
    const gust = loopLayer(seed + 1, [{ mode: 'bp', cutoff: 800, q: 1.4 }], WIND_SECONDS, WIND_SAMPLE_RATE);
    const whistle = loopLayer(seed + 2, [{ mode: 'bp', cutoff: 1500, q: 7 }], WIND_SECONDS, WIND_SAMPLE_RATE);
    const n = body.length;
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      out[i] = body[i] * (0.55 + 0.45 * slow(i, n, 1, 0)) + gust[i] * 0.9 * slow(i, n, 2, 0.3) ** 2 + whistle[i] * 0.5 * slow(i, n, 3, 0.7) ** 3;
    }
    return out;
  };
  const left = channel(11);
  const right = channel(21);
  scaleToPeak([left, right], 0.5);
  return { left, right, rate: WIND_SAMPLE_RATE };
}

/** The rain loop: a steady patter band over a hiss and a low rumble, with a slow swell. */
export function renderRain(): Rendered {
  const channel = (seed: number): Float32Array => {
    const patter = loopLayer(seed, [{ mode: 'bp', cutoff: 2400, q: 0.6 }], RAIN_SECONDS, AMBIENCE_SAMPLE_RATE);
    const hiss = loopLayer(seed + 1, [{ mode: 'hp', cutoff: 5500 }], RAIN_SECONDS, AMBIENCE_SAMPLE_RATE);
    const rumble = loopLayer(seed + 2, [{ mode: 'lp', cutoff: 260 }], RAIN_SECONDS, AMBIENCE_SAMPLE_RATE);
    const n = patter.length;
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      out[i] = (patter[i] * 0.8 + hiss[i] * 0.35 + rumble[i] * 0.5) * (0.85 + 0.15 * slow(i, n, 2, seed * 0.01));
    }
    return out;
  };
  const left = channel(31);
  const right = channel(41);
  scaleToPeak([left, right], 0.45);
  return { left, right, rate: AMBIENCE_SAMPLE_RATE };
}

/** One-shot from a rack, stereo through different seeds' noise; peak scaled. */
function oneShot(rack: Rack, ms: number, peak: number): Rendered {
  const a = renderRack(rack, { sampleRate: AMBIENCE_SAMPLE_RATE, durationMs: ms, seed: 5 });
  scaleToPeak([a.left, a.right], peak);
  return { ...a, rate: AMBIENCE_SAMPLE_RATE };
}

/** Distant thunder: a dark rumble that sweeps down, a second roll behind it, a wash of reverb. */
export function renderThunder(): Rendered {
  const at = (s: number): number => Math.round(s * AMBIENCE_SAMPLE_RATE);
  const rack: Rack = {
    sampleRate: AMBIENCE_SAMPLE_RATE,
    nodes: [
      { id: 'a', type: 'ngp-osc', params: { wave: 'noise' } },
      { id: 'aLp', type: 'ngp-filter', input: 'a', params: { mode: 'lp', cutoff: 700, cutoffEnd: 110, sweepMs: 3000, q: 0.8 } },
      { id: 'aEnv', type: 'ngp-env', input: 'aLp', params: { attackMs: 60, holdMs: 200, decayMs: 2600 } },
      { id: 'b', type: 'ngp-osc', params: { wave: 'noise' } },
      { id: 'bLp', type: 'ngp-filter', input: 'b', params: { mode: 'lp', cutoff: 240, q: 0.8 } },
      { id: 'bEnv', type: 'ngp-env', input: 'bLp', params: { attackMs: 500, holdMs: 300, decayMs: 2200 } },
      { id: 'rev', type: 'ngp-reverb', input: 'aEnv', params: { size: 0.7, damp: 0.6, mix: 0.4 } },
    ],
    mixer: {
      masterPercent: 100,
      inputs: [
        { id: 'rev', gainPercent: 100 },
        { id: 'bEnv', gainPercent: 80 },
      ],
    },
    commands: [
      { sampleTime: 0, nodeId: 'a', type: 'Trigger' },
      { sampleTime: 0, nodeId: 'aEnv', type: 'Trigger' },
      { sampleTime: at(0.5), nodeId: 'b', type: 'Trigger' },
      { sampleTime: at(0.5), nodeId: 'bEnv', type: 'Trigger' },
    ],
  };
  const out = oneShot(rack, 4500, 0.9);
  fadeEnd(out, 0.2);
  return out;
}

/** A far-off bell: a low strike with inharmonic partials, and a long wash. */
export function renderBell(): Rendered {
  const partials: [number, number, number][] = [
    // ratio, decay in ms, gain
    [0.5, 4200, 0.3],
    [1, 3800, 0.34],
    [1.19, 3000, 0.2],
    [1.56, 2400, 0.16],
    [2, 2000, 0.14],
    [2.74, 1200, 0.07],
    [3.76, 700, 0.04],
  ];
  const base = 196;
  const nodes: RackNode[] = partials.map(([ratio, decay, gain], i) => ({
    id: `p${i}`,
    type: 'kick',
    params: { f0: base * ratio, fend: base * ratio, pitchDecayMs: 1, ampDecayMs: decay, gain },
  }));
  nodes.push(
    { id: 'strike', type: 'ngp-osc', params: { wave: 'noise' } },
    { id: 'strikeBp', type: 'ngp-filter', input: 'strike', params: { mode: 'bp', cutoff: 1800, q: 1.5 } },
    { id: 'strikeEnv', type: 'ngp-env', input: 'strikeBp', params: { attackMs: 1, decayMs: 25 } },
    { id: 'wash', type: 'ngp-reverb', input: 'strikeEnv', params: { size: 0.85, damp: 0.5, mix: 1 } },
  );
  const rack: Rack = {
    sampleRate: AMBIENCE_SAMPLE_RATE,
    nodes,
    mixer: {
      masterPercent: 100,
      inputs: [...partials.map((_, i) => ({ id: `p${i}`, gainPercent: 100 })), { id: 'wash', gainPercent: 25 }],
    },
    commands: [
      ...partials.map((_, i) => ({ sampleTime: 0, nodeId: `p${i}`, type: 'Trigger' as const })),
      { sampleTime: 0, nodeId: 'strike', type: 'Trigger' },
      { sampleTime: 0, nodeId: 'strikeEnv', type: 'Trigger' },
    ],
  };
  const out = oneShot(rack, 6000, 0.6);
  fadeEnd(out, 0.3);
  return out;
}

/** Fades the last `seconds` to silence, so a one-shot cut by its window does not click. */
function fadeEnd(r: Rendered, seconds: number): void {
  const n = Math.round(seconds * AMBIENCE_SAMPLE_RATE);
  for (const c of [r.left, r.right]) {
    for (let i = 0; i < n; i++) c[c.length - 1 - i] *= i / n;
  }
}

// ---------------------------------------------------------------------------
// Player

export interface AmbiencePlayer {
  /** Follows the world and the lightning schedule. Call once per loop tick, after the atmosphere's update. */
  tick(w: AmbienceView, lightning: Lightning, screen: Screen): void;
}

const SILENT: AmbiencePlayer = { tick() {} };

/** Time constant of the loops' level changes, seconds. */
const LEVEL_TIME = 0.8;
/** Thunder's level: the farthest strike (the longest delay) is this much quieter than the nearest. */
const FAR_THUNDER = 0.55;
const BELL_GAIN = 0.7;

type SoundId = 'wind' | 'rain' | 'thunder' | 'bell';
const RENDERERS: Record<SoundId, () => Rendered> = {
  wind: renderWind,
  rain: renderRain,
  thunder: renderThunder,
  bell: renderBell,
};
const SOUND_IDS = Object.keys(RENDERERS) as SoundId[];

/** With `enabled` false or without a mixer context the player is silent; it starts rendering when the mixer unlocks. */
export function createAmbiencePlayer(opts: { enabled: boolean; mixer: Mixer }): AmbiencePlayer {
  if (!opts.enabled) return SILENT;
  const mixer = opts.mixer;
  const direct = createAmbienceDirector();
  const buffers = new Map<SoundId, AudioBuffer>();
  const failed = new Set<SoundId>();
  let started = false;
  let loops: { wind: GainNode; rain: GainNode } | null = null;

  /** Renders one sound per timer task, so no frame waits for all of them. */
  const renderNext = (c: AudioContext, queue: SoundId[]): void => {
    const id = queue.shift();
    if (id === undefined) return;
    try {
      const r = RENDERERS[id]();
      const b = c.createBuffer(2, Math.max(1, r.left.length), r.rate);
      b.copyToChannel(r.left as Float32Array<ArrayBuffer>, 0);
      b.copyToChannel(r.right as Float32Array<ArrayBuffer>, 1);
      buffers.set(id, b);
    } catch {
      failed.add(id);
    }
    setTimeout(() => renderNext(c, queue), 0);
  };
  mixer.onUnlock((c) => setTimeout(() => renderNext(c, [...SOUND_IDS]), 0));

  const startLoop = (c: AudioContext, out: AudioNode, id: 'wind' | 'rain'): GainNode | null => {
    const buffer = buffers.get(id);
    if (buffer === undefined) return null;
    const gain = c.createGain();
    gain.gain.value = 0;
    gain.connect(out);
    const src = c.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    src.connect(gain);
    src.start();
    return gain;
  };

  const oneShot = (c: AudioContext, out: AudioNode, id: 'thunder' | 'bell', level: number): void => {
    const buffer = buffers.get(id);
    if (buffer === undefined) return;
    const gain = c.createGain();
    gain.gain.value = level;
    gain.connect(out);
    const src = c.createBufferSource();
    src.buffer = buffer;
    src.connect(gain);
    src.onended = () => gain.disconnect();
    src.start();
  };

  return {
    tick(w, lightning, screen) {
      try {
        const cue = direct(w, lightning, screen);
        const c = mixer.context();
        const out = mixer.bus('ambience');
        if (c === null || out === null || c.state !== 'running') return;
        if (!started && buffers.has('wind') && buffers.has('rain')) {
          started = true;
          const wind = startLoop(c, out, 'wind');
          const rain = startLoop(c, out, 'rain');
          if (wind !== null && rain !== null) loops = { wind, rain };
        }
        if (loops !== null) {
          loops.wind.gain.setTargetAtTime(cue.wind, c.currentTime, LEVEL_TIME);
          loops.rain.gain.setTargetAtTime(cue.rain, c.currentTime, LEVEL_TIME);
        }
        if (cue.thunder !== null) {
          const far = (cue.thunder - THUNDER_DELAY_MIN) / (THUNDER_DELAY_MAX - THUNDER_DELAY_MIN);
          oneShot(c, out, 'thunder', 1 - far * (1 - FAR_THUNDER));
        }
        if (cue.bell) oneShot(c, out, 'bell', BELL_GAIN);
      } catch {
        // A broken tick is skipped; the next one tries again.
      }
    },
  };
}
