import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/sim/levels/index.js';
import { create as make, step, standing, DT } from '../src/sim/sim.js';
import { grip } from '../src/sim/grip.js';
import { newKeep, pack, unpack, stamp } from '../src/sim/keep.js';
import { CHAIN, letGo } from '../src/sim/chain.js';
import { setGod, startAt } from '../src/sim/spot.js';

// The rules of way 1, throw held while the chain is to stay: every game here is flown with that grip.
const create = o => make({ grip: grip(1), ...o });
const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const box = (x0, x1, y0, y1, kind = 'stone') => ({ x0, x1, y0, y1, kind });
// A pit 8 wide, the ring 5 above its middle, a ceiling .8 above the ring: the one of the vault.
const PIT = { id: 'pit', SOLIDS: [box(-30, -4, -12, 0), box(4, 30, -12, 0), box(-8, 8, 5.8, 8, 'ceil')], SPIKES: [{ x0: -4, x1: 4, y: -5 }], RINGS: [{ id: 'p', x: 0, y: 5 }], CHECK: [{ x: -10, y: 0 }] };
const FLAT = { id: 'flat', SOLIDS: [box(-30, 30, -2, 0)], RINGS: [{ id: 'a', x: 0, y: 5 }], CHECK: [{ x: -10, y: 0 }] };
function at(area, x, y = 0, { chain = true, f = 1 } = {}) {
  const G = create({ area, keep: { ...newKeep(), chain } });
  G.en = []; Object.assign(G.p, { x, y, base: y, build: 0, inv: 0, f }); Object.assign(G.s, { x, y: y + 1.3 });
  return G;
}
const tick = (G, inp = {}) => step(G, { ...KEYS, ...inp });
function run(G, n, inp = {}, each) { const seen = []; for (let i = 0; i < n; i++) { tick(G, typeof inp === 'function' ? inp(i) : inp); seen.push(...G.ev.map(e => ({ ...e }))); each?.(i); } return seen; }
function bite(G, inp = { u: true }) { for (let i = 1; i <= 60; i++) { tick(G, { throw: true, ...inp }); if (G.s.st === 'bite') return i; } return assert.fail('no bite'); }
// Hanging at rest, len below the ring r.
function hung(area, len, r = 0) {
  const G = at(area, 0), ring = G.L.RINGS[r];
  Object.assign(G.p, { x: ring.x, y: ring.y - len - 1.3, ground: false, coyote: 0, hang: true, tHeld: true });
  Object.assign(G.s, { st: 'bite', ring, x: ring.x, y: ring.y, len, held: true, fresh: true, free: false, rise: 0, top: 0 });
  return G;
}
const DEEP = .02;
const inside = (G, b) => G.solids.find(s => !s.off && !['ledge', 'crumble', 'skull'].includes(s.kind) && b.x + b.w > s.x0 + DEEP && b.x - b.w < s.x1 - DEEP && b.y + b.h > s.y0 + DEEP && b.y < s.y1 - DEEP);
function sound(G, where) {
  const { p, s } = G;
  assert.ok([p.x, p.y, p.vx, p.vy, s.x, s.y].every(Number.isFinite), `${where}: not a number`);
  if (p.dead) return;
  const hit = inside(G, p); assert.ok(!hit, `${where}: hero at ${p.x.toFixed(3)},${p.y.toFixed(3)} in ${hit?.kind} ${hit?.x0}..${hit?.x1}, ${hit?.y0}..${hit?.y1}`);
  if (s.st !== 'bite') { assert.ok(!p.hang && !p.onSkull, `${where}: hangs on nothing`); return; }
  assert.ok(!inside(G, { x: s.x, y: s.y - s.r, w: s.r, h: 2 * s.r }), `${where}: skull in a solid`);
  assert.ok(s.len >= CHAIN.min && s.len <= CHAIN.max, `${where}: len ${s.len}`);
}
// No tick moves him further than the fastest swing does, and never through fixed masonry. Only a lift or a gate that comes into
// him may shove him further: 1.5 of walking, or 2 aside.
function went(G, was, where) {
  const { p } = G, dx = p.x - was.x, dy = p.y - was.y, d = Math.hypot(dx, dy); if (p.dead || was.dead) return;
  const shoved = [...G.lifts, ...G.shutters].some(s => !s.off && was.x + .3 > s.x0 - .5 && was.x - .3 < s.x1 + .5 && was.y + 1.5 > s.y0 - .5 && was.y < s.y1 + .5);
  assert.ok(d <= .5 || (shoved && (Math.abs(dx) + Math.abs(dy) <= 1.55 || (Math.abs(dy) < .5 && Math.abs(dx) <= 2.1))), `${where}: moved ${d.toFixed(2)} in one tick, ${was.x.toFixed(2)},${was.y.toFixed(2)} to ${p.x.toFixed(2)},${p.y.toFixed(2)}`);
  const wall = (x, y) => G.L.SOLIDS.find(s => { const e = Math.min(.16, (s.x1 - s.x0) / 4, (s.y1 - s.y0) / 4); return s.kind !== 'ledge' && x + .3 > s.x0 + e && x - .3 < s.x1 - e && y + 1.5 > s.y0 + e && y < s.y1 - e; });
  if (d <= .3) return;
  if (!shoved) { for (let i = 1; i < 10; i++) { const s = wall(was.x + dx * i / 10, was.y + dy * i / 10); assert.ok(!s, `${where}: went through ${s?.x0}..${s?.x1}, ${s?.y0}..${s?.y1}`); } return; }
  // A shove may go round a corner: a flood in steps of .05 past the fixed masonry must reach the place within 2.2 of walking.
  const seen = new Set(['0,0']), todo = [[0, 0, 0]]; let there = false;
  for (const [a, b, n] of todo) {
    if (Math.abs(a * .05 - dx) < .051 && Math.abs(b * .05 - dy) < .051) { there = true; break; }
    if (n < 44) for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = `${a + u},${b + v}`; if (!seen.has(k) && !wall(was.x + (a + u) * .05, was.y + (b + v) * .05)) { seen.add(k); todo.push([a + u, b + v, n + 1]); } }
  }
  assert.ok(there, `${where}: shoved through masonry, ${was.x.toFixed(2)},${was.y.toFixed(2)} to ${p.x.toFixed(2)},${p.y.toFixed(2)}`);
}
// The way he swings; from rest to the right.
const swing = G => G.p.vx < -.1 ? { l: true } : { r: true };
// Where he comes down if he lets go (or leaps) now and steers to the right.
function lands(G, area, jump) {
  const H = at(area, 0); Object.assign(H.p, structuredClone(G.p)); Object.assign(H.s, structuredClone(G.s)); H.t = G.t;
  for (let i = 0; i < 150; i++) { tick(H, { r: true, jump }); if (H.p.dead) return null; if (H.p.ground) return H.p.x; }
  return null;
}
function windows(good) { const out = []; let n = 0; for (const g of [...good, false]) { if (g) n++; else if (n) { out.push(n); n = 0; } } return out; }

