// The picture of the two flats and the cellar under the roofs (view/flats.js, view/quarter.js), without a browser. The
// draw count is the real renderer's own, on a card that does nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildQuarter } from '../src/view/quarter.js';
import { createFlats, insideFlats } from '../src/view/flats.js';
import { useAssets } from '../src/view/actors.js';
import { createView } from '../src/view/view.js';
import { createRenderer } from '../src/render/renderer.js';
import { BOX, SPH, CYL } from '../src/render/meshes.js';
import { createKit } from '../src/render/kit.js';
import { LEVELS } from '../src/sim/levels/index.js';
import { Q } from '../src/math.js';
import { create, step, sync } from '../src/sim/sim.js';
import { newKeep } from '../src/sim/keep.js';

const L = LEVELS.quarter, [ONE, TWO] = L.NETS;
const assets = () => ({ ids: {}, size: {}, plane: {}, has: () => false });
const near = (a, b, e = .02) => Math.abs(a - b) < e, hue = (d, c) => near(d[12], c[0]) && near(d[13], c[1]) && near(d[14], c[2]);
const THORN = [.40, .42, .50], EYE = [1, .27, .025];

function built() {
  const A = assets(), k = createKit(5, A.ids), out = buildQuarter(k, A, L, false, true);
  return { A, list: k.list, ...out };
}
const within = (x, g) => x > g.x0 && x < g.x1;

test('no thorn and no red light in the two gaps, both in the other ten', () => {
  const { list, glows } = built(), thorns = g => list.filter(q => q.m === CYL && hue(q.d, THORN) && within(q.d[0], g)).length, red = g => glows.filter(o => within(o.x, g) && o.c[0] > 3 * o.c[1]).length;
  for (const g of L.NETS) {
    assert.equal(thorns(g), 0, g.id); assert.equal(red(g), 0, g.id);
    const panes = list.filter(q => q.m === BOX && q.d[3] === 5 && q.d[15] > .5 && q.d[8] >= .8 && q.d[9] >= 1 && within(q.d[0], g));
    assert.equal(panes.length, 3, `${g.id}: three lit windows`);
    assert.ok(list.filter(q => q.m === BOX && q.d[3] === 8 && within(q.d[0], g) && near(q.d[1], g.y - .5, 1)).length >= 8, `${g.id}: washing where the fall is caught`);
  }
  assert.equal(L.SPIKES.length, 10);
  for (const p of L.SPIKES) { assert.ok(thorns(p) > 3, `thorns at ${p.x0}`); assert.ok(red(p) >= 1, `red at ${p.x0}`); }
});

// A game in the quarter with him standing at a place; flat: what G.flat says.
function game(x, y, flat = null, eggs = []) {
  const G = create({ area: L, keep: { ...newKeep(), area: 'quarter', chain: true, eggs: ['toll', ...eggs] } }); G.en = []; sync(G);
  Object.assign(G.p, { x, y, base: y, ground: true, build: 0 }); Object.assign(G.s, { x, y: y + 1.3, st: 'home' });
  if (flat) G.flat = flat;
  return G;
}
function picture(part, G, fronts, frames = 40, at = G.p.x) { // at: where the camera looks
  let out;
  for (let i = 0; i < frames; i++) {
    out = { add: [], late: [], P: [], lights: [], pools: [] };
    part.update(1 / 60, G);
    part.draw(G, { add: (m, d) => out.add.push({ m, d: d.slice() }), late: (m, d) => out.late.push({ m, d: d.slice() }), P: out.P, lights: out.lights, pools: out.pools, t: i / 60, cam: { x: at, y: G.p.y + 1.6, z: 6.2 }, fronts });
  }
  return out;
}
const solid = q => !(q.d[15] <= -4); // not dissolving

