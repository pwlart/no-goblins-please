/** MAM's rack layout (`kind: "rack"`) and its validation. Pure data, no DSP. */

export type ParamValue = number | string;

export interface RackNode {
  id: string;
  type: string;
  /** Id of the node feeding this one (effects and envelopes). May also sit in `params.input`. */
  input?: string;
  params?: Record<string, ParamValue>;
}

export interface RackMixerInput {
  id: string;
  gainPercent?: number;
}

export interface RackCommand {
  sampleTime: number;
  nodeId: string;
  type: 'Trigger' | 'Release';
}

export interface Rack {
  kind?: string;
  version?: number;
  description?: string;
  sampleRate?: number;
  channels?: number;
  nodes: RackNode[];
  mixer: { masterPercent?: number; inputs: RackMixerInput[] };
  commands?: RackCommand[];
}

export const SOURCE_TYPES = ['kick', 'ngp-osc'] as const;
export const EFFECT_TYPES = [
  'ngp-env',
  'ngp-filter',
  'ngp-dist',
  'ngp-delay',
  'ngp-reverb',
  'ngp-pan',
] as const;

const isSource = (type: string): boolean => (SOURCE_TYPES as readonly string[]).includes(type);
const isEffect = (type: string): boolean => (EFFECT_TYPES as readonly string[]).includes(type);

/** The id of the node feeding `node`, or undefined for sources. */
export function inputOf(node: RackNode): string | undefined {
  if (node.input !== undefined) return node.input;
  const viaParams = node.params?.input;
  return typeof viaParams === 'string' ? viaParams : undefined;
}

/**
 * Checks the rack and returns its nodes in topological order (every node after its input).
 * Throws an Error naming the problem: unknown type, duplicate id, missing input, cycle.
 */
export function orderNodes(rack: Rack): RackNode[] {
  const byId = new Map<string, RackNode>();
  for (const node of rack.nodes) {
    if (byId.has(node.id)) throw new Error(`Rack has two nodes with id '${node.id}'`);
    if (!isSource(node.type) && !isEffect(node.type)) {
      throw new Error(`Node '${node.id}' has unknown type '${node.type}'`);
    }
    byId.set(node.id, node);
  }
  for (const node of rack.nodes) {
    const input = inputOf(node);
    if (isEffect(node.type) && input === undefined) {
      throw new Error(`Node '${node.id}' (${node.type}) needs an input`);
    }
    if (input !== undefined && !byId.has(input)) {
      throw new Error(`Node '${node.id}' references unknown input '${input}'`);
    }
  }
  for (const m of rack.mixer.inputs) {
    if (!byId.has(m.id)) throw new Error(`Mixer references unknown node '${m.id}'`);
  }
  for (const c of rack.commands ?? []) {
    if (!byId.has(c.nodeId)) throw new Error(`Command references unknown node '${c.nodeId}'`);
    if (c.type !== 'Trigger' && c.type !== 'Release') {
      throw new Error(`Command for '${c.nodeId}' has unknown type '${String(c.type)}'`);
    }
  }

  // Depth-first walk along the input edges; 1 = on the current path, 2 = done.
  const state = new Map<string, 1 | 2>();
  const order: RackNode[] = [];
  const visit = (node: RackNode, path: string[]): void => {
    const s = state.get(node.id);
    if (s === 2) return;
    if (s === 1) {
      const loop = path.slice(path.indexOf(node.id)).concat(node.id);
      throw new Error(`Rack has a cycle: ${loop.join(' -> ')}`);
    }
    state.set(node.id, 1);
    const input = inputOf(node);
    if (input !== undefined) visit(byId.get(input)!, [...path, node.id]);
    state.set(node.id, 2);
    order.push(node);
  };
  for (const node of rack.nodes) visit(node, []);
  return order;
}
