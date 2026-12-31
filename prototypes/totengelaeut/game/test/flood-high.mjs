// The three high places of the cemetery, searched with the real physics (flood.mjs), foes away. For flood-high-run.mjs.
// ?at=A|B|C which place, &chain with the chain in hand, &down what hangs at the rings already down (else it hangs, and a pull
// that happens in a try is undone). got: the floors stood on and the eggs a head or a walk has found.
import { create, step, sync } from '../src/sim/sim.js';
import { newKeep } from '../src/sim/keep.js';
import { rewind } from '../src/sim/pull.js';
import { grip } from '../src/sim/grip.js';

const q = new URL(import.meta.url).searchParams, AT = q.get('at') ?? 'A', chain = q.has('chain'), down = q.has('down');
const PLACE = { A: { x: [55, 97], from: [[72, 0], [90, 0]] }, B: { x: [96, 131], from: [[100, 0], [114, 0], [124, 0]] }, C: { x: [235, 258.5], from: [[236, 3], [247, 3], [257, 3]] } }[AT];
export const ZONES = {
  A: { step: [85, 87, 10.9], gallery: [87.5, 89.5, 13.2], bellLedge: [90.7, 92.8, 15.3] },
  B: { step: [115.3, 117.7, 10.6], cornice: [116.8, 117.8, 12.4], roof: [118, 125, 13.8], frameLedge: [126, 130.8, 13.8] },
  C: { forearm: [249.6, 251, 10.9], elbow: [248, 249.4, 13], shoulder: [246.4, 247.8, 15.1], purse: [253.5, 256, 14] },
}[AT];
// Where the things hang before they are pulled: nobody may stand on those either.
if (!down) Object.assign(ZONES, { A: { hung: [85, 87, 14.5] }, B: { hungStep: [115.3, 117.7, 14.6], hungCornice: [116.8, 117.8, 16.4] }, C: { hungFore: [249.6, 251, 15.9], hungElbow: [248, 249.4, 16], hungShoulder: [246.4, 247.8, 16.1] } }[AT]);
const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const G = create({ keep: { ...newKeep(), chain }, grip: grip(3) });
if (!chain) G.keep.chain = false;
Object.assign(G.gate, { lever: true, open: 1 }); Object.assign(G.wall, { hits: 3, open: 1 }); G.form.st = 'done';
G.solids = G.solids.filter(s => s.kind !== 'lift'); G.lifts = []; G.crumbles = []; sync(G);

const hang = () => { rewind(G); if (down) G.pulls.forEach(o => { const d = o.y1 - o.y0; if (o.st === 'up') { const s = SPECS.shift(); SPECS.push(s); o.y1 = s; o.y0 = s - d; o.st = 'down'; } }); };
// Where each box ends, in the order of G.pulls.
const SPECS = G.L.PULLS.flatMap(o => o.parts ?? [o]).map(o => o.y1);

export const starts = () => PLACE.from;
export const cell = (x, y) => `${Math.round(x * 1.5)},${Math.round(y * 10)}`;
const got = new Set();
export const zone = (x, y) => Object.keys(ZONES).find(k => { const [x0, x1, top] = ZONES[k]; return Math.abs(y - top) < .02 && x > x0 - .31 && x < x1 + .31; });

function clean(x, y, f = 1) {
  Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, f, ground: true, on: null, coyote: 0, buf: 0, jHeld: false, tHeld: false, inv: 9, dead: 0, build: 0, freeze: 0, thr: 0, run: 0, armour: 1 });
  if (chain) Object.assign(G.p, { hang: false, onSkull: false, fling: false, slip: 0 });
  Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0, idle: 0, held: false, ring: null, len: 0, free: false, rise: 0, top: 0, next: null });
  delete G.s.last; delete G.s.force; delete G.half; delete G.tally; G.check = 0; G.phase = 'play'; G.en = []; G.keep.eggs.length = 0; G.keep.chain = chain; hang();
}
const tick = k => {
  step(G, { ...KEYS, ...k }); G.en = [];
  for (const e of G.ev) if (e.type === 'curtain') got.add('curtain'); else if (e.type === 'egg') got.add(e.id);
  return !G.p.dead;
};
const side = (d, k) => ({ l: d < 0, r: d > 0, ...k });
const still = () => G.p.ground && Math.abs(G.p.vx) < .01 && G.s.st !== 'bite';
function land(to) { const { x, y } = G.p; to.push([x, y]); const z = zone(x, y); if (z) got.add(z); }
function settle(to, n = 200) { for (let i = 0; i < n; i++) { if (!tick({})) return; if (i > 2 && still()) return land(to); } }

