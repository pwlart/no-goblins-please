// Klapper laughs, once a run, when he stands still in front of the wall that was left blank on purpose. Picture and
// sound only: the rules know nothing of it, and whatever he does next ends it at once.
export const BEATS = [0, .17, .33, .48, .62, .76, 1.02, 1.17, 1.32, 1.50], LENGTH = 1.75;
// The dry rattle is his usual laugh; now and then he has the other one, with a voice. beats: the moment each "ha" starts, measured
// in the sound files; fade: how much less the jaw opens at the end.
export const LAUGHS = [{ beats: BEATS, length: LENGTH, fade: .25 }, { beats: [.04, .135, .265, .385, .515, .64, .785, .92, 1.035, 1.18], length: 1.6, fade: .6 }], RARE = .25;
const SPOT = { x0: 113.4, x1: 118, y: 8.2 }, WAIT = .5;

// How wide the jaw is open (0 to 1) t seconds into the laugh.
export function jawAt(t, kind = 0) { const L = LAUGHS[kind]; if (t < L.beats[0] || t > L.length) return 0; const i = L.beats.findLastIndex(b => b <= t), b = L.beats[i], k = (t - b) / Math.min(.15, (L.beats[i + 1] ?? 9) - b); return k < 1 ? Math.sin(Math.PI * (k < .27 ? k / .54 : .5 + (k - .27) / 1.46)) ** .7 * (1 - L.fade * b / L.length) : 0; } // snaps open with the clack, falls shut slower, in time for the next one

// One step of the picture. idle: how long he has been standing still. s: { t, done, kind }, t below zero while he does not laugh.
// roll: 0 to 1, decides which laugh it is.
export function laughing(s, G, idle, dt, roll = Math.random) {
  const p = G.p, k = G.s, still = G.phase === 'play' && !p.dead && p.ground && idle > 0 && !(p.thr > 0) && !p.push && (k.st === 'home' || Math.hypot(k.vx, k.vy) < .3);
  if (s.t >= 0) { s.t += dt; if (!still || s.home !== (k.st === 'home') || s.t > LAUGHS[s.kind].length) s.t = -1; return s; }
  if (!s.done && still && idle > WAIT && !G.wall.off && p.x > SPOT.x0 && p.x < SPOT.x1 && p.y > SPOT.y) { s.done = true; s.t = 0; s.kind = roll() < RARE ? 1 : 0; s.home = k.st === 'home'; }
  return s;
}
