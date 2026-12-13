// The Scarab cards: a patrolling roller. It walks a beat, curls up when it sees the courier, rolls at him in a straight line and
// ends on its back, where it can be hit; the small scarab is the same card, quicker and thinner. Played through VesperPlay.step.
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../../demos/vesper-lines/level-data.js');
require('../../demos/vesper-lines/monsters.js');
require('../../demos/vesper-lines/play.js');
require('../../demos/vesper-lines/level-file.js');
require('../../demos/vesper-lines/reach.js');
require('../../demos/vesper-lines/builder.js');
const game = globalThis.VesperPlay;
const crossing = globalThis.VesperLevels.crossing;
const cards = { scarab: globalThis.VesperMonsters.scarab, scarablet: globalThis.VesperMonsters.scarablet };

const expected = {
  scarab: { width: 46, height: 36, backHeight: 52, hp: 2, rollSpeed: 7, rollMax: 420, backTicks: 90, curlTicks: 30, sightAhead: 300, sightAheadLow: 200 },
  scarablet: { width: 34, height: 27, backHeight: 52, hp: 1, rollSpeed: 8, rollMax: 360, backTicks: 70, curlTicks: 24, sightAhead: 260, sightAheadLow: 170 },
};
const rest = {
  scarab: { scale: 1.15, speed: 1.25, leash: 140, sightBehind: 90, sightY: 60, riseTicks: 20, blockedTicks: 10, hurtTicks: 18, deathTicks: 35 },
  scarablet: { scale: 0.85, speed: 1.5, leash: 110, sightBehind: 90, sightY: 60, riseTicks: 20, blockedTicks: 10, hurtTicks: 18, deathTicks: 35 },
};

const ground = (id, x1, x2, y) => ({ id, kind: 'ground', layer: 'path', x1, x2, y });
const block = (id, x1, x2, y, bottom) => ({ id, kind: 'block', layer: 'path', x1, x2, y, bottom });
const shelf = (id, x1, x2, y) => ({ id, kind: 'shelf', layer: 'path', x1, x2, y });
const scarabAt = (type, extra = {}) => ({ id: 's1', type, x: 1000, y: 409, face: 1, ...extra });
function yard(type, { entities, parts = [], floor = [0, 2000] } = {}) {
  const level = structuredClone(crossing);
  level.platforms = [ground('floor', floor[0], floor[1], 409), ground('toad-span', 2100, 2500, 389), ...parts];
  level.shelves = [shelf('perch', 2168, 2232, 284)];
  level.entities = entities ?? [scarabAt(type)];
  level.belfry.lantern = 'none';
  return level;
}
const idle = {};
function run(s, ticks, input = idle, each = () => {}) {
  for (let i = 0; i < ticks; ++i) { game.step(s, typeof input === 'function' ? input(i) : input); each(s, i); }
  return s;
}
const stand = (s, x, y = 409) => Object.assign(s.player, { x, y, grounded: true, vy: 0 });
const first = s => s.monsters[0];
const has = (s, id) => s.events.some(e => e.id === id);