test('without the chain a ring changes nothing, state for state', () => {
  const { RINGS, ...bare } = LEVELS.test, script = i => ({ r: i % 200 < 130, l: i % 200 > 170, u: i % 90 < 70, jump: i % 110 < 25, throw: i % 90 < 80 });
  const A = create({ area: LEVELS.test }), B = create({ area: { ...bare } });
  for (let i = 0; i < 1500; i++) { tick(A, script(i)); tick(B, script(i)); assert.equal(JSON.stringify(A), JSON.stringify(B), `tick ${i}`); }
});

test('a press shorter than the flight is the throw of old, tick for tick', () => {
  for (const hold of [1, 5, 20, 34]) {
    const A = at(FLAT, -5), B = at(FLAT, -5, 0, { chain: false });
    for (let i = 0; i < 240; i++) {
      const inp = { u: i < 60, r: i > 100, throw: i < hold };
      tick(A, inp); tick(B, inp);
      assert.deepEqual([A.p.x, A.p.y, A.p.vx, A.p.vy, A.s.x, A.s.y, A.s.st], [B.p.x, B.p.y, B.p.vx, B.p.vy, B.s.x, B.s.y, B.s.st], `held ${hold}, tick ${i}`);
    }
  }
});

test('a throw pressed again in flight does not bite', () => {
  const G = at(FLAT, -5);
  run(G, 60, i => ({ u: true, throw: i !== 20 }), () => assert.notEqual(G.s.st, 'bite'));
});

test('a held upward throw bites a ring 5 above the floor and 5 beside within a second', () => {
  const G = at(FLAT, -5), n = bite(G);
  assert.ok(n * DT < 1, `${n} ticks`);
  assert.deepEqual([G.s.x, G.s.y, G.s.ring.id], [0, 5, 'a']);
  assert.ok(Math.abs(G.s.len - Math.hypot(5, 3.7)) < .01);
  assert.deepEqual(G.ev.filter(e => e.type === 'bite').map(e => e.id), ['a']);
  // Out of the chain's reach it does not.
  const far = at({ ...FLAT, RINGS: [{ id: 'a', x: 7.6, y: 1.6 }] }, 0);
  run(far, 60, i => ({ throw: true, l: i > 0 }), () => assert.notEqual(far.s.st, 'bite'));
});

test('up pulls his feet off the floor, but only when pressed after the bite', () => {
  const G = at(FLAT, -5); bite(G);
  run(G, 60, { throw: true, u: true });
  assert.ok(G.p.ground && G.p.x === -5, 'Up is still held from the throw');
  tick(G, { throw: true });
  run(G, 120, { throw: true, u: true }, () => sound(G, 'climbing'));
  assert.ok(G.p.y > 1, `feet at ${G.p.y}`);
});

test('the chain stays between 1 and 8 long', () => {
  const deep = { ...FLAT, SOLIDS: [box(-30, 30, -20, -18)] }, G = hung(deep, 4);
  run(G, 200, { throw: true, d: true }, () => sound(G, 'down'));
  assert.ok(Math.abs(G.s.len - 8) < 1e-9 && Math.abs(5 - G.p.y - 1.3 - 8) < .05, `${G.s.len}, feet ${G.p.y}`);
  const low = { ...deep, SOLIDS: [...deep.SOLIDS, box(-2, 2, 5.8, 6, 'ceil')] }, H = hung(low, 4);
  run(H, 200, { throw: true, u: true }, () => sound(H, 'up'));
  assert.equal(H.s.len, 1);
  assert.ok(H.p.hang && !H.p.onSkull, 'no room to stand');
});

test('hanging, only the pump moves him and an idle swing dies down', () => {
  const G = hung({ ...FLAT, SOLIDS: [box(-30, 30, -20, -18)] }, 4); tick(G, { throw: true });
  run(G, 1, { throw: true, r: true });
  assert.ok(G.p.vx > 0 && G.p.vx < CHAIN.pump * DT * 1.01, `${G.p.vx}`);
  for (let i = 0; i < 240; i++) tick(G, { throw: true, ...swing(G) });
  const fast = () => { let v = 0; run(G, 130, { throw: true }, () => { v = Math.max(v, Math.hypot(G.p.vx, G.p.vy)); }); return v; };
  const a = fast(); run(G, 240, { throw: true }); const b = fast();
  assert.ok(a > 8 && b < a * .3, `${a} then ${b}`);
});

test('the pump never carries him over the top', () => {
  for (const len of [1, 2, 4, 6]) {
    const G = hung({ ...FLAT, SOLIDS: [box(-30, 30, -20, -18)] }, len); let top = -99;
    for (let i = 0; i < 1200; i++) { tick(G, { throw: true, ...swing(G) }); top = Math.max(top, G.p.y + 1.3 - 5); }
    assert.ok(top > -.35 * len && top < .4, `len ${len}: neck ${top} above the ring`);
  }
});

test('swinging crosses the pit within 6 s, and letting go is not a matter of frames', () => {
  for (const len of [2, 3, 4, 5]) for (const late of [0, 12]) {
    const G = hung(PIT, len), past = [], good = { let: [], leap: [] };
    for (let i = 0; i < 300; i++) { past.push(swing(G)); tick(G, { throw: true, ...past[Math.max(0, i - late)] }); sound(G, `len ${len}`); for (const k of ['let', 'leap']) good[k].push(lands(G, PIT, k === 'leap') > 3.6); }
    for (const [k, g] of Object.entries(good)) {
      assert.ok(g.includes(true), `len ${len}, ${late} late, ${k}: never`);
      assert.ok(windows(g)[0] >= 12, `len ${len}, ${late} late, ${k}: ${windows(g)}`);
    }
  }
});

test('from the edge: bite, run off, climb and swing across', () => {
  const G = at(PIT, -4.6); bite(G); tick(G, { throw: true });
  let n = 0; for (; n < 360 && !(G.p.x > 1.5 && G.p.vx > 4 && G.p.vy > 2); n++) { tick(G, { throw: true, u: G.s.len > 3, ...swing(G) }); sound(G, `tick ${n}`); }
  run(G, 80, { r: true });
  assert.ok(n * DT < 6 && !G.deaths && G.p.ground && G.p.x > 4, `${n} ticks, ${G.p.x},${G.p.y}`);
});

test('without the chain, or with Up alone, the pit is not crossed', () => {
  for (let x = -9; x < -3.7; x += .3) for (const run0 of [6, 14, 30]) for (const hold of [15, 40]) {
    const G = at(PIT, x, 0, { chain: false });
    run(G, 160, i => ({ r: true, u: true, throw: i < 90, jump: i >= run0 && i < run0 + hold }));
    assert.ok(G.p.dead || G.p.x < 0 || G.deaths, `jumped it from ${x}`);
  }
  for (let x = -6.2; x < -3.8; x += .2) {
    const G = at(PIT, x); bite(G); tick(G, { throw: true });
    for (let i = 0; i < 300; i++) {
      tick(G, { throw: true, u: true }); if (G.p.ground) continue;
      for (const jump of [false, true]) {
        const H = at(PIT, 0); Object.assign(H.p, structuredClone(G.p)); Object.assign(H.s, structuredClone(G.s));
        run(H, 90, { jump }); assert.ok(!(H.p.ground && H.p.x > 3 && !H.deaths), `from ${x}, off at ${i}`);
      }
    }
  }
});

