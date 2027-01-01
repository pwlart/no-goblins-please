// Everything one sees, drawn from the rules' state. update() follows the state once per picture, draw() only reads it.
import { createBlow, hot } from './blow.js';
import { createAreas, kitOf } from '../areas.js';
import { jawAt, laughing } from '../laugh.js';
import { V, Q } from '../math.js';
import { BOX, SPH, CYL, TOR, LIGHTS } from '../render/renderer.js';
import { COL } from '../render/kit.js';
import { LEVELS } from '../sim/levels/index.js';
import { floorAt } from '../sim/sim.js';
import { loadAssets, lettering } from './manifest.js';
import { openSky, LIT, WARM, NICHES } from './world.js';
import { createBelow, BOARDS, paintNotice } from './below.js';
import { beam, inVault } from '../sim/below.js';
import { drawQuarter, shot, boards } from './quarter.js';
import { createFlats, flatsShot, insideFlats } from './flats.js';
import { drawWorks, worksShot, worksSigns, WORKS_AIR } from './works.js';
import { drawChase, flatten, headHidden, headLight, headLook, headPic } from './chase.js';
import { worksCamera, thiefMark } from './works-cam.js';
import { cloakOn } from '../sim/figure.js';
import { drawPolisher, drawHooks, fallPolisher } from './polisher.js';
import { carveSign, paintBoard, paintBill, paintPointer, secretLetters, drawSecretSigns } from './signs.js';
import { liftSignLetters, drawLiftSign } from './liftsign.js';
import { createMounts } from './mounts.js';
import { createMarks } from './marks.js';
import * as D from './actors.js';
import { createFinds, stallBoards, chainPoints, drawLink } from './finds.js';
import { createSecrets } from './secrets.js';
import { giftCamera, giftPose, giftSkull, giftSkullAt, giftWind } from './gift.js';
import { createDrillView, createHaul, facing, quake, surge } from './trainer.js';
import { pulling, loaded } from '../sim/pull.js';
import { createSplint } from './splint.js';
import { createExtras, loadExtras } from './extras.js';
import { quiet, lessons, riddles, chaseLines } from './hints.js';
import { T, TX } from '../texts.js';

const { Rig, BONE, IRON } = D, PI = Math.PI, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k, ease = k => k * k * (3 - 2 * k), YAW = a => Q.axis(0, 1, 0, a), ROLL = a => Q.axis(0, 0, 1, a);
const KICKING = .3, GIVING = 1.1; // seconds the leg takes through a low throw; seconds of handing over
const FIRE = [1.5, .55, .10], DUST = [.020, .021, .023], SPARK = [2.4, 1.2, .35], DROP = [.16, .20, .28], PALE_DUST = [.24, .20, .17]; // PALE_DUST: over the clouds, where the night's dust would read as soot

