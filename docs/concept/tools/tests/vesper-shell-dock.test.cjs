// The dock: a registry of tools with start and stop, error isolation, the speed product and the view merge.
// It lives in shell-dock.js and never touches the page, so Node loads it as it is.
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../../demos/vesper-lines/shell-dock.js');
const { create } = globalThis.VesperDock;

// A tool that writes what happens to it into `log`.
function tool(log, name, extra = {}) {
  return {
    name,
    scenes: extra.scenes ?? {},
    start(services, signal) {
      log.push(name + ':start');
      if (extra.start) extra.start(services, signal);
      return { stop() { log.push(name + ':stop' + (signal.aborted ? ':aborted' : ':open')); }, ...(extra.hooks ?? {}) };
    },
  };
}
const dockWith = () => { const reports = []; return { reports, dock: create({ report: (...args) => reports.push(args) }) }; };

test('VesperDock is frozen and offers create and pick', () => {
  assert.ok(Object.isFrozen(globalThis.VesperDock));
  assert.deepEqual(Object.keys(globalThis.VesperDock), ['create', 'pick']);
});

test('tools see only register and services of VesperShell; the dock is taken once by the page', () => {
  assert.deepEqual(Object.keys(globalThis.VesperShell).sort(), ['register', 'services']);
  assert.equal(typeof globalThis.VesperDockHost.take(), 'object');
  assert.throws(() => globalThis.VesperDockHost.take());
});

test('pick keeps a scene that is in the table and falls back to play for one that is gone', () => {
  const table = { play: {}, watch: {} };
  assert.equal(globalThis.VesperDock.pick(table, 'watch'), 'watch');
  assert.equal(globalThis.VesperDock.pick(table, 'builder'), 'play');
  assert.equal(globalThis.VesperDock.pick(table, undefined), 'play');
  assert.equal(globalThis.VesperDock.pick(table, 'toString'), 'play');
});

test('a tool whose hook throws while its scene is active takes the scene out of the table, and pick then gives play', () => {
  const { dock } = dockWith(), game = { play: { kind: 'play' }, watch: { kind: 'play' } };
  dock.register({ name: 'b', scenes: { builder: { kind: 'play' } }, start: () => ({ tick() { throw new Error('boom'); } }) });
  dock.start({});
  const table = () => ({ ...game, ...dock.scenes() });
  assert.equal(globalThis.VesperDock.pick(table(), 'builder'), 'builder');
  dock.call('tick');
  assert.equal('builder' in table(), false);
  assert.equal(globalThis.VesperDock.pick(table(), 'builder'), 'play');
  assert.equal(dock.callTool('b', 'enter', 'builder'), undefined, 'a halted tool is not called');
});

test('registers and starts in order', () => {
  const log = [], { dock } = dockWith(), services = { id: 'services' }, seen = [];
  dock.register(tool(log, 'a', { start: s => seen.push(s) }));
  dock.register(tool(log, 'b', { start: s => seen.push(s) }));
  assert.equal(dock.running(), false);
  dock.start(services);
  assert.deepEqual(log, ['a:start', 'b:start']);
  assert.deepEqual(seen, [services, services]);
  assert.equal(dock.running(), true);
});

test('duplicate name throws', () => {
  const { dock } = dockWith();
  dock.register({ name: 'a', start: () => ({}) });
  assert.throws(() => dock.register({ name: 'a', start: () => ({}) }), /a/);
});

test('duplicate scene key throws', () => {
  const { dock } = dockWith();
  dock.register({ name: 'a', scenes: { one: { kind: 'play' } }, start: () => ({}) });
  assert.throws(() => dock.register({ name: 'b', scenes: { one: { kind: 'play' } }, start: () => ({}) }), /one/);
  dock.register({ name: 'c', scenes: { two: { kind: 'play' } }, start: () => ({}) });
});

test('a start that throws leaves the others running and is reported once', () => {
  const log = [], { dock, reports } = dockWith();
  dock.register(tool(log, 'a'));
  dock.register({ name: 'bad', start() { throw new Error('boom'); } });
  dock.register(tool(log, 'c', { hooks: { ping: () => log.push('c:ping') } }));
  dock.register(tool(log, 'a2', { hooks: { ping: () => log.push('a2:ping') } }));
  dock.start({});
  assert.equal(reports.length, 1);
  assert.match(String(reports[0].join(' ')), /bad/);
  dock.call('ping');
  dock.call('ping');
  assert.deepEqual(log.filter(x => x.endsWith('ping')), ['c:ping', 'a2:ping', 'c:ping', 'a2:ping']);
  assert.equal(reports.length, 1, 'later calls do not report the stopped tool again');
});

