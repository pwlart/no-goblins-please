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

  // Where the candle may walk. Its own min and max win; without them it keeps one body half-width
  // clear of the ends of the stone it stands on. Solid parts that rise across its body are walls.
  function limits(s, m) {
    const floor = s.compiled.surfaces.find(f => f.y === m.y && m.x >= f.x1 && m.x <= f.x2);
    let low = m.min ?? (floor ? floor.x1 + half : m.x), high = m.max ?? (floor ? floor.x2 - half : m.x);
    for (const f of s.compiled.solids) {
      if (!(f.y < m.y && m.y - height < f.bottom)) continue;
      if (f.x2 <= m.x) low = Math.max(low, f.x2 + half);
      else if (f.x1 >= m.x) high = Math.min(high, f.x1 - half);
    }
    return {low, high};
  }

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
      const lane = limits(s, c);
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
    base: e => ({id: e.id, card: e.type, x: e.x, y: e.y, homeX: e.x, homeY: e.y, face: e.face ?? 1, hp: 1, hurtTicks: 0, deadTicks: 0,
      triggerTick: null, triggerWait: null, delay: e.delay ?? 0, ...(e.delayRight === undefined ? {} : {delayRight: e.delayRight}), triggerDx: e.triggerDx ?? 0, triggerDy: e.triggerDy ?? 0}),
  });
  globalThis.VesperMonsters = Object.freeze({candle: Object.freeze(candle), kit});
  // Two candles on one stretch of stone, facing away from each other, so their patrols cover both ways.
  // `delay` is the number of ticks a member waits before it starts to move; no card uses it yet.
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
  });
})();
