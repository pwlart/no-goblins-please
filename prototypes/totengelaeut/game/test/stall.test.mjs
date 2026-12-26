// Nib's stall, the two graves of the quarter and what they give: the wares are bought with the thrown head.
import test from 'node:test';
import assert from 'node:assert/strict';
import { LEVELS } from '../src/sim/levels/index.js';
import { create, enter, step, DT } from '../src/sim/sim.js';
import { newKeep, pack, unpack, toSave, stamp, trialKeep } from '../src/sim/keep.js';
import { purse, lying, tally, MAGNET } from '../src/sim/collect.js';
import { setGod } from '../src/sim/spot.js';
import { createHud } from '../src/hud.js';
import { createFinds } from '../src/view/finds.js';
import { TX } from '../src/texts.js';

const { quarter } = LEVELS;
const KEYS = { l: false, r: false, u: false, d: false, jump: false, throw: false };
const ids = n => Array.from({ length: n }, (_, i) => `k${i}`);
const rich = (n, o) => ({ ...trialKeep(quarter), coins: ids(n), ...o });
function place(G, x, y = 8, f = 1) {
  Object.assign(G.p, { x, y, base: y, vx: 0, vy: 0, ground: true, build: 0, inv: 0, freeze: 0, f, tHeld: false });
  Object.assign(G.s, { st: 'home', x, y: y + 1.3, vx: 0, vy: 0, idle: 0 });
}
// In the quarter, at x on the floor of the stall, with `armour` and a purse of `coins`, no foes. check 7 is the one before the
// stall: an earlier one would mend the armour as soon as he stands here. The quarter without its coins, so the purse is as said.
// Without the Funeral Detail too: its yard is next door, and coming from there would start the fight.
const BARE = { ...quarter, COINS: [], FORM: undefined, DOORS: {} };
function at(x, { coins = 0, armour = 0, keep = rich(coins), y = 8, f = 1, level = BARE } = {}) {
  const G = create({ area: level, keep, check: level.CHECK.length > 7 ? 7 : 0 }); G.en = []; place(G, x, y, f); G.p.armour = armour; return G;
}
const tick = (G, inp = {}) => { step(G, { ...KEYS, ...inp }); return G.ev.map(e => ({ ...e })); };
const run = (G, n, inp = {}) => { const seen = []; for (let i = 0; i < n; i++) seen.push(...tick(G, typeof inp === 'function' ? inp(i) : inp)); return seen; };
const of = (seen, type) => seen.filter(e => e.type === type);
const sales = seen => of(seen, 'sale').map(e => [e.id, e.ok, ...(e.why ? [e.why] : [])]);
const AIM = { flat: {}, up: { u: true }, low: { d: true } };
// One throw and everything it does, until the head is home.
const toss = (G, aim = 'flat') => run(G, 200, i => (i < 2 ? { throw: true, ...AIM[aim] } : {}));

// ---- the wares
test('the quarter sells a repair for 15 and a nightcap for 30, at the stall', () => {
  assert.deepEqual(quarter.WARES.map(w => [w.id, w.x, w.y, w.w, w.h, w.price]), [['repair', 480, 9.2, .5, 1, 15], ['cap', 480, 11.4, .6, .8, 30]]);
  assert.deepEqual(quarter.WARES.map(w => w.hit), [[8.6, 9.8], [11.2, 12.2]]);
  assert.deepEqual(quarter.MARKS.stall, { x0: 478, x1: 482, y: 8 });
  assert.deepEqual([LEVELS.cemetery.WARES, LEVELS.cemetery.MARKS.stall], [[], undefined]);
});

test('a repair needs broken armour and 15 coins', () => {
  for (const [coins, armour, want, after, spent] of [[15, 0, ['repair', true], 1, 15], [40, 0, ['repair', true], 1, 15], [14, 0, ['repair', false, 'poor'], 0, 0], [40, 1, ['repair', false, 'whole'], 1, 0], [0, 1, ['repair', false, 'whole'], 1, 0]]) {
    const G = at(476, { coins, armour }), seen = toss(G);
    assert.deepEqual(sales(seen), [want], `${coins} coins, armour ${armour}`);
    assert.deepEqual([G.p.armour, G.keep.spent, purse(G.keep), G.keep.perks], [after, spent, coins - spent, []]);
  }
});

