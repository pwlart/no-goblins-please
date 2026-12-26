// The Polisher: a brush before him that throws the head back while it spins, and a spring that he has to wind up again.
// Alone he takes his time from himself; two of them in a Buffing Line take it from the line, one spinning while the other winds.
import { DT, GRAV, clamp, sgn, emit, move, floorAt, hitBox } from './core.js';

// sight, up: when he wakes. rev: the sign before every spin. wind: the pause, the only time he is open from the front.
export const POL = { sight: 11, up: 2.6, spin: 2.4, wind: 1.2, rev: .6, v: 1.1, brush: .9, w: .45, h: 1.7 };
export const LINE = { drop: 2.5, sign: .8, spin: 3.2, belt: 3, v: 2.6, back: 2.5, solo: 1.7, gap: 1.2, end: 1.6 };

export const polisher = (x, y, o) => ({ act: 'idle', at: 0, hit: 0, w: POL.w, h: POL.h, ...o });
const spins = e => e.act === 'spin', open = e => e.act === 'wind';

// Of two in a line one that was hit keeps his brush up (e.safe) until he has spun again: a hit costs him a turn, not a second.
// The head on him. The brush is before him: from the front only a pause is any good, from behind (a head on its way home) always.
// The spinning brush throws the head back, the still one lets it drop.
export function hitPolisher(G, e, kill) {
  const s = G.s, front = (s.x - e.x) * e.d >= 0, toward = s.vx * e.d < 0;
  if (e.hit > 0 || e.act === 'drop') return;
  if (e.safe || front && !open(e)) {
    if (e.safe && !spins(e)) { if (s.st !== 'fly') return; e.hit = .2; s.vx *= -.25; s.vy = Math.max(s.vy, 2); return emit(G, 'brush', s.x, s.y, { spin: false }); }
    if (s.st !== 'fly' || !toward) return;
    e.hit = .2; s.vx = e.d * (spins(e) ? Math.max(7, Math.abs(s.vx) * .9) : 2); s.vy = Math.max(s.vy, spins(e) ? 5 : 2); return emit(G, 'brush', s.x, s.y, { spin: spins(e) });
  }
  e.hit = .5; e.hp--; if (e.line) e.safe = true;
  if (e.line && spins(e)) { e.act = 'wind'; e.at = 0; } // a hit spinner stops, and the line's turn passes on
  if (e.hp <= 0) kill(G, e, sgn(s.vx)); else { emit(G, 'polhit', e.x, e.y + 1, { hp: e.hp }); e.push2 = -e.d * LINE.back; }
  if (s.st === 'fly') { s.vx *= -.35; s.vy = Math.max(s.vy, 5); }
}

function go(G, e, v) { // walks if there is floor, keeps to his range
  const r = e.range, x = e.x + v * DT;
  if (floorAt(G, x + sgn(v) * .7, e.y) < e.y - .3 || (r && (x < r[0] || x > r[1]))) return;
  e.vx = v;
}

// One tick. true: the brush touches the hero.
export function polish(G, e) {
  const p = G.p, dx = p.x - e.x, to = a => { e.act = a; e.at = 0; if (a !== 'idle') emit(G, a === 'spin' ? 'spin' : a === 'rev' ? 'rev' : 'wind', e.x, e.y + 1); };
  e.at += DT; e.hit -= DT; e.vx = 0;
  if (e.act === 'drop') return false;
  if (!e.line) {
    const near = !p.dead && Math.abs(dx) < POL.sight && Math.abs(p.y - e.y) < POL.up;
    if (e.act === 'idle') { if (near) { e.d = sgn(dx); to('rev'); } }
    else if (e.act === 'rev') { if (e.at >= POL.rev) to('spin'); }
    else if (e.act === 'spin') { if (Math.abs(dx) > 1.2 && dx * e.d > 0) go(G, e, e.d * POL.v); if (e.at >= POL.spin) to('wind'); }
    else if (e.at >= POL.wind) { e.d = sgn(dx); to(near ? 'rev' : 'idle'); }
  }
  if (e.push2) { const v = clamp(e.push2 * 6, -8, 8); e.vx = 0; go(G, e, v); e.push2 -= v * DT; if (Math.abs(e.push2) < .1 || !e.vx) e.push2 = 0; }
  e.vy -= GRAV * DT; move(G, e, DT);
  return spins(e) && hitBox(p, Math.min(e.x, e.x + e.d * (e.w + POL.brush)), Math.max(e.x, e.x + e.d * (e.w + POL.brush)), e.y + .1, e.y + 1.5);
}

