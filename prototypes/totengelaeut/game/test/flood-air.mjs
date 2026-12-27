// Free play for flood.mjs (?air), for what the game's way can do that no move of the cases tries: a press in the air, a press
// at any moment, from ring to ring with no floor between. From each place seeded runs of buttons, each combination held for a
// while: with a sticky grip throw is a short press, with way 1 it is held. A module of its own, like flood-hand.mjs.
export const airOf = url => new URL(url).searchParams.has('air');

export function wander(x, y, to, { G, as, clean, tick, settle }, runs = 200) {
  let a = (Math.round(x * 8) * 73856093 ^ Math.round(y * 16) * 19349663) >>> 0;
  const r = () => { a = a + 0x6D2B79F5 >>> 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t ^= t + Math.imul(t ^ t >>> 7, 61 | t); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  as.raw = true;
  for (let n = 0; n < runs; n++) {
    clean(x, y, n & 1 ? -1 : 1);
    let k = {}, left = 0, press = 0, alive = true;
    const way = r() < .5 ? -1 : 1, long = 90 + r() * 330 | 0;
    for (let i = 0; i < long && alive; i++) {
      if (left-- <= 0) {
        left = 3 + r() * 28 | 0;
        const d = r(); k = { l: d < (way < 0 ? .55 : .15), r: d > (way > 0 ? .45 : .85), u: r() < .4, d: r() < .1, jump: r() < .45 };
        press = !G.grip.sticky ? (r() < .65 ? 99 : 0) : r() < .45 ? 2 : 0;
      }
      alive = tick({ ...k, throw: press-- > 0 });
    }
    if (alive) settle(to);
  }
  as.raw = false;
}
