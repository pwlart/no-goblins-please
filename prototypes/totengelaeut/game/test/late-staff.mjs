// The office, the cabin, the roofs and the basket by a person's hand (part 2f's solve.mjs and roofs-run.mjs): every press that
// matters comes 0 to `late` ticks after he meant it, the foes are there, each with and without the chain in the keep.
// node test/late-staff.mjs [runs] [way] prints the table (20 of 20 in every cell) and what the four naive players get to on the roofs.
import { pathToFileURL } from 'node:url';
import { create, step, floorAt } from '../src/sim/sim.js';
import { newKeep } from '../src/sim/keep.js';

export const K = o => ({ l: false, r: false, u: false, d: false, jump: false, throw: false, ...o });
const sgn = v => (v < 0 ? -1 : 1), side = (d, o) => K({ l: d < 0, r: d > 0, ...o });
let mul = 1; const rand = () => { mul = Math.imul(mul ^ mul >>> 15, 1 | mul) + 0x6D2B79F5 | 0; return ((mul ^ mul >>> 14) >>> 0) / 4294967296; };
const seed = n => { mul = n * 7919 + 1; }, hand = { late: 0 }, late = () => Math.round(rand() * hand.late);
function put(G, x, y) { Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, build: 0, freeze: 0, ground: true, on: null, dead: 0, f: 1 }); Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0 }); return G; }
export const begin = (x, y, check, keep = newKeep()) => put(create({ check, keep }), x, y);
function* wait(n) { for (let i = 0; i < n; i++) yield K(); }
function* think() { yield* wait(late()); }
function* until(f, k = K(), max = 900) { for (let i = 0; !f(); i++) { if (i > max) return 'waited in vain ' + String(f).slice(0, 80); yield typeof k === 'function' ? k(i) : k; } }
function* walk(G, x, o = {}) {
  let hold = 0; const lead = .75 - rand() * .5 * Math.min(1, hand.late / 24);
  for (let t = 0; t < 1500; t++) {
    const p = G.p, d = sgn(x - p.x); if (Math.abs(p.x - x) < (o.tol ?? .2) && p.ground && Math.abs(p.vx) < 1) return;
    if (p.ground) hold = 0; const at = p.x + d * lead, block = G.solids.some(s => !s.off && !['ledge', 'void'].includes(s.kind) && p.x + d * .9 > s.x0 && p.x + d * .9 < s.x1 && s.y1 > p.y + .2 && s.y1 < p.y + 2.3 && s.y0 < p.y + 1);
    if (p.ground && (block || !o.drop && floorAt(G, at, p.y) < p.y - .5)) hold = 40;
    yield side(Math.abs(p.x - x) < .12 ? 0 : d, { jump: hold-- > 0 && (p.ground ? !p.jHeld : true) });
  } return `never came to ${x}, at ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)}`;
}
// One jump onto a floor {x0,x1,y}: to its edge, up, and steer onto it.
function* up(G, f, o = {}) {
  yield* think(); const y0 = G.p.y;
  for (let t = 0; t < 500; t++) {
    const p = G.p; if (o.fell && p.ground && p.y < y0 - 1) return 'fell'; if (p.ground && Math.abs(p.y - f.y) < .05 && p.x > f.x0 - .3 && p.x < f.x1 + .3) return; const to = Math.max(f.x0 + .4, Math.min(f.x1 - .4, p.x)), away = to - p.x;
    yield side(Math.abs(away) < .1 ? 0 : sgn(away), { jump: Math.abs(away) < (o.near ?? 2.2) && (p.ground ? !p.jHeld : p.vy > 0) });
  } return `no way up to ${f.y}, at ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)}`;
}
function* face(G, f) { while (G.p.f !== f) yield side(f); yield* until(() => Math.abs(G.p.vx) < .05, K(), 60); }
function* toss(G, f, k = {}) { yield* until(() => G.s.st === 'home', K(), 400); yield* face(G, f); yield* think(); yield K({ ...k, throw: false }); yield K({ ...k, throw: true }); yield K(); }
function drive(G, gen, secs = 90, watch) {
  let n = 0; const at = () => `${G.p.x.toFixed(1)},${G.p.y.toFixed(1)}`;
  for (; n < 60 * secs; n++) {
    const r = gen.next(); if (r.done) return { ok: !r.value, why: r.value, n };
    step(G, r.value); watch?.(G, n);
    if (G.p.dead) return { ok: false, why: `died at ${at()}`, n };
  }
  return { ok: false, why: `too long, at ${at()}`, n };
}