test('the front is gone inside and there outside', () => {
  const { A, list, fronts } = built(), part = () => createFlats(A);
  // nothing of the static list stands before the rooms: what does is the front, and it is drawn picture by picture
  const hollow = L.SOLIDS.filter(s => s.hollow); assert.equal(hollow.length, 2);
  for (const h of hollow) assert.deepEqual(list.filter(q => q.m === BOX && within(q.d[0], h) && q.d[1] > 1.3 && q.d[1] < 11.8 && q.d[2] + q.d[10] / 2 > .8).map(q => q.d.slice(0, 3)), []);
  const all = Object.fromEntries(fronts.map(f => [f.id, f.pieces]));
  for (const id of ['collector', 'wake', 'cellar']) assert.ok(all[id]?.length > 20, `${id} has a front`);
  const shown = (p, id) => { const q = [...p.add, ...p.late]; return all[id].filter(f => q.some(o => o.m === f.m && solid(o) && o.d[0] === f.d[0] && o.d[1] === f.d[1] && o.d[2] === f.d[2])).length; };
  for (const [id, x] of [['collector', 186], ['wake', 236], ['cellar', 216]]) assert.equal(shown(picture(part(), game(170, 12.6), fronts, 40, x), id), all[id].length, `${id} from the roofs`);
  for (const [G, gone] of [[game(186, 5), 'collector'], [game(233, 5), 'wake'], [game(214, -3), 'cellar'], [game(233, .8), 'cellar']]) {
    const p = picture(part(), G, fronts);
    assert.equal(shown(p, gone), 0, `${gone} from inside at ${G.p.x}, ${G.p.y}`);
  }
  assert.equal(shown(picture(part(), game(186, 5), fronts, 40, 236), 'wake'), all.wake.length, 'the other house keeps its front');
  // it goes within .3 s and comes back when he is out
  const p = part(), G = game(170, 12.6); picture(p, G, fronts, 2);
  Object.assign(G.p, { x: 186, y: 5 }); assert.equal(shown(picture(p, G, fronts, 20), 'collector'), 0);
  Object.assign(G.p, { x: 170, y: 12.6 }); assert.equal(shown(picture(p, G, fronts, 20), 'collector'), all.collector.length);
});

// The real renderer on a card that answers yes to everything and draws nothing.
function card() {
  const names = new Map(), call = {
    getExtension: () => null, getShaderParameter: () => true, getProgramParameter: (p, q) => (q === gl.ACTIVE_UNIFORMS ? 1 : true),
    getActiveUniform: () => ({ name: 'uMesh', type: 0 }), getParameter: () => 16, isContextLost: () => false,
  }, any = () => ({});
  const gl = new Proxy({}, { get: (_, k) => (typeof k !== 'string' ? undefined : /^[A-Z][A-Z0-9_]*$/.test(k) ? names.get(k) ?? names.set(k, names.size + 1).get(k) : call[k] || any) });
  return { width: 1920, height: 1080, clientWidth: 1920, clientHeight: 1080, style: {}, getContext: () => gl, addEventListener() {} };
}
const anything = () => new Proxy(function () {}, { get: (o, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'then' ? undefined : (o[k] ??= anything())), apply: () => anything() });

// The real view on that renderer; frame() is what it handed to the card last, instance by instance.
async function real(tier = 'high', w = 1920, h = 1080) {
  globalThis.__ASSETS__ = { models: [], light: [], textures: [], planes: [] };
  globalThis.document ||= { createElement: () => anything() };
  const R = createRenderer(card(), tier), warn = console.warn; console.warn = () => {};
  R.setTiles = () => {}; R.resize(w, h);
  const v = await createView(R, { fg: true, laugh: anything(), level: L }); console.warn = warn;
  let last; const hand = R.frame; R.frame = o => { last = o; return hand(o); };
  const frame = () => {
    const each = lists => lists.flatMap((a, m) => Array.from({ length: a.length / 16 }, (_, i) => ({ m, d: Array.from(a.slice(i * 16, i * 16 + 16)) })));
    return { ...last, all: [...each(last.lists), ...each(last.walls)], front: each(last.walls) };
  };
  const show = (G, ticks = 30) => { v.snap(); for (let i = 0; i < ticks; i++) v.update(G, 1 / 60); v.draw(G, 1); return frame(); };
  return { R, v, show };
}
const shelved = (own, on = true, x = 186) => {
  const G = game(x, 5, { id: 'collector', st: 'shelf', own, n: 0, t: 0, on, wait: 0 });
  Object.assign(G.s, { st: 'stolen', x: ONE.shelf.x[own], y: ONE.shelf.y });
  return G;
};
const skulls = q => q.filter(o => o.m === SPH && o.d[3] === 3 && near(o.d[8], .56) && near(o.d[1], ONE.shelf.y, .25) && within(o.d[0], ONE.room));
const beside = (q, x) => q.filter(o => Math.abs(o.d[0] - x) < .6);

