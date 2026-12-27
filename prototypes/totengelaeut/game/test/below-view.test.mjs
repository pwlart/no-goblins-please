// The picture of a stretch below, without a browser: who draws its solids, that the cemetery above is built as before,
// and that what is drawn follows the state of the rules.
import test from 'node:test';
import assert from 'node:assert/strict';
import { create, sync } from '../src/sim/sim.js';
import { newKeep } from '../src/sim/keep.js';
import { LEVELS, level } from '../src/sim/levels/index.js';
import { cemetery } from '../src/sim/levels/cemetery.js';
import { createKit } from '../src/render/kit.js';
import { BOX, CYL, SPH } from '../src/render/meshes.js';
import { buildWorld, openSky } from '../src/view/world.js';
import { belongs, buildBelow, createBelow, BOARDS } from '../src/view/below.js';
import { T, setLang } from '../src/texts.js';

const dug = LEVELS.cemetery, plain = level(cemetery), pit = dug.BELOW[0].pit;
const assets = () => ({ ids: {}, size: {}, plane: {}, has: () => false });
const built = L => { const k = createKit(5, {}), out = buildWorld(k, assets(), L); return { list: k.list, ...out }; };
const shaft = x => x > pit.x0 - 1.5 && x < pit.x1 + 1.5;

test('every solid a stretch adds is the stretch\'s, and none of the cemetery\'s own', () => {
  const added = dug.SOLIDS.filter(s => !cemetery.SOLIDS.includes(s) && !s.hid && !s.hollow); // those are the secrets'
  assert.ok(added.length > 20);
  assert.deepEqual(added.filter(s => !belongs(dug, s)), []);
  assert.deepEqual(cemetery.SOLIDS.filter(s => belongs(dug, s)), []);
});

test('above ground the cemetery is built as before the pit was dug', () => {
  // a stray solid of the stretch dressed by world.js would shift every random number after it
  // The big mausoleum's own pieces are lifted out of the static world, to be drawn with its front gone (view/deep.js).
  const { room, door } = dug.DEEP.tomb, tomb = d => d[0] > door.x0 - .5 && d[0] < room.x1 + .5 && d[1] < 9 && d[2] > -2;
  const above = w => w.list.filter(({ d }) => d[1] > -9 && !(shaft(d[0]) && d[1] < .5) && !tomb(d));
  const a = built(dug), b = built(plain);
  assert.ok(a.hollow.whole.length > 0 && b.hollow === null);
  const x = above(a).map(e => JSON.stringify(e)), y = above(b).map(e => JSON.stringify(e));
  // compared piece by piece: assert.deepEqual on two whole worlds takes minutes to print its difference
  const odd = x.findIndex((e, i) => e !== y[i]); assert.equal(odd, -1, `piece ${odd}: ${x[odd]} instead of ${y[odd]}`); assert.equal(x.length, y.length);
  assert.deepEqual(a.flames, b.flames);
  assert.deepEqual(a.lamps.filter(l => !shaft(l.x)), b.lamps.filter(l => !shaft(l.x)));
});

test('what a stretch builds stays below ground or in the shaft of its pit, and lies in a storey of its own', () => {
  const k = createKit(5, {}); buildBelow(k, assets(), dug);
  assert.ok(k.list.length > 100);
  for (const { d, u } of k.list) if (d[1] < -9) assert.equal(u, true, `at ${d[0]}, ${d[1]}`); else assert.ok(shaft(d[0]), `seen from above at ${d[0]}, ${d[1]}`);
  assert.equal(openSky(dug.MARKS, { x: 30, y: -19 }), 0);
  assert.equal(openSky(dug.MARKS, { x: 30, y: 0 }), 1);
});

// One picture of the trial: what is drawn, by sink and shape.
function picture(eggs, glow) {
  const G = create({ keep: { ...newKeep(), eggs } }), add = [], late = [];
  G.below = { id: 'trial', look: 0, open: 0, glow };
  const view = createBelow(assets()); // drawn a few times: the stones take a seventh of a second to come up
  for (const t of [1, 1.1, 1.2]) { add.length = late.length = 0; view.draw(G, { add: (m, d) => add.push({ m, d }), late: (m, d) => late.push({ m, d }), P: [], lights: [], t, cam: { x: 29, y: -17.5, z: 6.2 } }); }
  return { G, add, late, all: [...add, ...late] };
}

