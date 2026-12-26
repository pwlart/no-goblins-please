import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LEVELS } from '../src/sim/levels/index.js';
import { create, step, DT } from '../src/sim/sim.js';
import { bot } from '../src/sim/bot.js';
import { setGod } from '../src/sim/spot.js';
import { newKeep } from '../src/sim/keep.js';
import { worksCamera, thiefMark, markTop, STEP, GROW } from '../src/view/works-cam.js';

const WORKS = LEVELS.works, keep = () => ({ ...newKeep(), area: 'works', chain: true });
const still = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const ASPECTS = [['16:9', 16 / 9], ['4:3', 4 / 3]];
const mulberry = a => () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

const inside = (cam, asp, x, y) => Math.abs(x - cam.x) <= cam.z * asp / 2 - .2 && Math.abs(y - cam.y) <= cam.z / 2 - .1;
// What the player has to see in the round he is in.
function must(G) {
  const c = G.chase; if (!c || G.p.dead) return null;
  if (c.r === 1) return c.st === 'run' ? [[c.nib.x, c.nib.y + .2], [c.nib.x, c.nib.y + 1.1]] : null; // on the rail the way leads on
  if (c.r === 2) return c.st === 'end' ? null : G.L.CHASE.spots.flatMap(o => [[o.x - .3, o.y], [o.x + .3, o.y + 1]]);
  const g = c.ghost; return g ? [[g.x, g.y], [g.x, g.y + .5]] : null;
}
// The camera beside the rules, a picture every tick, as the shell drives it. seen: ticks in, ticks all, by round.
function watch(asp, seen = {}) {
  let cam = null;
  return {
    seen, get cam() { return cam; },
    tick(G) {
      if (G.ev.some(e => e.type === 'respawn' || e.type === 'rescue')) cam = null;
      const was = cam; cam = worksCamera(cam, G, asp, DT);
      if (was && Math.abs(G.p.x - was.px) < 4) {
        const k = cam.z / was.z, d = Math.hypot(cam.x - was.x, cam.y - was.y);
        assert.ok(k <= GROW ** DT + 1e-9 && k >= GROW ** -DT - 1e-9, `height ${was.z} -> ${cam.z} at ${G.p.x.toFixed(1)}`);
        assert.ok(d <= STEP + 1e-9, `moved ${d} at ${G.p.x.toFixed(1)}`);
      }
      if (G.p.dead || G.phase !== 'play') return;
      const count = (key, ok) => { const s = seen[key] ??= [0, 0]; s[0] += ok ? 1 : 0; s[1]++; };
      count('hero', inside(cam, asp, G.p.x, G.p.y + .1) && inside(cam, asp, G.p.x, G.p.y + 1.6));
      const m = must(G); if (m) count(`round ${G.chase.r}`, m.every(([x, y]) => inside(cam, asp, x, y)));
    },
  };
}
function play(G, w, what) {
  for (let n = 0; n < 60 * 300 && G.phase !== 'end'; n++) { step(G, bot(G)); w.tick(G); }
  assert.equal(G.phase, 'end', `${what}: at ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)}`);
}
function judge(seen, least, what) {
  for (const [key, [ok, all]] of Object.entries(seen)) assert.ok(ok / all >= least, `${what} ${key}: in the picture ${ok} of ${all} ticks`);
}

for (const [name, asp] of ASPECTS) test(name === '16:9' ? 'works camera at 16:9: the whole works, Klapper and each round in the picture' : 'works camera at 4:3: the whole works, Klapper and each round in the picture', t => {
  for (const seed of [1, 2]) {
    const w = watch(asp); play(create({ area: 'works', seed, keep: keep() }), w, `seed ${seed}`);
    t.diagnostic(`seed ${seed}: ${Object.entries(w.seen).map(([k, [a, b]]) => `${k} ${(a / b * 100).toFixed(2)} % of ${b}`).join(', ')}`);
    assert.deepEqual(Object.keys(w.seen).sort(), ['hero', 'round 1', 'round 2', 'round 3']);
    judge(w.seen, .99, `seed ${seed}`);
  }
});

