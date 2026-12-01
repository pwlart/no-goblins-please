/**
 * The music format and its sequencer.
 *
 * A score is pattern data: a tempo, instruments, patterns of notes and the order the patterns play
 * in. `renderScore` turns it into stereo samples, offline and deterministically, with the
 * synthesizer's rack nodes:
 *
 * - Every note is a small rack of its own: the instrument's `VoicePreset` builds the nodes for the
 *   note's frequency, every source, envelope and filter gets a Trigger at the note start and every
 *   envelope a Release at the note end, and `renderRack` renders it. Equal notes (instrument, pitch
 *   and length) render once and are reused, so a track costs its distinct notes, not all of them.
 * - The voices are mixed at their exact sample offsets into a dry bus and a reverb send. One hall
 *   reverb (the synth's `ngp-reverb`) runs on the send, then a DC blocker, a gain that brings every
 *   track to the same loudness, and a soft clipper that keeps the peak below 0.9.
 * - A loop is rendered as a circle: a tail that rings past the loop end is folded back onto the
 *   loop start, and the reverb and the DC blocker start warmed up with the end of the loop. So the
 *   loop point is seamless. Before an intro's end (the victory fanfare) a short crossfade leads
 *   into the loop's own end, so the intro joins the loop without a click.
 *
 * No DOM: the worker, the tests and the WAV export run the same code.
 */
import { renderReverb } from '../synth/nodes';
import type { Rack, RackCommand, RackNode } from '../synth/rack';
import { renderRack } from '../synth/render';

export interface Note {
  /** Start in steps from the pattern start. */
  step: number;
  /** Length in steps; the voice is released at its end. */
  len: number;
  /** MIDI note number: 69 is A4, 440 Hz. */
  midi: number;
  /** Level, 0..1. */
  vel: number;
}

/** An instrument: the rack of one note, and its place in the mix. */
export interface VoicePreset {
  /** The nodes and mixer of one note at `hz`, without commands. */
  voice(hz: number): Pick<Rack, 'nodes' | 'mixer'>;
  /** How long a note rings after its release, in ms; the voice renders until then. */
  tailMs: number;
  /** Level in the track's mix; a note's velocity scales it. */
  gain: number;
  /** -1 left .. 1 right, constant power. */
  pan: number;
  /** Send to the hall reverb, 0..1. */
  reverb: number;
}

export interface Score {
  bpm: number;
  stepsPerBeat: number;
  /** Length of every pattern in steps. */
  stepsPerPattern: number;
  /** Lane i of a pattern is played by the i-th instrument in key order (use names, not numbers). */
  instruments: Record<string, VoicePreset>;
  /** Pattern name -> lanes of notes. A pattern may have fewer lanes than there are instruments. */
  patterns: Record<string, Note[][]>;
  /** Pattern names in playing order. */
  order: string[];
  /** Index into `order` where the loop starts; `order.length` for a piece that plays once. */
  loopFrom: number;
}

/** A note placed in samples: `start` from the start of the piece, `length` up to its release. */
export interface ScheduledNote {
  instrument: string;
  start: number;
  length: number;
  midi: number;
  vel: number;
}

export interface RenderedTrack {
  left: Float32Array<ArrayBuffer>;
  right: Float32Array<ArrayBuffer>;
  /** Sample where the loop starts; the loop runs to the end. Null for a piece that plays once. */
  loopStart: number | null;
}

/** Fade at the end of every voice render, so a tail cut short there cannot click. */
const VOICE_FADE_MS = 15;
/** Hall reverb on the send bus. */
const HALL: RackNode = { id: 'hall', type: 'ngp-reverb', params: { size: 0.8, damp: 0.45, mix: 1 } };
/** Warm-up of the reverb and the DC blocker before a loop start: longer than the reverb tail. */
const PREROLL_MS = 4000;
/** Crossfade from an intro into its loop. */
const JOIN_MS = 120;
/** Fade at the end of a piece that plays once. */
const END_FADE_MS = 250;
/** Cutoff of the DC blocker. */
const DC_HZ = 8;
/** Loudness every track is brought to: RMS of both channels, -18 dBFS. */
const TARGET_RMS = 0.126;
/** The gain never lifts the peak above this before the soft clipper. */
const MAX_PEAK_IN = 1.1;
/** Soft clipper: transparent below KNEE, never reaching CEILING. */
const KNEE = 0.6;
const CEILING = 0.9;

/** Nodes a note triggers besides its envelopes: the sources, and the filters, whose sweeps start with it. */
const TRIGGERED = new Set(['kick', 'ngp-osc', 'ngp-filter']);

export const midiToHz = (midi: number): number => 440 * Math.pow(2, (midi - 69) / 12);

/** Samples per step: a float, so offsets come from the step count and never drift. */
export const samplesPerStep = (score: Score, sampleRate: number): number =>
  (60 * sampleRate) / (score.bpm * score.stepsPerBeat);

/** Sample offset of a step from the start of the piece. */
export const stepToSample = (score: Score, sampleRate: number, step: number): number =>
  Math.round(step * samplesPerStep(score, sampleRate));