for (const type of ['scarab', 'scarablet']) {
  const card = cards[type];
  const T = card?.tuning;
  const sub = (name, fn) => test(`${type}: ${name}`, fn);
  // One game tick of the card alone (the courier stays where the test put him).
  const look = (s) => { s.events.length = 0; card.step(s, first(s)); return first(s); };
  const world = (opts = {}, courier = null) => {
    const s = game.create({ level: yard(type, opts) });
    if (courier) stand(s, ...courier);
    return s;
  };

  sub('the card is registered before the gargoyle, with frozen tuning from the table', () => {
    assert.ok(card, 'VesperMonsters.' + type + ' exists');
    assert.equal(card.id, type);
    assert.equal(card.placement, 'ground');
    assert.ok(Object.isFrozen(card.tuning));
    for (const [key, value] of Object.entries({ ...expected[type], ...rest[type] })) assert.equal(T[key], value, key);
    assert.deepEqual(Object.keys(T).sort(), Object.keys({ ...expected[type], ...rest[type] }).sort());
    assert.ok(/^[\x20-\x7e]+$/.test(card.label) && /^[\x20-\x7e]+$/.test(card.explain), 'plain ASCII');
    assert.ok(card.label.length > 0 && card.explain.length > 40);
    const keys = Object.entries(globalThis.VesperMonsters).filter(([, c]) => c.id).map(([name]) => name);
    assert.ok(keys.includes('scarab') && keys.includes('scarablet'));
    assert.equal(keys.at(-1), 'gargoyle', 'the gargoyle stays last');
    assert.equal(globalThis.VesperMonsters.kit.id, undefined, 'the kit has no id');
    assert.ok(card.explain.includes(type === 'scarab' ? 'Take a full jump over it' : 'one hit breaks it'));
  });

  sub('a new one walks at home as plain data', () => {
    const s = world();
    const m = first(s);
    assert.deepEqual([m.card, m.phase, m.hp, m.x, m.y, m.homeX, m.face, m.rolled, m.blocked], [type, 'walk', T.hp, 1000, 409, 1000, 1, 0, 0]);
    assert.deepEqual(JSON.parse(JSON.stringify(m)), m);
    const b = card.hitBox(m);
    assert.deepEqual([b.x2 - b.x1, b.y2 - b.y1, (b.x1 + b.x2) / 2, b.y2], [T.width, T.height, 1000, 409]);
  });

  // ---- patrol ----
  sub('it patrols: turns at its leash, at a wall and where the stone ends, and never leaves its stone', () => {
    const far = 100; // the courier is far away and never seen
    const s = world();
    s.god = true;
    const faces = [];
    run(s, 400, idle, t => { stand(t, far); faces.push([first(t).x, first(t).face]); });
    const turn = faces.findIndex(([, f]) => f === -1);
    assert.ok(turn > 0);
    assert.ok(Math.abs(faces[turn - 1][0] - (1000 + T.leash)) <= T.speed + 1e-9, 'at the leash: ' + faces[turn - 1][0]);
    assert.ok(Math.min(...faces.map(f => f[0])) <= 1000 - T.leash + T.speed, 'and back on the other side');
    // A wall.
    const w = world({ parts: [block('wall', 1080, 1200, 309, 435)] });
    w.god = true;
    let top = 0; const seen = new Set();
    run(w, 200, idle, t => { stand(t, far); top = Math.max(top, first(t).x); seen.add(first(t).face); });
    assert.ok(top <= 1080 - T.width / 2 + 1e-9 && seen.has(-1), 'turned at the wall: ' + top);
    // The end of the stone.
    const e = world({ floor: [900, 1100] });
    e.god = true;
    let low = 0;
    run(e, 600, idle, t => { stand(t, far); low = Math.max(low, first(t).y); });
    assert.equal(low, 409);
    assert.ok(first(e).x - T.width / 2 >= 900 - 1 && first(e).x + T.width / 2 <= 1100 + 1, 'on its stone: ' + first(e).x);
  });

  // ---- sight ----
  sub('sight: ahead, crouched, behind, up and through a wall', () => {
    const at = (courier, flags = {}, opts = {}) => {
      const s = world(opts, [courier, 409]);
      Object.assign(s.player, flags);
      return look(s).phase;
    };
    const crouch = { crouched: true, bodyHeight: 39 };
    assert.equal(at(1000 + T.sightAhead - 1), 'curl', 'standing, just inside');
    assert.equal(at(1000 + T.sightAhead + 1), 'walk', 'standing, just outside');
    assert.equal(at(1000 + T.sightAheadLow - 1, crouch), 'curl', 'crouched, just inside');
    assert.equal(at(1000 + T.sightAheadLow + 1, crouch), 'walk', 'crouched, just outside');
    assert.equal(at(1000 + T.sightAheadLow - 1, { sneaking: true }), 'curl', 'sneaking counts as low');
    assert.equal(at(1000 + T.sightAheadLow + 1, { sneaking: true }), 'walk');
    assert.equal(at(1000 - T.sightBehind + 1), 'curl', 'behind, just inside');
    assert.equal(at(1000 - T.sightBehind - 1), 'walk', 'behind, just outside');
    // Up: his middle (feet - 34.5 standing) against the scarab's middle.
    const mid = 409 - T.height / 2;
    const feetForMiddleAbove = up => mid - up + 34.5;
    const high = up => {
      const s = world({}, [1100, feetForMiddleAbove(up)]);
      return look(s).phase;
    };
    assert.equal(high(T.sightY), 'curl', 'exactly 60 above is seen');
    assert.equal(high(T.sightY + 1), 'walk', 'more than 60 above is not');
    // Through stone: a wall between them.
    assert.equal(at(1250, {}, { parts: [block('wall', 1100, 1120, 309, 435)] }), 'walk', 'not through a wall');
    assert.equal(at(1250, {}, { parts: [block('wall', 1500, 1520, 309, 435)] }), 'curl', 'a wall behind him does not matter');
  });

  // ---- curl and roll ----
  // The courier stands 150 px ahead in god mode (so the roll cannot catch him); play until `done` or `max` ticks.
  function play(opts, courierX, until, max = 600) {
    const s = world(opts);
    s.god = true;
    const log = [];
    for (let i = 0; i < max; i++) {
      stand(s, courierX);
      game.step(s, idle);
      const m = first(s);
      log.push({ phase: m.phase, x: m.x, y: m.y, vx: m.vx, face: m.face, grounded: m.grounded, rolled: m.rolled, events: s.events.map(e => e.id) });
      if (until(m, log)) break;
    }
    return { s, log };
  }

  sub('curl: on sight it faces him, wakes, stands still for the curl ticks and then rolls', () => {
    const { log } = play({}, 930, (m, l) => l.length > T.curlTicks + 3);
    assert.equal(log[0].phase, 'curl');
    assert.equal(log[0].face, -1, 'it turned to him (he is behind it)');
    assert.ok(log[0].events.includes('enemy-wake'));
    const curled = log.filter(e => e.phase === 'curl');
    assert.equal(curled.length, T.curlTicks, 'curled for exactly the curl ticks');
    assert.ok(curled.every(e => e.x === 1000), 'and stood still');
    assert.equal(log[T.curlTicks].phase, 'roll');
    assert.equal(log[T.curlTicks].face, -1, 'it does not re-aim');
  });

  sub('roll: moves at roll speed and ends on its back after the longest roll', () => {
    const { log } = play({}, 1250, (m, l) => l.at(-1).phase === 'back');
    const rolling = log.filter(e => e.phase === 'roll');
    assert.ok(rolling.length > 5);
    for (let i = 1; i < rolling.length; i++) assert.ok(Math.abs(rolling[i].x - rolling[i - 1].x - T.rollSpeed) < 1e-9, 'steps by rollSpeed');
    const end = log.at(-1);
    assert.equal(end.phase, 'back');
    assert.equal(end.x, 1000 + T.rollMax);
    assert.equal(end.rolled, T.rollMax);
    assert.equal(end.vx, 0);
  });

  sub('roll: at a wall it cues, hops back and lies on its back after landing', () => {
    const { log } = play({ parts: [block('wall', 1200, 1300, 309, 435)] }, 1150, (m, l) => l.at(-1).phase === 'back' && l.at(-1).grounded);
    const bonk = log.findIndex(e => e.phase === 'back');
    assert.ok(bonk > 0 && log[bonk - 1].phase === 'roll');
    assert.ok(log[bonk].events.includes('debris-stone'));
    assert.equal(log[bonk].x, 1200 - T.width / 2);
    assert.equal(log[bonk].grounded, false, 'hopping');
    assert.ok(log[bonk].vx < 0);
    const end = log.at(-1);
    assert.equal(end.phase, 'back');
    assert.equal(end.vx, 0, 'at rest after landing');
    assert.ok(end.x < 1200 - T.width / 2 && end.x > 1200 - T.width / 2 - 60, 'a small hop: ' + end.x);
    assert.equal(end.y, 409);
  });

  sub('roll: where the stone ends it stops with its feet on the stone and lies on its back', () => {
    const { log } = play({ floor: [900, 1200] }, 1150, (m, l) => l.at(-1).phase === 'back');
    const end = log.at(-1);
    assert.equal(end.phase, 'back');
    assert.ok(end.x + T.width / 2 <= 1200 + 1e-9 && end.x + T.width / 2 >= 1200 - T.rollSpeed, 'at the edge: ' + end.x);
    assert.ok(log.every(e => e.y === 409), 'never fell');
    assert.equal(end.vx, 0);
  });

  sub('back lasts its ticks, rise its ticks, then it walks facing the way it rolled', () => {
    const { log } = play({}, 1250, (m, l) => l.some(e => e.phase === 'walk' && l.some(f => f.phase === 'rise')));
    const count = phase => log.filter(e => e.phase === phase).length;
    assert.equal(count('back'), T.backTicks);
    assert.equal(count('rise'), T.riseTicks);
    const i = log.findLastIndex(e => e.phase === 'rise');
    assert.equal(log[i + 1].phase, 'walk');
    assert.equal(log[i + 1].face, 1);
  });

  // ---- hits ----
  sub('hits: stopped while curled, rolling or rising; counted while walking or on its back', () => {
    for (const phase of ['curl', 'roll', 'rise']) {
      const s = world();
      const m = first(s);
      m.phase = phase;
      s.events.length = 0;
      card.hurt(s, m, { x: m.x, y: m.y - 20 });
      assert.equal(m.hp, T.hp, phase + ' keeps its hp');
      assert.equal(m.blocked, T.blockedTicks);
      assert.ok(has(s, 'debris-stone'));
      assert.equal(m.phase, phase);
    }
    const w = world({}, [900, 409]);
    const m = first(w);
    w.events.length = 0;
    card.hurt(w, m, { x: m.x, y: m.y - 20 });
    assert.equal(m.hp, T.hp - 1);
    if (T.hp > 1) {
      assert.equal(m.phase, 'curl', 'a walking hit curls it');
      assert.equal(m.face, -1, 'facing the courier');
      assert.ok(has(w, 'hit-censer'));
      assert.equal(m.blocked, 0);
      m.phase = 'back';
      w.events.length = 0;
      card.hurt(w, m, { x: m.x, y: m.y - 20 });
      assert.equal(m.hp, 0);
      assert.equal(m.deadTicks, T.deathTicks);
      assert.ok(has(w, 'break-scarab'));
    } else {
      assert.equal(m.deadTicks, T.deathTicks);
      assert.ok(has(w, 'break-scarab'));
    }
    assert.equal(card.hitBox(m), null, 'a dead one has no box');
    // On its back.
    const b = world();
    const n = first(b);
    n.phase = 'back';
    b.events.length = 0;
    card.hurt(b, n, { x: n.x, y: n.y - 46 });
    assert.equal(n.hp, T.hp - 1);
    assert.equal(n.phase, 'back');
    assert.ok(has(b, T.hp > 1 ? 'hit-censer' : 'break-scarab'));
  });

  sub('the hit box: never null alive, 52 high on its back, the body height otherwise', () => {
    const s = world();
    const m = first(s);
    for (const phase of ['walk', 'curl', 'roll', 'back', 'rise']) {
      m.phase = phase;
      const b = card.hitBox(m);
      assert.ok(b, phase + ' has a box');
      assert.equal(b.y2, 409);
      assert.equal(b.y2 - b.y1, phase === 'back' ? 52 : T.height, phase);
      assert.equal(b.x2 - b.x1, T.width);
    }
    m.hp = 0;
    assert.equal(card.hitBox(m), null);
  });

  // ---- throws through the game ----
  const thrower = (flags, setup = () => {}) => {
    const s = game.create({ level: yard(type, { entities: [scarabAt(type, { face: 1 })] }) });
    s.god = true;
    stand(s, 880);
    s.player.face = 1;
    setup(s);
    for (let i = 0; i < 60; i++) {
      stand(s, 880);
      game.step(s, i === 0 ? flags : idle);
    }
    return s;
  };

  sub('a standing knife passes over a walking one, a crouched knife hits it, a standing knife hits it on its back', () => {
    const over = thrower({ throw: true });
    assert.equal(first(over).hp, T.hp, 'a standing throw flies over');
    const low = thrower({ throw: true, down: true });
    assert.equal(first(low).hp, T.hp - 1, 'a crouched throw hits');
    const back = thrower({ throw: true }, s => { first(s).phase = 'back'; });
    assert.equal(first(back).hp, T.hp - 1, 'a standing throw hits one on its back');
  });

  // ---- contact ----
  sub('contact: catches walking, curled and rolling; harmless on its back, rising and dead', () => {
    const s = world();
    const m = first(s);
    stand(s, m.x + 5);
    for (const phase of ['walk', 'curl', 'roll']) { m.phase = phase; assert.equal(card.contact(s, m), true, phase); }
    for (const phase of ['back', 'rise']) { m.phase = phase; assert.equal(card.contact(s, m), false, phase); }
    m.phase = 'walk'; m.hp = 0; m.deadTicks = 10;
    assert.equal(card.contact(s, m), false, 'dead');
    m.hp = T.hp; m.deadTicks = 0;
    stand(s, m.x + T.width / 2 + s.level.bodyHalfWidth + 0.5);
    assert.equal(card.contact(s, m), false, 'beside it');
    stand(s, m.x, m.y - T.height - 1);
    assert.equal(card.contact(s, m), false, 'over it');
  });

  // ---- fairness, with the real courier ----
  // The scarab at 1500 faces left at the courier, who comes from the left. `policy(s, phaseBefore)` gives his input.
  function encounter(startX, policy) {
    const s = game.create({ level: yard(type, { entities: [scarabAt(type, { x: 1500, face: -1 })] }) });
    stand(s, startX);
    let rolled = false, closest = Infinity, backAt = null;
    for (let i = 0; i < 400; i++) {
      const m = first(s);
      const input = policy(s, m);
      game.step(s, input);
      const n = first(s);
      if (n.phase === 'roll') rolled = true;
      if (rolled) closest = Math.min(closest, Math.abs(s.player.x - n.x));
      if (backAt === null && rolled && n.phase === 'back' && n.grounded) backAt = { scarab: n.x, courier: s.player.x, tick: i };
      if (s.retries || backAt) break;
    }
    return { s, rolled, closest, backAt, caught: s.retries > 0 };
  }

  sub('fair: a courier who walks up and holds jump when it starts to roll is not caught and it ends on its back behind him', () => {
    let jumping = false;
    const r = encounter(1000, (s, m) => {
      if (m.phase === 'roll') jumping = true;
      return { right: true, jump: jumping };
    });
    assert.ok(r.rolled, 'it rolled');
    assert.equal(r.caught, false, 'not caught');
    assert.ok(r.backAt, 'it ended on its back');
    assert.ok(r.backAt.scarab < r.backAt.courier, 'behind him: ' + JSON.stringify(r.backAt));
  });

  sub('fair: a courier who stands still and jumps as the roll comes is not caught', () => {
    let jumping = false;
    const r = encounter(1200, (s, m) => {
      if (m.phase === 'roll' && Math.abs(s.player.x - m.x) <= 150) jumping = true;
      return { jump: jumping };
    });
    assert.ok(r.rolled);
    assert.equal(r.caught, false);
    assert.ok(r.backAt && r.backAt.scarab < r.backAt.courier);
  });

  sub('fair: standing where it saw him, a window of jump ticks around the start of the roll gets over it', () => {
    // The courier stops at 1200 (it sees him on tick 0). Jump from step `at`, held for a full 45 ticks; the roll starts on step `rollAt`.
    const trial = at => {
      const s = game.create({ level: yard(type, { entities: [scarabAt(type, { x: 1500, face: -1 })] }) });
      stand(s, 1200);
      let rollAt = null, rolled = false, backed = false;
      for (let i = 0; i < 400 && !s.retries && !backed; i++) {
        game.step(s, { jump: at !== null && i >= at && i < at + 45 });
        const m = first(s);
        if (m.phase === 'roll') { rolled = true; if (rollAt === null) rollAt = i; }
        if (rolled && m.phase === 'back' && m.grounded) backed = true;
      }
      return { rollAt, caught: s.retries > 0, rolled };
    };
    const base = trial(null);
    assert.ok(base.rolled && base.caught, 'a courier who stays put is caught');
    let alive = 0;
    for (let d = -40; d <= 40; d++) {
      const r = trial(Math.max(0, base.rollAt + d));
      if (base.rollAt + d >= 0 && r.rolled && !r.caught) alive++;
    }
    assert.ok(alive >= 20, 'surviving jump ticks around the roll start: ' + alive);
  });

  sub('fair: a courier who does nothing is caught', () => {
    const r = encounter(1200, () => ({}));
    assert.ok(r.rolled);
    assert.equal(r.caught, true);
  });

  // ---- plain data ----
  sub('plain data: a JSON copy and a structured clone step like the original; a respawn starts it again', () => {
    const script = i => (i < 60 ? 1250 : i < 120 ? 1700 : i < 160 ? 1050 : 400);
    const s = world();
    s.god = true;
    const m = first(s);
    for (let i = 0; i < 100; i++) { stand(s, script(i)); game.step(s, idle); }
    assert.deepEqual(JSON.parse(JSON.stringify(first(s))), first(s));
    const a = JSON.parse(JSON.stringify(s)), b = structuredClone(s);
    for (let i = 100; i < 200; i++) {
      for (const t of [s, a, b]) { stand(t, script(i)); game.step(t, idle); }
      assert.deepEqual(first(a), first(s), 'JSON copy at tick ' + i);
      assert.deepEqual(first(b), first(s), 'structured clone at tick ' + i);
    }
    assert.equal(first(s), m, 'same instance throughout');
    assert.deepEqual(JSON.parse(JSON.stringify(first(s))), first(s));
    const phases = new Set();
    const t = world(); t.god = true;
    for (let i = 0; i < 400; i++) { stand(t, i % 200 < 120 ? 1250 : 100); game.step(t, idle); phases.add(first(t).phase); }
    assert.ok(['walk', 'curl', 'roll', 'back', 'rise'].every(p => phases.has(p)), 'the mixed run met every phase: ' + [...phases]);
    // A respawn.
    const r = world();
    first(r).hp = T.hp; first(r).phase = 'back'; first(r).x = 1300;
    stand(r, 1200); r.player.y = r.level.fallY + 5;
    game.step(r, idle);
    const n = first(r);
    assert.deepEqual([n.phase, n.x, n.y, n.hp, n.face, n.rolled, n.blocked], ['walk', 1000, 409, T.hp, 1, 0, 0]);
  });

  // ---- level check ----
  sub('check: info on a stone shorter than 120 px, nothing on a long one', () => {
    const e = scarabAt(type);
    assert.deepEqual(card.check(yard(type), e), []);
    const found = card.check(yard(type, { floor: [950, 1060] }), e);
    assert.equal(found.length, 1);
    assert.equal(found[0].severity, 'info');
    assert.equal(found[0].entity, 's1');
    assert.equal(card.check(yard(type, { floor: [940, 1060] }), e).length, 0, '120 px is enough');
    assert.deepEqual(card.check(yard(type, { entities: [scarabAt(type, { y: 300 })] }), scarabAt(type, { y: 300 })), [], 'no stone is the builder\'s finding');
  });
}

