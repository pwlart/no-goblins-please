/**
 * The ambience sounds: wind and rain loops, thunder, a distant bell. Rendered once with the
 * synthesizer (noise through filters, slow modulation added here), the loops folded so that they
 * repeat without a click. Pure and free of the Web Audio API, so the render worker runs them too
 * (`music/jobs.ts`); the player (`ambience.ts`) only plays what they return.
 */
import type { Rack, RackNode } from './synth/rack';
import { renderRack } from './synth/render';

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

/** A stereo sound as the synth renders it. */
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


export type AmbienceSoundId = 'wind' | 'rain' | 'thunder' | 'bell';

/** The sounds in the order the player wants them: the loops first. */
export const AMBIENCE_SOUND_IDS: readonly AmbienceSoundId[] = ['wind', 'rain', 'thunder', 'bell'];

const RENDERERS: Record<AmbienceSoundId, () => Rendered> = {
  wind: renderWind,
  rain: renderRain,
  thunder: renderThunder,
  bell: renderBell,
};

/** Renders the sound `id`. Throws on an unknown id. */
export function renderAmbience(id: string): Rendered {
  if (!Object.hasOwn(RENDERERS, id)) throw new Error(`No ambience sound '${id}'`);
  return RENDERERS[id as AmbienceSoundId]();
}