test('Up at the shortest chain puts him on his skull; from there he walks, jumps and hangs again', () => {
  const area = { ...FLAT, SOLIDS: [...FLAT.SOLIDS, box(1.4, 4, 7, 7.3, 'ledge')] };
  const up = () => { const G = hung(area, 2), ev = []; for (let i = 0; i < 90 && !G.p.onSkull; i++) { tick(G, { throw: true, u: true }); sound(G, 'mounting'); ev.push(...G.ev.map(e => e.type)); } assert.ok(G.p.onSkull && G.p.ground && !G.p.hang && ev.includes('stand')); assert.ok(Math.abs(G.p.y - 5.28) < 1e-9 && G.p.x === 0); return G; };
  let G = up(); run(G, 30, { throw: true }); assert.ok(G.p.onSkull, 'stays');
  assert.equal(standing(G), null, 'no safe ground for the god mode');
  // .35 to each side
  for (const k of ['l', 'r']) { G = up(); let far = 0; for (let i = 0; i < 20; i++) { tick(G, { throw: true, [k]: true }); if (G.p.onSkull) far = Math.abs(G.p.x); } assert.ok(far > .2 && far <= .35 && !G.p.onSkull, `${k}: ${far}`); assert.equal(G.s.st, 'bite'); }
  // A jump reaches a floor 2.3 above the ring... and one straight up comes down on the skull again.
  G = up(); run(G, 60, i => ({ throw: true, jump: i < 30, r: i > 12 && i < 36 })); assert.ok(G.p.ground && !G.p.onSkull && Math.abs(G.p.y - 7.3) < 1e-9, `${G.p.x},${G.p.y}`);
  G = up(); run(G, 60, i => ({ throw: true, jump: i < 30 })); assert.ok(G.p.onSkull);
  // Down hangs him below it.
  G = up(); run(G, 4, { throw: true, d: true }); run(G, 90, { throw: true }, () => sound(G, 'down again')); assert.ok(G.p.hang && G.p.y + 1.3 < 5 - 1 && G.s.st === 'bite', `${G.p.y}`);
  // Off the side he falls until the chain catches him.
  G = up(); run(G, 20, { throw: true, l: true }); run(G, 90, { throw: true }, () => sound(G, 'off the side')); assert.ok(G.p.hang && G.s.st === 'bite');
  // Letting go there: he simply falls.
  G = up(); run(G, 1); assert.ok(!G.p.onSkull && G.s.st === 'back');
});

test('the jump from the skull onto a floor 2.3 above the ring and 1.5 beside it leaves 12 ticks to steer', () => {
  for (const edge of [box(1.5, 15, 7, 7.3, 'ledge'), box(1.5, 15, 0, 7.3)]) {
    const good = [];
    for (let late = 0; late < 30; late++) {
      const G = hung({ ...FLAT, SOLIDS: [...FLAT.SOLIDS, edge] }, 2); for (let i = 0; i < 90 && !G.p.onSkull; i++) tick(G, { throw: true, u: true });
      run(G, 10, { throw: true }); run(G, 60, i => ({ throw: true, jump: i < 35, r: i >= late })); good.push(G.p.ground && Math.abs(G.p.y - 7.3) < 1e-9);
    }
    assert.ok(good[0] && windows(good)[0] >= 12, `${edge.kind}: ${windows(good)}`);
  }
});

test('there is no standing where the room above the skull is lower than he is', () => {
  for (const [gap, ok] of [[1.4, false], [1.6, true]]) {
    const G = hung({ ...FLAT, SOLIDS: [...FLAT.SOLIDS, box(-3, 3, 5.28 + gap, 9, 'ceil')] }, 1.5); let stood = false;
    run(G, 90, { throw: true, u: true }, () => { stood ||= G.p.onSkull; sound(G, `gap ${gap}`); });
    assert.equal(stood, ok, `gap ${gap}`);
  }
});

test('released at any moment of the swing, the skull is home within 1.5 s and his speed is his own', () => {
  const area = { ...FLAT, SOLIDS: [box(-40, 40, -9, -7)] };
  for (let n = 1; n < 260; n += 7) {
    const G = hung(area, 4); run(G, n, () => ({ throw: true, ...swing(G) }));
    const { vx, vy } = G.p; tick(G);
    assert.ok(Math.abs(G.p.vx - vx) < .3 && Math.abs(G.p.vy - vy) < 1, `tick ${n}: ${vx},${vy} became ${G.p.vx},${G.p.vy}`);
    let t = 0; while (G.s.st !== 'home' && t < 200) { tick(G); t++; }
    assert.ok(t * DT <= 1.5 && !G.p.hang, `let go at ${n}: ${t} ticks`);
  }
});

test('a leap keeps the swing, adds a kick, and still counts just after letting go', () => {
  const area = { ...FLAT, SOLIDS: [box(-40, 40, -9, -7)] };
  for (const slip of [0, 5, 20]) {
    const G = hung(area, 3); while (!(G.p.vx > 6 && G.p.vy > 1)) tick(G, { throw: true, ...swing(G) });
    run(G, slip); const { vx, vy } = G.p; tick(G, { jump: true });
    if (slip === 20) { assert.ok(!G.ev.some(e => e.type === 'leap')); continue; }
    assert.ok(G.ev.some(e => e.type === 'leap') && G.s.st === 'back' && !G.p.hang);
    assert.ok(Math.abs(G.p.vx - vx) < .3 && G.p.vy > Math.max(vy, 0) + 13.6 * CHAIN.leap - 1.5, `${vx},${vy} became ${G.p.vx},${G.p.vy}`);
    // Not cut short by a short press.
    const v = G.p.vy; tick(G); assert.ok(G.p.vy > v - .7);
    // One leap for one chain.
    run(G, 2); tick(G, { jump: true }); assert.ok(!G.ev.some(e => ['leap', 'jump'].includes(e.type)));
  }
});

test('the chain holds as long as throw is held, far beyond the 3 s of a throw', () => {
  const G = hung(PIT, 3); run(G, 600, { throw: true });
  assert.ok(G.s.st === 'bite' && G.p.hang);
});

test('lost focus: with every input gone he lets go and the skull comes home', () => {
  for (const top of [false, true]) {
    const G = hung({ ...FLAT }, 2); run(G, top ? 90 : 20, { throw: true, u: top, r: !top });
    assert.equal(G.p.onSkull, top);
    tick(G, KEYS); assert.deepEqual([G.p.hang, G.p.onSkull, G.s.st], [false, false, 'back']);
    run(G, 90, KEYS); assert.deepEqual([G.s.st, G.p.ground], ['home', true]);
  }
});

