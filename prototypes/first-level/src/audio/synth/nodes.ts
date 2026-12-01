/**
 * The DSP of every rack node. Each function renders one whole buffer of `length` samples.
 * A mono signal has `l === r` (same array); anything else is stereo.
 * Audio is not simulation code: Math.sin and Math.exp are fine here, but the output stays
 * deterministic for a given seed (noise comes from the xorshift below, never Math.random).
 */
import type { ParamValue, RackNode } from './rack';

export interface Signal {
  l: Float32Array;
  r: Float32Array;
}

export interface NodeEvent {
  /** Sample index in the output buffer. */
  t: number;
  type: 'Trigger' | 'Release';
}

export interface RenderContext {
  sampleRate: number;
  length: number;
  seed: number;
}

const TAU = Math.PI * 2;

export const isMono = (s: Signal): boolean => s.l === s.r;

export function num(node: RackNode, name: string, fallback: number): number {
  const v: ParamValue | undefined = node.params?.[name];
  return typeof v === 'number' && Number.isFinite(v) ? v : fallback;
}

/** Deterministic noise: xorshift32 with a non-zero seed derived from the render seed and node id. */
export function makeNoise(seed: number, salt: string): () => number {
  let h = 2166136261 ^ (seed >>> 0);
  for (let i = 0; i < salt.length; i++) h = Math.imul(h ^ salt.charCodeAt(i), 16777619);
  let x = h >>> 0 || 0x9e3779b9;
  return () => {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    return (x / 0xffffffff) * 2 - 1;
  };
}

const triggers = (events: NodeEvent[]): number[] =>
  events
    .filter((e) => e.type === 'Trigger')
    .map((e) => e.t)
    .sort((a, b) => a - b);

/**
 * Exponential glide a -> b over `span` samples, stepped with a constant multiplier so the hot
 * loops need no Math.pow per sample. Call `at(age)` with age = 0, 1, 2, ... after each `reset()`.
 */
function makeGlide(a: number, b: number, span: number) {
  const step = span > 0 ? Math.pow(b / a, 1 / span) : 1;
  let value = a;
  return {
    reset(): void {
      value = a;
    },
    at(age: number): number {
      if (span <= 0 || age >= span) return b;
      const v = value;
      value *= step;
      return v;
    },
  };
}

// ---------------------------------------------------------------- sources

/** Exponential pitch drop f0 -> fend, exponential amplitude decay, continuous phase. */
export function renderKick(node: RackNode, events: NodeEvent[], ctx: RenderContext): Signal {
  const f0 = num(node, 'f0', 150);
  const fend = num(node, 'fend', 50);
  const pitchTau = Math.max(1e-3, num(node, 'pitchDecayMs', 30)) * 0.001 * ctx.sampleRate;
  const ampTau = Math.max(1e-3, num(node, 'ampDecayMs', 150)) * 0.001 * ctx.sampleRate;
  const gain = num(node, 'gain', 1);
  const out = new Float32Array(ctx.length);
  const starts = triggers(events);
  // exp(-age / tau) as a running product: one multiply per sample instead of one Math.exp.
  const ampStep = Math.exp(-1 / ampTau);
  const pitchStep = Math.exp(-1 / pitchTau);
  let next = 0;
  let active = false;
  let amp = 1;
  let pitch = 1;
  let phase = 0;
  for (let i = 0; i < ctx.length; i++) {
    while (next < starts.length && starts[next] <= i) {
      active = true;
      amp = 1;
      pitch = 1;
      phase = 0;
      next++;
    }
    if (!active) continue;
    if (amp < 1e-5) {
      active = false;
      continue;
    }
    const f = fend + (f0 - fend) * pitch;
    out[i] = Math.sin(phase * TAU) * amp * gain;
    phase += f / ctx.sampleRate;
    if (phase >= 1) phase -= 1;
    amp *= ampStep;
    pitch *= pitchStep;
  }
  return { l: out, r: out };
}

const polyBlep = (t: number, dt: number): number => {
  if (t < dt) {
    const x = t / dt;
    return x + x - x * x - 1;
  }
  if (t > 1 - dt) {
    const x = (t - 1) / dt;
    return x * x + x + x + 1;
  }
  return 0;
};

