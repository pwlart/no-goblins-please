// The tomb, the water and the chain moment by a person's hand, whose keys arrive `late` ticks after he meant them, with the
// foes in place: node test/late-deep.mjs prints the table (20 of 20 in every cell). He looks, then does a move in one piece,
// so a late hand shifts a move but not what is inside it, and he lets go of a walk as early as he knows himself to be late.
// The clumsy hand never throws low and is out all the same.
import { pathToFileURL } from 'node:url';
import { create, step } from '../src/sim/sim.js';
import { DT } from '../src/sim/core.js';

const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };

// A coach is a generator: it looks at G and yields the keys it means; [keys, n] is one piece.
export function play(G, coach, late, max = 60 * 200) {
  const hand = coach(G, late), queue = Array.from({ length: late }, () => KEYS), seen = [];
  for (let n = 0; n < max; n++) {
    const next = hand.next();
    if (next.done) return { ok: next.value === true, n, seen };
    queue.push({ ...KEYS, ...next.value });
    step(G, queue.shift());
    for (const e of G.ev) seen.push({ ...e, at: n });
    if (G.deaths) return { ok: false, n, seen, died: true };
  }
  return { ok: false, n: max, seen };
}
function* press(keys, n = 6) { for (let i = 0; i < n; i++) yield keys; }
function* wait(n) { for (let i = 0; i < n; i++) yield {}; }
// Until he stands still.
function* settle(G) { let still = 0; while (still < 8) { still = G.p.ground && Math.abs(G.p.vx) < .05 ? still + 1 : 0; yield {}; } }
// To x, within `near`: a run when it is far, taps when it is close; each let go early by what he knows of himself.
function* walk(G, late, x, near = .3) {
  for (let tries = 0; tries < 60; tries++) {
    const off = x - G.p.x;
    if (Math.abs(off) < near) return;
    const key = off > 0 ? { r: true } : { l: true }, far = Math.abs(off) - 6.2 * DT * 6;
    yield* press(key, far > 0 ? Math.max(3, Math.round(far / (6.2 * DT))) : Math.max(2, Math.round(Math.abs(off) * 6)));
    yield* wait(late); yield* settle(G);
  }
}
function* face(G, late, f) { if (G.p.f !== f) { yield* press(f > 0 ? { r: true } : { l: true }, 2); yield* wait(late + 20); } }

export function* tombCoach(G, late) {
  // In, until the door is heard.
  for (let i = 0; i < 600 && !G.half?.tomb?.shut; i++) yield { r: G.p.x < 78.6 };
  if (!G.half?.tomb?.shut) return false;
  yield* wait(late); yield* settle(G);
  for (let tries = 0; tries < 6 && !G.keep.eggs.includes('tenant'); tries++) {
    if (G.p.x > 80.6 || G.p.y > .1) yield* walk(G, late, 79.5);
    yield* face(G, late, 1);
    yield* press({ d: true, throw: true }); yield* wait(late + 100);
  }
  if (!G.keep.eggs.includes('tenant')) return false;
  // The coins, then out.
  for (let i = 0; i < 300 && G.p.x < 82.6; i++) yield { r: true };
  yield* wait(late + 10);
  for (let i = 0; i < 600 && G.p.x > 75.5; i++) yield { l: true };
  return G.keep.coins.filter(id => /^coin-(pit-|step-4)/.test(id)).length === 5 && G.p.x < 76;
}

export function* clumsyCoach(G, late) {
  for (let i = 0; i < 600 && !G.half?.tomb?.shut; i++) yield { r: G.p.x < 78.6 };
  if (!G.half?.tomb?.shut) return false;
  let r = G.r + late * 31; const rand = () => (r = (r * 1103515245 + 12345) % 2147483648) / 2147483648;
  // About in there, throwing flat and up, jumping: never down.
  while (G.half?.tomb?.shut) {
    const k = { l: rand() < .3, r: rand() < .3, jump: rand() < .25 };
    yield* press(k, 1 + Math.floor(rand() * 20));
    if (rand() < .7) yield* press({ ...k, u: rand() < .4, throw: true });
    yield* wait(Math.floor(rand() * 40));
  }
  yield* wait(late);
  for (let i = 0; i < 900 && G.p.x > 75.5; i++) yield { l: true };
  return G.p.x < 76;
}

