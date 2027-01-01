// Madame Splint and the crossing hearse as pictures, without a browser: the boxes that are drawn against the boxes that hurt,
// and the camera against everything it has to show. Literal test names: the runner cuts this file into parts.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Q } from '../src/math.js';
import { create, step, DT } from '../src/sim/sim.js';
import { newKeep } from '../src/sim/keep.js';
import { LEVELS } from '../src/sim/levels/index.js';
import { bot } from '../src/sim/bot.js';
import { SPLINT } from '../src/sim/splint.js';
import { createSplint } from '../src/view/splint.js';
import { useAssets } from '../src/view/actors.js';
import { KEYS, dice, put } from './splint-hand.mjs';

const { quarter } = LEVELS, M = quarter.MARKS.splint;
// The natural boxes of the models, 1 high: half width, half length (the coffin: its full sizes).
const SHAPE = { hearse: [.39, .79], horse: [.21, .49] };
const A = { has: () => true, ids: new Proxy({}, { get: (o, n) => n }), size: { coffin: [3.4, 1, 1.94] } };
useAssets(A);

// One picture: every instance of a model, and what is pushed besides.
function picture(splint, G, cam, asp) {
  const seen = [], add = (mesh, v) => { if (v.some(n => Number.isNaN(n))) assert.fail(`not a number in a picture: ${mesh} ${v}`); if (typeof mesh === 'string') seen.push({ n: mesh, p: v.slice(0, 3), q: v.slice(4, 8), s: v.slice(8, 11) }); };
  splint.draw(G, { add, late: add, P: [], lights: [], a: 1, cam, asp });
  return seen;
}
// What an instance of hearse or horse covers in the picture, on the plane the rules are in, seen from the lens.
function covers(i, cam) {
  const dist = cam.z / (2 * Math.tan(.28)), eye = [cam.x, cam.y + .07 * cam.z, dist], [w, l] = SHAPE[i.n];
  const half = [0, 1, 2].map(k => [[w * i.s[0], 0, 0], [0, i.s[1] / 2, 0], [0, 0, l * i.s[2]]].reduce((sum, v) => sum + Math.abs(Q.rot(i.q, v)[k]), 0));
  const up = Q.rot(i.q, [0, i.s[1] / 2, 0]), mid = i.p.map((v, k) => v + up[k]), f = dist / (dist - mid[2]);
  return { x0: eye[0] + (mid[0] - half[0] - eye[0]) * f, x1: eye[0] + (mid[0] + half[0] - eye[0]) * f, y0: eye[1] + (mid[1] - half[1] - eye[1]) * f, y1: eye[1] + (mid[1] + half[1] - eye[1]) * f, back: i.p[2] - half[2], front: i.p[2] + half[2] };
}

for (const [i, name] of [[0, 'first'], [1, 'second']]) {
  test(`the ${name} crossing hearse is in the street for exactly the ticks in which it hurts, and fills its stretch`, () => {
    const c = quarter.CROSSINGS[i], G = create({ area: 'quarter', check: 5, keep: { ...newKeep(), area: 'quarter', chain: true } }), splint = createSplint(A);
    const cam = { x: c.x0 + 2, y: c.y + 2.2, z: 9 };
    put(G, c.x - 1, c.y); G.crossed.fill(2); G.cross = { i, t: 0 };
    let hurting = 0, drawn = 0;
    for (let n = 0; n < 240; n++) {
      // He stands in front of the stretch and feels nothing; whether it would hurt is read off its clock, as hearse.js does.
      const t = G.cross ? G.cross.t + DT : null, hurts = t !== null && t >= c.warn;
      step(G, KEYS); splint.update(G, DT);
      for (const e of G.ev) splint.event(G, e, new Proxy({}, { get: () => () => {} }));
      // The team that crosses: broadside, and out of the fronts.
      const team = picture(splint, G, cam, 16 / 9).filter(s => SHAPE[s.n]).map(s => covers(s, cam)).filter(b => b.back > -3.2);
      if (!hurts) { if (t === null || t < c.warn - .25) assert.equal(team.length, 0, `in the street without hurting, tick ${n}, ${t}`); continue; }
      hurting++; assert.ok(team.length >= 3, `hurts and is not there, tick ${n}, ${t}`); drawn++;
      const x0 = Math.min(...team.map(b => b.x0)), x1 = Math.max(...team.map(b => b.x1)), y1 = Math.max(...team.map(b => b.y1));
      assert.ok(Math.abs(x0 - c.x0) < .7 && Math.abs(x1 - c.x1) < .7, `covers ${x0.toFixed(2)}..${x1.toFixed(2)} of ${c.x0}..${c.x1}`);
      assert.ok(y1 > c.y + 3 && y1 < c.y + 4.4, `its top is at ${(y1 - c.y).toFixed(2)}`);
      assert.ok(team.every(b => b.front < .2), 'it comes in front of him'); // his body reaches .3 and more to either side of his lane
    }
    assert.ok(hurting >= c.live / DT && drawn === hurting, `${drawn} of ${hurting}`);
  });
}

