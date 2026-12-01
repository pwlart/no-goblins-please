/**
 * The instruments of the music, as `VoicePreset`s: each builds the rack of one note from the
 * synthesizer's nodes. Gothic colours (organ, choir, bells, low drums) and an 8-bit edge (pulse
 * leads, arpeggios, a triangle bass).
 *
 * A `kick` node whose `f0` equals its `fend` is a sine with an exponential decay: the bells and the
 * timpani use it for their partials.
 */
import type { RackMixerInput, RackNode } from '../synth/rack';
import type { VoicePreset } from './score';

/** An instrument's place in a track's mix: level, pan (default centre) and reverb send (default 0.2). */
export interface Mix {
  gain: number;
  pan?: number;
  reverb?: number;
}

type Params = Record<string, number | string>;

const osc = (id: string, wave: string, freq: number, params: Params = {}): RackNode => ({
  id,
  type: 'ngp-osc',
  params: { wave, freq, ...params },
});

const env = (id: string, input: string, attackMs: number, decayMs: number, sustain: number, releaseMs: number): RackNode => ({
  id,
  type: 'ngp-env',
  input,
  params: { attackMs, decayMs, sustain, releaseMs },
});

const filter = (id: string, input: string, mode: string, cutoff: number, q = 0.707, params: Params = {}): RackNode => ({
  id,
  type: 'ngp-filter',
  input,
  params: { mode, cutoff, q, ...params },
});

/** A sine at `hz` that decays with time constant `decayMs`. */
const partial = (id: string, hz: number, gain: number, decayMs: number, fromHz = hz, glideMs = 1): RackNode => ({
  id,
  type: 'kick',
  params: { f0: fromHz, fend: hz, pitchDecayMs: glideMs, ampDecayMs: decayMs, gain },
});

const pan = (id: string, input: string, value: number): RackNode => ({ id, type: 'ngp-pan', input, params: { pan: value } });

const cents = (c: number): number => Math.pow(2, c / 1200);

function preset(
  mix: Mix,
  tailMs: number,
  voice: (hz: number) => { nodes: RackNode[]; inputs: RackMixerInput[]; master?: number },
): VoicePreset {
  return {
    voice(hz) {
      const v = voice(hz);
      return { nodes: v.nodes, mixer: { masterPercent: v.master ?? 100, inputs: v.inputs } };
    },
    tailMs,
    gain: mix.gain,
    pan: mix.pan ?? 0,
    reverb: mix.reverb ?? 0.2,
  };
}

/** Church organ: five stops (16', 8', 4', 2 2/3', 2') with a soft attack. */
export function organ(mix: Mix): VoicePreset {
  const stops: [number, string, number][] = [
    [0.5, 'sine', 0.3],
    [1, 'triangle', 0.55],
    [2, 'square', 0.09],
    [3, 'sine', 0.2],
    [4, 'sine', 0.12],
  ];
  return preset(mix, 220, (hz) => {
    const nodes: RackNode[] = [];
    const inputs: RackMixerInput[] = [];
    stops.forEach(([ratio, wave, gain], i) => {
      nodes.push(osc(`o${i}`, wave, hz * ratio, { gain }), env(`e${i}`, `o${i}`, 18 + 6 * i, 1, 1, 170));
      inputs.push({ id: `e${i}` });
    });
    return { nodes, inputs, master: 60 };
  });
}

/**
 * Choir pad: two detuned saws and a square between them, through a vowel-like low-pass, with a slow
 * attack, spread left to right.
 */
export function choir(mix: Mix, attackMs = 550): VoicePreset {
  const voices: [number, string, number][] = [
    [-9, 'saw', -0.6],
    [0, 'square', 0],
    [9, 'saw', 0.6],
  ];
  return preset(mix, 1000, (hz) => {
    const nodes: RackNode[] = [];
    const inputs: RackMixerInput[] = [];
    voices.forEach(([c, wave, side], i) => {
      nodes.push(
        osc(`o${i}`, wave, hz * cents(c), { gain: wave === 'square' ? 0.22 : 0.34 }),
        filter(`f${i}`, `o${i}`, 'lp', 1250, 1.3),
        env(`e${i}`, `f${i}`, attackMs, 1, 1, 900),
        pan(`p${i}`, `e${i}`, side),
      );
      inputs.push({ id: `p${i}` });
    });
    return { nodes, inputs, master: 80 };
  });
}

/** Bell: inharmonic partials (hum, prime, minor tierce, quint, nominal and above), each decaying on its own. */
export function bell(mix: Mix): VoicePreset {
  const partials: [number, number, number][] = [
    [0.5, 0.26, 620],
    [1, 0.4, 560],
    [1.19, 0.26, 480],
    [1.5, 0.15, 400],
    [2, 0.3, 420],
    [2.52, 0.12, 250],
    [3.01, 0.09, 180],
    [4.17, 0.07, 80],
  ];
  return preset(mix, 3000, (hz) => ({
    nodes: partials.map(([ratio, gain, decay], i) => partial(`p${i}`, hz * ratio, gain, decay)),
    inputs: partials.map((_, i) => ({ id: `p${i}` })),
    master: 55,
  }));
}

/** 8-bit pulse lead: a 25 % pulse with a slightly detuned square behind it. */
export function pulseLead(mix: Mix): VoicePreset {
  return preset(mix, 160, (hz) => ({
    nodes: [
      osc('a', 'square', hz, { duty: 0.25, gain: 0.45 }),
      filter('ha', 'a', 'hp', 110),
      env('ea', 'ha', 4, 220, 0.6, 110),
      osc('b', 'square', hz * cents(7), { duty: 0.5, gain: 0.2 }),
      filter('lb', 'b', 'lp', 3200),
      env('eb', 'lb', 4, 220, 0.6, 110),
    ],
    inputs: [{ id: 'ea' }, { id: 'eb' }],
    master: 65,
  }));
}