test('the cap needs 30 coins and is sold once', () => {
  const poor = at(478, { coins: 29 });
  assert.deepEqual(sales(toss(poor, 'up')), [['cap', false, 'poor']]);
  assert.deepEqual([poor.keep.spent, poor.keep.perks, poor.p.armour], [0, [], 0]);
  const G = at(478, { coins: 70 });
  assert.deepEqual(sales(toss(G, 'up')), [['cap', true]]);
  assert.deepEqual([G.keep.spent, G.keep.perks, G.p.armour, purse(G.keep)], [30, ['cap'], 0, 40], 'the cap changes nothing but the picture');
  for (let i = 0; i < 3; i++) { place(G, 478); assert.deepEqual(sales(toss(G, 'up')), []); }
  assert.deepEqual([G.keep.spent, G.keep.perks], [30, ['cap']]);
});

test('the empty hook neither stops a throw nor uses it up', () => {
  // The same throw up with the cap on its hook and without it: without it the head flies exactly as if there were no stall.
  const flight = (level, keep) => {
    const G = at(478, { level, keep }), path = [];
    for (let i = 0; i < 100; i++) { tick(G, i < 2 ? { throw: true, u: true } : {}); path.push([G.s.st, G.s.x, G.s.y, !!G.s.paid]); }
    return path;
  };
  const sold = () => rich(100, { perks: ['cap'] });
  assert.deepEqual(flight(BARE, sold()), flight({ ...BARE, WARES: [] }, sold()));
  // A head on its way down that crosses the hook and then the armour: the hook lets it through, the armour is mended.
  for (const [perks, want] of [[['cap'], [['repair', true]]], [[], [['cap', true]]]]) {
    const G = at(476, { keep: rich(100, { perks }) });
    Object.assign(G.s, { st: 'fly', x: 479.3, y: 11.2, vx: 4, vy: -10, idle: 0 });
    assert.deepEqual(sales(run(G, 30)), want);
  }
});

test('the end card counts the same before and after a sale', () => {
  const held = quarter.COINS.slice(0, 40).map(c => c.id), G = at(478, { keep: { ...trialKeep(quarter), coins: [...held] } });
  const before = tally(G.keep, quarter);
  assert.equal(before.coins, 40);
  assert.deepEqual(sales(toss(G, 'up')), [['cap', true]]);
  assert.deepEqual([tally(G.keep, quarter), purse(G.keep), G.keep.spent], [before, 10, 30]);
});

test('a flat throw meets the armour and a throw up meets the cap, from where the plan says', () => {
  for (let x = 474.5; x <= 479; x += .25) assert.deepEqual(sales(toss(at(x, { coins: 60 }))), [['repair', true]], `flat from ${x}`);
  for (const x of [474.5, 477, 477.25, 477.5, 477.75, 478, 478.25, 478.5, 478.75]) assert.deepEqual(sales(toss(at(x, { coins: 60 }), 'up')), [['cap', true]], `up from ${x}`);
  // From the other side too: whoever has walked past turns round.
  assert.deepEqual(sales(toss(at(483, { coins: 60, f: -1 }))), [['repair', true]]);
});

test('one throw buys one thing, wherever it is thrown from and however', () => {
  for (const aim of Object.keys(AIM)) for (let x = 473; x <= 486; x += .25) for (const f of [1, -1]) {
    const G = at(x, { coins: 100, f }), seen = toss(G, aim);
    assert.ok(of(seen, 'sale').length <= 1, `${aim} from ${x}, ${f}: ${sales(seen)}`);
    assert.ok([0, 15, 30].includes(G.keep.spent));
  }
  // The next throw buys again.
  const G = at(476, { coins: 100 }); toss(G); G.p.armour = 0; place(G, 476); G.p.armour = 0;
  assert.deepEqual(sales(toss(G)), [['repair', true]]); assert.equal(G.keep.spent, 30);
});

test('a throw that has paid at an offering box buys nothing at the stall, and the other way round', () => {
  const L = { ...BARE, BOXES: [{ x: 479.6, y: 8 }] }, G = at(476, { coins: 100, level: L }), seen = toss(G);
  assert.equal(of(seen, 'sale').length + of(seen, 'offer').length, 1);
  assert.equal(G.keep.spent, 15);
});

test('a recalled skull buys nothing', () => {
  // It flies straight home, to 9.3 at x 470: from 9.3 right through the armour, from 13.9 through the nightcap's hook.
  for (const [y, id] of [[9.3, 'repair'], [13.9, 'cap']]) {
    const G = at(470, { coins: 100 }), w = quarter.WARES.find(w => w.id === id), seen = []; let through = false;
    Object.assign(G.s, { st: 'back', x: 486, y, idle: 0 });
    for (let i = 0; i < 90; i++) { seen.push(...tick(G)); through ||= Math.abs(G.s.x - w.x) < w.w && G.s.y > w.hit[0] && G.s.y < w.hit[1]; }
    assert.ok(through, `it passes through the ${id}`);
    assert.equal(G.s.st, 'home');
    assert.deepEqual([sales(seen), G.keep.spent], [[], 0]);
  }
});

