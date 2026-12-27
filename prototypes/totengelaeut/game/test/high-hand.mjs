// The three high places by a person's hand: key presses only, every one `late` ticks behind, foes in place, from the ground in
// front of the place to its egg. As in late-hand.mjs: he looks, then does one move in one piece (walk so long, jump and steer
// so long), so a late hand shifts a move but not what is inside it. clumsy: before a move he stops, walks back and throws
// twice. node test/high-hand.mjs : the table, 20 runs a cell. high.test.mjs flies a few of them.
import { create, step } from '../src/sim/sim.js';
import { newKeep } from '../src/sim/keep.js';
import { keys, dir } from '../src/sim/ways.js';
import { DT, THROWS, clamp, floorAt } from '../src/sim/core.js';
import { pathToFileURL } from 'node:url';

const sgn = v => (v < 0 ? -1 : 1), SPEED = { candle: 1.1, beetle: 2.3 };
function* rest(n) { for (let i = 0; i < n; i++) yield keys(); }

// The crumbling steps of the yard, up to the pillar, are one rhythm: [ticks to wait, ticks held to the right] a jump.
const CRUMBS = [[0, 20], [4, 32], [4, 36], [4, 34]], TARGETS = [4.8, 6.4, 7.8, 8.8];
function rhythm() {
  const G = create({ keep: { ...newKeep(), chain: true } }), out = [];
  Object.assign(G.p, { x: 237.6, y: 3, base: 3, build: 0, ground: true }); G.check = 0;
  for (const [n, [wait, hold]] of CRUMBS.entries()) {
    for (let i = 0; i < wait; i++) { out.push(keys()); step(G, out.at(-1)); }
    for (let i = 0; i < 80; i++) { out.push(keys({ r: i < hold, jump: i < 40 })); step(G, out.at(-1)); G.en = []; if (i > 3 && G.p.ground) break; }
    if (Math.abs(G.p.y - TARGETS[n]) > .05) throw new Error(`the rhythm of the steps no longer lands on ${TARGETS[n]}: ${G.p.x},${G.p.y}`);
  }
  return out;
}