/**
 * Every note of the piece in playing order, placed at its exact sample offset. Throws on a pattern
 * that does not exist, a lane without an instrument, or a note outside its pattern.
 */
export function scheduleNotes(score: Score, sampleRate: number): ScheduledNote[] {
  const names = Object.keys(score.instruments);
  const perStep = samplesPerStep(score, sampleRate);
  if (!(perStep > 0) || !Number.isFinite(perStep)) throw new Error('Score needs a positive bpm and stepsPerBeat');
  const out: ScheduledNote[] = [];
  score.order.forEach((name, index) => {
    const lanes = score.patterns[name];
    if (lanes === undefined) throw new Error(`Score plays unknown pattern '${name}'`);
    if (lanes.length > names.length) {
      throw new Error(`Pattern '${name}' has ${lanes.length} lanes but there are ${names.length} instruments`);
    }
    const base = index * score.stepsPerPattern;
    lanes.forEach((notes, lane) => {
      for (const n of notes) {
        if (!(n.step >= 0 && n.step < score.stepsPerPattern && n.len > 0)) {
          throw new Error(`Pattern '${name}' lane ${names[lane]} has a note outside the pattern (step ${n.step}, len ${n.len})`);
        }
        if (!(Number.isFinite(n.midi) && n.vel >= 0 && n.vel <= 1)) {
          throw new Error(`Pattern '${name}' lane ${names[lane]} has a bad note (midi ${n.midi}, vel ${n.vel})`);
        }
        out.push({
          instrument: names[lane],
          start: Math.round((base + n.step) * perStep),
          length: Math.max(1, Math.round(n.len * perStep)),
          midi: n.midi,
          vel: n.vel,
        });
      }
    });
  });
  return out;
}

/** The commands of one note: everything that sounds starts at 0, envelopes release at `length`. */
function noteCommands(nodes: RackNode[], length: number): RackCommand[] {
  const commands: RackCommand[] = [];
  for (const node of nodes) {
    if (TRIGGERED.has(node.type)) commands.push({ sampleTime: 0, nodeId: node.id, type: 'Trigger' });
    if (node.type === 'ngp-env') {
      commands.push({ sampleTime: 0, nodeId: node.id, type: 'Trigger' });
      commands.push({ sampleTime: length, nodeId: node.id, type: 'Release' });
    }
  }
  return commands;
}

/** Renders one note of an instrument: `length` samples up to the release, then its tail. */
export function renderVoice(
  preset: VoicePreset,
  midi: number,
  length: number,
  sampleRate: number,
): { left: Float32Array; right: Float32Array } {
  const { nodes, mixer } = preset.voice(midiToHz(midi));
  const rack: Rack = { kind: 'rack', sampleRate, nodes, mixer, commands: noteCommands(nodes, length) };
  const out = renderRack(rack, { sampleRate, durationMs: (length / sampleRate) * 1000 + preset.tailMs });
  const fade = Math.min(out.left.length, Math.round((VOICE_FADE_MS * sampleRate) / 1000));
  for (let k = 0; k < fade; k++) {
    const i = out.left.length - 1 - k;
    out.left[i] *= k / fade;
    out.right[i] *= k / fade;
  }
  return out;
}

interface Bus {
  left: Float32Array<ArrayBuffer>;
  right: Float32Array<ArrayBuffer>;
  /** Mono reverb send. */
  send: Float32Array<ArrayBuffer>;
}

const makeBus = (length: number): Bus => ({
  left: new Float32Array(length),
  right: new Float32Array(length),
  send: new Float32Array(length),
});

/** Adds `count` samples of a voice from sample `from` to the bus at `at`, with its gains and send. */
function addVoice(
  bus: Bus,
  at: number,
  voice: { left: Float32Array; right: Float32Array },
  from: number,
  count: number,
  mix: { gl: number; gr: number; send: number },
): void {
  const { left: vl, right: vr } = voice;
  const { gl, gr, send } = mix;
  for (let k = 0; k < count; k++) {
    const l = vl[from + k] * gl;
    const r = vr[from + k] * gr;
    bus.left[at + k] += l;
    bus.right[at + k] += r;
    bus.send[at + k] += (l + r) * send;
  }
}

/**
 * Renders a score to stereo samples. A looping piece is exactly as long as its patterns; the loop
 * runs from `loopStart` to the end. A piece that plays once is as long as its patterns too, with
 * a short fade at the end: its last notes should leave room to ring out.
 */
