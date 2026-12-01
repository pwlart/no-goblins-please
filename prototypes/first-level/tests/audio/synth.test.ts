import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { renderRack } from '../../src/audio/synth/render';
import type { Rack, RackNode } from '../../src/audio/synth/rack';
import { renderFilter, renderKick, renderOsc } from '../../src/audio/synth/nodes';
import { encodeWav } from '../../src/audio/synth/wav';

const SR = 48000;
const landing = JSON.parse(
  readFileSync(new URL('../../../../audio/landing.json', import.meta.url), 'utf8'),
) as Rack;

const ms = (t: number): number => Math.round((t * SR) / 1000);

/** Sample positions of upward zero crossings, linearly interpolated. */
function crossings(x: Float32Array, from: number, to: number): number[] {
  const out: number[] = [];
  for (let i = Math.max(1, from); i < to; i++) {
    if (x[i - 1] < 0 && x[i] >= 0) out.push(i - 1 + -x[i - 1] / (x[i] - x[i - 1]));
  }
  return out;
}

const trig = (nodeId: string, sampleTime = 0) => ({ sampleTime, nodeId, type: 'Trigger' as const });

describe('landing rack', () => {
  const { left, right } = renderRack(landing, { sampleRate: SR, durationMs: 550 });

  test('drops in pitch over the first 30 ms', () => {
    const c = crossings(left, 0, ms(30));
    expect(c.length).toBeGreaterThanOrEqual(3);
    const firstPeriod = c[1] - c[0];
    const lastPeriod = c[c.length - 1] - c[c.length - 2];
    expect(lastPeriod).toBeGreaterThan(firstPeriod * 1.15);
  });

  test('peaks in [0.2, 0.6] and ends silent', () => {
    let peak = 0;
    for (const x of left) peak = Math.max(peak, Math.abs(x));
    expect(peak).toBeGreaterThan(0.2);
    expect(peak).toBeLessThan(0.6);
    for (let i = left.length - ms(10); i < left.length; i++) {
      expect(Math.abs(left[i])).toBeLessThan(1e-3);
      expect(Math.abs(right[i])).toBeLessThan(1e-3);
    }
  });

  test('is silent without a trigger', () => {
    const { left: quiet } = renderRack({ ...landing, commands: [] }, { sampleRate: SR, durationMs: 100 });
    expect(quiet.every((x) => x === 0)).toBe(true);
  });
});