// The Buffing Line. Both are lowered on hooks, then take turns: a sign, then one spins and comes on while the belt between them
// runs towards him; the other one winds and is open. Whoever is left alone spins and winds, and the belt rests while he winds.
export function line(G, make) {
  const f = G.form, p = G.p, { FORM, MARKS } = G.L, a = MARKS.arena, y = FORM.y, belt = G.solids.find(s => s.id === FORM.belt), two = G.en.filter(e => e.line);
  const to = st => { f.st = st; f.t = 0; emit(G, 'formation', a.x1, y, { st }); };
  f.t += DT;
  if (f.st === 'wait') {
    belt.belt = 0;
    if (p.dead || !p.ground || p.x < FORM.trigger || p.x > a.x1 || Math.abs(p.y - y) > 1) return;
    for (const [i, x] of FORM.at.entries()) G.en.push(make('polisher', x, y + 9, polisher(x, y, { form: true, line: i + 1, hp: 2, d: i ? -1 : 1, act: 'drop', range: i ? [FORM.mid + LINE.gap, a.x1 - LINE.end] : [a.x0 + LINE.end, FORM.mid - LINE.gap] })));
    to('enter'); emit(G, 'gate', a.x0, y, { open: false }); return;
  }
  if (f.st === 'enter') {
    for (const e of two) e.y = y + 9 * (1 - Math.min(1, f.t / (LINE.drop - .3))) ** 2;
    if (f.t >= LINE.drop) { for (const e of two) { e.y = y; e.vy = 0; e.act = 'wind'; e.at = 0; } to('fight'); f.turn = p.x > FORM.mid ? 0 : 1; f.act = 'sign'; f.at = 0; emit(G, 'rev', two[f.turn].x, y + 1); }
    return;
  }
  if (f.st !== 'fight') return;
  const live = two.filter(e => e.live);
  if (!live.length) { belt.belt = 0; to('done'); emit(G, 'gate', a.x0, y, { open: true }); return; }
  f.at += DT;
  const solo = live.length === 1; let on = solo ? live[0] : two[f.turn];
  if (solo) on.range = [a.x0 + LINE.end, a.x1 - LINE.end]; // alone he has the whole line
  // The one whose sign it was has fallen: the other one gives his own, from the start.
  if (f.act === 'sign' && on !== two[f.turn]) { f.turn = two.indexOf(on); f.at = 0; emit(G, 'rev', on.x, y + 1); }
  if (f.act === 'sign' && f.at >= (solo ? LINE.solo : LINE.sign)) { f.act = 'spin'; f.at = 0; on.act = 'spin'; on.at = 0; on.safe = false; emit(G, 'spin', on.x, y + 1); }
  else if (f.act === 'spin' && (f.at >= LINE.spin || !on.live || !spins(on))) {
    for (const e of live) if (spins(e)) { e.act = 'wind'; e.at = 0; }
    f.act = 'sign'; f.at = 0; f.turn = solo ? two.indexOf(live[0]) : 1 - f.turn; on = two[f.turn]; emit(G, 'rev', on.x, y + 1);
  }
  belt.belt = f.act === 'spin' ? sgn(on.x - p.x) * LINE.belt : 0;
  // In the sign he turns to the hero; spinning he keeps his way.
  if (f.act === 'sign') on.d = sgn(p.x - on.x); else on.x = clamp(on.x + on.d * LINE.v * DT, on.range[0], on.range[1]);
}
