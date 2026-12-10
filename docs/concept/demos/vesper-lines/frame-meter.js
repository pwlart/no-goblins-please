// Feed one sample at the end of each requestAnimationFrame callback, using its original
// timestamp and the elapsed performance.now() time spent updating and submitting the frame.
(() => {
  'use strict';
  function create() {
    let last=null, lastWork=0, start=0, work=0, frames=0;
    function reset() { last=null; lastWork=0; start=0; work=0; frames=0; }
    function sample(stamp, workMs) {
      if (!Number.isFinite(stamp) || !Number.isFinite(workMs) || workMs<0) {
        reset(); return null;
      }
      if (stamp===last) return null;
      // The next RAF completes the interval beginning at the previous measured callback.
      // Keep hitches and long measured work. An unexplained ten-second gap can span sleep.
      if (last===null || stamp<last || stamp-last-lastWork>10000) {
        start=last=stamp; lastWork=workMs; work=0; frames=0; return null;
      }
      frames++; work+=lastWork; last=stamp; lastWork=workMs;
      const elapsed=stamp-start;
      if (elapsed<500) return null;
      const result={fps:1000*frames/elapsed, frameMs:elapsed/frames, workMs:work/frames};
      start=stamp; work=0; frames=0;
      return result;
    }
    return {sample,reset};
  }
  // Observing is optional. Only publish the newest categorical CPU reading in a batch.
  function cpuPressure(onState, env=globalThis) {
    const Observer=env.PressureObserver;
    const sources=Observer?.knownSources ?? Observer?.supportedSources;
    const available=env.isSecureContext===true && typeof Observer==='function' &&
      (!sources || sources.includes('cpu'));
    const states=['nominal','fair','serious','critical'];
    let observer=null, generation=0;
    function stop() { generation++; observer?.disconnect(); observer=null; }
    async function start() {
      if (!available) { onState('unavailable'); return; }
      if (observer) return;
      const session=++generation;
      try {
        observer=new Observer(records=>{
          if (session!==generation) return;
          for (let i=records.length-1;i>=0;i--) {
            const {source,state}=records[i];
            if (source==='cpu' && states.includes(state)) { onState(state); break; }
          }
        });
        onState('waiting');
        if (session===generation) await observer.observe('cpu',{sampleInterval:1000});
      } catch {
        if (session===generation) { stop(); onState('unavailable'); }
      }
    }
    return {available,start,stop};
  }
  globalThis.VesperFrameMeter=Object.freeze({create,cpuPressure});
})();