// A whole fight: the bot's keys for a share `bots` of the ticks, anything for the rest. 1 the bot, .8 a clumsy hand, 0 a wild one,
// -1 runs straight into the arena and on. check: where he starts.
function fight(seed, bots, each, check = 12) {
  const G = create({ area: 'quarter', check, keep: { ...newKeep(), area: 'quarter', chain: true } }), r = dice(seed);
  let hold = 0, inp = KEYS;
  for (let n = 0; n < 9000 && G.boss?.st !== 'done'; n++) {
    let keys = bot(G);
    if (bots < 0 && G.boss?.st !== 'done' && !G.p.dead) keys = G.boss?.act === 'horn' && G.p.x < 689 ? { r: true } : keys;
    if (bots >= 0 && bots < 1 && G.boss?.st === 'fight') {
      if (hold-- <= 0) { hold = 4 + r() * 30 | 0; inp = { l: r() < .3, r: r() < .3, u: r() < .3, d: r() < .15, jump: r() < .25, throw: r() < .4 }; }
      if (r() >= bots) keys = { ...inp, throw: inp.throw && n % 20 < 12 };
    }
    step(G, { ...KEYS, ...keys }); each(G, n);
  }
  return G;
}

test('coach and coffins are drawn where their rules have them, for as long as they are there', () => {
  const splint = createSplint(A), cam = { x: 696, y: -5, z: 14 }; let charges = 0, coffins = 0;
  for (const [seed, bots] of [[1, 1], [7, .8]]) fight(seed, bots, G => {
    splint.update(G, DT);
    const b = G.boss; if (!b || b.st !== 'fight') return;
    const seen = picture(splint, G, cam, 16 / 9);
    const coach = seen.find(s => s.n === 'hearse'); assert.ok(coach, 'no coach');
    assert.ok(Math.abs(coach.p[0] - b.x) < .05, `coach drawn at ${coach.p[0]}, rules ${b.x}`);
    assert.ok(Math.abs(coach.s[2] * SHAPE.hearse[1] - SPLINT.coach) < .2, `coach ${coach.s[2] * SHAPE.hearse[1] * 2} long`);
    if (b.act === 'charge') charges++;
    const onRoad = seen.filter(s => s.n === 'coffin' && Math.abs(s.p[2] + .05) < .02);
    assert.equal(onRoad.length, b.cargo.length, 'coffins drawn and coffins that hurt');
    for (const c of b.cargo) { coffins++; assert.ok(onRoad.some(s => Math.abs(s.p[0] - c.x) < .1 && Math.abs(s.s[0] * A.size.coffin[0] - SPLINT.half * 2) < .05), `no coffin at ${c.x}`); }
  });
  assert.ok(charges > 200 && coffins > 100, `${charges} ${coffins}`);
});

