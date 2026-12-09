(() => {
  'use strict';
  const id = name => document.getElementById(name);
  const canvas=id('stage'),play=id('play'),slider=id('scrub'),depth=id('depth'),glow=id('glow');
  const controls=[play,slider,depth,glow], reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const duration=VesperScene.duration;
  let t=Number(slider.value),running=!reduce.matches,last=null,raf=0,paint=null;
  function showState(){
    play.querySelector('.verb').textContent=running?'Pause':'Play';
    play.querySelector('.symbol').textContent=running?'Ⅱ':'▶';
    slider.value=String(t);
    id('time').textContent='00:'+String(Math.floor(t)).padStart(2,'0');
  }
  function resize(){
    const r=canvas.getBoundingClientRect(),scale=Math.min(devicePixelRatio||1,2,2560/Math.max(1,r.width));
    const w=Math.max(1,Math.round(r.width*scale)),h=Math.max(1,Math.round(r.height*scale));
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  }
  function redraw(){
    if(!paint)return;
    resize();
    paint(VesperScene.viewAt(t,{depth:depth.getAttribute('aria-pressed')==='true',glow:glow.getAttribute('aria-pressed')==='true'}));
    showState();
  }
  function resetClock(){cancelAnimationFrame(raf);raf=0;last=null;}
  function frame(now){
    raf=0;if(!running||document.hidden||!paint)return;
    if(last!==null)t=(t+(now-last)/1000)%duration;
    last=now;redraw();raf=requestAnimationFrame(frame);
  }
  function schedule(){resetClock();if(running&&paint&&!document.hidden)raf=requestAnimationFrame(frame);}
  function setRunning(value){running=value;showState();schedule();}
  function toggle(){if(paint)setRunning(!running);}
  play.addEventListener('click',toggle);
  slider.addEventListener('input',()=>{t=Number(slider.value);setRunning(false);redraw();});
  for(const btn of [depth,glow])btn.addEventListener('click',()=>{
    btn.setAttribute('aria-pressed',String(btn.getAttribute('aria-pressed')!=='true'));redraw();
  });
  document.addEventListener('keydown',e=>{
    if(e.code==='Space'&&!e.repeat&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.target.closest?.('button,input,textarea,select,a,[contenteditable=true]')){
      if(!paint)return;e.preventDefault();toggle();
    }
  });
  document.addEventListener('visibilitychange',schedule);
  reduce.addEventListener('change',()=>{if(reduce.matches)setRunning(false);});
  window.addEventListener('resize',redraw);
  function unavailable(message){
    paint=null; resetClock();id('reason').textContent=message;
    id('fallback').hidden=false;controls.forEach(c=>c.disabled=true);
  }
  function initialise(){
    try{
      const gl=canvas.getContext('webgl',{alpha:false,antialias:true,depth:false,stencil:false});
      if(!gl){unavailable('This browser could not start WebGL. Try enabling graphics acceleration or opening the file in another browser.');return;}
      paint=makeVesperRenderer(gl);id('fallback').hidden=true;controls.forEach(c=>c.disabled=false);
      redraw();schedule();
    }catch(error){console.error(error);unavailable('The graphics renderer could not start. Reload the page or try another WebGL browser.');}
  }
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();unavailable('The graphics context was interrupted. The scene will return when the browser restores it.');});
  canvas.addEventListener('webglcontextrestored',initialise);
  initialise();
})();