// The roofs, played by a late hand. Which way it goes on from each chimney, and how the head leaves it.
const way = on => (on.y1 < 66.5 && on.x0 < 190 ? 1 : on.y1 < 67 ? 0 : -1), high = x => x > 131 && x < 156;
function* roofer(G) {
  let react = -1, was = 'home', hold = 0, d = 1;
  for (let t = 0; t < 60 * 400; t++) {
    const p = G.p, s = G.s, on = p.ground ? p.on : null; if (G.keep.eggs.includes('roofer') && p.x < 120) return;
    if (p.freeze > 0) { yield K(); react = -1; continue; }
    if (on && !on.tile && s.st === 'home') { // on a chimney: to its edge, stand, throw
      const w = way(on); if (on.x1 < 125 && on.y1 > 77) { yield side(-1); continue; }
      if (!w || on.chimney) { // the climb at the right end, no tiles
        const to = !w ? [197.4, 200, 68.1] : on.y1 < 69 ? [193.6, 195.8, 70.1] : [189.5, 192.4, 72]; yield* up(G, { x0: to[0], x1: to[1], y: to[2] }, { near: 2, fell: true }); continue; }
      d = w; const edge = d > 0 ? on.x1 - .55 : on.x0 + .55; if (Math.abs(p.x - edge) > .2) { yield side(p.x < edge ? 1 : -1); continue; }
      if (p.f !== d) { yield side(d); continue; } if (Math.abs(p.vx) > .3) { yield K(); continue; }
      for (let i = 20 + late(); i > 0; i--) yield K(); const u = d < 0 || high(on.x1); yield K({ u }); yield K({ u, throw: true }); react = -1; was = 'fly'; for (let i = late(); i > 0; i--) yield K(); continue;
    }
    if (s.st === 'home' && was !== 'home') react = late() + 2; was = s.st;
    let thr = false, u = false; if (s.st === 'home') { if (react-- <= 0 && !p.tHeld) { thr = true; u = d < 0 || high(p.x); } }
    // Jump gaps, steps, and his own head.
    if (p.ground) { hold = 0; const lead = .15 + rand() * .3, gap = floorAt(G, p.x + d * lead, p.y) < p.y - .5, step = G.solids.some(o => !o.off && o.y1 > p.y + .3 && o.y1 < p.y + 2.4 && (d > 0 ? o.x0 > p.x && o.x0 < p.x + 1.7 : o.x1 < p.x && o.x1 > p.x - 1.7)); if (gap || step) hold = 40; }
    yield side(d, { jump: hold-- > 0 && (p.ground ? !p.jHeld : true), throw: thr, u });
  } return `not done, at ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)}`;
}

const keep = o => ({ ...newKeep(), ...o }), got = (G, id) => G.keep.eggs.includes(id);
// Up in the basket from the roof the board leads to (N1).
function* aloft(G) {
  let r = yield* walk(G, 158); if (r) return r; yield* think();
  return yield* until(() => G.p.y > 55, K(), 200);
}
// Holds down on the chimney he stands on until the basket has let him down.
function* down(G) {
  yield* until(() => G.p.ground && Math.abs(G.p.vx) < .05 && G.s.st === 'home', K(), 200); yield* think();
  return yield* until(() => G.p.y < 5, K({ d: true }), 200);
}
export const WAYS = {
  // From the tower's foot: two low throws at the door, in with it, to the file and out again.
  office: { start: chain => begin(323, 3, 5, keep({ chain })), *go(G) {
    for (let n = 0; n < 8 && G.p.y < 40; n++) { yield* walk(G, 325); yield* toss(G, 1, { d: true }); if (yield* until(() => G.half?.turn, K(), 60)) continue; yield* think(); yield* until(() => G.p.y > 40 || !G.half?.turn, side(1), 200); }
    if (G.p.y < 40) return 'not in'; yield* wait(30); let r = yield* walk(G, 571.3); if (r) return r; if (!got(G, 'office')) return 'nothing read';
    r = yield* walk(G, 561); if (r) return r; r = yield* until(() => G.p.y < 5, side(-1), 200); if (r) return r;
    return G.keep.coins.filter(c => !G.was.includes(c)).length >= 10 ? undefined : `only ${G.keep.coins.length} coins`;
  } },
  // From the upper lift: a low blow in the air against the boards, then in.
  cabin: { start: chain => begin(218, 3, 3, keep({ chain, perks: ['boot'], given: ['shoe'], eggs: ['toll'] })), *go(G) {
    const l = G.lifts[1], c = G.solids.find(s => s.egg === 'boards');
    for (let n = 0; n < 14 && !got(G, 'boards'); n++) {
      if (!c.off) { yield* until(() => l.y1 > 2.95 && G.p.on === l, () => side(Math.abs(216.9 - G.p.x) < .15 ? 0 : 216.9 - G.p.x), 700); yield* face(G, -1); if (l.y1 < 2.9) continue; yield* think(); yield K({ jump: true }); for (let i = 0; i < 9 + late() / 4; i++) yield K({ jump: true }); yield K({ jump: true, d: true, throw: true }); yield* until(() => G.s.st === 'home', K(), 300); continue; }
      yield* until(() => l.y1 > 2.95 && G.p.on === l, () => side(Math.abs(217 - G.p.x) < .15 ? 0 : 217 - G.p.x), 700); yield* think(); if (l.y1 < 2.9) continue; yield* until(() => got(G, 'boards') || G.p.vy < 0 && G.p.y < 2.9, side(-1, { jump: true }), 90); }
    if (!got(G, 'boards')) return 'not in'; if (G.p.armour !== 2) return 'no gold';
    const r = yield* walk(G, 212.9, { tol: .3 }); if (r) return r;
    return G.keep.coins.filter(c => !G.was.includes(c)).length >= 5 ? undefined : `only ${G.keep.coins.length} coins`;
  } },
  // Up in the basket, all the way over the tiles to the wage, and down again from the last chimney.
  roofs: { start: chain => begin(150, 1.2, 2, keep({ chain, eggs: ['board'] })), *go(G) {
    let r = yield* aloft(G); if (r) return r; r = yield* roofer(G); if (r) return r;
    if (!got(G, 'roofer')) return 'no egg'; if (G.p.armour !== 2) return 'no wage';
    return yield* down(G);
  } },
  // Up, and let down again at once from the first chimney.
  basket: { start: chain => begin(150, 1.2, 2, keep({ chain, eggs: ['board'] })), *go(G) {
    let r = yield* aloft(G); if (r) return r; r = yield* walk(G, 107.5, { tol: .5 }); if (r) return r; r = yield* down(G); if (r) return r;
    yield* wait(90); return G.p.y < 5 && !G.p.dead ? undefined : 'up again';
  } },
};

