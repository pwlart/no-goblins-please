// The stone figure of the frieze: it takes him along (the ferry), and from his third step along its field it takes his red
// cloak and struts ahead in it. Rules only: where the figure is stands here, the picture draws it. Numbers: FIGURE in
// levels/secrets.js; the frieze itself is MARKS.relief. Same law as sim.js, nothing here is saved.
// G.half.cloak, only while he is within FIGURE.away of the frieze (without it the cloak is on his neck):
//   st      'wait' behind him, nothing taken yet | 'taken' it wears it, ahead of him | 'duck' a head came: it ducks, the cloak
//           slips | 'slipped' the cloak lies at cx, cy | 'flung' on its way from cx, cy to his neck | 'back' he has it again,
//           not to be taken before he has been away. t: seconds in st; steps: his steps along the field, while 'wait'
//   cx, cy  'taken': his neck, where it was taken from; 'duck', 'slipped': where it lies (the floor); 'flung': where it left
//   x, y    its feet; f: where it looks; vx, vy, ground, run, thr: its pose; side: which way he last walked
//   froz    seconds it has held still under his eye; dance: seconds it has danced behind his back; idle: seconds he has stood
// G.half.stand: seconds he has stood (at F.still the ferry comes, and it has crept up to him); G.half.ferry { t, from, to };
// G.half.rode: taken along once this visit.
// Events: cloak { st: 'taken' | 'duck' | 'slipped' | 'flung' | 'back' }, boarded, landed { n }.
import { DT, clamp, sgn, emit, hitBox } from './core.js';
import { has, find } from './secrets.js';

const OFF = ['taken', 'duck', 'slipped', 'flung'];
// How far behind him it keeps before it has the cloak (and after), how close it creeps to one who stands, its body.
const BEHIND = 1.75, CLOSE = .7, HALF = .4, TALL = 1.7;

// Does he wear his red cloak? For the picture; nothing else about him changes.
export const cloakOn = G => !OFF.includes(G.half?.cloak?.st) || G.p.dead > 0 || G.phase !== 'play' && G.phase !== 'ferry';

export function figure(G, inp) {
  const F = G.L.FIGURE, r = G.L.MARKS.relief; if (!r) return;
  // Dead, or the game is at something else: the cloak is on his neck and nothing is under way.
  if (G.p.dead || G.phase !== 'play' && G.phase !== 'ferry') return forgetFigure(G);
  ferry(G, F, r, inp); cloak(G, F, r);
}
export function forgetFigure(G) {
  drop(G, 'stand', 'ferry', 'rode', 'cloak');
  if (G.phase === 'ferry') G.phase = 'play';
}
function drop(G, ...keys) {
  if (!G.half) return;
  for (const k of keys) delete G.half[k];
  if (!Object.keys(G.half).length) delete G.half;
}

const rest = inp => !inp.l && !inp.r && !inp.u && !inp.d && !inp.jump && !inp.throw;
// Whoever stands still before the frieze is caught by the stone copy of himself, taken along in the ferry, found too light
// and put out again. The third time he gets a ticket; with it he is taken once a visit, so that he can stand there in peace.
function ferry(G, F, r, inp) {
  const p = G.p;
  if (G.phase === 'ferry') {
    const o = G.half.ferry; o.t += DT;
    p.x = o.from + (o.to - o.from) * clamp((o.t - .8) / (F.ride - 1.4), 0, 1); p.vx = p.vy = 0;
    if (o.t < F.ride) return;
    delete G.half.ferry; G.half.rode = true; G.phase = 'play'; Object.assign(p, { vx: 0, vy: 8, ground: false, inv: Math.max(p.inv, 1.8) });
    const id = ['rowed', 'rowed2', 'ticket'].find(id => !has(G, id)); emit(G, 'landed', p.x, p.y, { n: id ?? 'again' }); if (id) find(G, id, p.x, p.y);
    const c = G.half.cloak; if (c && OFF.includes(c.st) && c.st !== 'flung') fling(G, c);
    return;
  }
  const field = p.x > F.x0 && p.x < F.x1;
  if (G.half?.rode && !(field && Math.abs(p.y - r.y) < 6)) drop(G, 'rode');
  const still = !(G.half?.rode && has(G, 'ticket')) && field && p.ground && Math.abs(p.y - r.y) < .1 && Math.abs(p.vx) < .05 && G.s.st === 'home' && rest(inp) && p.build <= 0
    && !G.en.some(e => e.live && Math.abs(e.x - p.x) < 5 && e.y < p.y + 3 && e.k !== 'rock');
  if (!still) return drop(G, 'stand');
  const h = (G.half ||= {}); h.stand = (h.stand || 0) + DT;
  if (h.stand < F.still) return;
  delete h.stand; h.ferry = { t: 0, from: p.x, to: p.x + (p.x > (F.x0 + F.x1) / 2 ? -8 : 8) }; G.phase = 'ferry'; emit(G, 'boarded', p.x, p.y);
}

const turn = (G, c, st, x, y) => { c.st = st; c.t = 0; emit(G, 'cloak', x, y, { st }); };
// The cloak leaves it, or the floor, for his neck.
function fling(G, c) {
  if (c.st === 'taken') { c.cx = c.x; c.cy = c.y + 1.2; }
  turn(G, c, 'flung', c.cx, c.cy);
}
const meets = (s, c) => Math.hypot(s.x - clamp(s.x, c.x - HALF, c.x + HALF), s.y - clamp(s.y, c.y, c.y + TALL)) <= s.r;

