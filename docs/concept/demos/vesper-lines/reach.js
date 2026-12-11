// What a jump can reach, found by running the real simulation. Nothing here is a formula for a jump: every number is
// read off VesperPlay.step() running scripted jumps on a throwaway copy of a state. Load it after play.js.
//
//   reach(s)       from the courier's feet: where scripted jumps land, the full jump's arcs and the highest foothold
//                  a spear step gives. Cached until he stands somewhere else, the level changes or a spear is planted or gone.
//   envelope()     the same scripts on an empty stage: the longest flat jump, the widest gap, the height of a jump
//                  and of a spear step. It does not depend on a level, so it is computed once.
//   gapAt(env, dy) the widest gap a running jump crosses to stone `dy` px lower (negative: higher), or null.
//
// The copy shares the level and the compiled lists with the live state and never writes to them; everything step() does
// write to (the courier, the shots, the events, ...) is a fresh object in the copy. Monsters, lanterns, bells and badges
// are left out: they decide nothing about where stone can be reached.
(() => {
  'use strict';
  const P = () => globalThis.VesperPlay;
  // How long the jump key is held, in ticks. Infinity is a full jump: held until the jump is over.
  const holds = [3, 6, 9, 12, 16, 20, Infinity];
  const maxFlight = 200, maxWalk = 700, margin = 30, cluster = 40, wallDistance = 49, wallDepth = 400;
  const caches = new WeakMap();
  const deepFreeze = value => {
    if (value && typeof value === 'object' && !Object.isFrozen(value)) {Object.freeze(value); Object.values(value).forEach(deepFreeze);}
    return value;
  };

  // A copy of a state that step() can run on. `s` may itself be such a copy.
  function fork(s) {
    return {level: s.level, compiled: {...s.compiled, bells: [], lanterns: [], badges: [], monsters: []},
      player: {...s.player, buffer: 0}, practiceToad: false, practiceBelfry: false, practiceWatch: false,
      watchChimeTick: null, watchSpotted: false, monsters: [], candle: undefined,
      toad: {phase: 'spent', ticks: 0, hp: 0, x: 0, y: 0, face: -1, hurtTicks: 0, fromX: 0, fromY: 0, targetX: null, targetY: null},
      shots: [], stuck: s.stuck.map(f => ({...f})), weapon: 'knife', found: [], nicheFound: false, tokenFound: false,
      bridgeTicks: s.bridgeTicks, ticks: 0, checkpoint: 0, retries: 0, finished: false, events: [], cooldown: 0, god: true,
      previous: {jump: false, throw: false, drop: false, swap: false}};
  }
  const input = dir => ({left: dir < 0, right: dir > 0});
  const lost = s => s.player.y > s.level.fallY - margin;

  // Press jump with `dir` held and keep the key down for `hold` ticks. Runs until he is on stone again, and returns where
  // (null if the jump never started or he fell). Every position on the way is added to `trace`.
  function flight(s, dir, hold, trace) {
    const p = s.player;
    for (let t = 0; t < maxFlight; t++) {
      P().step(s, {...input(dir), jump: t < hold});
      if (t === 0 && p.grounded) return null;
      trace?.push({x: p.x, y: p.y});
      if (p.grounded) return {x: p.x, y: p.y};
      if (lost(s)) return null;
    }
    return null;
  }
  // Walk toward `dir` until he is off the stone, then on until the last tick of the grace window, where a jump is still
  // allowed. False if there is no edge that way (a wall, the end of the world, or only a short drop onto more stone).
  function runOff(s, dir) {
    const p = s.player;
    let still = 0;
    for (let t = 0; t < maxWalk && p.grounded; t++) {
      const x = p.x;
      P().step(s, input(dir));
      still = p.x === x ? still + 1 : 0;
      if (still > 3) return false;
    }
    while (!p.grounded && p.coyote > 1) P().step(s, input(dir));
    return !p.grounded && p.coyote === 1;
  }

  // A wall in front of him for the spear to stick in, a jump, a throw at tick `at`, and a second jump from the spear.
  // Returns the highest the feet get, and where the foothold was, or null if the spear gives no step.
  function spearStep(s, dir, at) {
    const p = s.player, ground = p.y;
    s.weapon = 'spear'; p.face = dir;
    const wall = dir > 0 ? {x1: p.x + wallDistance, x2: p.x + wallDepth} : {x1: p.x - wallDepth, x2: p.x - wallDistance};
    s.compiled = {...s.compiled, solids: [...s.compiled.solids, {...wall, y: -4000, bottom: 4000}]};
    for (let t = 0; t < maxFlight; t++) {
      P().step(s, {jump: true, throw: t === at});
      if (p.grounded) break;
      if (lost(s)) return null;
    }
    const shaft = p.grounded && s.stuck.find(f => f.y === p.y);
    if (!shaft) return null;
    P().step(s, {jump: false});
    const trace = [{x: p.x, y: p.y}];
    flight(s, 0, Infinity, trace);
    const top = Math.min(...trace.map(q => q.y));
    return top < shaft.y ? {rise: ground - top, foothold: ground - shaft.y, y: top, at} : null;
  }
  // The best spear step over every moment of a jump a throw can be made.
  function spearBest(s, dirs, every) {
    let best = null;
    for (const dir of dirs) for (let at = 1; at <= 34; at += every) {
      const r = spearStep(fork(s), dir, at);
      if (r && (!best || r.y < best.y)) best = r;
    }
    return best;
  }

  // ---- the courier's own reach ----
  function compute(s) {
    const origin = {x: s.player.x, y: s.player.y}, landings = [], arcs = [];
    let top = origin.y;
    const note = (dir, hold, run, end, trace) => {
      if (end) landings.push({x: end.x, y: end.y, dir, hold: hold === Infinity ? 'full' : hold, run});
      if (hold === Infinity && !run && trace) top = Math.min(top, ...trace.map(q => q.y));
    };
    for (const dir of [-1, 0, 1]) for (const hold of holds) {
      const trace = [];
      note(dir, hold, false, flight(fork(s), dir, hold, trace), trace);
      if (dir && hold === Infinity) arcs.push({dir, points: [origin, ...trace]});
    }
    for (const dir of [-1, 1]) {
      const edge = fork(s);
      if (runOff(edge, dir)) for (const hold of holds) note(dir, hold, true, flight(fork(edge), dir, hold));
    }
    const spear = spearBest(fork(s), [1, -1], 2);
    return {origin, landings, spans: spans(landings), arcs, rise: origin.y - top,
      spear: spear && {y: spear.y, foothold: s.player.y - spear.foothold}};
  }
  // Landings that lie close together on the same surface are one stretch of it.
  function spans(landings) {
    const out = [], byY = new Map();
    for (const l of landings) byY.set(l.y, [...(byY.get(l.y) ?? []), l.x]);
    for (const [y, xs] of byY) {
      xs.sort((a, b) => a - b);
      let from = xs[0], last = xs[0];
      for (const x of xs.slice(1)) {
        if (x - last > cluster) {out.push({y, x1: from, x2: last}); from = x;}
        last = x;
      }
      out.push({y, x1: from, x2: last});
    }
    return out.sort((a, b) => a.y - b.y || a.x1 - b.x1);
  }

  // A short signature of the planted spears: where they are, not how long they have left. They are footholds too.
  const plantedOf = s => s.stuck.map(f => f.x1 + ',' + f.x2 + ',' + f.y).join(';');
  const validFor = (c, s) => !!c && c.level === s.level && c.x === s.player.x && c.y === s.player.y && c.bridge === s.bridgeTicks &&
    c.planted === plantedOf(s);
  // True if the cached answer is still the one for where the courier stands.
  const valid = s => validFor(caches.get(s), s);
  // The last answer, whether or not it is still the right one, or null.
  const cached = s => caches.get(s)?.result ?? null;
  // Where the courier's jumps land from his feet. Needs him on stone; in the air the last answer for this level stays.
  function reach(s) {
    const c = caches.get(s), p = s.player;
    if (!p.grounded) return c && c.level === s.level ? c.result : null;
    if (validFor(c, s)) return c.result;
    const result = compute(s);
    caches.set(s, {level: s.level, x: p.x, y: p.y, bridge: s.bridgeTicks, planted: plantedOf(s), result});
    return result;
  }

  // ---- the envelope: the same scripts on an empty stage ----
  // The neutral stage the envelope is measured on: a level of one floor at y 409 and nothing else, with the body size, the stone's
  // depth and the line below which the courier is lost that the crossing has. It names no level of the game, so what the crossing or
  // any other level holds cannot change what a jump can do.
  const neutralStage = floors => ({id: 'reach-stage', width: 60000, capDepth: 26, bodyHeight: 69, crouchHeight: 39, bodyHalfWidth: 10,
    rearFloorY: 304, fallY: 630, start: {x: 132, y: 409}, entities: [], shelves: [],
    platforms: floors.map(([id, x2]) => ({id, kind: 'ground', layer: 'path', x1: 0, x2, y: 409}))});
  // The envelope measured on the stage that `stageOf([[id, x2]])` builds: one floor from x 0 to x2 at y 409, nothing else near.
  function measure(stageOf) {
    const standOn = (floor, x) => {
      const s = P().create({level: stageOf([['floor', floor]])});
      P().placeCourier(s, {x, y: 409});
      return fork(s);
    };
    const half = stageOf([['floor', 1]]).bodyHalfWidth, end = 1000;
    // A full jump on the middle of a long floor: it lands on the floor again.
    const flat = standOn(3000, 1500), trace = [], landed = flight(fork(flat), 1, Infinity, trace);
    const rise = 409 - Math.min(...trace.map(q => q.y));
    // The same jump from the very end of a floor with nothing beyond, and the run off the end with the last grace tick.
    // `dx` is measured from the end of the floor, so `dx + half` is how far a floor on the other side may start.
    const arcOf = (s, dir) => {
      const points = [];
      flight(s, dir, Infinity, points);
      return points.map(q => ({dx: q.x - end, dy: q.y - 409}));
    };
    const edge = standOn(end, end + half - 1), run = standOn(end, end);
    runOff(run, 1);
    const spear = spearBest(standOn(3000, 1500), [1], 1);
    const env = {
      standing: {flat: landed.x - 1500},
      running: {arc: arcOf(run, 1), edge: arcOf(edge, 1), half},
      rise, spear: spear && {rise: spear.rise, foothold: spear.foothold},
    };
    env.running.gap = gapAt(env, 0);
    return deepFreeze(env);
  }
  let envelopeCache = null;
  function envelope() {
    envelopeCache ??= measure(neutralStage);
    return envelopeCache;
  }
  // The widest gap between two stones that a jump crosses when the far stone is `dy` px lower than the near one.
  // Each arc starts at the edge; the first tick after the top at which the feet are down to `dy` is where they land.
  function gapAt(env, dy) {
    let best = null;
    for (const arc of [env.running.arc, env.running.edge]) {
      let top = 0;
      arc.forEach((q, i) => {if (q.dy < arc[top].dy) top = i;});
      if (dy < arc[top].dy) continue;
      const at = arc.findIndex((q, i) => i > top && q.dy >= dy), reach = (at < 0 ? arc.at(-1) : arc[at]).dx + env.running.half;
      best = best === null ? reach : Math.max(best, reach);
    }
    return best;
  }

  globalThis.VesperReach = Object.freeze({reach, valid, cached, envelope, envelopeOn: measure, gapAt});
})();