test('nothing is sold to one in pieces or after the end', () => {
  for (const how of [G => { G.p.dead = 2; }, G => { G.phase = 'end'; }]) {
    const G = at(476, { coins: 100 }); how(G); Object.assign(G.s, { st: 'fly', x: 480, y: 9.2, vx: 0, vy: 0, idle: 0 });
    assert.deepEqual(sales(run(G, 3)), []);
  }
});

test('the purse never goes below 0, however clumsily he throws', () => {
  for (const coins of [0, 14, 15, 29, 30, 44, 45, 46, 200]) {
    const G = at(477, { coins }); let n = 0;
    for (let i = 0; i < 3600; i++) {
      // Forth and back under the wares, stops, late jumps, throws every way; every few seconds the armour breaks again.
      tick(G, { r: G.p.x < 484 && i % 230 < 70, l: G.p.x > 474 && i % 230 > 150, u: i % 160 < 60, d: i % 160 > 130, jump: i % 75 < 14, throw: i % 37 < 15 });
      if (i % 300 === 299) G.p.armour = 0;
      assert.ok(purse(G.keep) >= 0, `tick ${i}, ${coins} coins`); n += of(G.ev, 'sale').filter(e => e.ok).length;
    }
    assert.ok(G.keep.perks.filter(p => p === 'cap').length <= 1);
    assert.equal(G.keep.coins.length, coins);
    if (coins >= 15) assert.ok(n > 0, 'something was bought');
  }
});

test('the cap outlives death, save and area change, and the coins stay spent', () => {
  const G = at(478, { coins: 50 }); toss(G, 'up');
  G.p.armour = 0; G.p.inv = 0; G.p.y = G.L.deathY - 1; run(G, 200);
  assert.deepEqual([G.deaths, G.keep.perks, G.keep.spent], [1, ['cap'], 30]);
  const keep = unpack(pack(stamp(G)));
  assert.deepEqual([keep.perks, keep.spent, purse(keep)], [['cap'], 30, 20]);
  for (const to of ['cemetery', 'quarter']) { const H = enter(keep, to); run(H, 60); assert.deepEqual([H.keep.perks, H.keep.spent], [['cap'], 30]); }
  assert.deepEqual(Object.keys(newKeep()), Object.keys(keep), 'no new field: an old save still loads');
});

test('in the tick of a sale there is something to save, with the new purse and the cap', () => {
  for (const [aim, spent, perks] of [['flat', 15, []], ['up', 30, ['cap']]]) {
    const G = at(478, { coins: 50 }); let text = null;
    for (let i = 0; i < 100 && !text; i++) { tick(G, i < 2 ? { throw: true, ...AIM[aim] } : {}); if (of(G.ev, 'sale').length) text = toSave(G); }
    const keep = unpack(text);
    assert.ok(keep, aim);
    assert.deepEqual([keep.spent, purse(keep), keep.perks, keep.area], [spent, 50 - spent, perks, 'quarter']);
  }
  const G = at(476, { coins: 50 }); setGod(G, true);
  let seen = 0; for (let i = 0; i < 100; i++) { tick(G, { throw: i < 2 }); if (of(G.ev, 'sale').length) { seen++; assert.equal(toSave(G), null); } }
  assert.equal(seen, 1); assert.equal(G.own.spent, 0, 'god mode pays with play money');
});