// One person's run. late: ticks every key arrives after it is meant. Returns what he does, tick by tick.
function* person(G, at, late, clumsy, rand) {
  const p = () => G.p, settle = function* (n = 20) { yield* rest(late + n); };
  const on = (y, x0, x1) => G.p.ground && Math.abs(G.p.y - y) < .05 && G.p.x > x0 - .35 && G.p.x < x1 + .35;
  function* tap(k, n = 2) { for (let i = 0; i < n; i++) yield keys(k); }
  function* face(d) { if (p().f !== d) { yield* tap(dir(d), 1); yield* settle(10); } }
  function* goto(x, tol = .2) {
    for (let k = 0; k < 8; k++) {
      const off = x - p().x, a = Math.abs(off);
      if (a <= tol && Math.abs(p().vx) < .3) return;
      yield* tap(dir(sgn(off)), Math.max(1, Math.round(a < .65 ? Math.sqrt(a * 60) - .5 : a * 9.7)));
      yield* settle(16);
    }
  }
  // Would a head, pressed now, meet him? A bat's and a walker's way as sim.js has them, the head's as bot.js aims. f: the way
  // he throws; turn: ticks the turn takes first; lift: how high he will have jumped.
  function meets(e, kind, f, turn = 0, lift = 0) {
    const b = { x: e.x, y: e.y, t: e.t, d: e.d }, [v, up] = THROWS[kind], walker = e.k !== 'bat';
    let x = p().x, y = p().y + lift + (kind === 'low' ? .5 : 1.3), vy = up;
    for (let n = 0; n < late + turn + 50; n++) {
      if (walker) {
        const reach = e.k === 'candle' ? 2.2 : 3, pace = SPEED[e.k];
        if (Math.abs(b.x - e.hx) > reach) b.d = sgn(e.hx - b.x);
        if (floorAt(G, b.x + b.d * .7, b.y) < b.y - .3) b.d *= -1;
        b.x += b.d * pace * DT;
      } else {
        b.t += DT; b.d = b.t < .5 ? sgn(p().x - b.x) : b.d;
        const k = clamp((b.t - .4) * 2, 0, 1), ty = p().y + 1.1 + Math.sin(b.t * 3.2) * 1.5;
        b.x += b.d * 4.2 * k * DT; b.y += clamp(ty - b.y, -3.2, 3.2) * DT * k * 1.6;
      }
      if (n < late + turn) continue;
      vy -= 26 * DT; x += f * v * DT; y += vy * DT;
      if (y < p().y + .28) { y = p().y + .28; vy = vy < -3 ? -vy * .42 : 0; }
      if (Math.abs(b.x - x) < e.w + .2 && y > b.y - .2 && y < b.y + e.h + .2) return true;
    }
    return false;
  }
  // Somebody near is thrown at first, where he will be when the head is there. Turning and throwing go out in one piece: a
  // late hand cannot wait to see the turn. Somebody a ledge higher: a jump, and the head early in it. A head that ends on a
  // ring is called back.
  function* clear() {
    for (let k = 0; k < 120; k++) {
      if (G.s.st === 'bite') { yield* tap({ throw: true }); yield* settle(70); continue; }
      const [e] = G.en.filter(e => e.live && (e.k === 'bat' ? e.st && Math.abs(e.x - p().x) < 11 : SPEED[e.k] && Math.abs(e.x - p().x) < 6.5 && e.y - p().y < 3.5 && p().y - e.y < 2))
        .sort((a, b) => Math.abs(a.x - p().x) - Math.abs(b.x - p().x));
      if (!e || !p().ground) return;
      if (G.s.st !== 'home') { yield* settle(20); continue; }
      const d = sgn(e.x - p().x), turn = p().f !== d ? 8 : 0, high = e.k !== 'bat' && e.y - p().y > .8;
      const kind = (high ? ['flat'] : e.k === 'beetle' ? ['low', 'flat'] : ['flat', 'up']).find(kind => meets(e, kind, d, turn, high ? 1.17 : 0));
      if (!kind) { yield* rest(3); continue; }
      if (turn) { yield* tap(dir(d), 1); yield* rest(turn - 1); }
      if (high) { for (let i = 0; i < 40; i++) yield keys({ jump: true, throw: i >= 5 && i < 7 }); yield* settle(45); }
      else { yield* tap({ u: kind === 'up', d: kind === 'low', throw: true }); yield* settle(30); }
    }
  }
  // Stops, walks back a little, and throws twice. He still defends himself in between.
  function* fumble() {
    for (let n = 20 + rand() * 90; n > 0; n -= 8) { yield* rest(8); yield* clear(); }
    const x = p().x, d = rand() < .5 ? -1 : 1;
    yield* tap(dir(d), 3); yield* settle(30); yield* goto(x); yield* clear();
    for (let k = 0; k < 2; k++) { yield* tap({ throw: true, u: rand() < .5 }); yield* rest(10); }
    yield* settle(90);
    if (G.s.st === 'bite') { yield* tap({ throw: true }); yield* settle(90); }
    yield* clear(); yield* goto(x);
  }
  function* hop(x, d, hold, after = 0) {
    yield* goto(x);
    for (let i = 0; i < Math.max(40, after + hold); i++) yield keys({ jump: i < 40, ...(i >= after && i < after + hold && dir(d)) });
    yield* settle(16);
  }
  function* pull(x, d) {
    yield* goto(x); yield* face(d);
    yield* tap({ u: true, throw: true }); yield* settle(60);
    if (G.s.st === 'bite') { yield* tap({ throw: true }); yield* settle(180); }
  }
  const hung = id => G.pulls.some(o => o.id === id && o.st !== 'down');
  function* throwAt(x, d) { yield* goto(x); yield* face(d); yield* tap({ throw: true }); yield* settle(70); }

  const crumbs = at === 'C' ? rhythm() : null;
  for (;;) {
    if (!p().ground) { yield keys(); continue; }
    yield* clear();
    if (clumsy && p().on?.kind !== 'crumble') yield* fumble();
    if (at === 'A') {
      if (on(0, 59, 64)) yield* hop(62.8, 1, 16);
      else if (on(1.8, 64, 66)) yield* hop(65.2, 1, 24);
      else if (on(0, 66, 67)) yield* hop(66.5, -1, 16);
      else if (on(0, 71.6, 93)) yield* hop(72.2, -1, 16);
      else if (on(1.8, 70, 71.6)) yield* hop(70.6, -1, 16);
      else if (on(3.6, 67, 70)) yield* hop(69.4, 1, 20);
      else if (on(5.3, 70.8, 74)) yield* hop(73.5, 1, 16);
      // The bat on the mausoleum wakes during this leap: one more head in the same piece, sent without waiting to see it come.
      else if (on(6.9, 74.6, 75.8)) {
        yield* goto(75.4);
        for (let i = 0; i < 67; i++) yield keys({ jump: i < 40, r: i < 20, throw: i >= 65 });
        yield* settle(16);
      }
      else if (on(8.6, 77, 84)) yield* (hung('wall') ? pull(83.4, 1) : hop(83.6, 1, 20));
      else if (on(10.9, 85, 87)) yield* hop(86.5, 1, 16);
      else if (on(13.2, 87.5, 89.5)) yield* hop(89, 1, 24);
      else if (on(15.3, 90.7, 92.8)) yield* throwAt(91, 1);
      else yield* rest(30);
    } else if (at === 'B') {
      if (on(0, 95.8, 127)) yield* hop(97.8, 1, 16);
      else if (on(2.1, 99, 102.5)) yield* hop(102, 1, 28);
      else if (on(4.2, 104, 107)) yield* hop(106.4, 1, 28);
      else if (on(6.3, 108.5, 111)) yield* hop(110.4, 1, 20);
      else if (on(8.4, 112, 115)) yield* (hung('perch') ? pull(113.6, 1) : hop(114.4, 1, 13));
      else if (on(10.6, 115.3, 117.7)) yield* hop(115.9, 1, 13, 4);
      else if (on(12.4, 116.8, 117.8)) yield* hop(117.3, 1, 13);
      else if (on(13.8, 118, 125)) yield* hop(124.4, 1, 20);
      else if (on(13.8, 126, 130.8)) yield* goto(G.p.x < 127.6 ? 128.4 : 127, .3);
      else yield* rest(30);
    } else {
      if (on(3, 234.8, 249.5)) { yield* goto(237.6, .12); yield* settle(150); yield* goto(237.6, .12); yield* crumbs; yield* settle(30); }
      else if (on(8.8, 249.5, 252.5)) yield* (hung('arm') ? pull(250.4, 1) : hop(250.4, -1, 2));
      else if (on(10.9, 249.6, 251)) yield* hop(250, -1, 13);
      else if (on(13, 248, 249.4)) yield* hop(248.6, -1, 13);
      else if (on(15.1, 246.4, 247.8)) yield* (G.keep.eggs.includes('visor') ? goto(246.9, .2) : throwAt(247.6, -1));
      else yield* rest(30);
    }
  }
}

