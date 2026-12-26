// The figures of the chase and the Polisher as pictures, without a browser: what is drawn follows the state alone, never
// changes it, and says what the rules say (open, safe, which head is his). Models are stood in for by their names.
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, step } from '../src/sim/sim.js';
import { newKeep } from '../src/sim/keep.js';
import { works } from '../src/sim/levels/works.js';
import { drawChase, flatten, headHidden, headLight, headLook, headPic, railPosts, PERCH } from '../src/view/chase.js';
import { drawPolisher, drawHooks, lookOf, cutPolisher, fallPolisher } from '../src/view/polisher.js';
import { useAssets } from '../src/view/actors.js';
import { chaser, seed, K, side } from './chase-hand.mjs';

const A = { has: () => true, ids: new Proxy({}, { get: (o, n) => n }) };
useAssets(A);

// One picture: every instance [mesh, x, y, z, mat, q.., scale.., bev, rgb, em] and what glows.
function sinks() {
  const seen = [], add = (m, v) => { assert.ok(v.every(Number.isFinite), `not a number: ${m} ${v}`); seen.push({ n: m, p: v.slice(0, 3), mat: v[3], q: v.slice(4, 8), s: v.slice(8, 11), em: v[15] }); }, P = [], lights = [];
  return { seen, A, add, late: add, P, lights };
}
const state = G => JSON.stringify([G.p, G.s, G.chase, G.form, G.en, G.keep.eggs], (k, v) => k === 'on' && v && typeof v === 'object' ? v.id ?? 1 : v);
function chasePicture(G, t = 1) {
  const out = sinks(), before = state(G);
  drawChase(G, { ...out, t, a: 1, near: () => true, px: G.p.x, py: G.p.y, hide: false });
  assert.equal(state(G), before, 'the picture changed the state');
  return out;
}
const of = (out, n) => out.seen.filter(i => i.n === n);
const skullAt = (out, s) => of(out, 'skull').filter(i => Math.abs(i.p[0] - s.x) < .2 && Math.abs(i.p[1] - (s.y + PERCH)) < .45);

// The whole chase played by the scripted hand; fn(G, stage) sees every tick.
function chased(fn, s = 1) {
  seed(s); const G = create({ area: 'works', check: works.CHECK.findIndex(c => c.name === 'plinth'), seed: s * 9973, keep: { ...newKeep(), area: 'works', chain: true } });
  const hand = chaser(G);
  for (let i = 0; i < 60 * 240; i++) {
    const n = hand.next(); if (n.done) break;
    step(G, n.value); const c = G.chase; fn(G, c ? `${c.r} ${c.st}` : G.keep.eggs.includes('chase') ? 'over' : 'before', i);
  }
  return G;
}

test('the chase, start to end: every stage draws Nib, chicken, ghost and head where the state has them', () => {
  const stages = new Map(), spots = works.CHASE.spots;
  const G = chased((G, stage, i) => {
    if (stages.has(stage) && i % 7) return;
    stages.set(stage, (stages.get(stage) || 0) + 1);
    const out = chasePicture(G, i / 60), c = G.chase, nibs = of(out, 'nib'), ghosts = of(out, 'ghost'), hens = of(out, 'chicken');
    // Nib: not while the head lies on a shelf, nor once the ghost has it from there
    const shown = c && !(c.r === 2 && c.st !== 'dash');
    assert.equal(nibs.length, shown ? 1 : 0, `${stage}: ${nibs.length} Nibs`);
    if (shown) assert.ok(Math.abs(nibs[0].p[0] - c.nib.x) < .3 && Math.abs(nibs[0].p[1] - c.nib.y) < .3, stage);
    assert.equal(ghosts.length, c?.ghost ? 1 : 0, `${stage}: ghosts`);
    // one chicken is his all the way (plinth, arm or in the air), plus the parade
    assert.equal(hens.length, 1 + (c?.hens?.length || 0), `${stage}: chickens`);
    for (const s of spots) assert.ok(skullAt(out, s).length <= 1, `${stage}: two skulls at ${s.x}`);
    const count = spots.filter(s => skullAt(out, s).length).length;
    assert.equal(count, c?.r === 2 && c.st !== 'hide' ? 5 : 6, `${stage}: skulls`);
    assert.equal(headHidden(G), c?.r === 2 && c.st === 'hide', stage);
  });
  assert.ok(G.keep.eggs.includes('chase'));
  for (const s of ['before', '1 run', '1 roll', '2 hide', '2 dash', '2 end', '3 run', '3 gulp', '3 hand', 'over']) assert.ok(stages.has(s), `never saw ${s}: ${[...stages.keys()]}`);
  assert.ok(G.s.turned && headLook(G, 1, -.5).q, 'the head comes home turned');
});