test('a swing into a wall ends there without sinking in or sticking', () => {
  for (const len of [1.5, 3, 5]) for (const gap of [.6, 1.5, 3]) {
    const G = hung({ ...FLAT, SOLIDS: [box(-30, 30, -20, -18), box(gap, gap + 1, -18, 9)] }, len); let hit = 0, back = 0;
    for (let i = 0; i < 600; i++) { tick(G, { throw: true, ...swing(G) }); sound(G, `len ${len}, wall ${gap}, tick ${i}`); if (G.p.x > gap - .31) hit = i; else if (hit && G.p.x < gap - .5) back = i; }
    if (gap < len) assert.ok(hit && back, `len ${len}, wall ${gap}: hit ${hit}, back ${back}`);
    run(G, 500, { throw: true }); assert.ok(Math.abs(G.p.x) < .2, `comes to rest at ${G.p.x}`);
  }
});

test('a swing into a ceiling and up through a corner ends there without sinking in', () => {
  // A roof beside the ring, lower than it, and a block between him and the ring.
  const roof = { ...FLAT, SOLIDS: [box(-30, 30, -20, -18), box(1, 6, 4.2, 9), box(-6, -1.2, 3, 3.6)] };
  for (const len of [2, 3, 4.5, 6]) for (const up of [false, true]) {
    const G = hung(roof, len); let touched = false;
    for (let i = 0; i < 900; i++) { tick(G, { throw: true, u: up && i > 200 && i % 90 < 30, d: up && i % 90 > 60, ...swing(G) }); sound(G, `len ${len}, tick ${i}`); touched ||= Math.abs(G.p.y + 1.5 - 4.2) < .01; }
    if (len > 2 && !up) assert.ok(touched, `len ${len}: never up there`);
  }
});

test('a gate that closes slowly pushes him down or aside, never into itself', () => {
  for (const phase of [0, .7, 1.4, 2.1, 3, 4]) for (const len of [1.2, 2.5, 3.6]) for (const x0 of [-.5, .4, 1.5, 2.5]) for (const u of [false, true]) {
    const G = hung({ ...FLAT, SHUTTERS: [{ x0, x1: x0 + 1, y0: 0, y1: 9, rest: 1, move: 2, phase }] }, len); let shut = 0;
    // The gate may already be where the test puts him.
    if (G.solids.at(-1).kind === 'shutter') G.t = 0;
    for (let i = 0; i < 500; i++) { tick(G, { throw: true, u: u && i > 30, ...swing(G) }); sound(G, `phase ${phase}, len ${len}, gate ${x0}, tick ${i}`); if (G.solids.at(-1).y0 < .01) shut++; }
    assert.ok(shut > 30, 'it did close');
  }
});

test('a gate closing over a hero who only stands there lets nobody inside', () => {
  for (const chain of [false, true]) for (const x of [-1.6, -.9, -.2, .2, .5]) {
    const G = at({ ...FLAT, SHUTTERS: [{ x0: -1, x1: 0, y0: 0, y1: 9, rest: 1, move: 2, phase: 3 }] }, x, 0, { chain });
    run(G, 400, {}, i => sound(G, `at ${x}, tick ${i}`));
    assert.ok(G.p.ground && G.p.y === 0 && !G.deaths, `${G.p.x},${G.p.y}`);
  }
});

test('a lift that rises under him lifts him, and the ceiling above still wins', () => {
  const lift = (x0, x1, low, high, more = []) => ({ ...FLAT, SOLIDS: [box(-30, 30, -20, -18), ...more], LIFTS: [{ x0, x1, low, high, phase: 0 }], LIFT: { rest: .5, move: 2 } });
  for (const len of [1.2, 2, 3, 4]) for (const [x0, x1] of [[-2, 2], [-.2, 2], [.2, 3], [-3, .1]]) for (const moving of [false, true]) {
    // Into the skull, past it, and up to a ceiling right above him.
    for (const [high, more] of [[2, []], [8, []], [4, [box(-5, 5, 5.5, 9, 'ceil')]], [5, [box(-5, 5, 5.8, 9, 'ceil')]]]) {
      const G = hung(lift(x0, x1, -4, high, more), len); let rode = false;
      for (let i = 0; i < 420; i++) { tick(G, { throw: true, ...(moving ? swing(G) : {}) }); sound(G, `len ${len}, lift ${x0}..${x1} to ${high}, tick ${i}`); rode ||= G.p.on === G.lifts[0]; }
      if (x0 === -2 && !moving && high > 5 - len - 1.3) assert.ok(rode, `len ${len} to ${high}: never on the lid`);
    }
  }
});

test('masonry that moves into the biting skull makes it let go', () => {
  const G = hung({ ...FLAT, SHUTTERS: [{ x0: -.5, x1: .5, y0: 4.5, y1: 9, rest: .5, move: 1, phase: 1.5 }] }, 3); G.t = 0;
  let freed = 0; run(G, 90, { throw: true }, i => { sound(G, `tick ${i}`); if (!freed && G.s.st !== 'bite') freed = i; });
  assert.ok(freed > 5, `${freed}`);
  // And a ring inside a shut gate cannot be bitten.
  const H = at({ ...FLAT, SOLIDS: [...FLAT.SOLIDS, box(.1, 1, 4, 6)] }, -5);
  run(H, 60, { throw: true, u: true }, () => assert.notEqual(H.s.st, 'bite'));
});

const fuzz = (area, seeds, n = 2400, climb = .35) => {
  let r = 0; const rand = () => { r = (r * 1664525 + 1013904223) >>> 0; return r / 4294967296; }, seen = {};
  for (const seed of seeds) {
    r = seed * 7919; const L = LEVELS[area] || area, G = create({ area: L, keep: { ...newKeep(), chain: true } }); let inp = {}, left = 0;
    for (let i = 0; i < n; i++) {
      if (G.p.dead || i % 800 === 0) {
        // Somewhere free near a ring, above no spikes.
        letGo(G, true); Object.assign(G.s, { st: 'home' }); Object.assign(G.p, { dead: 0, vx: 0, vy: 0, f: 1, build: 0, inv: 0, armour: 1, on: null });
        do { const g = L.RINGS[Math.floor(rand() * L.RINGS.length)]; G.p.x = g.x - 5 + rand() * 6; G.p.y = rand() < .7 ? 0 : g.y - 2 * rand(); } while (inside(G, G.p) || G.L.SPIKES.some(k => G.p.x > k.x0 - .3 && G.p.x < k.x1 + .3));
        inp = { u: true, throw: true }; left = 45;
      }
      if (left-- <= 0) { left = Math.floor(rand() * 40); const k = rand(); inp = { l: rand() < .4, r: rand() < .5, u: k < climb, d: k > .85, jump: rand() < .12, throw: rand() < .93 }; }
      const was = { x: G.p.x, y: G.p.y, dead: G.p.dead }; tick(G, inp); sound(G, `seed ${seed}, tick ${i}`); went(G, was, `seed ${seed}, tick ${i}`);
      for (const e of G.ev) seen[e.type] = (seen[e.type] || 0) + 1;
    }
  }
  return seen;
};
test('an hour of senseless input on the test level: never inside a solid', () => {
  const seen = fuzz('test', Array.from({ length: 90 }, (_, i) => i + 1));
  for (const k of ['bite', 'leap', 'stand', 'rattle']) assert.ok(seen[k] > 20, `${k}: ${seen[k]}`);
});