// How far his middle stands inside the picture, seen as the shell draws it: both shapes, a picture every tick (60 fps) and
// every other one (30 fps), all four beside one run of the rules.
function margins() {
  const eyes = ASPECTS.flatMap(([name, asp]) => [1, 2].map(every => ({ name: `${name} at ${60 / every} fps`, asp, every, cam: null, n: 0, x: Infinity, y: Infinity, atX: '', atY: '' })));
  return { eyes, tick(G) {
    const fresh = G.ev.some(e => e.type === 'respawn' || e.type === 'rescue');
    for (const e of eyes) {
      if (fresh) e.cam = null;
      if (++e.n % e.every) continue;
      const was = e.cam, c = e.cam = worksCamera(e.cam, G, e.asp, DT * e.every), p = G.p; if (p.dead || G.phase !== 'play') continue;
      const x = c.z * e.asp / 2 - Math.abs(p.x - c.x), y = c.z / 2 - Math.abs(p.y + .8 - c.y), at = `${p.x.toFixed(1)},${p.y.toFixed(1)} round ${G.chase?.r} ${G.chase?.st}`;
      if (x < e.x) { e.x = x; e.atX = at; } if (y < e.y) { e.y = y; e.atY = at; }
      // Faster than STEP only for him: then he stands just at the unit.
      if (was && Math.abs(p.x - was.px) < 4) assert.ok(Math.hypot(c.x - was.x, c.y - was.y) <= STEP * e.every + 1e-9 || x <= 1 + 1e-9 || y <= 1 + 1e-9, `${e.name}: a step without need at ${at}`);
    }
  } };
}
const held = (m, t, what) => {
  t.diagnostic(`${what}: ${m.eyes.map(e => `${e.name} ${e.x.toFixed(2)} / ${e.y.toFixed(2)}`).join(', ')}`);
  for (const e of m.eyes) { assert.ok(e.x >= 1 - 1e-9, `${what}, ${e.name}: ${e.x.toFixed(2)} from the side edge at ${e.atX}`); assert.ok(e.y >= 1 - 1e-9, `${what}, ${e.name}: ${e.y.toFixed(2)} from the top or bottom edge at ${e.atY}`); }
};

test('works camera: his middle stays a unit inside the picture, on every picture of the whole works, at 60 and 30 fps', t => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const m = margins(); play(create({ area: 'works', seed, keep: keep() }), m, `seed ${seed}`);
    held(m, t, `seed ${seed}`);
  }
});

// Falls: wild keys from every checkpoint, down into what is under the wheels too.
test('works camera: his middle stays a unit inside the picture in falls faster than the camera', t => {
  const m = margins();
  for (let check = 0; check < WORKS.CHECK.length; check++) for (const seed of [1, 2]) {
    const r = mulberry(check * 100 + seed), G = create({ area: 'works', seed, check, keep: keep() }); let keys = {};
    for (let n = 0; n < 60 * 40 && G.phase !== 'end'; n++) { if (n % 20 === 0) keys = { l: r() < .45, r: r() < .45, u: r() < .15, d: r() < .15, jump: r() < .45, throw: r() < .35 }; step(G, { ...still, ...keys }); m.tick(G); }
    for (const e of m.eyes) e.cam = null;
  }
  held(m, t, 'wild');
});

test('works camera: somebody clumsy in the middle of each round, then on', t => {
  const all = {}, m = margins();
  for (const round of [1, 2, 3]) for (const [name, asp] of ASPECTS) {
    const check = WORKS.CHECK.findIndex(c => c.chase === round);
    for (const seed of [1, 2]) {
      const r = mulberry(round * 100 + seed), G = create({ area: 'works', seed, check, keep: keep() }), w = watch(asp);
      for (let n = 60 + r() * 300; n > 0; n--) { step(G, bot(G)); w.tick(G); m.tick(G); }
      let keys = {};
      for (let n = 0; n < 420 && G.phase === 'play'; n++) { if (n % 20 === 0) keys = { l: r() < .55, r: r() < .3, jump: r() < .35, throw: r() < .4 }; step(G, { ...still, ...keys }); w.tick(G); m.tick(G); }
      for (let n = 0; n < 300 && (!G.p.ground || G.p.dead); n++) { step(G, still); w.tick(G); m.tick(G); }
      play(G, { tick(G) { w.tick(G); m.tick(G); } }, `round ${round} seed ${seed}`);
      for (const [k, [a, b]] of Object.entries(w.seen)) { const s = all[`${name} ${k}`] ??= [0, 0]; s[0] += a; s[1] += b; }
    }
  }
  t.diagnostic(Object.entries(all).map(([k, [a, b]]) => `${k} ${(a / b * 100).toFixed(2)} %`).join(', '));
  // These random keys outrun the slow zoom now and then: 88 % at the least. Somebody who walks back all the way loses more (the
  // thief gets farther than the widest picture holds: about 75 % at 4:3 in round 1); the marker at the edge then points to him.
  for (const [k, [a, b]] of Object.entries(all)) assert.ok(a / b >= (k.endsWith('hero') ? .99 : .85), `clumsy ${k}: ${a} of ${b}`);
  held(m, t, 'clumsy');
});