export function renderScore(score: Score, sampleRate: number): RenderedTrack {
  const notes = scheduleNotes(score, sampleRate);
  const patterns = score.order.length;
  const loopFrom = Math.min(Math.max(0, Math.floor(score.loopFrom)), patterns);
  const total = stepToSample(score, sampleRate, patterns * score.stepsPerPattern);
  const introLen = stepToSample(score, sampleRate, loopFrom * score.stepsPerPattern);
  const loopLen = total - introLen;
  const loops = loopLen > 0;

  const intro = makeBus(introLen);
  const loop = makeBus(loopLen);
  const cache = new Map<string, { left: Float32Array; right: Float32Array }>();

  for (const n of notes) {
    const preset = score.instruments[n.instrument];
    const key = `${n.instrument}|${n.midi}|${n.length}`;
    let voice = cache.get(key);
    if (voice === undefined) {
      voice = renderVoice(preset, n.midi, n.length, sampleRate);
      cache.set(key, voice);
    }
    const g = preset.gain * n.vel;
    const angle = ((Math.min(1, Math.max(-1, preset.pan)) + 1) * Math.PI) / 4;
    const mix = { gl: g * Math.cos(angle), gr: g * Math.sin(angle), send: preset.reverb * 0.5 };
    if (n.start < introLen) {
      // Intro notes stay in the intro; what rings past its end gives way to the crossfade.
      addVoice(intro, n.start, voice, 0, Math.min(voice.left.length, introLen - n.start), mix);
    } else {
      // Loop notes wrap around: a tail past the loop end continues at the loop start.
      let at = n.start - introLen;
      for (let from = 0; from < voice.left.length; at = 0) {
        const count = Math.min(voice.left.length - from, loopLen - at);
        addVoice(loop, at, voice, from, count, mix);
        from += count;
      }
    }
  }

  const left = new Float32Array(total);
  const right = new Float32Array(total);
  if (loops) {
    const out = master(loop, sampleRate, Math.round((PREROLL_MS * sampleRate) / 1000));
    left.set(out.left, introLen);
    right.set(out.right, introLen);
  }
  if (introLen > 0) {
    const out = master(intro, sampleRate, 0);
    left.set(out.left, 0);
    right.set(out.right, 0);
    if (loops) {
      // Crossfade the intro's last moments into the loop's end, which runs on into the loop start.
      const join = Math.min(introLen, loopLen, Math.round((JOIN_MS * sampleRate) / 1000));
      for (let k = 0; k < join; k++) {
        const g = (k + 0.5) / join;
        const i = introLen - join + k;
        const j = total - join + k;
        left[i] = left[i] * (1 - g) + left[j] * g;
        right[i] = right[i] * (1 - g) + right[j] * g;
      }
    }
  }
  if (!loops) {
    const fade = Math.min(total, Math.round((END_FADE_MS * sampleRate) / 1000));
    for (let k = 0; k < fade; k++) {
      const g = k / fade;
      left[total - 1 - k] *= g;
      right[total - 1 - k] *= g;
    }
  }
  level(left, right);
  return { left, right, loopStart: loops ? introLen : null };
}

/**
 * Dry plus hall reverb, through the DC blocker. With `preroll` > 0 the bus is a loop: both run
 * first over the loop's last `preroll` samples, so they enter the loop start as they leave its end.
 */
function master(bus: Bus, sampleRate: number, preroll: number): { left: Float32Array; right: Float32Array } {
  const n = bus.left.length;
  const ext = preroll + n;
  const at = (i: number): number => (((i - preroll) % n) + n) % n;
  const dryL = new Float32Array(ext);
  const dryR = new Float32Array(ext);
  const send = new Float32Array(ext);
  for (let i = 0; i < ext; i++) {
    const j = at(i);
    dryL[i] = bus.left[j];
    dryR[i] = bus.right[j];
    send[i] = bus.send[j];
  }
  const wet = renderReverb(HALL, { l: send, r: send }, { sampleRate, length: ext, seed: 0 });
  const pole = Math.exp((-2 * Math.PI * DC_HZ) / sampleRate);
  const left = new Float32Array(n);
  const right = new Float32Array(n);
  let xl = 0;
  let yl = 0;
  let xr = 0;
  let yr = 0;
  for (let i = 0; i < ext; i++) {
    // renderReverb returns dry + wet; the send's own dry part is taken out again.
    const l = dryL[i] + wet.l[i] - send[i];
    const r = dryR[i] + wet.r[i] - send[i];
    yl = l - xl + pole * yl;
    xl = l;
    yr = r - xr + pole * yr;
    xr = r;
    if (i >= preroll) {
      left[i - preroll] = yl;
      right[i - preroll] = yr;
    }
  }
  return { left, right };
}

/** Brings the track to TARGET_RMS (as far as MAX_PEAK_IN allows), then soft-clips below CEILING. */
function level(left: Float32Array, right: Float32Array): void {
  let sum = 0;
  let peak = 0;
  for (let i = 0; i < left.length; i++) {
    sum += left[i] * left[i] + right[i] * right[i];
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  }
  const rms = Math.sqrt(sum / Math.max(1, 2 * left.length));
  if (rms === 0) return;
  const gain = Math.min(TARGET_RMS / rms, MAX_PEAK_IN / peak);
  const clip = (x: number): number => {
    const a = Math.abs(x);
    if (a <= KNEE) return x;
    const y = KNEE + (CEILING - KNEE) * Math.tanh((a - KNEE) / (CEILING - KNEE));
    return x < 0 ? -y : y;
  };
  for (let i = 0; i < left.length; i++) {
    left[i] = clip(left[i] * gain);
    right[i] = clip(right[i] * gain);
  }
}
