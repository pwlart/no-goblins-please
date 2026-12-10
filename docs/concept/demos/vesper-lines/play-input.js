// Merge input by physical source. Latch short action taps until the next physics tick.
(() => {
  'use strict';
  const keys=Object.freeze({
    ArrowLeft:'left',KeyA:'left',ArrowRight:'right',KeyD:'right',ArrowDown:'down',KeyS:'down',
    ArrowUp:'up',KeyW:'up',ShiftLeft:'sneak',ShiftRight:'sneak',
    Space:'jump',KeyZ:'jump',KeyJ:'throw',KeyX:'throw',KeyF:'torch',KeyC:'both',KeyK:'swap'
  });
  const actions=['left','right','down','up','sneak','jump','throw','swap','drop','torch'];
  function create(){
    const held=new Map(),edges=new Set();
    function press(source,action=keys[source]){
      if(!action||held.has(source))return;
      held.set(source,action);
      if(action==='both'||action==='jump')edges.add('jump');
      if(action==='both'||action==='throw'){
        edges.add('throw');
        // Keep the aim of a brief press even if both keys are up before the physics tick.
        for(const v of held.values())if(v==='up'||v==='down')edges.add(v);
      }
      if(action==='down'||action==='drop'||action==='swap'||action==='torch')edges.add(action);
    }
    function sample(pad){
      const on=new Set([...held.values(),...edges]);edges.clear();
      if(on.has('both')){on.add('jump');on.add('throw');}
      if(pad?.mapping==='standard'){
        const button=n=>pad.buttons[n]?.pressed;
        if(button(14)||pad.axes[0]<-.35)on.add('left');
        if(button(15)||pad.axes[0]>.35)on.add('right');
        if(button(13)||pad.axes[1]>.55)on.add('down');
        if(button(12)||pad.axes[1]<-.55)on.add('up');
        if(button(4))on.add('sneak');
        if(button(5))on.add('torch');
        if(button(0))on.add('jump');
        if(button(1)||button(2))on.add('throw');
        if(button(3))on.add('swap');
      }
      return Object.fromEntries(actions.map(a=>[a,on.has(a)]));
    }
    return {press,sample,tap:action=>edges.add(action),release:source=>held.delete(source),clear(){held.clear();edges.clear();}};
  }
  globalThis.VesperInput={keys,create};
})();