describe('every node type', () => {
  const nodes: RackNode[] = [
    { id: 'k', type: 'kick', params: { f0: 200, fend: 50, pitchDecayMs: 20, ampDecayMs: 80, gain: 2 } },
    { id: 'sine', type: 'ngp-osc', params: { wave: 'sine', freq: 440, freqEnd: 220, sweepMs: 50 } },
    { id: 'sq', type: 'ngp-osc', params: { wave: 'square', freq: 300, duty: 0.25, gain: 1.5 } },
    { id: 'saw', type: 'ngp-osc', params: { wave: 'saw', freq: 110, gain: 1.5 } },
    { id: 'tri', type: 'ngp-osc', params: { wave: 'triangle', freq: 220 } },
    { id: 'noise', type: 'ngp-osc', params: { wave: 'noise', gain: 2 } },
    { id: 'env', type: 'ngp-env', input: 'noise', params: { attackMs: 5, holdMs: 10, decayMs: 60, sustain: 0.3, releaseMs: 40 } },
    { id: 'lp', type: 'ngp-filter', input: 'saw', params: { mode: 'lp', cutoff: 4000, cutoffEnd: 300, sweepMs: 100, q: 4 } },
    { id: 'hp', type: 'ngp-filter', input: 'noise', params: { mode: 'hp', cutoff: 2000, q: 2 } },
    { id: 'bp', type: 'ngp-filter', input: 'noise', params: { mode: 'bp', cutoff: 1000, q: 8 } },
    { id: 'dist', type: 'ngp-dist', input: 'sq', params: { drive: 20 } },
    { id: 'delay', type: 'ngp-delay', input: 'tri', params: { ms: 90, feedback: 0.9, mix: 1 } },
    { id: 'rev', type: 'ngp-reverb', input: 'k', params: { size: 1, damp: 0.1, mix: 1 } },
    { id: 'pan', type: 'ngp-pan', input: 'sine', params: { pan: -0.7 } },
  ];
  const rack: Rack = {
    nodes,
    mixer: {
      masterPercent: 200,
      inputs: nodes.map((n) => ({ id: n.id, gainPercent: 150 })),
    },
    commands: [...nodes.map((n) => trig(n.id)), { sampleTime: ms(120), nodeId: 'env', type: 'Release' }],
  };

  test('render finite samples within [-1, 1] after the master', () => {
    const { left, right } = renderRack(rack, { sampleRate: SR, durationMs: 400 });
    let energy = 0;
    for (const ch of [left, right]) {
      for (const x of ch) {
        expect(Number.isFinite(x)).toBe(true);
        expect(Math.abs(x)).toBeLessThanOrEqual(1);
        energy += x * x;
      }
    }
    expect(energy).toBeGreaterThan(1);
  });

  test.each(nodes.map((n) => n.id))('%s alone makes sound and stays in range', (id) => {
    const solo: Rack = { ...rack, mixer: { masterPercent: 100, inputs: [{ id, gainPercent: 100 }] } };
    const { left, right } = renderRack(solo, { sampleRate: SR, durationMs: 300 });
    let peak = 0;
    for (let i = 0; i < left.length; i++) {
      expect(Number.isFinite(left[i]) && Number.isFinite(right[i])).toBe(true);
      peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
    }
    expect(peak).toBeGreaterThan(0.001);
    expect(peak).toBeLessThanOrEqual(1);
  });

  test('pan puts a mono source on one side', () => {
    const solo: Rack = { ...rack, mixer: { inputs: [{ id: 'pan' }] } };
    const { left, right } = renderRack(solo, { sampleRate: SR, durationMs: 100 });
    const sum = (x: Float32Array): number => x.reduce((a, v) => a + v * v, 0);
    expect(sum(left)).toBeGreaterThan(sum(right) * 2);
  });

  test('release fades the envelope to silence', () => {
    const solo: Rack = { ...rack, mixer: { inputs: [{ id: 'env' }] } };
    const { left } = renderRack(solo, { sampleRate: SR, durationMs: 300 });
    for (let i = ms(120) + ms(40) + 5; i < left.length; i++) expect(left[i]).toBe(0);
  });

  test('a later trigger restarts the source', () => {
    const r: Rack = {
      ...landing,
      commands: [trig('impact', 0), trig('impact', ms(200))],
    };
    const { left } = renderRack(r, { sampleRate: SR, durationMs: 300 });
    let peak = 0;
    for (let i = ms(200); i < ms(220); i++) peak = Math.max(peak, Math.abs(left[i]));
    expect(peak).toBeGreaterThan(0.2);
  });
});

describe('determinism', () => {
  const noisy: Rack = {
    nodes: [{ id: 'n', type: 'ngp-osc', params: { wave: 'noise' } }],
    mixer: { inputs: [{ id: 'n', gainPercent: 50 }] },
    commands: [trig('n')],
  };
  const opts = { sampleRate: SR, durationMs: 50 };

  test('same seed gives identical samples', () => {
    const a = renderRack(noisy, { ...opts, seed: 7 });
    const b = renderRack(noisy, { ...opts, seed: 7 });
    expect(Array.from(a.left)).toEqual(Array.from(b.left));
    expect(Array.from(a.right)).toEqual(Array.from(b.right));
  });

  test('a different seed gives different noise', () => {
    const a = renderRack(noisy, { ...opts, seed: 7 });
    const b = renderRack(noisy, { ...opts, seed: 8 });
    expect(Array.from(a.left)).not.toEqual(Array.from(b.left));
  });
});

describe('rack validation', () => {
  const base = { mixer: { inputs: [{ id: 'a' }] }, commands: [] };
  const o = { sampleRate: SR, durationMs: 10 };

  test('rejects a cycle with a clear error', () => {
    const rack: Rack = {
      ...base,
      nodes: [
        { id: 'a', type: 'ngp-dist', input: 'b' },
        { id: 'b', type: 'ngp-pan', input: 'a' },
      ],
    };
    expect(() => renderRack(rack, o)).toThrow(/cycle: a -> b -> a/);
  });

  test('rejects unknown inputs, types and nodes', () => {
    const k = { id: 'k', type: 'kick' };
    expect(() =>
      renderRack({ ...base, nodes: [{ id: 'a', type: 'ngp-dist', input: 'zzz' }] }, o),
    ).toThrow(/unknown input 'zzz'/);
    expect(() => renderRack({ ...base, nodes: [{ id: 'a', type: 'wobble' }] }, o)).toThrow(/unknown type/);
    expect(() => renderRack({ ...base, nodes: [k] }, o)).toThrow(/unknown node 'a'/);
  });

  test('accepts the input inside params too', () => {
    const rack: Rack = {
      mixer: { inputs: [{ id: 'a' }] },
      nodes: [
        { id: 'k', type: 'kick' },
        { id: 'a', type: 'ngp-dist', params: { input: 'k' } },
      ],
      commands: [trig('k')],
    };
    const { left } = renderRack(rack, o);
    expect(left.some((x) => x !== 0)).toBe(true);
  });
});