/** Signed distance to a corner, wrapped into [-0.5, 0.5). */
const wrapHalf = (d: number): number => d - Math.floor(d + 0.5);

/** Band-limiting residual for a slope discontinuity, `d` phase units after the corner. */
const polyBlamp = (d: number, dt: number): number => {
  if (d >= 0 && d < dt) {
    const x = d / dt - 1;
    return (-x * x * x) / 3;
  }
  if (d < 0 && d > -dt) {
    const x = d / dt + 1;
    return (x * x * x) / 3;
  }
  return 0;
};

/** Oscillator with an exponential glide freq -> freqEnd over sweepMs. Silent until triggered. */
export function renderOsc(node: RackNode, events: NodeEvent[], ctx: RenderContext): Signal {
  const wave = String(node.params?.wave ?? 'sine');
  if (!['sine', 'square', 'saw', 'triangle', 'noise'].includes(wave)) {
    throw new Error(`Node '${node.id}' has unknown wave '${wave}'`);
  }
  const freq = Math.max(1, num(node, 'freq', 440));
  const freqEnd = Math.max(1, num(node, 'freqEnd', freq));
  const sweep = Math.max(0, num(node, 'sweepMs', 0)) * 0.001 * ctx.sampleRate;
  const duty = Math.min(0.99, Math.max(0.01, num(node, 'duty', 0.5)));
  const gain = num(node, 'gain', 1);
  const noise = makeNoise(ctx.seed, node.id);
  const out = new Float32Array(ctx.length);
  const starts = triggers(events);
  const sweepGlide = makeGlide(freq, freqEnd, sweep);
  let next = 0;
  let age = -1;
  let phase = 0;
  for (let i = 0; i < ctx.length; i++) {
    while (next < starts.length && starts[next] <= i) {
      age = 0;
      phase = 0;
      sweepGlide.reset();
      next++;
    }
    if (age < 0) continue;
    const f = sweep > 0 ? sweepGlide.at(age) : freq;
    const dt = Math.min(0.49, f / ctx.sampleRate);
    let v: number;
    switch (wave) {
      case 'sine':
        v = Math.sin(phase * TAU);
        break;
      case 'square':
        v = (phase < duty ? 1 : -1) + polyBlep(phase, dt) - polyBlep((phase - duty + 1) % 1, dt);
        break;
      case 'saw':
        v = 2 * phase - 1 - polyBlep(phase, dt);
        break;
      case 'triangle': {
        // Analytic triangle (zero at phase 0, +-1 peaks, zero mean) with PolyBLAMP-rounded corners.
        const p = phase;
        v = p < 0.25 ? 4 * p : p < 0.75 ? 2 - 4 * p : 4 * p - 4;
        v += -4 * dt * polyBlamp(wrapHalf(p - 0.25), dt) + 4 * dt * polyBlamp(wrapHalf(p - 0.75), dt);
        break;
      }
      default:
        v = noise();
    }
    out[i] = v * gain;
    phase += dt;
    if (phase >= 1) phase -= 1;
    age++;
  }
  return { l: out, r: out };
}

// ---------------------------------------------------------------- processors

function perChannel(input: Signal, fn: (x: Float32Array) => Float32Array): Signal {
  if (isMono(input)) {
    const y = fn(input.l);
    return { l: y, r: y };
  }
  return { l: fn(input.l), r: fn(input.r) };
}