test('coming up to the stall gets the skull valued, once a visit', () => {
  const G = at(474, { coins: 0, armour: 1 });
  const seen = run(G, 60, { r: true });
  assert.deepEqual(of(seen, 'valuation').map(e => e.rank), [0]);
  // Standing, jumping and dithering at the edge are all the same visit.
  place(G, 478.2); G.p.armour = 1;
  assert.equal(of(run(G, 600, i => ({ jump: i % 60 < 20, l: i % 40 < 6, r: i % 40 > 20 && i % 40 < 26 })), 'valuation').length, 0);
  run(G, 90, { l: true }); assert.ok(G.p.x < 476);
  assert.equal(of(run(G, 120, { r: true }), 'valuation').length, 1);
  for (const [coins, rank] of [[14, 0], [15, 1], [29, 1], [30, 2], [63, 2]]) assert.deepEqual(of(run(at(479, { coins }), 3), 'valuation').map(e => e.rank), [rank], `${coins} coins`);
  assert.equal(of(run(at(479, { coins: 9, y: 14.2 }), 1), 'valuation').length, 0, 'not from somewhere else');
  assert.equal(of(run(at(460, {}), 30), 'valuation').length, 0);
  const H = at(479, {}); run(H, 2); H.check = 8; H.p.armour = 0; H.p.inv = 0; H.p.y = H.L.deathY - 1; const after = run(H, 300);
  assert.equal(of(after, 'valuation').length, 0, 'he gets up beyond the stall');
  assert.equal(of(run(H, 90, { l: true }), 'valuation').length, 1);
});

// ---- the magnet
const floor = { x0: -60, x1: 60, y0: -2, y1: 0, kind: 'stone' };
const room = (COINS, solids = []) => ({ id: 'room', SOLIDS: [floor, ...solids], CHECK: [{ x: -30, y: 0 }], COINS });
// The head held in the air at (x, y), far from him.
function skull(a, x, y, { perks = ['magnet'], st = 'fly' } = {}) {
  const G = at(-20, { keep: { ...newKeep(), perks }, level: a, y: 0 });
  Object.assign(G.s, { st, x, y, vx: 0, vy: 0, idle: 0 }); return G;
}
const got = (G, n = 1) => of(run(G, n), 'coin').map(e => e.id);

test('the magnet draws in coins within 2.2 of the flying skull, and only of that', () => {
  assert.equal(MAGNET, 2.2);
  const a = room([{ id: 'near', x: 2.1, y: 5 }, { id: 'far', x: -2.4, y: 5 }, { id: 'below', x: 0, y: 2.9 }]);
  assert.deepEqual(got(skull(a, 0, 5)).sort(), ['below', 'near']);
  assert.deepEqual(got(skull(a, 0, 5, { perks: [] })), [], 'without the perk');
  assert.deepEqual(got(skull(a, 0, 5, { perks: ['boot', 'bell'] })), []);
  const G = skull(a, 0, 5), seen = run(G, 1);
  assert.deepEqual(of(seen, 'coin')[0], { type: 'coin', x: 2.1, y: 5, id: 'near', pull: true });
  assert.equal(of(run(G, 10), 'coin').length, 0, 'once');
  assert.equal(toSave(skull(a, 0, 5)), null);
  const H = skull(a, 0, 5); tick(H); assert.deepEqual(unpack(pack(H.keep)).coins.sort(), ['below', 'near']); assert.ok(toSave(H));
});

test('a recalled skull, which flies through masonry, draws nothing in', () => {
  const G = skull(room([{ id: 'a', x: 10, y: 5 }]), 14, 5, { st: 'back' });
  assert.deepEqual(got(G, 90), []);
});

test('the magnet never pulls a coin through masonry, a plank or a shut safe', () => {
  const coin = [{ id: 'a', x: 1.6, y: 5 }];
  for (const [what, o] of [['wall', { x0: .6, x1: .8, y0: 3, y1: 8 }], ['thin wall', { x0: .8, x1: .82, y0: 4.9, y1: 5.1 }]]) assert.deepEqual(got(skull(room(coin, [{ ...o, kind: 'stone' }]), 0, 5), 5), [], what);
  assert.deepEqual(got(skull(room([{ id: 'a', x: 0, y: 3.4 }], [{ x0: -2, x1: 2, y0: 3.9, y1: 4.2, kind: 'ledge' }]), 0, 5)), [], 'under a plank');
  assert.deepEqual(got(skull(room([{ id: 'a', x: 1.5, y: 4.2 }], [{ x0: .5, x1: 2.5, y0: 4.6, y1: 4.9, kind: 'stone' }, { x0: .5, x1: .7, y0: 3, y1: 4.9, kind: 'stone' }]), 0, 5)), [], 'walled in');
  // Past the end of a wall it comes.
  assert.deepEqual(got(skull(room(coin, [{ x0: .6, x1: .8, y0: 5.4, y1: 8, kind: 'stone' }]), 0, 5)), ['a']);
  const G = skull(room(coin, [{ x0: .6, x1: .8, y0: 3, y1: 8, kind: 'stone' }]), 0, 5); G.solids.at(-1).off = true;
  assert.deepEqual(got(G), ['a'], 'masonry that is gone hides nothing');
});