export const PLACES = {
  A: { x: [59.6, 60.4], y: 0, check: 1, done: G => G.keep.eggs.includes('knell') },
  B: { x: [96.6, 98.4], y: 0, check: 1, done: G => G.keep.eggs.includes('still') && !!G.keep.pose },
  C: { x: [235.4, 238.6], y: 3, check: 3, done: G => G.keep.eggs.includes('visor') && G.keep.teeth.includes('cemetery-4') },
};

export function run(at, late, i, { clumsy = false, seconds = 150 } = {}) {
  const P = PLACES[at], G = create({ seed: i + 1, check: P.check, keep: { ...newKeep(), chain: true, check: P.check } });
  const x = P.x[0] + (P.x[1] - P.x[0]) * (i % 20) / 19;
  Object.assign(G.p, { x, y: P.y, base: P.y, build: 0, ground: true }); Object.assign(G.s, { x, y: P.y + 1.3 });
  let r = i * 7919 + late + 1;
  const hand = person(G, at, late, clumsy, () => (r = (r * 48271) % 2147483647) / 2147483647), queue = Array(late).fill(keys());
  let deaths = 0;
  for (let n = 0; n < seconds / DT; n++) {
    queue.push(hand.next().value); step(G, queue.shift());
    deaths += G.ev.some(e => e.type === 'die');
    if (P.done(G)) return { ok: !deaths, t: n * DT, deaths, G };
  }
  return { ok: false, t: seconds, deaths, G, why: `at ${G.p.x.toFixed(1)},${G.p.y.toFixed(1)} ${G.s.st} ${(G.pulls ?? []).filter(o => o.st === 'down').length} down` };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const clumsy of [false, true]) for (const at of process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(PLACES)) {
    const cells = [0, 24, 40].map(late => {
      const all = Array.from({ length: 20 }, (_, i) => run(at, late, i, { clumsy })), bad = all.map((o, i) => (o.ok ? null : `#${i} ${o.why ?? ''} d${o.deaths}`)).filter(Boolean);
      return `late ${late}: ${20 - bad.length}/20 (${Math.max(...all.map(o => o.t)).toFixed(0)} s)${bad.length ? ` [${bad.slice(0, 3).join('; ')}]` : ''}`;
    });
    console.log(`${at}${clumsy ? ' clumsy' : ''} | ${cells.join(' | ')}`);
  }
}