test('call reaches only tools that have the hook', () => {
  const log = [], { dock } = dockWith();
  dock.register(tool(log, 'a', { hooks: { tick: (...args) => log.push(['a', ...args]) } }));
  dock.register(tool(log, 'b'));
  dock.register(tool(log, 'c', { hooks: { tick: (...args) => log.push(['c', ...args]) } }));
  dock.start({});
  log.length = 0;
  dock.call('tick', 1, 'x');
  assert.deepEqual(log, [['a', 1, 'x'], ['c', 1, 'x']]);
  dock.call('nothing');
});

test('call does nothing while the dock is stopped', () => {
  const log = [], { dock } = dockWith();
  dock.register(tool(log, 'a', { hooks: { tick: () => log.push('tick') } }));
  dock.call('tick');
  dock.start({}); dock.stop(); log.length = 0;
  dock.call('tick');
  assert.deepEqual(log, []);
});

test('a hook that throws stops that tool, runs its stop, and later calls skip it', () => {
  const log = [], { dock, reports } = dockWith();
  dock.register(tool(log, 'a', { hooks: { tick: () => { log.push('a:tick'); throw new Error('bad hook'); } } }));
  dock.register(tool(log, 'b', { hooks: { tick: () => log.push('b:tick') } }));
  dock.start({});
  log.length = 0;
  dock.call('tick');
  assert.deepEqual(log, ['a:tick', 'a:stop:aborted', 'b:tick'], 'a throw stops the tool, then the call continues');
  assert.equal(reports.length, 1);
  assert.match(String(reports[0].join(' ')), /a/);
  log.length = 0;
  dock.call('tick');
  assert.deepEqual(log, ['b:tick']);
  assert.equal(reports.length, 1);
  log.length = 0;
  dock.stop();
  assert.deepEqual(log, ['b:stop:aborted'], 'a tool that was stopped by an error is not stopped again');
});

test('a stop that throws is reported and does not hide the others', () => {
  const log = [], { dock, reports } = dockWith();
  dock.register({ name: 'a', start: () => ({ stop() { log.push('a:stop'); } }) });
  dock.register({ name: 'b', start: () => ({ stop() { throw new Error('stop failed'); } }) });
  dock.start({});
  dock.stop();
  assert.deepEqual(log, ['a:stop']);
  assert.equal(reports.length, 1);
});

test('speed multiplies valid results and ignores 0, 2, NaN and undefined', () => {
  const { dock } = dockWith();
  assert.equal(dock.speed(), 1, 'no tools');
  const results = [0.5, 0, 2, NaN, undefined, 0.5, -1, Infinity, '0.5', 1];
  results.forEach((value, i) => dock.register({ name: 't' + i, start: () => ({ speed: () => value }) }));
  dock.register({ name: 'none', start: () => ({}) });
  dock.start({});
  assert.equal(dock.speed(), 0.25);
});

test('speed of a tool that throws counts as 1 and stops the tool', () => {
  const { dock, reports } = dockWith();
  dock.register({ name: 'a', start: () => ({ speed() { throw new Error('x'); } }) });
  dock.register({ name: 'b', start: () => ({ speed: () => 0.5 }) });
  dock.start({});
  assert.equal(dock.speed(), 0.5);
  assert.equal(reports.length, 1);
  assert.equal(dock.speed(), 0.5);
  assert.equal(reports.length, 1);
});

test('view merges results, later tool wins', () => {
  const { dock } = dockWith(), seen = [];
  dock.register({ name: 'a', start: () => ({ view: o => { seen.push(o); return { tint: true, depth: false }; } }) });
  dock.register({ name: 'b', start: () => ({ view: () => ({ depth: true, glow: false }) }) });
  dock.register({ name: 'c', start: () => ({ view: () => undefined }) });
  dock.register({ name: 'd', start: () => ({}) });
  assert.deepEqual(dock.view({ mode: 'play' }), {}, 'nothing running');
  dock.start({});
  const options = { mode: 'play' };
  assert.deepEqual(dock.view(options), { tint: true, depth: true, glow: false });
  assert.deepEqual(seen, [options]);
  assert.deepEqual(options, { mode: 'play' }, 'the options are not changed');
});

test('scenes lists the scenes of running tools with their owner', () => {
  const { dock } = dockWith();
  dock.register({ name: 'a', scenes: { one: { kind: 'play', hint: 'h' } }, start: () => ({}) });
  dock.register({ name: 'b', scenes: { two: { kind: 'film' }, three: { kind: 'play' } }, start: () => ({}) });
  assert.deepEqual(dock.scenes(), {}, 'nothing runs yet');
  dock.start({});
  assert.deepEqual(dock.scenes(), { one: { kind: 'play', hint: 'h', tool: 'a' }, two: { kind: 'film', tool: 'b' }, three: { kind: 'play', tool: 'b' } });
  dock.stop();
  assert.deepEqual(dock.scenes(), {});
});