test('the own skull is the only one that glows', async () => {
  const { show } = await real(), S = ONE.shelf;
  for (const own of [0, 3]) {
    const eyes = f => f.all.filter(q => q.m === SPH && q.d[3] === 5 && q.d[15] > 0 && hue(q.d, EYE));
    let f = show(shelved(own));
    assert.equal(skulls(f.all).length, 5, 'five skulls, and no second one of his at the shelf');
    assert.ok(eyes(f).length >= 2); for (const q of eyes(f)) assert.ok(Math.abs(q.d[0] - S.x[own]) < .5, `eyes at ${q.d[0]}, own place ${S.x[own]}`);
    assert.ok(f.skC[0] > .5 && Math.abs(f.sk[0] - S.x[own]) < 1.2, `the skull light at its place: ${f.skC[0]} at ${f.sk[0]}`);
    f = show(shelved(own, false));
    assert.equal(skulls(f.all).length, 5); assert.equal(eyes(f).length, 0, 'dark between'); assert.equal(f.skC[0] + f.skC[1] + f.skC[2], 0, 'and its light with it');
  }
});

// The signs and residents as models, so that each can be told from the others.
const named = () => { const ids = { q_onloan: 901, widowsit: 902, widow: 903, collector: 904, husband: 905 }; return { ids, size: {}, plane: {}, has: n => n in ids }; };
const sign = (p, A) => p.add.filter(q => q.m === A.ids.q_onloan).map(q => q.d[0]);

test('a game loaded with both eggs shows what became of them at once', () => {
  useAssets({ ids: {}, has: () => false });
  const { fronts } = built(), A = named(), cx = TWO.run.coffin;
  const c = picture(createFlats(A), game(186, 5, null, ['collector', 'wake']), fronts, 1);
  assert.equal(sign(c, A).length, 1); assert.equal(skulls([...c.add, ...c.late]).length, 4);
  const w = picture(createFlats(A), game(233, 5, null, ['collector', 'wake']), fronts, 1), her = w.add.filter(q => q.m === A.ids.widowsit);
  assert.equal(w.add.filter(q => q.m === A.ids.widow || q.m === A.ids.husband).length, 0);
  assert.equal(her.length, 1); assert.ok(Math.abs(her[0].d[0] - cx) < .1 && her[0].d[1] > 5.6 && near(her[0].d[9] / her[0].d[8], 1, .03), 'she sits, on the lid');
  assert.equal(w.add.filter(q => q.m === BOX && near(q.d[8], 1.9) && near(q.d[9], .26) && near(q.d[10], .09)).length, 0, 'no lid leaning open behind');
});

test('the place his head left stays empty, with the sign, while he is there', () => {
  useAssets({ ids: {}, has: () => false });
  const { fronts } = built(), S = ONE.shelf, A = named();
  for (const own of [0, 4, 1]) {
    const part = createFlats(A), G = shelved(own, true, 190.8); picture(part, G, fronts, 3);
    delete G.flat; G.keep.eggs.push('collector'); G.s.st = 'back';
    for (const x of [190.8, 182, 195]) {
      G.p.x = x; const p = picture(part, G, fronts, 3, 188.5), heads = skulls([...p.add, ...p.late]);
      assert.equal(heads.length, 4); assert.equal(beside(heads, S.x[own]).length, 0, `place ${own} stays empty`);
      assert.deepEqual(sign(p, A).map(v => +v.toFixed(1)), [S.x[own]]);
    }
  }
});