test('in the quarter the magnet leaves what lies under the street where it is', () => {
  const G = at(80, { keep: rich(0, { perks: ['magnet'] }), y: 0, level: { ...quarter, COINS: [{ id: 'c', x: 86, y: -1.4 }] } });
  Object.assign(G.s, { st: 'fly', x: 86, y: .3, vx: 0, vy: 0, idle: 0 });
  assert.deepEqual(got(G), []);
});

// ---- the two graves
const GIVEN = [['peg', 'peg'], ['horseshoe', 'magnet']];

test('the two goods want hands, and lie there until they have them', () => {
  for (const [id] of GIVEN) {
    const g = quarter.GOODS.find(o => o.id === id);
    const G = at(g.x - 3, { keep: rich(0), y: g.y - .8 }); Object.assign(G.s, { st: 'fly', x: g.x, y: g.y, vx: 0, vy: 0, idle: 0 });
    assert.equal(of(run(G, 1), 'good').length, 0, 'the skull does not fetch it');
    const H = at(g.x, { keep: rich(0), y: g.y - .8 }), seen = run(H, 1);
    assert.deepEqual(of(seen, 'good').map(e => e.id), [id]);
    assert.deepEqual(H.keep.goods, [id]);
    assert.deepEqual(lying(H).goods.map(o => o.id), GIVEN.map(v => v[0]).filter(v => v !== id));
  }
});

test('the graves of the quarter say what they miss once a visit, thank once and give their perk and armour', () => {
  for (const [id, perk] of GIVEN) {
    const g = quarter.GRAVES.find(o => o.wants === id);
    const G = at(g.x, { keep: rich(0), y: g.y });
    let seen = run(G, 120);
    assert.deepEqual(of(seen, 'plea').map(e => e.id), [id]);
    assert.deepEqual([G.p.armour, G.keep.given], [0, []]);
    place(G, g.x + 3, g.y); run(G, 5); place(G, g.x, g.y);
    assert.equal(of(run(G, 30), 'plea').length, 1, 'again on the next visit');
    G.keep.goods.push(id); seen = run(G, 30);
    assert.deepEqual(of(seen, 'thanks'), [{ type: 'thanks', x: g.x, y: g.y, id, perk }]);
    assert.deepEqual([G.p.armour, G.keep.given, G.keep.perks, G.keep.goods], [1, [id], [perk], [id]]);
    G.p.armour = 0; place(G, g.x + 3, g.y); G.p.armour = 0; run(G, 5); place(G, g.x, g.y); G.p.armour = 0; seen = run(G, 30);
    assert.deepEqual([of(seen, 'thanks'), of(seen, 'plea'), G.p.armour], [[], [], 0]);
    const keep = unpack(pack(stamp(G)));
    assert.deepEqual([keep.given, keep.perks], [[id], [perk]]);
    assert.equal(tally(keep, quarter).dead, 1);
    assert.deepEqual(lying({ L: quarter, keep }).goods.map(o => o.id), GIVEN.map(v => v[0]).filter(v => v !== id), 'a given one does not lie there again');
  }
});

// ---- what one reads and sees
const both = key => { assert.ok(TX[key], key); assert.equal(TX[key].length, 2, key); assert.ok(TX[key].every(s => typeof s === 'string' && s), key); };

test('every line of the stall, the goods and the graves is there in German and English', () => {
  for (const key of ['stall', 'valuation_0', 'valuation_1', 'valuation_2', 'ware_repair', 'ware_cap', 'sale_poor', 'sale_whole', 'check_bare', 'plea_peg', 'plea_horseshoe', 'thanks_peg', 'thanks_horseshoe']) both(key);
  assert.deepEqual(TX.stall, ['Kostenlose Schädelbewertung!', 'Complimentary skull valuation!']);
  assert.deepEqual([TX.ware_repair, TX.ware_cap], [['Rüstung flicken: {p}', 'Mend armour: {p}'], ['Nachtmütze: {p}', 'Nightcap: {p}']]);
  assert.deepEqual(TX.sale_poor, ['Anschreiben? Du bist doch schon tot.', 'On credit? You are already dead.']);
  assert.deepEqual(TX.thanks_peg, ['Hält. Behalt sie.', 'That holds. Keep them.']);
});

const spoken = () => { const said = [], fx = { puff() {}, sparks() {}, toss() {}, say: key => said.push(key) }; return { said, fx }; };

