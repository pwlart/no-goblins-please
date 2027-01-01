// The quiet hints: which is due. Pure, so that node can test it; view.js says them. Both are called once per rule step.
import { DT } from '../sim/core.js';
import { safeOpen, onSafe, KNOCK, QUIET, PRICE } from '../sim/collect.js';
import { pulling } from '../sim/pull.js';
import { GIFT } from '../sim/gift.js';

// The early ones know the cemetery's places only; the lessons are each area's own.
// The early ones, each said once where it applies: once(id, text key, seconds).
export function quiet(G, once) {
  const p = G.p;
  if (G.phase !== 'play' || p.dead || G.L.id !== 'cemetery') return;
  if (G.t > 5 && p.x > 3 && p.x < 12) once('throw', 'throwHint', 4.2); if (p.x > 139 && p.x < 150 && p.y < -5) once('dark', 'dark', 3); if (G.L.DOORS.gate && !G.gate.lever && p.x > 162 && p.x < 166.2 && p.y < -5) once('gate', 'gate', 5); if (p.on && p.on.ride && G.s.st !== 'home') once('lift', 'lift', 3);
  for (const e of G.ev) if (e.type === 'egg' && e.id?.startsWith('ladder-')) once(e.id, 'ladderDown', 3.4); // the boards come down
  if (G.bell.st === 'wait' && p.x > 343 && p.y > 20 && p.y < 40) once('ring', 'ring', 4); // the bell's, and only while it has something to ask for
}

// What the chain and the coffin post want and nothing else teaches. Each is due after a short wait while he is where it
// applies and has not done it by himself; it stays as long as that holds, and is gone for good once he has.
export const LESSONS = { pullHint: .8, biteHint: 2, climbHint: 2, postHint: 1.5, hoopHint: .5, look: 2 };
// Before a porter who has not been looked in the eyes yet (BELOW[].gaze).
const atPorter = G => {
  const p = G.p, o = G.below && G.L.BELOW.find(b => b.id === G.below.id)?.gaze;
  return !!o && !G.keep.eggs.includes(o.id) && Math.abs(p.x - o.x) < 3.5 && p.y < o.y && o.y - p.y < 3.5;
};

// Returns step(G): the text key that is due now, or null. What he has done stays with this object over deaths and new runs
// (start over takes a new one, view.js forget); a save that is already past a lesson counts as done too.
export function lessons() {
  const done = new Set(); let now = null, t = 0, long = 0, skull = null, tried = null, failed = 0, game = null;
  // The way from hoop to hoop (HOOPS), where one has a second hoop. A try begins when the first one bites and fails when he
  // stands again, or dies, before the next one has. Due after two of those, along the whole crossing, until the next bites.
  const hoop = G => {
    const p = G.p, ring = G.s.st === 'bite' ? G.s.ring.id : null, ways = G.L.HOOPS.filter(w => w.rings.length > 1);
    if (G !== game) { game = G; tried = null; } // a ring still bitten when a run was left is no failed try in the next
    tried ??= ways.find(w => w.rings[0] === ring) ?? null;
    if (tried?.rings.indexOf(ring) > 0) { done.add('hoopHint'); tried = null; }
    else if (tried && (p.dead || (!ring && p.ground && !p.onSkull))) { failed++; tried = null; }
    const past = G.L.CHECK.findIndex(c => c.name === 'loft');
    if (past > 0 && G.check >= past) done.add('hoopHint');
    if (done.has('hoopHint') || failed < 2 || G.phase !== 'play' || p.dead) return null;
    return ways.some(w => p.x > w.at - 8 && p.x < w.to.x0 && p.y > Math.min(w.y, w.to.y) - 8) ? 'hoopHint' : null;
  };
  // At a loaded ring, in any level with things hung up: while the head only holds on, until something has come down once.
  const holding = G => {
    const lie = pulling(G); if (G.ev.some(e => e.type === 'pull')) done.add('pullHint');
    return lie?.phase === 'held' && !done.has('pullHint') && G.phase === 'play' && !G.p.dead && G.p.ground;
  };
  const due = G => {
    const held = holding(G), hooped = G.L.HOOPS?.length ? hoop(G) : null;
    if (held) return 'pullHint';
    if (G.L.HOOPS?.length) return hooped;
    const p = G.p, s = G.s, on = s.st === 'bite';
    // Hanging, only Up makes the chain shorter; at its very top he ends up on the skull.
    long = on && s === skull ? Math.max(long, s.len) : on ? s.len : 0; skull = s;
    if (on && G.keep.chain) done.add('biteHint'); // without the chain only a loaded ring is bitten: that teaches nothing of it
    if (on && (long - s.len > .4 || s.rise > 0 || p.onSkull)) done.add('climbHint');
    if (G.ev.some(e => e.type === 'post')) done.add('postHint');
    const used = G.keep.eggs.includes('post'), past = G.L.CHECK.findIndex(c => c.name === 'post');
    if (used) done.add('postHint');
    if (used || past > 0 && G.check >= past) done.add('biteHint').add('climbHint');
    if (G.phase !== 'play' || p.dead || G.L.id !== 'cemetery' && !G.rings) return null; // G.rings: a level with wheels
    if (atPorter(G)) return 'look';
    if (!done.has('biteHint') && G.keep.chain && (G.rings ?? G.L.RINGS)?.some(o => Math.abs(o.x - p.x) < 5 && o.y - p.y > 1 && o.y - p.y < 8)) return 'biteHint';
    if (!done.has('climbHint') && on && p.hang) return 'climbHint';
    if (!done.has('postHint') && G.L.POSTS?.some(o => o.home && Math.abs(o.x - p.x) < 3 && Math.abs(o.y - p.y) < .1)) return 'postHint';
    return null;
  };
  return G => {
    const key = due(G); t = key === now ? t + DT : 0; now = key;
    return key && t >= LESSONS[key] ? key : null;
  };
}