/** 8-bit arpeggio: a thin 12.5 % pulse, short and plucked. */
export function arp(mix: Mix): VoicePreset {
  return preset(mix, 90, (hz) => ({
    nodes: [
      osc('a', 'square', hz, { duty: 0.125, gain: 0.5 }),
      filter('h', 'a', 'hp', 150),
      env('e', 'h', 1, 90, 0.25, 60),
    ],
    inputs: [{ id: 'e' }],
    master: 75,
  }));
}

/** 8-bit triangle bass. */
export function triBass(mix: Mix): VoicePreset {
  return preset(mix, 70, (hz) => ({
    nodes: [osc('a', 'triangle', hz, { gain: 0.7 }), env('e', 'a', 2, 120, 0.85, 45)],
    inputs: [{ id: 'e' }],
  }));
}

/** Saw bass with a closing filter and a triangle sub; `drive` adds distortion. */
export function sawBass(mix: Mix, drive = 0): VoicePreset {
  return preset(mix, 90, (hz) => {
    const nodes: RackNode[] = [
      osc('a', 'saw', hz, { gain: 0.42 }),
      filter('f', 'a', 'lp', 1500, 2.2, { cutoffEnd: 300, sweepMs: 230 }),
    ];
    let last = 'f';
    if (drive > 0) {
      nodes.push({ id: 'd', type: 'ngp-dist', input: 'f', params: { drive } }, filter('h', 'd', 'hp', 30));
      last = 'h';
    }
    nodes.push(
      env('e', last, 2, 160, 0.75, 60),
      osc('s', 'triangle', hz, { gain: 0.38 }),
      env('es', 's', 2, 160, 0.8, 60),
    );
    return { nodes, inputs: [{ id: 'e' }, { id: 'es' }], master: drive > 0 ? 55 : 100 };
  });
}

/** Brass for the fanfare: two saws whose filter opens with the attack. */
export function brass(mix: Mix): VoicePreset {
  return preset(mix, 200, (hz) => {
    const nodes: RackNode[] = [];
    const inputs: RackMixerInput[] = [];
    [0, 6].forEach((c, i) => {
      nodes.push(
        osc(`o${i}`, 'saw', hz * cents(c), { gain: 0.36 }),
        filter(`f${i}`, `o${i}`, 'lp', 420, 1, { cutoffEnd: 2600, sweepMs: 160 }),
        env(`e${i}`, `f${i}`, 28, 380, 0.7, 160),
      );
      inputs.push({ id: `e${i}` });
    });
    return { nodes, inputs };
  });
}

/** Low gothic kick with a little click. Pitch-independent. */
export function kickDrum(mix: Mix): VoicePreset {
  return preset(mix, 1600, () => ({
    nodes: [
      { id: 'k', type: 'kick', params: { f0: 118, fend: 42, pitchDecayMs: 34, ampDecayMs: 220, gain: 0.85 } },
      osc('n', 'noise', 1, { gain: 0.5 }),
      filter('h', 'n', 'hp', 2500),
      env('e', 'h', 0.5, 7, 0, 4),
    ],
    inputs: [{ id: 'k' }, { id: 'e', gainPercent: 30 }],
    master: 75,
  }));
}

/** Noise tom with a pitched body; the note sets the pitch. */
export function tom(mix: Mix): VoicePreset {
  return preset(mix, 900, (hz) => ({
    nodes: [
      partial('b', hz, 0.7, 160, hz * 1.6, 45),
      osc('n', 'noise', 1, { gain: 0.55 }),
      filter('f', 'n', 'bp', hz * 4, 1.2, { cutoffEnd: hz * 2, sweepMs: 110 }),
      env('e', 'f', 1, 150, 0, 40),
    ],
    inputs: [{ id: 'b' }, { id: 'e' }],
  }));
}

/** Snare: a short triangle body under band-passed noise. Pitch-independent. */
export function snare(mix: Mix): VoicePreset {
  return preset(mix, 260, () => ({
    nodes: [
      osc('t', 'triangle', 200, { freqEnd: 150, sweepMs: 50, gain: 0.55 }),
      env('et', 't', 1, 60, 0, 30),
      osc('n', 'noise', 1, { gain: 0.8 }),
      filter('f', 'n', 'bp', 1900, 0.6),
      env('en', 'f', 1, 170, 0, 70),
    ],
    inputs: [{ id: 'et' }, { id: 'en' }],
    master: 75,
  }));
}

/** Hi-hat: high-passed noise; `decayMs` around 30 is closed, 180 open. Pitch-independent. */
export function hat(mix: Mix, decayMs = 32): VoicePreset {
  return preset(mix, decayMs + 60, () => ({
    nodes: [osc('n', 'noise', 1, { gain: 0.6 }), filter('f', 'n', 'hp', 7200, 0.8), env('e', 'f', 1, decayMs, 0, 20)],
    inputs: [{ id: 'e' }],
  }));
}

/** Timpani: a tuned drum with a slight pitch drop, an overtone and a felt mallet thump. */
export function timpani(mix: Mix): VoicePreset {
  return preset(mix, 3800, (hz) => ({
    nodes: [
      partial('a', hz, 0.75, 560, hz * 1.12, 60),
      partial('b', hz * 1.5, 0.22, 300, hz * 1.62, 60),
      osc('n', 'noise', 1, { gain: 0.5 }),
      filter('f', 'n', 'lp', 500),
      env('e', 'f', 1, 45, 0, 20),
    ],
    inputs: [{ id: 'a' }, { id: 'b' }, { id: 'e' }],
    master: 75,
  }));
}