test('callTool calls one running tool and returns what its hook returned', () => {
  const log = [], { dock } = dockWith();
  dock.register(tool(log, 'a', { hooks: { enter: key => 'a' + key } }));
  dock.register(tool(log, 'b', { hooks: { enter: key => 'b' + key } }));
  dock.start({});
  assert.equal(dock.callTool('b', 'enter', 'x'), 'bx');
  assert.equal(dock.callTool('nobody', 'enter', 'x'), undefined);
  assert.equal(dock.callTool('a', 'missing'), undefined);
});

test('stop aborts each signal before stop() and runs in reverse order', () => {
  const log = [], { dock } = dockWith(), signals = [];
  for (const name of ['a', 'b', 'c']) dock.register(tool(log, name, { start: (s, signal) => signals.push(signal) }));
  dock.start({});
  log.length = 0;
  dock.stop();
  assert.deepEqual(log, ['c:stop:aborted', 'b:stop:aborted', 'a:stop:aborted']);
  assert.ok(signals.every(signal => signal.aborted));
  assert.equal(dock.running(), false);
});

test('stop twice is harmless', () => {
  const log = [], { dock } = dockWith();
  dock.register(tool(log, 'a'));
  dock.stop();
  dock.start({});
  dock.stop();
  dock.stop();
  assert.deepEqual(log, ['a:start', 'a:stop:aborted']);
});

test('start after stop gives each tool a fresh signal and calls start again', () => {
  const log = [], { dock } = dockWith(), signals = [];
  dock.register(tool(log, 'a', { start: (s, signal) => signals.push(signal) }));
  dock.start({});
  dock.stop();
  dock.start({});
  assert.equal(signals.length, 2);
  assert.notEqual(signals[0], signals[1]);
  assert.equal(signals[0].aborted, true);
  assert.equal(signals[1].aborted, false);
  assert.deepEqual(log, ['a:start', 'a:stop:aborted', 'a:start']);
  assert.equal(dock.running(), true);
});

test('a second start while running does not start a tool twice', () => {
  const log = [], { dock } = dockWith();
  dock.register(tool(log, 'a'));
  dock.start({});
  dock.start({});
  assert.deepEqual(log, ['a:start']);
});

test('a tool that registers badly is refused', () => {
  const { dock } = dockWith();
  assert.throws(() => dock.register({ start: () => ({}) }));
  assert.throws(() => dock.register({ name: 'x' }));
});

test('a tool that registers after the dock was taken and started waits for the next start; each start starts all of them again', () => {
  const log = [], { dock } = dockWith();
  dock.register(tool(log, 'a'));
  dock.start({});
  dock.register(tool(log, 'late'));
  assert.deepEqual(log, ['a:start'], 'a late tool is not started by a start that has happened');
  assert.deepEqual(Object.keys(dock.scenes()), []);
  dock.stop();
  dock.start({});
  assert.deepEqual(log, ['a:start', 'a:stop:aborted', 'a:start', 'late:start']);
  dock.stop();
  assert.deepEqual(log.slice(-2), ['late:stop:aborted', 'a:stop:aborted']);
});

test('scenes leaves out the keys the game reserves and reports each once', () => {
  const { dock, reports } = dockWith();
  dock.register({ name: 'a', scenes: { play: { kind: 'play' }, extra: { kind: 'play' } }, start: () => ({}) });
  dock.start({});
  const reserved = ['play', 'watch', 'toad', 'belfry'];
  assert.deepEqual(Object.keys(dock.scenes(reserved)), ['extra'], 'the tool scene named like a game scene is ignored');
  assert.equal(dock.scenes(reserved).extra.tool, 'a');
  dock.scenes(reserved);
  assert.equal(reports.length, 1, 'reported once');
  assert.match(String(reports[0][0]), /"play"/);
  assert.deepEqual(Object.keys(dock.scenes()).sort(), ['extra', 'play'], 'without a reserved list nothing is left out');
});

test('layout is called on every tool that has it and a throw stops only that tool', () => {
  const log = [], { dock, reports } = dockWith();
  const seen = tool => ({ layout: mode => log.push(tool + ':layout:' + mode) });
  dock.register(tool(log, 'a', { hooks: seen('a') }));
  dock.register(tool(log, 'bad', { hooks: { layout: () => { throw new Error('layout boom'); } } }));
  dock.register(tool(log, 'none'));
  dock.register(tool(log, 'c', { hooks: seen('c') }));
  dock.start({});
  log.length = 0;
  dock.call('layout', 'screen');
  assert.deepEqual(log, ['a:layout:screen', 'bad:stop:aborted', 'c:layout:screen'], 'each tool with the hook is called; the one that throws is stopped');
  assert.equal(reports.length, 1);
  assert.match(String(reports[0][0]), /"bad".*layout\(\)/);
  log.length = 0;
  dock.call('layout', 'off');
  assert.deepEqual(log, ['a:layout:off', 'c:layout:off'], 'the others go on, the stopped one is not called again');
});