// The lines of the chicken chase: what happens there brings them up. A round's line comes as it starts, also after a load
// (from the state: the event of a theft inside create() is never seen): the first one every time and again at a slip, at
// most every AGAIN seconds, the other two once. Returns step(G): { key, sec, wait } or null.
export const AGAIN = 8;
const READ = GIFT.find(g => g[0] === 'crown')[1] + 1;
export function chaseLines() {
  const told = new Set(); let round = null, first = -Infinity, game = null;
  const once = (key, sec, wait) => told.has(key) ? null : (told.add(key), { key, sec, wait });
  const nib = G => (first = G.t, { key: 'nib1', sec: 4 });
  // The chain moment names the chain itself, in big letters at the crown (view/giftcard.js): this line does not say it a second
  // time. Ended by a key before those letters have stood a second, it comes here as ever. Play stands still meanwhile, so this
  // comes before every look at the phase.
  const moment = G => {
    for (const e of G.ev) {
      if (e.type !== 'gift') continue;
      if (e.k === 'klonk') return { key: 'nothing', sec: 0 };
      if (e.k === 'done') return e.t >= READ ? null : { key: 'bound', sec: 2.2 };
    }
    return null;
  };
  // The lines of N2's secrets, from their events. Falls into the shroud are counted by chimney, for as long as the game
  // runs: the hint about down comes at the third from the same one (and every third after), never before. A head that was
  // not rolled low against the turning door is answered; the low ones never are.
  const FERRY = { rowed: 'ferry1', rowed2: 'ferry2', ticket: 'ferry3' };
  let falls = {};
  // The bell's price and the bailiff (N3). The question stands as long as G.tab, so it is renewed every step; the others are
  // said once, at their event. Defeats are counted for this visit only: from the third on, once he has put Klapper down, one
  // sentence about the tool of the round he was lost in (b.hp counts down: stamp, magnet, call).
  const TOOL = ['hint_stamp', 'hint_magnet', 'hint_call'];
  let lost = 0, owed = null;
  const bill = G => {
    for (const e of G.ev) {
      if (e.type === 'encore' && e.gold) return { key: 'clapper', sec: 3.6 };
      if (e.type === 'soulrise') return { key: 'resurrect', sec: 4.5 }; // the bell is down (sim/shatter.js)
      if (e.type === 'settled' || e.type === 'short') return { key: e.type, sec: 3.6 };
      if (e.type !== 'bailiff') continue;
      if (e.st === 'come') { owed = null; return { key: 'bailiff_come', sec: 3.6 }; }
      if (e.st === 'won') return { key: 'bailiff_won', sec: 3.6 };
      if (e.st === 'lost') {
        if (++lost >= 3) owed = TOOL[3 - (G.due?.hp ?? 3)];
        return { key: e.tired ? 'bailiff_tired' : 'bailiff_lost', sec: 3 };
      }
      if (e.st === 'back' && owed) { const key = owed; owed = null; return { key, sec: 4, wait: true }; }
    }
    return G.tab ? { key: G.tab.credit ? 'credit' : 'price', sec: .25 } : null;
  };
  const secret = G => {
    for (const e of G.ev) {
      if (e.type === 'shroud') {
        const c = G.solids.find(s => !s.tile && e.x >= s.x0 && e.x <= s.x1 && Math.abs(s.y1 - e.y) < .01), id = c ? `${c.x0},${c.y1}` : '';
        if ((falls[id] = (falls[id] ?? 0) + 1) % 3 === 0) return { key: 'basketDown', sec: 4 };
      } else if (e.type === 'egg' && e.id === 'roofer') return { key: 'noEars', sec: 4 };
      else if (e.type === 'landed' && FERRY[e.n]) return { key: FERRY[e.n], sec: 3.6 };
      else if (e.type === 'cloak' && e.st === 'taken') return { key: 'cloakMine', sec: 2.2 };
      else if (e.type === 'knock' && G.L.OFFICE && !G.s.low && !G.half?.turn) {
        const F = G.L.OFFICE;
        if (Math.abs(e.x + G.s.r - F.x) < .01 && e.y > F.y && e.y < F.y + 2.5) return { key: 'staffOnly', sec: 2.4 };
      }
    }
    return null;
  };
  return G => {
    if (G !== game) { game = G; first = -Infinity; falls = {}; lost = 0; owed = null; }
    const named = moment(G); if (named) return named;
    if (G.phase !== 'play' || G.p.dead) return null;
    const said = secret(G) ?? bill(G); if (said) return said;
    const c = G.chase, began = c && c !== round; round = c ?? null;
    if (began) { const line = c.r === 1 ? nib(G) : once(`nib${c.r}`, 4.5); if (line) return line; }
    let line = null;
    for (const e of G.ev) {
      if (e.type === 'gothead') line = { key: 'headBack', sec: 3.6 };
      else if (e.type === 'flat') line = { key: 'pressed', sec: 2.4 };
      else if (e.type === 'press' && e.nib) line ??= once('nibHelps', 3, true);
      else if (e.type === 'snigger') line ??= { key: 'occupied', sec: 1.4, wait: true };
      else if (e.type === 'slip' && G.t - first >= AGAIN) line = nib(G);
      else if (e.type === 'egg' && e.id === 'hen') line ??= { key: 'henFound', sec: 3.2 };
    }
    return line;
  };
}