test('senseless input between a gate, a lift and low roofs: never inside a solid', () => {
  const nook = { id: 'nook', SOLIDS: [box(-30, 30, -4, 0), box(-6, -5, 0, 12), box(8, 9, 0, 12), box(1, 8, 6.4, 7, 'ceil'), box(-5, -3.4, 3, 3.6)], RINGS: [{ id: 'a', x: -1, y: 5 }, { id: 'b', x: 3.5, y: 4.6 }, { id: 'c', x: 6.5, y: 5 }],
    SHUTTERS: [{ x0: .5, x1: 1.2, y0: 0, y1: 8, rest: .4, move: .9, phase: 0 }], LIFTS: [{ x0: 4.5, x1: 7.5, low: .5, high: 4.6, phase: 1 }], LIFT: { rest: .3, move: 1.1 }, CHECK: [{ x: -2, y: 0 }] };
  const seen = fuzz(nook, Array.from({ length: 60 }, (_, i) => i + 1));
  for (const k of ['bite', 'leap']) assert.ok(seen[k] > 20, `${k}: ${seen[k]}`);
});

test('senseless input under thin slabs and beside corners: never through masonry', () => {
  const slabs = { id: 'slabs', SOLIDS: [box(-30, 30, -4, 0), box(-1.4, 1.2, 4.2, 4.6), box(5.3, 6.4, 3.7, 4.1), box(7.4, 9, 3.4, 3.8), box(12.4, 15, 4.1, 4.3)], RINGS: [{ id: 'a', x: 0, y: 5 }, { id: 'b', x: 7, y: 4.6 }, { id: 'c', x: 13, y: 4.8 }, { id: 'd', x: 19, y: 4.5 }], CHECK: [{ x: -4, y: 0 }] };
  const seen = fuzz(slabs, Array.from({ length: 100 }, (_, i) => i + 1), 2400, .8);
  for (const k of ['bite', 'leap', 'stand']) assert.ok(seen[k] > 20, `${k}: ${seen[k]}`);
});

test('senseless input in a niche that a gate shuts and in a roofed shaft: never behind masonry', () => {
  const tight = { id: 'tight', SOLIDS: [box(-30, 40, -4, 0), box(10, 13, 0, 9), box(15, 18, 0, 9), box(20, 22, 1.8, 9), box(24, 26, 1.8, 9), box(22, 24, 6, 9)], RINGS: [{ id: 'c', x: 13.7, y: 3 }, { id: 'c2', x: 14.4, y: 4 }, { id: 'd', x: 23, y: 5 }, { id: 'e', x: 27.5, y: 4.4 }],
    SHUTTERS: [{ x0: 13, x1: 15, y0: 0, y1: 9, rest: .8, move: 1.2, phase: 1 }], LIFTS: [{ x0: 22, x1: 24, low: .5, high: 5, phase: 0 }], LIFT: { rest: .5, move: 1.5 }, CHECK: [{ x: -4, y: 0 }] };
  const seen = fuzz(tight, Array.from({ length: 60 }, (_, i) => i + 1));
  for (const k of ['bite', 'die']) assert.ok(seen[k] > 20, `${k}: ${seen[k]}`);
});

test('no pull onto the skull through a slab or round a corner: he hangs on below it', () => {
  const calm = (G, n, inp) => { for (let i = 0; i < n; i++) { const was = { x: G.p.x, y: G.p.y }; tick(G, { throw: true, ...inp }); sound(G, `tick ${i}`); went(G, was, `tick ${i}`); } };
  for (const thick of [.2, .3, .4, .5]) {
    const G = hung({ ...FLAT, SOLIDS: [...FLAT.SOLIDS, box(-3, 3, 4.7 - thick, 4.7)] }, 3); for (let i = 0; i < 120; i++) { calm(G, 1, { u: true }); assert.equal(G.s.rise, 0, 'he does not even start'); }
    assert.ok(G.p.hang && !G.p.onSkull && G.p.y < 3.3, `slab ${thick}: ${G.p.y}`);
  }
  for (const [x0, x1, y0, y1] of [[-2.3, -.3, 4.3, 4.8], [-1.3, -.3, 4.3, 4.6], [.3, 1.3, 4, 4.5], [.35, 3, 3.5, 5.5]]) for (const side of [-.7, 0, .7]) {
    const G = hung({ ...FLAT, SOLIDS: [...FLAT.SOLIDS, box(x0, x1, y0, y1)] }, 2.2); G.p.x += side * 2.2; G.p.y += .6 * Math.abs(side); if (inside(G, G.p)) continue;
    calm(G, 150, { u: true });
  }
  // By keys alone: bite past the edge of the slab, walk under it, climb.
  const G = at({ ...FLAT, SOLIDS: [...FLAT.SOLIDS, box(-1.5, 3, 4.35, 4.65)] }, -5); bite(G); calm(G, 3); while (G.p.x < -.3) calm(G, 1, { r: true }); calm(G, 120, { u: true });
  assert.ok(G.p.hang && G.p.y < 3.2, `${G.p.y}`);
});

test('something that comes into the way of the last pull stops it, and he hangs on', () => {
  const G = hung(FLAT, 1.5); while (!(G.s.rise > 0)) tick(G, { throw: true, u: true });
  tick(G, { throw: true, u: true }); G.solids.push(box(-2, 2, G.p.y + 1.55, G.p.y + 1.65));
  run(G, 40, { throw: true, u: true }, i => sound(G, `tick ${i}`));
  assert.deepEqual([G.p.hang, G.p.onSkull, G.s.st, G.s.rise], [true, false, 'bite', 0]); assert.ok(Math.abs(G.p.vy) < 2 && G.p.y < 3.2, `${G.p.y}, ${G.p.vy}`);
});

test('whoever cannot get out of the way of a gate or a lift is crushed, never put behind masonry', () => {
  const niche = { ...FLAT, SOLIDS: [...FLAT.SOLIDS, box(-4, -1, 0, 9), box(1, 4, 0, 9)], SHUTTERS: [{ x0: -1, x1: 1, y0: 0, y1: 9, rest: 1, move: 2, phase: 3 }] };
  const shaft = { ...FLAT, SOLIDS: [...FLAT.SOLIDS, box(-3, -1, 0, 9), box(1, 3, 0, 9), box(-1, 1, 5, 9)], LIFTS: [{ x0: -1, x1: 1, low: .5, high: 4, phase: 0 }], LIFT: { rest: .5, move: 2 } };
  for (const [area, y] of [[niche, 0], [shaft, .5]]) {
    const G = at(area, 0, y); let i = 0; while (!G.p.dead && i++ < 400) { const was = { x: G.p.x, y: G.p.y }; tick(G); went(G, was, `tick ${i}`); }
    assert.ok(G.p.dead > 0 && G.deaths === 1 && Math.abs(G.p.x) < 1 && G.p.y < 5, `${G.p.x},${G.p.y}`);
  }
  // With one side open he is shoved aside, as far as the gate is wide, not killed.
  const G = at({ ...niche, SOLIDS: [...FLAT.SOLIDS, box(1, 4, 0, 9)] }, .5); run(G, 300, {}, i => sound(G, `tick ${i}`)); assert.ok(!G.deaths && G.p.x < -1.3 && G.p.y === 0);
});

