// The dock: a registry of tools that attach to the game page without the page knowing their names. It never touches the page
// (no document, window or storage), so Node can load it and test it as it is.
//   register({name, scenes, start})  - once per tool, at the top level of its script; throws on a name or a scene key that is taken
//   start(services)                  - calls start(services, signal) of each tool in registration order and keeps the hooks it returns
//   stop()                           - aborts every signal, then calls each stop() in reverse order; safe to call twice
//   call(hook, ...args)              - calls the hook on every running tool that has it; a throw is reported once and stops that tool
//   scenes(reserved)                 - the scenes of the running tools, without the keys in `reserved` (reported once)
//   speed(), view(options)           - the product of the tools' speeds and the merge of their view options
// A tool's hooks are optional: enter, leave, tick, speed, view, draw, marks, show, reset, frame, available, layout, stop.
//   layout(mode)  - the page's fullscreen mode, 'off', 'screen' or 'window': on every change, and once right after the tool starts, so a
//                   tool started in fullscreen knows. A tool collapses or expands by it; its stop() undoes whatever its layout set.
(() => {
  'use strict';
  const finiteSpeed = value => typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= 1;

  function create({report = console.error} = {}) {
    const tools = [];          // registered, in order: {name, scenes, start, hooks, controller}; `hooks` is null while the tool is stopped
    const taken = new Set();
    let on = false;
    const alive = () => tools.filter(t => t.hooks);

    // Stop one tool: its signal first, then its own stop(); neither can break the game.
    function halt(tool) {
      const {hooks, controller} = tool;
      tool.hooks = null; tool.controller = null;
      controller?.abort();
      stopHook(tool, hooks);
    }
    function stopHook(tool, hooks) {
      try { hooks?.stop?.(); } catch (error) { report('The tool "' + tool.name + '" failed to stop.', error); }
    }
    // A hook that throws is reported once and its tool stops; the others go on.
    function guarded(tool, hook, args) {
      try { return {ok: true, value: tool.hooks[hook](...args)}; }
      catch (error) {
        report('The tool "' + tool.name + '" failed in ' + hook + '() and was stopped.', error);
        halt(tool);
        return {ok: false};
      }
    }

    function register(definition) {
      const {name, scenes = {}, start} = definition ?? {};
      if (typeof name !== 'string' || !name) throw new TypeError('A tool needs a name.');
      if (typeof start !== 'function') throw new TypeError('The tool "' + name + '" needs a start function.');
      if (tools.some(t => t.name === name)) throw new Error('The tool "' + name + '" is already registered.');
      for (const key of Object.keys(scenes)) {
        if (taken.has(key)) throw new Error('The scene "' + key + '" is already taken.');
      }
      for (const key of Object.keys(scenes)) taken.add(key);
      tools.push({name, scenes, start, hooks: null, controller: null});
    }

    function start(services) {
      if (on) return;
      on = true;
      for (const tool of tools) {
        const controller = new AbortController();
        try {
          tool.hooks = tool.start(services, controller.signal) ?? {};
          tool.controller = controller;
        } catch (error) {
          // A start that throws after partial setup gets only its signal aborted (so its listeners go); its stop() is not called.
          report('The tool "' + tool.name + '" could not start.', error);
          controller.abort();
          tool.hooks = null; tool.controller = null;
        }
      }
    }

    function stop() {
      if (!on) return;
      on = false;
      const running = alive().reverse();
      for (const tool of running) tool.controller.abort();
      for (const tool of running) { const hooks = tool.hooks; tool.hooks = null; tool.controller = null; stopHook(tool, hooks); }
    }

    function call(hook, ...args) {
      for (const tool of alive()) if (typeof tool.hooks[hook] === 'function') guarded(tool, hook, args);
    }

    // One named tool's hook, and what it returned (undefined when the tool is not running or has no such hook).
    function callTool(name, hook, ...args) {
      const tool = tools.find(t => t.name === name);
      if (!tool?.hooks || typeof tool.hooks[hook] !== 'function') return undefined;
      return guarded(tool, hook, args).value;
    }

    function speed() {
      let product = 1;
      for (const tool of alive()) {
        if (typeof tool.hooks.speed !== 'function') continue;
        const result = guarded(tool, 'speed', []);
        if (result.ok && finiteSpeed(result.value)) product *= result.value;
      }
      return product;
    }

    function view(options) {
      const merged = {};
      for (const tool of alive()) {
        if (typeof tool.hooks.view !== 'function') continue;
        const result = guarded(tool, 'view', [options]);
        if (result.ok && result.value && typeof result.value === 'object') Object.assign(merged, result.value);
      }
      return merged;
    }

    // The scenes of the running tools. A key in `reserved` (the game's own scenes) is never a tool's: it is left out and reported once.
    const refused = new Set();
    function scenes(reserved = []) {
      const all = {};
      for (const tool of alive()) {
        for (const [key, entry] of Object.entries(tool.scenes)) {
          if (reserved.includes(key)) {
            if (!refused.has(tool.name + ':' + key)) {
              refused.add(tool.name + ':' + key);
              report('The tool "' + tool.name + '" has a scene "' + key + '" that the game already has; it was ignored.');
            }
            continue;
          }
          all[key] = {...entry, tool: tool.name};
        }
      }
      return all;
    }

    return Object.freeze({register, start, stop, running: () => on, scenes, call, callTool, speed, view});
  }

  // The scene to show: `key` if the table still has it, else `fallback`. A tool that was halted takes its scenes out of the table.
  const pick = (table, key, fallback = 'play') => key !== undefined && Object.hasOwn(table, key) ? key : fallback;

  globalThis.VesperDock = Object.freeze({create, pick});

  // The page's dock. The tool scripts load before app.js, so they register here. Tools see only `register` and `services` (app.js fills
  // `services`); app.js takes the dock itself once through VesperDockHost and starts it.
  const dock = create();
  let taken = false;
  globalThis.VesperShell = Object.freeze({register: dock.register, services: {}});
  globalThis.VesperDockHost = Object.freeze({take() { if (taken) throw new Error('The dock was already taken.'); taken = true; return dock; }});
})();