// ---- drawing: a recording stub of the drawing context, in a box that has the art kit ----
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const demoDir = path.resolve(__dirname, '../../demos/vesper-lines');
function artBox() {
  const box = vm.createContext({});
  for (const file of ['scenery.js', 'cast.js', 'action.js', 'scene.js', 'level-data.js', 'monsters.js', 'play.js', 'play-art.js']) {
    vm.runInContext(fs.readFileSync(path.join(demoDir, file), 'utf8'), box, { filename: file });
  }
  return box;
}
function recorder() {
  const ops = [];
  const d = Object.fromEntries(['poly', 'line', 'beam', 'disc'].map(kind => [kind, (...args) => {
    const points = kind === 'disc' ? [[args[0], args[1]]] : args[0];
    for (const xy of points) assert.ok(Array.from(xy).every(Number.isFinite), 'finite ' + kind);
    ops.push({ kind, args });
  }]));
  return { d, ops };
}
// The middle of everything a drawing put down, and its widest reach.
function extent(ops) {
  const xs = [], ys = [];
  for (const { kind, args } of ops) for (const [x, y] of (kind === 'disc' ? [[args[0], args[1]]] : args[0])) { xs.push(x); ys.push(y); }
  return { x1: Math.min(...xs), x2: Math.max(...xs), y1: Math.min(...ys), y2: Math.max(...ys) };
}