/** Linear ADSR with a hold stage; Trigger restarts from the current level, Release fades out. */
export function renderEnv(
  node: RackNode,
  input: Signal,
  events: NodeEvent[],
  ctx: RenderContext,
): Signal {
  const per = (ms: number): number => Math.max(1, ms * 0.001 * ctx.sampleRate);
  const attack = per(num(node, 'attackMs', 2));
  const hold = Math.max(0, num(node, 'holdMs', 0)) * 0.001 * ctx.sampleRate;
  const decay = per(num(node, 'decayMs', 100));
  const sustain = Math.min(1, Math.max(0, num(node, 'sustain', 0)));
  const release = per(num(node, 'releaseMs', 80));
  const curve = new Float32Array(ctx.length);
  const sorted = [...events].sort((a, b) => a.t - b.t);
  let next = 0;
  // 0 idle, 1 attack, 2 hold, 3 decay, 4 sustain, 5 release
  let stage = 0;
  let level = 0;
  let held = 0;
  let relStep = 0;
  for (let i = 0; i < ctx.length; i++) {
    while (next < sorted.length && sorted[next].t <= i) {
      if (sorted[next].type === 'Trigger') stage = 1;
      else if (stage !== 0 && stage !== 5) {
        stage = 5;
        relStep = level / release;
      }
      next++;
    }
    switch (stage) {
      case 1:
        level += 1 / attack;
        if (level >= 1) {
          level = 1;
          stage = 2;
          held = 0;
        }
        break;
      case 2:
        if (held++ >= hold) stage = 3;
        break;
      case 3:
        level -= (1 - sustain) / decay;
        if (level <= sustain) {
          level = sustain;
          stage = 4;
        }
        break;
      case 5:
        level -= relStep;
        if (level <= 0) {
          level = 0;
          stage = 0;
        }
        break;
    }
    curve[i] = level;
  }
  return perChannel(input, (x) => {
    const y = new Float32Array(ctx.length);
    for (let i = 0; i < ctx.length; i++) y[i] = x[i] * curve[i];
    return y;
  });
}

/** RBJ biquad. The cutoff glides exponentially to `cutoffEnd` over `sweepMs` from each own Trigger. */
export function renderFilter(
  node: RackNode,
  input: Signal,
  events: NodeEvent[],
  ctx: RenderContext,
): Signal {
  const mode = String(node.params?.mode ?? 'lp');
  if (mode !== 'lp' && mode !== 'hp' && mode !== 'bp') {
    throw new Error(`Node '${node.id}' has unknown filter mode '${mode}'`);
  }
  const sr = ctx.sampleRate;
  const clampHz = (f: number): number => Math.min(sr * 0.45, Math.max(20, f));
  const cutoff = clampHz(num(node, 'cutoff', 1000));
  const cutoffEnd = clampHz(num(node, 'cutoffEnd', cutoff));
  const sweep = Math.max(0, num(node, 'sweepMs', 0)) * 0.001 * sr;
  const q = Math.max(0.1, num(node, 'q', 0.707));
  const starts = triggers(events);

  // Per-sample cutoff, shared by both channels.
  const hz = new Float32Array(ctx.length);
  const sweepGlide = makeGlide(cutoff, cutoffEnd, sweep);
  let next = 0;
  let t0 = 0;
  for (let i = 0; i < ctx.length; i++) {
    while (next < starts.length && starts[next] <= i) {
      t0 = starts[next++];
      sweepGlide.reset();
    }
    hz[i] = sweep > 0 ? sweepGlide.at(i - t0) : cutoff;
  }

  return perChannel(input, (x) => {
    const y = new Float32Array(ctx.length);
    let x1 = 0;
    let x2 = 0;
    let y1 = 0;
    let y2 = 0;
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let a1 = 0;
    let a2 = 0;
    let lastHz = -1;
    for (let i = 0; i < ctx.length; i++) {
      if (hz[i] !== lastHz) {
        lastHz = hz[i];
        const w0 = (TAU * lastHz) / sr;
        const cos = Math.cos(w0);
        const alpha = Math.sin(w0) / (2 * q);
        const a0 = 1 + alpha;
        if (mode === 'lp') {
          b0 = (1 - cos) / 2;
          b1 = 1 - cos;
          b2 = b0;
        } else if (mode === 'hp') {
          b0 = (1 + cos) / 2;
          b1 = -(1 + cos);
          b2 = b0;
        } else {
          b0 = alpha;
          b1 = 0;
          b2 = -alpha;
        }
        a1 = (-2 * cos) / a0;
        a2 = (1 - alpha) / a0;
        b0 /= a0;
        b1 /= a0;
        b2 /= a0;
      }
      const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1;
      x1 = x[i];
      y2 = y1;
      y1 = v;
      y[i] = v;
    }
    return y;
  });
}