test('the tubs and the low ceiling are drawn where the rules have them', () => {
  useAssets({ ids: {}, has: () => false });
  const { A, list, fronts } = built(), p = picture(createFlats(A), game(214, -3), fronts, 2);
  assert.deepEqual(p.pools.map(q => q.slice(0, 2)), L.WATERS.map(w => [w.x0, w.x1]));
  const low = L.SOLIDS.find(s => s.flat && s.x0 === 206 && s.x1 === 226.5), slab = list.filter(q => q.m === BOX && near(q.d[8], low.x1 - low.x0) && near(q.d[10], 2.9) && q.d[1] < 2);
  assert.equal(slab.length, 1); assert.ok(near(slab[0].d[1] - slab[0].d[9] / 2, low.y0), 'the ceiling he sees is the one he knocks his head on');
});

test('who dies with his head on the shelf throws no second one', async () => {
  const { v, show } = await real(), domes = f => f.all.filter(q => q.m === SPH && q.d[3] === 3 && near(q.d[8], .56)).length;
  const die = (G, keys) => { for (let i = 0; i < 90 && !G.ev.some(e => e.type === 'die'); i++) step(G, keys(i)); assert.ok(G.p.dead > 0); };
  const G = shelved(3); show(G);
  Object.assign(G.p, { x: ONE.shelf.x[0], armour: 0, tHeld: false, inv: 0 });
  die(G, i => ({ throw: i % 2 === 0 })); assert.equal(G.flat?.st, 'shelf');
  v.events(G, {}); G.ev.length = 0;
  assert.equal(domes(show(G, 0)), 5, 'his own lies on its place, and no other flies off');
  // elsewhere the head flies off as ever
  const H = game(172, 7); show(H); Object.assign(H.p, { x: L.SPIKES[0].x0 + 1, y: L.SPIKES[0].y + .5, ground: false }); Object.assign(H.s, { x: H.p.x, y: H.p.y + 1.3 });
  die(H, () => ({})); v.events(H, {}); H.ev.length = 0;
  assert.equal(domes(show(H, 0)), 1);
});

test('the board that says where the head went never stands before the one coming home', () => {
  useAssets({ ids: {}, has: () => false });
  const { fronts } = built(), S = ONE.shelf, A = named(), own = 3;
  const part = createFlats(A), G = shelved(own, true, 190.8); picture(part, G, fronts, 3);
  delete G.flat; G.keep.eggs.push('collector'); G.s.st = 'back';
  const p = picture(part, G, fronts, 3, 188.5), board = [...p.add, ...p.late].filter(q => Math.abs(q.d[0] - S.x[own]) < .7 && q.d[1] < S.y - .3 && q.d[1] > 5.7 && q.d[2] > -.8);
  assert.equal(sign(p, A).length, 1); assert.ok(board.length >= 3, 'the board and its two irons');
  // the head flies at z 0 and is .56 through: nothing of the board reaches it
  for (const q of board) assert.ok(q.d[2] + q.d[10] / 2 * (q.m === BOX ? 1 : .1) < -.28, `the board at z ${q.d[2]}`);
});

test('the hatches are holes in the slates behind him: the trapdoor lying open, two rails standing out, warm light from below', () => {
  useAssets({ ids: {}, has: () => false });
  const { A, fronts } = built();
  for (const x of [198.8, 244.2]) {
    const p = picture(createFlats(A), game(x, 12.6), fronts, 2), q = p.add.filter(o => o.m === BOX && Math.abs(o.d[0] - x) < 2.6 && o.d[1] > 12.45 && o.d[1] < 15.5);
    assert.ok(q.length > 12, `a hatch at ${x}`);
    const reach = o => [0, 1, 2].reduce((s, i) => s + Math.abs(Q.rot(o.d.slice(4, 8), [0, 1, 2].map(j => (i === j ? o.d[8 + i] / 2 : 0)))[2]), o.d[2]);
    for (const o of q) assert.ok(reach(o) <= -.38, `a piece at ${o.d.slice(0, 3).map(v => v.toFixed(2))} reaches z ${reach(o).toFixed(2)}`);
    const top = o => o.d[1] + o.d[9] / 2, flush = o => top(o) < 12.72;
    // no box and no lid on end: what stands above the slates is the thin wood of a ladder, two rails of it
    const up = q.filter(o => !flush(o));
    for (const o of up) assert.ok([o.d[8], o.d[9], o.d[10]].sort((a, b) => a - b)[1] <= .08, `something stands on the roof at ${o.d.slice(0, 3).map(v => v.toFixed(2))}`);
    const rails = up.filter(o => o.d[9] > .5); assert.equal(rails.length, 2); assert.ok(rails.every(o => top(o) > 13.1 && Math.abs(o.d[0] - x) < .4));
    const hole = q.filter(o => flush(o) && o.d[8] > 1.2 && o.d[10] > 1.2 && Math.abs(o.d[0] - x) < .1 && Math.max(...o.d.slice(12, 15)) < .05);
    assert.equal(hole.length, 1, 'a dark opening');
    const flap = q.filter(o => flush(o) && (o.d[0] - x) * (x < 220 ? 1 : -1) > .9 && o.d[10] > 1.2).reduce((s, o) => s + o.d[8] * o.d[10], 0);
    assert.ok(flap > 1.6, `the trapdoor lies beside it, ${flap.toFixed(1)} of it`);
    const lit = q.filter(o => o.d[3] === 5 && o.d[15] > 0).sort((a, b) => b.d[2] - a.d[2]);
    assert.ok(lit.length >= 3 && lit.every(o => flush(o) && o.d[15] <= 1 && o.d[10] < .3), 'light in thin bands, none of it stands up');
    assert.ok(lit.every((o, i) => !i || o.d[15] < lit[i - 1].d[15]), 'deepest and warmest at the near rim');
  }
});