export function* waterCoach(G, late) {
  yield* walk(G, late, 125.6, .5);
  yield* face(G, late, 1);
  for (let tries = 0; tries < 6 && !G.half?.tide && !G.keep.eggs.includes('board'); tries++) {
    yield* press({ throw: true }); yield* wait(late + 10);
    for (let i = 0; i < 400 && G.s.st !== 'home' && !G.half?.tide; i++) yield {};
  }
  for (let i = 0; i < 600 && !G.keep.eggs.includes('board'); i++) yield {};
  if (!G.keep.eggs.includes('board')) return false;
  // Down the steps, onto the board, onto the roof.
  for (let tries = 0; tries < 6; tries++) {
    if (G.p.y > .9 && G.p.x > 136) return true;
    if (Math.abs(G.p.y + .8) < .05 && G.p.x > 134.3) { yield* face(G, late, 1); yield* press({ r: true, jump: true }, 30); yield* press({ r: true }, 20); }
    else {
      // Off the lowest step he hops back up first.
      if (G.p.y < -3.5) { yield* press({ l: true, jump: true }, 30); yield* press({ l: true }, 10); yield* wait(late); yield* settle(G); }
      yield* walk(G, late, 132.6, .4); yield* face(G, late, 1);
      yield* press({ r: true, jump: true }, 26); yield* press({ r: true }, 4);
    }
    yield* wait(late); yield* settle(G);
  }
  return G.p.y > .9 && G.p.x > 136;
}

// The safe: four flat throws, silence, the moment; a press after a good second of it ends it.
export function* giftCoach(G, late) {
  const safe = G.L.SAFES[0];
  yield* walk(G, late, safe.x0 - 4, .5);
  yield* face(G, late, 1);
  for (let tries = 0; tries < 8 && (G.knocking?.n ?? 0) < safe.knocks; tries++) {
    yield* press({ throw: true }); yield* wait(late + 30);
    if (G.s.st !== 'home') { yield* press({ throw: true }); yield* wait(late + 6); }
    for (let i = 0; i < 300 && G.s.st !== 'home'; i++) yield {};
  }
  for (let i = 0; i < 400 && G.phase !== 'gift'; i++) yield {};
  if (G.phase !== 'gift' || !G.keep.chain) return false;
  const t = G.t;
  yield* wait(80);
  if (G.phase !== 'gift' || G.t !== t) return false;
  yield* press({ jump: true });
  yield* wait(late + 4);
  if (G.phase !== 'play') return false;
  const x = G.p.x; yield* press({ r: true }, 20); yield* wait(late + 4);
  return G.p.x > x + 1;
}

export const WAYS = {
  tomb: [tombCoach, i => [72 + i * .17, 0]],
  clumsy: [clumsyCoach, i => [72 + i * .17, 0]],
  water: [waterCoach, i => [118 + i * .3, 0]],
  moment: [giftCoach, i => [403 + i * .2, -24]],
};
// One run of 20: its own seed, its own place to start from and its own wait, so that the foes stand differently.
export function trial(name, late, i) {
  const [coach, from] = WAYS[name], [x, y] = from(i), G = create({ seed: i + 1 });
  for (let n = 0; n < i * 11; n++) step(G, KEYS);
  Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, ground: true, build: 0 }); Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0 });
  return { G, ...play(G, coach, late) };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const names = process.argv[2] ? [process.argv[2]] : Object.keys(WAYS);
  for (const name of names) {
    const cells = [0, 24, 40].map(late => {
      let ok = 0, longest = 0; const bad = [];
      for (let i = 0; i < 20; i++) {
        const r = trial(name, late, i);
        const shut = r.seen.find(e => e.type === 'shut'), free = r.seen.find(e => e.type === 'free');
        if (shut && free) longest = Math.max(longest, (free.at - shut.at) * DT);
        if (r.ok) ok++; else bad.push(`${i}:${r.died ? 'died ' : ''}${r.G.p.x.toFixed(1)},${r.G.p.y.toFixed(1)}`);
      }
      return `${late} late: ${ok}/20${longest ? ` (shut in at most ${longest.toFixed(1)} s)` : ''}${bad.length ? ` [${bad.slice(0, 4).join(' ')}]` : ''}`;
    });
    console.log(name.padEnd(8), cells.join('   '));
  }
}
