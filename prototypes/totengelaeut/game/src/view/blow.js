// Blows with weight: a trail of embers behind the flying skull, sparks as streaks, wax that flies hot, a short light at a kill.
// Picture only; the rules know nothing of it.
export const KEEP = .24, FAST = 6, LIGHT = .16; // seconds of trail; speed from which the skull leaves one; seconds of light at a kill
const HOT = [1.9, .62, .13];

// Wax flies glowing and is cold when it lies: colour and glow by its age.
export const hot = t => { const k = Math.exp(-t * 1.7); return [.62 + .38 * k, .50 - .33 * k, .30 - .28 * k, .8 * k]; };

export function createBlow() {
  let way = [], lit = [];
  const seg = (S, a, b, wa, wb, ca, cb) => S.push(...a, wa, ...ca, 0, ...b, wb, ...cb, 0); // from a to b: half width and colour at each end
  return {
    clear() { way = []; lit = []; },
    update(s, dt) {
      for (const q of way) q.t += dt; way = way.filter(q => q.t < KEEP); for (const q of lit) q.t += dt; lit = lit.filter(q => q.t < LIGHT);
      const v = Math.hypot(s.vx, s.vy), flies = (s.st === 'fly' || s.st === 'back') && !s.wet;
      if (!flies) { if (s.st === 'home') way = []; return 0; }
      if (v > FAST) way.push({ x: s.x, y: s.y, t: 0, v }); return v > FAST ? v : 0;
    },
    kill(x, y, big) { lit.push({ x, y, t: 0, k: big ? 1.4 : 1 }); },
    // One spark: bright at its head, the tail as long as it is fast.
    spark(S, q, f) {
      const v = Math.hypot(q.vx, q.vy, q.vz), l = Math.min(.55, v * .045) / Math.max(v, .01), g = 1.35 * Math.sqrt(f), c = q.c.map(n => n * g);
      const w = q.size * .75 * (.4 + .6 * f), at = k => [q.x + q.vx * l * k, q.y + q.vy * l * k, q.z + q.vz * l * k];
      seg(S, at(.18), at(0), 0, w, c, c); seg(S, at(0), at(-1), w, 0, c, [0, 0, 0]);
    },
    draw(S, P, lights, head) {
      const p = head ? [...way, { x: head[0], y: head[1], t: 0, v: way.at(-1)?.v || 0 }] : way;
      for (let i = 1; i < p.length; i++) {
        const a = p[i], b = p[i - 1], ka = (1 - a.t / KEEP) ** 2, kb = (1 - b.t / KEEP) ** 2, m = Math.min(1, a.v / 16); if (Math.hypot(a.x - b.x, a.y - b.y) > 2.5) continue;
        seg(S, [a.x, a.y, -.12], [b.x, b.y, -.12], .34 * (.3 + .7 * ka), .34 * (.3 + .7 * kb), HOT.map(n => n * ka * .52 * m), HOT.map(n => n * kb * .52 * m));
        seg(S, [a.x, a.y, -.10], [b.x, b.y, -.10], .12 * ka, .12 * kb, HOT.map(n => n * ka * .85 * m), HOT.map(n => n * kb * .85 * m));
      }
      for (const q of lit) { const k = (1 - q.t / LIGHT) ** 2 * q.k; lights.push({ x: q.x, y: q.y + .2, z: 1.1, r: 7, c: [7 * k, 3.4 * k, 1.1 * k] }); P.push(q.x, q.y + .1, .5, .35 + 2.2 * q.t / LIGHT * .5, 1.5 * k, .8 * k, .3 * k, 0); }
    },
  };
}