test('the husband in his frame is his own model, or pale without it: no red, and a black ribbon over a corner', () => {
  for (const ids of [{}, { husband: 905 }]) {
    const k = createKit(5, ids); buildQuarter(k, { ...assets(), ids }, L, false, true);
    const inside = k.list.filter(q => Math.abs(q.d[0] - 239.25) < .75 && Math.abs(q.d[1] - 8.3) < .9 && q.d[2] > -2.56 && q.d[2] < -2.36);
    assert.ok(inside.length > 4);
    assert.equal(inside.filter(q => q.d[12] > .25 && q.d[12] > 2 * q.d[13]).length, 0, 'red');
    const him = inside.filter(q => q.m === ids.husband);
    assert.equal(him.length, ids.husband ? 1 : 0);
    if (him.length) assert.ok(him[0].d[10] < .2 * him[0].d[8] && him[0].d[12] > him[0].d[13] && him[0].d[13] > him[0].d[14], 'flat, and in sepia');
    assert.ok(inside.some(q => q.m === BOX && Math.abs(q.d[0] - 239.25) > .35 && q.d[1] > 8.7 && q.d[8] > .5 && Math.abs(q.d[6]) > .3 && Math.max(...q.d.slice(12, 15)) < .02), 'the ribbon');
  }
});

const hollows = () => L.SOLIDS.filter(s => s.hollow);

test('solid stone stands behind every room, shaft and the cellar: no sky through a joint', () => {
  const { list } = built(), walls = list.filter(q => q.m === BOX && !q.d[4] && !q.d[6] && q.d[8] > 2 && q.d[9] > 2 && q.d[10] >= .15 && q.d[2] + q.d[10] / 2 <= -2.9);
  for (const h of hollows()) for (let x = h.x0 + .1; x < h.x1; x += .4) for (let y = -8; y < h.y1 - .7; y += .4)
    assert.ok(walls.some(w => Math.abs(x - w.d[0]) <= w.d[8] / 2 - w.d[11] && Math.abs(y - w.d[1]) <= w.d[9] / 2 - w.d[11]), `nothing behind ${x.toFixed(1)}, ${y.toFixed(1)}`);
});