// The safe and the offering box explain themselves, late: only to one who has tried, and each thing once. rows: failed rows of
// blows until the next part of the answer; safe, box: seconds beside it; touches: times he walks into the box.
export const STUCK = { rows: 3, safe: 40, box: 20, touches: 2, bank: 6 };
const BY = { safe: 7, box: 4, touch: .7 };

// Returns step(G): a line that has just come due as { key, vars, sec }, or null. It stays with this object like lessons().
export function riddles() {
  let told = 0, rows = 0, tried = false, long = 0, empty = false, thrown = false, touches = 0, touching = false, idle = 0;
  // Black water (a WATERS with a bank to be rinsed back to): sink once after a while on that bank with the head on, unless he
  // has had the stones up by himself, and again at every third rinse; at the sixth the way out instead, once.
  let bank = 0, shone = false, left = false;
  const dark = G => {
    const p = G.p;
    if (!G.below) return null;
    shone ||= G.below.glow > 0;
    const r = G.ev.find(e => e.type === 'rinse');
    if (r && r.n % 3 === 0) {
      shone = true; // told now: the line of the first wait is not owed any more
      if (r.n !== 6 || left) return { key: 'sink', sec: 4 };
      left = true; return { key: 'leave', sec: 6 };
    }
    if (shone || atPorter(G) || G.s.st !== 'home' || // flush against the closed grate he is near the bank, but not at it
       !G.L.WATERS.some(w => w.back && Math.abs(p.x - w.back.x) < 3 && Math.abs(p.y - w.back.y) < 1)) return null;
    if ((bank += DT) < STUCK.bank) return null;
    shone = true; return { key: 'sink', sec: 4 };
  };
  return G => {
    const p = G.p;
    if (G.phase !== 'play' || p.dead || G.L.id !== 'cemetery') return null;
    const water = dark(G); if (water) return water;
    const near = (x, y, dx) => Math.abs(p.x - x) < dx && Math.abs(p.y - y) < 1.6;
    // The box: money taken or asked for, or a refusal he stood by and faced, and there is nothing left to say. A head that
    // only strayed through it from further off, and got nothing, has not told him.
    thrown ||= G.ev.some(e => e.type === 'offer' && (e.ok || e.why === 'ask' || near(e.x, e.y, BY.box) && (e.x - p.x) * p.f >= 0));
    if (!thrown) {
      const on = G.L.BOXES.some(b => near(b.x, b.y, BY.touch));
      if (on && !touching) touches++;
      touching = on;
      if (G.L.BOXES.some(b => near(b.x, b.y, BY.box))) idle += DT;
      if (touches >= STUCK.touches || touches && idle >= STUCK.box) { thrown = true; return { key: 'boxHint', vars: { p: PRICE }, sec: 6 }; }
    }
    const f = G.L.SAFES[0], by = near((f.x0 + f.x1) / 2, f.y0, BY.safe);
    if (!by) empty = false;
    // Open, it only says that there is nothing more to get, once a visit.
    if (safeOpen(G.keep, f)) {
      if (empty || !G.ev.some(e => e.type === 'knock' && e.v >= KNOCK && onSafe(f, e, G.s.r))) return null;
      empty = true; return { key: 'safeEmpty', sec: 3 };
    }
    for (const e of G.ev) if (e.type === 'safe' && !e.open) { rows++; tried = true; }
    if (by) long += DT;
    if (told > 1 || !(told ? rows >= STUCK.rows : tried && (rows >= STUCK.rows || long >= STUCK.safe))) return null;
    rows = 0;
    return ++told === 1 ? { key: 'safeHint1', vars: { n: f.knocks }, sec: 5 } : { key: 'safeHint2', vars: { n: f.knocks, s: QUIET }, sec: 7 };
  };
}