// The camera: what frame() asks, with the height taken by the view's own glide(), the rest glided to as view.js glides, and
// keep() after it. The fight's height is steady: it never changes by more than a third in a second, the way to her gate
// included, draws back and comes in again at most once for a charge, and a charge is seen with all of her road, him no
// smaller than the given pixels at 1080. Its middle never jumps, and the first warning of a life is seen: both flashes of the
// lamps of her who waits behind the far door.
const usual = p => p.x + p.f * 1.35 + Math.max(-6.2, Math.min(6.2, p.vx)) * .2; // the view's own middle and height in a street
// Is the point inside the picture, seen from the lens?
function inView(cam, asp, x, y, z = 0) {
  const t = Math.tan(.28), dist = cam.z / (2 * t), ey = cam.y + .07 * cam.z, l = Math.hypot(ey - cam.y, dist), fy = (cam.y - ey) / l, fz = -dist / l;
  const dy = y - ey, dz = z - dist, depth = dy * fy + dz * fz;
  return Math.abs(x - cam.x) <= depth * t * asp && Math.abs(dy * -fz + dz * fy) <= depth * t;
}
// Who plays: [seed, share of the bot's keys, check he starts at]. -1 runs straight in; check 11 is the first way there.
const PLAYERS = [[1, 1, 12], [7, .8, 12], [11, 0, 12], [1, -1, 12], [1, 1, 11], [7, .8, 11]];
for (const [shape, asp, least] of [['16:9', 16 / 9, 93], ['4:3', 4 / 3, 70]]) {
  test(`the fight camera is calm and holds him, his head, her first warning and all of the road she charges, ${shape}`, () => {
    const splint = createSplint(A); let cam = null, off = 0, longest = 0, ticks = 0, charge = 0, road = 0, front = 0, most = 1, turns = 0, charges = 0, high = 0, recent = [], way = 0, far = 0, was = '', step = 0, first = false, lives = 0, lit = 0;
    const flashes = []; // of each first warning heard out: the ticks of its flashes, all of them seen
    for (const [seed, bots, check] of PLAYERS) {
      cam = null; let fought = false;
      fight(seed, bots, G => {
        splint.update(G, DT);
        const b = G.boss, p = G.p, s = G.s;
        if (!b || p.dead) { cam = null; recent = []; fought = false; return; }
        const fr = splint.frame(G, asp, 7.1, cam?.z), zoom = fr ? fr.z : 7.1, tx = fr?.x ?? usual(p), ty = fr?.y ? fr.y[0] : p.y + zoom * .265, at = cam && [cam.x, cam.y];
        if (!cam) { cam = { x: tx, y: ty, z: zoom }; recent = []; }
        else { cam.x += (tx - cam.x) * (1 - Math.exp(-DT * 4.2)); cam.y += (ty - cam.y) * (1 - Math.exp(-DT * 4)); cam.z = fr?.glide ? splint.glide(cam.z, zoom, DT) : cam.z + (zoom - cam.z) * (1 - Math.exp(-DT * 1.8)); }
        if (fr?.must) splint.keep(cam, fr.must, asp);
        if (!fr?.glide) { recent = []; return; }
        recent.push(cam.z); if (recent.length > 61) recent.shift(); most = Math.max(most, Math.max(...recent) / cam.z, cam.z / Math.min(...recent));
        if (b.st !== 'fight') return;
        if (!fought) { fought = first = true; lives++; way = 0; far = cam.z; lit = 0; }
        if (at) step = Math.max(step, Math.hypot(cam.x - at[0], cam.y - at[1]));
        if (first && b.act !== 'horn') { first = false; flashes.push(lit); }
        if (first && (b.t < .45 || b.t > 1.3 && b.t < 1.75)) {
          const P = [], none = () => {}; splint.draw(G, { add: none, late: none, P, lights: [], a: 1, cam, asp });
          const i = P.findIndex((v, i) => i % 8 === 3 && v === 3.4) - 3; // the wide halo of her near lamp's flash
          assert.ok(i >= 0, 'no flash');
          const [x, y, z] = P.slice(i, i + 3);
          for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) assert.ok(inView(cam, asp, x + dx, y + dy, z - .3), `her first warning is outside the picture, ${seed} ${bots} ${check}, at ${b.t.toFixed(2)}`);
          lit++;
        }
        const inside = (x, y) => Math.abs(x - cam.x) <= cam.z * asp / 2 && Math.abs(y - cam.y) <= cam.z / 2;
        ticks++;
        // A turn: the height goes back by more than a unit from the furthest it got.
        if (way >= 0 && cam.z > far) { far = cam.z; way = 1; } else if (way <= 0 && cam.z < far) { far = cam.z; way = -1; } else if (Math.abs(cam.z - far) > 1) { turns++; way = -way; far = cam.z; }
        assert.ok(inside(p.x, p.y) && inside(p.x, p.y + 1.6), `he is out at ${p.x} ${p.y}`);
        off = s.st !== 'home' && !inside(s.x, s.y) ? off + 1 : 0; longest = Math.max(longest, off);
        if (b.act === 'charge') {
          if (was !== 'charge') charges++;
          charge++; high = Math.max(high, cam.z);
          if (inside(M.x0 + .2, M.y) && inside(M.x1 - .2, M.y)) road++;
          const nose = b.d > 0 ? Math.min(b.x + SPLINT.horses, Math.max(b.x + 3, M.x1 - .2)) : Math.max(b.x - SPLINT.horses, Math.min(b.x - 3, M.x0 + .2));
          if (inside(nose, M.y) && inside(nose, M.y + 2)) front++;
        }
        was = b.act;
      }, check);
    }
    assert.ok(ticks > 3000 && charge > 500 && lives >= PLAYERS.length, `${ticks} ${charge} ${lives}`);
    assert.ok(flashes.length >= PLAYERS.length && flashes.every(n => n >= 50), `both flashes of every first warning: ${flashes}`);
    assert.ok(longest === 0, `the head is out of the picture for ${longest} ticks in one piece`);
    assert.equal(front, charge, 'the front of the coach is in the picture in every tick of a charge');
    assert.ok(road >= .99 * charge, `all of her road is in the picture in ${road} of ${charge} ticks of a charge`);
    assert.ok(most <= 1.35, `the height changes ${most.toFixed(2)} times in one second`);
    assert.ok(step <= .35, `the middle of the picture moves ${step.toFixed(2)} in one tick`);
    assert.ok(turns <= 2 * charges, `${turns} turns of the height for ${charges} charges`);
    assert.ok(1.75 / high * 1080 >= least, `he is ${Math.round(1.75 / high * 1080)} px in a charge`);
  });
}