test('pressed by a gate or a lift with room beside him he lives and is moved there, no further than he must', () => {
  const steps = (w, h) => [box(-4, -w, 0, h), box(w, 4, 0, h)], room = [box(-6, 6, 5, 6), box(-7, -6, 0, 6), box(6, 7, 0, 6)];
  const gate = w => ({ SHUTTERS: [{ x0: -w, x1: w, y0: 0, y1: 9, rest: 1, move: 2, phase: 3 }] }), lift = (w, phase) => ({ LIFTS: [{ x0: -w, x1: w, low: .5, high: 4, phase }], LIFT: { rest: .5, move: 2 } });
  const cases = [
    ['on a lift under the ceiling of a room, in the middle', room, lift(1, 0), 0, .5, 1.4],
    ['on a lift under the ceiling of a room, at the rim', room, lift(1, 0), .9, .5, .6],
    ['on a lift under a ceiling without walls', [box(-5, 5, 5, 6)], lift(1, 0), 0, .5, 1.4],
    ...[.05, .1, .4].map(h => [`gate between steps ${h} high`, steps(.5, h), gate(.5), 0, 0, 1.25]),
    ['gate, a step on one side only, nearer to it', [box(-4, -.5, 0, .1)], gate(.5), -.1, 0, .95],
    ...[.17, .4].map(h => [`falling lift between steps ${h} high`, steps(1, h), lift(1, 2.5), .65, 0, 1.1]),
    // Two corners: out from under a low roof, up, and across the step. One corner does not lead there.
    ['gate, a low roof here and a step there', [box(-4, -.5, 0, 9), box(-.5, -.3, 1.6, 9), box(.5, 4, 0, .3)], gate(.5), -.1, 0, 1],
  ];
  for (const [name, more, o, x, y, most] of cases) for (const side of [1, -1]) {
    const flip = s => side > 0 ? s : { ...s, x0: -s.x1, x1: -s.x0 }, G = at({ ...FLAT, SOLIDS: [...FLAT.SOLIDS, ...more.map(flip)], RINGS: [], ...o }, x * side, y); let far = 0;
    for (let i = 0; i < 500; i++) { const was = { x: G.p.x, y: G.p.y }; tick(G); assert.ok(!G.p.dead, `${name}: dies in tick ${i} at ${was.x.toFixed(2)},${was.y.toFixed(2)}`); sound(G, `${name}, tick ${i}`); went(G, was, `${name}, tick ${i}`); far = Math.max(far, Math.abs(G.p.x - was.x)); }
    assert.ok(far > .1 && far <= most, `${name}: moved ${far.toFixed(2)}`);
  }
});

test('wedged between a falling lift and a gate he slips past one of them', () => {
  const G = at({ ...FLAT, SOLIDS: [...FLAT.SOLIDS, box(-9, -1, 0, 9)], SHUTTERS: [{ x0: .35, x1: .75, y0: 0, y1: 9, rest: 9, move: 1, phase: 0 }], LIFTS: [{ x0: -4, x1: .3, low: .5, high: 4, phase: 2.5 }], LIFT: { rest: .5, move: 2 } }, 0);
  for (let i = 0; i < 200; i++) { const was = { x: G.p.x, y: G.p.y }; tick(G); assert.ok(!G.p.dead, `tick ${i}`); sound(G, `tick ${i}`); went(G, was, `tick ${i}`); }
  assert.ok(G.p.x > 1, `${G.p.x}`);
});

test('pressed by something too wide, with room only far away, he dies and is not flung there', () => {
  // Free places 2.3 and 5.3 away.
  const wide = { SOLIDS: [...FLAT.SOLIDS, box(-9, -2, 0, 9)], SHUTTERS: [{ x0: -2, x1: 2, y0: 0, y1: 9, rest: 1, move: 2, phase: 3 }] };
  const lid = { SOLIDS: [...FLAT.SOLIDS, box(-5, 5, 5, 6)], LIFTS: [{ x0: -4.5, x1: 4.5, low: .5, high: 4, phase: 0 }], LIFT: { rest: .5, move: 2 } };
  for (const [o, y] of [[wide, 0], [lid, .5]]) { const G = at({ ...FLAT, ...o }, 0, y); let i = 0; while (!G.p.dead && i++ < 400) { const was = { x: G.p.x, y: G.p.y }; tick(G); went(G, was, `tick ${i}`); } assert.ok(G.p.dead > 0 && Math.abs(G.p.x) < .01, `${G.p.x},${G.p.y}`); }
  // Under a falling lift in a shaft: not up through it onto its lid either.
  const G = at({ ...FLAT, SOLIDS: [...FLAT.SOLIDS, box(-3, -1, 0, 9), box(1, 3, 0, 9)], LIFTS: [{ x0: -1, x1: 1, low: .5, high: 4, phase: 2.5 }], LIFT: { rest: .5, move: 2 } }, 0); let i = 0;
  while (!G.p.dead && i++ < 400) tick(G); assert.ok(G.p.dead > 0 && G.p.y < .1, `${G.p.y}`);
});

test('no leap while the bell tolls, whenever jump is pressed', () => {
  for (const wait of [0, 1, 5, 20]) {
    const G = hung({ ...FLAT, SOLIDS: [box(-40, 40, -9, -7)] }, 3); run(G, 40, () => ({ throw: true, ...swing(G) })); G.phase = 'toll'; const seen = run(G, 40, i => ({ throw: true, jump: i >= wait }));
    assert.ok(!seen.some(e => ['leap', 'jump'].includes(e.type)) && G.p.hang && G.s.st === 'bite', `${seen.map(e => e.type)}`);
  }
  // Let go just before the blow: in play the late press is still a leap, during the toll it is not.
  for (const phase of ['play', 'toll']) {
    const G = hung({ ...FLAT, SOLIDS: [box(-40, 40, -9, -7)] }, 3); tick(G); assert.ok(G.p.slip > 0); G.phase = phase;
    assert.equal(run(G, 5, { jump: true }).some(e => e.type === 'leap'), phase === 'play', phase);
  }
});

test('jump pressed during the last pull is a full jump from the skull; before a bite it is forgotten', () => {
  const ticks = []; { const G = hung(FLAT, 1); run(G, 40, { throw: true, u: true }, i => { if (G.s.rise > 0 || G.ev.some(e => e.type === 'stand')) ticks.push(i); }); }
  assert.ok(ticks.length >= 8);
  for (const k of ticks) {
    const G = hung(FLAT, 1); let top = 0; const seen = run(G, 80, i => ({ throw: true, u: i < 30, jump: i > k && i < k + 30 }), () => { top = Math.max(top, G.p.y); });
    assert.ok(seen.some(e => e.type === 'jump') && !seen.some(e => e.type === 'leap') && top > 7.5, `pressed at ${k}: ${top}`);
  }
  const G = at({ ...FLAT, RINGS: [{ id: 'a', x: 0, y: 6.5 }] }, -4.25), go = j => i => ({ u: true, throw: i >= 3, jump: i < 20 || i === j });
  const n = run(G, 60, go(-1)).length && 34, H = at({ ...FLAT, RINGS: [{ id: 'a', x: 0, y: 6.5 }] }, -4.25), seen = run(H, 60, go(n - 3)).map(e => e.type);
  assert.ok(seen.includes('bite') && !seen.includes('leap'), `${seen}`);
});

