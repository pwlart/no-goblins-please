// Monster cards. A card is the behaviour of one kind of monster; its instances are plain data in
// `state.monsters` (each carries `card`, the id of its card), so a state can be cloned and stepped.
// play.js looks the card up by id and never stores it. A card is
//   {id, label, explain, placement:'ground'|'air', create(entity, level) -> instance,
//    step(s, m)      one 60 Hz tick of the instance, after the courier has moved,
//    hitBox(m)       {x1,y1,x2,y2} a missile can strike, or null while it cannot be hit,
//    hurt(s, m, shot) what a strike does, contact(s, m) true if the courier touching it is caught,
//    draw(d, m, cam, t), check(level, entity) -> level-check warnings for its entity}
// Formations are data too: members {card, dx, dy, delay, face} placed around one anchor.
(() => {
  'use strict';
  const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
  const cue = (s, id, x, y, velocity = 1, rate = 1) => s.events.push({id, x, y, velocity, rate});
  // The candle's body: 38 px wide and 58 px tall, standing on its feet.
  const half = 19, height = 58;
  const candle = {
    id: 'candle',
    label: 'Candle guard',
    explain: 'A walking wax stump that patrols the stone it stands on and turns at its ends and at walls. It hears loud steps, sees the courier in front of it and gives chase. Two knife hits put it out.',
    placement: 'ground',
    create(entity) {
      return {id: entity.id, card: 'candle', x: entity.x, y: entity.y, face: entity.face ?? 1, hp: 2, hurtTicks: 0, deadTicks: 0,
        chasing: false, alert: 'unaware', awareness: 0, sense: null, listenTicks: 0, lastKnownX: null,
        min: entity.min ?? null, max: entity.max ?? null};
    },
    step(s, c) {
      const p = s.player, watch = s.level.watch;
      if (c.hp === 0) {if (c.deadTicks) c.deadTicks--; c.chasing = false; c.alert = 'unaware'; c.sense = null; c.awareness = 0; return;}
      const dx = p.x - c.x, front = dx * c.face;
      // The guard sees along its own lane. The loft's timber screens a quiet courier above.
      const sameLane = Math.abs((p.y - p.bodyHeight / 2) - (c.y - 34)) <= 48;
      const seen = sameLane && front >= -3 && front <= (p.crouched ? 108 : 159);
      const earY = c.y - 34, range = Math.hypot(dx, p.y - 12 - earY);
      const noise = p.throwTicks === 12 ? 210 : p.noise;
      const chimeHeard = !!watch && s.watchChimeTick === s.ticks - 1 &&
        Math.hypot(watch.chime.x - c.x, watch.chime.y - earY) <= 335;
      if (c.listenTicks) c.listenTicks--;
      const heard = noise > 0 && range <= noise;
      if (chimeHeard || heard) {
        c.listenTicks = Math.max(c.listenTicks, chimeHeard ? 24 : noise >= 200 ? 18 : 12);
        c.lastKnownX = chimeHeard ? watch.chime.x : p.x;
      }
      if (seen) c.lastKnownX = p.x;
      c.sense = seen ? 'seen' : c.listenTicks ? 'heard' : null;
      const before = c.alert;
      c.awareness = clamp(c.awareness + (seen ? .07 : c.listenTicks ? .045 : -.025), 0, 1);
      // Waking, losing sight, and going back on patrol have distinct thresholds.
      if (c.hurtTicks === 18) {c.awareness = 1; c.sense = 'heard'; if (c.lastKnownX === null) c.lastKnownX = c.x - c.face;}
      c.alert = c.awareness >= .82 || (before === 'alert' && c.awareness > .32) ? 'alert' :
        c.awareness >= .12 ? 'suspicious' : 'unaware';
      c.chasing = c.alert === 'alert';
      if (c.chasing) {
        s.watchSpotted = true;
        if (before !== 'alert') cue(s, 'enemy-wake', c.x, c.y, .90);
        if (c.lastKnownX !== null && Math.abs(c.lastKnownX - c.x) > 1) c.face = Math.sign(c.lastKnownX - c.x);
      }
      if (c.hurtTicks) {c.hurtTicks--; return;}
      const lane = kit.limits(s, c.x, c.y, half, {height, min: c.min, max: c.max});
      c.x = clamp(c.x + c.face * 62 / VesperPlay.hz, lane.low, lane.high);
      if (!c.chasing && (c.x === lane.low || c.x === lane.high)) c.face = c.x === lane.low ? 1 : -1;
    },
    hitBox: c => c.hp > 0 ? {x1: c.x - half, y1: c.y - height, x2: c.x + half, y2: c.y} : null,
    hurt(s, c, shot) {
      c.hp--; c.hurtTicks = c.hp ? 18 : 0; c.deadTicks = c.hp ? 0 : 35;
      cue(s, c.hp ? 'hit-censer' : 'break-scarab', c.x, shot.up ? c.y : shot.y);
    },
    contact(s, c) {
      const p = s.player;
      if (c.hp > 0 && Math.abs(c.x - p.x) < 24 && p.y > c.y - 54 && p.y - p.bodyHeight < c.y - 3) {
        cue(s, 'hit-censer', p.x, p.y, .85, .82);
        return true;
      }
      return false;
    },
    draw(d, c, cam, t) {
      const {local, visible, closed, shadow} = VesperPlayArt.kit;
      if (!visible(c.x - cam, 90)) return;
      const g = local(d, c.x - cam, c.y, c.face);
      if (c.hp <= 0) {
        if (c.deadTicks <= 0) return;
        const u = 1 - c.deadTicks / 35;
        for (let i = 0; i < 11; i++) {
          const dx = (i - 5) * 10 * u, y = -26 - Math.sin(Math.PI * u) * (18 + (i * 19 % 34)) + 26 * u;
          g.line([[dx - 2, y], [dx + 2, y + (i % 3) - 1]], i % 2 ? '#ffbf6a' : '#d18a61', 1.7, (1 - u) ** .65);
        }
        return;
      }
      const alert = c.alert === 'alert', listening = c.alert === 'suspicious';
      const gait = Math.sin(t * (alert ? 13 : 9)), bob = Math.abs(gait) * 2.1, hurt = c.hurtTicks > 0;
      const rim = hurt ? '#ffecbb' : '#f3aa75';
      g.poly([[-21, 1], [-14, -1], [17, -1], [24, 1], [14, 3], [-15, 3]], shadow);
      for (const k of [-1, 1]) {
        const foot = k * (9 + gait * 3), lift = Math.max(0, -k * gait) * 4;
        g.line([[k * 8, -15 - bob], [foot - 3, -8 - lift], [foot, -2 - lift], [foot + 6, -1 - lift]], k === 1 ? '#e79276' : '#9d7168', 2.2);
      }
      // A low brass saucer carries the walking wax stump; the loose drip hangs over one eye.
      const wax = [[-13, -17 - bob], [-14, -42 - bob], [-12, -50 - bob], [-4, -52 - bob], [1, -49 - bob], [7, -51 - bob], [13, -48 - bob], [13, -16 - bob]];
      g.poly(wax, '#503c4a'); g.beam(closed(wax), rim, 1.8);
      if (c.hp === 1) g.line([[-11, -37 - bob], [-5, -31 - bob], [-8, -29 - bob], [2, -22 - bob]], '#f8c298', 1.25);
      g.line([[-13, -45 - bob], [-9, -41 - bob], [-7, -43 - bob], [-6, -34 - bob], [-3, -36 - bob], [-2, -44 - bob], [4, -43 - bob], [6, -48 - bob]], '#d59b83', 1.45);
      g.line([[0, -32 - bob], [4, -30 - bob], [8, -32 - bob]], rim, 1.4);
      g.beam([[5, -32 - bob], [8, -33 - bob]], '#ffda89', 1.8);
      g.line([[-19, -20 - bob], [-16, -14 - bob], [-10, -11 - bob], [12, -11 - bob], [19, -17 - bob], [20, -20 - bob]], rim, 1.85);
      g.line([[-14, -19 - bob], [-20, -24 - bob], [-24, -22 - bob], [-24, -17 - bob], [-19, -16 - bob]], '#c88c72', 1.5);
      const sway = Math.sin(t * 7) * 2 + (listening ? 6 : 0);
      if (listening) g.line([[10, -21 - bob], [19, -27 - bob], [18, -39 - bob], [22, -40 - bob]], rim, 2);
      if (alert) g.line([[1, -36 - bob], [10, -39 - bob], [13, -37 - bob]], rim, 2);
      g.line([[-1, -52 - bob], [1, -57 - bob]], '#e4a77d', 1.4);
      const flame = [[1, -54 - bob], [-4, -59 - bob], [-2, -65 - bob], [4 + sway, -72 - bob - (alert ? 9 : 0)], [3 + sway, -65 - bob], [6, -62 - bob], [5, -58 - bob]];
      g.poly(flame, '#d8724c'); g.beam(closed(flame), '#ffbd73', 1.4);
      g.line([[1, -56 - bob], [0, -60 - bob], [2, -64 - bob]], '#ffe8ac', 1.7);
      mark(d, c, cam);
      if (hurt) {
        const u = 1 - c.hurtTicks / 18;
        for (let i = 0; i < 4; i++) {
          const dx = 16 + i * 7 * u, y = -34 - u * (i - 1) * 11;
          g.line([[dx, y], [dx + 4, y + (1 - i)]], '#ffe5a2', 1.6, 1 - u);
        }
      }
    },
    // The candle must stand on a path surface at its own feet.
    check(level, entity) {
      const stands = VesperPlay.compile(level).surfaces.some(f => f.y === entity.y && entity.x >= f.x1 && entity.x <= f.x2);
      return stands ? [] : [{code: 'off-surface', entity: entity.id, x: entity.x, y: entity.y,
        message: 'A candle guard is not standing on a path surface.'}];
    },
  };
  // The glyph sits beside the flame so it does not disappear behind a courier on the boards.
  function mark(d, c, cam) {
    if (c.alert === 'unaware' || !c.alert) return;
    const {local, closed} = VesperPlayArt.kit;
    const g = local(d, c.x - cam + 38 * c.face, c.y - 48), urgent = c.alert === 'alert';
    const border = urgent ? [[-12, -11], [12, -11], [15, -7], [15, 11], [-15, 11], [-15, -7]] :
      [[-13, 1], [-7, -9], [3, -12], [12, -5], [13, 3], [6, 11], [-5, 12]];
    g.poly(border, '#222b38'); g.line(closed(border), urgent ? '#f8c597' : '#b8b4a1', 1.6);
    if (urgent) {
      g.beam([[0, -7], [0, 2]], '#fff0d3', 2.4); g.disc(0, 6, 1.7, '#fff0d3');
    } else {
      // The hook unwinds into a single upright stroke when suspicion becomes alarm.
      g.line([[-4, -3], [-3, -6], [2, -7], [5, -5], [5, -2], [0, 1], [0, 3]], '#f6e5c4', 1.8);
      g.disc(0, 6.5, 1.4, '#f6e5c4');
    }
  }

  // The ground bodies' world (px and ticks): gravity as the prototype's 0.25 and 6, both times 2.5.
  const gravity = 0.625, maxFall = 15;
  const overCap = (x, f, half) => x + half > f.x1 && x - half < f.x2;
  const inside = (x, f) => x >= f.x1 && x <= f.x2;

  const deepFreeze = value => {
    if (value && typeof value === 'object' && !Object.isFrozen(value)) {
      Object.freeze(value);
      for (const key of Object.keys(value)) deepFreeze(value[key]);
    }
    return value;
  };
  // The helper the air monsters share. It is not a card: it has no id, so loops over the cards skip it.
  //   anchor(m)           the spot the trigger measures from: the home plus the formation's trigger offsets.
  //   trigger(s, m, near) true on the one tick the instance wakes. `near(anchor, courier)` is the card's own range test.
  //                       The first tick it holds latches `m.triggerTick`; the wake follows `delay` ticks later, whatever
  //                       the courier does meanwhile. The delay is `delayRight` (else `delay`) when the courier was right of
  //                       the anchor at that first tick, `delay` otherwise.
  //   rest(m)             clear the latch so the instance can wake again.
  //   base(entity)        the fields every air monster starts from.
  const kit = Object.freeze({
    anchor: m => ({x: m.homeX + (m.triggerDx ?? 0), y: m.homeY + (m.triggerDy ?? 0)}),
    trigger(s, m, near) {
      if (m.triggerTick === null) {
        const anchor = kit.anchor(m), p = s.player;
        if (!near(anchor, p)) return false;
        m.triggerTick = s.ticks;
        m.triggerWait = p.x > anchor.x ? m.delayRight ?? m.delay ?? 0 : m.delay ?? 0;
      }
      return s.ticks - m.triggerTick === m.triggerWait;
    },
    rest(m) {m.triggerTick = null; m.triggerWait = null;},
    // ---- helpers of the ground monsters ----
    // `m` is {x, y, vx, vy}: x the middle, y the feet. `opts` is {half, height}, half the half-width of the body.
    // body(s, m, opts)    one tick of a body that falls: gravity 0.625 (fall speed capped at 15) is added to `vy` first, then `m`
    //                     moves by `vx`, `vy`. It stops at the sides of solid stone (`vx` is zeroed there), its head stops under
    //                     the underside of stone, and it lands on the highest ground, block top or shelf board it crosses going
    //                     down; a shelf holds only from above. Returns {grounded, wall: -1|0|1 (the side it was stopped on),
    //                     fell: below the level's `fallY`}. Grounded is also true while it stands, so call it every tick.
    // limits(s, x, y, half, {height = 58, min, max})
    //                     where something `half` wide and `height` tall may walk on the stone whose top is at `y` under `x`:
    //                     {low, high}. Its own `min` and `max` win over the ends of the stone; solid parts that rise across
    //                     its body are walls and keep it one half-width clear. Off any stone it has no stretch (low = high = x).
    // hitsStone(s, box)   true when {x1, y1, x2, y2} overlaps solid stone (a shelf is not stone).
    // hash(id, salt)      a deterministic non-negative integer from an id and a salt; `hash(id, salt) % n` stands in for a draw.
    //                     The salt is cut to an integer (`salt | 0`): a fraction loses its decimals, and a string or any other
    //                     non-number counts as 0. A counter must therefore be an integer, or go into the id text instead.
    body(s, m, {half, height}) {
      const oldX = m.x, oldY = m.y, head = oldY - height, solids = s.compiled.solids;
      m.vy = Math.min(m.vy + gravity, maxFall);
      m.x += m.vx;
      let wall = 0;
      for (const f of solids) {
        if (oldY <= f.y || head >= f.bottom) continue;
        if (m.vx > 0 && oldX + half <= f.x1 && m.x + half > f.x1) {m.x = f.x1 - half; wall = 1;}
        else if (m.vx < 0 && oldX - half >= f.x2 && m.x - half < f.x2) {m.x = f.x2 + half; wall = -1;}
      }
      if (wall) m.vx = 0;
      m.y += m.vy;
      if (m.vy < 0) {
        for (const f of solids) {
          if (overCap(m.x, f, half) && head >= f.bottom && m.y - height < f.bottom) {m.y = f.bottom + height; m.vy = 0; break;}
        }
      }
      let grounded = false;
      if (m.vy >= 0) {
        let landing = null;
        for (const f of s.compiled.walkable[s.bridgeTicks] ?? s.compiled.surfaces) {
          if (f.oneWay ? !inside(m.x, f) : !overCap(m.x, f, half)) continue;
          if (oldY <= f.y && m.y >= f.y && (!landing || f.y < landing.y)) landing = f;
        }
        if (landing) {m.y = landing.y; m.vy = 0; grounded = true;}
      }
      return {grounded, wall, fell: m.y > s.level.fallY};
    },
    limits(s, x, y, half, {height = 58, min = null, max = null} = {}) {
      const floor = s.compiled.surfaces.find(f => f.y === y && x >= f.x1 && x <= f.x2);
      let low = min ?? (floor ? floor.x1 + half : x), high = max ?? (floor ? floor.x2 - half : x);
      for (const f of s.compiled.solids) {
        if (!(f.y < y && y - height < f.bottom)) continue;
        if (f.x2 <= x) low = Math.max(low, f.x2 + half);
        else if (f.x1 >= x) high = Math.min(high, f.x1 - half);
      }
      return {low, high};
    },
    hitsStone: (s, box) => s.compiled.solids.some(f => box.x2 > f.x1 && box.x1 < f.x2 && box.y2 > f.y && box.y1 < f.bottom),
    hash(id, salt) {
      let h = 2166136261;
      for (const ch of String(id)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
      h = Math.imul(h ^ (salt | 0), 16777619);
      h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; h = Math.imul(h, 3266489917); h ^= h >>> 16;
      return h >>> 0;
    },
    base: e => ({id: e.id, card: e.type, x: e.x, y: e.y, homeX: e.x, homeY: e.y, face: e.face ?? 1, hp: 1, hurtTicks: 0, deadTicks: 0,
      triggerTick: null, triggerWait: null, delay: e.delay ?? 0, ...(e.delayRight === undefined ? {} : {delayRight: e.delayRight}), triggerDx: e.triggerDx ?? 0, triggerDy: e.triggerDy ?? 0}),
  });

  // The Bellbat, ported from Matthias's prototype (states hang, drop, swoop) with a way home added.
  // `y` is the underside of the body and `homeY` the ceiling it hangs from, so the body reaches from y - height to y.
  //   state  'hang' | 'drop' | 'swoop' | 'return'     phase  ticks into the drop (up to dropTicks) or into the swing
  //   lineY  the feet height the swing was measured from, at the wake     fromY  where the drop started
  // The lowest point of the swing puts the underside `clearance` above lineY: a crouched head (39 px) clears it,
  // a standing body (69 px) does not, and a standing straight throw (46 px up) meets it only near that lowest point.
  const bellbatTuning = Object.freeze({width: 30, height: 20, trigger: 320, dropTicks: 20, speed: 225, swing: 60, period: 60,
    leash: 800, clearance: 45, deathTicks: 30});
  const bat = bellbatTuning;
  // The feet height the swing is measured from: the courier's feet when he stands on something, else the highest path
  // surface below his feet, else his feet where he is.
  function swingLine(s) {
    const p = s.player;
    if (p.grounded) return p.y;
    let line = p.y;
    for (const f of s.compiled.walkable[s.bridgeTicks]) if (f.y >= p.y && p.x >= f.x1 && p.x <= f.x2 && (line === p.y || f.y < line)) line = f.y;
    return line;
  }
  const bellbat = {
    id: 'bellbat',
    label: 'Bellbat',
    explain: 'A bat that hangs under stone until the courier comes near, then drops and swoops after him. Duck under the low point of its swing or throw straight as it passes; one hit kills it. It flies home when he is far away.',
    placement: 'ceiling',
    tuning: bellbatTuning,
    create(entity) {
      return {...kit.base(entity), y: entity.y + bat.height, state: 'hang', phase: 0, lineY: null, fromY: null};
    },
    step(s, m) {
      if (m.hp <= 0) {if (m.deadTicks) m.deadTicks--; return;}
      const p = s.player, speed = bat.speed / VesperPlay.hz;
      if (m.state === 'hang') {
        if (!kit.trigger(s, m, (anchor, courier) => Math.abs(courier.x - anchor.x) <= bat.trigger && Math.abs(courier.x - m.homeX) <= bat.leash)) return;
        cue(s, 'enemy-wake', m.x, m.y, .9);
        m.state = 'drop'; m.phase = 0; m.fromY = m.y; m.lineY = swingLine(s);
      }
      if (p.x !== m.x) m.face = p.x > m.x ? 1 : -1;
      const low = m.lineY - bat.clearance;
      if (m.state === 'drop') {
        m.phase++;
        m.y = m.phase >= bat.dropTicks ? low : m.fromY + (low - m.fromY) * m.phase / bat.dropTicks;
        if (m.phase >= bat.dropTicks) {m.state = 'swoop'; m.phase = 0;}
        return;
      }
      if (m.state === 'swoop' && Math.abs(p.x - m.x) > bat.leash) m.state = 'return';
      if (m.state === 'swoop') {
        m.x += m.face * speed;
        m.phase = (m.phase + 1) % bat.period;
        m.y = low - bat.swing * (1 - Math.cos(2 * Math.PI * m.phase / bat.period)) / 2;
        return;
      }
      // Home in a straight line at the same speed, then hang again, ready to wake anew.
      const homeY = m.homeY + bat.height, dx = m.homeX - m.x, dy = homeY - m.y, far = Math.hypot(dx, dy);
      if (far <= speed) {
        m.x = m.homeX; m.y = homeY; m.state = 'hang'; m.phase = 0; m.lineY = null; m.fromY = null;
        kit.rest(m);
      } else {
        m.x += dx / far * speed; m.y += dy / far * speed;
      }
    },
    hitBox: m => m.hp > 0 ? {x1: m.x - bat.width / 2, y1: m.y - bat.height, x2: m.x + bat.width / 2, y2: m.y} : null,
    hurt(s, m) {
      m.hp = 0; m.deadTicks = bat.deathTicks;
      cue(s, 'hit-moth', m.x, m.y - bat.height / 2);
    },
    contact(s, m) {
      const p = s.player, half = s.level.bodyHalfWidth;
      return m.hp > 0 && Math.abs(m.x - p.x) < bat.width / 2 + half && p.y > m.y - bat.height && p.y - p.bodyHeight < m.y;
    },
    draw(d, m, cam, t) {
      const {local, visible, closed, shadow} = VesperPlayArt.kit;
      if (!visible(m.x - cam, 50)) return;
      const g = local(d, m.x - cam, m.y, m.face);
      const ink = '#211d30', rim = '#c799f1', eye = '#fff0bd';
      if (m.hp <= 0) {
        if (m.deadTicks <= 0) return;
        const u = 1 - m.deadTicks / bat.deathTicks;
        for (let i = 0; i < 9; i++) {
          const dx = (i - 4) * 8 * u, y = -10 - Math.sin(Math.PI * u) * (12 + (i * 17 % 26)) + 22 * u;
          g.line([[dx - 2, y], [dx + 2, y + (i % 3) - 1]], i % 2 ? eye : rim, 1.6, (1 - u) ** .65);
        }
        return;
      }
      const hanging = m.state === 'hang';
      // Folded wings hang down the sides of the bell; in flight they open into hooked wings that beat.
      const open = hanging ? 0 : m.state === 'drop' ? .45 : 1, flap = hanging ? 0 : Math.sin(t * 17) * 7 * open;
      if (hanging) {
        for (const k of [-1, 1]) g.line([[k * 4, -19], [k * 4, -23]], rim, 1.3);
        for (const k of [-1, 1]) {
          const fold = [[k * 8, -17], [k * 13, -9], [k * 10, -1]];
          g.line(fold, ink, 3.6); g.line(fold, rim, 1.3);
        }
      } else {
        g.poly([[-12, 2], [-8, 4], [8, 4], [12, 2], [6, 2], [-6, 2]], shadow);
        for (const k of [-1, 1]) {
          const wing = [[k * 6, -14], [k * 15, -22 * open - 4 - flap], [k * 29, -20 * open - 6 - flap], [k * 24, -12 - flap * .4],
            [k * 28, -5 + flap * .3], [k * 12, -8]];
          g.poly(wing, ink); g.line(closed(wing), rim, 1.6);
          g.line([[k * 9, -12], [k * 18, -14 * open - 6 - flap * .8], [k * 26, -17 * open - 7 - flap]], rim, 1);
        }
      }
      const body = [[-8, -19], [8, -19], [11, -9], [8, -2], [3, 0], [-3, 0], [-8, -2], [-11, -9]];
      g.poly(body, ink); g.line(closed(body), rim, 1.7);
      g.line([[-7, -17], [-4, -22]], rim, 1.2); g.line([[7, -17], [4, -22]], rim, 1.2);
      g.beam([[1, -9], [6, -10]], eye, 2.1);
    },
    // The bat must hang from the underside of a path block or shelf board over it.
    check(level, entity) {
      const board = 10; // the lower edge of a shelf board lies this far below its line (as in the builder)
      const hangs = VesperPlay.onPath(VesperPlay.partsOf(level)).some(f => entity.x >= f.x1 && entity.x <= f.x2 &&
        (f.kind === 'block' ? Math.abs((f.bottom ?? f.y + level.capDepth) - entity.y) < 1 : f.kind === 'shelf' && Math.abs(f.y + board - entity.y) < 1));
      return hangs ? [] : [{code: 'no-ceiling', entity: entity.id, x: entity.x, y: entity.y,
        message: 'A bellbat has no stone above it to hang from.'}];
    },
  };
  // The Thurible: a censer that hangs where it was placed and sways a little. It never follows the courier.
  // Its rhythm is a function of the world tick, so a respawn does not shift it: `phase` is (ticks + offset) % period.
  // It is open for the first `openTicks` of a period; `warnTicks` after it opened, a smoke cloud leaves its lower end.
  //   open   boolean, phase < openTicks          cloud  null or {x, y, startY, fadeTicks}: `y` is the lower edge of the cloud,
  //   it falls straight down (`cloudSpeed` px/s) until that edge meets a path surface or has fallen `cloudMax`, then it fades
  //   for `fadeTicks` ticks (fadeTicks is 0 while it falls) and no longer catches. The cloud belongs to the thurible: it dies with it.
  // `y` is the middle of the body. `upReach` is how far above the feet a standing upward knife throw still strikes the lower
  // edge of a body (the knife flies 23 steps of 11 px from 73 px above the feet).
  const thuribleTuning = Object.freeze({period: 150, openTicks: 50, warnTicks: 30, cloudSpeed: 180, cloudMax: 420, cloudWidth: 44,
    cloudHeight: 36, fadeTicks: 8, sway: 6, swayTicks: 170, width: 32, height: 44, hurtTicks: 18, deathTicks: 30, upReach: 326});
  const censer = thuribleTuning;
  const thurible = {
    id: 'thurible',
    label: 'Thurible',
    explain: 'A swinging censer that hovers where it is placed. It opens on a steady beat and lets a cloud of smoke fall that catches the courier. Slip through while it is closed, or throw up at it from below; two hits break it.',
    placement: 'air',
    tuning: thuribleTuning,
    create(entity) {
      return {...kit.base(entity), hp: 2, period: entity.period ?? censer.period, offset: entity.offset ?? 0, phase: 0, open: false, cloud: null};
    },
    step(s, m) {
      if (m.hp <= 0) {if (m.deadTicks) m.deadTicks--; return;}
      const a = 2 * Math.PI * s.ticks / censer.swayTicks;
      m.x = m.homeX + censer.sway * .8 * Math.sin(a);
      m.y = m.homeY + censer.sway * .5 * Math.sin(a * 1.3 + 1);
      if (m.hurtTicks) m.hurtTicks--;
      const cloud = m.cloud;
      if (cloud && cloud.fadeTicks > 0) {
        if (--cloud.fadeTicks === 0) m.cloud = null;
      } else if (cloud) {
        const before = cloud.y, next = before + censer.cloudSpeed / VesperPlay.hz, limit = cloud.startY + censer.cloudMax;
        let stop = next >= limit ? limit : null;
        for (const f of s.compiled.surfaces) {
          if (f.x1 < cloud.x + censer.cloudWidth / 2 && f.x2 > cloud.x - censer.cloudWidth / 2 && f.y >= before && f.y <= next &&
            (stop === null || f.y < stop)) stop = f.y;
        }
        cloud.y = stop ?? next;
        if (stop !== null) cloud.fadeTicks = censer.fadeTicks;
      }
      m.phase = (s.ticks + m.offset) % m.period;
      m.open = m.phase < censer.openTicks;
      if (m.phase === censer.warnTicks && m.open) m.cloud = {x: m.x, y: m.y + censer.height / 2, startY: m.y + censer.height / 2, fadeTicks: 0};
    },
    hitBox: m => m.hp > 0 ? {x1: m.x - censer.width / 2, y1: m.y - censer.height / 2, x2: m.x + censer.width / 2, y2: m.y + censer.height / 2} : null,
    hurt(s, m) {
      m.hp--;
      if (m.hp > 0) {m.hurtTicks = censer.hurtTicks; cue(s, 'hit-censer', m.x, m.y); return;}
      m.hurtTicks = 0; m.deadTicks = censer.deathTicks; m.cloud = null; m.open = false;
      cue(s, 'break-scarab', m.x, m.y);
    },
    contact(s, m) {
      if (m.hp <= 0) return false;
      const p = s.player, half = s.level.bodyHalfWidth, c = m.cloud;
      const body = Math.abs(m.x - p.x) < censer.width / 2 + half && p.y > m.y - censer.height / 2 && p.y - p.bodyHeight < m.y + censer.height / 2;
      const smoke = !!c && c.fadeTicks === 0 && Math.abs(c.x - p.x) < censer.cloudWidth / 2 + half &&
        p.y > c.y - censer.cloudHeight && p.y - p.bodyHeight < c.y;
      if (body || smoke) cue(s, 'hit-censer', p.x, p.y, .85, .82);
      return body || smoke;
    },
    draw(d, m, cam, t) {
      const {local, visible, closed} = VesperPlayArt.kit;
      if (!visible(m.x - cam, 70)) return;
      const ink = '#211d30', lilac = '#c799f1', copper = '#c87f76', rose = '#ff938c', eye = '#fff0bd';
      const g = local(d, m.x - cam, m.y);
      if (m.hp <= 0) {
        if (m.deadTicks <= 0) return;
        const u = 1 - m.deadTicks / censer.deathTicks;
        for (let i = 0; i < 11; i++) {
          const dx = (i - 5) * 9 * u, y = -Math.sin(Math.PI * u) * (14 + (i * 19 % 30)) + 24 * u;
          g.line([[dx - 2, y], [dx + 2, y + (i % 3) - 1]], i % 2 ? eye : i % 3 ? rose : lilac, 1.7, (1 - u) ** .65);
        }
        return;
      }
      // The crescents hug the shell while it is closed and part as it opens; the eye brightens through the warning.
      const phase = m.phase, spread = m.open ? Math.min(1, (phase + 1) / 10) : Math.max(0, 1 - (phase - censer.openTicks + 1) / 10);
      const glow = m.open ? Math.min(1, (phase + 1) / censer.warnTicks) : 0;
      const beat = Math.sin(t * 3 + m.homeX) * .5 + .5;
      const k = .35 + .65 * spread;
      const shell = [[-15, -9], [-8, -18], [5, -21], [15, -8], [13, 7], [2, 21], [-10, 13]];
      for (const side of [-1, 1]) {
        const arc = [[10, -19], [23, -16 - beat * 3 * spread], [30, -4], [24, 13 + beat * 3 * spread], [14, 20]].map(([u, v]) => [(10 + (u - 10) * k) * side, v]);
        g.line(arc, ink, 5); g.beam(arc, rose, 1.9, m.hurtTicks ? .55 : undefined);
      }
      g.poly(shell, ink); g.line(closed(shell), m.hurtTicks ? eye : lilac, 1.8);
      g.line([[-9, -11], [3, -18], [9, -5], [4, 11], [2, 18]], copper, 1.4);
      if (m.hp === 1) g.line([[-6, -14], [-1, -6], [-5, -2], [1, 6]], eye, 1.2);
      g.beam([[-11, -3], [-2, -7], [8, -4]], eye, 1.4 + 1.8 * glow, .4 + .6 * glow);
      if (glow > .45) g.disc(-1, -5, 2.5 + 3 * glow, eye, .25 * glow);
      g.line([[0, 19], [-1, 27], [2, 31]], copper, 1.7);
      g.disc(2, 32, 2.5, eye);
      const c = m.cloud;
      if (!c) return;
      // Smoke is stacked soft strokes, each see-through, widest at the foot and thinning above; no solid fill.
      const fade = c.fadeTicks > 0 ? c.fadeTicks / censer.fadeTicks : 1;
      const s = local(d, c.x - cam, c.y), w = censer.cloudWidth / 2, h = censer.cloudHeight;
      for (let i = 0; i < 6; i++) {
        const v = -h * (i + .5) / 6, sway = Math.sin(t * 4 + i * 1.7) * 3, r = w * (.55 + .45 * Math.sin(Math.PI * (i + .8) / 6.4));
        s.line([[-r + sway, v], [r + sway, v - 2]], lilac, 10 - i * .6, .13 * fade);
        s.line([[-r * .55 + sway, v], [r * .55 + sway, v - 1]], rose, 5, .17 * fade);
      }
      for (const [i, x] of [-.5, 0, .5].entries()) {
        s.line([[x * w + Math.sin(t * 5 + i) * 2, -h], [x * w * .8, -h * .4], [x * w, 0]], eye, 1.2, .22 * fade);
      }
    },
    // A censer needs air, not stone. The caller passes the reach envelope (the builder does); without one the rule does not judge. Info: higher than a jump and an upward throw reach from any path surface below it.
    check(level, entity, {envelope} = {}) {
      const found = [], box = thurible.hitBox(thurible.create(entity, level)), play = VesperPlay.compile(level);
      if (play.solids.some(f => box.x2 > f.x1 && box.x1 < f.x2 && box.y2 > f.y && box.y1 < f.bottom)) {
        found.push({code: 'in-stone', entity: entity.id, x: entity.x, y: entity.y, message: 'A thurible hangs inside stone.'});
      }
      const below = play.surfaces.filter(f => box.x2 > f.x1 && box.x1 < f.x2 && f.y >= box.y2);
      if (envelope && below.length && below.every(f => f.y - envelope.rise - censer.upReach > box.y2)) {
        found.push({code: 'out-of-throw', severity: 'info', entity: entity.id, x: entity.x, y: entity.y,
          message: 'The knife cannot reach a thurible this high from any surface below it, not even from a jump. The swapped spear may.'});
      }
      return found;
    },
  };
  // The Moth: it sits in the air with a slow wing beat until the courier is within `trigger` of its anchor, then flutters after
  // his chest. It ignores stone, never goes beyond `leash` from its home, and drifts home when he is beyond that.
  //   state  'sit' | 'chase' | 'home'      cx, cy  the pursuit point: it flies straight, the wobble is added on top
  // `x`, `y` are the middle of the body. The wobble is a function of the world tick and the id only (`wobbleAt`), and it fades in
  // over the first `ramp` px of flight, so the moth leaves its place without a jump. While it drifts home it flies straight.
  const mothTuning = Object.freeze({trigger: 260, speed: 95, wobble: 26, wobbleHz: 2.2, leash: 520, width: 34, height: 26,
    ramp: 40, deathTicks: 30});
  const flutter = mothTuning;
  // A small integer hash of the id, spread so that neighbouring ids ('m1', 'm2') get unrelated phases.
  function idPhase(id) {
    let h = 2166136261;
    for (const ch of String(id)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    h ^= h >>> 15; h = Math.imul(h, 2246822519); h ^= h >>> 13; h = Math.imul(h, 3266489917); h ^= h >>> 16;
    return [2 * Math.PI * (h & 0xffff) / 65536, 2 * Math.PI * ((h >>> 16) & 0xffff) / 65536];
  }
  // The offset from the pursuit point, never longer than `wobble`: sideways at about wobbleHz, vertical at a rate not
  // commensurate with it, so the path zigzags and never repeats a simple figure.
  function wobbleAt(id, ticks) {
    const [px, py] = idPhase(id), a = 2 * Math.PI * flutter.wobbleHz * ticks / VesperPlay.hz, w = flutter.wobble * Math.SQRT1_2;
    return {x: w * Math.sin(a + px), y: w * Math.sin(a * 1.31 + py)};
  }
  const moth = {
    id: 'moth',
    label: 'Moth',
    explain: 'A glass-winged moth that sits in the air until the courier comes near, then flutters after him in a zigzag, slower than he runs. It flies through stone, so walls give no cover; distance does. One hit kills it. It drifts home when he is far away.',
    placement: 'air',
    tuning: mothTuning,
    wobbleAt,
    create(entity) {
      return {...kit.base(entity), state: 'sit', cx: entity.x, cy: entity.y};
    },
    step(s, m) {
      if (m.hp <= 0) {if (m.deadTicks) m.deadTicks--; return;}
      const p = s.player, chest = p.y - p.bodyHeight / 2, speed = flutter.speed / VesperPlay.hz;
      if (m.state === 'sit') {
        if (!kit.trigger(s, m, (anchor, courier) => Math.hypot(courier.x - anchor.x, courier.y - courier.bodyHeight / 2 - anchor.y) <= flutter.trigger &&
          Math.hypot(courier.x - m.homeX, courier.y - courier.bodyHeight / 2 - m.homeY) <= flutter.leash)) return;
        cue(s, 'enemy-wake', m.x, m.y, 1.09);
        m.state = 'chase';
      }
      if (m.state === 'chase' && Math.hypot(p.x - m.homeX, chest - m.homeY) > flutter.leash) {
        m.state = 'home'; m.cx = m.x; m.cy = m.y;
      }
      if (m.state === 'chase') {
        const dx = p.x - m.cx, dy = chest - m.cy, far = Math.hypot(dx, dy);
        if (far <= speed) {m.cx = p.x; m.cy = chest;} else {m.cx += dx / far * speed; m.cy += dy / far * speed;}
        const w = wobbleAt(m.id, s.ticks), k = Math.min(1, Math.hypot(m.cx - m.homeX, m.cy - m.homeY) / flutter.ramp);
        m.x = m.cx + w.x * k; m.y = m.cy + w.y * k;
        const out = Math.hypot(m.x - m.homeX, m.y - m.homeY);
        if (out > flutter.leash) {m.x = m.homeX + (m.x - m.homeX) * flutter.leash / out; m.y = m.homeY + (m.y - m.homeY) * flutter.leash / out;}
        if (p.x !== m.x) m.face = p.x > m.x ? 1 : -1;
        return;
      }
      // Straight home at the same speed, then sit again, ready to wake anew.
      const dx = m.homeX - m.x, dy = m.homeY - m.y, far = Math.hypot(dx, dy);
      if (far <= speed) {
        m.x = m.cx = m.homeX; m.y = m.cy = m.homeY; m.state = 'sit';
        kit.rest(m);
      } else {
        m.x += dx / far * speed; m.y += dy / far * speed; m.cx = m.x; m.cy = m.y;
      }
    },
    hitBox: m => m.hp > 0 ? {x1: m.x - flutter.width / 2, y1: m.y - flutter.height / 2, x2: m.x + flutter.width / 2, y2: m.y + flutter.height / 2} : null,
    hurt(s, m) {
      m.hp = 0; m.deadTicks = flutter.deathTicks;
      cue(s, 'hit-moth', m.x, m.y);
    },
    contact(s, m) {
      const p = s.player, half = s.level.bodyHalfWidth;
      return m.hp > 0 && Math.abs(m.x - p.x) < flutter.width / 2 + half && p.y > m.y - flutter.height / 2 && p.y - p.bodyHeight < m.y + flutter.height / 2;
    },
    draw(d, m, cam, t) {
      const {local, visible, closed} = VesperPlayArt.kit;
      if (!visible(m.x - cam, 60)) return;
      const ink = '#211d30', lilac = '#c799f1', copper = '#c87f76', rose = '#ff938c', eye = '#fff0bd';
      const g = local(d, m.x - cam, m.y, m.face);
      if (m.hp <= 0) {
        if (m.deadTicks <= 0) return;
        const u = 1 - m.deadTicks / flutter.deathTicks;
        for (let i = 0; i < 9; i++) {
          const dx = (i - 4) * 8 * u, y = -Math.sin(Math.PI * u) * (12 + (i * 17 % 26)) + 22 * u;
          g.line([[dx - 2, y], [dx + 2, y + (i % 3) - 1]], i % 2 ? eye : rose, 1.6, (1 - u) ** .65);
        }
        return;
      }
      // Glass wings hinge around one glowing seed: a slow wide beat while it sits, a quick one in flight.
      const flying = m.state !== 'sit', h = 7 * Math.sin(t * (flying ? 12 : 2.4) + idPhase(m.id)[0]) * (flying ? 1 : .6);
      for (const side of [-1, 1]) {
        const wing = [[3, -4], [16, -14 - h], [33, -15 - h], [24, 1 - h * .32], [13, 7]].map(([u, v]) => [u * side, v]);
        g.poly(wing, ink); g.line(closed(wing), rose, 1.8);
        g.line([[5, -2], [18, -8 - h * .55], [31, -14 - h]].map(([u, v]) => [u * side, v]), copper, 1.15);
        g.line([[9, 4], [12, 13], [20, 10]].map(([u, v]) => [u * side, v]), lilac, 1.3);
      }
      const core = [[-8, 0], [-4, -7], [2, -9], [8, -1], [4, 6], [-2, 11]];
      g.poly(core, ink); g.line(closed(core), lilac, 1.8);
      g.beam([[-5, -1], [-1, -3], [3, -2]], eye, 2);
    },
    // A moth needs air: the place where it sits must not be inside path stone. Its flight is not checked.
    check(level, entity) {
      const box = moth.hitBox(moth.create(entity, level));
      return VesperPlay.compile(level).solids.some(f => box.x2 > f.x1 && box.x1 < f.x2 && box.y2 > f.y && box.y1 < f.bottom) ?
        [{code: 'in-stone', entity: entity.id, x: entity.x, y: entity.y, message: 'A moth sits inside stone.'}] : [];
    },
  };
  // The Guardian: a heavy walker that patrols near the place it was put. It never wakes and never chases: it turns at walls, at
  // ledges and when it is `leash` px from home, and touching it is always caught. Six hits put it out.
  //   `x` is the middle of the body, `y` the feet; `vx`, `vy` and `grounded` belong to kit.body.
  const guardianTuning = Object.freeze({width: 35, height: 70, hp: 6, speed: 1.25, leash: 160, probe: 1, hurtTicks: 18, deathTicks: 35});
  const gd = guardianTuning;
  // Is there stone under the point just beyond the leading edge of its feet?
  function groundAhead(s, m) {
    const x = m.x + m.face * (gd.width / 2 + gd.probe);
    return s.compiled.walkable[s.bridgeTicks].some(f => x >= f.x1 && x <= f.x2 && f.y >= m.y && f.y <= m.y + gd.probe);
  }
  const guardian = {
    id: 'guardian',
    label: 'Guardian',
    explain: 'A stone sentry in brass that walks a short beat near where it is put, turning at walls, ledges and the end of its beat. It never wakes and never chases, but it cannot be slipped past on the ground: touching it catches the courier. Six hits put it out.',
    placement: 'ground',
    tuning: guardianTuning,
    create(entity) {
      return {id: entity.id, card: 'guardian', x: entity.x, y: entity.y, homeX: entity.x, homeY: entity.y, vx: 0, vy: 0, face: entity.face ?? 1,
        grounded: true, hp: gd.hp, hurtTicks: 0, deadTicks: 0};
    },
    step(s, m) {
      if (m.hp <= 0) {if (m.deadTicks) m.deadTicks--; return;}
      if (m.hurtTicks) m.hurtTicks--;
      if (m.grounded && !groundAhead(s, m)) m.face = -m.face;
      const off = m.x - m.homeX;
      if (off >= gd.leash) m.face = -1;
      else if (off <= -gd.leash) m.face = 1;
      m.vx = m.face * gd.speed;
      const r = kit.body(s, m, {half: gd.width / 2, height: gd.height});
      m.grounded = r.grounded;
      if (r.wall) m.face = -r.wall;
      if (r.fell) {m.hp = 0; m.deadTicks = 0;}
    },
    hitBox: m => m.hp > 0 ? {x1: m.x - gd.width / 2, y1: m.y - gd.height, x2: m.x + gd.width / 2, y2: m.y} : null,
    hurt(s, m, shot) {
      m.hp--; m.hurtTicks = m.hp ? gd.hurtTicks : 0; m.deadTicks = m.hp ? 0 : gd.deathTicks;
      cue(s, m.hp ? 'hit-censer' : 'break-scarab', m.x, shot.up ? m.y - gd.height : shot.y, .9, m.hp ? .8 : .85);
    },
    contact(s, m) {
      const p = s.player;
      if (m.hp > 0 && Math.abs(m.x - p.x) < gd.width / 2 + s.level.bodyHalfWidth && p.y > m.y - gd.height && p.y - p.bodyHeight < m.y) {
        cue(s, 'hit-censer', p.x, p.y, .85, .82);
        return true;
      }
      return false;
    },
    draw(d, m, cam, t) {
      const {local, visible, closed, shadow} = VesperPlayArt.kit;
      if (!visible(m.x - cam, 80)) return;
      const ink = '#211d30', stone = '#9fb0c8', brass = '#d4a76a', eye = '#fff0bd', rose = '#ff938c';
      const g = local(d, m.x - cam, m.y, m.face);
      if (m.hp <= 0) {
        if (m.deadTicks <= 0) return;
        const u = 1 - m.deadTicks / gd.deathTicks;
        for (let i = 0; i < 12; i++) {
          const dx = (i - 6) * 8 * u, y = -35 - Math.sin(Math.PI * u) * (16 + (i * 19 % 36)) + 34 * u;
          g.line([[dx - 2.5, y], [dx + 2.5, y + (i % 3) - 1]], i % 2 ? brass : stone, 2, (1 - u) ** .65);
        }
        return;
      }
      // Two heavy legs step under a tall slab of a body; a helm with one lit slit and a pike held forward.
      const gait = Math.sin(t * 5.5), bob = Math.abs(gait) * 1.6, hurt = m.hurtTicks > 0, rim = hurt ? eye : stone;
      g.poly([[-22, 1], [-14, -1], [18, -1], [25, 1], [14, 3], [-16, 3]], shadow);
      for (const k of [-1, 1]) {
        const foot = k * (7 + gait * 4), lift = Math.max(0, -k * gait) * 4;
        const leg = [[k * 6, -26 - bob], [foot - 1, -14 - lift], [foot, -3 - lift]];
        g.line(leg, ink, 7); g.line(leg, k === 1 ? rim : '#6c7a92', 1.8);
        g.line([[foot - 5, -2 - lift], [foot + 8, -2 - lift]], brass, 2.2);
      }
      const slab = [[-14, -27 - bob], [-17, -50 - bob], [-12, -60 - bob], [12, -60 - bob], [17, -50 - bob], [14, -27 - bob]];
      g.poly(slab, ink); g.line(closed(slab), rim, 2);
      g.line([[-9, -34 - bob], [9, -34 - bob]], brass, 1.6);
      g.line([[0, -34 - bob], [0, -56 - bob]], '#6c7a92', 1.3);
      if (m.hp <= 3) g.line([[-12, -44 - bob], [-6, -40 - bob], [-9, -37 - bob], [-3, -31 - bob]], eye, 1.2);
      const helm = [[-9, -60 - bob], [-8, -69 - bob], [0, -73 - bob], [8, -69 - bob], [9, -60 - bob]];
      g.poly(helm, ink); g.line(closed(helm), brass, 1.8);
      g.beam([[1, -66 - bob], [8, -66 - bob]], rose, 2);
      g.line([[0, -73 - bob], [0, -79 - bob]], brass, 1.6);
      // The pike leans forward from the near hand.
      const lean = gait * 1.5;
      g.line([[8, -42 - bob], [26 + lean, -46 - bob]], '#6c7a92', 2.2);
      g.poly([[26 + lean, -50 - bob], [36 + lean, -46 - bob], [26 + lean, -42 - bob]], ink);
      g.line([[26 + lean, -50 - bob], [36 + lean, -46 - bob], [26 + lean, -42 - bob]], brass, 1.5);
      if (hurt) {
        const u = 1 - m.hurtTicks / gd.hurtTicks;
        for (let i = 0; i < 4; i++) g.line([[-16 + i * 7 * u, -48 - u * (i - 1) * 9], [-12 + i * 7 * u, -47 - u * (i - 1) * 9]], eye, 1.6, 1 - u);
      }
    },
    // A guardian needs a stretch of stone to patrol: its own width of travel, within its leash of home.
    check(level, entity) {
      const {low, high} = kit.limits({compiled: VesperPlay.compile(level)}, entity.x, entity.y, gd.width / 2, {height: gd.height});
      const reach = Math.min(high, entity.x + gd.leash) - Math.max(low, entity.x - gd.leash);
      return reach >= gd.width ? [] : [{code: 'no-patrol', entity: entity.id, x: entity.x, y: entity.y,
        message: 'A guardian has too little stone to patrol on, so it cannot move.'}];
    },
  };
  // The Mimic: a chest that sleeps until the courier is near, then hops after him for good. Asleep it has no hit box and no
  // contact; `box(entity)` gives the chest for the builder. Wakes when his centre is within `wakeX` across and `wakeY` up or down of
  // its own; the first hop starts on that tick. Each hop is fixed in direction at take-off (toward him then). It rests `restTicks`
  // ticks on the ground after each landing. Three hits. It never sleeps again until the courier respawns.
  //   state  'sleep' | 'awake'     timer  ticks of rest still to count while grounded     `x` the middle, `y` the feet
  const mimicTuning = Object.freeze({width: 40, height: 30, hp: 3, wakeX: 120, wakeY: 80, hopAcross: 4.4, hopUp: 7.5, restTicks: 40,
    hurtTicks: 18, deathTicks: 30});
  const mi = mimicTuning;
  const mimic = {
    id: 'mimic',
    label: 'Mimic',
    explain: 'A chest that sits still and harmless until the courier comes close, then it wakes and hops after him in short leaps, resting between them. A standing throw flies over its lid: duck to hit it. Three hits put it out.',
    placement: 'ground',
    tuning: mimicTuning,
    box: e => ({x: e.x - mi.width / 2, y: e.y - mi.height, w: mi.width, h: mi.height}),
    create(entity) {
      return {id: entity.id, card: 'mimic', x: entity.x, y: entity.y, homeX: entity.x, homeY: entity.y, vx: 0, vy: 0, face: entity.face ?? 1,
        grounded: true, state: 'sleep', timer: 0, hp: mi.hp, hurtTicks: 0, deadTicks: 0};
    },
    step(s, m) {
      if (m.hp <= 0) {if (m.deadTicks) m.deadTicks--; return;}
      if (m.hurtTicks) m.hurtTicks--;
      const p = s.player, dx = p.x - m.x;
      if (m.state === 'sleep') {
        if (Math.abs(dx) > mi.wakeX || Math.abs((p.y - p.bodyHeight / 2) - (m.y - mi.height / 2)) > mi.wakeY) return;
        m.state = 'awake'; m.timer = 0;
        cue(s, 'enemy-wake', m.x, m.y - mi.height / 2, .9);
      }
      if (m.grounded) {
        m.vx = 0;
        if (m.timer > 0) m.timer--;
        if (m.timer === 0) {
          m.face = dx >= 0 ? 1 : -1;
          m.vx = m.face * mi.hopAcross; m.vy = -mi.hopUp; m.grounded = false; m.timer = mi.restTicks;
        }
      }
      const airborne = !m.grounded;
      const r = kit.body(s, m, {half: mi.width / 2, height: mi.height});
      m.grounded = r.grounded;
      if (airborne && r.grounded) cue(s, 'step-stone', m.x, m.y, .6, .8);
      if (r.fell) {m.hp = 0; m.deadTicks = 0;}
    },
    hitBox: m => m.state === 'awake' && m.hp > 0 ? {x1: m.x - mi.width / 2, y1: m.y - mi.height, x2: m.x + mi.width / 2, y2: m.y} : null,
    hurt(s, m, shot) {
      m.hp--; m.hurtTicks = m.hp ? mi.hurtTicks : 0; m.deadTicks = m.hp ? 0 : mi.deathTicks;
      cue(s, m.hp ? 'hit-censer' : 'break-scarab', m.x, shot.up ? m.y - mi.height : shot.y, .9, m.hp ? .85 : .9);
    },
    contact(s, m) {
      const p = s.player;
      if (m.state === 'awake' && m.hp > 0 && Math.abs(m.x - p.x) < mi.width / 2 + s.level.bodyHalfWidth && p.y > m.y - mi.height && p.y - p.bodyHeight < m.y) {
        cue(s, 'hit-censer', p.x, p.y, .85, .82);
        return true;
      }
      return false;
    },
    draw(d, m, cam, t) {
      const {local, visible, closed, shadow} = VesperPlayArt.kit;
      if (!visible(m.x - cam, 60)) return;
      const ink = '#211d30', wood = '#c88c72', brass = '#d4a76a', eye = '#fff0bd', rose = '#ff938c';
      const g = local(d, m.x - cam, m.y, m.face);
      if (m.hp <= 0) {
        if (m.deadTicks <= 0) return;
        const u = 1 - m.deadTicks / mi.deathTicks;
        for (let i = 0; i < 10; i++) {
          const dx = (i - 5) * 7 * u, y = -15 - Math.sin(Math.PI * u) * (12 + (i * 17 % 28)) + 26 * u;
          g.line([[dx - 2, y], [dx + 2, y + (i % 3) - 1]], i % 2 ? brass : wood, 1.8, (1 - u) ** .65);
        }
        return;
      }
      const hurt = m.hurtTicks > 0, rim = hurt ? eye : wood;
      g.poly([[-22, 1], [-14, -1], [14, -1], [22, 1], [14, 3], [-15, 3]], shadow);
      if (m.state === 'sleep') {
        // A closed chest: plain lid, brass bands and a lock.
        const base = [[-19, -1], [-19, -17], [19, -17], [19, -1]], lid = [[-19, -17], [-17, -27], [17, -27], [19, -17]];
        g.poly(base, ink); g.line(closed(base), rim, 1.8);
        g.poly(lid, ink); g.line(closed(lid), rim, 1.8);
        g.line([[-8, -27], [-8, -1]], brass, 1.5); g.line([[8, -27], [8, -1]], brass, 1.5);
        g.disc(0, -15, 2.4, brass);
        return;
      }
      // Awake the lid yawns open on a row of teeth and a pair of eyes; short legs crouch, then stretch in the air.
      const air = !m.grounded, squash = air ? 0 : Math.abs(Math.sin(t * 6)) * 1.5, yawn = air ? 12 : 7 + Math.sin(t * 5) * 2;
      for (const k of [-1, 1]) {
        const leg = [[k * 12, -4 - squash], [k * 16, air ? 4 : 0]];
        g.line(leg, ink, 4.5); g.line(leg, rim, 1.4);
      }
      const base = [[-19, -4 - squash], [-19, -18], [19, -18], [19, -4 - squash]];
      g.poly(base, ink); g.line(closed(base), rim, 1.8);
      g.line([[-8, -18], [-8, -5 - squash]], brass, 1.4); g.line([[8, -18], [8, -5 - squash]], brass, 1.4);
      const mouth = [[-17, -18], [-12, -18 - yawn * .6], [-6, -18], [0, -18 - yawn * .6], [6, -18], [12, -18 - yawn * .6], [17, -18]];
      g.line(mouth, rose, 1.5);
      const lid = [[-19, -18 - yawn], [-17, -26 - yawn], [17, -26 - yawn], [19, -18 - yawn]];
      g.poly(lid, ink); g.line(closed(lid), rim, 1.8);
      g.beam([[-9, -22 - yawn], [-5, -22 - yawn]], eye, 2); g.beam([[5, -22 - yawn], [9, -22 - yawn]], eye, 2);
      if (m.hp === 1) g.line([[-14, -16], [-8, -11], [-12, -8], [-5, -5]], eye, 1.1);
      if (hurt) {
        const u = 1 - m.hurtTicks / mi.hurtTicks;
        for (let i = 0; i < 4; i++) g.line([[-14 + i * 9 * u, -28 - u * (i - 1) * 8], [-10 + i * 9 * u, -27 - u * (i - 1) * 8]], eye, 1.5, 1 - u);
      }
    },
    // A mimic needs ground the courier can stand on within its waking reach: across `wakeX`, and with his centre within `wakeY`
    // of its own, whether he stands or crouches there.
    check(level, entity) {
      const centre = entity.y - mi.height / 2;
      const near = VesperPlay.compile(level).surfaces.some(f => f.x2 >= entity.x - mi.wakeX && f.x1 <= entity.x + mi.wakeX &&
        [level.bodyHeight, level.crouchHeight].some(h => Math.abs((f.y - h / 2) - centre) <= mi.wakeY));
      return near ? [] : [{code: 'out-of-reach', entity: entity.id, x: entity.x, y: entity.y,
        message: 'A mimic has no ground within its waking reach, so it will never wake.'}];
    },
  };
  // The Hollow: the card is the grave it rises from. While the courier is within `range` across, the grave counts down (the first
  // time `firstDelay` plus an id-derived 0 to `firstSpread` - 1 ticks, every later time `cooldown`; ticks out of range do not
  // count), then a hollow rises for `riseTicks` ticks, standing still, harmless and unhittable for the first `hiddenTicks`.
  // It then walks at `speed` the way the courier was when it rose, turns at walls and walks off ledges. A fall out of the level or
  // more than `despawn` px from the courier (also while rising) removes it, a hit defeats it; either way the grave waits again.
  //   state  'grave' | 'rise' | 'walk'     timer  ticks left on the countdown (grave) or the rise (rise)
  //   `x` the middle, `y` the feet; the grave is at `homeX`, `homeY`. `deadTicks`, `deadX`, `deadY`, `deadFace` are for the burst.
  const hollowTuning = Object.freeze({width: 30, height: 70, hp: 1, range: 400, firstDelay: 30, firstSpread: 60, riseTicks: 40,
    hiddenTicks: 20, speed: 1.25, despawn: 600, cooldown: 120, deathTicks: 30});
  const hl = hollowTuning;
  // Back to a grave at home, waiting out `wait` in-range ticks.
  function bury(m, wait) {
    Object.assign(m, {state: 'grave', timer: wait, x: m.homeX, y: m.homeY, vx: 0, vy: 0, grounded: true, face: m.homeFace});
  }
  const hollowUp = m => m.state === 'walk' || (m.state === 'rise' && m.timer <= hl.riseTicks - hl.hiddenTicks);
  const hollow = {
    id: 'hollow',
    label: 'Hollow',
    explain: 'A grave that lets a hollow rise when the courier comes near. It stands up slowly, harmless for a moment, then shuffles the way he was, turning at walls and walking off ledges. One hit lays it down, and the grave rises again after a while. Touching it is caught.',
    placement: 'ground',
    tuning: hollowTuning,
    box: e => ({x: e.x - hl.width / 2, y: e.y - hl.height, w: hl.width, h: hl.height}),
    create(entity) {
      return {id: entity.id, card: 'hollow', x: entity.x, y: entity.y, homeX: entity.x, homeY: entity.y, vx: 0, vy: 0, face: entity.face ?? 1,
        homeFace: entity.face ?? 1, grounded: true, state: 'grave', timer: hl.firstDelay + kit.hash(entity.id, 0) % hl.firstSpread,
        hp: hl.hp, hurtTicks: 0, deadTicks: 0, deadX: entity.x, deadY: entity.y, deadFace: entity.face ?? 1};
    },
    step(s, m) {
      if (m.deadTicks) m.deadTicks--;
      const p = s.player;
      if (m.state === 'grave') {
        if (Math.abs(p.x - m.homeX) > hl.range || --m.timer > 0) return;
        m.state = 'rise'; m.timer = hl.riseTicks; m.face = p.x >= m.x ? 1 : -1;
        cue(s, 'enemy-wake', m.x, m.y - hl.height / 2, .8, .9);
        return;
      }
      if (m.state === 'rise') {
        if (--m.timer <= 0) m.state = 'walk';
      } else {
        m.vx = m.face * hl.speed;
        const r = kit.body(s, m, {half: hl.width / 2, height: hl.height});
        m.grounded = r.grounded;
        if (r.wall) m.face = -r.wall;
        if (r.fell) {bury(m, hl.cooldown); return;}
      }
      if (Math.abs(m.x - p.x) > hl.despawn) bury(m, hl.cooldown);
    },
    hitBox: m => hollowUp(m) ? {x1: m.x - hl.width / 2, y1: m.y - hl.height, x2: m.x + hl.width / 2, y2: m.y} : null,
    hurt(s, m, shot) {
      cue(s, 'break-scarab', m.x, shot.up ? m.y - hl.height : shot.y, .85, .95);
      Object.assign(m, {deadTicks: hl.deathTicks, deadX: m.x, deadY: m.y, deadFace: m.face});
      bury(m, hl.cooldown);
    },
    contact(s, m) {
      const p = s.player;
      if (hollowUp(m) && Math.abs(m.x - p.x) < hl.width / 2 + s.level.bodyHalfWidth && p.y > m.y - hl.height && p.y - p.bodyHeight < m.y) {
        cue(s, 'hit-censer', p.x, p.y, .85, .82);
        return true;
      }
      return false;
    },
    draw(d, m, cam, t) {
      const {local, visible, closed, shadow} = VesperPlayArt.kit;
      const ink = '#211d30', bone = '#b9c3d6', dim = '#6c7a92', eye = '#fff0bd', lilac = '#a98ce0';
      if (visible(m.homeX - cam, 60)) {
        // The grave: a low mound with a leaning stone at its head.
        const g = local(d, m.homeX - cam, m.homeY, m.homeFace);
        g.poly([[-20, 1], [-12, -1], [14, -1], [22, 1], [12, 3], [-14, 3]], shadow);
        const mound = [[-18, 0], [-12, -7], [0, -9], [12, -7], [18, 0]];
        g.poly(mound, ink); g.line(closed(mound), dim, 1.6);
        const stone = [[-3, -8], [-4, -22], [1, -27], [7, -23], [6, -8]];
        g.poly(stone, ink); g.line(closed(stone), bone, 1.6);
        g.line([[1, -22], [1, -14]], dim, 1.2); g.line([[-2, -19], [4, -19]], dim, 1.2);
      }
      if (m.deadTicks > 0 && visible(m.deadX - cam, 60)) {
        const g = local(d, m.deadX - cam, m.deadY, m.deadFace), u = 1 - m.deadTicks / hl.deathTicks;
        for (let i = 0; i < 9; i++) {
          const dx = (i - 4) * 6 * u, y = -35 - Math.sin(Math.PI * u) * (12 + (i * 17 % 30)) + 30 * u;
          g.line([[dx - 2, y], [dx + 2, y + (i % 3) - 1]], i % 2 ? lilac : bone, 1.8, (1 - u) ** .65);
        }
      }
      if (m.state === 'grave' || !visible(m.x - cam, 60)) return;
      // Rising it climbs out of the ground: only the part above `lift` shows, drawn smaller and lower the nearer the start.
      const up = m.state === 'rise' ? 1 - m.timer / hl.riseTicks : 1;
      const g = local(d, m.x - cam, m.y, m.face), gait = m.state === 'walk' ? Math.sin(t * 4) : 0, sway = gait * 2;
      const rise = Math.max(.15, up), top = -62 * rise;
      // The body ends above the feet once the legs show, and the legs are drawn after it so the gait stays visible.
      const legs = up >= .6, hem = legs ? -14 : -4;
      const body = [[-10, hem], [-12 + sway * .3, top * .55], [-8 + sway * .3, top], [8 + sway, top], [12 + sway, top * .55], [10, hem]];
      g.poly(body, ink); g.line(closed(body), bone, 1.7);
      g.line([[-8, top * .4], [8, top * .55]], dim, 1.2);
      if (legs) {
        for (const k of [-1, 1]) {
          const foot = k * (5 + gait * 3), leg = [[k * 5, -15], [foot, -3 - Math.max(0, -k * gait) * 3]];
          g.line(leg, ink, 5); g.line(leg, dim, 1.4);
        }
      }
      if (up > .45) {
        const hy = top - 4;
        g.poly([[-7 + sway, hy + 8], [-8 + sway, hy - 2], [0 + sway, hy - 8], [8 + sway, hy - 2], [7 + sway, hy + 8]], ink);
        g.beam([[1 + sway, hy], [6 + sway, hy]], eye, 2); g.beam([[-5 + sway, hy], [-2 + sway, hy]], eye, 2);
      }
      // Arms hang forward, lifted a little as it walks.
      if (up > .75) g.line([[6, top + 14], [18 + sway, top + 22 + gait * 2], [24 + sway, top + 30]], dim, 2);
    },
    // A grave needs ground under it for the hollow to stand and walk on.
    check(level, entity) {
      const there = VesperPlay.compile(level).surfaces.some(f => entity.x >= f.x1 && entity.x <= f.x2 && Math.abs(f.y - entity.y) <= 1);
      return there ? [] : [{code: 'no-ground', entity: entity.id, x: entity.x, y: entity.y,
        message: 'A grave has no ground under it, so a hollow that rises would only fall.'}];
    },
  };
  // The Thief: a harmless sneak that sits until the courier is within `wake` across (centres, 400 counts), then runs away from the
  // side he is on at `speed`, turning only at walls, running off ledges and falling. Further than `gone` from the courier, or below
  // the level, it has escaped: it is gone (hp 0, so no minimap dot and no hit box) until the courier respawns. One hit defeats it, in
  // any state it can be hit. A defeated thief leaves a Pilgrim's badge in `drop` {id, x, y} (id `<thief id>-badge`) on the first floor
  // at or below its feet at its own x, or at the last ground it stood on when nothing lies below. The instance keeps stepping after
  // its death to hand out the badge like a placed one (grounded courier on its y within `reach`); the finish bell does not count it.
  //   state  'perch' | 'run' | 'gone' | 'dead'     `x` the middle, `y` the feet     lastX, lastY  the last ground it stood on
  const thiefTuning = Object.freeze({width: 30, height: 60, hp: 1, wake: 400, speed: 8.8, gone: 500, reach: 16, deathTicks: 30});
  const th = thiefTuning;
  const thief = {
    id: 'thief',
    label: 'Thief',
    explain: 'A harmless sneak that sits still until the courier comes near, then bolts away from him, turning only at walls and running off ledges. Faster than a walking courier, so only a throw from close by catches it before it is gone until the next respawn, or one cornered by a wall close behind it (the knife reaches about 90 px, the spear about 270). A hit leaves a Pilgrim\'s badge on the ground; it does not count at the finish bell.',
    placement: 'ground',
    tuning: thiefTuning,
    create(entity) {
      return {id: entity.id, card: 'thief', x: entity.x, y: entity.y, homeX: entity.x, homeY: entity.y, vx: 0, vy: 0, face: entity.face ?? 1,
        grounded: true, state: 'perch', hp: th.hp, deadTicks: 0, lastX: entity.x, lastY: entity.y, drop: null};
    },
    step(s, m) {
      if (m.state === 'dead') {
        if (m.deadTicks) m.deadTicks--;
        const p = s.player, d = m.drop;
        if (d && s.found.includes(d.id)) m.drop = null;
        else if (d && p.grounded && p.y === d.y && Math.abs(p.x - d.x) <= th.reach) {
          s.found.push(d.id); m.drop = null;
          // Velocity .72 and rate 1.45 mirror the pilgrim keepsake pickup in play.js.
          cue(s, 'bell-greeting', d.x, d.y - 20, .72, 1.45);
        }
        return;
      }
      if (m.state === 'gone') return;
      const p = s.player;
      if (m.state === 'perch') {
        if (Math.abs(p.x - m.x) > th.wake) return;
        m.state = 'run'; m.face = p.x >= m.x ? -1 : 1;
        cue(s, 'step-stone', m.x, m.y, .7, 1.1);
      }
      m.vx = m.face * th.speed;
      const r = kit.body(s, m, {half: th.width / 2, height: th.height});
      m.grounded = r.grounded;
      if (r.grounded) {m.lastX = m.x; m.lastY = m.y;}
      if (r.wall) m.face = -r.wall;
      if (r.fell || Math.abs(m.x - p.x) > th.gone) {m.state = 'gone'; m.hp = 0; m.vx = 0; m.vy = 0;}
    },
    hitBox: m => m.hp > 0 ? {x1: m.x - th.width / 2, y1: m.y - th.height, x2: m.x + th.width / 2, y2: m.y} : null,
    hurt(s, m, shot) {
      cue(s, 'break-scarab', m.x, shot.up ? m.y - th.height : shot.y, .85, 1.05);
      m.hp = 0; m.state = 'dead'; m.deadTicks = th.deathTicks; m.vx = 0; m.vy = 0;
      const id = m.id + '-badge';
      if (s.found.includes(id)) return;
      // The first floor at or below the feet at its own x; over a pit, the last ground it stood on.
      let floor = null;
      for (const f of s.compiled.walkable[s.bridgeTicks] ?? s.compiled.surfaces) {
        if (inside(m.x, f) && f.y >= m.y && (!floor || f.y < floor.y)) floor = f;
      }
      m.drop = floor ? {id, x: m.x, y: floor.y} : {id, x: m.lastX, y: m.lastY};
      cue(s, 'lantern-lift', m.drop.x, m.drop.y - 20, .6, 1.3);
    },
    contact: () => false,
    draw(d, m, cam, t) {
      const {local, visible, closed, shadow, pilgrimBadge} = VesperPlayArt.kit;
      if (m.drop && visible(m.drop.x - cam, 35)) pilgrimBadge(d, m.drop.x - cam, m.drop.y - 23 + Math.sin(t * 2.7) * 1.3);
      if (!visible(m.x - cam, 60)) return;
      const ink = '#211d30', cloth = '#6c7a92', rim = '#b9c3d6', eye = '#fff0bd', brass = '#d4a76a';
      const g = local(d, m.x - cam, m.y, m.face);
      if (m.state === 'dead') {
        if (m.deadTicks <= 0) return;
        const u = 1 - m.deadTicks / th.deathTicks;
        for (let i = 0; i < 9; i++) {
          const dx = (i - 4) * 7 * u, y = -30 - Math.sin(Math.PI * u) * (14 + (i * 17 % 30)) + 28 * u;
          g.line([[dx - 2, y], [dx + 2, y + (i % 3) - 1]], i % 2 ? brass : cloth, 1.8, (1 - u) ** .65);
        }
        return;
      }
      if (m.state === 'gone') return;
      // Hooded and bent over a sack: crouched on the perch, stretched out and lunging as it runs.
      const run = m.state === 'run', gait = run ? Math.sin(t * 16) : 0, lean = run ? 7 : 0, bob = run ? Math.abs(gait) * 2 : Math.sin(t * 2) * .8;
      g.poly([[-20, 1], [-12, -1], [14, -1], [22, 1], [12, 3], [-14, 3]], shadow);
      for (const k of [-1, 1]) {
        const foot = k * (run ? 9 : 4) * (run ? gait : 1), lift = run ? Math.max(0, -k * gait) * 6 : 0;
        const leg = [[k * 4, -22 - bob], [foot, -12 - lift], [foot + 3, -2 - lift]];
        g.line(leg, ink, 5); g.line(leg, k === 1 ? rim : cloth, 1.4);
      }
      const body = [[-9, -22 - bob], [-10 + lean * .4, -42 - bob], [-4 + lean, -52 - bob], [6 + lean, -50 - bob], [9 + lean * .6, -34 - bob], [8, -22 - bob]];
      g.poly(body, ink); g.line(closed(body), rim, 1.7);
      const hood = [[-6 + lean, -50 - bob], [-6 + lean, -58 - bob], [1 + lean, -62 - bob], [8 + lean, -57 - bob], [7 + lean, -49 - bob]];
      g.poly(hood, ink); g.line(closed(hood), rim, 1.6);
      g.beam([[3 + lean, -56 - bob], [6 + lean, -56 - bob]], eye, 2);
      const sack = [[-8, -30 - bob], [-17, -28 - bob], [-19, -18 - bob], [-12, -14 - bob], [-6, -22 - bob]];
      g.poly(sack, ink); g.line(closed(sack), brass, 1.5);
      g.line([[-9, -32 - bob], [-4, -42 - bob]], brass, 1.2);
    },
    // A thief is a free badge when it has no room to flee: walls rising across its body less than `gone` apart on either side of
    // it keep it within the courier's reach. Every thief is noted: its badge is picked up like a placed one, and not counted at the bell.
    check(level, entity) {
      const found = [{code: 'badge', entity: entity.id, x: entity.x, y: entity.y, severity: 'info',
        message: 'A thief drops a Pilgrim\'s badge when it is hit. Pick it up like a placed badge; it does not count at the finish bell.'}];
      let left = -Infinity, right = Infinity;
      for (const f of VesperPlay.compile(level).solids) {
        if (!(f.y < entity.y && entity.y - th.height < f.bottom)) continue;
        if (f.x2 <= entity.x) left = Math.max(left, f.x2);
        else if (f.x1 >= entity.x) right = Math.min(right, f.x1);
      }
      if (right - left < th.gone) found.push({code: 'boxed-in', entity: entity.id, x: entity.x, y: entity.y,
        message: 'A thief is boxed in by walls less than ' + th.gone + ' px apart, so it cannot get away: it is a free badge.'});
      return found;
    },
  };
  // The Ember censer: a brass urn that works while the courier is within `range` across (he leaves and it shuts, its cycle starting
  // over). One cycle is closed, opening, open, closing (tick counts in the tuning). At the start of the open phase and again every
  // `throwEvery` ticks of it, it throws an ember. Its body never hurts and a hit while it is not open is stopped (the shot is spent
  // by play.js, nothing else happens but a cue and a short `blocked` flag for the drawing). Three hits while open put it out.
  // Embers live in the instance: `embers` is a list of {x, y, vx, vy}, x and y the middle of a `ember` px square. One leaves the top
  // centre of the urn at `launch` px/tick upward, falls under gravity and goes sideways at a speed chosen so that it is at the
  // courier's x when it has come back to the height of his feet at the throw (limited to `maxSide`; `arcTicks` ticks when that
  // height is above the top of the arc). It is gone on touching the courier, on stone (a shelf is not stone) and outside the level.
  // It keeps flying after its censer is defeated.
  //   phase  'closed' | 'opening' | 'open' | 'closing'     ticks  ticks the phase has lasted
  const censerTuning = Object.freeze({width: 40, height: 50, hp: 3, range: 800, closedTicks: 120, openingTicks: 20, openTicks: 60,
    closingTicks: 20, throwEvery: 30, ember: 15, launch: 8.75, gravity, maxFall, maxSide: 7.5, arcTicks: 48, blockedTicks: 10,
    hurtTicks: 18, deathTicks: 30});
  const ce = censerTuning;
  const cycle = {closed: ['opening', ce.closedTicks], opening: ['open', ce.openingTicks], open: ['closing', ce.openTicks], closing: ['closed', ce.closingTicks]};
  // Ticks an ember takes to come back down to `drop` px below the point it was thrown from (negative: above it).
  // Note: flyEmbers removes an ember on the ground one tick before it reaches the aimed feet height (its box already overlaps the
  // ground then), which moves the landing by at most one tick of sideways speed (<= 7.5 px), inside the touch reach.
  function flightTicks(drop) {
    let y = 0, v = -ce.launch, top = 0;
    const falling = [];
    for (let k = 1; k <= 200; k++) {
      v = Math.min(v + ce.gravity, ce.maxFall); y += v; top = Math.min(top, y);
      if (v > 0 && y >= drop) falling.push(k);
    }
    return drop < top || !falling.length ? ce.arcTicks : falling[0];
  }
  function throwEmber(s, m) {
    const p = s.player, ticks = flightTicks(p.y - (m.y - ce.height));
    m.embers.push({x: m.x, y: m.y - ce.height, vx: clamp((p.x - m.x) / ticks, -ce.maxSide, ce.maxSide), vy: -ce.launch});
    cue(s, 'throw-grenade', m.x, m.y - ce.height, .9);
  }
  function flyEmbers(s, m) {
    const r = ce.ember / 2, level = s.level;
    m.embers = m.embers.filter(e => {
      e.vy = Math.min(e.vy + ce.gravity, ce.maxFall); e.x += e.vx; e.y += e.vy;
      if (e.x < 0 || e.x > level.width || e.y > level.fallY) return false;
      return !kit.hitsStone(s, {x1: e.x - r, y1: e.y - r, x2: e.x + r, y2: e.y + r});
    });
  }
  const emberCenser = {
    id: 'censer',
    label: 'Ember censer',
    explain: 'A brass urn that wakes when the courier is within 800 px and keeps a slow beat: shut, opening, open, closing. While open it lobs two embers in a high arc. One aimed at a courier closer than about 250 px lands where he stood; a farther one is cut short by the speed cap and lands about 250 px in front of the urn, which is exactly where someone walking up to it arrives. The urn itself is harmless, but its mouth is dangerous while the lid is open, because a fresh ember leaves it there. A hit while it is shut is stopped. Three hits while open put it out; embers already in the air still fall.',
    placement: 'ground',
    tuning: censerTuning,
    create(entity) {
      return {id: entity.id, card: 'censer', x: entity.x, y: entity.y, face: entity.face ?? 1, phase: 'closed', ticks: 0, hp: ce.hp,
        hurtTicks: 0, deadTicks: 0, blocked: 0, embers: []};
    },
    step(s, m) {
      flyEmbers(s, m);
      if (m.blocked) m.blocked--;
      if (m.hp <= 0) {if (m.deadTicks) m.deadTicks--; return;}
      if (m.hurtTicks) m.hurtTicks--;
      const p = s.player;
      if (Math.abs(p.x - m.x) > ce.range) {m.phase = 'closed'; m.ticks = 0; return;}
      m.face = p.x >= m.x ? 1 : -1;
      const [next, length] = cycle[m.phase];
      if (++m.ticks < length) {
        if (m.phase === 'open' && m.ticks % ce.throwEvery === 0) throwEmber(s, m);
        return;
      }
      m.phase = next; m.ticks = 0;
      if (next === 'open') {throwEmber(s, m); cue(s, 'enemy-wake', m.x, m.y - ce.height / 2, .85, .8);}
    },
    hitBox: m => m.hp > 0 ? {x1: m.x - ce.width / 2, y1: m.y - ce.height, x2: m.x + ce.width / 2, y2: m.y} : null,
    hurt(s, m, shot) {
      const at = shot.up ? m.y - ce.height : shot.y;
      if (m.phase !== 'open') {m.blocked = ce.blockedTicks; cue(s, 'debris-stone', m.x, at, .85, .9); return;}
      m.hp--; m.hurtTicks = m.hp ? ce.hurtTicks : 0; m.deadTicks = m.hp ? 0 : ce.deathTicks;
      cue(s, m.hp ? 'hit-censer' : 'break-scarab', m.x, at, .9, m.hp ? .8 : .85);
    },
    // The body is harmless; an ember that touches the courier is caught and spent.
    contact(s, m) {
      const p = s.player, r = ce.ember / 2, reach = r + s.level.bodyHalfWidth;
      const i = m.embers.findIndex(e => Math.abs(e.x - p.x) < reach && e.y + r > p.y - p.bodyHeight && e.y - r < p.y);
      if (i < 0) return false;
      const [e] = m.embers.splice(i, 1);
      cue(s, 'hit-censer', e.x, e.y, .85, .82);
      return true;
    },
    draw(d, m, cam, t) {
      const {local, visible, closed, shadow} = VesperPlayArt.kit;
      const ink = '#211d30', brass = '#d4a76a', dim = '#6c7a92', eye = '#fff0bd', flame = '#ffbd73', glow = '#d8724c';
      for (const e of m.embers) {
        if (!visible(e.x - cam, 30)) continue;
        const g = local(d, e.x - cam, e.y), spin = t * 9;
        g.line([[-e.vx * 2.6, -e.vy * 2.6], [-e.vx * 1.2, -e.vy * 1.2]], glow, 3, .35);
        const core = [[Math.cos(spin) * 8, Math.sin(spin) * 8], [Math.cos(spin + 1.9) * 6, Math.sin(spin + 1.9) * 6],
          [Math.cos(spin + 3.6) * 8, Math.sin(spin + 3.6) * 8], [Math.cos(spin + 5.1) * 6, Math.sin(spin + 5.1) * 6]];
        g.poly(core, glow); g.line(closed(core), flame, 1.5);
        g.disc(0, 0, 2.2, eye);
      }
      if (!visible(m.x - cam, 60)) return;
      const g = local(d, m.x - cam, m.y, m.face);
      if (m.hp <= 0) {
        if (m.deadTicks <= 0) return;
        const u = 1 - m.deadTicks / ce.deathTicks;
        for (let i = 0; i < 10; i++) {
          const dx = (i - 5) * 7 * u, y = -25 - Math.sin(Math.PI * u) * (14 + (i * 17 % 30)) + 28 * u;
          g.line([[dx - 2, y], [dx + 2, y + (i % 3) - 1]], i % 2 ? flame : brass, 1.8, (1 - u) ** .65);
        }
        return;
      }
      // How far the lid stands open: 0 shut, 1 wide.
      const lift = m.phase === 'opening' ? m.ticks / ce.openingTicks : m.phase === 'open' ? 1 : m.phase === 'closing' ? 1 - m.ticks / ce.closingTicks : 0;
      const hurt = m.hurtTicks > 0, rim = hurt ? eye : brass, shake = m.blocked ? Math.sin(m.blocked * 2.4) * 1.6 : 0;
      g.poly([[-24, 1], [-15, -1], [16, -1], [26, 1], [15, 3], [-16, 3]], shadow);
      g.line([[-12, -1], [-9, -9]], dim, 2.4); g.line([[12, -1], [9, -9]], dim, 2.4);
      const urn = [[-12 + shake, -9], [-18 + shake, -24], [-15 + shake, -38], [15 + shake, -38], [18 + shake, -24], [12 + shake, -9]];
      g.poly(urn, ink); g.line(closed(urn), rim, 1.9);
      g.line([[-16 + shake, -24], [16 + shake, -24]], dim, 1.3);
      g.line([[-6 + shake, -17], [0 + shake, -20], [6 + shake, -17]], dim, 1.2);
      if (m.hp <= 2) g.line([[-12 + shake, -35], [-7 + shake, -30], [-10 + shake, -27], [-5 + shake, -22]], eye, 1.2);
      if (lift > 0) {
        // The bed of embers glows through the gap and the lid tilts up on its hinge.
        g.beam([[-12, -38], [-4 + Math.sin(t * 11) * 2, -38 - 8 * lift], [4, -38 - 11 * lift], [12, -38]], flame, 2, .5 + .5 * lift);
        g.disc(0, -38, 3 + 4 * lift, glow, .5 * lift);
      }
      const lid = [[-16 + shake, -38], [-10 + shake, -46 - 8 * lift], [0 + shake, -50 - 10 * lift], [10 + shake, -46 - 8 * lift], [16 + shake, -38]];
      if (lift > 0) lid.forEach((q, i) => {q[0] += lift * (i - 2) * 3.5; q[1] -= lift * 5;});
      g.poly(lid, ink); g.line(closed(lid), rim, 1.8);
      g.beam([[-2 + shake, -52 - 10 * lift], [2 + shake, -52 - 10 * lift]], eye, 2);
      if (m.blocked) {
        const u = 1 - m.blocked / ce.blockedTicks;
        for (let i = 0; i < 3; i++) g.line([[14 + i * 5 * u, -30 - i * 5], [19 + i * 5 * u, -30 - i * 5 - 2]], eye, 1.5, 1 - u);
      }
      if (hurt) {
        const u = 1 - m.hurtTicks / ce.hurtTicks;
        for (let i = 0; i < 4; i++) g.line([[-18 + i * 8 * u, -40 - u * (i - 1) * 9], [-14 + i * 8 * u, -39 - u * (i - 1) * 9]], eye, 1.6, 1 - u);
      }
    },
    // A censer needs ground under it to stand on; its body never hurts, so nothing else can go wrong with it.
    check(level, entity) {
      const there = VesperPlay.compile(level).surfaces.some(f => entity.x >= f.x1 && entity.x <= f.x2 && Math.abs(f.y - entity.y) <= 1);
      return there ? [] : [{code: 'no-ground', entity: entity.id, x: entity.x, y: entity.y,
        message: 'An ember censer has no ground under it, so it would hang in the air.'}];
    },
  };
  // The Spire Fiend: a flier that ignores stone. It sits on its perch until the courier is within `wake` across (centres, 400
  // counts), then hovers with its centre `hoverAbove` over his head and `hoverBeside` to the side it is on (the side flips when it
  // crosses him), at most `hoverSpeed` per axis. After a countdown of `diveMin` plus the id hash modulo `diveSpread` hover ticks
  // (dodge, recover and dazed ticks do not count) it winds up for `windup` ticks, still, marking the courier's centre; then it dives
  // at the mark at `diveSpeed` on the larger axis for at most `diveTicks` ticks, or until a step reaches the mark (within `diveSpeed`
  // on both axes); then it hangs dazed and still for `dazed` ticks, recovers (one tick of hover movement) and hovers again.
  // The countdown is drawn when it leaves the perch and after every daze, from the id and a counter of draws (`dives`).
  // Dodge: in hover or recover with `cooldown` 0, a knife or spear in `s.shots` that is within `dodgeRange` on both axes (centres)
  // and flies sideways towards it starts a dodge of `dodgeTicks` ticks at `dodgeSpeed`: straight up when the shot is at or below the
  // fiend's centre, else sideways away from it; then `dodgeCooldown` ticks must pass. A straight-up throw is never dodged. The card
  // runs before the shots move, so it sees a shot where it was thrown or left on the last tick. Touch always hurts, in every state.
  //   state  'perch' | 'hover' | 'dodge' | 'windup' | 'dive' | 'dazed' | 'recover'     `x`, `y` the middle of the body
  //   face   the way it looks, towards the courier (the side it is on is the other way)   timer  ticks left of dodge, windup, dive, daze
  //   aimX, aimY  the velocity it keeps in a dive or a dodge     targetX, targetY  the mark of the dive
  const fiendTuning = Object.freeze({width: 40, height: 45, hp: 5, wake: 400, hoverAbove: 140, hoverBeside: 160, hoverSpeed: 8.8,
    diveMin: 100, diveSpread: 60, windup: 36, diveSpeed: 12.5, diveTicks: 40, dazed: 60, dodgeRange: 140, dodgeSpeed: 10,
    dodgeTicks: 12, dodgeCooldown: 40, hurtTicks: 18, deathTicks: 30});
  const fi = fiendTuning;
  // The counter goes into the hashed text, not the salt: the salt of kit.hash is cut to an integer.
  const drawCountdown = m => {m.countdown = fi.diveMin + kit.hash(m.id + 'dive', m.dives++) % fi.diveSpread;};
  const flyBy = (m, dx, dy, speed) => {
    m.vx = clamp(dx, -speed, speed); m.vy = clamp(dy, -speed, speed);
    m.x += m.vx; m.y += m.vy;
  };
  const fiendBox = m => ({x1: m.x - fi.width / 2, y1: m.y - fi.height / 2, x2: m.x + fi.width / 2, y2: m.y + fi.height / 2});
  const fiend = {
    id: 'fiend',
    label: 'Spire fiend',
    explain: 'A winged fiend that perches until the courier is within 400 px, then hovers over his head, a little to one side, and now and then marks where he stands and dives there. It flies through stone, so walls give no cover; moving does. It hangs dazed after a dive, and that is the time to hit it. It sidesteps a knife or spear that comes at it sideways, but not one thrown straight up. Five hits put it out.',
    placement: 'air',
    tuning: fiendTuning,
    create(entity) {
      return {id: entity.id, card: 'fiend', x: entity.x, y: entity.y, homeX: entity.x, homeY: entity.y, vx: 0, vy: 0, face: entity.face ?? 1,
        state: 'perch', timer: 0, countdown: 0, cooldown: 0, dives: 0, targetX: 0, targetY: 0, aimX: 0, aimY: 0,
        hp: fi.hp, hurtTicks: 0, deadTicks: 0};
    },
    step(s, m) {
      if (m.hp <= 0) {if (m.deadTicks) m.deadTicks--; return;}
      if (m.hurtTicks) m.hurtTicks--;
      const p = s.player;
      m.vx = 0; m.vy = 0;
      if (m.cooldown) m.cooldown--;
      if (m.state === 'perch') {
        if (Math.abs(p.x - m.x) > fi.wake) return;
        m.state = 'hover'; drawCountdown(m);
        cue(s, 'enemy-wake', m.x, m.y, .9, .8);
      }
      if ((m.state === 'hover' || m.state === 'recover') && m.cooldown === 0) {
        const k = s.shots.find(k => !k.up && Math.abs(m.x - k.x) <= fi.dodgeRange && Math.abs(m.y - k.y) <= fi.dodgeRange && (m.x - k.x) * k.face > 0);
        if (k) {
          m.state = 'dodge'; m.timer = fi.dodgeTicks; m.cooldown = fi.dodgeCooldown;
          if (k.y >= m.y) {m.aimX = 0; m.aimY = -fi.dodgeSpeed;} else {m.aimX = (m.x > k.x ? 1 : -1) * fi.dodgeSpeed; m.aimY = 0;}
        }
      }
      switch (m.state) {
        case 'dodge':
          flyBy(m, m.aimX, m.aimY, fi.dodgeSpeed);
          if (--m.timer <= 0) m.state = 'hover';
          break;
        case 'windup':
          if (--m.timer <= 0) {
            const dx = m.targetX - m.x, dy = m.targetY - m.y, far = Math.max(Math.abs(dx), Math.abs(dy));
            m.aimX = far ? dx * fi.diveSpeed / far : 0; m.aimY = far ? dy * fi.diveSpeed / far : 0;
            m.state = 'dive'; m.timer = fi.diveTicks;
            cue(s, 'enemy-wake', m.x, m.y, 1.05, 1.55);
          }
          break;
        case 'dive': {
          const dx = m.targetX - m.x, dy = m.targetY - m.y;
          if (Math.max(Math.abs(dx), Math.abs(dy)) <= fi.diveSpeed) {
            flyBy(m, dx, dy, fi.diveSpeed);
            m.state = 'dazed'; m.timer = fi.dazed;
            cue(s, 'debris-stone', m.x, m.y, .8, .83);
          } else {
            flyBy(m, m.aimX, m.aimY, fi.diveSpeed);
            if (--m.timer <= 0) {m.state = 'dazed'; m.timer = fi.dazed;}
          }
          break;
        }
        case 'dazed':
          if (--m.timer <= 0) {m.state = 'recover'; drawCountdown(m);}
          break;
        default: {
          // hover and recover
          if (m.x !== p.x) m.face = m.x > p.x ? -1 : 1;
          flyBy(m, p.x - m.face * fi.hoverBeside - m.x, p.y - p.bodyHeight - fi.hoverAbove - m.y, fi.hoverSpeed);
          if (m.state === 'recover') m.state = 'hover';
          else if (--m.countdown <= 0) {
            m.state = 'windup'; m.timer = fi.windup;
            m.targetX = p.x; m.targetY = p.y - p.bodyHeight / 2;
            cue(s, 'toad-windup', m.x, m.y);
          }
        }
      }
    },
    hitBox: m => m.hp > 0 ? fiendBox(m) : null,
    hurt(s, m, shot) {
      m.hp--; m.hurtTicks = m.hp ? fi.hurtTicks : 0; m.deadTicks = m.hp ? 0 : fi.deathTicks;
      cue(s, m.hp ? 'hit-censer' : 'break-scarab', m.x, shot.up ? m.y - fi.height / 2 : shot.y, .9, m.hp ? .8 : .85);
    },
    // Touching it always hurts: its box against the courier's.
    contact(s, m) {
      const p = s.player, half = s.level.bodyHalfWidth;
      return m.hp > 0 && Math.abs(m.x - p.x) < fi.width / 2 + half && p.y > m.y - fi.height / 2 && p.y - p.bodyHeight < m.y + fi.height / 2;
    },
    draw(d, m, cam, t) {
      const {local, visible, closed} = VesperPlayArt.kit;
      if (!visible(m.x - cam, 80)) return;
      const ink = '#211d30', bone = '#c9c0d8', dim = '#6c7a92', eye = '#fff0bd', ember = '#ff8a5c', glow = '#d8724c';
      const g = local(d, m.x - cam, m.y, m.face);
      if (m.hp <= 0) {
        if (m.deadTicks <= 0) return;
        const u = 1 - m.deadTicks / fi.deathTicks;
        for (let i = 0; i < 10; i++) {
          const dx = (i - 5) * 7 * u, y = -Math.sin(Math.PI * u) * (14 + (i * 17 % 30)) + 30 * u;
          g.line([[dx - 2, y], [dx + 2, y + (i % 3) - 1]], i % 2 ? ember : bone, 1.8, (1 - u) ** .65);
        }
        return;
      }
      const st = m.state, fast = st === 'dive' || st === 'dodge';
      // Wings: folded on the perch and in the dive, a slow beat in hover, spread and shaking in the wind-up, drooping when dazed.
      const beat = st === 'perch' ? 0 : st === 'dive' ? -.9 : st === 'dazed' ? .8 : Math.sin(t * (st === 'dodge' ? 22 : st === 'windup' ? 30 : 9));
      const shake = st === 'windup' ? Math.sin(t * 60) * 1.4 : st === 'dazed' ? Math.sin(t * 9) * 1.2 : 0;
      const spread = st === 'perch' ? .35 : st === 'dive' ? .3 : 1;
      for (const side of [-1, 1]) {
        const lift = beat * 14 * spread;
        const wing = [[4, -4], [20 * spread + 4, -14 - lift], [38 * spread + 4, -10 - lift], [30 * spread, 4 - lift * .4], [16, 8]].map(([u, v]) => [u * side + shake, v]);
        g.poly(wing, ink); g.line(closed(wing), bone, 1.7);
        g.line([[8 * side + shake, -2], [26 * spread * side + shake, -9 - lift * .8], [34 * spread * side + shake, -9 - lift]], dim, 1.2);
      }
      const hurt = m.hurtTicks > 0, rim = hurt ? eye : bone;
      const body = [[-9 + shake, -2], [-12 + shake, -16], [0 + shake, -24], [12 + shake, -16], [9 + shake, -2], [0 + shake, 21]];
      g.poly(body, ink); g.line(closed(body), rim, 1.9);
      for (const side of [-1, 1]) g.line([[side * 7 + shake, -20], [side * 12 + shake, -33 - (st === 'windup' ? 3 : 0)], [side * 8 + shake, -37]], rim, 1.6);
      g.line([[-5 + shake, 5], [0 + shake, 12], [5 + shake, 5]], dim, 1.2);
      const eyeColor = st === 'windup' || fast ? ember : eye, size = st === 'windup' ? 2.8 + Math.sin(t * 40) * .6 : 2;
      g.beam([[-6 + shake, -13], [-2 + shake, -12]], eyeColor, size); g.beam([[2 + shake, -12], [6 + shake, -13]], eyeColor, size);
      if (st === 'windup') g.disc(shake, -12, 9, glow, .25 + .15 * Math.sin(t * 40));
      if (st === 'dazed') for (let i = 0; i < 3; i++) {
        const a = t * 5 + i * 2.1;
        g.line([[Math.cos(a) * 14 - 2, -40 + Math.sin(a) * 4], [Math.cos(a) * 14 + 2, -40 + Math.sin(a) * 4 - 1]], eye, 1.6);
      }
      if (st === 'dive') g.line([[-m.aimX * 2.2, -m.aimY * 2.2 - 6], [-m.aimX * .6, -m.aimY * .6 - 6]], glow, 3, .4);
      if (hurt) {
        const u = 1 - m.hurtTicks / fi.hurtTicks;
        for (let i = 0; i < 4; i++) g.line([[-14 + i * 9 * u, -30 - u * (i - 1) * 9], [-10 + i * 9 * u, -29 - u * (i - 1) * 9]], eye, 1.6, 1 - u);
      }
    },
    // A fiend flies through stone, but it needs air to start in: the perch must not lie in path stone or outside the level.
    check(level, entity) {
      const box = fiendBox(entity), where = {entity: entity.id, x: entity.x, y: entity.y};
      const found = [];
      if (entity.x < 0 || entity.x > level.width || entity.y > level.fallY || entity.y < VesperPlay.topOf(level)) found.push({code: 'off-level', ...where,
        message: 'A spire fiend perches outside the level.'});
      else if (VesperPlay.compile(level).solids.some(f => box.x2 > f.x1 && box.x1 < f.x2 && box.y2 > f.y && box.y1 < f.bottom)) found.push({code: 'in-stone', ...where,
        message: 'A spire fiend perches inside stone.'});
      return found;
    },
  };
  // The Scarab and the small scarab: one factory, two cards. A scarab patrols like the Guardian (turns at walls, at the end of its
  // stone and at its leash). When the courier is within sight it faces him, wakes and curls up for `curlTicks` ticks (the tell),
  // then rolls straight ahead at `rollSpeed` for at most `rollMax` px; it never re-aims and never rolls off its stone. A roll ends
  // at a wall (it hops back), at the end of its stone or at its longest distance, and it then lies on its back for `backTicks` ticks
  // and takes `riseTicks` to get up. A held jump clears it; touching it while it walks, curls or rolls is caught.
  // Sight is `sightAhead` px in the way it faces (`sightAheadLow` when the courier is crouched or sneaking) and `sightBehind` behind,
  // his middle within `sightY` px of its own, and never through stone. Shots are stopped while it is curled, rolling or rising
  // (`blocked` is a short flag for the drawing); a hit while it walks or lies on its back counts. On its back its box is
  // `backHeight` high, so a standing throw reaches it; walking it is `height` high, so only a crouched throw does.
  //   phase  'walk' | 'curl' | 'roll' | 'back' | 'rise'     phaseTicks  ticks the phase has lasted
  //   rolled  px rolled in the current roll   spin  px rolled in total   walked  px walked in total (both for the drawing)
  //   `x` is the middle of the body, `y` the feet; `vx`, `vy` and `grounded` belong to kit.body, and `vx` is set here every tick.
  const scarabColours = Object.freeze({ink: '#211d30', copper: '#c87f76', amber: '#ffc16d', eye: '#fff0bd'});
  // The shell in local units (feet at 0, 31 high), the radius of the disc it curls into and its eight points on that disc.
  const scarabRadius = 15.5;
  const upright = [[-20, -14], [-14, -24], [0, -31], [14, -24], [20, -14], [12, -4], [0, 0], [-12, -4]];
  const round8 = upright.map((_, i) => [scarabRadius * Math.cos(Math.PI + i * Math.PI / 4), -scarabRadius + scarabRadius * Math.sin(Math.PI + i * Math.PI / 4)]);
  function makeScarab(options) {
    const sc = Object.freeze({...options.tuning});
    const probe = 1, hopBack = 1.5, hopUp = 4;
    // Is there stone under the point `k` px beyond the leading edge of its feet?
    const groundBeyond = (s, m, k) => {
      const x = m.x + m.face * (sc.width / 2 + k);
      return s.compiled.walkable[s.bridgeTicks].some(f => x >= f.x1 && x <= f.x2 && f.y >= m.y && f.y <= m.y + probe);
    };
    const tall = m => m.phase === 'back' ? sc.backHeight : sc.height;
    const box = m => ({x1: m.x - sc.width / 2, y1: m.y - tall(m), x2: m.x + sc.width / 2, y2: m.y});
    function sees(s, m) {
      const p = s.player, front = (p.x - m.x) * m.face;
      if (front > (p.crouched || p.sneaking ? sc.sightAheadLow : sc.sightAhead) || front < -sc.sightBehind) return false;
      const mine = m.y - sc.height / 2, his = p.y - p.bodyHeight / 2;
      if (Math.abs(his - mine) > sc.sightY) return false;
      return !kit.hitsStone(s, {x1: Math.min(m.x, p.x), y1: Math.min(mine, his) - 1, x2: Math.max(m.x, p.x), y2: Math.max(mine, his) + 1});
    }
    const lie = (m, phase) => {m.phase = phase; m.phaseTicks = 0;};
    const card = {
      id: options.id,
      label: options.label,
      explain: options.explain,
      placement: 'ground',
      tuning: sc,
      create(entity) {
        return {id: entity.id, card: options.id, x: entity.x, y: entity.y, homeX: entity.x, homeY: entity.y, vx: 0, vy: 0, face: entity.face ?? 1,
          grounded: true, hp: sc.hp, hurtTicks: 0, deadTicks: 0, blocked: 0, phase: 'walk', phaseTicks: 0, rolled: 0, spin: 0, walked: 0};
      },
      step(s, m) {
        if (m.blocked) m.blocked--;
        if (m.hp <= 0) {if (m.deadTicks) m.deadTicks--; return;}
        if (m.hurtTicks) m.hurtTicks--;
        // Only the hop off a wall carries a speed of its own; every other tick sets `vx` here.
        if (!(m.phase === 'back' && !m.grounded)) m.vx = 0;
        const oldX = m.x, height = tall(m);
        let stopped = false;
        if (m.phase === 'walk') {
          if (sees(s, m)) {
            m.face = s.player.x >= m.x ? 1 : -1;
            cue(s, 'enemy-wake', m.x, m.y - sc.height / 2, .9);
            lie(m, 'curl');
          } else {
            if (m.grounded && !groundBeyond(s, m, probe)) m.face = -m.face;
            const off = m.x - m.homeX;
            if (off >= sc.leash) m.face = -1;
            else if (off <= -sc.leash) m.face = 1;
            m.vx = m.face * sc.speed;
          }
        } else if (m.phase === 'curl' && ++m.phaseTicks >= sc.curlTicks) {
          lie(m, 'roll'); m.rolled = 0;
        }
        if (m.phase === 'roll') {
          const left = Math.min(sc.rollSpeed, sc.rollMax - m.rolled);
          let go = 0;
          if (m.grounded) while (go < left && groundBeyond(s, m, go + 1)) go++;
          else go = left;
          stopped = go < left;
          m.vx = m.face * go;
        } else if (m.phase === 'back') {
          if (++m.phaseTicks >= sc.backTicks) lie(m, 'rise');
        } else if (m.phase === 'rise' && ++m.phaseTicks >= sc.riseTicks) {
          lie(m, 'walk');
        }
        const r = kit.body(s, m, {half: sc.width / 2, height});
        m.grounded = r.grounded;
        if (r.fell) {m.hp = 0; m.deadTicks = 0; return;}
        const moved = Math.abs(m.x - oldX);
        if (m.phase === 'walk') {
          m.walked += moved;
          if (r.wall) m.face = -r.wall;
        } else if (m.phase === 'roll') {
          m.rolled += moved; m.spin += moved;
          if (r.wall) {
            cue(s, 'debris-stone', m.x + m.face * sc.width / 2, m.y - sc.height / 2, .85, .9);
            lie(m, 'back');
            m.vx = -m.face * hopBack; m.vy = -hopUp; m.grounded = false;
          } else if (stopped || m.rolled >= sc.rollMax) {
            lie(m, 'back'); m.vx = 0;
          }
        }
        if (m.phase === 'back' && m.grounded) m.vx = 0;
      },
      hitBox: m => m.hp > 0 ? box(m) : null,
      hurt(s, m, shot) {
        const at = shot.up ? m.y - tall(m) : shot.y;
        if (m.phase === 'curl' || m.phase === 'roll' || m.phase === 'rise') {
          m.blocked = sc.blockedTicks;
          cue(s, 'debris-stone', m.x, at, .85, .9);
          return;
        }
        m.hp--; m.hurtTicks = m.hp ? sc.hurtTicks : 0; m.deadTicks = m.hp ? 0 : sc.deathTicks;
        cue(s, m.hp ? 'hit-censer' : 'break-scarab', m.x, at, .9, m.hp ? .8 : .85);
        if (m.hp && m.phase === 'walk') {m.face = s.player.x >= m.x ? 1 : -1; lie(m, 'curl');}
      },
      contact(s, m) {
        const p = s.player, b = box(m);
        if (m.hp > 0 && (m.phase === 'walk' || m.phase === 'curl' || m.phase === 'roll') &&
          Math.abs(m.x - p.x) < sc.width / 2 + s.level.bodyHalfWidth && p.y > b.y1 && p.y - p.bodyHeight < b.y2) {
          cue(s, 'hit-censer', p.x, p.y, .85, .82);
          return true;
        }
        return false;
      },
      // The film's scarab (action.js, the last branch of drawEnemy) as a card: an ink shell with an amber rim, copper seams, an eye beam and two
      // layers of legs, drawn through `local` at the card's scale with the feet on `y`. The legs step with `walked`; in `curl` the legs draw in
      // and the shell rounds into a disc; in `roll` the disc turns with `spin` (its tilt is the distance over the radius, about its own centre);
      // on its back the shell is upside down with the legs waving, shaking while `blocked` or hurt; `rise` turns it back over with a small hop.
      draw(d, m, cam) {
        const {local, visible, closed, shadow} = VesperPlayArt.kit;
        if (!visible(m.x - cam, 80)) return;
        const scale = sc.scale, x = m.x - cam;
        if (m.hp <= 0) {
          if (m.deadTicks <= 0) return;
          const g = local(d, x, m.y, m.face, scale), u = 1 - m.deadTicks / sc.deathTicks;
          for (let i = 0; i < 8; i++) {
            const dx = (i - 3.5) * 7 * u, y = -16 - Math.sin(Math.PI * u) * (10 + (i * 13 % 20)) + 16 * u;
            g.line([[dx - 2.5, y], [dx + 2.5, y + (i % 3) - 1]], i % 2 ? scarabColours.amber : scarabColours.copper, 2, (1 - u) ** .65);
          }
          return;
        }
        const hurt = m.hurtTicks > 0 && m.hurtTicks % 6 < 3, rim = hurt ? scarabColours.eye : scarabColours.amber;
        const shake = m.blocked || (m.hurtTicks && m.phase === 'back') ? ((m.blocked + m.hurtTicks) % 2 ? 1.5 : -1.5) : 0;
        const ground = local(d, x + shake, m.y, m.face, scale);
        ground.poly([[-24, 1], [-15, -1], [15, -1], [24, 1], [14, 3], [-15, 3]], shadow);
        if (m.phase === 'roll') {
          const g = local(d, x + shake, m.y - scarabRadius * scale, m.face, scale, m.spin / (scarabRadius * scale));
          const disc = Array.from({length: 14}, (_, i) => [scarabRadius * Math.cos(i * Math.PI / 7), scarabRadius * Math.sin(i * Math.PI / 7)]);
          g.poly(disc, scarabColours.ink); g.line(closed(disc), rim, 1.8);
          g.line([[-14, 0], [0, 3.5], [14, 0]], scarabColours.copper, 1.6);
          g.line([[0, -14], [0, 14]], scarabColours.copper, 1.35);
          g.line([[-9, -10], [-3, -3], [-9, 4]], scarabColours.copper, 1.2);
          g.beam([[8, -9], [12, -5], [13, -1]], scarabColours.eye, 2.2);
          return;
        }
        // The one shell and leg pose, turned over by `flip` (1 upright, -1 on its back) and rounded into a disc by `round` (0 to 1).
        const hub = -scarabRadius;
        let flip = 1, round = 0, legs = 1, wave = 0, lift = 0;
        if (m.phase === 'curl') {round = ease(Math.min(1, m.phaseTicks / sc.curlTicks)); legs = 1 - round;}
        else if (m.phase === 'back') {flip = -1; wave = m.phaseTicks * .45;}
        else if (m.phase === 'rise') {
          const u = Math.min(1, m.phaseTicks / sc.riseTicks);
          flip = -Math.cos(Math.PI * u); wave = m.phaseTicks * .45 * (1 - u); lift = -Math.sin(Math.PI * u) * 5;
        }
        const g = local(d, x + shake, m.y, m.face, scale);
        const at = ([u, v]) => [u, hub + flip * (v - hub) + lift];
        const stride = m.walked / 6;
        const drawLegs = () => {
          if (legs <= .1) return;
          for (const side of [-1, 1]) for (const layer of [0, 1]) {
            const phase = stride + layer * Math.PI + (side > 0 ? 0 : Math.PI / 2);
            const hip = [side * 8, -8], knee = [side * (16 + layer * 5), -6 - layer * 2];
            const waving = (1 - flip) / 2 * (8 + 6 * Math.sin(wave + side * 1.3 + layer * 2));
            const foot = [side * (20 + layer * 7) + (m.phase === 'walk' ? Math.sin(phase) * 3 : 0),
              -(m.phase === 'walk' ? Math.max(0, Math.cos(phase)) * 2.5 : 0) - waving];
            const draw = p => at([hip[0] + (p[0] - hip[0]) * legs, hip[1] + (p[1] - hip[1]) * legs]);
            g.line([at(hip), draw(knee), draw(foot)], layer ? scarabColours.copper : scarabColours.amber, 1.9);
          }
        };
        if (flip > 0) drawLegs();
        const shell = upright.map(([u, v], i) => at([u + (round8[i][0] - u) * round, v + (round8[i][1] - v) * round]));
        g.poly(shell, scarabColours.ink); g.line(closed(shell), rim, 1.8);
        // The seam down the back stays when it is a ball; the arcs and the eye beam go as it rounds.
        g.line([[0, -29], [0, -17], [0, -2]].map(at), scarabColours.copper, 1.35);
        if (round < .5) {
          g.line([[-14, -23], [0, -17], [14, -23]].map(at), scarabColours.copper, 1.8);
          if (flip > .3) g.beam([[3, -11], [8, -10], [14, -13]].map(at), scarabColours.eye, 2.35);
        }
        if (flip <= 0) drawLegs();
      },
      // It rolls along its stone: a stone shorter than 120 px gives it little room. (No stone at all is the builder's own finding.)
      check(level, entity) {
        const floor = VesperPlay.compile(level).surfaces.find(f => f.y === entity.y && entity.x >= f.x1 && entity.x <= f.x2);
        return floor && floor.x2 - floor.x1 < 120 ? [{code: 'short-stone', severity: 'info', entity: entity.id, x: entity.x, y: entity.y,
          message: 'A ' + options.label.toLowerCase() + ' stands on stone shorter than 120 px, so it has hardly any room to roll.'}] : [];
      },
    };
    return card;
  }
  const scarab = makeScarab({
    id: 'scarab',
    label: 'Scarab',
    explain: 'A beetle in a hard shell. When it sees the courier it curls up and rolls at him; throws glance off. Take a full jump over it: it ends on its back, and two hits there break it. Walking, it is low: crouch to throw.',
    tuning: {scale: 1.15, width: 46, height: 36, backHeight: 52, hp: 2, speed: 1.25, leash: 140, sightAhead: 300, sightAheadLow: 200, sightBehind: 90,
      sightY: 60, curlTicks: 30, rollSpeed: 7, rollMax: 420, backTicks: 90, riseTicks: 20, blockedTicks: 10, hurtTicks: 18, deathTicks: 35},
  });
  const scarablet = makeScarab({
    id: 'scarablet',
    label: 'Small scarab',
    explain: 'A young scarab, quicker and with a thinner shell. It rolls sooner and faster, and one hit breaks it when it walks or lies on its back.',
    tuning: {scale: .85, width: 34, height: 27, backHeight: 52, hp: 1, speed: 1.5, leash: 110, sightAhead: 260, sightAheadLow: 170, sightBehind: 90,
      sightY: 60, curlTicks: 24, rollSpeed: 8, rollMax: 360, backTicks: 70, riseTicks: 20, blockedTicks: 10, hurtTicks: 18, deathTicks: 35},
  });

  // The Bell Warden: the boss of the Bell tower, ported from the prototype's boss (lengths times 2.5, tick counts as they are). It stands
  // at home as a statue until the courier is within `wakeX` across and `wakeY` up or down (feet), then stands `introTicks` (hits are
  // blocked) and fights until it falls; it never sleeps again. The fight is a cycle: `idle` (it faces the courier and walks toward him
  // at `speed`, no nearer than `keepAway`, within `leash` of home and on its stone), then an attack, slam and shards in turn.
  //   slam    a windup (cue at its start), then the bell hits the floor: two waves start at the sides of the body and run outward
  //           at `waveSpeed`; a wave ends after `waveReach` px, at a wall or where its stone ends. Then a recover.
  //   shards  a windup, then three shards leave its middle 135 px above the feet at `shardVy` and the `shardVx` toward the courier,
  //           under the ground bodies' gravity; a shard ends on stone or below `fallY`. Then a recover.
  // At hp `phaseTwoAt` or less it is in phase two: idle, windup and recover ticks are times `phaseTwoFactor`, rounded, and every
  // `batEvery`th idle (counting from the first) starts with a summon: two bats start 700 px behind the courier (from his side, away
  // from the Warden) and fly straight at the Warden at `batSpeed`, the second `batGap` ticks after the first, at the two `batHeights`
  // (underside above the floor); a bat ends at the body or after 1200 px. No attack starts while a bat is out. Bats cannot be hit.
  // A hit counts only when it is a level throw at the light in its chest (the shot's y between `weakBottom` and `weakBottom` plus
  // `weakHeight` above its feet) and it is awake; anything else is blocked. Every `staggerEvery`th counted hit staggers it for
  // `staggerTicks` (a windup is cancelled, what flies flies on); the last starts `dying`, which clears every wave, shard and bat.
  // While it is not `dead`, the bells east of its home are taken out of `s.compiled.bells` (a new array every tick, recomputed from
  // the level's entities, so nothing goes stale); `m.bells` holds plain copies of them for the drawing.
  //   phase  'sleep' | 'intro' | 'idle' | 'slam' | 'shards' | 'stagger' | 'dying' | 'dead'     phaseTicks  ticks into the phase
  //   attack  attacks started   cycle  idles begun in phase two   hits  counted hits   blocked  ticks of the blocked flash
  //   waves [{x, y, dir, gone}]  x the middle, y the floor, gone the px run      shards [{x, y, vx, vy}]  x, y the middle
  //   bats [{x, y, dir, wait, gone}]  y the underside, wait the ticks before it leaves
  const wardenTuning = deepFreeze({width: 100, height: 240, hp: 20, weakWidth: 40, weakHeight: 40, weakBottom: 115, wakeX: 620, wakeY: 120,
    introTicks: 60, idleTicks: 50, speed: 1.25, keepAway: 120, leash: 450, slamWindup: 40, slamRecover: 30, waveWidth: 40, waveHeight: 25,
    waveSpeed: 7.5, waveReach: 600, shardWindup: 30, shardRecover: 30, shardSize: 15, shardVy: -10, shardVx: [3.75, 6.25, 8.75],
    phaseTwoAt: 10, phaseTwoFactor: .75, staggerEvery: 5, staggerTicks: 30, batEvery: 2, batWidth: 30, batHeight: 20, batSpeed: 6,
    batHeights: [50, 95], batGap: 40, hurtTicks: 12, blockedTicks: 10, dyingTicks: 180});
  const wd = wardenTuning;
  const shardFrom = 135, batFrom = 700, batRange = 1200;
  const phaseTwo = m => m.hp <= wd.phaseTwoAt;
  const wardenTicks = (m, n) => phaseTwo(m) ? Math.round(n * wd.phaseTwoFactor) : n;
  const alive = m => m.phase !== 'dying' && m.phase !== 'dead';
  const wardenBox = m => ({x1: m.x - wd.width / 2, y1: m.y - wd.height, x2: m.x + wd.width / 2, y2: m.y});
  const begin = (m, phase) => {m.phase = phase; m.phaseTicks = 0;};
  function wardenIdle(s, m) {
    begin(m, 'idle');
    if (!phaseTwo(m) || (m.cycle++) % wd.batEvery !== 0) return;
    const p = s.player, side = Math.sign(m.x - p.x) || m.face, x = p.x - batFrom * side;
    m.bats.push({x, y: m.homeY - wd.batHeights[0], dir: side, wait: 0, gone: 0}, {x, y: m.homeY - wd.batHeights[1], dir: side, wait: wd.batGap, gone: 0});
    cue(s, 'enemy-wake', m.x, m.y - wd.height, .95, .7);
  }
  // Waves, shards and bats move first, as the censer's embers do.
  function wardenFly(s, m) {
    const level = s.level, w2 = wd.waveWidth / 2, r = wd.shardSize / 2;
    m.waves = m.waves.filter(w => {
      w.x += w.dir * wd.waveSpeed; w.gone += wd.waveSpeed;
      if (w.gone > wd.waveReach) return false;
      if (!s.compiled.surfaces.some(f => f.y === w.y && w.x >= f.x1 && w.x <= f.x2)) return false;
      return !kit.hitsStone(s, {x1: w.x - w2, y1: w.y - wd.waveHeight, x2: w.x + w2, y2: w.y});
    });
    m.shards = m.shards.filter(q => {
      q.vy = Math.min(q.vy + gravity, maxFall); q.x += q.vx; q.y += q.vy;
      if (q.y > level.fallY || q.x < 0 || q.x > level.width) return false;
      if (!kit.hitsStone(s, {x1: q.x - r, y1: q.y - r, x2: q.x + r, y2: q.y + r})) return true;
      cue(s, 'debris-stone', q.x, q.y + r, .45, 1.2);
      return false;
    });
    m.bats = m.bats.filter(b => {
      if (b.wait > 0) {b.wait--; return true;}
      b.x += b.dir * wd.batSpeed; b.gone += wd.batSpeed;
      return b.gone < batRange && (m.x - b.x) * b.dir > (wd.width + wd.batWidth) / 2;
    });
  }
  // The finish lock: the bells of the level that count now are those west of every living Warden.
  function lockBells(s, m) {
    const all = s.level.entities.filter(e => e.type === 'bell').map(e => ({...e})).sort((a, b) => a.x - b.x);
    const living = s.monsters.filter(q => q.card === 'warden' && q.phase !== 'dead');
    s.compiled.bells = all.filter(b => living.every(q => b.x <= q.homeX));
    m.bells = m.phase === 'dead' ? [] : all.filter(b => b.x > m.homeX);
  }
  const warden = {
    id: 'warden',
    label: 'Bell Warden',
    explain: 'The keeper of the bell: a giant that only a throw from a jump can hurt, at the light in its chest. It slams the floor (jump the waves), throws shards (step aside) and, when half broken, calls bats (duck). Twenty hits fell it, and only then does the bell ring.',
    placement: 'ground',
    tuning: wardenTuning,
    create(entity) {
      return {id: entity.id, card: 'warden', x: entity.x, y: entity.y, homeX: entity.x, homeY: entity.y, vx: 0, vy: 0, face: entity.face ?? -1,
        hp: wd.hp, phase: 'sleep', phaseTicks: 0, attack: 0, cycle: 0, hits: 0, hurtTicks: 0, blocked: 0, waves: [], shards: [], bats: [], bells: []};
    },
    step(s, m) {
      wardenFly(s, m);
      if (m.blocked) m.blocked--;
      if (m.hurtTicks) m.hurtTicks--;
      const p = s.player;
      m.vx = 0;
      switch (m.phase) {
        case 'sleep':
          if (Math.abs(p.x - m.homeX) <= wd.wakeX && Math.abs(p.y - m.homeY) <= wd.wakeY) {
            begin(m, 'intro'); m.face = p.x >= m.x ? 1 : -1;
            cue(s, 'enemy-wake', m.x, m.y - wd.height / 2, 1, .6);
          }
          break;
        case 'intro':
          if (++m.phaseTicks >= wd.introTicks) wardenIdle(s, m);
          break;
        case 'idle': {
          m.face = p.x >= m.x ? 1 : -1;
          const room = Math.abs(p.x - m.x) - wd.keepAway;
          if (room > 0) {
            const {low, high} = kit.limits(s, m.x, m.y, wd.width / 2, {height: wd.height});
            const to = clamp(m.x + m.face * Math.min(wd.speed, room), Math.max(low, m.homeX - wd.leash), Math.min(high, m.homeX + wd.leash));
            if (m.face * (to - m.x) > 0) {m.vx = to - m.x; m.x = to;}
          }
          if (++m.phaseTicks >= wardenTicks(m, wd.idleTicks) && !m.bats.length) begin(m, m.attack++ % 2 ? 'shards' : 'slam');
          break;
        }
        case 'slam':
        case 'shards': {
          const slam = m.phase === 'slam', windup = wardenTicks(m, slam ? wd.slamWindup : wd.shardWindup);
          if (m.phaseTicks === 0) {
            m.face = p.x >= m.x ? 1 : -1;
            cue(s, 'toad-windup', m.x, m.y - wd.height, .9, slam ? .7 : .85);
          }
          if (++m.phaseTicks === windup) {
            if (slam) {
              for (const dir of [-1, 1]) m.waves.push({x: m.x + dir * (wd.width + wd.waveWidth) / 2, y: m.y, dir, gone: 0});
              cue(s, 'debris-stone', m.x, m.y, 1, .7);
            } else {
              for (const vx of wd.shardVx) m.shards.push({x: m.x, y: m.y - shardFrom, vx: m.face * vx, vy: wd.shardVy});
              cue(s, 'throw-grenade', m.x, m.y - shardFrom, .9, .8);
            }
          }
          if (m.phaseTicks >= windup + wardenTicks(m, slam ? wd.slamRecover : wd.shardRecover)) wardenIdle(s, m);
          break;
        }
        case 'stagger':
          if (++m.phaseTicks >= wd.staggerTicks) wardenIdle(s, m);
          break;
        case 'dying':
          if (++m.phaseTicks >= wd.dyingTicks) {begin(m, 'dead'); cue(s, 'blast-grenade', m.x, m.y - 40, .9, .8);}
          break;
      }
      lockBells(s, m);
    },
    hitBox: m => alive(m) ? wardenBox(m) : null,
    hurt(s, m, shot) {
      const at = shot.up ? m.y - wd.height : shot.y, top = m.y - wd.weakBottom - wd.weakHeight, bottom = m.y - wd.weakBottom;
      if (m.phase === 'sleep' || m.phase === 'intro' || shot.up || shot.y < top || shot.y > bottom) {
        m.blocked = wd.blockedTicks;
        cue(s, 'debris-stone', m.x, at, .85, .8);
        return;
      }
      m.hp--; m.hits++; m.hurtTicks = wd.hurtTicks;
      if (m.hp <= 0) {
        m.hp = 0; begin(m, 'dying'); m.waves = []; m.shards = []; m.bats = [];
        cue(s, 'break-scarab', m.x, at, 1, .6);
        return;
      }
      cue(s, 'hit-censer', m.x, at, .95, .7);
      if (m.hits % wd.staggerEvery === 0) begin(m, 'stagger');
    },
    // The courier's box is x +- bodyHalfWidth, from his feet up bodyHeight; strict overlaps, as the censer's embers.
    contact(s, m) {
      if (!alive(m)) return false;
      const p = s.player, half = s.level.bodyHalfWidth, head = p.y - p.bodyHeight;
      const hits = (x, y1, y2, w) => Math.abs(x - p.x) < w / 2 + half && p.y > y1 && head < y2;
      const caught = hits(m.x, m.y - wd.height, m.y, wd.width) ||
        m.waves.some(w => w.gone > 0 && hits(w.x, w.y - wd.waveHeight, w.y, wd.waveWidth)) ||
        m.shards.some(q => hits(q.x, q.y - wd.shardSize / 2, q.y + wd.shardSize / 2, wd.shardSize)) ||
        m.bats.some(b => b.wait === 0 && hits(b.x, b.y - wd.batHeight, b.y, wd.batWidth));
      if (caught) cue(s, 'hit-censer', p.x, p.y - p.bodyHeight / 2, .85, .82);
      return caught;
    },
    // The Warden: an ink giant with a great bell for a head. The light in its chest (the weak spot, drawn exactly 40 px tall) glows amber, red in
    // phase two; cracks spread over the bell and torso in four steps (15, 10, 5 and 0 hit points left); a 100 x 6 bar floats 20 px over the head
    // from `intro` to `dying`. The tells are poses of the picture: the arms rise over the windup of the slam and strike down at the
    // impact, the bell tilts back over the windup of the shards and snaps forward at the release, and in phase two a ring of light gathers
    // while the next idle will call the bats and bursts when it does. Waves are low arcs of dust, shards tumble, bats are small winged bells.
    // Everything is a function of the instance (and `t` for the flicker), through the demo's line kit; the finish bells it guards are drawn
    // from `m.bells` with the kit's carillon, dark and chained, until it is dead.
    draw(d, m, cam, t = 0) {
      const {local, visible, closed, carillon, shadow} = VesperPlayArt.kit;
      const ink = '#211d30', amber = '#ffc16d', copper = '#c87f76', red = '#ff6a4c', dim = '#6c7a92', eye = '#fff0bd', dust = '#5d4c58', stone = '#2c2a3e';
      const two = phaseTwo(m), glow = two ? red : amber;
      const circle = (x, y, r) => closed(Array.from({length: 24}, (_, i) => [x + Math.cos(i * Math.PI / 12) * r, y + Math.sin(i * Math.PI / 12) * r * .92]));
      const lerp = (a, b, u) => a + (b - a) * u, mix = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u)];
      const ease = u => u * u * (3 - 2 * u), clamp01 = u => Math.max(0, Math.min(1, u));
      // The finish bells, locked: the kit's bell, darkened, with two chains across it and a seal.
      if (m.phase !== 'dead') for (const b of m.bells) {
        if (!visible(b.x - cam, 70)) continue;
        carillon(d, b, cam, false, t);
        const g = local(d, b.x - cam, b.y);
        g.poly([[-46, -160], [46, -160], [46, 0], [-46, 0]], ink, .55);
        for (const k of [-1, 1]) {
          const chain = [[-42 * k, -16], [-14 * k, -62], [14 * k, -98], [42 * k, -138]];
          g.line(chain, '#15121f', 7); g.line(chain, dim, 4.2);
          for (let i = 0; i < 7; i++) {const u = (i + .5) / 7, x = lerp(-42 * k, 42 * k, u), y = lerp(-16, -138, u); g.line([[x - 4, y + 4 * k], [x + 4, y - 4 * k]], ink, 1.6);}
        }
        g.disc(0, -77, 13, '#15121f'); g.disc(0, -77, 11, dim); g.disc(0, -77, 7, red, .85);
        g.line([[-4, -81], [4, -73]], ink, 1.6); g.line([[4, -81], [-4, -73]], ink, 1.6);
      }
      for (const w of m.waves) {
        if (!visible(w.x - cam, 60)) continue;
        const g = local(d, w.x - cam, w.y, w.dir), arc = [[-22, 0], [-15, -9], [-2, -20], [6, -25], [15, -17], [22, -5], [24, 0]];
        for (let i = 0; i < 4; i++) g.line([[-30 - i * 9, -3 - (i * 5) % 9], [-36 - i * 9, -7 - (i * 7) % 10]], dust, 2.2, .75 - i * .15);
        g.poly(arc, dust, .85); g.line(arc, amber, 2.6); g.line([[-6, -8], [4, -17]], eye, 1.5);
      }
      for (const q of m.shards) {
        if (!visible(q.x - cam, 40)) continue;
        const g = local(d, q.x - cam, q.y), a = (q.x + q.y) * .07, c = Math.cos(a), s = Math.sin(a), at = (x, y) => [x * c - y * s, x * s + y * c];
        const splinter = [at(-10, -3), at(-2, -7), at(11, 0), at(-3, 5)];
        g.line([[-q.vx * 3.2, -q.vy * 3.2], [-q.vx * 1.2, -q.vy * 1.2]], amber, 2.2, .4);
        g.poly(splinter, ink); g.line(closed(splinter), amber, 1.9);
      }
      for (const b of m.bats) {
        if (b.wait || !visible(b.x - cam, 40)) continue;
        const g = local(d, b.x - cam, b.y, b.dir), flap = Math.sin(t * 14 + b.gone * .06) * 6;
        for (const k of [-1, 1]) {
          const wing = [[k * 4, -11], [k * 14, -13 - flap - 5], [k * 15, -9 - flap], [k * 9, -7], [k * 4, -5]];
          g.poly(wing, ink); g.line(wing, dim, 1.5);
        }
        const bell = [[-6, -1], [-7, -9], [-4, -15], [0, -18], [4, -15], [7, -9], [6, -1]];
        g.poly(bell, ink); g.line(closed(bell), copper, 1.7); g.disc(0, 0, 1.8, amber); g.disc(3, -10, 1.5, eye);
      }
      if (!visible(m.x - cam, 160)) return;
      const g = local(d, m.x - cam, m.y, m.face);
      const ph = m.phase, dying = ph === 'dying', dead = ph === 'dead', sleep = ph === 'sleep';
      const u = dying ? m.phaseTicks / wd.dyingTicks : 0, e = ease(u);
      // One half of the great bell (the right one; the left is its mirror), standing on the origin of its own base.
      const half = [[0, -68], [9, -68], [24, -56], [38, -38], [46, -18], [50, 0]];
      const piece = (k, a, tx, ty, rim, edge) => {
        const c = Math.cos(a), s = Math.sin(a), at = ([x, y]) => [tx + (x * k) * c - y * s, ty + (x * k) * s + y * c];
        const pts = half.map(at);
        g.poly(pts, ink); g.line(pts, edge, 2.2); g.line([at([0, 0]), at([0, -68])], rim, 1.8);
        g.line([at([50, 0]), at([0, 0])], rim, 3);
      };
      if (dead) {
        g.poly([[-70, 1], [-40, -1], [40, -1], [70, 1], [40, 4], [-40, 4]], shadow, .8);
        for (const k of [-1, 1]) piece(k, -k * Math.PI / 2, k * 62, 0, dim, dim);
        g.line([[-8, -3], [0, -16], [9, -3]], dim, 1.6);
        return;
      }
      // The pose: how far the attack has come (`wind` over the windup, `after` over the recover).
      const slam = ph === 'slam', shoot = ph === 'shards', attack = slam || shoot, stagger = ph === 'stagger';
      const windup = attack ? wardenTicks(m, slam ? wd.slamWindup : wd.shardWindup) : 1, recover = attack ? wardenTicks(m, slam ? wd.slamRecover : wd.shardRecover) : 1;
      const wind = attack ? clamp01(m.phaseTicks / windup) : 0, after = attack && m.phaseTicks >= windup ? clamp01((m.phaseTicks - windup) / recover) : 0;
      const wobble = stagger ? Math.sin(m.phaseTicks * .9) : 0, sagged = stagger ? ease(clamp01(m.phaseTicks / 8)) * (1 - clamp01((m.phaseTicks - 22) / 8)) : 0;
      const raise = slam ? (after > 0 ? clamp01(1 - after * 4.5) : ease(wind)) : stagger ? .3 + .08 * wobble : 0;
      const strike = slam && after > 0 ? clamp01(after * 4.5) * (1 - clamp01((after - .45) * 2)) : 0;
      const grip = shoot ? ease(wind) * (1 - after) : 0;
      const tilt = shoot ? (after > 0 ? .28 * (1 - after) : -.62 * ease(wind)) : slam ? -.16 * ease(wind) * (after > 0 ? 0 : 1) + .2 * strike : stagger ? -.32 * sagged + .1 * wobble : 0;
      const lean = (slam ? -9 * ease(wind) * (after > 0 ? 0 : 1) + 13 * strike : shoot ? -6 * ease(wind) * (1 - after) : stagger ? -16 * sagged + 3 * wobble : 0);
      const sq = dying ? 1 - .5 * e : 1, body = dying ? Math.max(0, 1 - u * 1.25) : 1;
      const P = ([x, y]) => [x + lean * -y / 240, y * sq], path = pts => pts.map(P);
      const edge = sleep ? dim : m.hurtTicks ? eye : copper, fill = sleep ? stone : ink;
      g.poly([[-70, 1], [-40, -1], [40, -1], [70, 1], [40, 4], [-40, 4]], shadow, .8 * body);
      // Legs, one behind the other; in idle, with the walk, the feet lift in turn.
      for (const k of [-1, 1]) {
        const lift = m.vx ? Math.max(0, Math.sin(m.x * .16 + (k > 0 ? 0 : Math.PI))) * 9 : 0;
        const leg = [[k * 12 - 12, -68], [k * 12 + 12, -68], [k * 22 + 15, -lift], [k * 22 - 15, -lift]];
        g.poly(path(leg), fill, body); g.line(closed(path(leg)), edge, 2.2, body);
      }
      const arm = (k, front) => {
        const shoulder = [k * 42, -150];
        let elbow = [k * 64, -108], hand = [k * 60, -56];
        const to = (e2, h2, w) => {if (w > 0) {elbow = mix(elbow, e2, w); hand = mix(hand, h2, w);}};
        to([k * 82, -214], [k * 50, -292], raise); to([k * 78, -150], [k * 34, -192], grip); to([k * 94, -86], [k * 90, -16], strike);
        if (stagger) {elbow = mix(elbow, [k * 90, -160 + wobble * 10], sagged); hand = mix(hand, [k * 100, -176 - wobble * 14], sagged);}
        const pts = path([shoulder, elbow, hand]);
        g.line(pts, edge, 17, body); g.line(pts, fill, 12, body);
        g.disc(...P(hand), 11, edge, body); g.disc(...P(hand), 8, fill, body);
      };
      arm(-1);
      const torso = [[-30, -62], [-44, -100], [-48, -140], [-40, -168], [40, -168], [48, -140], [44, -100], [30, -62]];
      g.poly(path(torso), fill, body); g.line(closed(path(torso)), edge, 2.4, body);
      g.line(path([[-33, -80], [33, -80]]), dim, 3, body); g.line(path([[-37, -100], [37, -100]]), dim, 1.4, body);
      // The socket of the light, then the light: ring and disc fill the weak spot (40 x 40 px) and shine over it.
      const c = P([0, -135]), flash = m.hurtTicks / wd.hurtTicks;
      const on = sleep ? .28 : ph === 'intro' ? .3 + .7 * m.phaseTicks / wd.introTicks : dying ? Math.max(0, 1 - u * 2.2) : 1;
      g.disc(c[0], c[1], 25, copper, body); g.disc(c[0], c[1], 23, '#15121f', body);
      if (on > 0) {
        const pulse = Math.sin(t * 6) * 1.4;
        g.disc(c[0], c[1], 33 + pulse, flash > 0 ? eye : glow, .2 * on);
        g.beam(circle(c[0], c[1], 21 + pulse * .3), flash > 0 ? eye : glow, 2.2, on);
        g.disc(c[0], c[1], 17, flash > 0 ? eye : glow, .92 * on); g.disc(c[0], c[1], 8, eye, on);
        if (flash > 0) {
          const f = 1 - flash;
          for (let i = 0; i < 8; i++) {const a = i * Math.PI / 4 + .4, r1 = 20 + f * 8, r2 = 26 + f * 34; g.line([[c[0] + Math.cos(a) * r1, c[1] + Math.sin(a) * r1], [c[0] + Math.cos(a) * r2, c[1] + Math.sin(a) * r2]], eye, 2.4, flash);}
        }
      }
      // Cracks: four steps, at 15, 10, 5 and 0 hit points left (torso strokes in body space, bell strokes in head space).
      const step = (m.hp <= 15) + (m.hp <= 10) + (m.hp <= 5) + (m.hp <= 0);
      const bellStrokes = [[[0, -238], [-3, -222], [3, -210], [-2, -196], [1, -178]], [[12, -232], [19, -216], [10, -203], [17, -186]],
        [[-14, -229], [-25, -214], [-18, -200], [-31, -184]], [[-46, -182], [-30, -193], [-12, -184], [6, -197], [26, -187], [46, -177]]];
      const torsoStrokes = [[], [[-22, -166], [-14, -152], [-24, -140], [-18, -128]], [[26, -164], [32, -146], [23, -128], [29, -108]], [[-40, -120], [-24, -104], [-30, -88], [-14, -72]]];
      const hot = glow, headAt = pts => path(pts.map(([x, y]) => {
        if (!tilt) return [x, y];
        const cs = Math.cos(tilt), sn = Math.sin(tilt);
        return [x * cs - (y + 172) * sn, x * sn + (y + 172) * cs - 172];
      }));
      for (let i = 0; i < step; i++) if (torsoStrokes[i].length) {g.line(path(torsoStrokes[i]), '#15121f', 4.6, body); g.line(path(torsoStrokes[i]), hot, 2.4, body);}
      arm(1);
      if (!sleep) {
        const top = -wd.height - 26, bar = [[-50, top], [50, top], [50, top + 6], [-50, top + 6]];
        g.poly(bar, '#15121f'); g.line(closed(bar), dim, 1.5);
        if (m.hp > 0) g.line([[-48, top + 3], [-48 + 96 * m.hp / wd.hp, top + 3]], glow, 4);
        for (const q of [-25, 0, 25]) g.line([[q, top], [q, top + 6]], dim, 1.2);
      }
      // The great bell: the head. It tilts about its rim; halves fall apart when it dies.
      if (dying) {
        for (const k of [-1, 1]) piece(k, -k * Math.PI / 2 * e + k * (1 - e) * .0, k * 62 * e, lerp(-172, 0, e), glow, edge);
        for (let i = 0; i < 7; i++) {
          const x = (i - 3) * 20 + Math.sin(i * 2.3) * 8, rise = e * (36 + (i * 13) % 26);
          g.line([[x, -6], [x + Math.sin(i * 1.7) * 6, -6 - rise]], dust, 5 - u * 2, (1 - u) * .8);
        }
        return;
      }
      const bell = [[-50, -172], [-46, -190], [-38, -210], [-24, -228], [-9, -240], [9, -240], [24, -228], [38, -210], [46, -190], [50, -172]];
      const bellPath = headAt(bell);
      g.poly(bellPath, fill); g.line(bellPath, edge, 2.6);
      g.line(headAt([[-50, -172], [50, -172]]), sleep ? dim : glow, 4);
      g.line(headAt([[-47, -191], [47, -191]]), dim, 2); g.disc(...headAt([[0, -246]])[0], 6, sleep ? dim : amber);
      if (!sleep) {
        g.line(headAt([[-19, -206], [-7, -208]]), glow, 3.4); g.line(headAt([[7, -208], [19, -206]]), glow, 3.4);
        if (shoot && !after) g.beam(headAt([[-44, -168], [0, -160], [44, -168]]), glow, 3, ease(wind));
      }
      for (let i = 0; i < step; i++) {
        const stroke = headAt(bellStrokes[i]);
        g.line(stroke, '#15121f', 4.6); g.line(stroke, i === 3 ? eye : hot, 2.6);
      }
      // A ring of light gathers while the next idle will call the bats, and bursts when it does.
      const pending = two && m.cycle % wd.batEvery === 0 && (stagger || after > 0);
      const gather = stagger ? clamp01(m.phaseTicks / wd.staggerTicks) : after;
      const hub = P([0, -205]);
      if (pending) {
        g.beam(circle(hub[0], hub[1], 100 - 58 * gather), red, 3 + 2 * gather, .35 + .6 * gather);
        g.beam(circle(hub[0], hub[1], 70 - 30 * gather), eye, 1.8, .2 + .6 * gather);
      } else if (two && ph === 'idle' && m.bats.length && m.phaseTicks < 25) {
        const f = m.phaseTicks / 25;
        g.beam(circle(hub[0], hub[1], 36 + f * 70), red, 4.6 * (1 - f) + 1, 1 - f);
      }
      if (ph === 'intro') {
        const f = m.phaseTicks / wd.introTicks;
        g.beam(circle(c[0], c[1], 26 + f * 80), amber, 3.6 * (1 - f) + 1, 1 - f);
      }
      // Sparks off the body on a blocked throw.
      if (m.blocked) {
        const f = 1 - m.blocked / wd.blockedTicks;
        for (let i = 0; i < 5; i++) {const x = 50 + f * 14 * (1 + i % 3), y = -118 - i * 9 - f * (i - 2) * 8; g.line([[x, y], [x + 7 + i % 2 * 3, y - (i - 2) * 2]], eye, 2.2, 1 - f);}
      }
    },
    // It needs stone under it with room for its 240 px body, at least 600 px of it to fight on, and a bell east of it to guard.
    check(level, entity) {
      const compiled = VesperPlay.compile(level), found = [];
      const add = (code, severity, message) => found.push({code, entity: entity.id, x: entity.x, y: entity.y, message, severity});
      const floor = compiled.surfaces.find(f => f.y === entity.y && entity.x >= f.x1 && entity.x <= f.x2);
      if (!floor) add('no-ground', 'warn', 'A Bell Warden has no stone under it, so it would hang in the air.');
      const body = {x1: entity.x - wd.width / 2, y1: entity.y - wd.height, x2: entity.x + wd.width / 2, y2: entity.y};
      if (compiled.solids.some(f => body.x2 > f.x1 && body.x1 < f.x2 && body.y2 > f.y && body.y1 < f.bottom))
        add('in-stone', 'warn', 'Stone cuts into the Bell Warden\'s 240 px body.');
      if (floor && floor.x2 - floor.x1 < 600) add('short-stone', 'info', 'A Bell Warden stands on stone shorter than 600 px, so the fight has little room.');
      if (!compiled.bells.some(b => b.x > entity.x)) add('no-bell-east', 'info', 'No bell stands east of the Bell Warden, so it guards nothing.');
      return found;
    },
  };
  // The Gargoyle: the crossing's gargoyle as a card that can be placed on any path surface. It sits on its perch as a statue,
  // wakes when the courier stands on the nearest path surface 60 to 400 px under the perch within `range` of it, hovers, marks
  // the spot where the courier stood, dives once at that spot, recovers, rises home and stays `spent`. Three hit points, in
  // any phase; a hit during the dive sends it to recover. Phases, tick counts and moves copy `advanceGargoyle`, the gargoyle
  // part of `missiles()` and its dive test in play.js against this instance; the crossing's own gargoyle is not touched.
  //   phase   'statue' | 'wake' | 'windup' | 'dive' | 'recover' | 'rise' | 'spent' | 'dead'      ticks  into the phase
  //   target  null, or {x, y} the marked point (the courier's middle at the end of the wake); `floors` the paving under it
  //   watchY  the y of the watched surface (null when there is none); `diving` true on a tick that the dive moved it
  // `x`, `y` are the middle of the body, `perch` px above the stone it was placed on (the home); `homeX`, `homeY` the home.
  const roostOfCrossing = globalThis.VesperLevels.crossing.roost;
  const crossingPerch = globalThis.VesperLevels.crossing.shelves.find(f => f.id === roostOfCrossing.perch);
  const gargoyleTuning = Object.freeze({
    wakeTicks: roostOfCrossing.wakeTicks, windupTicks: roostOfCrossing.windupTicks, diveTicks: roostOfCrossing.diveTicks,
    recoverTicks: roostOfCrossing.recoverTicks, riseTicks: roostOfCrossing.riseTicks,
    watchMin: 60, watchMax: 400, range: Math.abs((crossingPerch.x1 + crossingPerch.x2) / 2 - roostOfCrossing.triggerX),
    perch: 18, hp: 3, hurtTicks: 15, halfWidth: 22, halfHeight: 17});
  const gar = gargoyleTuning;
  const lerp = (a, b, u) => a + (b - a) * u, ease = u => u * u * (3 - 2 * u);
  const enter = (m, phase) => {m.phase = phase; m.ticks = 0; m.fromX = m.x; m.fromY = m.y;};
  // The path surfaces it watches from the perch at height `perchY`: between watchMin and watchMax under it and reaching into its range.
  const watchedSurfaces = (s, m) => s.compiled.surfaces.filter(f => f.y - (m.homeY + gar.perch) >= gar.watchMin &&
    f.y - (m.homeY + gar.perch) <= gar.watchMax && f.x2 >= m.homeX - gar.range && f.x1 <= m.homeX + gar.range);
  const gargoyle = {
    id: 'gargoyle',
    label: 'Gargoyle',
    explain: 'A stone toad that sits on a ledge as a statue. When the courier stands on the stone below it, it wakes, marks the spot on the floor, and dives once at that spot. Step aside once the mark closes; it then flies back to its perch and stays there. Three hits break it, and a hit during its dive sends it back up.',
    placement: 'ground',
    tuning: gargoyleTuning,
    create(entity) {
      const y = entity.y - gar.perch;
      return {id: entity.id, card: 'gargoyle', phase: 'statue', ticks: 0, hp: gar.hp, x: entity.x, y, homeX: entity.x, homeY: y, face: -1,
        hurtTicks: 0, fromX: entity.x, fromY: y, target: null, floors: [], watchY: null, diving: false};
    },
    step(s, m) {
      const p = s.player;
      m.diving = false;
      if (m.hurtTicks) m.hurtTicks--;
      if (m.phase === 'statue') {
        const near = watchedSurfaces(s, m);
        m.watchY = near.length ? Math.min(...near.map(f => f.y)) : null;
        if (m.watchY !== null && p.grounded && p.y === m.watchY && Math.abs(p.x - m.homeX) <= gar.range &&
          near.some(f => f.y === m.watchY && p.x >= f.x1 && p.x <= f.x2)) {
          enter(m, 'wake'); cue(s, 'enemy-wake', m.x, m.y, .95, .75);
        }
        return;
      }
      if (m.phase === 'spent') return;
      ++m.ticks;
      switch (m.phase) {
        case 'wake': {
          // Spring upwards and hover near the target before committing; one sidestep puts a grounded courier clear of the mark.
          const u = m.ticks / gar.wakeTicks, t = ease(u), side = p.x > m.homeX ? -1 : 1;
          m.x = lerp(m.fromX, p.x + side * 78, t);
          m.y = lerp(m.fromY, p.y - p.bodyHeight / 2 - 140, t) - 18 * Math.sin(Math.PI * u);
          m.face = m.x > p.x ? -1 : 1;
          if (m.ticks === gar.wakeTicks) {
            m.target = {x: p.x, y: p.y - p.bodyHeight / 2};
            m.floors = s.compiled.surfaces.filter(f => f.x1 <= p.x && p.x <= f.x2 && f.y >= m.target.y).map(f => ({x1: f.x1, x2: f.x2, y: f.y}));
            enter(m, 'windup'); cue(s, 'toad-windup', m.x, m.y);
          }
          break;
        }
        case 'windup':
          if (m.ticks === gar.windupTicks) {enter(m, 'dive'); cue(s, 'enemy-wake', m.x, m.y, 1.05, 1.55);}
          break;
        case 'dive': {
          // A quadratic Bezier to the marked point; no courier coordinates enter the committed arc.
          const u = m.ticks / gar.diveTicks;
          m.x = lerp(m.fromX, m.target.x, u * (.5 + .5 * u));
          m.y = lerp(m.fromY, m.target.y, u * (1.6 - .6 * u));
          if (m.ticks === gar.diveTicks) {enter(m, 'recover'); cue(s, 'debris-stone', m.x, m.y, .82, .83);}
          m.diving = true;
          break;
        }
        case 'recover': {
          const u = m.ticks / gar.recoverTicks;
          m.x = m.fromX + m.face * 24 * (1 - (1 - u) * (1 - u)); m.y = m.fromY - 7 * u;
          if (m.ticks === gar.recoverTicks) {enter(m, 'rise'); m.face = m.homeX >= m.x ? 1 : -1;}
          break;
        }
        case 'rise': {
          const u = m.ticks / gar.riseTicks;
          m.x = lerp(m.fromX, m.homeX, ease(u)); m.y = lerp(m.fromY, m.homeY, ease(u)) - 24 * Math.sin(Math.PI * u);
          if (m.ticks === gar.riseTicks) {enter(m, 'spent'); cue(s, 'step-stone', m.x, m.y + 18, .65, .78);}
          break;
        }
        case 'dead': break; // The view lets the stone fragments settle.
      }
    },
    hitBox: m => m.hp > 0 ? {x1: m.x - gar.halfWidth, y1: m.y - gar.halfHeight, x2: m.x + gar.halfWidth, y2: m.y + gar.halfHeight} : null,
    hurt(s, m) {
      m.hp--; m.hurtTicks = m.hp ? gar.hurtTicks : 0;
      if (!m.hp) enter(m, 'dead');
      else if (m.phase === 'dive') enter(m, 'recover');
      cue(s, m.hp ? 'hit-censer' : 'break-scarab', m.x, m.y, .94, m.hp ? .76 : .85);
    },
    // Only a body that is diving catches, and not for the 15 ticks after a hit.
    contact(s, m) {
      const p = s.player;
      if (m.diving && m.hp > 0 && !m.hurtTicks && Math.abs(p.x - m.x) < s.level.bodyHalfWidth + 20 &&
        p.y > m.y - 15 && p.y - p.bodyHeight < m.y + 15) {
        cue(s, 'hit-censer', p.x, m.y, .95, .72);
        return true;
      }
      return false;
    },
    draw(d, m, cam, t) {
      const art = VesperPlayArt.kit;
      if (m.target && (m.phase === 'windup' || m.phase === 'dive')) {
        art.diveMark(d, {phase: m.phase, ticks: m.ticks, targetX: m.target.x, targetY: m.target.y}, cam,
          {platforms: m.floors, shelves: [], roost: gar});
      }
      art.gargoyle(d, m, cam, t, gar);
    },
    // A gargoyle needs a path surface 60 to 400 px under its perch that reaches into its range.
    check(level, entity) {
      const near = VesperPlay.compile(level).surfaces.some(f => f.y - entity.y >= gar.watchMin && f.y - entity.y <= gar.watchMax &&
        f.x2 >= entity.x - gar.range && f.x1 <= entity.x + gar.range);
      return near ? [] : [{code: 'nothing-below', entity: entity.id, x: entity.x, y: entity.y,
        message: 'A gargoyle has no path surface 60 to 400 px below it to watch, so it will never wake.'}];
    },
  };
  globalThis.VesperMonsters = Object.freeze({candle: Object.freeze(candle), bellbat: Object.freeze(bellbat), thurible: Object.freeze(thurible), moth: Object.freeze(moth), guardian: Object.freeze(guardian), mimic: Object.freeze(mimic), hollow: Object.freeze(hollow), thief: Object.freeze(thief), censer: Object.freeze(emberCenser), fiend: Object.freeze(fiend), scarab: Object.freeze(scarab), scarablet: Object.freeze(scarablet), warden: Object.freeze(warden), gargoyle: Object.freeze(gargoyle), kit});
  // Two candles on one stretch of stone, facing away from each other, so their patrols cover both ways.
  // `delay` is the number of ticks between the trigger and the wake of a member; the air monsters honour it, the candle ignores it.
  globalThis.VesperFormations = deepFreeze({
    'candle-watch': {
      id: 'candle-watch',
      label: 'Candle watch',
      explain: 'Two candle guards on one stretch of stone, facing opposite ways, so there is no quiet side to slip past.',
      members: [
        {card: 'candle', dx: -60, dy: 0, delay: 0, face: -1},
        {card: 'candle', dx: 60, dy: 0, delay: 0, face: 1},
      ],
    },
    // The three moths of the Vesper film (action.js: moth-one to moth-three) around their middle (619, 317), waking 0, 27 and 45 ticks
    // after the courier enters the radius of the shared anchor: the film's own arrival times 1.55, 2.00 and 2.30 s at 60 Hz.
    'moth-trio': {
      id: 'moth-trio',
      label: 'Moth trio',
      explain: 'Three moths hanging in the air in a loose arc. They wake one after another and flutter after the courier together.',
      members: [
        {card: 'moth', dx: -64, dy: 14, delay: 0, face: 1},
        {card: 'moth', dx: 0, dy: -27, delay: 27, face: 1},
        {card: 'moth', dx: 63, dy: 27, delay: 45, face: 1},
      ],
    },
    // Four bellbats in a row under one ceiling. The one nearest the courier wakes first, from either side: `delay` is for a
    // courier left of the anchor, `delayRight` for one right of it.
    'bat-ceiling': {
      id: 'bat-ceiling',
      label: 'Bat ceiling',
      explain: 'Four bellbats hanging in a row under one stretch of stone. They drop one after another, starting with the one nearest the courier.',
      members: [
        {card: 'bellbat', dx: -105, dy: 0, delay: 0, delayRight: 36, face: 1},
        {card: 'bellbat', dx: -35, dy: 0, delay: 12, delayRight: 24, face: 1},
        {card: 'bellbat', dx: 35, dy: 0, delay: 24, delayRight: 12, face: 1},
        {card: 'bellbat', dx: 105, dy: 0, delay: 36, delayRight: 0, face: 1},
      ],
    },
    // The escort of the Vesper film (action.js): a scarab in front, a moth above and a small scarab behind. They face left, the way the
    // courier comes from. It is a plain formation: each member behaves as it does alone, nothing links them. The moth keeps its place
    // 90 px above the click, which is above the head of a courier who stands there.
    escort: {
      id: 'escort',
      label: 'Escort',
      explain: 'A scarab in front, a moth above and a small scarab behind, as in the film. Each behaves as it does alone.',
      members: [
        {card: 'scarab', dx: -60, dy: 0, face: -1, delay: 0},
        {card: 'moth', dx: 0, dy: -90, face: -1, delay: 0},
        {card: 'scarablet', dx: 55, dy: 0, face: -1, delay: 0},
      ],
    },
  });
})();
