// The rules of the game. No DOM, no clock, no Math.random: the same inputs always give the same run.
const Sim = (() => {
  const DT = 1 / 60, GRAV = 38, RUN = 6.2, JUMP = 13.6, HP = 26;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), sgn = v => (v < 0 ? -1 : 1);

  // Solids are [x0, x1, y0, y1, kind]. y1 is the walkable top.
  // earth, stone, tomb: full blocks. ledge: one-way. ceil: roof. void: invisible wall.
  const SOLIDS = [
    [-10, -7, -5, 14, 'void'],
    [-10, 16, -5, 0, 'earth'], [18.6, 30, -5, 0, 'earth'], [24, 27, 0, 1, 'tomb'],
    [33, 44, -5, .8, 'earth'], [36.5, 40.5, 3, 3.3, 'ledge'], [46.8, 60, -5, 0, 'earth'],
    [60, 62, -8.5, -1, 'stone'], [62, 64, -8.5, -2, 'stone'], [64, 66, -8.5, -3, 'stone'], [66, 68, -8.5, -4, 'stone'],
    [68, 75, -8.5, -5, 'stone'], [77.2, 86, -8.5, -5, 'stone'], [80, 82, -5, -3.9, 'tomb'],
    [89, 98, -8.5, -5, 'stone'], [93.5, 95.5, -5, -4, 'tomb'], [98, 116, -8.5, -5, 'stone'],
    [118.4, 126, -8.5, -5, 'stone'], [121.5, 123.5, -5, -4, 'tomb'], [128.7, 139, -8.5, -5, 'stone'],
    [133.5, 135.5, -5, -3.9, 'tomb'], [141.4, 153, -8.5, -5, 'stone'], [153, 157, -8.5, -6, 'stone'],
    [62.5, 76, 1.5, 4, 'ceil'], [78.5, 91, 1.5, 4, 'ceil'], [93.5, 121, 1.5, 4, 'ceil'], [123.5, 153, 1.5, 4, 'ceil'],
    [150, 153, 4, 40, 'void'], [157, 178, -8.5, 16, 'tower'], [177, 180, 16, 40, 'void'],
  ];
  const SPIKES = [[75, 77.2, -7.6], [86, 89, -7.6], [116, 118.4, -7.6], [126, 128.7, -7.6], [139, 141.4, -7.6]];
  const CHECK = [[0, 0], [56.5, 0], [99, -5], [110, -5], [156, 16]];
  const SPAWN = [
    ['candle', 11, 0], ['candle', 22.6, 0], ['bat', 29, 4], ['candle', 38.5, .8], ['candle', 40, 3.3], ['bat', 47, 4], ['candle', 53, 0],
    ['beetle', 72, -5], ['rock', 84, 1.2], ['beetle', 85, -5], ['bat', 91, -1.5], ['beetle', 97, -5], ['rock', 96.7, 1.2],
    ['beetle', 131.5, -5], ['rock', 137, 1.2],
  ];

  function create(seed = 7) {
    let r = seed >>> 0;
    const G = {
      t: 0, deaths: 0, check: 0, ev: [], phase: 'play', armourLost: 0,
      rnd() { r = (r + 0x6D2B79F5) | 0; let z = Math.imul(r ^ r >>> 15, 1 | r); z = z + Math.imul(z ^ z >>> 7, 61 | z) ^ z; return ((z ^ z >>> 14) >>> 0) / 4294967296; },
    };
    G.solids = SOLIDS.map(([x0, x1, y0, y1, kind]) => ({ x0, x1, y0, y1, kind }));
    G.door = { x0: 150, x1: 150.8, y0: -5, y1: 1.5, kind: 'door', open: 0 };
    G.lift = { x0: 153, x1: 157, y0: -5.5, y1: -5, kind: 'lift', go: false };
    G.solids.push(G.door, G.lift);
    reset(G);
    return G;
  }

  function reset(G) {
    const [x, y] = CHECK[G.check];
    G.p = { x, y, vx: 0, vy: 0, w: .3, h: 1.5, f: 1, ground: true, coyote: 0, buf: 0, armour: 1, inv: 1.2, dead: 0, build: .8, freeze: 0, run: 0, thr: 0, jHeld: false, tHeld: false };
    G.s = { st: 'home', x, y: y + 1.3, vx: 0, vy: 0, a: 0, idle: 0, r: .28 };
    G.en = SPAWN.filter(e => e[1] > x + 3).map(([k, ex, ey], i) => ({ k, x: ex, y: ey, hx: ex, hy: ey, vx: 0, vy: 0, d: -1, t: i * .7, st: 0, w: k === 'rock' ? .6 : .42, h: k === 'rock' ? 1 : k === 'beetle' ? .7 : k === 'bat' ? .6 : 1.2, live: true }));
    G.waves = []; G.shards = []; G.hen = null;
    G.hasHen = G.check >= 3;
    G.nib = { st: G.check >= 4 ? 'gone' : 'wait', x: 0, y: 0, vx: 0, vy: 0, w: .3, h: 1.2, d: 1, n: 0, t: 0, ground: true };
    if (G.check === 3) startNib(G, true);
    G.boss = { st: 'wait', x: 171, y: 16, hp: HP, t: 0, d: -1, hit: 0, next: 0, arm: 0 };
    if (G.check < 4) { G.lift.y1 = -5; G.lift.go = false; } else { G.lift.y1 = 16; G.lift.go = true; }
    G.lift.y0 = G.lift.y1 - .5;
    if (G.check < 4) { G.door.open = 0; G.door.y0 = -5; }
  }

  const hitBox = (a, x0, x1, y0, y1) => a.x + a.w > x0 && a.x - a.w < x1 && a.y + a.h > y0 && a.y < y1;
  // Moves a body (feet at y) and stops it at solids. Returns what it touched.
  function move(G, b, dt) {
    let wall = 0; const oy = b.y;
    b.x += b.vx * dt;
    for (const s of G.solids) if (s.kind !== 'ledge' && hitBox(b, s.x0, s.x1, s.y0, s.y1 - .02)) {
      b.x = b.vx > 0 ? s.x0 - b.w - .001 : s.x1 + b.w + .001; wall = sgn(b.vx);
    }
    b.y += b.vy * dt; b.ground = false; b.on = null;
    for (const s of G.solids) {
      if (!hitBox(b, s.x0, s.x1, s.y0, s.y1)) continue;
      if (s.kind === 'ledge' && !(b.vy <= 0 && oy >= s.y1 - .02)) continue;
      if (b.vy <= 0 && oy >= s.y1 - .6) { b.y = s.y1; b.ground = true; b.on = s; } else if (b.vy > 0) b.y = s.y0 - b.h - .001;
      b.vy = 0;
    }
    return wall;
  }
  const floorAt = (G, x, y) => { let f = -99; for (const s of G.solids) if (x > s.x0 && x < s.x1 && s.y1 <= y + .3 && s.y1 > f && s.kind !== 'void') f = s.y1; return f; };
  const emit = (G, type, x, y, o) => G.ev.push({ type, x, y, ...o });

  function hurt(G, dir) {
    const p = G.p;
    if (p.inv > 0 || p.dead || G.phase !== 'play') return;
    if (p.armour) { p.armour = 0; p.inv = 1.8; p.vx = dir * 6; p.vy = 7; p.freeze = .22; G.armourLost++; emit(G, 'armour', p.x, p.y, { dir }); } else die(G, 'hit', dir);
  }
  function die(G, why, dir = 1) { const p = G.p; if (p.dead) return; p.dead = 2.4; G.deaths++; emit(G, 'die', p.x, p.y, { why, dir }); }

  function startNib(G, again) {
    const n = G.nib, p = G.p; G.s.st = 'nib'; G.hen = null;
    n.st = 'run'; n.x = p.x + (again ? 5 : 2.6); n.y = again ? p.y : -1; n.vy = 0; n.t = 0; n.n = 0; n.inv = 1;
    if (!again) { p.freeze = 1.3; p.vx = 0; G.check = 3; emit(G, 'steal', n.x, n.y); }
  }

  function skullHits(G, dead) {
    const s = G.s, b = G.boss;
    for (const e of G.en) if (e.live && e.k !== 'rock' && Math.abs(e.x - s.x) < e.w + s.r + .1 && s.y > e.y - .35 && s.y < e.y + e.h + .35) {
      e.live = false; emit(G, 'kill', e.x, e.y + e.h * .6, { k: e.k, dir: sgn(s.vx) });
      if (s.st === 'fly') { s.vx *= -.35; s.vy = Math.max(s.vy, 5); }
    }
    if (b.st !== 'wait' && b.st !== 'intro' && b.st !== 'dying' && b.st !== 'dead' && b.hit <= 0) {
      const head = Math.hypot(s.x - b.x, s.y - b.y - 4.5) < 1.35, body = Math.abs(s.x - b.x) < 1.25 && s.y < b.y + 4 && s.y > b.y;
      if (head || body) {
        b.hp -= head ? 2 : 1; b.hit = .4; emit(G, head ? 'dong' : 'clank', s.x, s.y, { hp: b.hp });
        if (s.st === 'fly') { s.vx *= -.5; s.vy = 6; }
        if (b.hp <= 0) { b.st = 'dying'; b.t = 0; b.did = false; G.waves = []; G.shards = []; G.en = []; emit(G, 'bossdie', b.x, b.y + 4); }
      }
    }
  }

  function skull(G, inp, press) {
    const p = G.p, s = G.s; s.idle += DT;
    if (s.st === 'home') {
      s.x = p.x + p.f * .05; s.y = p.y + 1.3; s.a = 0;
      if (press && !p.freeze) {
        s.st = 'fly'; s.idle = 0; p.thr = .28;
        const up = inp.u, dn = inp.d && !inp.u;
        s.vx = p.f * (up ? 7.5 : dn ? 11 : 13.5) + p.vx * .35; s.vy = up ? 14.5 : dn ? -2 : 4.2;
        if (dn) s.y = p.y + .5;
        emit(G, 'throw', s.x, s.y);
      }
    } else if (s.st === 'fly') {
      const ox = s.vx, oy = s.vy, b = { x: s.x, y: s.y - s.r, vx: s.vx, vy: s.vy - 26 * DT, w: s.r, h: s.r * 2 };
      const vy = b.vy, wall = move(G, b, DT);
      s.x = b.x; s.y = b.y + s.r; s.vx = b.vx; s.vy = b.vy;
      if (wall) { s.vx = -ox * .5; emit(G, 'knock', s.x, s.y, { v: Math.abs(ox) }); }
      if (b.vy === 0 && Math.abs(vy) > 3) { s.vy = -vy * .42; emit(G, 'knock', s.x, s.y, { v: Math.abs(vy) }); }
      if (b.ground) s.vx *= 1 - .9 * DT;
      s.a -= s.vx * DT / s.r;
      if (Math.hypot(s.vx, s.vy) > 2) skullHits(G);
      if (press || s.idle > 3 || s.y < p.y - 9 || (Math.abs(s.vx) < .6 && s.idle > 1)) { s.st = 'back'; s.hold = s.idle; s.idle = 0; emit(G, 'recall', s.x, s.y); }
      else if (s.idle > .35 && Math.hypot(s.x - p.x, s.y - p.y - .8) < .8) home(G);
    } else if (s.st === 'back') {
      const dx = p.x - s.x, dy = p.y + 1.3 - s.y, d = Math.hypot(dx, dy) || 1, v = Math.min(24, 8 + s.idle * 50);
      s.vx = dx / d * v; s.vy = dy / d * v; s.x += s.vx * DT; s.y += s.vy * DT; s.a += .35 * -sgn(dx);
      skullHits(G); if (d < .5) home(G);
    } else if (s.st === 'nib') { const n = G.nib; s.x = n.x; s.y = n.y + 1.55; s.a = 0; if (press && G.hasHen && !G.hen && !p.freeze) { p.thr = .28; G.hen = { x: p.x, y: p.y + 1, vx: p.f * 9 + p.vx * .5, vy: 6, w: .2, h: .3, t: 0 }; emit(G, 'hen', p.x, p.y + 1); } }
  }
  function home(G) { G.s.st = 'home'; G.s.vx = G.s.vy = 0; emit(G, 'home', G.p.x, G.p.y + 1.3); }

  function ahead(G, b, dir, reach = .75) { // does a runner need to jump here?
    if (floorAt(G, b.x + dir * reach, b.y) < b.y - 1.2) return true;
    return G.solids.some(s => s.kind !== 'ledge' && s.kind !== 'void' && b.x + dir * .95 > s.x0 && b.x + dir * .95 < s.x1 && s.y1 > b.y + .2 && s.y1 < b.y + 2.1 && s.y0 < b.y + 1);
  }

  function nib(G) {
    const n = G.nib, p = G.p; n.t += DT; if (n.inv > 0) n.inv -= DT;
    if (n.st === 'wait') { if (p.x > 108 && p.ground && !p.dead) startNib(G); return; }
    if (n.st === 'gone') return;
    const h = G.hen; let v = 0, dx = n.x - p.x;
    if (n.st === 'flee') { v = 8; n.d = 1; if (n.x > 149) { n.st = 'gone'; return; } } else if (p.freeze > .3) v = 0;
    else if (h && h.t > .35 && Math.abs(h.x - n.x) < 11 && n.inv <= 0) {
      n.d = sgn(h.x - n.x); v = Math.abs(h.x - n.x) > .4 ? 6.4 : 0;
      if (!v) { h.held = (h.held || 0) + DT; if (h.held > 1.5) { G.hen = null; n.inv = .8; emit(G, 'squeak', n.x, n.y + 1); } }
    } else { n.d = 1; v = n.inv > 0 ? 9 : dx < 5.5 ? 6.9 : dx < 8 ? 5 : 0; if (!v) n.d = -1; }
    if (n.x > 147.5 && n.st === 'run' && n.d > 0) v = 0;
    n.vx = n.d * v; n.vy -= GRAV * DT;
    if (n.ground && v && ahead(G, n, n.d)) n.vy = 13.2;
    if (!v && n.ground && n.t % .5 < DT) n.vy = 4;
    move(G, n, DT); if (n.y < -7.2) { n.y = -4.5; n.x += 1.5 * n.d; n.vy = 8; }
    if (n.st === 'run' && !p.dead && !p.freeze && n.inv <= 0 && Math.abs(dx) < .95 && Math.abs(n.y - p.y) < 1.4) {
      n.n++; G.hen = null; const last = n.n >= 3 || n.x > 146.5;
      emit(G, 'catch', n.x, n.y + 1, { n: n.n, last });
      if (last) { n.st = 'flee'; G.s.st = 'back'; G.s.idle = 0; G.door.open = 1; } else { n.inv = 1.1; n.vy = 9; }
    }
  }

  function enemies(G) {
    const p = G.p, near = e => Math.abs(e.x - p.x) < 15;
    for (const e of G.en) {
      if (!e.live || !near(e)) continue; e.t += DT;
      if (e.k === 'candle' || e.k === 'beetle') {
        const v = e.k === 'candle' ? 1.1 : 2.3, r = e.k === 'candle' ? 2.2 : 3;
        if (Math.abs(e.x - e.hx) > r) e.d = sgn(e.hx - e.x);
        if (floorAt(G, e.x + e.d * .7, e.y) < e.y - .3) e.d *= -1;
        e.vx = e.d * v; e.vy -= GRAV * DT; if (move(G, e, DT)) e.d *= -1;
      } else if (e.k === 'bat') {
        if (!e.st && Math.abs(e.x - p.x) < 7.5) { e.st = 1; e.t = 0; emit(G, 'screech', e.x, e.y); }
        if (e.st) { e.d = e.t < .5 ? sgn(p.x - e.x) : e.d; const k = clamp((e.t - .4) * 2, 0, 1); e.x += e.d * 4.2 * k * DT; const ty = p.y + 1.1 + Math.sin(e.t * 3.2) * 1.5; e.y += clamp(ty - e.y, -3.2, 3.2) * DT * k * 1.6; if (e.t > 6) e.live = false; }
      } else if (e.k === 'rock') {
        if (!e.st && p.x > e.x - 2 && p.x < e.x + .8) { e.st = 1; e.t = 0; emit(G, 'crumble', e.x, e.y); }
        if (e.st === 1 && e.t > .45) { e.vy -= 30 * DT; e.y += e.vy * DT; const f = floorAt(G, e.x, e.y); if (e.y <= f) { e.y = f; e.st = 2; emit(G, 'crash', e.x, e.y); } }
      }
      if (hitBox(p, e.x - e.w, e.x + e.w, e.y + .08, e.y + e.h * .85) && !(e.k === 'rock' && e.st !== 1)) hurt(G, sgn(p.x - e.x));
    }
  }

  function boss(G) {
    const b = G.boss, p = G.p, rage = b.hp <= HP / 2, sp = rage ? 1.3 : 1; b.t += DT; b.hit -= DT;
    const to = st => { b.st = st; b.t = 0; b.did = false; };
    if (b.st === 'wait') { if (G.check === 4 && p.x > 158.5 && !p.dead) { to('intro'); b.y = 32; emit(G, 'bossin', b.x, 20); } return; }
    if (b.st === 'intro') { b.y = Math.max(16, 32 - 26 * b.t * b.t); if (b.y === 16 && !b.did) { b.did = true; emit(G, 'slam', b.x, 16); emit(G, 'toll', b.x, 20); } if (b.t > 2) to('idle'); return; }
    if (b.st === 'dying') { if (b.t > 3 && !b.did) { b.did = true; G.phase = 'win'; b.st = 'dead'; emit(G, 'win', b.x, 18); } return; }
    if (b.st === 'dead') return;
    if (Math.abs(p.x - b.x) < 1.3 && p.y < b.y + 3.6) hurt(G, sgn(p.x - b.x));
    if (b.st === 'idle') {
      b.d = sgn(p.x - b.x); const far = Math.abs(p.x - b.x) > 5;
      b.x = clamp(b.x + b.d * (far ? 1.7 : -.4) * sp * DT, 159, 174);
      if (b.t > 1.5 / sp) { to(['slam', 'ring', 'slam', rage ? 'bats' : 'ring'][b.next++ % 4]); emit(G, 'tell', b.x, b.y + 4, { k: b.st }); }
    } else if (b.st === 'slam') {
      if (b.t > .85 / sp && !b.did) { b.did = true; emit(G, 'slam', b.x + b.d * 1.8, 16); for (const d of [-1, 1]) G.waves.push({ x: b.x + d * 1.4, d, v: 7.5 * sp, t: 0 }); }
      if (b.t > 1.7 / sp) to('idle');
    } else if (b.st === 'ring') {
      if (b.t > .9 && !b.did) {
        b.did = true; emit(G, 'toll', b.x, b.y + 4.5); if (!p.dead) { p.vx += sgn(p.x - b.x) * 9; }
        if (G.s.st === 'fly') { G.s.vx += sgn(G.s.x - b.x) * 9; G.s.vy += 4; }
        const n = rage ? 4 : 3; for (let i = 0; i < n; i++) G.shards.push({ x: clamp(p.x + (i - (n - 1) / 2) * 2.9 + (G.rnd() - .5), 153.6, 176.4), y: 30 + i * 2.5, t: 0 });
      }
      if (b.t > 2.1 / sp) to('idle');
    } else if (b.st === 'bats') {
      if (b.t > .6 && !b.did) { b.did = true; emit(G, 'toll', b.x, b.y + 4.5); for (const d of [-1, 1]) G.en.push({ k: 'bat', x: clamp(b.x + d * 4, 154, 176), y: 21, hx: 0, hy: 0, d, t: 0, st: 1, w: .42, h: .6, live: true, vy: 0, vx: 0 }); }
      if (b.t > 1.5) to('idle');
    }
    for (const w of G.waves) { w.t += DT; w.x += w.d * w.v * DT; if (Math.abs(p.x - w.x) < .55 && p.y < 16.65) hurt(G, w.d); }
    G.waves = G.waves.filter(w => w.x > 153 && w.x < 177);
    for (const s of G.shards) { s.t += DT; s.y -= 13 * DT; if (Math.abs(p.x - s.x) < .55 && s.y < p.y + 1.5 && s.y > p.y - .4) hurt(G, sgn(p.x - s.x)); if (s.y <= 16) emit(G, 'shard', s.x, 16); }
    G.shards = G.shards.filter(s => s.y > 16);
  }

  function step(G, inp) {
    G.ev.length = 0; G.t += DT; const p = G.p;
    const press = inp.throw && !p.tHeld; p.tHeld = inp.throw;
    if (p.dead) { p.dead -= DT; if (p.dead <= 0) { reset(G); emit(G, 'respawn', G.p.x, G.p.y); } }
    else {
      if (p.build > 0) p.build -= DT;
      if (p.freeze > 0) p.freeze = Math.max(0, p.freeze - DT);
      p.inv -= DT; p.thr -= DT;
      const lock = p.freeze > 0 || p.build > 0, want = lock ? 0 : (inp.r ? 1 : 0) - (inp.l ? 1 : 0);
      if (want) p.f = want;
      p.vx += clamp(want * RUN - p.vx, -(p.ground ? 60 : 34) * DT, (p.ground ? 60 : 34) * DT);
      p.coyote = p.ground ? .09 : p.coyote - DT;
      p.buf = inp.jump && !p.jHeld ? .12 : p.buf - DT; p.jHeld = inp.jump;
      if (p.buf > 0 && p.coyote > 0 && !lock) { p.vy = JUMP; p.buf = p.coyote = 0; p.ground = false; emit(G, 'jump', p.x, p.y); }
      if (!inp.jump && p.vy > 5 && !lock) p.vy = 5;
      p.vy = Math.max(-20, p.vy - GRAV * DT);
      const air = !p.ground, fall = p.vy; move(G, p, DT);
      if (p.ground && air && fall < -5) emit(G, 'land', p.x, p.y, { v: -fall });
      p.run += Math.abs(p.vx) * DT;
      if (p.ground && Math.abs(p.vx) > 1 && Math.floor(p.run / 1.15) !== Math.floor((p.run - Math.abs(p.vx) * DT) / 1.15)) emit(G, 'step', p.x, p.y);
      for (const [a, b, y] of SPIKES) if (p.x > a && p.x < b && p.y < y + .9) die(G, 'spikes');
      if (p.y < (p.x < 60 ? -5 : -9)) die(G, 'fall');
      if (!G.hasHen && Math.abs(p.x - 104) < .8 && p.y < -3) { G.hasHen = true; emit(G, 'gothen', 104, -4); }
      for (let i = G.check + 1; i < CHECK.length; i++) if (i !== 3 && Math.abs(p.x - CHECK[i][0]) < 1.2 && Math.abs(p.y - CHECK[i][1]) < 1.5) { G.check = i; p.armour = 1; emit(G, 'check', p.x, p.y, { i }); }
      skull(G, inp, press && p.build <= 0);
    }
    if (G.hen) { const h = G.hen; h.t += DT; h.vy -= 24 * DT; const vy = h.vy, vx = h.vx; if (move(G, h, DT)) h.vx = -vx * .4; if (h.ground) { h.vx *= .8; if (vy < -4) { h.vy = -vy * .4; emit(G, 'squeak', h.x, h.y); } } if (h.t > 4 || h.y < -7.4) G.hen = null; }
    nib(G); enemies(G); if (G.phase === 'play') boss(G);
    if (G.door.open && G.door.y0 < 1.3) { G.door.y0 += 3 * DT; }
    const l = G.lift;
    if (!l.go && G.door.open && p.on === l && p.x > 153.8 && G.s.st === 'home') { l.go = true; emit(G, 'lift', p.x, p.y); }
    if (l.go && l.y1 < 16) { const dy = Math.min(16 - l.y1, 3.2 * DT); l.y1 += dy; l.y0 += dy; if (p.on === l || (p.x > 153 && p.x < 157 && p.y < l.y1)) p.y = l.y1; }
    return G;
  }

  // A player that only sees the state and presses the same buttons. Used by the attract mode and the tests.
  function bot(G) {
    const p = G.p, s = G.s, b = G.boss, i = { l: false, r: true, u: false, d: false, jump: false, throw: false };
    const tick = Math.floor(G.t * 60);
    if (G.phase === 'win') return { ...i, r: false };
    const foes = G.en.filter(e => e.live && e.k !== 'rock' && e.x - p.x > -1 && e.x - p.x < 7 && Math.abs(e.y - p.y) < 3.6).sort((a, c) => a.x - c.x), e = foes[0];
    const fight = b.st !== 'wait' && b.st !== 'dead';
    let jump = p.ground && !fight && ahead(G, p, 1, .55);
    if (e && !fight) {
      const d = e.x - p.x;
      if (s.st === 'home' && d < 5.5 && d > 0) { i.throw = tick % 4 < 2; i.u = e.k === 'bat' && e.y > p.y + 2.3 && d < 4; i.d = e.k === 'beetle' || (e.k === 'candle' && Math.abs(e.y - p.y) < .5); }
      if (e.k !== 'bat' && d < 3.4 && Math.abs(e.y - p.y) < .9 && s.st !== 'nib') { i.r = false; if (d < 2.2) i.l = floorAt(G, p.x - 1, p.y) > p.y - 1.2; }
      if (d < 1.7 && d > 0 && Math.abs(e.y - p.y) < 1) jump = true;
      if (e.k === 'bat' && d < 4 && s.st !== 'nib') { i.r = false; if (s.st !== 'home' && floorAt(G, p.x - 1, p.y) > p.y - 1.2) i.l = true; if (d < 1.3 && s.st === 'fly') i.throw = tick % 4 < 2; }
    }
    for (const o of G.en) if (o.k === 'rock' && o.st === 1 && o.x > p.x - .8 && o.x - p.x < 2.6) { i.r = false; if (o.x - p.x < 1.5) i.l = true; }
    if (!p.ground && !fight && (floorAt(G, p.x, p.y) < p.y - 3.5 || floorAt(G, p.x - .5, p.y) < p.y - 3.5)) { i.r = true; i.l = false; }
    if (s.st === 'fly' && s.idle > .75) i.throw = tick % 4 < 2;
    if (G.nib.st === 'run' && !p.freeze) { const dx = G.nib.x - p.x; if (dx < 0) { i.r = false; i.l = true; jump = p.ground && ahead(G, p, -1, .55); } else if (!G.hen && dx < 9 && dx > 2) i.throw = tick % 4 < 2; }
    if (G.door.open && !G.lift.go && p.x > 154.6) { i.r = false; }
    if (G.lift.go && G.lift.y1 < 16) i.r = false;
    if (fight) {
      const dx = b.x - p.x, d = Math.abs(dx), dir = sgn(dx); i.r = i.l = false;
      const goal = d < 5.2 ? -dir : d > 7.5 ? dir : 0; let g = goal;
      if (g && (p.x < 154.6 && g < 0 || p.x > 175.4 && g > 0)) g = 0;
      const s1 = G.shards.filter(q => q.y < p.y + 9 && Math.abs(q.x - p.x) < 1).sort((a, c) => a.y - c.y)[0];
      if (s1) { g = s1.x > p.x ? -1 : 1; if (p.x < 154.4) g = 1; if (p.x > 175.6) g = -1; }
      i.r = g > 0; i.l = g < 0; if (!g && p.f !== dir) i[dir > 0 ? 'r' : 'l'] = true;
      if (G.waves.some(w => (p.x - w.x) * w.d > 0 && Math.abs(p.x - w.x) < 1.9)) jump = true;
      if (s.st === 'home' && d < 8.5 && p.f === dir && b.st !== 'intro' && b.st !== 'dying') { i.throw = tick % 4 < 2; i.u = d < 5.5; }
      for (const q of G.en) if (q.live && Math.abs(q.x - p.x) < 2 && q.y < p.y + 1.6 && q.y > p.y + .3) jump = p.ground;
    }
    i.jump = jump || (p.jHeld && p.vy > 0);
    return i;
  }
  return { create, step, bot, DT, HP, SPIKES, CHECK, floorAt };
})();
if (typeof module !== 'undefined') module.exports = Sim;