// level: the area dressed at the start; from then on the one of the game on screen (areas.js). What stands at a place of the
// cemetery's is asked for only there. trainer: the chain trainer's shell side (its words, its ghost), for view/trainer.js.
export async function createView(R, { fg = true, laugh: which = 0, level = LEVELS.cemetery, trainer = null } = {}) { const roll = which ? () => which === 2 ? 0 : 1 : Math.random; // ?laugh=1 or 2 fixes the laugh for a test
 
  const A = await loadAssets(R), areas = createAreas(R, A, { fg }); D.useAssets(A); let world, back, dressed = null, words = '';
  // Lettering is drawn again when the language changes; the meshes keep their numbers.
  // His own stone counts his deaths: it alone is carved again when the number changes.
  let dead = -1, rulerT = -1;
  function letters(deaths = 0) {
    const key = T('blank').join(), fresh = key !== words;
    if (fresh) {
      words = key;
      A.ids.blank = carveSign(R, 'blank', 1.55, T('blank')); A.ids.klapper = carveSign(R, 'klapper', .78, T('graveK')); A.ids.plate = carveSign(R, 'plate', 3.1, T('plate'));
      A.ids.waitsign = lettering(R, 'waitsign', 2.7, (g, w, h) => paintBoard(g, w, h, T('waitSign'), '#10130f', '#ffb14a'), 768); A.ids.door = lettering(R, 'door', 3.4, (g, w, h) => paintBoard(g, w, h, T('doorSign'), '#2b1a0e', '#f4dca6'), 768); A.ids.bill = lettering(R, 'bill', .72, (g, w, h) => paintBill(g, w, h, T('billPaper')), 384);
      // the quarter's signs: painted boards, the grave's one is stone; the signpost points with pictures
      for (const [n, w, ground, ink] of [['q_workshop', 2.9, '#2b1a0e', '#f4dca6'], ['q_cellar', 2.3, '#17120d', '#e8cf8f'], ['q_washing', 2.9, '#cfc7b4', '#231c14'], ['q_break', 2.4, '#10130f', '#ffb14a'], ['q_angel', 1.7, '#3a2b12', '#ffdf9a']]) A.ids[n] = lettering(R, n, w, (g, W, H) => paintBoard(g, W, H, T(n), ground, ink), 768);
      for (const [n, key, w] of BOARDS) A.ids[n] = lettering(R, n, w, (g, W, H) => paintNotice(g, W, H, T(key)), 768); // the trial stretch's signs (view/below.js hangs them)
      A.ids.q_grave = carveSign(R, 'q_grave', 2.4, T('q_grave'), 768);
      A.ids.q_onloan = lettering(R, 'q_onloan', 2.2, (g, W, H) => paintBoard(g, W, H, T('q_onloan'), '#cfc7b4', '#231c14'), 512); // the collector's empty place
      A.ids.q_toStall = lettering(R, 'q_toStall', 2.1, (g, W, H) => paintPointer(g, W, H, 'skull'), 384); A.ids.q_toShop = lettering(R, 'q_toShop', 2.1, (g, W, H) => paintPointer(g, W, H, 'coffin'), 384);
    }
    if (fresh) stallBoards(R, A), loadExtras(R, A), worksSigns(R, A), secretLetters(R, A), liftSignLetters(R, A);
    if (fresh || deaths !== dead) { dead = deaths; A.ids.own = carveSign(R, 'own', .86, T('ownGrave').map(s => s.replace('{n}', deaths)), 512); }
  }
  // The lettering first: the scenery takes it along.
  // again: files have come late, so the same area is built once more (main.js).
  const dress = (id, again) => { if (id === dressed && !again) return; letters(dead < 0 ? 0 : dead); dressed = id; const d = areas.dress(id, true); world = d; back = d.back; };
  await areas.load(level.id); dress(level.id);
  const scarf = new D.Scarf(R), finds = createFinds(A), secrets = createSecrets(A); let lesson = lessons(), riddle = riddles(), chased = chaseLines();
  const splint = createSplint(A), extras = createExtras(A), below = createBelow(A), flats = createFlats(A), drill = createDrillView(R, A, { trainer });
  // On the chain: how far the hanging has taken hold of the picture, the hand over hand, the handing over, the laugh after.
  let hk = 0, lenWas = 0, climbPh = 0, climbT = 9, giveT = 0, thankT = 0;

  const mounts = createMounts(A), marks = createMarks(), hits = createBlow(); let bump = { t: 9, dir: [0, 1, 0], k: 0 }; // bump: the skull just struck something
  const gesture = createHaul(); let pull = null, turned = null; // the pull by hand (view/trainer.js); turned: the side he faces
  let t = 0, cam = null, prev = new Map(), parts = [], bits = [], said = { s: '', t: 0 }, next = null, shake = 0, boltT = 9, bolt = { x: 0, y: 26 }, giantT = 99, tollT = -1, bellT = -1, billT = -1, billAt = [0, 0, 0], edge = 1.1, deep = 0, dark = 0, shade = 0, turn = -.5, land = 0, away = 0, idle = 0, kick = 0, breach = 9, punt = 0, hint = new Set(), pale = false, deaths = 0, lastG = null, pose = null, fade = 0, laugh = { t: -1, done: false, kind: 0 }, ha = 0, sn = 1, asp = 1.78;
  const rnd = () => { sn = (sn * 16807) % 2147483647; return sn / 2147483647; }, rr = (a, b) => a + (b - a) * rnd();
  const puff = (x, y, z, n, c, { v = 2, up = 1, size = .5, life = .9, g = 0, a = .35, dir = 0, add = false, spark = false } = {}) => { for (let i = 0; i < n; i++) { const an = rr(0, 6.28), s = v * rr(.3, 1); parts.push({ x: x + rr(-.15, .15), y: y + rr(-.1, .15), z: z + rr(-.3, .5), vx: Math.cos(an) * s + dir * v, vy: Math.sin(an) * s * .5 + up * rr(.3, 1), vz: rr(-.6, .8), t: 0, life: life * rr(.6, 1.3), size: size * rr(.6, 1.3), c: pale && c === DUST ? PALE_DUST : c, g, spark, a: add ? 0 : a }); } };
  const sparks = (x, y, n, v = 6, c = SPARK) => puff(x, y, .4, n, c, { v, up: 2.5, size: .05, life: .5, g: 14, add: true, spark: true });
  const toss = (name, p, v, s, o = {}) => bits.push({ name, p: [...p], v, q: Q.axis(rnd(), rnd(), rnd(), rr(0, 6)), w: [rr(-1, 1), rr(-1, 1), rr(-1, 1)], spin: rr(4, 13), s, t: 0, life: 2.6, ...o });
  // wait: it comes after the line that is being said, not in its place (the checkpoint beside Nib's stall after his valuation).
  const say = (msg, sec = 2.6, wait = false) => { if (wait && said.t > 0 && !said.lesson) next = { s: msg, t: sec }; else said = { s: msg, t: sec }; }, once = (id, msg, sec) => { if (!hint.has(id)) { hint.add(id); say(T(msg), sec); } };
  const flash = (x, y = 26) => { bolt = { x, y }; boltT = 0; };
  const fx = { puff, sparks, say: (key, sec, wait, vars) => say(T(key, vars), sec, wait), toss: (name, x, y, n) => { for (let i = 0; i < n; i++) toss(name, [x + rr(-.5, .5), y + rr(-.3, .7), rr(-.4, .9)], [rr(-4, 4), rr(1, 6), rr(0, 3)], rr(.1, .24)); } };

  // inp: the keys of the rule step just taken, for the glow at the ring they would reach.
  function events(G, inp) {
    drill.aim(G, inp);
    const p = G.p, cem = G.L.id === 'cemetery', above = cem && p.y > 40, wet = () => (!cem || p.x < 136 || p.x > 199) && openSky(G.L.MARKS, p) > .5; pale = above && p.x < 300; for (const e of G.ev) {
      finds.event(G, e, fx); if (e.type === 'thanks') { giveT = GIVING; thankT = 3.2; }
      shake = Math.max(shake, splint.event(G, e, fx), drill.event(G, e, fx));
      const { x, y } = e; switch (e.type) {
        case 'bite': sparks(x, y, 14, 3.5, [2.3, 1.7, .8]); puff(x, y, .3, 4, DUST, { v: .9, size: .2 }); shake = Math.max(shake, .05); break;
        case 'rattle': if (e.v >= 8) { sparks(x, y, 7, 2.5, [1.8, 1.5, 1]); shake = Math.max(shake, .04); } break;
        case 'leap': puff(x, y + .2, .3, 6, DUST, { v: 1.3, size: .26 }); sparks(x, y + 1.3, 5, 2, [1.6, 1.4, 1]); break;
        case 'stand': puff(x, y + .03, .3, 4, DUST, { v: .8, size: .18 }); land = .35; break;
        case 'jump': puff(x, y + .05, .3, 5, DUST, { v: 1.2, up: .4, size: .28 }); break;
        case 'land': land = Math.min(1, e.v / 16); puff(x, y + .05, .3, 5 + e.v * .5 | 0, DUST, { v: 1.8, up: .3, size: .32 }); if (wet()) puff(x, y + .05, .5, 9, DROP, { v: 2.4, up: 1.8, size: .035, g: 12, life: .4, add: true }); if (e.v > 14) shake = Math.max(shake, .10); break;
        case 'step': if (wet()) puff(x, y + .04, .4, 4, DROP, { v: 1.2, up: 1.5, size: .028, g: 12, life: .32, add: true }); else puff(x, y + .04, .2, 2, DUST, { v: .6, up: .3, size: .22 }); break;
        case 'throw': kick = 1; puff(x, y, .3, 5, FIRE, { v: 1.4, size: .055, life: .3, add: true }); break;
        case 'kick': punt = KICKING; sparks(x, y, 6, 3.5, FIRE); if (e.boot) once('boot', 'boot', 3.4); break;
        case 'stun': sparks(x, y, 14, 4, [2.4, 1.9, .5]); puff(x, y - .3, .2, 6, DUST, { v: 1.6, size: .3 }); shake = Math.max(shake, .08); break;
        case 'shod': puff(x, y + .15, .3, 5, DUST, { v: 1.2, size: .22 }); break;
        case 'knock': marks.strike(G, x, y, e.v, G.s.r, t); if (e.v > 3) bump = { t: 0, dir: Math.abs(G.s.vx) > Math.abs(G.s.vy) ? [1, 0, 0] : [0, 1, 0], k: Math.min(1, e.v / 16) }; if (e.v > 4) { sparks(x, y - .1, 6, 4); puff(x, y - .2, .3, 4, DUST, { size: .3 }); shake = Math.max(shake, .05); } break;
        case 'home': puff(x, y, .3, 6, FIRE, { v: 1.5, size: .05, life: .3, add: true }); break;
        case 'kill': {
          shake = Math.max(shake, .12); puff(x, y, .2, 6, e.k === 'candle' ? [.07, .058, .04] : DUST, { v: 2.6, size: .5 }); const d = e.dir;
          hits.kill(x, y, e.k === 'pall'); puff(x, y + .2, .4, 12, e.k === 'candle' ? FIRE : SPARK, { v: 7, up: 3, size: .06, life: .38, g: 14, dir: d * .8, add: true, spark: true });
          if (e.k === 'candle') { sparks(x, y + .5, 12, 5, FIRE); for (let i = 0; i < 9; i++) toss('wax', [x, y + rr(-.3, .3), 0], [d * rr(1, 5), rr(3, 8), rr(-1.5, 2)], rr(.07, .18)); } else if (e.k === 'beetle') { toss('beetle', [x, y - .2, 0], [d * 4, 7, 1], .7); } else if (e.k === 'bat') toss('bat', [x, y, 0], [d * 3, 5, 1], .85);
          else if (e.k === 'tacker') { toss('tacker', [x, y + .5, .1], [d * 3.5, 6.5, 1], D.TACK_H, { life: 2.4, spin: 5 }); for (let i = 0; i < 4; i++) toss('femur', [x, y + rr(-.2, .5), .1], [d * rr(1, 5), rr(3, 8), rr(-1.5, 2)], .3); for (let i = 0; i < 9; i++) toss('nail', [x, y + rr(-.1, .3), .2], [d * rr(-1, 6), rr(3, 9), rr(-2, 2.5)], rr(.24, .34), { life: 1.8 }); }
          else if (e.k === 'pall') { toss('coffin', [x, y + .6, .2], [d * 2, 5, .6], .75, { life: 5, spin: 1.2 }); for (const s of [-1, 1]) toss('pallbearer', [x + s, y - .6, 0], [d * 2 + s * 2, 6, -.6], 2, { life: 3.4, spin: 3 }); for (let i = 0; i < 12; i++) toss('femur', [x + rr(-1, 1), y, 0], [rr(-5, 5), rr(4, 10), rr(-1.5, 2)], .4); shake = .35; puff(x, y, .2, 26, DUST, { v: 5, size: .9 }); }
          else if (e.k === 'polisher') fallPolisher(x, y, d, toss, rr);
          break; }
        case 'armour': shake = .25; if (e.gold) break; /* gold leaves the armour on him: offering.js */ toss('breastplate', [x, y + .5, .1], [e.dir * -3, 7, 1.6], .6, { life: 1.8 }); sparks(x, y + .8, 16); say(['Die Rüstung war geliehen.', 'The armour was borrowed.'][T('mute')[0] === 'Ton aus' ? 0 : 1], 1.8); break;
        case 'die': next = null; shake = .3; for (const [n, s, c] of [['ribcage', .42, 1], ['femur', .30, 8], ['fist', .16, 2], ['boot', .28, 2], ['jaw', .20, 1]]) for (let i = 0; i < c; i++) toss(n, [x + rr(-.2, .2), y + rr(.3, 1), rr(-.2, .3)], [e.dir * rr(-1, 3.5) + rr(-2, 2), rr(3, 9), rr(-1, 2)], s, { die: true }); if (G.flat?.st !== 'shelf') toss('head', [G.s.x, G.s.y, .1], [e.dir * 2.4, 8, .5], 1, { die: true, head: true, spin: 9 }); /* on the collector's shelf it stays where it is */ puff(x, y + .6, .2, 14, DUST, { v: 2.4 }); sparks(x, y + .8, 14); scarf.drop(); say(T((e.why === 'spikes' || e.why === 'fall' ? TX.fall : TX.hit)[G.deaths % (e.why === 'spikes' || e.why === 'fall' ? 3 : 6)]), 2.3); break;
        case 'respawn': bits = bits.filter(b => !b.die); scarf.drop(); cam = null; fade = 1; break;
        // Gone by post, the picture is there at once: dark for the lid closing, then the other end, with no sweep across.
        case 'post': if (e.ok) { scarf.drop(); cam = null; fade = 1; } break;
        case 'check': sparks(G.L.CHECK[e.i].x + .9, G.L.CHECK[e.i].y + 2, 10, 2.5, FIRE); break;
        case 'crumble': shake = Math.max(shake, .09); puff(x, y, .2, 12, DUST, { v: 1.4, up: -.6, size: .4, g: 3 }); break;
        case 'crash': shake = Math.max(shake, .16); puff(x, y + .1, .3, 12, DUST, { v: 3, size: .5 }); for (let i = 0; i < 6; i++) toss('stone', [x, y + .3, 0], [rr(-3, 3), rr(2, 6), rr(-1, 2)], rr(.12, .3)); break;
        case 'sneeze': { shake = .14; const d = G.s.x < x ? -1 : 1; for (let i = 0; i < 46; i++) parts.push({ x: x + d * .5, y: y - .05 + rr(-.1, .1), z: -.4 + rr(-.1, .1), vx: d * rr(3, 15), vy: rr(-2.6, 2.2), vz: rr(-.5, 1.4), t: 0, life: rr(.5, 1.5), size: rr(.12, .5), c: V.mul(DUST, 1.8), g: 1.5, a: .3 }); say(T('sneeze')); break; }
        case 'lightning': if (above) break; flash(e.giant ? x - 34 : x + 10, 26); giantT = 0; shake = Math.max(shake, .08); break; // none in the office or over the clouds
        case 'basket': case 'inside': scarf.drop(); cam = null; if (e.type === 'inside') fade = 1; break; // he is somewhere else: the picture goes with him
        // ('shroud' puts him elsewhere too, but the picture travels there with him: view/roofs.js)
        case 'lever': sparks(x, y + .6, 14); shake = .1; break;
        case 'gate': shake = Math.max(shake, .14); puff(x + .5, y + .2, .3, 14, DUST, { v: 2, size: .5 }); break;
        case 'wallhit': shake = .12 + e.n * .05; puff(x - .1, y, .3, 10 + e.n * 5, DUST, { v: 2.4, size: .45 }); for (let i = 0; i < 4 + e.n * 2; i++) toss('stone', [x - .2, y + rr(-.6, .6), rr(-.6, .9)], [rr(-4, 0), rr(1, 5), rr(0, 2)], rr(.12, .3)); break;
        case 'secret': breach = 0; shake = .4; if (cem) puff(121, 10.5, 1.6, 40, DUST, { v: 4, size: 1.1, life: 1.6 }); say(T('secret'), 3.4); break;
        case 'tooth': sparks(x, y, 26, 4, [2.6, 2.2, 1.2]); say(T('tooth'), 3.2); break;
        case 'formation': { const buff = G.L.FORM.who === 'buffing'; if (e.st === 'fight') once(buff ? 'buffing' : 'pall', buff ? 'buffing' : 'pall', 3.6); if (e.st === 'done') say(T(buff ? 'buffed' : 'done')); break; }
        case 'block': sparks(x, y, 18, 7); shake = Math.max(shake, .12); break;
        case 'pallhit': sparks(x, y, 16, 6, FIRE); shake = .2; for (let i = 0; i < 4; i++) toss('femur', [x, y, .2], [rr(-4, 4), rr(3, 7), rr(0, 2)], .32); break;
        case 'toll': tollT = bellT = 0; shake = .5; sparks(x, y, 40, 9, FIRE); if (said.s === T('ring')) said.t = 0; break; // the bell's hint has had its day
        // It comes down in front of him, on whatever he stands on.
        case 'bill': { const bx = p.x + p.f * 1.6; billT = 0; billAt = [bx, p.y + 4.4, floorAt(G, bx, p.y + .2)]; if (!(billAt[2] > p.y - 3)) billAt[2] = p.y; say(T('bill'), 8); break; }
      }
    }
    G.ev.length && void 0;
    below.events(G, puff); shake = Math.max(shake, secrets.events(G, fx, inp));
    // Quiet hints (hints.js): the early ones once each, the lessons for as long as they are due and nothing else is being said.
    // The safe's and the box's answers wait for a line that is being said.
    const help = riddle(G); if (help) say(T(help.key, help.vars), help.sec, true);
    const line = chased(G); if (line) say(T(line.key), line.sec, line.wait);
    quiet(G, once); const due = lesson(G);
    if (due && (said.t <= 0 || said.lesson)) said = { s: T(due), t: .25, lesson: true }; else if (!due && said.lesson) said.t = 0;
  }

  // Remember where things were before a rule step, so that pictures between two steps can be drawn.
  function remember(G) { drill.remember(G); prev = new Map(); for (const o of [G.p, G.s, G.boot, ...G.en, ...G.lifts, ...G.crumbles]) prev.set(o, [o.x, o.y, o.y1, o.fallen, o.a, o.run]); }
  const at = (o, i, now, a) => { const q = prev.get(o); return q && Math.abs(now - q[i]) < 2 ? mix(q[i], now, a) : now; };

  function update(G, dt, title = false) {
    dress(G.L.id); const cem = G.L.id === 'cemetery';
    if (G !== lastG) { lastG = G; marks.clear(); hits.clear(); next = null; cam = null; bits = []; parts = []; scarf.drop(); laugh = { t: -1, done: false, kind: 0 }; tollT = bellT = billT = -1; deep = 0; giantT = 99; breach = G.wall.hits >= 3 ? 9 : 9; finds.reset(); secrets.reset(); gesture.clear(); pull = turned = null; hk = giveT = thankT = climbPh = 0; climbT = 9; lenWas = 0; }
    t += dt; const p = G.p, s = G.s, dead = p.dead > 0; said.t -= dt; if (said.t <= 0 && next) { said = next; next = null; } boltT += dt; giantT += dt; breach += dt; if (bellT >= 0) bellT += dt; if (billT >= 0) billT += dt; if (tollT >= 0) { tollT += dt; if (G.phase === 'play') tollT = -1; } shake = Math.max(0, shake - dt * (.6 + shake * 2)); land = Math.max(0, land - dt * 5); kick = Math.max(0, kick - dt * 4); punt = Math.max(0, punt - dt); fade = Math.max(0, fade - dt * 3.2);
    if (cem && (p.x > 300 || inVault(G.L, p)) && p.y < 40) A.vault();
    if (cem && t > .3) A.secrets?.(); // once, when the title stands
    rulerT = G.keep.eggs.includes('ruler') ? rulerT < 0 ? 9 : rulerT + dt : -1; if (G.ev.some(e => e.type === 'egg' && e.id === 'ruler')) rulerT = 0; finds.update(dt, G); secrets.update(dt, G); flats.update(dt, G); splint.update(G, dt); extras.update(G, dt); giveT = Math.max(0, giveT - dt); const onChain = s.st === 'bite' && p.hang && !dead; hk += ((onChain ? 1 : 0) - hk) * Math.min(1, dt * 12);
    if (dt > 0) { const d = onChain ? Math.abs(s.len - lenWas) : 0; lenWas = s.len; if (d > 1e-3 && d < .5 && !(s.rise > 0)) { climbPh += d * 7; climbT = 0; } else climbT += dt; }
    // A thanks makes him laugh, once he has handed over and stands still.
    if (thankT > 0 && !title) { thankT -= dt; if (thankT < 2 && laugh.t < 0 && p.ground && !dead && Math.abs(p.vx) < .3) { Object.assign(laugh, { t: 0, kind: roll() < .25 ? 1 : 0, home: s.st === 'home' }); thankT = 0; } }
    away = s.st === 'home' ? 0 : away + dt; idle = Math.abs(p.vx) < .3 && p.ground ? idle + dt : 0; if (!title && !G.gift) laughing(laugh, G, idle, dt, roll); ha = jawAt(laugh.t, laugh.kind);
    pull = gesture.update(G, dt); turned = gesture.side(G); turn += (facing(pull, turned) - turn) * Math.min(1, dt * 16); // pulling by hand he faces the ring
    if (pull?.at === 'wind' && pull.k < .8) shake = Math.max(shake, .11 * surge(pull.k)); // the picture trembles with the hand; a moment's hush before the blow
    if (G.phase === 'play' && !title) { const c = Math.floor(t / 19); if (Math.floor((t - dt) / 19) !== c && (!cem || p.y > -10 && p.y < 40 && (p.x < 134 || p.x > 200))) flash(p.x + (c % 3 - 1) * 45 + 14, 30); }
    { const v = hits.update(s, dt); if (v && rnd() < dt * 26) puff(s.x, s.y, 0, 1, FIRE, { v: 1.1, up: .4, size: .05, life: .45, g: 9, add: true, spark: true }); }
    for (const q of parts) { q.t += dt; q.vy -= q.g * dt; const d = 1 - Math.min(1, dt * (q.g > 8 ? .6 : 2.6)); q.vx *= d; q.vz *= d; if (q.g < 8) q.vy *= d; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; } parts = parts.filter(q => q.t < q.life).slice(-420);
    bump.t += dt; marks.update(dt);
    for (const b of bits) { b.t += dt; b.v[1] -= 26 * dt; const o = b.p[1]; for (let i = 0; i < 3; i++) b.p[i] += b.v[i] * dt; b.p[2] = clamp(b.p[2], -1.9, 2.4); const f = floorAt(G, b.p[0], Math.max(o, b.p[1]) + .1), r = b.head ? .27 : .1; if (b.p[1] < f + r && f > -50) { b.p[1] = f + r; if (Math.abs(b.v[1]) > 2) { b.v[1] *= -.38; b.spin *= .7; } else { if (b.name === 'wax' && !b.lay) { b.lay = true; marks.blot(G, b.p[0], f, b.p[2], b.s); } b.v[1] = 0; b.spin *= 1 - Math.min(1, dt * (b.head ? 1.5 : 7)); } b.v[0] *= 1 - Math.min(1, dt * 3); b.v[2] *= 1 - Math.min(1, dt * 3); } const w = V.norm(b.w); b.q = Q.mul(Q.axis(w[0], w[1], w[2], b.spin * dt), b.q); } bits = bits.filter(b => b.t < b.life);
    drill.update(G, dt);
    const under = cem && !G.below && p.y < -4 && p.x > 137 && p.x < 199;
    // ---- camera
    const eye = drill.eye(G, dt), pace = drill.pace(), turning = pace !== 1; // the trainer's ghost while it is watched, else G
    { const p = eye.p, s = eye.s; // the camera is on these
    asp = R.size()[0] / Math.max(1, R.size()[1]) || 1.78; const slim = asp < 1.2 ? Math.min(2.1, 1.2 / asp) : 1; // narrow and upright windows see from further away and look less far ahead
    const L = G.L.MARKS, ar = G.form.st === 'enter' || G.form.st === 'fight', ride = p.on && (p.on.ride || p.on.sink && p.y > -23.5) || (cem && p.x > 321 && p.x < 328.5 && p.y > 9 && p.y < 22), vault = !!L.vault && p.x > 345 && p.y < -4, pit = vault ? ease(clamp(Math.min((p.x - 456) / 8, (488 - p.x) / 6), 0, 1)) : 0, top = cem && p.x > 330 && p.y > 20 && p.y < 40, tea = cem && p.x > 111 && p.x < 125 && p.y > 8, frieze = under && L.relief && p.x > L.relief.x0 - 1 && p.x < L.relief.x1, foe = ar && G.en.find(e => e.k === 'pall' && e.live && e.form);
    let zoom = title ? 5.1 : ar ? (foe ? clamp((Math.abs(foe.x - p.x) * .55 + 2.9) * 2 / Math.max(asp, 1.2), 6.5, 10.6) : 10.6) : tollT > 1 ? 16 : G.below ? 6.2 : top ? mix(8.6, 13.5, ease(clamp((p.x - 336) / 12, 0, 1))) : ride ? 9.6 : vault ? mix(p.x > 403 ? 8.8 : 8, 11, pit) : frieze ? 7.5 : under ? 6.4 : tea ? 6.6 : cem && p.x > 206 && p.x < 222 ? 8.6 : cem ? 5.75 : p.y < -1 && p.x > 80 && p.x < 101 || p.y < 0 && p.x > 595 && p.x < 607 ? 6.6 : G.L.SOLIDS.some(c => c.kind === 'ceil' && p.x > c.x0 - 2 && p.x < c.x1 + 2) ? 7.6 : 7.1;
    // In the quarter it also stands back where hoops hang over a street (quarter.js shot).
    const room = !cem && world.roofs.some(r => r.y0 < -2 && p.y < -1 && p.x > r.x0 - 1 && p.x < r.x1 + 1); // a cellar is looked at from close
    const far = !cem && !title && !ar && !dead && !room && !insideFlats(G.L, p) ? (G.L.id === 'works' ? worksShot(G.L, p) : shot(G.L, p.x)) : null; if (far) zoom = Math.max(zoom, far.z);
    zoom *= slim; const lead = (frieze ? .35 : G.below ? 1.35 : 1) / slim; // below: closer, with room ahead of the look
    let tx = p.x + (p.f * 1.35 + clamp(p.vx, -6.2, 6.2) * .20) * lead, ty = p.base + (p.y - p.base) * (p.y < p.base ? .9 : .34) + zoom * .265; if (dead) tx = p.x; else if (G.below) ty += G.below.look * .9; if (frieze && G.half?.cloak) tx += clamp(G.half.cloak.x - p.x, -5, 5) * .28;
    const five = !title && flatsShot(G, asp, zoom); // the head on the collector's shelf: all five places and the floor under them
    if (five) { tx = five.x; zoom = five.z; }
    if (s.st !== 'home' && !dead && !five) { const dx = s.x - p.x, dy = s.y - p.y - 1; tx += clamp(dx * .34, -3.4, 3.4); ty += clamp(dy * .22, -1.5, 1.8); zoom += clamp((Math.abs(dx) - 5) * .35, 0, 2.2); }
    if (s.st === 'bite' && !dead) { tx = mix(p.x, s.x, .5) + p.f * .6; ty = mix(p.y + .8, s.y, .45); zoom = Math.max(zoom, (6 + s.len * .6) * slim); } // both ends of the chain stay in the picture
    if (!title && !dead) { const d = drill.frame(eye, ty, zoom, tx, asp); tx = d.x; ty = d.y; zoom = d.z; } // the trainer: its ring stays in the picture
    if (pit && !dead) ty = mix(ty, Math.min(ty, -23.3), pit); // the thorns below stay in the picture, chain or no chain
    if (ar) { const m = zoom * asp * .36; tx = clamp(foe ? mix(p.x, foe.x, .45) : p.x, L.arena.x0 + m, L.arena.x1 - m); } if (far) { tx = far.x ?? tx + p.f * 1.3 * lead; ty = far.y; } if (title) { tx = p.x + 1.15 / slim; ty = cem ? 1.5 : p.y + 1.7; }
    if (top) { const e = ease(clamp((p.x - 338) / 12, 0, 1)) ; tx = mix(tx, Math.max(p.x, 351), e * .8); ty = mix(ty, 27.3, e); } if (cem && tollT >= 0) { tx = mix(tx, 351, ease(clamp(tollT / 2, 0, 1))); ty = mix(ty, 28.2, ease(clamp(tollT / 2, 0, 1))); }
    // What her coach and the Detail need in the picture (view/splint.js), instead of the usual view.
    const fr = !title && !dead ? splint.frame(G, asp, zoom, cam?.z) : null; if (fr) { ty += (fr.z - zoom) * .265; zoom = fr.z; tx = fr.x ?? tx; if (fr.y) ty = clamp(ty, fr.y[0], fr.y[1]); }
    const gc = !title && !dead ? giftCamera(G, asp) : null; if (gc) { tx = mix(tx, gc.x, gc.k); ty = mix(ty, gc.y, gc.k); zoom = mix(zoom, gc.z, gc.k); } // the chain moment: closer
    // Over the clouds and in the office the camera is the part's own (view/roofs.js, office.js).
    const own = !title && cem ? secrets.camera(G, asp) : null; if (own) { tx = own.x; ty = own.y; zoom = own.z; }
    const fresh = !cam, works = G.L.id === 'works' && !title; if (works) cam = worksCamera(cam, G, asp, dt); else if (!cam || own?.flight) cam = { x: tx, y: ty, z: zoom, vx: 0 }; else { const kx = 1 - Math.exp(-dt * 4.2 * pace), ky = 1 - Math.exp(-dt * (p.on && p.on.kind === 'lift' ? 9 : 4) * pace), kz = 1 - Math.exp(-dt * (gc ? 3.5 : fr && zoom > cam.z ? 4 : 1.8) * pace); cam.x += (tx - cam.x) * kx; cam.y += (ty - cam.y) * ky; cam.z = fr?.glide ? splint.glide(cam.z, zoom, dt) : cam.z + (zoom - cam.z) * kz; }
    if (!dead && tollT < 0 && !title && !works && !turning && !own?.free) { const want = G.flat?.st === 'shelf' ? .4 : 1.1; edge = fresh ? want : Math.min(want, edge + dt * 1.2); const w = Math.max(.6, cam.z * asp * .5 - edge); cam.x = clamp(cam.x, p.x - w, p.x + w); }
    // Head and feet never leave the picture. Where the quarter's shot draws it down to the thorns (far), air stays over his head,
    // and a thrown skull stays in too, as long as his feet do.
    if (!dead && tollT < 0 && !works && !turning && !own?.flight) { const hi = p.y + cam.z * (p.ground ? .40 : .46), head = !far ? p.y + 1.75 : s.st === 'home' ? p.y + 3.2 : Math.max(p.y + 3.2, s.y + .5); cam.y = clamp(cam.y, Math.min(hi, head - cam.z * .5), hi); }
    const held = fr?.must ?? own?.must; if (held) splint.keep(cam, held, asp);
    deep = L.vault ? clamp((2 - cam.y) / 5, 0, 1) * clamp((cam.x - 320) / 10, 0, 1) : 0;
    // In a stretch below only his eyes are left: the sky's part of the light goes out as he falls in, and comes back.
    const night = G.below ? G.L.BELOW.find(b => b.id === G.below.id)?.dark ?? 0 : 0; dark = fresh ? night : dark + clamp(night - dark, -2.2 * dt, 2.2 * dt);
    // in the quarter's cellar and break room the moon stays outside
    shade = G.L.id === 'quarter' && world.roofs.some(r => r.y0 < -2 && p.y < -1 && p.x > r.x0 - 1 && p.x < r.x1 + 1) ? Math.min(1, shade + dt * 2.5) : Math.max(0, shade - dt * 2.5);
    }
    pose = heroPose(G); if (!dead) { const sprung = secrets.fly(p.x, p.y), neck = rigFor(G, sprung?.x ?? p.x, (sprung?.y ?? p.y) + secrets.lift(G), s.x, s.y).at([pose.neck[0] - .06, pose.neck[1] - .06, 0]), away = secrets.cloak(G, neck, p.f, dt), aloft = pull ? pull.w * ease(clamp(pull.k / .35, 0, 1)) : 0; scarf.step(away?.at ?? neck, away?.face ?? turned, dt, t, away?.wind ?? secrets.tug(G) ?? streaming(.8 + (under || G.below || cem && p.y < -4 && p.x > 300 ? -.7 : 0) + .5 * Math.sin(t * .7) + giftWind(G).wind, aloft), away?.lift ?? giftWind(G).lift + 9 * aloft, away?.floor); } // away: the frieze has it (figure.js)
  }
  let ownLight = .42; // his own soft light on bone and armour
  // While he pulls, the wind takes his cloak to the far side of the ring, off the arm (aloft 0..1: how far that has come).
  const streaming = (wind, aloft) => pull ? wind + (pull.face * .8 - wind) * aloft : wind;
  // How the sockets of the biting skull burn over a loaded ring: brighter while it holds on, three times when the hand closes.
  const glare = G => { const q = G.pulls && pulling(G); return !q ? 1 : q.phase === 'held' ? 1.6 : 1.6 + 1.4 * surge(q.k); };
  const rigOf = (x, y, sink = () => {}) => new Rig(sink, [x, y, 0], YAW(turn), 1, ownLight);
  // Hanging, the whole of him swings about the hand that holds the chain, 1.3 above his feet.
  const rigFor = (G, x, y, sx, sy, sink = () => {}) => { if (hk < .01 || G.s.st !== 'bite') return rigOf(x, y, sink); const an = clamp(Math.atan2(sx - x, Math.max(.6, sy - y - 1.3)), -1.1, 1.1) * hk; return new Rig(sink, [x - Math.sin(an) * 1.3, y + 1.3 - Math.cos(an) * 1.3, 0], Q.mul(ROLL(-an), YAW(turn)), 1, .42); };
  const poseOf = (G, run) => { const p = G.p, s = G.s, paid = finds.offering; const reach = giftPose(G); return { reach, speed: Math.min(1, Math.abs(p.vx) / 5.5), phase: run * 2.75, ground: p.ground, vy: p.vy, thr: p.thr, armour: paid.worn(p.armour), gild: paid.gild(), t, away: reach ? 0 : away, idle: reach ? 0 : idle, land, ha, kick: punt > 0 ? 1 - punt / KICKING : -1, bare: G.boot.st !== 'on', iron: G.keep.perks.includes('boot'),
    hang: s.st === 'bite' && p.hang && !p.ground ? { trail: clamp(-p.vx * p.f / 8, -1, 1), climb: climbT < .14 ? climbPh : null, rise: s.rise > 0 } : null, fling: p.fling && !p.ground, stand: p.onSkull, give: giveT > 0 ? 1 - giveT / GIVING : 0, haul: pull }; };
  const heroPose = G => D.drawHero(rigOf(G.p.x, G.p.y), poseOf(G, G.p.run));

  function draw(G, a = 1, { title = false, dpr } = {}) {
    if (!cam) update(G, 0, title); letters(G.deaths); drill.letters(G); hangVault(); hangBoards(G);
    const L = R.lists(), H = R.lists(), W = R.lists(), add = (m, d) => L[m].push(...d), late = (m, d) => H[m].push(...d), wall = (m, d) => W[m].push(...d), P = [], S = [], lights = [], p = G.p, s = G.s, dead = p.dead > 0, sprung = secrets.fly(at(p, 0, p.x, a), at(p, 1, p.y, a)), px = sprung?.x ?? at(p, 0, p.x, a), py = (sprung?.y ?? at(p, 1, p.y, a)) + secrets.lift(G), box = (x0, x1, y0, y1, z0, z1, c, mat = 1, bev = .06, q = [0, 0, 0, 1], em = 0) => add(BOX, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, mat, ...q, x1 - x0, y1 - y0, z1 - z0, bev, ...c, em]);
    const seg = (sink, u, v, d0, d1, c, mat, em = 0) => { const d = V.sub(v, u), l = V.len(d) || .01; sink(CYL, [...V.mul(V.add(u, v), .5), mat, ...Q.fromY(V.mul(d, 1 / l)), d0, l, d0, d1 / d0, ...c, em]); };
    const model = (n, x, y, z, h, q, c = [1, 1, 1], em = 0, sink = add) => A.has(n) && (sink(A.ids[n], [x, y, z, 10, ...q, h, h, h, 0, ...c, em]), true);
    const flicker = x => .85 + .15 * Math.sin(t * 11 + x * 9) * Math.sin(t * 17 + x * 5);
    const flame = (x, y, z, h = .16, bright = 1, f = flicker(x)) => { late(SPH, [x + Math.sin(t * 5 + x) * .008, y + h * .3, z, 5, 0, 0, 0, 1, h * .36, h * f, h * .36, 0, 1, .62, .2, 9 * bright]); P.push(x, y + h * .25, z + .05, h * 1.9, .30 * f * bright, .115 * f * bright, .022 * bright, 0); return f; };

    // ---- the hero
    // Round 2 is drawn wide, and he is headless and small before the dark shelves: the wider the picture, the more of his own
    // light (no lamp: it would find the skulls too).
    ownLight = .42 + (G.chase?.r === 2 ? 1.5 * clamp((cam.z - 9) / 5, 0, 1) : 0);
    const asm = p.build > 0 && !dead ? (1 - p.build / .8) * 1.7 : 9; let part = 0; const N = 36;
    const gather = sink => (m, d) => { if (asm > 2) return sink(m, d); const i = part++ % N, e = ease(clamp(asm - i / N * .7, 0, 1)), g = 1 - e, o = d.slice(), r = i * 2.4; o[0] = mix(px + Math.cos(r) * (1.1 + i % 5 * .25), o[0], e); o[1] = mix(py + .08, o[1], e) + Math.sin(e * PI) * .5; o[2] = mix(Math.sin(r) * .8, o[2], e); const q = Q.mul(Q.axis(.6, .3, .74, g * 5), [o[4], o[5], o[6], o[7]]); o[4] = q[0]; o[5] = q[1]; o[6] = q[2]; o[7] = q[3]; sink(m, o); };
    const run = at(p, 5, p.run, a), hide = (!p.armour || finds.offering.shed) && p.inv > 0 && Math.floor(t * 14) % 2 === 0 && !p.build, jolt = quake(G, t), flare = glare(G); let skullAt, face = turned ?? p.f, neckAt = null;
    if (!dead) {
      const flat = flatten(G, px, py), lie = k => flat ? flat.sink(k) : k, rig = rigFor(G, px, py, at(s, 0, s.x, a), at(s, 1, s.y, a), gather(hide ? () => {} : lie(add))), o = D.drawHero(rig, sprung ? { ...poseOf(G, run), ground: false, vy: sprung.vy, idle: 0 } : poseOf(G, run)), hs = s.st === 'home'; neckAt = rig.at([o.neck[0], o.neck[1] + .02, 0]); if (!hide && asm > 1.2) { const worn = cloakOn(G); if (worn) D.collar(rig, o.neck); splint.pin(G, rig, o.neck, face); if (worn && !flat) scarf.draw(add, t); }
      skullAt = hs ? rig.at([o.neck[0] + .055, o.neck[1] + .275 - land * .05, 0]) : headPic(G, [at(s, 0, s.x, a) + (jolt?.dx ?? 0), at(s, 1, s.y, a) + (jolt?.dy ?? 0) - (s.st === 'bite' ? secrets.sag(s.ring?.id) : 0), 0]); let q = Q.mul(YAW(turn), ROLL(hs ? -.04 + (p.ground ? Math.sin(run * 2.75 * 2) * .05 * Math.min(1, Math.abs(p.vx) / 6) : clamp(p.vy * .02, -.25, .22)) + Math.sin(t * 1.3) * .02 + (laugh.t >= 0 ? .16 + ha * .20 : 0) : p.onSkull ? .66 + Math.sin(t * 2.1) * .04 : (at(s, 4, s.a, a) + ha * .10) * (Math.cos(turn) < 0 ? -1 : 1)));
      const gs = giftSkull(G); if (gs) { skullAt = giftSkullAt(G, skullAt, gs); q = Q.mul(ROLL(gs.roll), q); } // the weight pulls it off
      const blink = hs && (t % 4.3 < .11) ? 1 : 0, jaw = hs ? (dead ? 1 : kick * .5 + (p.ground ? 0 : .25) + ha * 1.1) : laugh.t >= 0 ? .1 + ha * 1.1 : p.onSkull ? .06 + .05 * Math.max(0, Math.sin(t * 9)) : s.st === 'bite' ? .5 : .75 + .25 * Math.sin(t * 22), hl = headLook(G, t, turn), shelved = G.flat?.st === 'shelf', hid = headHidden(G) || shelved, fast = Math.hypot(s.vx, s.vy), flies = s.st === 'fly' && !s.wet && fast > 3, hit = s.st === 'fly' ? bump.k * .30 * Math.exp(-bump.t * 16) : 0, long = hit > .02 ? -hit : flies ? Math.min(.12, (fast - 3) * .008) : 0,
        sr = new Rig(s.st === 'stolen' ? (hid ? () => {} : late) : D.stretch(gather(lie(late)), skullAt, hit > .02 ? bump.dir : [s.vx / (fast || 1), s.vy / (fast || 1), 0], long), skullAt, hl?.q ?? q, 1, .40); D.drawSkull(sr, 9 * flare, hl?.jaw ?? jaw, blink, p.onSkull ? 1 : 0, 1 + .3 * (flare - 1)); if (G.keep.perks.includes('cap')) D.nightcap(sr, t, hs ? clamp(p.vx * p.f * .025 - p.vy * .012, -.2, .35) : clamp(Math.abs(s.vx) * .02, 0, .35)); if (!hid) for (const z of [-1, 1]) { const w = sr.at([.24, .0, z * .117]), e = flat ? flat.at(w) : w; P.push(...e, .26, .34, .105, .012, 0); }
      if (!hs && s.st !== 'stolen') for (let i = 1; i < 7; i++) P.push(skullAt[0] - s.vx * i * .012, skullAt[1] - s.vy * i * .012, .1, .30 - i * .03, .22 / i, .08 / i, .012 / i, 0);
      if (flare > 1) { const g = flare - 1, k = g > .6 ? 1 + .15 * Math.sin(t * 31) : 1; P.push(skullAt[0], skullAt[1], .5, .4 + .25 * g, .26 * g * k, .08 * g * k, .01 * g * k, 0); lights.push({ x: skullAt[0], y: skullAt[1], z: 1, r: 2 + 1.5 * g, c: [.9 * g, .34 * g, .07 * g] }); }
    } else { const h = bits.find(b => b.head); skullAt = h ? h.p.slice() : [s.x, s.y, 0]; face = 0; }
    for (const b of bits) {
      const f = Math.min(1, (b.life - b.t) * 3); if (b.head) { const r = new Rig(late, b.p, b.q, 1, .40); D.drawSkull(r, 5, .8); if (G.keep.perks.includes('cap')) D.nightcap(r, t); continue; }
      if (b.name === 'wax' && !b.lay) { const v = Math.hypot(b.v[0], b.v[1]), l = 1 + Math.min(1, v * .11); add(SPH, [...b.p, 8, ...Q.axis(0, 0, 1, Math.atan2(b.v[1], b.v[0])), b.s * .75 * l * f, b.s * .62 / Math.sqrt(l) * f, b.s * .62 / Math.sqrt(l) * f, 0, ...hot(b.t)]); continue; } // a drop, long along its way, flat once it lies
      if (b.name === 'wax' || b.name === 'stone') { add(b.name === 'wax' ? SPH : BOX, [...b.p, b.name === 'wax' ? 8 : 1, ...b.q, b.s * f, b.s * (b.name === 'wax' ? .5 : .8) * f, b.s * f, b.name === 'wax' ? 0 : .05, ...(b.name === 'wax' ? hot(b.t) : [...COL.stone, 0])]); continue; }
      if (b.name === 'nail') { D.drawNail(add, b.p, b.q, b.s * f, 0); continue; }
      if (b.name === 'gild') { add(BOX, [...b.p, 4, ...b.q, b.s * f, b.s * .8 * f, b.s * .22 * f, .012, .95, .66, .16, .9]); P.push(...b.p, b.s * 1.3, .24 * f, .16 * f, .04 * f, 0); continue; }
      if (!A.has(b.name)) { add(SPH, [...b.p, 3, ...b.q, b.s * .6 * f, b.s * .6 * f, b.s * .6 * f, 0, ...BONE, 0]); continue; } const o = Q.rot(b.q, [0, -b.s * .5, 0]); add(A.ids[b.name], [...V.add(b.p, o), 10, ...b.q, b.s * f, b.s * f, b.s * f, 0, ...(b.name === 'fist' ? [1.45, 1.25, .98] : b.name === 'tacker' ? [2.3, 2.5, 2.9] : [1.2, 1.15, 1.1]), b.name === 'tacker' ? .35 : 0]);
    }

    // ---- the boot, out on its own: it tumbles while it travels and lies tipped over
    const bt = G.boot;
    if (bt.st !== 'on' && !dead) {
      const x = at(bt, 0, bt.x, a), y = at(bt, 1, bt.y, a), lying = bt.st === 'lie', q = ROLL(lying ? 1.35 : -t * 15 * (bt.vx < 0 ? -1 : 1)), o = Q.rot(q, [0, -.11, 0]), c = [x + o[0], y + (lying ? .09 : .14) + o[1], .2 + o[2]];
      const own = G.keep.perks.includes('boot') && A.has('ironboot') ? 'ironboot' : 'boot'; if (A.has(own)) add(A.ids[own], [...c, 10, ...Q.mul(q, YAW(PI / 2)), .31, .26, .31, 0, 1.6, 1.5, 1.4, .12]); else box(x - .15, x + .15, y, y + .2, .05, .35, [.24, .14, .08], 6, .05, q);
      if (!lying) for (let i = 1; i < 6; i++) P.push(x - bt.vx * i * .016, y + .14 - bt.vy * i * .016, .2, .24 - i * .03, .16 / i, .09 / i, .03 / i, 0);
    }

    // ---- the others
    const across = x => Math.abs(x - cam.x) < cam.z * 1.35 + 3, aloft = G.L.id === 'cemetery' && cam.y > 40, near = x => !aloft && across(x); // aloft, nothing of the ground is drawn
    for (const e of G.en) {
      const x = at(e, 0, e.x, a), y = at(e, 1, e.y, a); if (!e.live && e.k !== 'rock' || !near(x) || e.deep && Math.abs(y - cam.y) > cam.z) continue; const dazed = e.stun > 0, yaw = dazed ? Q.mul(YAW(e.d > 0 ? -.5 : -PI + .5), ROLL(.24)) : YAW(e.d > 0 ? -.5 : -PI + .5), rig = new Rig(add, [x, y, 0], yaw), ph = e.t + e.hx;
      // Seeing stars.
      if (dazed) for (let i = 0; i < 3; i++) { const an = t * 5 + i * 2.09, s = [x + Math.cos(an) * .36, y + (e.k === 'tacker' ? D.TACK_H : e.h) + .24 + Math.sin(an * 2) * .04, Math.sin(an) * .36]; late(SPH, [...s, 5, 0, 0, 0, 1, .09, .09, .09, 0, 1, .82, .25, 4]); P.push(...s, .18, .16, .12, .025, 0); }
      if (e.k === 'candle') { const k = flicker(x), f = D.drawCandle(rig, ph, k), b = flame(f[0], f[1], f[2], .30, 1.15, k); lights.push({ x: f[0], y: f[1] + .2, z: f[2] + .55, r: 6, c: [1.9 * b, .8 * b, .2 * b] }); }
      else if (e.k === 'beetle') { D.drawBeetle(rig, ph, Math.min(1.3, Math.abs(e.vx || 0) / 2.2)); } else if (e.k === 'bat') D.drawBat(e.st ? rig : new Rig(add, [x, y + Math.sin(ph) * .1, 0], yaw), e.t + e.hx);
      else if (e.k === 'rock') { if (e.st === 2 && !e.live) continue; const j = e.st === 1 && e.t < .45 ? Math.sin(t * 70) * .05 : 0, c = [.30, .28, .26]; add(BOX, [x + j, y + .52, 0, 1, ...ROLL(e.st === 2 ? .3 : .08), 1.05, .98, 1, .14, ...c, 0]); add(BOX, [x + j + .08, y + .16, .12, 1, ...ROLL(.7), .6, .55, .7, .12, ...c, 0]); if (e.st === 1) P.push(x, y + .9, .4, .5, ...DUST, .3); }
      else if (e.k === 'pall') pall(e, x, y);
      else if (e.k === 'tacker') D.drawTacker(add, e, x, y, { t, late, P, lights });
      else if (e.k === 'polisher') drawPolisher(G, e, x, y, { A, add, late, P, lights, t });
    }
    function pall(e, x, y) {
      const f = e.d, w = e.act === 'wind' ? ease(clamp(e.at / .6, 0, 1)) : 0, sh = e.act === 'shove' ? 1 : 0, tn = e.act === 'turn' ? ease(clamp(e.at / .6, 0, 1)) : 1, wob = e.hit > 0 ? Math.sin(t * 50) * .06 : 0, yw = f > 0 ? mix(-PI + .32, -.32, tn) : mix(-.32, -PI + .32, tn), trem = w ? Math.sin(t * 45) * .03 * w : 0, go = e.act === 'walk' || e.act === 'enter' ? 1 : .2, R0 = new Rig(add, [x - f * w * .38 + trem + wob, y, 0], YAW(yw));
      for (const q of [-1, 1]) { const b = R0.sub([q * .92, 0, q * .22 - .12], ROLL(-w * .16 + sh * -.24)); D.drawBearer(b, 2.05, t * 5.2 + q, go, [2.3, 2.1, 2]); }
      const C = R0.sub([0, 2.2 - w * .06, .06], ROLL(w * .15 - sh * .16 + Math.sin(t * 5.2) * .02 * go)); D.drawCoffin(C, 3.3, .72, .95, [1.75, 1.55, 1.4]); for (const z of [-1, 1]) { const l = C.at([1.55, -.45, z * .4]); late(SPH, [...l, 5, 0, 0, 0, 1, .13, .17, .13, 0, 1, .5, .12, 7 + w * 9]); P.push(...l, .55 + w * .5, .5, .2 - w * .1, .035, 0); }
      const l = C.at([1.6, -.4, .6]); lights.push({ x: l[0], y: l[1], z: l[2] + .5, r: 7.5, c: w ? [3.2, .7, .15] : [2.1, .85, .22] }); for (const q of [-1, 1]) { const h = R0.at([q * .92 + .14, 1.70, q * .22 - .02]); P.push(...h, .10 + w * .16, .9 + w * 2, .3, .05, 0); }
    }

    // ---- things that move
    // Rings, what lies about and whatever else the level has of part 2a.
    const ctx = { jolt, t, add, late, P, S, lights, box, seg, model, flame, cam, near: (x, y) => across(x) && Math.abs(y - cam.y) < cam.z * 1.2 + 4 };
    finds.draw(G, { ...ctx, sag: secrets.sag });
    secrets.draw(G, { ...ctx, a, wall, hollow: world.hollow, roofs: world.roofs, R, scarf, px, py });
    drawHooks(G, { A, add, late, P, t }); drawChase(G, { A, add, late, P, lights, t, a, near, px, py, hide: hide || dead });
    splint.draw(G, { add, late, P, lights, a, cam, asp });
    const pools = []; below.draw(G, { add, late, P, lights, t, cam, pools });
    flats.draw(G, { add, wall, late, P, lights, pools, t, cam, fronts: world.fronts, R, roofs: world.roofs });
    mounts(G, { add, near: ctx.near, t }); marks.draw(late, ctx.near);
    drawSecretSigns(G, { box, late, near }, A);
    drawLiftSign(G, { add, late, P, lights, near, t }, A);
    drill.draw(G, { t, a, add, late, P, lights, box, seg, flame, near });
    // The chain: single links from the hand to the skull, and the short end from there to his neck.
    if (s.st === 'bite' && !dead && !loaded(G, s.ring)) { // to a loaded ring there is none, his own or not
      const grip = [px, py + 1.3, .03], end = [skullAt[0], skullAt[1] - .14, .03];
      const bend = p.onSkull ? [-p.f * .62, -.2, -.25] : null;
      const run = chainPoints(grip, end, s.len, { bend, side: -p.f, floor: p.ground ? py + .06 : -Infinity, tip: skullAt });
      const links = [...run, ...(neckAt ? chainPoints(neckAt, grip, 0) : [])];
      links.forEach(({ p: c, t: u }, i) => {
        drawLink(add, A, c, u, i);
        const d = Math.hypot(c[0] - skullAt[0], c[1] - skullAt[1]), g = Math.pow(Math.max(0, Math.sin(t * 3.4 - i * .9)), 24) * clamp(1.4 - d / 3.2, 0, 1); if (g > .02) P.push(c[0], c[1], c[2] + .16, .09, .9 * g, .65 * g, .28 * g, 0); // the skull's light catches them
      });
    }
    if (G.L.id === 'quarter') drawQuarter(G, { add, t, near: x => Math.abs(x - cam.x) < cam.z * 1.35 + 12, at: c => c.t + (a - 1) / 60, ruler: rulerT });
    if (G.L.id === 'works') drawWorks(G, { A, add, P, lights, near: x => Math.abs(x - cam.x) < cam.z * 1.35 + 12 });
    extras.draw(G, { add, late, P, lights, near });
    for (const g of G.shutters) if (!g.off && near((g.x0 + g.x1) / 2)) box(g.x0, g.x1, g.y0, g.y1, -1.6, 1.2, IRON, 4, .05);
    if (G.L.trial) for (const c of G.L.SOLIDS) if (c.kind === 'ceil') box(c.x0, c.x1, c.y0, c.y1, -2.2, 1.6, COL.stone, 12, .06);
    for (const l of G.lifts) if (near((l.x0 + l.x1) / 2)) {
      const y = at(l, 2, l.y1, a), cx = (l.x0 + l.x1) / 2, w = l.x1 - l.x0, top = l.ride ? 33 : l.sink ? 31.8 : l.high + 7.6, sw = Math.sin(t * 1.4 + l.x0) * .006; D.drawCoffin(new Rig(add, [cx, y, 0], ROLL(sw)), w, .62, 1.9, [1.9, 1.7, 1.5]); box(l.x0, l.x1, y - .09, y, -.98, 1.0, [.30, .235, .17], 6, .03);
      for (const q of [-1, 1]) for (const z of [-.85, .85]) { const x = cx + q * w * .36, n = Math.ceil((top - y) / .23); for (let i = Math.max(0, Math.floor((cam.y - cam.z - y) / .23)); i < Math.min(n, 240); i++) { const yy = y + .1 + i * .23, f = (yy - y) / (top - y); if (yy > cam.y + cam.z * .8) break; add(TOR, [x, yy, z * (1 - f * .72), 4, ...Q.mul(YAW(i % 2 ? PI / 2 : 0), Q.axis(1, 0, 0, PI / 2)), .13, .5, .20, .15, .24, .235, .24, 0]); } box(x - .09, x + .09, y - .66, y + .05, z - .12, z + .12, IRON, 4, .02); }
      lights.push({ x: l.x0 + .3, y: y + .3, z: 1.7, r: 4, c: V.mul(WARM, .5) }); if (l.ride || l.sink) for (const q of [-1, 1]) { const x = cx + q * (l.sink ? w / 2 - .16 : 2.1), z = l.sink ? -.8 : .8, f = flame(x, y + .34, z, .2); add(CYL, [x, y + .15, z, 15, 0, 0, 0, 1, .16, .3, .16, .9, .75, .62, .42, 1]); lights.push({ x: x - q * .1, y: y + .8, z: 1.4, r: 6, c: V.mul(WARM, f) }); } // in the shaft they stand on the lid's back corners
    }
    for (const [i, c] of G.crumbles.entries()) if (G.L.id !== 'quarter' && near(c.x0)) {
      const sk = c.st === 'shake' ? 1 : 0, fall = c.st === 'fall' ? at(c, 3, c.fallen, a) : 0; if (fall > 14) continue; const w = (c.x1 - c.x0) / 4, back = c.st === 'idle' && c.t < .35 && c.t > 0 && G.t > 3 ? 1 - c.t / .35 : 0;
      for (let j = 0; j < 4; j++) { const v = Math.sin(j * 7.3 + i * 3), x = c.x0 + w * (j + .5) + sk * Math.sin(t * 62 + j * 2) * .045, y = c.y1 - .14 - fall * (1 + v * .3) + sk * Math.sin(t * 51 + j * 3) * .035 - (j % 2) * .012, q = ROLL(v * (.012 + fall * .12)); add(BOX, [x, y, 0, 1, ...q, w - .045 - sk * .02, .28 - back * .1, 2.1, .06, ...V.mul([.37, .33, .27], 1 - back * .5), 0]); add(BOX, [x + v * .1, y - .19, v * .3, 1, ...q, w * .62, .2, 1.3, .07, ...COL.stone, 0]); }
      if (sk) for (let j = 0; j < 3; j++) P.push(c.x0 + (j + .5) * .7, c.y1 - .4 - (c.t * 2 + j * .3) % .8, .5, .22, ...DUST, .3);
    }
    if (G.L.DOORS.gate && G.L.MARKS.lever && near(166.5)) { // portcullis and lever
      const y0 = G.gate.y0 - .1 * (G.gate.open > 0 && G.gate.open < 1 ? Math.sin(t * 60) * .3 : 0), h = Math.max(.1, 1.1 - y0), h1 = Math.min(3.85, h); for (let i = 0; i < 3; i++) for (let j = 0; j < 6; j++) { const x = 166.14 + i * .36, z = -1.9 + j * .82; add(CYL, [x, y0 + .22 + h1 / 2, z, 4, 0, 0, 0, 1, .12, h1 - .2, .12, 1, .27, .26, .26, 0]); add(CYL, [x, y0 + .12, z, 4, ...Q.axis(1, 0, 0, PI), .17, .26, .17, 0, .42, .40, .38, 0]); }
      for (let y = y0 + .5; y < y0 + h1; y += .78) { for (const z of [-1.9, 2.2]) box(166.05, 166.95, y - .06, y + .06, z - .08, z + .08, [.27, .26, .26], 4, .02); for (const x of [166.14, 166.86]) box(x - .06, x + .06, y - .06, y + .06, -1.95, 2.25, [.27, .26, .26], 4, .02); }
      const lv = G.L.MARKS.lever, k0 = clamp(G.gate.open * 4, 0, 1), an = mix(.75, -.75, ease(k0)), u = [lv.x - Math.sin(an) * .95, lv.y + .36 + Math.cos(an) * .95, -.8]; seg(add, [lv.x, lv.y + .36, -.8], u, .1, .075, [.34, .30, .26], 4); late(SPH, [...u, k0 > .5 ? 4 : 5, 0, 0, 0, 1, .22, .22, .22, 0, 1, .16, .06, k0 > .5 ? 0 : 1.6]); if (k0 < .5) { P.push(...u, .5, .30, .05, .02, 0); lights.push({ x: u[0], y: u[1], z: -.2, r: 2.6, c: [.9, .16, .06] }); }
      if (!G.gate.lever) lights.push({ x: 166.5, y: -5.6, z: 1.9, r: 2.8, c: [.75, .36, .12] });
    }
    for (const [i, y] of G.yard.entries()) if (near(y.x0)) { const shut = !y.off, kk = i ? yard1 : yard0, c = ease(kk), H = y.y1 - y.y0 - 2.6, up = y.y0 + (1 - c) * (H + .2); if (c > .01) for (let j = 0; j < 7; j++) for (const x of [y.x0 + .2, y.x0 + .8]) { const z = -1.7 + j * .7, y0 = up; add(CYL, [x, y0 + H / 2 + .1, z, 4, 0, 0, 0, 1, .13, H, .13, 1, .22, .22, .23, 0]); add(CYL, [x, y0 + .1, z, 4, ...Q.axis(1, 0, 0, PI), .2, .3, .2, 0, .32, .32, .32, 0]); } if (c > .01) for (let h = .8; h < H; h += 1.4) box(y.x0 + .1, y.x0 + .9, up + h, up + h + .14, -1.8, 2.6, [.22, .22, .23], 4, .02); void shut; }
    if (G.L.DOORS.wall && G.L.MARKS.tooth && near(121)) teaRoom();
    function teaRoom() { // the front wall falls block by block; behind it, company
      const hits = G.wall.hits, gone = G.wall.off && breach > 2.2, cr = hits ? .02 * hits : 0;
      if (!gone) for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) { const v = Math.sin(i * 12.9 + j * 78.2) * .5 + .5, tt = G.wall.off ? Math.max(0, breach - v * .35 - (5 - j) * .07) : 0, x = 118.45 + i * .98 + (j % 2) * .12, y = 8.4 + (j + .5) * .733 - 13 * tt * tt, z = 1.0 + tt * (2 + v * 3); if (y < -3) continue; add(BOX, [x + (v - .5) * cr, y, z + (v - .4) * cr * 2, 1, ...Q.axis(1, .3, .2, tt * 5 * (v - .3)), .95 - cr, .71 - cr, .34, .06, ...V.mul([.33, .315, .285], .85 + v * .3), 0]); }
      if (!G.wall.off) for (let j = 0; j < 6; j++) for (let i = 0; i < 3; i++) { const v = Math.sin(i * 5.1 + j * 31.7) * .5 + .5; add(BOX, [118.3 + (v - .5) * cr * 3, 8.4 + (j + .5) * .733, -2 + (i + .5) * 1.0, 1, ...ROLL((v - .5) * cr * 2), .62, .71 - cr, .97 - cr, .06, ...V.mul([.33, .315, .285], .85 + v * .3), 0]); }
      if (hits && !G.wall.off) { for (let i = 0; i < hits * 2; i++) box(118 - .012, 118.62, 9.13 + i * .733, 9.13 + i * .733 + .02 * hits, -1.6 + i * .2, 1, [1, .5, .14], 5, .002, undefined, 1.4); lights.push({ x: 117.4, y: 10.4, z: 1.2, r: 3.5, c: V.mul(WARM, .3 * hits) }); }
      if (!G.wall.off && G.wall.hits < 1) return; const x = 121.2, y = 8.4, wood = COL.wood, wh = [.75, .72, .66]; lights.push({ x: 121.2, y: 11.3, z: .8, r: 8, c: [2.6, 1.15, .34] });
      add(CYL, [x, y + .82, -.95, 6, 0, 0, 0, 1, 1.9, .1, 1.2, 1, .30, .2, .13, 0]); add(CYL, [x, y + .4, -.95, 6, 0, 0, 0, 1, .22, .8, .22, 1.2, ...wood, 0]); add(CYL, [x, y + .86, -.95, 8, 0, 0, 0, 1, 1.3, .03, .9, 1, .5, .47, .42, 0]);
      for (const [q, hat] of [[-1, 1], [1, 0]]) { // two guests, cups raised, mid-sentence
        const gx = x + q * 1.35, nod = Math.sin(t * 1.7 + q) * .05, G1 = new Rig(add, [gx, y, -1.0], YAW(q < 0 ? -.55 : -PI + .55)); G1.part(BOX, [-.05, .42, 0], [.5, .1, .5], wood, 6); G1.part(BOX, [-.32, .95, 0], [.08, 1.2, .5], wood, 6, ROLL(.08)); for (const z of [-1, 1]) for (const b of [-.25, .18]) G1.part(BOX, [b, .2, z * .2], [.07, .42, .07], wood, 6); if (A.has('ribcage')) G1.model('ribcage', [-.03, .5, 0], [.5, .56, .5]); else G1.ball([0, .75, 0], [.4, .5, .4], BONE, 3);
        const sc = [.55, .55, .55]; if (A.has('skull')) { G1.model('skull', [.02, 1.10 + nod, 0], sc, ROLL(-.08 + nod)); G1.model('jaw', [.13, 1.02 + nod, 0], [.22, .2, .23], ROLL(-.1 - Math.max(0, Math.sin(t * 7 + q * 2)) * .2)); } else G1.ball([.05, 1.3, 0], .5, BONE, 3); for (const z of [-1, 1]) G1.ball([.23, 1.315 + nod, z * .118], .05, [1, .9, .6], 5, 1.4);
        if (hat) { G1.part(CYL, [0, 1.66 + nod, 0], [.56, .04, .56], [.03, .028, .035], 8, ROLL(.1), 1); G1.part(CYL, [-.02, 1.86 + nod, 0], [.36, .4, .36], [.03, .028, .035], 8, ROLL(.1), 1.08); } else { G1.part(SPH, [-.03, 1.62 + nod, 0], [.6, .24, .6], [.55, .5, .52], 8); G1.part(TOR, [0, 1.56 + nod, 0], [.6, .5, .6], [.6, .55, .56], 8, null, .1); }
        for (const z of [-1, 1]) { const lift = z > 0 ? .10 + .10 * Math.sin(t * 1.1 + q * 1.4) : -.12, hnd = [.52, .95 + lift, z * .2]; G1.bone([.02, .98, z * .22], [.26, .76, z * .28], .05); G1.bone([.26, .76, z * .28], hnd, .045); if (z > 0) { G1.part(CYL, [.58, 1.02 + lift, z * .2], [.15, .13, .15], wh, 8, null, 1.5); const st = G1.at([.58, 1.2 + lift, z * .2]); for (let i = 0; i < 3; i++) P.push(st[0] + Math.sin(t + i) * .03, st[1] + ((t * .3 + i * .33) % 1) * .4, st[2], .09, .02, .02, .022, .06); } }
      }
      add(SPH, [x, y + 1.02, -.95, 8, 0, 0, 0, 1, .36, .28, .3, 0, ...wh, 0]); seg(add, [x + .14, y + 1.02, -.95], [x + .30, y + 1.14, -.95], .06, .04, wh, 8); add(TOR, [x - .19, y + 1.03, -.95, 8, ...Q.axis(1, 0, 0, PI / 2), .16, .3, .18, .12, ...wh, 0]); for (const q of [-.55, .5]) { add(CYL, [x + q, y + 1.02, -1.1, 8, 0, 0, 0, 1, .08, .3, .08, .9, .75, .62, .42, .4]); flame(x + q, y + 1.2, -1.1, .15); } flame(x + 2.2, y + 3.0, -2.2, .16); 
      if (!G.teeth.includes(G.L.SECRET?.tooth)) { const T0 = G.L.MARKS.tooth, yy = T0.y + .05 + Math.sin(t * 2) * .06; model('tooth', T0.x, yy - .22, .1, .42, YAW(t * 1.2), [1.3, 1.25, 1.05], .06) || late(SPH, [T0.x, yy, .1, 3, 0, 0, 0, 1, .3, .45, .3, 0, .95, .9, .75, .3]); P.push(T0.x, yy, .2, .7, .07, .055, .02, 0); add(CYL, [T0.x, y + .12, .1, 8, 0, 0, 0, 1, .55, .22, .5, .85, .35, .03, .05, 0]); }
    }
    { const g = G.L.MARKS.gargoyle; if (g && near(g.x)) { const d = Math.hypot(s.x - g.x, s.y - g.y), nr = clamp((5.6 - d) / 2.4, 0, 1), side = s.x < g.x ? -1 : 1; D.drawGargoyle(new Rig(add, [g.x, g.y - 1.18, -.92], YAW(-PI / 2 + side * .55)), 2.05, t, nr, G.gargoyle.t); if (nr > .1 && G.gargoyle.t > 1.2) P.push(g.x + side * .3, g.y + .1, -.1, .3 * nr, .03, .03, .03, .1); } }
    if (!G.drill) G.L.CHECK.forEach((c, i) => { if (!near(c.x) || !i) return; const x = c.x + .9, y = c.y, z = -1.75, lit = G.check >= i; seg(add, [x, y, z], [x, y + 2.35, z], .12, .09, IRON, 4); seg(add, [x, y + 2.3, z], [x + .5, y + 2.42, z], .06, .05, IRON, 4); box(x + .32, x + .68, y + 1.72, y + 1.78, z - .18, z + .18, IRON, 4, .01); add(CYL, [x + .5, y + 2.28, z, 4, 0, 0, 0, 1, .46, .18, .46, .1, ...IRON, 0]); for (const q of [-1, 1]) for (const r of [-1, 1]) box(x + .5 + q * .15 - .015, x + .5 + q * .15 + .015, y + 1.76, y + 2.2, z + r * .15 - .015, z + r * .15 + .015, IRON, 4, .003); if (lit) { const f = flame(x + .5, y + 1.84, z, .26, 1.2); lights.push({ x: x + .5, y: y + 2, z: z + .7, r: 6.5, c: [2.2 * f, .95 * f, .26 * f] }); } });
    { // the great bell
      const b = G.L.MARKS.bell; if (b && near(b.x)) { const st = bellT >= 0, hot = st ? clamp((13 - bellT) / 4, 0, 1) : 0, sw = A.bellSway = secrets.tremble(G, t) + (st ? Math.sin(bellT * 2.6) * .30 * Math.exp(-bellT * .16) + Math.sin(t * .7) * .012 : Math.sin(t * .7) * .012), h = 4.15, top = [b.x, 31.75, 0], q = ROLL(sw), o = V.add(top, Q.rot(q, [0, -h * .93, 0])), c = [mix(1.7, 2.6, hot), mix(1.5, 2.1, hot), mix(1.35, 1.4, hot)]; if (!secrets.gone(G) && !model('bell', ...o, h, q, c, st ? .5 * Math.exp(-bellT * .3) : 0)) add(3, [...V.add(top, Q.rot(q, [0, -2, 0])), 4, ...q, 2.8, 3, 2.8, 0, .5, .34, .16, 0]); lights.push({ x: b.x - 1.5, y: b.y - 2.4, z: 3, r: 9, c: [mix(1.3, 6, hot), mix(.7, 3, hot), mix(.3, .9, hot)] }); P.push(b.x, b.y, -1.2, 3.4, .05, .025, .008, 0); }
    }

    if (billT >= 0 && billT < 5 && billAt[2] > cam.y - cam.z) { // the bill: it rocks its way down; then view/bill.js has it pinned to the rope
      const k = clamp(billT / 4.2, 0, 1), swing = (1 - k) * (1 - k * .4), x = billAt[0] + Math.sin(billT * 2.1) * .7 * swing, y = mix(billAt[1], billAt[2] + .04, k) + Math.abs(Math.cos(billT * 2.1)) * .2 * swing;
      add(A.ids.bill, [x, y, .75, 10, ...Q.mul(YAW(Math.sin(billT * 1.3) * .5 * swing - .12), ROLL(Math.sin(billT * 2.1 + .9) * .65 * swing + .05)), 1.7, 1.7, 1.7, 0, 1.2, 1.15, 1.05, .3]); lights.push({ x, y: y + 1, z: 1.8, r: 2.8, c: [.5, .42, .3] });
    }
    { const h = NICHES.brush; if (G.L.MARKS.vault && near(h.x0) && cam.y < h.y1 + cam.z && cam.y > h.y0 - cam.z) { // a wicked candle brushing its wick before the mirror
      const x = h.x0 + 1.05, y = h.y0, rig = new Rig(add, [x, y, -.1], YAW(-.7)), k = flicker(x), f = D.drawCandle(rig, t * .6, k), u = Math.sin(t * 11) * .16; flame(f[0], f[1], f[2], .34, 1.1, k);
      const bx = f[0] + .16 + u, by = f[1] + .1; seg(add, [bx + .02, by, f[2] + .3], [bx + .62, by - .28, f[2] + .42], .07, .06, [.12, .42, .55], 8); box(bx - .14, bx + .12, by - .03, by + .07, f[2] + .24, f[2] + .36, [.75, .78, .8], 8, .02); for (let i = 0; i < 4; i++) add(SPH, [f[0] - .08 + i * .07, by - .06 + Math.sin(t * 13 + i * 2) * .03, f[2] + .28, 8, 0, 0, 0, 1, .1, .1, .1, 0, .85, .88, .9, .25]);
      lights.push({ x: f[0], y: f[1] + .3, z: 1.2, r: 3.4, c: [1.5, .66, .18] }); } }

    // ---- far away
    const eyeY = cam.y + cam.z * .07, dist = cam.z / (2 * Math.tan(.28)), hx = shake * .5, ex = cam.x + Math.sin(t * 41) * hx * .5, ey = Math.sin(t * 53) * hx * .4, eye = [ex, eyeY + ey, dist], cem = G.L.id === 'cemetery', base = cem && cam.x > 199 ? 3 : 0; back.show(deep < 1 && dark < .99 && !aloft); back.place(eye, base); back.flare(secrets.town(G)); vaultPlanes.forEach(id => R.setPlane(id, { on: deep > 0 }));
    if (cem && !aloft && deep < .5 && dark < .5 && (cam.x < 134 || cam.x > 200)) back.walkers(add, P, eye, t, px, G.form.st !== 'wait');
    const bk = (boltT < .09 ? 1 : boltT < .16 ? .25 : boltT < .30 ? .95 : Math.max(0, .95 - (boltT - .3) * (giantT < 5 ? .75 : 2.6))) * (boltT < 3 ? 1 : 0); if (!aloft && giantT < 2.2 && bk > .03) back.giant(add, P, bolt.x + 9, eye, bk, t);
    const wv = tollT > 1 ? tollT - 1 : -1; if (cem && !aloft && wv > 1.6 && wv < 7.4) back.giant(add, P, 351 - 21, eye, clamp((wv - 1.6) * 1.2, 0, 1) * clamp((7.4 - wv) * .8, 0, 1), t);

    // ---- small lights and loose particles
    for (const [i, f] of world.flames.entries()) if (Math.abs(f[0] - cam.x) < cam.z * 1.6 + 2 && Math.abs(f[1] - cam.y) < cam.z) flame(f[0], f[1] - .04, f[2], .15, tollT > 1.2 && tollT < 1.9 ? .2 : 1);
    hits.draw(S, P, lights, s.st === 'fly' || s.st === 'back' ? skullAt : null);
    for (const q of parts) { const f = 1 - q.t / q.life, g = q.a ? Math.min(1, q.t * 14) : 1; if (q.spark) hits.spark(S, q, f); else P.push(q.x, q.y, q.z, q.size * (q.a ? 1 + q.t * 1.6 : f), q.c[0] * f * g, q.c[1] * f * g, q.c[2] * f * g, q.a * f * g); }
    for (let i = 0; i < 26; i++) { const x = cam.x + ((i * 7.31 + t * (.12 + i % 5 * .05)) % 20) - 10, y = cam.y - cam.z * .3 + ((i * 3.77 + Math.sin(t * .4 + i) * .5) % 4); P.push(x, y, -2 + i % 7 * .7, .022, .10, .11, .12, 0); } // motes
    if (deep > 0) for (let i = 0; i < 34; i++) { const x = cam.x + ((i * 5.17 + t * (.05 + i % 4 * .03)) % 18) - 9, y = cam.y - cam.z * .45 + ((i * 2.93 + t * (.06 + i % 3 * .04)) % (cam.z * .85)), g = deep * (.5 + .5 * Math.sin(t * 1.3 + i * 4)); P.push(x, y, -2.6 + i % 9 * .55, .03 + i % 3 * .012, .15 * g, .12 * g, .08 * g, 0); } // dust in the candle light
    // Plain light, a touch, so that bone stays bone beside the warm lamp. In the shaft it comes from close to him, behind the
    // line of its front walls, or it would lie on them as a cold blot.
    const shut = G.L.MARKS.vault ? clamp((px - 355) / 1.5, 0, 1) * clamp((363 - px) / 1.5, 0, 1) * clamp((22.2 - py) / 2, 0, 1) : 0;
    const own = 1 - secrets.indoors(); // in a closed room its one lamp does for him too
    if (!dead && own > .01) lights.push({ x: px + face * .5, y: py + 1.5, z: mix(3.1, 1.5, shut), r: 4.2, c: V.mul([.52, .56, .60], (1 - .45 * shut) * own), keep: true });
    lights.push(...world.lamps, ...world.glows); const cy = cam.y; lights.forEach(l => { l.w = l.keep ? 0 : Math.hypot((l.x - cam.x) * .8, l.y - cy) + (l.z < -6 ? 3 : 0); }); lights.sort((u, v) => u.w - v.w); const lp = new Float32Array(LIGHTS * 4), lc = new Float32Array(LIGHTS * 3);
    lights.filter(l => l.w < cam.z * 1.1 + 6).slice(0, insideFlats(G.L, p) ? LIGHTS - 1 : LIGHTS).forEach((l, i) => { const f = (l.w > cam.z + 2 ? clamp((cam.z * 1.1 + 6 - l.w) / 4, 0, 1) : 1) * (.93 + .07 * Math.sin(t * 9 + l.x)); lp.set([l.x, l.y, l.z, l.r], i * 4); lc.set(V.mul(l.c, l.keep ? f : f * secrets.hush()), i * 3); });
    const cast = L.map(l => l.length / 16); H.forEach((l, i) => { for (const v of l) L[i].push(v); });

    const air = G.L.id === 'cemetery' ? secrets.air(G, cam) : null; // the morning over the clouds, the office's own light
    const home = s.st === 'home' && !dead, st = headLight(G) * (G.flat?.st === 'shelf' ? (G.flat.on ? .5 : 0) : 1) * (1 + .4 * (flare - 1)) * (air?.eyes ?? 1) * (dead ? .7 : home ? 1 : 1.35) * (.97 + .03 * Math.sin(t * 23)) * (asm < 1.2 ? .4 : 1), fw = home ? [face, -.16, .10] : dead ? [0, .2, 1] : [Math.sign(s.vx) || face, -.15, .15], sk = [skullAt[0] + (home ? face * .30 : 0), skullAt[1] + .06, home ? .95 : 1.05];
    const after = bellT >= 9 && wv < 0 ? bellT - 9 : -1, dry = (1 - deep) * (1 - dark), sky = openSky(G.L.MARKS, G.p), ring = wv >= 0 ? [G.L.MARKS.bell.x, G.L.MARKS.bell.y, wv * 17 + wv * wv * 5, 1.5 * Math.exp(-wv * .28)] : [0, 0, 0, 0], golden = wv >= 0 ? Math.exp(-wv * .8) * Math.min(1, wv * 8) : 0, peal = secrets.sky(G); // peal: the bell has come down (shatter.js)
    // Below the light goes where the rules look (sim/below.js, beam) and no further than they see.
    const ray = dark > 0 ? beam(G) : null; if (ray) for (let i = 0; i < 3; i++) fw[i] = mix(fw[i], [ray.dx, ray.dy, .10][i], dark); const bed = G.L.BELOW?.[0]?.y0 ?? 0;
    R.frame({ eye, at: [ex, cam.y + ey, 0], fov: .56, t, lists: L, walls: W, cast, parts: P, streaks: S, water: pools, sk, skC: [5.6 * st, 2.75 * st, .88 * st], skD: V.norm(fw), skR: ray ? mix(16, ray.reach, dark) : 99, skS: mix(.3, .02, dark), night: dark, moon: [mix(.40, .09, deep), mix(.52, .15, deep), mix(.82, .32, deep)].map(v => v * (1 - .78 * shade) * (1 - dark) * (1 + .6 * (peal?.part ?? 0))), lp, lc, flash: bk * .22 * dry + (peal?.flash ?? 0), part: peal?.part ?? 0, dawn: (wv > 3 ? Math.min(.22, (wv - 3) * .05) : after >= 0 ? .22 * Math.max(0, 1 - after / 5) : 0) * dry, rain: (wv >= 0 ? Math.max(0, 1 - wv * .5) : after >= 0 ? Math.min(1, after / 6) : 1) * dry * sky, wet: mix(1, .12, deep) * (1 - dark), ring: peal?.ring ?? ring, toll: golden * .55 + (peal?.gold ?? 0), dark: Math.max(fade, dead ? clamp((.45 - p.dead) * 2.6, 0, 1) : 0), lightning: { x: bolt.x, y: bolt.y, k: bk * dry }, fogY: mix(mix(cam.y - cam.z * (cem ? .3 : .52), -24.6, Math.max(deep, shade)), bed + 1, dark), focus: [-60, 2.6], moonAt: [.17 * Math.min(1, asp / 1.25), asp < 1 ? .095 : .172, -1], ...(G.L.id === 'works' && WORKS_AIR) , ...air });
  }
  // The painted vault: far arches with their own parallax, and dark things before the lens on both sides of the pit. The
  // pictures arrive when the vault comes near; one is handed to the card per picture, so that nothing stutters.
  const vaultPlanes = [], vaultHang = [['vault-far', { x: 396, y: -29.2, z: -12, w: 40, h: 22.6, par: .12, rep: 7, glow: 1.5, haze: .16, gain: .95, rim: .2 }], ['vault-fore', { x: 403, y: -25.9, z: 5, w: 16.8, h: 9.45, rep: 6, haze: 0, gain: .7, rim: .4, glow: 1.2 }], ['vault-fore', { x: 520, y: -27.4, z: 5, w: 16.8, h: 9.45, rep: 3, haze: 0, gain: .7, rim: .4, glow: 1.2 }]];
  function hangVault() {
    const next = vaultHang[vaultPlanes.length]; if (!next || A.plane[next[0]] === undefined) return;
    vaultPlanes.push(R.addPlane({ image: A.plane[next[0]], ...next[1], on: false }));
  }

  // The quarter's painted boards (quarter.js): handed to the card one a picture, once their files are there.
  const hung = []; let places = null;
  function hangBoards(G) {
    const on = G.L.id === 'quarter'; if (on) places ||= boards(G.L);
    const i = on ? places.findIndex((b, i) => hung[i] === undefined && A.plane[b.n]) : -1; if (i >= 0) { const { n, ...b } = places[i]; hung[i] = R.addPlane({ image: A.plane[n], par: 0, ...b }); }
    for (const id of hung) if (id !== undefined) R.setPlane(id, { on });
  }

  // The gates of the yard drop and rise in the picture; the rules only know open and shut.
  let yard0 = 0, yard1 = 0; const gates = (G, dt) => { const v = G.yard[0]?.off ?? true ? -1.6 : 5; yard0 = clamp(yard0 + v * dt, 0, 1); yard1 = clamp(yard1 + v * dt, 0, 1); };
  return {
    A, events, remember, draw, say, flash, load: areas.load, dress, get area() { return dressed; }, update(G, dt, title) { update(G, dt, title); gates(G, dt); }, get text() { return said.t > 0 ? said.s : ''; }, get toll() { return tollT; },
    clear() { hint = new Set(); said = { s: '', t: 0 }; next = null; drill.clear(); }, forget() { lesson = lessons(); riddle = riddles(); chased = chaseLines(); }, snap() { cam = null; }, get cam() { return cam; }, thief: G => thiefMark(cam, G, asp),
    ears(G) { const p = G.p, cem = G.L.id === 'cemetery'; let danger = 0; for (const e of G.en) if (e.live && e.k !== 'rock') danger = Math.max(danger, 1 - Math.hypot(e.x - p.x, Math.max(0, Math.abs(e.y - p.y) - 2.5)) / 9); const lie = pulling(G); return { force: lie?.phase === 'wind' && p.ground && !p.dead && lie.k < .8 ? lie.k : null, x: p.x, away: G.s.st !== 'home', danger: G.form.st === 'fight' ? 1 : clamp(danger, 0, 1), roof: !!G.below || (G.L.id === 'quarter' ? world.roofs : G.L.ROOFS).some(r => p.x > r.x0 && p.x < r.x1 && p.y >= r.y0 - .5 && p.y < r.y1), rain: tollT >= 1 || inVault(G.L, p) ? 0 : openSky(G.L.MARKS, p), phase: G.phase, laugh: laugh.t >= 0 ? laugh.kind + 1 : 0, ...kitOf(G.L.id).cues(G), track: G.boss?.st === 'fight' ? 'splint' : G.chase ? 'jagd' : kitOf(G.L.id).music, y: p.y, vaultNear: cem && (p.x > 300 || inVault(G.L, p)) && p.y < 40, vault: inVault(G.L, p) }; },
  };
}