/** tanh waveshaper, normalised so a full-scale input stays full scale. */
export function renderDist(node: RackNode, input: Signal, ctx: RenderContext): Signal {
  const g = 1 + Math.max(0, num(node, 'drive', 1));
  const norm = 1 / Math.tanh(g);
  return perChannel(input, (x) => {
    const y = new Float32Array(ctx.length);
    for (let i = 0; i < ctx.length; i++) y[i] = Math.tanh(x[i] * g) * norm;
    return y;
  });
}

/** Feedback delay. Output = dry + mix * delayed. */
export function renderDelay(node: RackNode, input: Signal, ctx: RenderContext): Signal {
  const size = Math.max(1, Math.round(num(node, 'ms', 250) * 0.001 * ctx.sampleRate));
  const feedback = Math.min(0.95, Math.max(0, num(node, 'feedback', 0.35)));
  const mix = Math.max(0, num(node, 'mix', 0.3));
  return perChannel(input, (x) => {
    const y = new Float32Array(ctx.length);
    const buf = new Float32Array(size);
    let idx = 0;
    for (let i = 0; i < ctx.length; i++) {
      const delayed = buf[idx];
      buf[idx] = x[i] + delayed * feedback;
      y[i] = x[i] + delayed * mix;
      if (++idx === size) idx = 0;
    }
    return y;
  });
}

const COMBS = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
const ALLPASSES = [556, 441, 341, 225];
const STEREO_SPREAD = 23;

/** Freeverb: eight damped combs into four allpasses per channel. Always stereo. Output = dry + mix * wet. */
export function renderReverb(node: RackNode, input: Signal, ctx: RenderContext): Signal {
  const size = Math.min(1, Math.max(0, num(node, 'size', 0.5)));
  const feedback = 0.7 + size * 0.28;
  const damp = Math.min(1, Math.max(0, num(node, 'damp', 0.5))) * 0.4;
  const mix = Math.max(0, num(node, 'mix', 0.3));
  const scale = ctx.sampleRate / 44100;
  const makeChannel = (spread: number) => ({
    combs: COMBS.map((c) => ({
      buf: new Float32Array(Math.max(1, Math.round((c + spread) * scale))),
      idx: 0,
      store: 0,
    })),
    allpasses: ALLPASSES.map((a) => ({
      buf: new Float32Array(Math.max(1, Math.round((a + spread) * scale))),
      idx: 0,
    })),
  });
  const chans = [makeChannel(0), makeChannel(STEREO_SPREAD)];
  const outs = [new Float32Array(ctx.length), new Float32Array(ctx.length)];
  for (let c = 0; c < 2; c++) {
    const { combs, allpasses } = chans[c];
    const out = outs[c];
    const dryIn = c === 0 ? input.l : input.r;
    for (let i = 0; i < ctx.length; i++) {
      const x = (input.l[i] + input.r[i]) * 0.5 * 0.015;
      let wet = 0;
      for (const cb of combs) {
        const o = cb.buf[cb.idx];
        cb.store = o * (1 - damp) + cb.store * damp;
        cb.buf[cb.idx] = x + cb.store * feedback;
        if (++cb.idx === cb.buf.length) cb.idx = 0;
        wet += o;
      }
      for (const ap of allpasses) {
        const b = ap.buf[ap.idx];
        const v = wet;
        wet = b - v;
        ap.buf[ap.idx] = v + b * 0.5;
        if (++ap.idx === ap.buf.length) ap.idx = 0;
      }
      out[i] = dryIn[i] + wet * 3 * mix;
    }
  }
  return { l: outs[0], r: outs[1] };
}

/** Constant-power pan, -1 left .. 1 right. Mono input becomes stereo. */
export function renderPan(node: RackNode, input: Signal, ctx: RenderContext): Signal {
  const pan = Math.min(1, Math.max(-1, num(node, 'pan', 0)));
  const angle = ((pan + 1) * Math.PI) / 4;
  const gl = Math.cos(angle);
  const gr = Math.sin(angle);
  const l = new Float32Array(ctx.length);
  const r = new Float32Array(ctx.length);
  for (let i = 0; i < ctx.length; i++) {
    l[i] = input.l[i] * gl;
    r[i] = input.r[i] * gr;
  }
  return { l, r };
}