test('ghost stones stand on the water only while the rules say so; before that only their outlines, below it', () => {
  const water = dug.WATERS.find(w => w.x0 === dug.BELOW[0].ghosts.x0).y;
  for (const glow of [0, 1, .2]) {
    const { G, all } = picture([], glow), stones = G.solids.filter(s => s.ghost);
    assert.equal(stones.length, 3);
    for (const s of stones) {
      const near = all.filter(({ d }) => d[0] > s.x0 - .2 && d[0] < s.x1 + .2 && d[2] > -1 && d[1] < s.y1 + .1 && d[1] > s.y1 - 2);
      const slab = near.filter(({ m, d }) => m === BOX && d[8] > .8 && Math.abs(d[1] + d[9] / 2 - s.y1) < .12);
      if (glow) assert.equal(slab.length, 1, `glow ${glow}: a top to stand on`);
      else { assert.equal(near.filter(({ m }) => m === BOX).length, 0); assert.ok(near.filter(({ m, d }) => m === CYL && d[1] < water).length >= 6, 'an outline under the surface'); }
    }
  }
});

test('the porter hangs on his grate until he is looked at, and is gone up into the vault afterwards', () => {
  const g = dug.BELOW[0].gaze, face = p => p.all.filter(({ m, d }) => m === SPH && Math.abs(d[0] - g.x) < 1 && Math.abs(d[1] - g.y) < .9 && d[2] > 0);
  assert.ok(face(picture([], 0)).length > 8);
  assert.equal(face(picture(['porter'], 0)).length, 0);
});

test('the three signs of the trial have their words in both languages', () => {
  for (const lang of ['de', 'en']) {
    setLang(lang);
    for (const [, key] of BOARDS) { const lines = T(key); assert.ok(Array.isArray(lines) && lines.length && lines.every(l => l.length > 3), `${lang} ${key}`); }
  }
  setLang('de');
});

// One view on one game, picture after picture with the clock running, as it is played: what a latch of the view would hide.
function stage() {
  const G = create({ keep: newKeep() }), view = createBelow(assets()); let t = 0;
  const shot = (frames = 1) => { let add, late; for (let i = 0; i < frames; i++) { add = []; late = []; t += 1 / 60; view.draw(G, { add: (m, d) => add.push({ m, d }), late: (m, d) => late.push({ m, d }), P: [], lights: [], t, cam: { x: 33, y: -13, z: 16 } }); } return { add, late, all: [...add, ...late] }; };
  const eggs = (...ids) => { G.keep.eggs = ids; sync(G); };
  return { G, view, shot, eggs };
}
const mid = s => (s.x0 + s.x1) / 2, near = (a, b, e = .01) => Math.abs(a - b) < e;

test('the coffin boards are drawn only while the ladder is there, also when it is taken away and given again', () => {
  const { G, shot, eggs } = stage(), ladder = G.solids.filter(s => s.grows === 'ladder-trial');
  const boards = p => ladder.filter(s => p.add.some(({ m, d }) => m === BOX && d[3] === 6 && near(d[0], mid(s)) && near(d[8], s.x1 - s.x0) && near(d[1] + .16, s.y1, .02))).length;
  assert.ok(ladder.length > 6);
  assert.equal(boards(shot(5)), 0);
  eggs('ladder-trial'); assert.equal(boards(shot(120)), ladder.length);
  eggs(); assert.equal(boards(shot()), 0);
  eggs('ladder-trial'); assert.ok(boards(shot(2)) < ladder.length, 'let down again, one after the other'); assert.equal(boards(shot(120)), ladder.length);
});

test('a grate is drawn exactly while it is shut, also when it is shut again in the same game', () => {
  const { G, shot, eggs } = stage(), grates = ['porter', 'ladder-trial'].map(id => G.solids.find(s => s.door === id));
  const bars = (p, s) => p.add.filter(({ m, d }) => m === BOX && d[3] === 4 && near(d[0], mid(s), .1) && d[9] > .5).length;
  for (const s of grates) assert.ok(bars(shot(5), s) >= 5, s.door + ' shut');
  eggs('porter', 'ladder-trial'); const open = shot(120); for (const s of grates) assert.equal(bars(open, s), 0, s.door + ' open');
  eggs(); const shut = shot(); for (const s of grates) { assert.equal(s.off, false); assert.ok(bars(shut, s) >= 5, s.door + ' shut again'); }
});