// However far the glide is behind, what keep() is given of a charge stands in the picture after it, the coach whole.
test('a camera that is late is pushed to hold the coach for as long as it charges', () => {
  const splint = createSplint(A); let ticks = 0;
  fight(1, 1, G => {
    splint.update(G, DT);
    const b = G.boss; if (b?.st !== 'fight' || b.act !== 'charge' || G.p.dead) return;
    const fr = splint.frame(G, 16 / 9, 7.1), nose = Math.max(M.x0 + .2, Math.min(M.x1 - .2, b.x + b.d * SPLINT.horses)), back = Math.max(M.x0 - 2, Math.min(M.x1 + 2, b.x - b.d * SPLINT.coach));
    if (Math.abs(nose - back) > 9) return; // longer than a picture that is this late could owe
    const cam = { x: (nose + back) / 2 - b.d * fr.z, y: M.y + 3, z: fr.z };
    splint.keep(cam, fr.must, 16 / 9); ticks++;
    for (const x of [nose, back]) assert.ok(Math.abs(x - cam.x) <= cam.z * 16 / 18, `the coach at ${x.toFixed(1)} is outside, the picture stands at ${cam.x.toFixed(1)}`);
  });
  assert.ok(ticks > 100, `${ticks}`);
});

test('after the win the usual camera: a new life gets no frame', () => {
  const G = create({ area: 'quarter', check: 12, keep: { ...newKeep(), area: 'quarter', chain: true } }), splint = createSplint(A);
  put(G, 690);
  Object.assign(G.boss, { st: 'fight', phase: 3 }); splint.update(G, DT); assert.ok(splint.frame(G, 16 / 9, 7.1));
  Object.assign(G.boss, { st: 'done', act: 'fall', t: 1, x: M.grave }); splint.update(G, DT); assert.ok(splint.frame(G, 16 / 9, 7.1), 'the fall into the grave is shown');
  G.p.dead = true; splint.update(G, DT); G.p.dead = false; G.boss.t = 0; splint.update(G, DT);
  assert.equal(splint.frame(G, 16 / 9, 7.1), null);
});

// The lamps of a crossing beat faster as the warning runs out (9 rad/s up to 17), and go on at that pace while the team crosses.
test('the lamps of a crossing keep their beat while the team crosses', () => {
  for (const i of [0, 1]) {
    const c = quarter.CROSSINGS[i], G = create({ area: 'quarter', check: 5, keep: { ...newKeep(), area: 'quarter', chain: true } }), splint = createSplint(A);
    const cam = { x: c.x0 + 2, y: c.y + 2.2, z: 9 }, beats = [];
    put(G, c.x - 1, c.y); G.crossed.fill(2); G.cross = { i, t: 0 };
    while (G.cross) {
      step(G, KEYS); splint.update(G, DT);
      const lights = []; splint.draw(G, { add: () => {}, late: () => {}, P: [], lights, a: 1, cam, asp: 16 / 9 });
      const l = lights.find(l => Math.abs(l.x - (c.x0 + c.x1) / 2 + 2) < 1e-6 && Math.abs(l.y - c.y - .7) < 1e-6);
      if (G.cross) beats.push({ live: G.cross.t >= c.warn, v: (l.c[0] - 1.2) / 2 });
    }
    const first = beats.findIndex(b => b.live), change = list => list.slice(1).reduce((s, b, n) => s + Math.abs(b.v - list[n].v), 0) / (list.length - 1);
    const live = beats.slice(first), end = beats.slice(first - live.length, first);
    assert.ok(live.length >= 28, `${live.length}`);
    // How far the beat moves in a tick, on the mean: .09 at 17 rad/s, .05 at 9.
    assert.ok(change(live) > .075 && change(end) > .075, `crossing ${i}: ${change(end).toFixed(3)} at the end of the warning, ${change(live).toFixed(3)} live`);
    assert.ok(Math.abs(beats[first].v - beats[first - 1].v) < .18, 'and passes over without a break');
  }
});

test('the pin sits on the side of him that is seen: the side he is turned to, not the one he walked', () => {
  const splint = createSplint(A), G = create({ area: 'quarter', keep: { ...newKeep(), area: 'quarter', eggs: ['pin'] } });
  G.p.armour = 1; G.p.f = 1;
  for (const f of [-1, 1]) { const z = []; splint.pin(G, { part: (mesh, p) => z.push(p[2]) }, [0, 1], f); assert.ok(z.length && z.every(v => Math.sign(v) === f), `turned ${f}: ${z}`); }
});