describe('encodeWav', () => {
  test('writes a correct 16-bit stereo header and samples', () => {
    const left = new Float32Array([0, 1, -1, 0.5]);
    const right = new Float32Array([0, -1, 1, 2]);
    const wav = encodeWav(left, right, SR, 16);
    const v = new DataView(wav.buffer);
    const text = (o: number): string => String.fromCharCode(...wav.subarray(o, o + 4));
    expect(text(0)).toBe('RIFF');
    expect(text(8)).toBe('WAVE');
    expect(text(12)).toBe('fmt ');
    expect(text(36)).toBe('data');
    expect(wav.length).toBe(44 + 16);
    expect(v.getUint32(4, true)).toBe(wav.length - 8);
    expect(v.getUint32(16, true)).toBe(16);
    expect(v.getUint16(20, true)).toBe(1);
    expect(v.getUint16(22, true)).toBe(2);
    expect(v.getUint32(24, true)).toBe(SR);
    expect(v.getUint32(28, true)).toBe(SR * 4);
    expect(v.getUint16(32, true)).toBe(4);
    expect(v.getUint16(34, true)).toBe(16);
    expect(v.getUint32(40, true)).toBe(16);
    expect(v.getInt16(44 + 4, true)).toBe(32767);
    expect(v.getInt16(44 + 6, true)).toBe(-32767);
    expect(v.getInt16(44 + 8, true)).toBe(-32767);
    expect(v.getInt16(44 + 12 + 2, true)).toBe(32767); // clipped 2 -> 1
  });
});

describe('triangle oscillator level (before the master limiter)', () => {
  for (const sr of [44100, 48000]) {
    test(`is zero-mean and bounded by +-gain from the first sample at ${sr} Hz`, () => {
      const node: RackNode = { id: 'tri', type: 'ngp-osc', params: { wave: 'triangle', freq: 220, gain: 1 } };
      const { l } = renderOsc(node, [{ t: 0, type: 'Trigger' }], { sampleRate: sr, length: sr, seed: 1 });
      let max = -Infinity;
      let min = Infinity;
      for (const v of l) {
        max = Math.max(max, v);
        min = Math.min(min, v);
      }
      expect(max).toBeLessThanOrEqual(1.001);
      expect(min).toBeGreaterThanOrEqual(-1.001);
      expect(max).toBeGreaterThan(0.95);
      expect(min).toBeLessThan(-0.95);
      let sum = 0;
      for (let i = 0; i < 2000; i++) sum += l[i];
      expect(Math.abs(sum / 2000)).toBeLessThan(0.02);
      expect(Math.abs(l[0])).toBeLessThan(0.01);
    });
  }
});

describe('filter stability', () => {
  test('stays finite at extreme cutoff and q at 44.1 kHz', () => {
    const ctx = { sampleRate: 44100, length: 4410, seed: 1 };
    const osc: RackNode = { id: 'n', type: 'ngp-osc', params: { wave: 'noise', gain: 1 } };
    const input = renderOsc(osc, [{ t: 0, type: 'Trigger' }], ctx);
    for (const mode of ['lp', 'hp', 'bp']) {
      for (const cutoff of [1, 20, 19845, 22050, 1e6]) {
        for (const q of [0.001, 0.707, 50, 1000]) {
          const node: RackNode = { id: 'f', type: 'filter', params: { mode, cutoff, q, cutoffEnd: 20, sweepMs: 50 } };
          const out = renderFilter(node, input, [{ t: 0, type: 'Trigger' }], ctx);
          expect(out.l.every(Number.isFinite)).toBe(true);
        }
      }
    }
  });
});