test('on the shelves only his own blinks, and only while it laughs; until then it is one of six', () => {
  let quiet = 0, laughing = 0;
  chased((G, stage, i) => {
    const c = G.chase; if (stage !== '2 hide' || i % 3) return;
    const out = chasePicture(G, i / 60), spots = works.CHASE.spots, eyes = s => out.seen.filter(e => typeof e.n === 'number' && e.mat === 5 && Math.abs(e.p[0] - s.x) < .45 && Math.abs(e.p[1] - (s.y + PERCH)) < .45);
    const look = s => eyes(s).map(e => [+e.s[1].toFixed(3), +e.em.toFixed(2)]).join(), shut = s => eyes(s).some(e => e.s[1] < .03);
    if (c.known > 0) {
      laughing++;
      assert.equal(headLight(G), 1);
      for (const [j, s] of spots.entries()) if (j !== c.spot) assert.ok(!shut(s), 'a decoy blinks');
      assert.ok(Math.max(...eyes(spots[c.spot]).map(e => e.em)) > 2 * Math.max(...eyes(spots[(c.spot + 1) % 6]).map(e => e.em)), 'its eyes are bright');
    } else {
      quiet++;
      assert.equal(headLight(G), 0, 'the skull light gives it away');
      assert.equal(new Set(spots.map(look)).size, 1, `the six differ: ${spots.map(look).join(' | ')}`);
      assert.equal(out.lights.length, 0);
    }
  });
  assert.ok(quiet > 3 && laughing > 3, `${quiet} quiet, ${laughing} laughing`);
});

test('under the stamp he lies flat about his feet, and stands again', () => {
  assert.equal(flatten({ p: {} }, 0, 0), null);
  assert.equal(flatten({ p: { flat: -.01 } }, 0, 0), null);
  const f = flatten({ p: { flat: .8 } }, 10, 14), got = [];
  f.sink((m, d) => got.push(d))('skull', [10.5, 16, 0, 10, 0, 0, 0, 1, 1, 1, 1, 0, 1, 1, 1, 0]);
  assert.ok(got[0][1] < 14.6 && got[0][0] > 10.6, `${got[0]}`);
  assert.ok(got[0][9] < .3 && got[0][8] > 1.3);
});

// ---- the Polisher
const room = e => ({ en: [], t: 0, form: { st: 'wait' }, L: works, e });
const polisher = o => ({ k: 'polisher', x: 10, y: 0, d: -1, t: 1, hx: 10, vx: 0, hit: 0, act: 'idle', at: 1, safe: false, stun: 0, ...o });
function polished(G, e, t = 2) {
  const out = sinks(), before = JSON.stringify(e);
  drawPolisher(G, e, e.x, e.y, { ...out, t });
  assert.equal(JSON.stringify(e), before);
  const brush = of(out, 'polisher-brush')[0];
  // the middle of the brush, from the instance that carries it
  const hub = () => { const [x, y, z, w] = brush.q, v = [0, .445, .32].map((c, i) => c * brush.s[i]), c = [y * v[2] - z * v[1] + w * v[0], z * v[0] - x * v[2] + w * v[1], x * v[1] - y * v[0] + w * v[2]];
    return [v[0] + 2 * (y * c[2] - z * c[1]), v[1] + 2 * (z * c[0] - x * c[2]), v[2] + 2 * (x * c[1] - y * c[0])].map((d, i) => brush.p[i] + d); };
  const eyes = out.seen.filter(i => i.mat === 5 && typeof i.n === 'number' && i.p[1] > 1.25 && Math.abs(i.p[0] - e.x) < .7);
  return { out, brush, hub: hub(), eyes, key: of(out, 'windkey')[0] };
}

test('the Polisher: open only while he winds; one who is safe holds the brush before his face and glares', () => {
  const G = room(), looks = Object.fromEntries(['idle', 'rev', 'spin', 'wind'].map(act => [act, polished(G, polisher({ act }))])), safe = polished(G, polisher({ act: 'wind', safe: true }));
  const { idle, rev, spin, wind } = looks;
  assert.ok(wind.hub[1] < .55 && wind.eyes.length === 0, 'in the pause the brush hangs and the eyes are out');
  for (const p of [idle, rev, spin, safe]) assert.ok(p.hub[1] > .7 && p.eyes.length >= 2, 'else the brush is up and the eyes are lit');
  assert.ok(safe.hub[1] > 1.05 && safe.hub[1] > idle.hub[1] + .25, 'safe: before his face');
  assert.ok(safe.eyes.every(e => e.em > 5) && idle.eyes.every(e => e.em < 3), 'safe glares');
  // the key turns in the pause only
  const moved = (u, v) => Math.hypot(...u.map((n, i) => n - v[i])) > .1, turned = o => moved(polished(G, polisher(o), 2).key.q, polished(G, polisher(o), 2.13).key.q); // (he himself sways a little)
  assert.ok(turned({ act: 'wind' }));
  for (const o of [{ act: 'idle' }, { act: 'rev' }, { act: 'spin' }, { act: 'wind', safe: true }]) assert.ok(!turned(o), JSON.stringify(o));
  // the brush turns while it spins
  const whirls = act => moved(polished(G, polisher({ act }), 2).brush.q, polished(G, polisher({ act }), 2.05).brush.q);
  assert.ok(whirls('spin') && !whirls('wind') && !whirls('idle'));
});