export function solve(id, chain, ticks, runs) {
  const w = WAYS[id]; let ok = 0, falls = 0; const why = {}, times = [];
  hand.late = ticks;
  for (let i = 1; i <= runs; i++) {
    seed(i); const G = w.start(chain); G.was = [...G.keep.coins];
    const r = drive(G, w.go(G), id === 'roofs' ? 300 : 90, G => { for (const e of G.ev) if (e.type === 'shroud') falls = Math.max(falls, e.n); });
    if (r.ok) { ok++; times.push(r.n / 60); } else why[r.why] = (why[r.why] || 0) + 1;
  }
  times.sort((a, b) => a - b);
  return { ok, why, falls, median: times[times.length >> 1], max: times.at(-1) };
}

// Who does not use his head: runs with it on, hops with it on, or throws once from each chimney and never again.
export const NAIVE = {
  'runs with his head on': () => side(1), 'hops with his head on': G => side(1, { jump: G.p.ground ? !G.p.jHeld : G.p.vy > 0 }),
  'throws all the time': G => side(1, { throw: !G.p.tHeld, jump: G.p.ground ? !G.p.jHeld : G.p.vy > 0 }), 'throws all the time, aiming up': G => side(1, { u: true, throw: !G.p.tHeld, jump: G.p.ground ? !G.p.jHeld : G.p.vy > 0 }),
};
// The rightmost chimney he stands on in 120 s.
export function naive(name, chain = false) {
  const G = begin(106.5, 60, 2, keep({ chain })); let far = 0, falls = 0;
  drive(G, (function* () { for (;;) yield NAIVE[name](G); })(), 120, G => { if (G.p.ground && G.p.on && !G.p.on.tile) far = Math.max(far, G.p.x); falls = Math.max(falls, G.half?.roof?.falls ?? 0); });
  return { far, falls };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const runs = +(process.argv[2] || 20), only = process.argv[3];
  for (const id in WAYS) if (!only || only === id) for (const chain of [false, true]) {
    const cells = [0, 24, 40].map(t => { const r = solve(id, chain, t, runs); return `${t}: ${r.ok}/${runs} median ${r.median?.toFixed(0)} s, max ${r.max?.toFixed(0)} s${id === 'roofs' ? `, falls <= ${r.falls}` : ''}${r.ok < runs ? ' ' + JSON.stringify(r.why).slice(0, 300) : ''}`; });
    console.log(id.padEnd(7), chain ? 'chain   ' : 'no chain', cells.join(' | '));
  }
  if (!only || only === 'naive') for (const chain of [false, true]) for (const name in NAIVE) { const r = naive(name, chain); console.log('naive', chain ? 'chain   ' : 'no chain', name.padEnd(32), 'gets to the chimney at', r.far.toFixed(0), 'in 120 s, falls', r.falls); }
}