function walks(x, y, to) {
  for (const d of [-1, 1]) {
    for (const n of [8, 30, 90]) { clean(x, y); for (let i = 0; i < n; i++) if (!tick(side(d))) break; if (!G.p.dead) settle(to); }
    for (const creep of [false, true]) {
      clean(x, y); let i = 0;
      while (i++ < 160 && G.p.ground && tick(creep && G.p.vx * d > .5 ? {} : side(d)));
      if (G.p.ground || G.p.dead) continue;
      for (i = 0; i < 90 && !G.p.ground; i++) if (!tick(side(-d))) break;
      if (!G.p.dead) settle(to);
    }
  }
  for (const d of [-1, 0, 1]) for (const run of d ? [0, 7, 14, 30] : [0]) for (const after of d ? [0, 8, 16, 24] : [0]) for (const hold of d ? [6, 14, 28, 60] : [60]) {
    clean(x, y, d || 1);
    for (let i = 0; i < 220; i++) {
      if (!tick(side(i >= run + after && i < run + after + hold || i < run ? d : 0, { jump: i >= run && i < run + 40 }))) break;
      if (i > run + after + 2 && still()) { land(to); break; }
    }
  }
}

// The head from here: a press at one of several moments of a standing or running jump, or with no jump, flat, up or low.
function throws(x, y) {
  for (const f of [-1, 1]) for (const run of [-1, 0, 12]) for (const at of run < 0 ? [2] : [2, 8, 14, 18, 22, 26, 32]) for (const k of [{}, { u: true }]) {
    clean(x, y, f);
    for (let i = 0; i < 110; i++) {
      const moving = run > 0 && i < run + 20;
      if (!tick(side(moving ? f : 0, { jump: run >= 0 && i >= Math.max(run, 0) && i < Math.max(run, 0) + 40, ...(i === Math.max(run, 0) + at ? { ...k, throw: true } : i > Math.max(run, 0) + at - 2 && i < Math.max(run, 0) + at ? k : {}) }))) break;
    }
  }
}

// Throws at a ring and, if it bites, goes on: up onto the skull and off it, across on the swing, or a jump off the floor.
function rings(x, y, to) {
  for (const ring of G.L.RINGS) {
    if (Math.hypot(ring.x - x, ring.y - y - 1.3) > 9 || ring.y < y - 2) continue;
    const face = Math.sign(ring.x - x) || 1;
    for (const u of [true, false]) {
      const bite = () => {
        clean(x, y, face);
        for (let i = 0; i < 45; i++) { if (!tick({ u, throw: i < 2 })) return false; if (G.s.st === 'bite') return G.s.ring === ring; }
        return false;
      };
      if (!bite()) continue;
      for (const d of [-1, 0, 1]) for (const at of [2, 25]) {
        if (!bite()) break;
        for (let i = 0; i < 200 && !G.p.onSkull && tick({ u: i > 1 }); i++);
        if (!G.p.onSkull) break;
        for (let i = 0; i < 20; i++) tick({});
        for (let i = 0; i < 70; i++) if (!tick(side(i < 45 ? d : 0, { jump: i < 30, u: i === at, throw: i === at }))) break;
        if (!G.p.dead) settle(to);
      }
      for (const d of [-1, 1]) for (const short of [0, 20, 40]) for (const at of [20, 28, 36, 46, 60]) {
        if (!bite()) break;
        let ok = true;
        for (let i = 0; i < at && ok; i++) ok = tick(side(G.p.hang && Math.abs(G.p.vx) > .5 ? Math.sign(G.p.vx) : d, { u: i > 1 && i < short }));
        for (let i = 0; i < 70 && ok; i++) ok = tick(side(d, { jump: i < 30 }));
        if (ok) settle(to);
      }
    }
  }
}

export function expand(x, y) {
  if (x < PLACE.x[0] || x > PLACE.x[1] || y < -.5) return { to: [], done: true, got: [] };
  const to = []; got.clear();
  walks(x, y, to); throws(x, y); if (chain) rings(x, y, to);
  return { to, done: false, got: [...got] };
}