test('the Buffing Line: the hooks lower the two and leave; the sign is seen on him who spins next, and he still looks open', () => {
  const G = create({ area: 'works', check: 6, keep: { ...newKeep(), area: 'works', chain: true } }), seen = new Set();
  let hooked = 0, bare = 0;
  for (let i = 0; i < 60 * 14 && !G.p.dead; i++) {
    step(G, G.p.x < 237 ? side(1) : K());
    if (G.form.st === 'wait') continue;
    const out = sinks(); drawHooks(G, { ...out, t: i / 60 });
    const hooks = of(out, 'hook').length;
    if (G.form.st === 'enter') { assert.equal(hooks, 2); hooked++; for (const [j, e] of G.en.filter(e => e.line).entries()) assert.ok(Math.abs(of(out, 'hook')[j].p[1] - (e.y + 1.25)) < .01, 'the hook holds him'); }
    else if (G.form.t > 1.4) { assert.equal(hooks, 0); bare++; }
    for (const e of G.en.filter(e => e.line && e.live)) seen.add(lookOf(G, e));
    if (G.form.st === 'fight' && G.form.act === 'sign') { const two = G.en.filter(e => e.line), e = two[G.form.turn]; if (!e.safe && e.act === 'wind') assert.equal(lookOf(G, e), 'sign'); }
  }
  assert.ok(hooked > 60 && bare > 60);
  for (const l of ['drop', 'sign', 'open', 'spin']) assert.ok(seen.has(l), `never saw ${l}: ${[...seen]}`);
});

test('the model is cut into body and brush, every triangle in one of them', () => {
  const position = [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, .3, .1, 0, .3, 0, .1, .3], index = [0, 1, 2, 3, 4, 5], ids = { polisher: 7 }, parts = {};
  cutPolisher('polisher', { position, index }, ids, { addPart: (n, of, ix) => { parts[n] = ix; assert.equal(of, 7); return n; } });
  assert.deepEqual(parts, { 'polisher-body': [0, 1, 2], 'polisher-brush': [3, 4, 5] });
  assert.equal(ids['polisher-brush'], 'polisher-brush');
  cutPolisher('chicken', { position, index }, ids, { addPart: () => assert.fail('only the Polisher') });
});

test('struck down he falls in pieces that start where he stood, above the floor', () => {
  for (const dir of [1, -1]) {
    const bits = []; fallPolisher(64, 0, dir, (name, p, v, s) => bits.push({ name, p, v, s }), (a, b) => (a + b) / 2);
    assert.deepEqual(bits.slice(0, 3).map(b => b.name), ['polisher-brush', 'polisher-body', 'windkey']);
    for (const b of bits) { assert.ok([...b.p, ...b.v, b.s].every(Number.isFinite), b.name); assert.ok(Math.abs(b.p[0] - 64) < 1 && b.p[1] >= .1, b.name); }
  }
});

test('a clank leaves a safe one\'s brush up, and his sign keeps his red eyes turned to us', () => {
  const G = room(), height = o => polished(G, polisher({ act: 'wind', safe: true, at: 3, ...o })).hub[1];
  assert.ok(Math.abs(height({ hit: .2 }) - height({ hit: 0 })) < .02, 'the brush drops at a clank');
  assert.ok(height({ hit: .5, at: 1 }) < .55, 'the wound finds it on the floor');
  assert.ok(height({ hit: .5, at: 0 }) > .7, 'struck in the back while it spun: it does not jump to the floor');
  const line = room(); line.form = { st: 'fight', act: 'sign', turn: 0 }; const e = polisher({ act: 'wind', safe: true, line: true }); line.en = [e, polisher({ line: true })];
  const eyeZ = o => polished(line, o).eyes.slice(0, 2).map(i => i.p[2].toFixed(2)).join(); // (the two drawn first)
  assert.equal(lookOf(line, e), 'guardsign');
  assert.equal(eyeZ(e), eyeZ(polisher({ act: 'wind', safe: true })), 'turned further than the plain guard');
});

