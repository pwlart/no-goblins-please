/** Renders a rack to stereo Float32Arrays. Runs in Node and in the browser, no dependencies. */
import {
  renderDelay,
  renderDist,
  renderEnv,
  renderFilter,
  renderKick,
  renderOsc,
  renderPan,
  renderReverb,
  type NodeEvent,
  type RenderContext,
  type Signal,
} from './nodes';
import { inputOf, orderNodes, type Rack } from './rack';

export interface RenderOptions {
  sampleRate: number;
  durationMs: number;
  seed?: number;
}

export interface Rendered {
  left: Float32Array;
  right: Float32Array;
}

/** Transparent below 0.8, then a smooth knee that never reaches 1. */
function softLimit(x: number): number {
  const a = Math.abs(x);
  if (a <= 0.8) return x;
  const y = 0.8 + 0.2 * Math.tanh((a - 0.8) / 0.2);
  return x < 0 ? -y : y;
}

/** Deterministic for a given rack, options and seed. Throws on an invalid rack. */
export function renderRack(rack: Rack, opts: RenderOptions): Rendered {
  const order = orderNodes(rack);
  const length = Math.max(0, Math.round((opts.durationMs * opts.sampleRate) / 1000));
  const ctx: RenderContext = { sampleRate: opts.sampleRate, length, seed: opts.seed ?? 0 };

  // Commands, with sample times converted from the rack's rate to the render rate.
  const rackRate = rack.sampleRate ?? opts.sampleRate;
  const events = new Map<string, NodeEvent[]>();
  for (const c of rack.commands ?? []) {
    const t = Math.round((c.sampleTime * opts.sampleRate) / rackRate);
    const list = events.get(c.nodeId) ?? [];
    list.push({ t, type: c.type });
    events.set(c.nodeId, list);
  }

  const outputs = new Map<string, Signal>();
  for (const node of order) {
    const ev = events.get(node.id) ?? [];
    const inId = inputOf(node);
    const input = inId === undefined ? undefined : outputs.get(inId)!;
    let out: Signal;
    switch (node.type) {
      case 'kick':
        out = renderKick(node, ev, ctx);
        break;
      case 'ngp-osc':
        out = renderOsc(node, ev, ctx);
        break;
      case 'ngp-env':
        out = renderEnv(node, input!, ev, ctx);
        break;
      case 'ngp-filter':
        out = renderFilter(node, input!, ev, ctx);
        break;
      case 'ngp-dist':
        out = renderDist(node, input!, ctx);
        break;
      case 'ngp-delay':
        out = renderDelay(node, input!, ctx);
        break;
      case 'ngp-reverb':
        out = renderReverb(node, input!, ctx);
        break;
      case 'ngp-pan':
        out = renderPan(node, input!, ctx);
        break;
      default:
        throw new Error(`Node '${node.id}' has unknown type '${node.type}'`);
    }
    outputs.set(node.id, out);
  }

  const left = new Float32Array(length);
  const right = new Float32Array(length);
  for (const m of rack.mixer.inputs) {
    const sig = outputs.get(m.id)!;
    const g = (m.gainPercent ?? 100) / 100;
    for (let i = 0; i < length; i++) {
      left[i] += sig.l[i] * g;
      right[i] += sig.r[i] * g;
    }
  }
  const master = (rack.mixer.masterPercent ?? 100) / 100;
  for (let i = 0; i < length; i++) {
    left[i] = softLimit(left[i] * master);
    right[i] = softLimit(right[i] * master);
  }
  return { left, right };
}
