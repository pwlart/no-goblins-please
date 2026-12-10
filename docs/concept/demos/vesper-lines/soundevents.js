// Device-independent cue sheets for one loop. Gain is linear, pan is centre-relative,
// rate is a pitch ratio. Larger priority values protect the foreground sounds.
(() => {
  'use strict';
  const levels = {
    'step-stone':[.37,1], 'enemy-wake':[.22,1], 'toad-windup':[.86,3],
    'throw-knife':[.63,2], 'throw-spear':[.75,2], 'throw-grenade':[.69,2],
    'hit-moth':[.58,3], 'hit-censer':[.77,3], 'break-scarab':[.66,3],
    'blast-grenade':[.96,3], 'debris-stone':[.27,0], 'torch-crackle':[.30,0],
    'lantern-lift':[.39,2], 'bell-greeting':[.61,3]
  };

  function spatial(cue,screenX,velocity=1,rate=1){
    const outside=Math.max(0,-screenX,screenX-1280);
    if(outside>=80 || !levels[cue]) return;
    const [level,priority]=levels[cue];
    const pan=.76*Math.max(-1,Math.min(1,(screenX-640)/640));
    const gain=level*velocity*(1-outside/80);
    return {cue,gain,pan,rate,priority};
  }

  function collect(visit) {
    const events=[];
    function emit(time,cue,worldX,velocity=1,rate=1) {
      const screenX=worldX-VesperScene.viewAt(time).offset(1);
      const e=spatial(cue,screenX,velocity,rate);
      if(e && time<VesperScene.duration)events.push(Object.freeze({time,...e}));
    }

    // A monotonic leg of the journey has one touchdown per half-stride in either direction.
    // Invert the drawn path once, to sub-frame precision, independently of display refresh.
    function steps(from,to,position,stride,velocity) {
      const start=position(from), end=position(to), sign=Math.sign(end-start), span=stride/2;
      for(let n=1;n*span<=Math.abs(end-start)+1e-8;n++) {
        const at=start+sign*n*span;
        let lo=from,hi=to;
        for(let i=0;i<33;i++) {
          const mid=(lo+hi)/2;
          if(sign*(position(mid)-at)<0)lo=mid;else hi=mid;
        }
        // Alternate heel weight and vary the stone resonance without a random playback seed.
        const level=velocity*(n%2?.87:1), rate=[.96,1.04,.99,1.07][(n-1)%4];
        emit(hi,'step-stone',at,level,rate);
      }
    }
    visit(emit,steps);
    return Object.freeze(events.sort((a,b)=>a.time-b.time || b.priority-a.priority));
  }
  const action=collect(VesperAction.visitSounds), greeting=collect(VesperCast.visitSounds);
  const empty=Object.freeze([]);
  globalThis.VesperSoundEvents=Object.freeze({spatial,forMode:mode=>mode==='action'?action:mode==='greeting'?greeting:empty});
})();
