// The little account at the top left: coins, grave goods, teeth. It shows for a few seconds when one of them changes.
import { purse, tally } from './sim/collect.js';
import { played } from './sim/keep.js';

// The account on the end card: the real run's time and deaths, as in the save, and what there was to be had in this area.
export function account(G) {
  const s = Math.floor(played(G)), n = tally(G.keep, G.L);
  return { t: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, d: G.deaths, z: n.teeth, c: n.coins, n: n.of.coins, g: n.dead, zn: n.of.teeth, gn: n.of.dead };
}

const SHOW = 3; // seconds of play
const svg = body => `<svg viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`, INK = '#241c12', BONE = '#efe6d0';
// The rubber chicken, for the end card of the works.
export const HEN = `<svg viewBox="0 0 24 24" width="1.3em" height="1.3em" style="vertical-align:-.25em" aria-hidden="true"><path d="M13 8V5q0-3 3-3t3 3l3.5 1.5L19 8v5q0 6-7 6-7 0-10-8 4 2 7 0 1-3 4-3z" fill="#f2c83a"/><path d="M14.5 2.6q1.5-2.4 3.5-.4l-1.4 1.4z" fill="#d8443a"/><circle cx="16.6" cy="5" r=".9" fill="#241c12"/><path d="M10 19v3.5M14 18.6v3.9" stroke="#e0862c" stroke-width="1.8"/></svg>`;
const ICON = {
  coin: svg(`<circle cx="12" cy="12" r="10" fill="#e9b84c"/><circle cx="12" cy="12" r="6.4" fill="none" stroke="#7a5412" stroke-width="1.8"/><path d="M12 8.6v6.8" stroke="#7a5412" stroke-width="2"/>`),
  dentures: svg(`<path d="M2 6q10-4 20 0v4H2z" fill="#d98276"/><path d="M2 14h20v4q-10 4-20 0z" fill="#d98276"/><path d="M3.5 10h3v3h-3zM7.8 10h3v3.4h-3zM12.2 10h3v3.4h-3zM16.6 10h3v3h-3z" fill="${BONE}"/>`),
  eye: svg(`<circle cx="12" cy="12" r="10" fill="${BONE}"/><circle cx="14" cy="11" r="4.6" fill="#4f86a8"/><circle cx="14.6" cy="10.6" r="2" fill="${INK}"/>`),
  shoe: svg(`<path d="M6 2h8v10q1 3 5 4t4 4H3v-2q2-3 2-7z" fill="#b9774a"/><path d="M3 20.5h20V23H3z" fill="#6e4326"/>`),
  peg: svg(`<path d="M7 2h3.4l.9 8-1.6 2 1 10H7.5z" fill="#c99a5c"/><path d="M17 2h-3.4l-.9 8 1.6 2-1 10h3.2z" fill="#b08248"/><circle cx="12" cy="11" r="2.6" fill="none" stroke="#9aa0a8" stroke-width="1.6"/>`),
  horseshoe: svg(`<path d="M5 21V11a7 7 0 0 1 14 0v10" fill="none" stroke="#b9bec6" stroke-width="4.4"/><path d="M4 9.5h2M5.5 15h-1M18 9.5h2M19.5 15h-1" stroke="${INK}" stroke-width="1.8" stroke-linecap="round"/>`),
  hobnails: svg(`<path d="M7 2h9q2 6-1 10 3 5 1 8-4 3-8 0-2-3 1-8-4-5-2-10z" fill="#8a5a36"/><path d="M9 5h.1M14 5h.1M10 8.5h.1M13 8.5h.1M10 15.5h.1M13.5 15.5h.1M9.5 19h.1M12 19.5h.1M14.5 19h.1" stroke="#d5dae2" stroke-width="2.2" stroke-linecap="round"/>`),
  // The skull itself, once it wears the nightcap bought at Nib's stall.
  skull: svg(`<path d="M5 14a7 6.5 0 0 1 14 0q0 2.6-2.4 3.8V22H7.4v-4.2Q5 16.6 5 14z" fill="${BONE}"/><circle cx="9.4" cy="14.4" r="2" fill="${INK}"/><circle cx="14.8" cy="14.4" r="2" fill="${INK}"/><path d="M10.6 19v3M13.4 19v3" stroke="${INK}" stroke-width="1"/><path d="M4.4 11.6Q6 2.4 13 3q6 .6 8.4 6.4-4-2-5.4.4-5-1.6-11.6 1.8z" fill="#b8493f"/><path d="M4.2 11.8q6-3.6 13.4-1.4" fill="none" stroke="#f4ead6" stroke-width="2.4" stroke-linecap="round"/><circle cx="21.4" cy="10.6" r="2.2" fill="#f4ead6"/>`),
  tooth: svg(`<path d="M4 7q0-5 4.6-4.6Q11 2.8 12 3.6q1-.8 3.4-1.2Q20 2 20 7q0 4-2 7-.6 8-2.8 8-1.6 0-1.8-5-.2-3-1.4-3t-1.4 3q-.2 5-1.8 5Q6.6 22 6 14 4 11 4 7z" fill="${BONE}"/>`),
};

// "Anew" counts when it is asked for twice. at: the last press while it was asked for, or null. The second one counts after
// SURE[0] and within SURE[1] milliseconds of the one before, so that no row of quick presses erases anything.
export const SURE = [400, 4000];
export function twice(at, now) {
  if (at === null || now - at > SURE[1]) return { at: now, ask: true };
  return now - at < SURE[0] ? { at: now } : { at: null, erase: true };
}

export function createHud(el) {
  let sig = '', until = -1;
  // The purse goes along from area to area; grave goods and teeth are those of the area one is in.
  const read = G => { const k = G.keep, L = G.L, here = list => L ? list.filter(id => L.GRAVES.some(g => g.wants === id)) : list; return { coins: purse(k), ever: k.coins.length, goods: here(k.goods), given: here(k.given), cap: !!k.perks?.includes('cap'), teeth: L ? tally(k, L).teeth : k.teeth.length }; };
  const key = v => `${v.coins}|${v.goods}|${v.given}|${v.teeth}|${v.cap}`;
  function paint(v) {
    const part = (icon, n, cls = '') => `<span class="${cls}">${ICON[icon]}${n === undefined ? '' : `<b>${n}</b>`}</span>`;
    el.innerHTML = [v.cap ? part('skull') : '', v.ever || v.coins ? part('coin', v.coins) : '', ...['dentures', 'eye', 'shoe', 'peg', 'horseshoe', 'hobnails'].map(id => v.given.includes(id) ? part(id, undefined, 'gone') : v.goods.includes(id) ? part(id) : ''), v.teeth ? part('tooth', v.teeth) : ''].join('');
  }
  return {
    reset(G) { sig = key(read(G)); until = -1; el.classList.remove('on'); },
    // After a rule step. An offering or a sale that was refused shows the account too: that is where the reason is. So does
    // coming up to Nib's stall, to see what one can afford.
    look(G) {
      const v = read(G), k = key(v);
      if (k !== sig || G.ev.some(e => e.type === 'offer' || e.type === 'sale' || e.type === 'valuation')) { sig = k; paint(v); if (el.firstChild) until = G.t + SHOW; }
    },
    draw(G, play) { el.classList.toggle('on', play && G.phase === 'play' && G.t < until); },
  };
}
