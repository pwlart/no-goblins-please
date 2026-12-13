// Display timings only while the playable scene has a live animation callback.
(() => {
  'use strict';
  // `signal` (optional) removes the two switches' listeners; stop() ends the pressure observer and hides the readout.
  function create(id,refocus,{signal}={}){
    const readout=id('frame-meter'), box=id('perf-hud'), toggle=id('toggle-meter');
    const cpu=id('cpu-state'), cpuToggle=id('toggle-pressure'), meter=VesperFrameMeter.create();
    const pressure=VesperFrameMeter.cpuPressure(state=>{
      cpu.textContent='CPU pressure · '+state;
    });
    let enabled=true,wantPressure=false,field=false,renderable=false,playing=false,measuring=false;
    cpuToggle.disabled=!pressure.available;
    if(!pressure.available)cpuToggle.textContent='CPU pressure unavailable';
    function refresh(){
      meter.reset();
      const state=!field||!enabled?'hidden':!renderable?'unavailable':playing?'sampling':'paused';
      measuring=state==='sampling';box.hidden=state==='hidden'||state==='unavailable';
      readout.dataset.state=state;
      for(const key of ['fps','frameMs','workMs'])delete readout.dataset[key];
      readout.textContent=measuring?'Measuring FPS…':state==='paused'?'FPS · paused':'';
      toggle.hidden=!field;toggle.setAttribute('aria-pressed',String(enabled));
      cpuToggle.setAttribute('aria-pressed',String(wantPressure));
      cpu.hidden=!measuring||!wantPressure;
      if(cpu.hidden)pressure.stop();
      else void pressure.start();
    }
    toggle.addEventListener('click',()=>{
      enabled=!enabled;if(!enabled)wantPressure=false;
      refresh();refocus();
    },{signal});
    cpuToggle.addEventListener('click',()=>{
      if(!pressure.available)return;
      wantPressure=!wantPressure;if(wantPressure)enabled=true;
      refresh();refocus();
    },{signal});
    return {
      reset(inField,withRenderer,isRunning){field=inField;renderable=withRenderer;playing=isRunning;refresh();},
      get measuring(){return measuring;},
      stop(){pressure.stop();measuring=false;box.hidden=true;cpu.hidden=true;},
      sample(stamp,work){
        const result=meter.sample(stamp,work);
        if(!result)return;
        const {fps,frameMs,workMs}=result;
        readout.dataset.state='live';
        Object.assign(readout.dataset,{fps:fps.toFixed(2),frameMs:frameMs.toFixed(2),workMs:workMs.toFixed(2)});
        readout.textContent=Math.round(fps)+' FPS · '+frameMs.toFixed(1)+' ms/frame · '+workMs.toFixed(1)+' ms JS';
      }
    };
  }
  globalThis.VesperFrameHUD={create};
})();