describe('triangle corner band-limiting', () => {
  const sr = 44100;
  const freq = 5000;
  const len = 4410;
  const node: RackNode = { id: 'tri', type: 'ngp-osc', params: { wave: 'triangle', freq, gain: 1 } };
  const { l } = renderOsc(node, [{ t: 0, type: 'Trigger' }], { sampleRate: sr, length: len, seed: 1 });
  const dt = freq / sr;
  const naive = (p: number): number => (p < 0.25 ? 4 * p : p < 0.75 ? 2 - 4 * p : 4 * p - 4);
  const ref = new Float32Array(len);
  for (let i = 0; i < len; i++) ref[i] = naive((i * dt) % 1);
  const secondDiffs = (x: Float32Array): number[] => {
    const d: number[] = [];
    for (let i = 2; i < x.length; i++) d.push(x[i] - 2 * x[i - 1] + x[i - 2]);
    return d;
  };

  test('rounds the corners: the second difference stays below the naive triangle', () => {
    const band = Math.max(...secondDiffs(l).map(Math.abs));
    const raw = Math.max(...secondDiffs(ref).map(Math.abs));
    expect(band).toBeLessThan(raw * 0.8);
  });

  test('equals the naive triangle smoothed by a triangular kernel of half-width dt', () => {
    // The PolyBLAMP residual is exactly the difference between the ideal corner and that smoothing.
    const wrap = (p: number): number => p - Math.floor(p);
    const taps = 400;
    let worst = 0;
    for (let i = 0; i < len; i++) {
      let acc = 0;
      let wsum = 0;
      for (let k = -taps; k <= taps; k++) {
        const w = 1 - Math.abs(k) / (taps + 1);
        acc += w * naive(wrap(i * dt + (k / (taps + 1)) * dt));
        wsum += w;
      }
      worst = Math.max(worst, Math.abs(l[i] - acc / wsum));
    }
    expect(worst).toBeLessThan(0.01);
  });

  test('pulls each peak toward the middle by at most 8*dt/6, never away from the middle (no reversed corner)', () => {
    // A triangular smoothing kernel of half-width dt lowers a +-1 peak by (slope jump 8) * dt / 6 at most.
    const maxPull = (8 * dt) / 6;
    let peak = -Infinity;
    for (let i = 0; i < len; i++) peak = Math.max(peak, l[i]);
    expect(peak).toBeLessThanOrEqual(1.0001);
    // Where the naive triangle is within one sample of a peak, the band-limited one is lower, by at most maxPull.
    for (let i = 0; i < len; i++) {
      const pull = (ref[i] - l[i]) * Math.sign(ref[i]); // positive = moved toward zero
      if (Math.abs(ref[i]) > 0.5) expect(pull).toBeGreaterThan(-1e-4);
      expect(Math.abs(ref[i] - l[i])).toBeLessThanOrEqual(maxPull + 1e-4);
    }
  });
});

describe('renderKick running decay', () => {
  test('matches the per-sample Math.exp formula within 1e-6', () => {
    const sr = 32000;
    const length = sr; // 1 s, two triggers
    const params = { f0: 160, fend: 45, pitchDecayMs: 35, ampDecayMs: 220, gain: 0.8 };
    const events = [
      { t: 0, type: 'Trigger' as const },
      { t: 12000, type: 'Trigger' as const },
    ];
    const got = renderKick({ id: 'k', type: 'ngp-kick', params }, events, { sampleRate: sr, length, seed: 1 }).l;
    // Reference: the original closed-form implementation.
    const pitchTau = params.pitchDecayMs * 0.001 * sr;
    const ampTau = params.ampDecayMs * 0.001 * sr;
    const want = new Float32Array(length);
    let age = -1;
    let phase = 0;
    for (let i = 0; i < length; i++) {
      if (i === 0 || i === 12000) {
        age = 0;
        phase = 0;
      }
      if (age < 0) continue;
      const amp = Math.exp(-age / ampTau);
      if (amp < 1e-5) {
        age = -1;
        continue;
      }
      const f = params.fend + (params.f0 - params.fend) * Math.exp(-age / pitchTau);
      want[i] = Math.sin(phase * Math.PI * 2) * amp * params.gain;
      phase += f / sr;
      if (phase >= 1) phase -= 1;
      age++;
    }
    let worst = 0;
    for (let i = 0; i < length; i++) worst = Math.max(worst, Math.abs(got[i] - want[i]));
    expect(worst).toBeLessThan(1e-6);
  });
});
