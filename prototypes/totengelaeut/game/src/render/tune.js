// Keeps the picture fluid: watches the time per picture and picks a level of quality. Pure, so node can test it.
// cost: rough work per picture compared with the first level; measured on an Intel Iris Xe (131 ms = 1).
export const LEVELS = [
  { tier: 'high', scale: 1, cost: 1 }, { tier: 'high', scale: .82, cost: .72 }, { tier: 'mid', scale: 1, cost: .32 },
  { tier: 'mid', scale: .82, cost: .265 }, { tier: 'mid', scale: .67, cost: .205 },
  { tier: 'low', scale: 1, cost: .14 }, { tier: 'low', scale: .82, cost: .118 }, { tier: 'low', scale: .67, cost: .10 },
];
const SLOW = .0215, BAD = .030, FAST = .0180, GOAL = .0155;
const mid = a => [...a].sort((x, y) => x - y)[a.length >> 1];

// first: level to start with (and the best one ever used); apply(level, index) is called for every change.
export function createTuner(apply, first = 0) {
  let at = first, a = [], sum = 0, skip = 3, slow = 0, fast = 0, wait = 12, since = 99, up = false, weak = 0, stall = 0;
  const go = i => { at = i; a = []; sum = 0; skip = 3; slow = fast = since = 0; apply(LEVELS[i], i); };
  return {
    get at() { return at; },
    // Start lower than allowed: the picture gets better later if there is time for it.
    from(i) { if (at < i) go(i); },
    // No graphics card at all: start with the last level.
    least() { if (at < LEVELS.length - 1) go(LEVELS.length - 1); weak = 2; },
    // True when even the last level stays slow.
    get weak() { return weak >= 2; },
    // dt: raw seconds since the last picture; gpu: milliseconds the graphics card needed, 0 if unknown.
    step(dt, gpu = 0) {
      if (dt > 1.5) { a = []; sum = 0; if (++stall < 2) return; stall = 0; if (at < LEVELS.length - 1) go(LEVELS.length - 1); else weak++; return; } // once is a hitch, twice in a row is a computer that draws without a graphics card
      stall = 0; if (skip > 0) { skip--; return; } // a pause of the whole page, or the hitch of the last change
      a.push(dt); sum += dt; const m = mid(a);
      // Clearly too slow: one second (at least four pictures) is enough, and the jump goes straight to a level that should fit.
      if (m > BAD && sum >= .9 && a.length >= 4) {
        const n = a.length, s = [...a].sort((x, y) => x - y), even = s[n * .9 | 0] - s[n * .1 | 0] < .004; const took = sum; a = []; sum = 0; since += took;
        if (gpu > 0 && gpu < m * 400 && even) return; // the display itself is slow (30 Hz, power saving): less quality would not help
        if (at === LEVELS.length - 1) { weak++; return; }
        // the wait for the display can double m, so the card's own time is the better guide
        const work = gpu > 0 ? Math.max(gpu / 1000, m / 2) : m, want = LEVELS[at].cost * GOAL / work; let i = at + 1; while (i < LEVELS.length - 1 && LEVELS[i].cost > want) i++;
        if (up && since < 20) wait *= 4; up = false; go(i); return;
      }
      if (a.length < 50) return; const avg = sum / a.length, took = sum; a = []; sum = 0; since += took;
      if (avg > SLOW) { // a little too slow: two rounds in a row, then one level
        fast = 0; if (++slow < 2) return; slow = 0; if (at === LEVELS.length - 1) { weak++; return; } if (up && since < 20) wait *= 4; up = false; go(at + 1); return;
      }
      slow = 0; weak = 0; if (avg > FAST) { fast = 0; return; } fast += took; if (at <= first || fast < wait) return;
      if (gpu > 0 && gpu * LEVELS[at - 1].cost / LEVELS[at].cost > 13) return; // the next level up would not fit
      go(at - 1); up = true;
    },
  };
}