// From where he stands before a wheel, the ring he bites next: the one that stands at its left (at the relic, the top one).
test('works camera: from every checkpoint and ledge at the wheels the next ring is in the picture', () => {
  const spots = [[148.5, 152.4, 10, 'w1', 2], [177.8, 187.8, 14, 'w2', 2], [203.8, 206.8, 30.2, 'w2', 1]];
  const G = create({ area: 'works', check: LEVELS.works.CHECK.findIndex(c => c.name === 'wheel'), keep: { ...newKeep(), area: 'works', chain: true } });
  step(G, {});
  for (const asp of [16 / 9, 4 / 3]) for (const [x0, x1, y, id, side] of spots) {
    const w = LEVELS.works.WHEELS.find(w => w.id === id), a = Math.PI / 2 * side, ring = { x: w.x + w.r * Math.cos(a), y: w.y + w.r * Math.sin(a) };
    for (let x = x0; x <= x1; x += .2) {
      Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, ground: true });
      const c = worksCamera(null, G, asp, DT);
      assert.ok(Math.abs(ring.x - c.x) <= c.z * asp * .5 - .5 && Math.abs(ring.y - c.y) <= c.z * .5 - .5, `ring of ${id} out of the picture from ${x.toFixed(1)},${y} at ${asp.toFixed(2)}`);
    }
  }
});

test('works camera: the two limits of the brief', () => { assert.equal(STEP, .3); assert.equal(GROW, 1.4); });

test('works camera: a thief outside the picture is marked at its edge, on his side, in rounds 1 and 3 only', () => {
  const G = create({ area: 'works', check: WORKS.CHECK.findIndex(c => c.chase === 1), keep: keep() }), asp = 16 / 9, cam = { x: 300, y: 16, z: 9 };
  step(G, still);
  const mark = (r, st, x, ghost) => { Object.assign(G.chase, { r, st, ghost: ghost === undefined ? null : { x: ghost, y: 17 } }); G.chase.nib.x = x; G.chase.nib.y = 14; return thiefMark(cam, G, asp); };
  assert.equal(mark(1, 'run', 305), null, 'in the picture');
  assert.equal(mark(1, 'run', 320).side, 1); assert.equal(mark(1, 'run', 280).side, -1);
  assert.ok(mark(1, 'run', 320).y >= .2 && mark(1, 'run', 320).y <= .78);
  assert.equal(mark(1, 'roll', 320), null); assert.equal(mark(2, 'hide', 320), null);
  assert.equal(mark(3, 'run', 305, 320).side, 1); assert.equal(mark(3, 'run', 320, 302), null, 'it is the ghost that counts');
  assert.equal(mark(3, 'hand', 320), null, 'no ghost left');
  G.p.dead = 1; assert.equal(mark(1, 'run', 320), null);
});

test('works camera: with touch buttons the marker stays above all of them', () => {
  assert.equal(markTop(.7, false), '70.0%'); assert.equal(markTop(.7, true), 'min(70.0%, calc(100% - 190px))');
  const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8'), size = +page.match(/\.k \{[^}]*height: (\d+)px/)[1];
  const tops = [...page.matchAll(/class="k" data-k="\w+" style="([^"]*)"/g)].map(m => +(m[1].match(/bottom:(\d+)px/)?.[1] ?? 22) + size + 2);
  assert.equal(tops.length, 6); assert.ok(Math.max(...tops) <= 190 - 20, `a button reaches ${Math.max(...tops)} px up; the marker's lower half needs 20`);
});

test('works camera: a jump he did not make is not glided across', () => {
  const G = create({ area: 'works', seed: 1, keep: keep() }); let cam = null;
  for (let n = 0; n < 60; n++) { step(G, still); cam = worksCamera(cam, G, 16 / 9, DT); }
  setGod(G, true); Object.assign(G.p, { x: 215, y: 14, base: 14 }); setGod(G, false);
  cam = worksCamera(cam, G, 16 / 9, DT);
  assert.ok(Math.abs(cam.x - G.p.x) < 6, `${cam.x} for ${G.p.x}`);
});