test('on every step between the cellar and a roof the front that would cover him is open', () => {
  const steps = L.SOLIDS.filter(s => s.flat && s.x1 - s.x0 < 4 && s.y1 > -3 && s.y1 < 12.5 && L.NETS.some(n => s.x0 > n.room.x0 - 1.2 && s.x1 < n.behind.x1) && s.x1 - s.x0 > 1);
  assert.ok(steps.some(s => s.y1 === .8) && steps.some(s => s.y1 === 2.8), 'the steps of the shaft are among them');
  for (const s of steps) {
    const p = { x: (s.x0 + s.x1) / 2, y: s.y1 }, n = L.NETS.find(n => p.x > n.room.x0 - 1.2 && p.x < n.behind.x1 + .9);
    if (p.y + 1.6 > 1) assert.ok(insideFlats(L, p)?.[n.id], `he stands at ${p.x}, ${p.y} behind a shut front`);
  }
  for (let x = 202; x <= 234; x += .5) assert.ok(!insideFlats(L, { x, y: -3 })?.collector && !insideFlats(L, { x, y: -3 })?.wake, `the cellar floor at ${x} opens a flat`);
});
test('no two walls of the houses lie in one another', () => {
  const { list } = built(), back = list.filter(q => q.m === BOX && q.d[3] === 12 && q.d[10] > 2.5 && hollows().some(h => within(q.d[0], h)));
  assert.ok(back.length > 10);
  const over = (a, b, i) => Math.min(a[i] + a[8 + i] / 2, b[i] + b[8 + i] / 2) - Math.max(a[i] - a[8 + i] / 2, b[i] - b[8 + i] / 2);
  for (let i = 0; i < back.length; i++) for (let j = i + 1; j < back.length; j++) {
    const a = back[i].d, b = back[j].d;
    assert.ok(!(near(a[2] + a[10] / 2, b[2] + b[10] / 2, .005) && over(a, b, 0) > .05 && over(a, b, 1) > .05), `walls at ${a[0].toFixed(1)},${a[1].toFixed(1)} and ${b[0].toFixed(1)},${b[1].toFixed(1)}`);
  }
});

test('the flats leave the rest of the quarter as it looks without them', () => {
  const rest = level => { const k = createKit(5, {}), out = buildQuarter(k, assets(), level, false, true); return [...k.list.map(q => q.d), ...out.glows.map(o => [o.x, o.y, o.z, o.r])].filter(d => d[0] < 163 || d[0] > 256).map(d => d.map(v => v.toFixed(3)).join()); };
  const plain = { ...L, NETS: [], SOLIDS: L.SOLIDS.map(s => ({ ...s, flat: false, hollow: false })) };
  const a = rest(plain), b = rest(L);
  assert.equal(b.length, a.length);
  assert.equal(a.filter((v, i) => v !== b[i]).length, 0, 'pieces that look different');
});

test('the camera glides when the head is his again, on a narrow window too', async () => {
  const { v, show } = await real('high', 1440, 1080);
  for (const own of [0, 4]) {
    const G = shelved(own, true, own ? 183 : 194.3); show(G, 200);
    delete G.flat; G.keep.eggs.push('collector'); G.s.st = 'back';
    let x = v.cam.x, most = 0;
    for (let i = 0; i < 60; i++) { v.update(G, 1 / 60); most = Math.max(most, Math.abs(v.cam.x - x)); x = v.cam.x; }
    assert.ok(most < .25, `own ${own}: the camera steps ${most.toFixed(2)} in one tick`);
    G.keep.eggs.pop();
  }
});

test('the flats are in the picture, and draws are not above the vault (575 high, 495 low)', async () => {
  for (const [tier, limit] of [['high', 575], ['low', 495]]) {
    const { R, show } = await real(tier);
    const front = h => f => f.front.filter(q => within(q.d[0], h)).length > 20;
    const resident = f => f.all.some(q => q.m === BOX && q.d[3] === 8 && near(q.d[12], .13) && near(q.d[13], .12) && near(q.d[14], .16));
    const blue = f => { for (let i = 0; i < f.lc.length; i += 3) if (f.lc[i + 2] > 2 * f.lc[i] && f.lc[i + 2] > .5) return true; return false; };
    for (const [name, G, there] of [['gap 1 from the roof', game(170, 12.6), front(hollows()[0])], ['gap 2 from the roof', game(212, 12.6), front(hollows()[1])],
      ['flat 1', shelved(3), f => skulls(f.all).length === 5], ['flat 2', game(233, 5, { id: 'wake', st: 'run', x: 236, d: -1, hits: 0, t: 1, rise: 0, ready: true }), resident], ['cellar', game(214, -3), blue]]) {
      const f = show(G);
      assert.ok(there(f), `${name}: what the flats draw is there`);
      const n = R.stats().draws; assert.ok(n > 20 && n <= limit, `${name}, ${tier}: ${n} draws`);
    }
  }
});