for (const type of ['scarab', 'scarablet']) {
  const setup = () => {
    const box = artBox();
    const card = box.VesperMonsters[type];
    const s = box.VesperPlay.create({ level: JSON.parse(JSON.stringify(yard(type))) });
    const m = s.monsters[0];
    const draw = (cam = 700, mutate = {}) => { Object.assign(m, mutate); const r = recorder(); card.draw(r.d, m, cam, 2.1); return r.ops; };
    return { card, m, draw };
  };
  test(`${type}: it draws in every phase, blocked and hurt, inside the camera and nothing far outside`, () => {
    const { card, m, draw } = setup();
    const walking = draw();
    assert.ok(walking.length >= 6, 'something is drawn');
    const box = extent(walking);
    assert.ok(box.x1 > m.x - 700 - 60 && box.x2 < m.x - 700 + 60 && box.y1 > m.y - 60 && box.y2 < m.y + 12, 'close to the body: ' + JSON.stringify(box));
    assert.equal(draw(3700).length, 0, 'far off screen');
    assert.equal(draw(-3700).length, 0, 'far off screen on the other side');
    for (const phase of ['walk', 'curl', 'roll', 'back', 'rise']) {
      for (const phaseTicks of [0, 5, card.tuning.curlTicks - 1, card.tuning.backTicks - 1]) {
        for (const face of [1, -1]) {
          const ops = draw(700, { phase, phaseTicks, face, spin: 33, walked: 91, blocked: 0, hurtTicks: 0, hp: card.tuning.hp });
          assert.ok(ops.length >= 4, phase + ' draws');
        }
      }
    }
    m.phase = 'roll'; m.blocked = 7;
    assert.ok(draw().length > 0, 'blocked');
    m.blocked = 0; m.phase = 'back'; m.hurtTicks = 9;
    assert.ok(draw().length > 0, 'hurt on its back');
    m.hurtTicks = 0; m.phase = 'walk';
    m.hp = 0; m.deadTicks = card.tuning.deathTicks;
    assert.ok(draw().length > 0, 'the wreck flies apart');
    m.deadTicks = 0;
    assert.equal(draw().length, 0, 'nothing is left of it');
  });
  test(`${type}: the states look different from one another and move with the walk, the curl and the roll`, () => {
    const { card, m, draw } = setup();
    const pose = (phase, rest = {}) => JSON.stringify(draw(700, { phase, phaseTicks: 4, walked: 0, spin: 0, blocked: 0, hurtTicks: 0, face: 1, ...rest }));
    const all = ['walk', 'curl', 'roll', 'back', 'rise'].map(p => pose(p));
    assert.equal(new Set(all).size, 5, 'five different pictures');
    assert.notEqual(pose('walk', { walked: 0 }), pose('walk', { walked: 20 }), 'the legs step with the distance walked');
    assert.notEqual(pose('curl', { phaseTicks: 2 }), pose('curl', { phaseTicks: card.tuning.curlTicks - 2 }), 'the shell rounds over the curl');
    assert.notEqual(pose('roll', { spin: 0 }), pose('roll', { spin: 20 }), 'the disc turns with the distance rolled');
    assert.equal(pose('roll', { spin: 0 }), pose('roll', { spin: 0 }), 'and it is a function of the state');
    assert.notEqual(pose('back', { phaseTicks: 3 }), pose('back', { phaseTicks: 9 }), 'the legs wave on its back');
    assert.notEqual(pose('back', { blocked: 0, hurtTicks: 0 }), pose('back', { hurtTicks: 5 }), 'a hit on its back shows');
    assert.notEqual(pose('roll', { blocked: 0 }), pose('roll', { blocked: 3 }), 'a glancing throw shakes it');
    assert.notEqual(pose('walk', { face: 1 }), pose('walk', { face: -1 }), 'it faces the way it goes');
    assert.notEqual(pose('rise', { phaseTicks: 2 }), pose('rise', { phaseTicks: 15 }), 'it turns back over');
    // The disc turns about its own centre: its middle does not move as it rolls.
    const middle = spin => { const b = extent(draw(700, { phase: 'roll', spin, face: 1 })); return [(b.x1 + b.x2) / 2, (b.y1 + b.y2) / 2]; };
    const a = middle(0), b = middle(37);
    assert.ok(Math.abs(a[0] - b[0]) < 2 && Math.abs(a[1] - b[1]) < 2, 'the rolling disc turns in place: ' + a + ' ' + b);
  });
}
test('the two cards draw at different sizes', () => {
  const box = artBox();
  const size = type => {
    const card = box.VesperMonsters[type];
    const s = box.VesperPlay.create({ level: JSON.parse(JSON.stringify(yard(type))) });
    const r = recorder();
    card.draw(r.d, s.monsters[0], 700, 0);
    const e = extent(r.ops);
    return { w: e.x2 - e.x1, h: e.y2 - e.y1 };
  };
  const big = size('scarab'), small = size('scarablet');
  assert.ok(big.w > small.w * 1.2 && big.h > small.h * 1.2, JSON.stringify({ big, small }));
});
