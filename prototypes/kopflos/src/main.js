(() => {
  const qs = new URLSearchParams(location.search), CAP = qs.has('capture'), $ = id => document.getElementById(id);
  let de = (qs.get('lang') || navigator.language || 'en').startsWith('de');
  const TX = {
    start: ['Beliebige Taste: Kopf hoch!', 'Press any key: chin up!'], tag: ['Ein Skelett. Eine Lampe. Leider dasselbe Teil.', 'One skeleton. One lamp. Sadly the same part.'],
    keys: ['Laufen: Pfeile oder A/D · Springen: Leertaste · Kopf werfen und zurückrufen: X oder J · mit Hoch/Runter zielen · M Ton · L English', 'Run: arrows or A/D · Jump: Space · Throw and recall your head: X or J · aim with Up/Down · M sound · L Deutsch'],
    crypt: ['Dunkel hier. Wirf Licht hinein: X', 'Dark in here. Throw some light in: X'], hen: ['Gummihuhn gefunden. Goblins können nicht widerstehen.', 'Found a rubber chicken. Goblins cannot resist.'],
    steal: ['Nib hat deinen Kopf! X wirft das Gummihuhn', 'Nib has your head! X throws the chicken'], got: ['Kopf wieder drauf. Bitte keine Goblins mehr.', 'Head back on. No more goblins, please.'], boss: ['DER GLOCKENWART', 'THE BELL WARDEN'], bosst: ['Triff die Glocke: Hoch + X', 'Hit the bell: Up + X'],
    catch: [['Knapp! Er ist glitschig.', 'Close! He is slippery.'], ['Noch einmal. Er lacht schon.', 'Once more. He is laughing already.']],
    die: [['Kopf hoch. Falls du ihn findest.', 'Chin up. If you can find it.'], ['Rückgrat gezeigt. Leider einzeln.', 'You showed backbone. One piece at a time.'], ['Das ging durch Mark und Bein.', 'That went right to the marrow.'], ['206 Teile. Anleitung liegt nicht bei.', '206 parts. Instructions not included.'], ['Du warst schon tot. Jetzt ordentlich.', 'You were already dead. Now thoroughly.'], ['Sauber zerlegt, sagt der Totengräber.', 'Neatly sorted, says the gravedigger.']],
    fall: [['Unten war es auch nicht heller.', 'It was no brighter down there.'], ['Der Boden kam überraschend.', 'The floor came as a surprise.']], win: ['Morgen.', 'Morning.'], wins: ['Zeit {t} · auseinandergefallen: {d}× · Nib behält das Huhn', 'Time {t} · fell apart {d}× · Nib keeps the chicken'], demo: ['DEMO · der Bot spielt', 'DEMO · the bot is playing'],
  };
  const T = v => (Array.isArray(v) ? v : TX[v])[de ? 0 : 1];

  const PRE = { high: { shadow: 2048, cube: 512, msaa: 4, vol: 2, steps: 26, rain: 2600, px: 1920 }, mid: { shadow: 1536, cube: 384, msaa: 4, vol: 3, steps: 18, rain: 1600, px: 1440 }, low: { shadow: 1024, cube: 256, msaa: 0, vol: 4, steps: 12, rain: 800, px: 960 } };
  const touch = matchMedia('(pointer:coarse)').matches, tier = { ...PRE[qs.get('q')] || PRE[touch ? 'mid' : 'high'] };
  let R; try { R = Renderer($('c'), tier); } catch (e) { console.error(e); }
  if (!R) { $('sub').textContent = 'WebGL2 is required / WebGL2 wird benötigt'; return; }
  const snd = Sound(); let G = Sim.create(7), mode = qs.has('bot') ? 'bot' : 'title', scale = 1, idle = 0;
  const world = buildWorld(G.solids); R.setStatic(world.list);

  // ---- input
  const key = {}, MAP = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', Space: 'jump', KeyK: 'jump', KeyX: 'throw', KeyJ: 'throw', KeyC: 'throw', ControlLeft: 'throw' };
  const begin = () => { snd.start(); if (mode !== 'play') { mode = 'play'; G = Sim.create(7); wipe(); idle = 0; } };
  addEventListener('keydown', e => { if (e.repeat) { if (MAP[e.code]) e.preventDefault(); return; } if (e.code === 'KeyL') { de = !de; label(); return; } if (e.code === 'KeyM') { snd.start(); snd.mute(); return; } if (e.metaKey || e.altKey) return; if (e.code === 'Escape') { if (mode === 'play') title(); return; } if (MAP[e.code]) { key[MAP[e.code]] = true; e.preventDefault(); } if (mode !== 'play') begin(); else if (G.phase === 'win' && winT > 4) title(); });
  addEventListener('keyup', e => { if (MAP[e.code]) key[MAP[e.code]] = false; }); addEventListener('blur', () => { for (const k in key) key[k] = false; });
  $('ui').addEventListener('pointerdown', () => { if (mode !== 'play') begin(); else if (G.phase === 'win' && winT > 4) title(); });
  if (touch) { document.body.classList.add('touch'); const pts = new Map(), upd = () => { for (const b of document.querySelectorAll('[data-k]')) key[b.dataset.k] = [...pts.values()].includes(b.dataset.k); }; for (const n of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) addEventListener(n, e => { if (n === 'pointerdown' || (n === 'pointermove' && pts.has(e.pointerId))) { const el = document.elementFromPoint(e.clientX, e.clientY); pts.set(e.pointerId, el && el.dataset.k); } else pts.delete(e.pointerId); upd(); }); }
  function pad() { const o = {}; for (const g of navigator.getGamepads ? navigator.getGamepads() : []) if (g) { const b = i => g.buttons[i] && g.buttons[i].pressed; if (g.axes[0] < -.4 || b(14)) o.l = 1; if (g.axes[0] > .4 || b(15)) o.r = 1; if (g.axes[1] < -.5 || b(12)) o.u = 1; if (g.axes[1] > .5 || b(13)) o.d = 1; if (b(0)) o.jump = 1; if (b(2) || b(1)) o.throw = 1; } if ((o.jump || o.throw) && mode !== 'play') begin(); return o; }

  // ---- presentation state
  let parts = [], debris = [], shake = 0, stop = 0, ring = [0, 0, 0, 0], flash = 0, bolt = 5, thunder = 0, cam = null, zoom = 8.2, yaw = -.35, nyaw = -.35, skD = [1, 0, 0], skP = [0, 1, 1.4], rain = 0, dawn = 0, dark = 1, sayT = 0, winT = 0, vt = 0, heroParts = [], scarf = [], seenCrypt = false, slow = 1;
  const rnd = (a, b) => a + Math.random() * (b - a);
  function wipe() { parts = []; debris = []; cam = null; dawn = 0; dark = 1; winT = 0; seenCrypt = false; slow = 1; scarf = []; ring = [0, 0, 0, 0]; say(''); label(); }
  function title() { mode = 'title'; G = Sim.create(7); wipe(); }
  function say(s, d = 3.2, big) { $('say').textContent = s; $('say').className = s ? 'on' + (big ? ' big' : '') : ''; sayT = d; }
  function label() { document.documentElement.lang = de ? 'de' : 'en'; document.body.dataset.mode = mode; $('sub').textContent = T('tag'); $('go').textContent = T('start'); $('keys').textContent = T('keys'); $('demo').textContent = T('demo'); $('bn').textContent = T('boss'); }
  function puff(x, y, n, o) { for (let i = 0; i < n && parts.length < 700; i++) { const a = rnd(0, 6.28), v = rnd(.2, 1) * (o.v || 3), L = (o.l || .7) * rnd(.6, 1.3); parts.push({ x: x + rnd(-.1, .1), y, z: (o.z || 0) + rnd(-.2, .3), vx: Math.cos(a) * v + (o.vx || 0), vy: Math.sin(a) * v * (o.flat ? .3 : 1) + (o.vy || 0), vz: rnd(-1, 1) * v * .5, l: L, L, s: (o.s || .08) * rnd(.6, 1.4), c: o.c, a: o.a || 0, g: o.g || 0, gr: o.gr || 0 }); } }
  const FIRE = [3, 1.2, .25], DUST = [.05, .055, .07], CY = [.3, 1.4, 2];
  const wave = (x, y, p) => { ring = [x, y, .3, p]; };
  function toss(list, dir, k = 1) { for (const [m, d] of list) if (debris.length < 220) debris.push({ m, d: d.slice(), v: [rnd(-3, 3) * k + dir * 3, rnd(3, 9) * k, rnd(-1.5, 2.5) * k], w: V.norm([rnd(-1, 1), rnd(-1, 1), rnd(-1, 1)]), s: rnd(5, 16), l: 7 }); }
  function events() {
    for (const e of G.ev) {
      snd.play(e.type, e); const x = e.x, y = e.y;
      switch (e.type) {
        case 'land': puff(x, y + .05, 8, { c: DUST, a: .25, s: .25, v: 1.6, flat: 1, gr: .5 }); break; case 'step': puff(x, y + .05, 2, { c: DUST, a: .16, s: .16, v: .6, gr: .4 }); break;
        case 'throw': puff(x, y, 10, { c: FIRE, s: .05, v: 3 }); break; case 'knock': if (e.v > 4) { puff(x, y - .2, 7, { c: FIRE, s: .045, v: 4, g: 12 }); shake = Math.max(shake, .06); } break;
        case 'home': puff(x, y, 12, { c: FIRE, s: .05, v: 2.4 }); break;
        case 'kill': puff(x, y, 26, { c: e.k === 'candle' ? FIRE : [1.4, .5, 1.6], s: .07, v: 5, g: 6, vx: e.dir * 2 }); puff(x, y, 9, { c: [.07, .07, .08], a: .4, s: .4, v: 1, vy: 1.2, l: 1.4, gr: .7 }); shake = .2; stop = 4; { const l = [], r = new Rig((m, d) => l.push([m, d]), [x, y - .6, 0]); if (e.k === 'candle') drawCandle(r, 0, true); else if (e.k === 'beetle') drawBeetle(r, 0); else drawBat(r, 0); toss(l.filter((_, i) => i % 2 === 0), e.dir, .7); } break;
        case 'armour': toss(heroParts.filter(p => p[1][3] === 4), e.dir, .9); puff(x, y + 1, 24, { c: [2.5, 1.6, .7], s: .05, v: 6, g: 10 }); shake = .45; stop = 7; break;
        case 'die': toss(heroParts, e.dir || 0, 1); shake = .6; stop = 9; say(T((e.why === 'hit' ? TX.die : TX.fall)[(G.deaths * 5 + 1) % (e.why === 'hit' ? 6 : 2)]), 3); break;
        case 'respawn': debris = []; scarf = []; puff(x, y + .5, 26, { c: CY, s: .05, v: 3 }); break;
        case 'check': puff(x, y + 2, 30, { c: FIRE, s: .06, v: 4, z: -1.2 }); break; case 'gothen': say(T('hen')); break;
        case 'steal': say(T('steal'), 4.5); shake = .3; break; case 'catch': say(e.last ? T('got') : T(TX.catch[(e.n - 1) % 2])); puff(x, y, 16, { c: [.8, 1.6, .3], s: .06, v: 4 }); stop = 5; break; case 'squeak': puff(x, y, 5, { c: [2, 1.5, .2], s: .05, v: 2 }); break;
        case 'crash': shake = .5; puff(x, y + .1, 26, { c: DUST, a: .5, s: .5, v: 4, flat: 1, l: 1.2, gr: 1 }); break; case 'crumble': puff(x, y, 12, { c: DUST, a: .4, s: .2, v: 1, g: 5 }); break;
        case 'slam': shake = .8; wave(x, y, .7); puff(x, y + .1, 40, { c: DUST, a: .5, s: .5, v: 7, flat: 1, l: 1.1, gr: 1 }); puff(x, y + .1, 30, { c: FIRE, s: .06, v: 8, g: 12 }); break;
        case 'toll': wave(x, y, 1.5); shake = .5; break; case 'dong': wave(x, y, 1.1); shake = .35; stop = 5; puff(x, y, 30, { c: FIRE, s: .07, v: 7, g: 8 }); break; case 'clank': puff(x, y, 12, { c: FIRE, s: .05, v: 5, g: 8 }); shake = .15; break;
        case 'bossin': say(T('boss'), 3, true); break; case 'tell': if (G.boss.next === 1) say(T('bosst')); break; case 'shard': puff(x, y, 12, { c: FIRE, s: .05, v: 5, g: 10 }); shake = Math.max(shake, .15); break;
        case 'bossdie': shake = 1.2; stop = 20; slow = .45; wave(x, y, 2); flash = 1; break;
        case 'win': { slow = 1; const l = []; drawWarden(new Rig((m, d) => l.push([m, d]), [G.boss.x, 16, 0], Q.axis(0, 1, 0, bossYaw())), { ...G.boss, st: 'idle' }, vt); toss(l, 0, 1.1); wave(x, y, 2.5); shake = 1; const s = Math.round(G.t); say(T('win'), 99, true); $('stats').textContent = T('wins').replace('{t}', `${s / 60 | 0}:${String(s % 60).padStart(2, '0')}`).replace('{d}', G.deaths); break; }
      }
    }
  }
  const bossYaw = () => G.boss.d > 0 ? -.55 : -Math.PI + .55, hash = n => { const s = Math.sin(n * 127.1) * 43758.5; return s - Math.floor(s); };

  function tickSim() {
    if (stop > 0) { stop--; return; }
    const inp = mode === 'play' ? { l: !!key.l, r: !!key.r, u: !!key.u, d: !!key.d, jump: !!key.jump, throw: !!key.throw } : Sim.bot(G);
    if (mode === 'play') { const p = pad(); for (const k in p) inp[k] = true; } else pad();
    if (G.phase === 'win') { winT += Sim.DT; for (const k in inp) inp[k] = false; if (winT > 9 && mode === 'title') title(); }
    Sim.step(G, inp); events(); if (!seenCrypt && G.p.x > 69) { seenCrypt = true; if (mode === 'play') say(T('crypt'), 4); }
  }

  // ---- one picture
  function draw(dt) {
    vt += dt; const p = G.p, s = G.s, b = G.boss, L = meshLists(), N = meshLists(), add = (m, d) => L[m].push(...d), addN = (m, d) => N[m].push(...d);
    const lights = [], lit = (x, y, z, r, c, k = 1) => lights.push({ x, y, z, r, c: V.mul(c, k) }), fl = i => .85 + .15 * Math.sin(vt * 11 + i * 3) * Math.sin(vt * 17.3 + i);
    // hero
    const want = p.f > 0 ? -.35 : -Math.PI + .35; yaw += (want - yaw) * Math.min(1, dt * 16);
    if (!p.dead) {
      const list = [], rig = new Rig((m, d) => list.push([m, d]), [p.x, p.y, 0], Q.axis(0, 1, 0, yaw));
      const o = { speed: Math.min(1, Math.abs(p.vx) / 6), phase: p.run * 2.75, ground: p.ground, vy: p.vy, thr: p.thr, armour: p.armour, t: vt, grope: s.st === 'nib' };
      const neck = drawHero(rig, o); heroParts = list;
      const blink = p.inv > 0 && p.build <= 0 && Math.floor(vt * 14) % 2 && !p.armour;
      list.forEach(([m, d], i) => { if (p.build > 0) { const e = Math.min(1, Math.max(0, (1 - p.build / .8) * 1.7 - i / list.length * .7)), k = 1 - e * e * (3 - 2 * e); d = d.slice(); d[0] += (hash(i) - .5) * 4 * k; d[1] += (.1 - (d[1] - p.y)) * k; d[2] += (hash(i + 50) - .5) * 1.5 * k; } if (!blink) add(m, d); });
      if (s.st === 'home') { const w = rig.at([neck[0], neck[1] + .22, 0]); drawSkull(new Rig(addN, w, Q.mul(Q.axis(0, 1, 0, yaw), Q.axis(0, 0, 1, Math.sin(vt * 1.7) * .04 - o.speed * .06))), 7, p.ground ? 0 : .6); }
      // scarf
      const nk = rig.at([neck[0] - .05, neck[1] - .02, 0]); rig.k = add; rig.part(TOR, [neck[0], neck[1] - .02, 0], [.26, .42, .28], [.55, .05, .05], 8, null, .2);
      if (!scarf.length || Math.abs(scarf[0][0] - nk[0]) > 3) scarf = Array.from({ length: 8 }, (_, i) => [nk[0] - p.f * i * .14, nk[1], nk[2]]);
      scarf[0] = nk; for (let i = 1; i < 8; i++) { const a = scarf[i - 1], q = scarf[i]; q[0] += (-.9 * (rain > .2 ? 2 : .8) - p.f * .2) * dt; q[1] += (-1.5 + Math.sin(vt * 9 + i * .9) * 1.5) * dt; q[2] += Math.cos(vt * 6 + i) * .25 * dt; const d = V.sub(q, a), l = V.len(d) || 1; scarf[i] = V.add(a, V.mul(d, Math.min(l, .15) / l)); const t = V.mul(d, 1 / l); add(BOX, [(a[0] + scarf[i][0]) / 2, (a[1] + scarf[i][1]) / 2, (a[2] + scarf[i][2]) / 2, 8, ...Q.fromY(t), .05, .18, .2 - i * .012, .02, .6, .05, .05, .02]); }
      lit(p.x, p.y + .95, .6, 3.2, [.25, .75, 1], s.st === 'home' ? .35 : 1);
    }
    // loose head and Nib
    const n = G.nib; if (n.st === 'run' || n.st === 'flee') { nyaw += ((n.d > 0 ? -.45 : -Math.PI + .45) - nyaw) * Math.min(1, dt * 14); drawNib(new Rig(add, [n.x, n.y, 0], Q.axis(0, 1, 0, nyaw)), { ph: vt * (Math.abs(n.vx) > .5 ? 17 : 6), sp: Math.abs(n.vx) > .5 ? 1 : .1, carry: s.st === 'nib' }); }
    if (G.phase === 'win') { drawNib(new Rig(add, [155.2, 16, -.4], Q.axis(0, 1, 0, -.6)), { ph: vt * 7, sp: .1, carry: true }); drawHen(new Rig(add, [155.2, 17.35, -.4], Q.axis(0, 1, 0, -.6)), vt * .4); }
    if (s.st !== 'home' && !(p.dead && s.st === 'none')) { const nb = s.st === 'nib'; drawSkull(new Rig(addN, [s.x, s.y + (nb ? Math.abs(Math.sin(vt * 17)) * .06 : 0), 0], Q.mul(Q.axis(0, 0, 1, nb ? Math.sin(vt * 12) * .15 : s.a), Q.axis(0, 1, 0, nb ? nyaw : (skD[0] > 0 ? -.35 : -Math.PI + .35)))), 7, .7); if (!nb && Math.random() < .7) puff(s.x, s.y, 1, { c: FIRE, s: .05, v: .8, l: .5 }); }
    else if (p.dead) drawSkull(new Rig(addN, [s.x, Math.max(Sim.floorAt(G, s.x, s.y) + .25, s.y - (2.4 - p.dead) * 3), .2], Q.axis(0, 0, 1, (2.4 - p.dead) * 2)), 4, .5);
    if (!G.hasHen) drawHen(new Rig(add, [104, -4.2 + Math.sin(vt * 2) * .06, -.9], Q.axis(0, 1, 0, vt)), 0); if (G.hen) drawHen(new Rig(add, [G.hen.x, G.hen.y, 0], Q.axis(0, 1, 0, G.hen.vx < 0 ? Math.PI : 0)), vt);
    // enemies
    for (const e of G.en) { if (!e.live || Math.abs(e.x - p.x) > 19) continue; const r = new Rig(add, [e.x, e.y, 0], Q.axis(0, 1, 0, e.d > 0 ? -.5 : -Math.PI + .5));
      if (e.k === 'candle') { drawCandle(r, e.t); lit(e.x, e.y + 1.35, .5, 6, [2.6, 1.05, .28], fl(e.hx)); if (Math.random() < .12) puff(e.x, e.y + 1.4, 1, { c: FIRE, s: .035, v: .5, vy: 1.4, l: .8 }); } else if (e.k === 'beetle') drawBeetle(r, e.t); else if (e.k === 'bat') { drawBat(r, e.t); lit(e.x, e.y + .3, .5, 2.5, [.9, .2, .08]); } else { const j = e.st === 1 && e.t < .45 ? Math.sin(vt * 70) * .05 : 0; add(CYL, [e.x + j, e.y + .55, 0, 1, 1, 0, 0, 0, 1.15, 1.7, 1.15, 0, .36, .37, .43, 0]); add(BOX, [e.x + j, e.y + 1.35, 0, 1, 0, 0, 0, 1, 1.5, .6, 1.5, .15, .33, .34, .4, 0]); } }
    // boss
    if (b.st !== 'wait' && b.st !== 'dead') { drawWarden(new Rig(add, [b.x, b.y, 0], Q.axis(0, 1, 0, bossYaw())), b, vt); lit(b.x + b.d * 1.5, b.y + 4.3, 1.8, 9, [2.2, .75, .2], .4 + (1 - b.hp / Sim.HP) * .8); }
    for (const w of G.waves) { for (let i = 0; i < 5; i++) add(CYL, [w.x - w.d * i * .2, 16 + .33 - i * .04, (i % 3 - 1) * .4, 5, ...Q.axis(0, 0, 1, -w.d * .5), .3, .85 - i * .1, .3, 0, 1, .45, .12, 4 - i * .6]); if (Math.random() < .8) puff(w.x, 16.1, 2, { c: FIRE, s: .06, v: 2, vy: 2, g: 6 }); lit(w.x, 16.5, .8, 4, [2.4, .9, .2]); }
    for (const w of G.shards) { add(BOX, [w.x, w.y + .5, 0, 4, ...Q.axis(.3, .2, .93, w.t * 5), .3, 1, .3, .05, .7, .4, .15, .6]); const k = Math.min(1, w.t * 2); add(CYL, [w.x, 16.02, 0, 5, 0, 0, 0, 1, 1.1, .02, .7, 1, 1, .3, .08, k * (1.2 + Math.sin(vt * 20) * .5)]); }
    // door, lift, lanterns
    const D = G.door, Y = D.y0; if (Y < 1.3) for (let i = 0; i < 5; i++) add(CYL, [150.4, Y + 3.2, -1.6 + i * .6, 4, 0, 0, 0, 1, .16, 6.5, .16, 1, .25, .25, .3, 0]);
    const l = G.lift; for (let i = 0; i < 8; i++) add(BOX, [153.25 + i * .5, l.y1 - .12, -1.2, 6, 0, 0, 0, 1, .47, .24, 4.2, .04, .26, .18, .13, 0]); for (const x of [153.3, 156.7]) { add(CYL, [x, l.y1 + 10, -2.6, 6, 0, 0, 0, 1, .09, 20, .09, 1, .4, .33, .22, 0]); add(BOX, [x, l.y1 + .5, -2.6, 6, 0, 0, 0, 1, .2, 1.1, .2, .04, .25, .18, .13, 0]); }
    Sim.CHECK.forEach(([x, y], i) => { if (i === 3 || i === 0 || Math.abs(x - p.x) > 24) return; const on = G.check >= i, z = -1.3; add(CYL, [x, y + .9, z, 4, 0, 0, 0, 1, .14, 1.8, .14, .8, .2, .2, .24, 0]); add(CYL, [x, y + 1.95, z, 4, 1, 0, 0, 0, .4, .5, .4, .2, .25, .22, .24, 0]); add(CYL, [x, y + .1, z, 4, 0, 0, 0, 1, .7, .2, .7, .6, .2, .2, .24, 0]); if (on) { add(SPH, [x, y + 2.42, z, 5, 0, 0, 0, 1, .3, .6 + Math.sin(vt * 13) * .08, .3, 0, 1, .5, .12, 6]); lit(x, y + 2.6, z + .7, 8, [3.4, 1.4, .4], fl(i)); if (Math.random() < .2) puff(x, y + 2.6, 1, { c: FIRE, s: .035, v: .6, vy: 1.6, l: 1, z }); } });
    for (const q of world.shrooms) if (Math.abs(q[0] - p.x) < 16) lit(...q, 3.4, [.1, .75, .85], .8);
    // loose pieces
    for (const d of debris) { d.l -= dt; d.v[1] -= 24 * dt; const o = d.d; for (let i = 0; i < 3; i++) o[i] += d.v[i] * dt; const f = Sim.floorAt(G, o[0], o[1] + .4) + .07; if (o[1] < f && o[2] < 1.1) { o[1] = f; d.v[1] *= -.42; d.v[0] *= .7; d.v[2] *= .7; d.s *= .6; } const q = Q.mul(Q.axis(...d.w, d.s * dt), o.slice(4, 8)), ln = Math.hypot(...q); for (let i = 0; i < 4; i++) o[4 + i] = q[i] / ln; if (d.l > 0) add(d.m, o); } debris = debris.filter(d => d.l > 0 && d.d[1] > -12);
    const PL = []; for (const q of parts) { q.l -= dt; q.vy -= q.g * dt; q.vx *= 1 - 1.4 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.s += q.gr * dt; const k = Math.max(0, q.l / q.L); PL.push(q.x, q.y, q.z, q.s, q.c[0] * k, q.c[1] * k, q.c[2] * k, q.a * k); } parts = parts.filter(q => q.l > 0);
    // light, weather, camera
    const moving = s.st === 'fly' || s.st === 'back', wd = V.norm(moving ? [s.vx, s.vy * .5, 0] : s.st === 'nib' ? [n.d, -.1, 0] : [p.f, G.boss.st !== 'wait' ? .18 : -.12, 0]); skD = V.norm(V.add(skD, V.mul(V.sub(wd, skD), Math.min(1, dt * 9))));
    skP = [s.x + (s.st === 'home' ? p.f * .25 : 0), s.y + .05, 1.25];
    const tr = p.x > 148 || p.x < 60 ? (p.x > 148 ? 1 : .55) : 0; rain += ((G.phase === 'win' ? 0 : tr) - rain) * Math.min(1, dt * .8); if (G.phase === 'win') dawn += (1 - dawn) * dt * .35;
    bolt -= dt; if (bolt < 0 && rain > .3) { flash = p.x > 148 ? 1 : .5; bolt = rnd(6, 13); thunder = rnd(.4, 1.3); } flash = Math.max(0, flash - dt * 1.9); if (thunder > 0) { thunder -= dt; if (thunder <= 0) snd.play('thunder'); }
    if (ring[3] > 0) { ring[2] += dt * 15; ring[3] = Math.max(0, ring[3] - dt * 1.1); }
    const bf = b.st !== 'wait', chase = n.st === 'run'; let tx = p.x + p.f * 1.3, ty = p.y + 2, tz = 8.2;
    if (moving) tx += Math.max(-3, Math.min(3, (s.x - p.x) * .35)); if (chase) { tx = p.x + Math.min(5, (n.x - p.x) * .5); tz = 9; } if (G.lift.go && G.lift.y1 < 16) { tz = 14; ty += 1; } if (bf) { tx = (p.x * 1.2 + b.x) / 2.2; ty = 19.3; tz = 11.5; } if (G.phase === 'win') { tx = p.x + 1; ty = 19; tz = 10; } if (mode === 'title' && G.t < 4) tz = 6.6;
    const asp = innerWidth / innerHeight; if (asp < 1.2) tz *= Math.min(1.5, 1.2 / asp); if (!cam) { cam = [tx, ty]; zoom = tz; } cam[0] += (tx - cam[0]) * Math.min(1, dt * 4.2); cam[1] += (ty - cam[1]) * Math.min(1, dt * 4); zoom += (tz - zoom) * Math.min(1, dt * 1.8); shake = Math.max(0, shake - dt * 1.7);
    const sx = Math.sin(vt * 71) * shake * .16, sy = Math.sin(vt * 83 + 1) * shake * .16, fov = .56, dist = zoom / (2 * Math.tan(fov / 2)); dark = Math.max(0, dark - dt * 1.2);
    lights.sort((a, c) => Math.abs(a.x - cam[0]) + a.r * -.2 - Math.abs(c.x - cam[0]) + c.r * .2); const lp = new Float32Array(NL * 4), lc = new Float32Array(NL * 3); lights.slice(0, NL).forEach((q, i) => { lp.set([q.x, q.y, q.z, q.r], i * 4); lc.set(q.c, i * 3); });
    const cast = L.map(a => a.length / 16); N.forEach((a, i) => { for (const v of a) L[i].push(v); });
    const sk = p.dead ? Math.max(.15, p.dead / 2.4) : p.build > 0 ? 1 - p.build / .9 : 1, st = (s.st === 'home' ? 1 : 1.35) * sk * (.96 + .04 * Math.sin(vt * 23));
    R.frame({ eye: [cam[0] + sx, cam[1] + 1.1 + sy, dist], at: [cam[0] + sx * .6, cam[1] + sy, 0], fov, lists: L, cast, parts: PL, t: vt, sk: skP, skC: [6.6 * st, 3.5 * st, 1.25 * st], skD, moon: V.mul([.62, .85, 1.45], 1.5 * (1 - dawn * .3)), lp, lc, flash: flash * flash, dawn, rain, ring, dark });
    if (sayT > 0 && (sayT -= dt) <= 0) say(''); $('stats').classList.toggle('on', G.phase === 'win' && winT > 1.5); $('bar').classList.toggle('on', bf && b.st !== 'dead'); $('hp').style.transform = `scaleX(${Math.max(0, b.hp / Sim.HP)})`; document.body.dataset.mode = mode;
    snd.away = s.st !== 'home' && !p.dead; snd.boss = bf && b.st !== 'dead' && b.st !== 'dying'; snd.rain = rain;
  }
  const meshLists = () => [[], [], [], [], []];
  function fit() { const d = Math.min(devicePixelRatio || 1, 2), w = innerWidth * d, k = Math.min(1, tier.px / w) * scale; R.resize(Math.max(320, Math.round(w * k)), Math.max(200, Math.round(innerHeight * d * k))); }
  label();
  if (CAP) { mode = qs.has('title') ? 'title' : 'bot'; window.K = { say(s, big) { say(s, 9, big); }, get G() { return G; }, run(n, inp) { for (let i = 0; i < n; i++) { if (inp) { Sim.step(G, inp); events(); } else tickSim(); } }, show(n = 1, dt = 1 / 60) { fit(); for (let i = 0; i < n; i++) { draw(dt); R.gl.finish(); } }, light() { dark = 0; }, reset() { G = Sim.create(7); wipe(); } }; return; }
  window.KOPFLOS = { get state() { return G; }, get mode() { return mode; }, get scale() { return scale; } }; // read-only view for tests
  let last = 0, acc = 0, slowN = 0, frames = 0, sum = 0;
  function loop(now) {
    requestAnimationFrame(loop); const raw = (now - last) / 1000; last = now; const dt = Math.min(.05, raw); if (document.hidden) return;
    acc += dt * slow; while (acc >= Sim.DT) { acc -= Sim.DT; tickSim(); } fit(); draw(dt); snd.tick();
    if (raw < .25) { frames++; sum += raw; } if (frames === 50) { const a = sum / 50; frames = sum = 0; if (a > .0215 && ++slowN > 1) { slowN = 0; if (scale > .45) scale *= .82; else if (tier.steps > 10) tier.steps -= 6; } else if (a < .0215) slowN = 0; }
  }
  requestAnimationFrame(t => { last = t; loop(t); });
})();
