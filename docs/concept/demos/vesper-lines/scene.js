// Fixed design coordinates, seconds and colour are the only inputs needed to redraw a frame.
(() => {
  'use strict';
  const duration = 24;
  function viewAt(seconds, {depth = true, glow = true} = {}) {
    const t = seconds - Math.floor(seconds / duration) * duration, phase = t / duration;
    const travel = 150 * (1 - Math.cos(phase * 2 * Math.PI));
    return {t, phase, depth, glow, offset: factor => travel * (depth ? factor : 1)};
  }
  function render(draw, view) {
    globalThis.VesperScenery(draw, view);
    globalThis.VesperCast(draw, view);
  }
  globalThis.VesperScene = {duration, viewAt, render};
})();