test('the picture says what has happened at the stall, the graves and the bare checkpoint', () => {
  const finds = createFinds({ has: () => false }), { said, fx } = spoken(), G = { L: quarter, p: { x: 0, y: 0, f: 1 } };
  const hear = e => { said.length = 0; finds.event(G, { x: 480, y: 9, ...e }, fx); return said.join(); };
  assert.equal(hear({ type: 'valuation', rank: 2 }), 'valuation_2');
  assert.equal(hear({ type: 'sale', id: 'repair', ok: false, why: 'poor' }), 'sale_poor');
  assert.equal(hear({ type: 'sale', id: 'repair', ok: false, why: 'whole' }), 'sale_whole');
  assert.equal(hear({ type: 'sale', id: 'cap', ok: false, why: 'owned' }), '');
  assert.equal(hear({ type: 'sale', id: 'cap', ok: true }), 'sold_cap');
  assert.equal(hear({ type: 'sale', id: 'repair', ok: true }), 'sold_repair');
  for (const id of ['peg', 'horseshoe']) { assert.equal(hear({ type: 'plea', id }), 'plea_' + id); assert.equal(hear({ type: 'thanks', id }), 'thanks_' + id); }
  assert.equal(hear({ type: 'thanks', id: 'eye' }), 'thanks', 'the cemetery keeps its words');
  assert.equal(hear({ type: 'check', i: quarter.CHECK.findIndex(c => c.name === 'nib') }), 'check_bare');
  assert.equal(hear({ type: 'check', i: 0 }), '');
  assert.equal(hear({ type: 'coin', id: 'a', pull: true }), '');
});

// Draws once around (x, y) and returns the names of the models asked for.
function picture(finds, G, x, y, has = () => true) {
  const asked = new Set(), none = () => {};
  const c = { t: 1.2, add: none, late: none, P: [], lights: [], box: none, seg: none, flame: none, model: n => { asked.add(n); return has(n); }, near: (ax, ay) => Math.abs(ax - x) < 20 && Math.abs(ay - y) < 12 };
  finds.draw(G, c); return asked;
}

test('stall, goods and graves are drawn, with models and without', () => {
  for (const has of [() => true, () => false]) {
    const finds = createFinds({ has: () => false, size: {} }), keep = rich(40);
    const G = () => create({ area: 'quarter', keep });
    let asked = picture(finds, G(), 480, 9, has);
    for (const n of ['stall', 'breastplate', 'nightcap', 'stallsign', 'price_repair', 'price_cap']) assert.ok(asked.has(n), n);
    keep.perks.push('cap'); asked = picture(finds, G(), 480, 9, has);
    assert.ok(!asked.has('nightcap') && asked.has('breastplate'), 'the hook is empty');
    assert.ok(picture(finds, G(), 192, 20, has).has('peg'));
    assert.ok(picture(finds, G(), 354, 16, has).has('horseshoe'));
    keep.given.push('peg', 'horseshoe');
    for (const [id, g] of [['peg', quarter.GRAVES[0]], ['horseshoe', quarter.GRAVES[1]]]) assert.ok(picture(finds, G(), g.x, g.y, has).has(id), id);
    // A coin on its way to the head.
    finds.event(G(), { type: 'coin', id: 'a', x: 10, y: 1, pull: true }, spoken().fx);
    assert.ok(picture(finds, G(), 10, 1, has).has('coin')); for (let i = 0; i < 60; i++) finds.update(DT);
    keep.coins.push(...quarter.COINS.map(c => c.id));
    assert.ok(!picture(finds, G(), 10, 1, has).has('coin'), 'it has arrived');
  }
});

test('the account at the top shows the two new goods, and the purse at the stall', () => {
  const on = new Set(), el = { innerHTML: '', classList: { toggle: (c, v) => (v ? on.add(c) : on.delete(c)), remove: c => on.delete(c) }, get firstChild() { return el.innerHTML || null; } };
  const hud = createHud(el), G = { t: 10, phase: 'play', ev: [], keep: { coins: ['a'], spent: 0, goods: [], given: [], teeth: [] } };
  const svgs = () => el.innerHTML.split('<svg').length - 1;
  hud.reset(G); G.keep.goods = ['peg', 'horseshoe']; hud.look(G); assert.equal(svgs(), 3);
  G.keep.goods = []; G.keep.given = ['peg', 'horseshoe']; hud.look(G); assert.equal(svgs(), 3); assert.equal(el.innerHTML.split('gone').length - 1, 2);
  for (const type of ['sale', 'valuation']) { G.t += 10; G.ev = [{ type }]; hud.look(G); hud.draw(G, true); assert.ok(on.has('on'), type); }
});
