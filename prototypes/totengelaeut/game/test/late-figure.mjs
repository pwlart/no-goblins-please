// The stone figure and the last window, played by a hand that is up to 0, 24 and 40 ticks late, the foes in place, with and
// without the chain in the keep. node test/late-figure.mjs [runs]
import { pathToFileURL } from 'node:url';
import { create, step } from '../src/sim/sim.js';
import { newKeep } from '../src/sim/keep.js';
import { cloakOn } from '../src/sim/figure.js';

const sgn = v => (v < 0 ? -1 : 1), K = o => ({ l: false, r: false, u: false, d: false, jump: false, throw: false, ...o }), side = (d, o) => K({ l: d < 0, r: d > 0, ...o });
// One run's own dice and how late its hand is.
function hand(late, i) {
  let a = i * 7919 + 1;
  const rand = () => { a = Math.imul(a ^ a >>> 15, 1 | a) + 0x6D2B79F5 | 0; return ((a ^ a >>> 14) >>> 0) / 4294967296; };
  return { rand, late: () => Math.round(rand() * late) };
}
function put(G, x, y) { Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, build: 0, freeze: 0, ground: true, on: null, dead: 0, f: 1 }); Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0 }); return G; }

function* wait(n) { for (let i = 0; i < n; i++) yield K(); }
function* until(f, k = K(), max = 900) { for (let i = 0; !f(); i++) { if (i > max) return 'waited in vain ' + String(f).slice(0, 60); yield typeof k === 'function' ? k(i) : k; } }
function* think(h) { yield* wait(h.late()); }
const go = (G, x) => side(Math.abs(x - G.p.x) < .2 ? 0 : sgn(x - G.p.x));
function* toss(G, h, f, k = {}) {
  yield* until(() => G.s.st === 'home', K(), 400);
  while (G.p.f !== f) yield side(f);
  yield* until(() => Math.abs(G.p.vx) < .05, K(), 60); yield* think(h); yield K(k); yield K({ ...k, throw: true }); yield K();
}
// Walks towards x until f says so. A walker who is close to a foe in front of him throws at it, as anybody does.
function* stroll(G, h, x, f) {
  for (let t = 0; t < 1500 && !f(); t++) {
    const d = sgn(x - G.p.x), foe = G.en.find(e => e.live && e.k !== 'rock' && (e.x - G.p.x) * d > 0 && Math.abs(e.x - G.p.x) < 3.2 && e.y < G.p.y + 2.5 && e.y > G.p.y - 1);
    if (foe && G.s.st === 'home') { yield* toss(G, h, d); yield* until(() => G.s.st === 'home', K(), 300); continue; }
    yield Math.abs(x - G.p.x) < .2 ? K() : side(d);
  }
  return f() ? undefined : `never on the way to ${x}, at ${G.p.x.toFixed(1)}`;
}

const worn = G => G.half?.cloak?.st === 'taken';
export const WAYS = {
  // Three rides: stand, be taken along, walk on, stand again.
  ticket: { start: keep => put(create({ check: 3, keep }), 184, -6), *go(G, h) {
    for (let n = 0; n < 3; n++) {
      yield* think(h); let r = yield* until(() => G.phase === 'ferry', K(), 900); if (r) return r;
      yield* until(() => G.phase === 'play' && G.p.ground); yield* think(h); r = yield* until(() => Math.abs(G.p.x - 183 - n) < .25, () => go(G, 183 + n), 600); if (r) return r;
    }
    return G.keep.eggs.includes('ticket') && G.keep.eggs.includes('rowed2') ? undefined : 'no ticket';
  } },
  // He throws at it and picks his cloak up.
  throwing: { start: keep => put(create({ check: 3, keep }), 169, -6), *go(G, h) {
    let r = yield* stroll(G, h, 180, () => worn(G)); if (r) return r;
    yield* think(h); yield* wait(30);
    for (let n = 0; n < 4 && worn(G); n++) { yield* toss(G, h, G.p.f); yield* until(() => !worn(G) || G.s.st === 'home', K(), 300); }
    if (worn(G) || cloakOn(G)) return 'it keeps the cloak';
    r = yield* until(() => G.half?.cloak?.st === 'slipped', K(), 60); if (r) return r;
    yield* think(h); const x = G.half.cloak.cx;
    r = yield* stroll(G, h, x, () => cloakOn(G)); if (r) return r;
    return cloakOn(G) && G.half.cloak.st === 'back' ? undefined : 'no cloak';
  } },
  // He walks back off the frieze and gets it thrown after him.
  walking: { start: keep => put(create({ check: 3, keep }), 169, -6), *go(G, h) {
    let r = yield* stroll(G, h, 180, () => worn(G)); if (r) return r;
    yield* think(h); r = yield* stroll(G, h, 168.5, () => G.half?.cloak?.st === 'back'); if (r) return r;
    return cloakOn(G) ? undefined : 'no cloak';
  } },
  // The last window: ride up, keep still, throw up past it. Falling stones he steps aside from.
  blinds: { start: keep => put(create({ check: 5, keep }), 318.5, 8.4), *go(G, h) {
    const l = G.lifts.find(l => l.ride);
    const r = yield* until(() => G.p.on === l, () => side(G.p.x < 324.5 ? 1 : 0, { jump: G.p.x > 320 && G.p.x < 322.5 }), 300); if (r) return r;
    yield* until(() => l.y1 > 14.2, () => { const q = G.en.find(e => e.k === 'rock' && e.live), x = q && Math.abs(q.x - 325) < 1.6 ? (q.x > 325 ? 323 : 327) : 325; return go(G, x); }, 400);
    for (let n = 0; n < 4 && !G.keep.eggs.includes('blinds'); n++) { yield* toss(G, h, 1, { u: true }); yield* until(() => G.s.st === 'home', K(), 200); }
    return G.keep.eggs.includes('blinds') ? undefined : 'nobody looks';
  } },
};

// One run: its own dice, so that the foes stand differently (it waits up to 3 s before it begins).
export function trial(name, late, i, chain, watch) {
  const w = WAYS[name], h = hand(late, i), G = w.start({ ...newKeep(), chain }), idle = Math.round(h.rand() * 180);
  const gen = (function* () { if (name !== 'blinds') yield* wait(idle); else yield* wait(idle >> 2); return yield* w.go(G, h); })();
  for (let n = 0; n < 60 * 90; n++) {
    const r = gen.next(); if (r.done) return { ok: !r.value, why: r.value, secs: n / 60 };
    step(G, r.value); watch?.(G);
    if (G.p.dead) return { ok: false, why: `died at ${G.p.x.toFixed(1)}`, secs: n / 60 };
  }
  return { ok: false, why: `too long, at ${G.p.x.toFixed(1)}`, secs: 90 };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const N = +(process.argv[2] || 20); let bad = 0;
  for (const name in WAYS) for (const chain of [false, true]) {
    const line = [];
    for (const late of [0, 24, 40]) {
      let ok = 0; const why = {}, ts = [];
      for (let i = 1; i <= N; i++) { const r = trial(name, late, i, chain); if (r.ok) { ok++; ts.push(r.secs); } else why[r.why] = (why[r.why] || 0) + 1; }
      bad += N - ok; ts.sort((a, b) => a - b); line.push(`${late}: ${ok}/${N} ${ts.length ? ts[ts.length >> 1].toFixed(0) + ' s' : ''}${ok < N ? ' ' + JSON.stringify(why).slice(0, 200) : ''}`);
    }
    console.log(name.padEnd(9), chain ? 'chain' : 'bare ', line.join('  '));
  }
  process.exitCode = bad ? 1 : 0;
}