test('jump in the tick he lands from the chain is an ordinary jump', () => {
  const G = hung({ ...FLAT, RINGS: [{ id: 'a', x: 0, y: 4 }] }, 2.72); Object.assign(G.p, { y: .03, vx: 3, vy: -3 }); G.s.len = 4; let top = 0;
  const seen = run(G, 60, { throw: true, jump: true }, () => { top = Math.max(top, G.p.y); }).map(e => e.type);
  assert.ok(top > 2.2 && seen.includes('jump') && !seen.includes('leap'), `${top}`);
});

test('it takes a quarter of a second of Up at the shortest chain to stand', () => {
  const G = hung(FLAT, 1); let n = 0; while (!G.p.onSkull && n < 60) { tick(G, { throw: true, u: true }); n++; }
  assert.ok(Math.abs(n * DT - .25) < .03, `${n} ticks`);
});

test('a ring further from his neck than the chain is long is not bitten, one just within is', () => {
  const area = r => ({ id: 'edge', SOLIDS: [box(-30, .5, -30, 0)], RINGS: r ? [r] : [], CHECK: [{ x: -10, y: 0 }], deathY: -99 });
  const G = at(area(), 0), way = []; for (let i = 0; i < 60; i++) { tick(G, { throw: true }); way.push({ x: G.s.x, y: G.s.y, d: Math.hypot(G.s.x, G.s.y - 1.3) }); }
  for (const [d, bites] of [[7.7, true], [8.75, false]]) {
    const { x, y } = way.find(w => w.d > d), H = at(area({ id: 'a', x, y }), 0), seen = run(H, 60, { throw: true });
    assert.equal(seen.some(e => e.type === 'bite'), bites, `ring ${d} away`); assert.ok(Math.abs(H.p.x) < .01);
  }
});

test('letting go during the last pull lets go', () => {
  const G = hung(FLAT, 1); while (!(G.s.rise > 0)) tick(G, { throw: true, u: true });
  tick(G, { u: true }); assert.deepEqual([G.p.hang, G.p.onSkull, G.s.st, G.s.rise], [false, false, 'back', 0]);
  run(G, 60); assert.ok(G.s.st === 'home' && G.p.ground && G.p.y === 0);
});

test('a blow while he stands on the skull ends the bite; a blow in flight ends the swing', () => {
  const foe = G => ({ k: 'candle', x: G.p.x + .2, y: G.p.y, hx: G.p.x, hy: G.p.y, vx: 0, vy: 0, d: 1, t: 0, st: 0, hp: 1, live: true, w: .42, h: 1.2 });
  let G = hung(FLAT, 1); while (!G.p.onSkull) tick(G, { throw: true, u: true });
  G.en = [foe(G)]; tick(G, { throw: true }); assert.deepEqual([G.p.armour, G.p.onSkull, G.p.hang, G.s.st], [0, false, false, 'back']);
  G = hung({ ...FLAT, SOLIDS: [box(-40, 40, -9, -7)] }, 3); while (!(G.p.vx > 6 && G.p.vy > 1)) tick(G, { throw: true, ...swing(G) });
  tick(G); assert.ok(G.p.fling); G.en = [foe(G)]; tick(G); assert.deepEqual([G.p.armour, G.p.fling, G.p.slip], [0, false, 0]);
});

test('pulled off the floor he has no jump left but the leap, and on the floor the swing is over', () => {
  const G = at(FLAT, -5); bite(G); tick(G, { throw: true }); while (!G.p.hang) tick(G, { throw: true, u: true });
  tick(G, { throw: true, u: true, jump: true }); assert.deepEqual(G.ev.map(e => e.type).filter(e => ['jump', 'leap'].includes(e)), ['leap']);
  const H = hung({ ...FLAT, SOLIDS: [box(-40, 40, -2, 0)] }, 3); while (!(H.p.vx > 6 && H.p.vy > 0)) tick(H, { throw: true, ...swing(H) });
  tick(H); assert.ok(H.p.fling); while (!H.p.ground) tick(H); assert.equal(H.p.fling, false);
});

test('the chain rattles when it catches him, and gives up where a lift carries him out of its reach along a wall', () => {
  const G = hung({ ...FLAT, SOLIDS: [box(-30, 30, -20, -18)] }, 2); G.s.len = 5; const hits = run(G, 60, { throw: true }).filter(e => e.type === 'rattle');
  assert.ok(hits.length && hits[0].v > 4, JSON.stringify(hits));
  const H = at({ ...FLAT, SOLIDS: [...FLAT.SOLIDS, box(-3, -2, 6, 30)], LIFTS: [{ x0: -7, x1: -3, low: .5, high: 20, phase: 0 }], LIFT: { rest: 1, move: 4 } }, -5, .5); bite(H);
  run(H, 300, { throw: true }, i => { sound(H, `tick ${i}`); assert.ok(H.s.st !== 'bite' || Math.hypot(H.p.x, H.p.y + 1.3 - 5) <= CHAIN.max + .5, `tick ${i}`); });
  assert.ok(H.p.y > 15 && H.s.st === 'home');
});

test('while the bell tolls he only holds on or lets go', () => {
  const G = hung(FLAT, 3); G.phase = 'toll'; const { x, y } = G.p;
  assert.ok(!run(G, 40, i => ({ throw: true, u: i < 20, d: i > 20, r: true, jump: i > 30 })).some(e => e.type === 'leap')); assert.ok(G.p.hang && Math.abs(G.p.x - x) < .01 && Math.abs(G.p.y - y) < .05);
  tick(G); assert.equal(G.s.st, 'back');
});

test('throw pressed anew while the skull comes home from a ring, and still held, throws on arrival', () => {
  const free = len => { const G = hung({ ...FLAT, SOLIDS: [box(-40, 40, -9, -7)] }, len); run(G, 5, { throw: true }); tick(G); assert.equal(G.s.st, 'back'); return G; };
  // Thrown the way he holds then, not the way he held when he pressed.
  let G = free(3), home = -1, thrown = -1;
  for (let i = 0; i < 90 && thrown < 0; i++) { tick(G, { throw: i > 2, d: i < 8, u: i >= 8 }); if (G.ev.some(e => e.type === 'home')) home = i; if (G.ev.some(e => e.type === 'throw')) thrown = i; }
  assert.ok(home > 8 && thrown - home <= 1 && G.s.vy > 10 && !G.s.low, `home ${home}, thrown ${thrown}`);
  // Not when let go before it arrives, nor by a button that was never let go of, nor twice.
  G = free(3); assert.ok(!run(G, 90, i => ({ throw: i > 2 && i < 6 })).some(e => e.type === 'throw'));
  G = hung(FLAT, 3); letGo(G); assert.ok(!run(G, 90, { throw: true }).some(e => e.type === 'throw'), 'held all along');
  G = free(3); assert.equal(run(G, 400, i => ({ throw: i > 2 })).filter(e => e.type === 'throw').length, 1);
  // After an ordinary throw the old rule stands, with the chain and without.
  for (const chain of [true, false]) { const H = at(FLAT, -20, 0, { chain }); assert.equal(run(H, 200, i => ({ throw: i < 3 || (i > 20 && i < 23) || i > 25 })).filter(e => e.type === 'throw').length, 1); }
});