// It takes, loses and returns the cloak; it costs nothing and touches nothing of his, and the head flies on.
function cloak(G, F, r) {
  const p = G.p, s = G.s;
  if (Math.hypot(Math.max(F.x0 - p.x, 0, p.x - F.x1), p.y - r.y) > F.away) return drop(G, 'cloak');
  const c = ((G.half ||= {}).cloak ||= { st: 'wait', t: 0, steps: 0, cx: 0, cy: 0, x: clamp(p.x - p.f * BEHIND, F.x0, F.x1), y: r.y, f: p.f, vx: 0, vy: 0, ground: true, run: 0, thr: 0, side: p.f, froz: 0, dance: 0, idle: 0 });
  c.t += DT; c.idle = Math.abs(p.vx) < .3 && p.ground ? c.idle + DT : 0;
  // Off the field: past either end, or up out of it (a jump does not reach that high).
  const off = p.x < F.x0 || p.x > F.x1 || p.y > r.y + F.up || p.y < r.y - .5;
  if (off) c.steps = 0;
  if (c.st === 'wait') {
    if (!off && p.ground && G.phase === 'play' && G.ev.some(e => e.type === 'step') && ++c.steps >= F.steps) { c.cx = p.x; c.cy = p.y + 1.2; turn(G, c, 'taken', c.x, c.y); }
  } else if (off && c.st !== 'back' && c.st !== 'flung') fling(G, c);
  else if (c.st === 'taken') { if (s.st === 'fly' && meets(s, c)) { c.cx = c.x; c.cy = r.y; turn(G, c, 'duck', c.x, c.y); } }
  else if (c.st === 'duck') { if (c.t >= F.duck - 1e-9) turn(G, c, 'slipped', c.cx, c.cy); }
  else if (c.st === 'slipped') { if (G.phase === 'play' && hitBox(p, c.cx - HALF, c.cx + HALF, r.y, r.y + .4)) turn(G, c, 'back', p.x, p.y); }
  else if (c.st === 'flung') { if (c.t >= F.fling - 1e-9) turn(G, c, 'back', p.x, p.y); }
  walk(G, F, r, c);
}

// Where it goes this tick, never faster than F.speed and never out of its field. While it has nothing to do with the cloak
// it repeats him a second later (G.relief.pose, sim.js), keeps behind him, creeps up while he stands, dances behind his back
// and freezes mid-step under his eye. In the cloak it struts in front of him and creeps up from there.
function walk(G, F, r, c) {
  const p = G.p, q = G.relief.pose?.dead ? null : G.relief.pose, still = G.half.stand || 0, ride = G.phase === 'ferry', worn = c.st === 'taken', hit = c.st === 'duck' || c.st === 'slipped';
  const own = !ride && !worn && !hit, near = Math.min(1, still / F.still); // own: the old game of the copy
  if (Math.abs(p.vx) > 1 && !c.froz) c.side = Math.sign(p.vx);
  if (!own) c.froz = 0;
  else {
    const d = c.x - p.x, seen = p.ground && Math.sign(d) === p.f && Math.abs(d) > .5 && Math.abs(d) < 7;
    if (c.froz && !seen) { c.froz = 0; c.side = -Math.sign(d) || 1; }
    if (seen && (c.froz || Math.abs(d) < 6)) {
      if (!c.froz) { c.run = (Math.floor(c.run * 2.75 / Math.PI) + .3) * Math.PI / 2.75; c.ground = true; c.vx = 5; c.dance = 0; }
      c.froz += DT; return;
    }
  }
  let tx = c.x, ty = r.y;
  if (ride) tx = p.x + sgn(c.x - p.x) * CLOSE;
  else if (worn) tx = p.x + p.f * (F.ahead + (CLOSE - F.ahead) * near);
  else if (still) tx = p.x + sgn(c.x - p.x) * (BEHIND + (CLOSE - BEHIND) * near);
  else if (own && q) { tx = c.side > 0 ? Math.min(q.x, p.x - BEHIND) : Math.max(q.x, p.x + BEHIND); ty = Math.max(r.y, q.y); }
  else if (own) ty = c.y;
  tx = clamp(tx, F.x0, F.x1);
  const x0 = c.x, dx = tx - c.x, dy = ty - c.y, way = Math.hypot(dx, dy), k = way > F.speed * DT ? F.speed * DT / way : 1;
  c.x += dx * k; c.y += dy * k;
  c.dance = own && !still && c.idle > .7 && Math.abs(tx - c.x) < .1 ? c.dance + DT : 0;
  const v = (c.x - x0) / DT, copy = own && !still && q;
  c.f = Math.abs(v) > .5 ? Math.sign(v) : p.f; c.vx = c.dance ? 4.6 : v; c.vy = copy ? q.vy : 0; c.ground = copy ? q.ground : true;
  c.run += c.dance ? DT * 3.4 : Math.abs(v) * DT; c.thr = c.dance ? .28 * (1 - c.dance * 1.6 % 1) : copy ? q.thr : 0;
}