// the three stones and, in a picture, the top of the slab one stands on
const slabTop = (p, s) => { const e = p.late.find(({ m, d }) => m === BOX && near(d[8], s.x1 - s.x0) && near(d[9], .15) && near(d[0], mid(s))); return e && e.d[1] + e.d[9] / 2; };

test('ghost stones come up from under the surface onto it, no box inside out on the way', () => {
  const { G, shot } = stage(), s = G.solids.find(q => q.ghost);
  G.below = { id: 'trial', look: 0, open: 0, glow: 0 }; assert.equal(slabTop(shot(30), s), undefined);
  G.below.glow = .9; const tops = [];
  for (let i = 0; i < 14; i++) { const p = shot(); tops.push(slabTop(p, s)); for (const { m, d } of p.all) if (m === BOX) assert.ok(d[9] > 0, `frame ${i}: a box ${d[9]} high`); }
  assert.ok(tops[0] <= s.y1 - .1, `starts a hand's breadth low, not at ${tops[0]}`);
  assert.ok(tops.every((v, i) => !i || v >= tops[i - 1] - 1e-9), tops.join(' '));
  assert.ok(near(tops.at(-1), s.y1), `ends on the rules' top, not at ${tops.at(-1)}`);
});

test('running out, the stones flicker and sink, and only the glow says when', () => {
  const { G, shot } = stage(), s = G.solids.find(q => q.ghost);
  G.below = { id: 'trial', look: 0, open: 0, glow: .9 };
  const at = glow => { G.below.glow = glow; const p = shot(20); return { top: slabTop(p, s), edge: p.late.find(({ m, d }) => m === CYL && near(d[12], .8) && d[0] > s.x0 && d[0] < s.x1).d[15] }; };
  const full = at(.9), bright = at(.26), dim = at(.2), again = at(.26);
  assert.ok(near(full.top, s.y1));
  assert.ok(dim.top < bright.top && bright.top < full.top - .05, 'sinking');
  assert.ok(dim.edge < bright.edge / 2, 'flickering');
  assert.deepEqual(again, bright);
});

test('the porter goes up in one piece and nothing of him shows on the deck above', () => {
  const { G, shot, eggs } = stage(), g = dug.BELOW[0].gaze, deck = -15.4, ceiling = -16;
  const porter = p => p.all.filter(({ m, d }) => (m === SPH || m === BOX || m === CYL) && near(d[0], g.x + .16, .9) && d[2] > 0 && d[2] < 1.15 && d[1] > -18);
  shot(5); eggs('porter'); let hung = 0;
  for (let i = 0; i < 100; i++) {
    const parts = porter(shot());
    for (const { d } of parts) assert.ok(d[1] + d[9] / 2 <= deck + 1e-6, `frame ${i}: up to ${d[1] + d[9] / 2}`);
    const tache = parts.find(({ m, d }) => m === SPH && near(d[8], .5) && d[1] - d[9] / 2 < ceiling);
    if (tache) { hung++; assert.ok(parts.some(({ m, d }) => m === SPH && near(d[8], 1.16) && d[1] + d[9] / 2 >= tache.d[1] + tache.d[9] / 2), `frame ${i}: a moustache without its face`); }
  }
  assert.ok(hung > 40);
  assert.equal(porter(shot()).filter(({ m }) => m === SPH).length, 0);
});

test('the black water covers the jump with a dark wave from where he went under to the bank, gone before he can steer', () => {
  const { G, view, shot } = stage(), w = G.L.WATERS.find(q => q.back);
  G.below = { id: 'trial', look: 0, open: 0, glow: 0 };
  Object.assign(G.p, { x: 24, y: -20 }); shot(3);
  Object.assign(G.p, { x: w.back.x, y: w.back.y }); G.ev = [{ type: 'rinse', x: w.back.x, y: w.back.y }]; view.events(G, () => {});
  const dark = p => p.late.filter(({ m, d }) => m === SPH && d[3] === 0 && d[2] > 1.3 && d[12] < .02), first = dark(shot());
  for (const [x, top] of [[24, -18.5], [28, -18.5], [w.back.x, w.back.y + 1.7]]) assert.ok(first.some(({ d }) => near(d[0], x, .6) && d[1] + d[9] / 2 > top && d[1] - d[9] / 2 < w.back.y), `covered at ${x}`); // him in the water, and him on the bank
  assert.equal(dark(shot(35)).length, 0);
});