test('an empty shelf place keeps its stand; no shelf skull throws a shadow', () => {
  const G = create({ area: 'works', check: works.CHECK.findIndex(c => c.name === 'shelves'), seed: 7, keep: { ...newKeep(), area: 'works', chain: true } });
  for (let i = 0; i < 30 && !G.chase; i++) step(G, {});
  for (const st of ['hide', 'dash']) {
    Object.assign(G.chase, { r: 2, st, spot: 2, known: 0 });
    const solid = [], late = [], out = sinks();
    drawChase(G, { ...out, add: (m, v) => solid.push({ n: m, p: v.slice(0, 3) }), late: (m, v) => late.push({ n: m, p: v.slice(0, 3) }), t: 1, a: 1, near: () => true, px: G.p.x, py: G.p.y, hide: false });
    const at = (list, s) => list.filter(i => Math.abs(i.p[0] - s.x) < .5 && i.p[1] > s.y - .1 && i.p[1] < s.y + 1.4);
    for (const [j, s] of works.CHASE.spots.entries()) {
      assert.ok(at(solid, s).length >= 3, `no stand at place ${j} (${st})`);
      assert.equal(at(solid, s).filter(i => i.n === 'skull').length, 0, 'a shelf skull among the shadow casters');
      assert.equal(at(late, s).filter(i => i.n === 'skull').length, st === 'dash' && j === 2 ? 0 : 1, `skulls at place ${j} (${st})`);
    }
  }
});

test('the rail stands on firm floor only, clears the crate, and leaves Klapper\'s way before the pipe', () => {
  const G = create({ area: 'works', seed: 7, keep: { ...newKeep(), area: 'works', chain: true } }), L = G.L.CHASE, posts = railPosts(G);
  const on = (x, kind) => G.L.SOLIDS.some(s => s.kind === kind && x > s.x0 && x < s.x1 && s.y1 >= L.hen.y && s.y1 < L.hen.y + 2);
  assert.ok(posts.length > 10);
  for (const x of posts) assert.ok(on(x, 'house') && !on(x, 'belt') && !on(x, 'crate'), `a post at ${x}`);
  assert.ok(!posts.some(x => x > 292 && x < 295 || x > 300 && x < 312), 'over the dip or on the belt');
  G.chase = { r: 1, st: 'roll' }; G.s.st = 'stolen';
  const crate = G.L.SOLIDS.find(s => s.kind === 'crate' && s.x0 > 300 && s.x0 < L.pipe.x), pic = x => headPic(G, [x, L.pipe.y, 0]);
  for (let x = crate.x0; x <= crate.x1; x += .1) assert.ok(pic(x)[1] - .4 > crate.y1, `the head is in the crate at ${x}`);
  assert.deepEqual(pic(crate.x0 - 3), [crate.x0 - 3, L.pipe.y, 0]);
  assert.ok(pic(L.pipe.x)[2] < -1, 'the mouth is behind him');
  G.chase = { r: 3, st: 'hand' }; assert.deepEqual(pic(crate.x0), [crate.x0, L.pipe.y, 0]);
});

test('wherever Klapper is caught last, the drawn head does not pop: it rises at most .3 a tick and falls no faster than the rules take it', () => {
  const G = create({ area: 'works', check: works.CHECK.findIndex(c => c.chase === 1), seed: 7, keep: { ...newKeep(), area: 'works', chain: true } });
  const L = G.L.CHASE, c = G.chase, n = c.nib, s = G.s, pic = () => headPic(G, [s.x, s.y, 0]);
  let tried = 0;
  for (let x = L.enter[1]; x <= L.end + 1; x += .1) {
    const floors = new Set(G.L.SOLIDS.filter(o => x > o.x0 && x < o.x1 && o.y1 > L.hen.y - 3 && o.y1 < L.hen.y + 2).map(o => o.y1));
    for (const floor of floors) for (const air of [0, .4, 1, 2.3]) { // standing, or caught in a hop as high as his jump
      c.st = 'run'; c.open = false; n.x = s.x = x; n.y = floor + air; s.y = n.y + 1.55; n.vy = 0; n.inv = 9;
      let last = pic(), rules = s.y;
      c.st = 'roll'; // the catch: the head stays where he carried it
      for (let i = 0; i < 400; i++) {
        const now = pic(), dy = now[1] - last[1], drop = Math.max(0, rules - s.y), where = () => `caught at ${x.toFixed(1)}, ${n.y.toFixed(2)}, tick ${i}`;
        assert.ok(dy < .31, `up ${dy.toFixed(2)}, ${where()}`); assert.ok(-dy <= Math.max(.31, drop + 1e-9), `down ${-dy}, ${where()}`);
        assert.ok(Math.abs(now[2] - last[2]) < .2 && now[0] - last[0] < .25, where());
        last = now; rules = s.y; if (s.x >= L.pipe.x && Math.abs(s.y - L.pipe.y) < .01) break;
        step(G, {});
      }
      assert.equal(s.x, L.pipe.x, 'it never reached the pipe'); tried++;
    }
  }
  assert.ok(tried > 1500, `${tried} catches`); assert.equal(G.chase.r, 1);
});