test('rising feet that graze the rim of a floor go over it, not under it', () => {
  for (const chain of [true, false]) for (let h = 2; h <= 2.45; h += .02) for (let x = -3; x < -.4; x += .1) {
    const G = at({ ...FLAT, SOLIDS: [...FLAT.SOLIDS, box(0, 3, 0, h)] }, x, 0, { chain });
    for (let i = 0; i < 60; i++) { const y = G.p.y; tick(G, { r: true, jump: i < 40 }); assert.ok(Math.abs(G.p.y - y) < .5 && G.p.y >= 0, `block ${h.toFixed(2)} from ${x.toFixed(1)}: ${y} to ${G.p.y}`); }
  }
});

test('of two undersides at different heights the lower one stops him', () => {
  for (const flip of [false, true]) { const two = [box(-2, 0, 1.8, 3), box(0, 2, 1.7, 3)], G = at({ ...FLAT, SOLIDS: [...FLAT.SOLIDS, ...(flip ? two.reverse() : two)] }, 0); run(G, 30, { jump: true }, i => sound(G, `tick ${i}`)); }
});

test('taking the chain back while it holds him lets him go', () => {
  const G = hung(FLAT, 1); run(G, 30, { throw: true, u: true }); assert.ok(G.p.onSkull); G.keep = { ...G.keep, chain: false }; tick(G, { throw: true });
  assert.deepEqual([G.p.hang, G.p.onSkull, G.s.st], [false, false, 'back']);
});

test('dying while he hangs or stands on the skull leaves nothing behind', () => {
  for (const top of [false, true]) for (const why of ['fall', 'hit']) {
    const G = hung(FLAT, 2); run(G, 90, { throw: true, u: top });
    assert.ok(top ? G.p.onSkull : G.p.hang);
    if (why === 'fall') G.p.y = G.L.deathY - 1; else { G.p.armour = 0; G.p.inv = 0; G.en.push({ k: 'candle', x: G.p.x, y: G.p.y, hx: G.p.x, hy: G.p.y, vx: 0, vy: 0, d: 1, t: 0, st: 0, hp: 1, live: true, w: .42, h: 1.2 }); }
    tick(G, { throw: true });
    assert.ok(G.p.dead > 0, why); assert.deepEqual([G.p.hang, G.p.onSkull, G.s.st], [false, false, 'home'], `${top} ${why}`);
    run(G, 200, { throw: true }); assert.deepEqual([G.p.dead, G.p.hang, G.p.onSkull, G.s.st, G.deaths], [0, false, false, 'home', 1]);
  }
});

test('in god mode a deadly fall from the chain puts him back whole', () => {
  const G = at(FLAT, -5); setGod(G, true); bite(G); tick(G, { throw: true }); run(G, 60, { throw: true, u: true });
  assert.ok(G.p.hang); G.p.y = -50; tick(G, { throw: true });
  assert.deepEqual([G.p.dead, G.p.hang, G.p.onSkull, G.s.st, G.p.y], [0, false, false, 'home', 0]);
});

test('another area takes him with a clean neck, and letGo does the same on the spot', () => {
  const G = hung(FLAT, 2); run(G, 20, { throw: true, r: true });
  const H = create({ area: 'cemetery', keep: G.keep });
  assert.deepEqual([H.p.hang, H.p.onSkull, H.s.st], [false, false, 'home']);
  letGo(G, true); assert.deepEqual([G.p.hang, G.p.onSkull, G.s.st, G.s.x, G.s.y], [false, false, 'home', G.p.x, G.p.y + 1.3]);
  const before = JSON.stringify(G); letGo(G); assert.equal(JSON.stringify(G), before, 'a second time it does nothing');
});

test('a biting skull hurts nobody, and a blow makes him let go', () => {
  const G = hung(FLAT, 3), foe = (x, y) => ({ k: 'candle', x, y, hx: x, hy: y, vx: 0, vy: 0, d: 1, t: 0, st: 0, hp: 1, live: true, w: .42, h: 1.2 });
  G.en = [foe(0, 4.6)]; run(G, 1, { throw: true }); assert.ok(G.en[0].live && G.s.st === 'bite', 'right in its teeth');
  G.en = [foe(G.p.x + .2, G.p.y)]; tick(G, { throw: true });
  assert.deepEqual([G.p.armour, G.p.hang, G.s.st, G.p.dead], [0, false, 'back', 0]);
  assert.ok(G.p.vx < -5, 'thrown back as ever');
});

test('it hangs only the hero whose keep has the chain, from the tick he gets it', () => {
  const G = at(FLAT, -5, 0, { chain: false });
  run(G, 60, { u: true, throw: true }, () => assert.notEqual(G.s.st, 'bite'));
  run(G, 300); G.keep.chain = true; Object.assign(G.p, { x: -5, f: 1 }); tick(G); bite(G);
  run(G, 1, { throw: true }); run(G, 90, { throw: true, u: true }); assert.ok(G.p.hang || G.p.onSkull);
});

test('the same inputs give the same swing', () => {
  const play = () => { const G = create({ area: 'test', keep: { ...newKeep(), chain: true } }), out = []; for (let i = 0; i < 900; i++) { tick(G, { r: i < 60 || i % 70 < 30, l: i > 60 && i % 70 > 40, u: i % 50 < 40, throw: i % 300 > 30, jump: i % 170 < 9 }); out.push(JSON.stringify(G)); } return out.join(); };
  assert.equal(play(), play());
});

test('the test level is for trying only: no save names it, and its places are sound', () => {
  assert.equal(unpack(pack({ ...newKeep(), area: 'test' })), null);
  assert.equal(unpack(pack(stamp(create({ area: 'test' })))), null);
  assert.ok(unpack(pack(newKeep())));
  const keep = { ...newKeep(), chain: true }, G = startAt({ x: 560, y: 0 }, 'test', keep);
  assert.ok(G.keep === keep && G.L.id === 'test' && G.p.x === 560);
  for (const r of LEVELS.test.RINGS) assert.ok(!inside(G, { x: r.x, y: r.y - .28, w: .28, h: .56 }), r.id);
  for (const c of LEVELS.test.CHECK) assert.ok(LEVELS.test.SOLIDS.some(s => c.x > s.x0 && c.x < s.x1 && s.y1 === c.y), c.name);
});
