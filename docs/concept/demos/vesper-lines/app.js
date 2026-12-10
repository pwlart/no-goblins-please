(() => {
  'use strict';
  const id = name => document.getElementById(name);
  const canvas=id('stage'),play=id('play'),slider=id('scrub'),depth=id('depth'),glow=id('glow');
  const reduce=matchMedia('(prefers-reduced-motion: reduce)'), duration=VesperScene.duration;
  const scenes={
    action:{intro:'A courier races along the viaduct as the night watch breaks into sparks.',stage:'A cyan courier runs and throws knives, a spear and a grenade at airborne enemies.',opponent:'Night watch'},
    greeting:{intro:'At the evening bell, a courier crosses the viaduct to greet its keeper.',stage:'A cyan courier and an amber bell-keeper greet each other on a stone viaduct.',opponent:'Bell-keeper'}
  };
  const cues=id('cues'), modes=Object.keys(scenes), labels={run:'Sprint',knife:'Knives',spear:'Spear',grenade:'Grenade',burst:'Impact'};
  const slow=id('slow'), controls=[play,slider,slow,depth,glow,...modes.map(m=>id('mode-'+m))];
  for(const [i,c] of VesperAction.cues.entries()){
    const btn=document.createElement('button'), number=document.createElement('span');
    btn.type='button';btn.className='cue';btn.dataset.cue=c.kind;
    number.setAttribute('aria-hidden','true');number.textContent=String(i+1).padStart(2,'0');
    btn.append(number,labels[c.kind]);btn.addEventListener('click',()=>seek(c.time));
    controls.push(btn);cues.append(btn);
  }
  let mode,t=0,running=!reduce.matches,last=null,raf=0,paint=null;
  const tracks={action:id('music-action'),greeting:id('music-greeting')};
  const sound=VesperAudio.create({music:tracks,onMusicError:()=>{
    id('sound-status').textContent='The score could not play. The sound effects are still available.';
  }}), soundSwitch=id('sound-enable');
  const effectsLevel=id('effects-level'), musicLevel=id('music-level'), soundChoice=id('sound-choice');
  const status=id('sound-status');
  const playbackSpeed=()=>slow.getAttribute('aria-pressed')==='true' ? .25 : 1;
  function syncSound(discontinuity=false){
    if(mode)sound.sync({t,mode,playing:running&&!document.hidden&&Boolean(paint),speed:playbackSpeed(),discontinuity});
  }
  function applyLevels(){
    sound.setMix({effects:Number(effectsLevel.value)/100,music:Number(musicLevel.value)/100});
  }
  effectsLevel.value=String(Math.round(100*VesperAudio.mix.effects));
  musicLevel.value=String(Math.round(100*VesperAudio.mix.music));
  for(const field of [effectsLevel,musicLevel])field.addEventListener('input',applyLevels);
  applyLevels();
  const cueLabels={
    'step-stone':'Footstep on stone','throw-knife':'Knife throw','throw-spear':'Spear throw',
    'throw-grenade':'Grenade throw','blast-grenade':'Grenade blast','hit-moth':'Glass moth breaking',
    'hit-censer':'Censer impact','break-scarab':'Scarab shell cracking','debris-stone':'Fragment on paving',
    'enemy-wake':'Enemy stirring','lantern-lift':'Lantern chain','bell-greeting':'Greeting bell'
  };
  for(const [key,label] of Object.entries(cueLabels)){
    const opt=document.createElement('option');opt.value=key;opt.textContent=label;soundChoice.append(opt);
  }
  soundChoice.value='throw-knife';
  function showSound(){
    soundSwitch.textContent=sound.enabled?'Mute sound':'Enable sound';
    soundSwitch.setAttribute('aria-pressed',String(sound.enabled));
  }
  let unlocking;
  async function enableSound(){
    if(sound.enabled)return true;
    if(unlocking)return unlocking;
    syncSound();
    soundSwitch.disabled=true;
    unlocking=(async()=>{
      try{
        const ready=await sound.enable();
        if(!ready)throw Error('Audio is unavailable');
        syncSound();status.textContent=running?'':'Sound ready. Press Play to hear the scene.';
        return true;
      }catch{status.textContent='Audio could not start. Enable sound again to retry.';return false;}
      finally{soundSwitch.disabled=false;showSound();}
    })();
    try{return await unlocking;}finally{unlocking=null;}
  }
  soundSwitch.addEventListener('click',()=>{
    if(!sound.enabled){void enableSound();return;}
    sound.disable();status.textContent='';showSound();
  });
  id('audition-sound').addEventListener('click',async()=>{
    setRunning(false);
    if(await enableSound() && sound.audition(soundChoice.value)){
      status.textContent='Auditioning '+soundChoice.selectedOptions[0].textContent+'.';
    }
  });
  const tuning=id('tuning'), panelCanvas=id('tuning-canvas'), numerical=id('numeric-settings');
  const fields={starDensity:[id('star-density'),100],orbit:[id('orbital-drift'),100],decalLimit:[id('decal-limit'),1]};
  let settings=VesperScene.defaults, panel, opening, liveMarks=0;
  function showMarkCount(){
    if(!tuning.open)return;
    const message=liveMarks+' / '+settings.decalLimit+' impact marks on the paving';
    if(id('marks-used').textContent!==message)id('marks-used').textContent=message;
  }
  function showSettings(){
    for(const [key,[input,scale]] of Object.entries(fields))input.value=String(Math.round(settings[key]*scale));
  }
  function applySettings(next,fromPanel=false){
    settings=VesperScene.normaliseSettings(next);showSettings();
    if(!fromPanel)panel?.set(settings);
    redraw();
  }
  for(const [key,[input,scale]] of Object.entries(fields)){
    input.addEventListener('input',()=>{
      if(Number.isFinite(input.valueAsNumber))applySettings({...settings,[key]:input.valueAsNumber/scale});
    });
    input.addEventListener('blur',showSettings);
  }
  id('reset-settings').addEventListener('click',()=>applySettings(VesperScene.defaults));
  tuning.addEventListener('toggle',async()=>{
    if(!tuning.open)return;
    showMarkCount();
    if(panel){panel.refresh();return;}
    if(opening)return;
    panelCanvas.hidden=false;id('panel-fault').hidden=true;
    try{
      opening=mountVesperPanel(panelCanvas,settings,next=>applySettings(next,true));
      panel=await opening;panel.set(settings);
      panelCanvas.dataset.ready='true';
      if(tuning.open)panel.refresh();
    }catch(error){
      console.warn('Dear ImGui could not initialise.',error);
      panelCanvas.hidden=true;id('panel-fault').hidden=false;
      id('panel-fault').textContent='The visual panel is unavailable. The numeric controls below adjust the same settings.';
      numerical.open=true;
    }finally{opening=null;}
  });
  showSettings();
  function selectScene(name){
    mode=name;const scene=scenes[name], action=name==='action';
    t=action?VesperAction.cues.find(c=>c.kind===(reduce.matches?'knife':'run')).time:6;
    id('score-title').textContent=tracks[name].dataset.title;status.textContent='';
    id('synopsis').textContent=scene.intro;canvas.setAttribute('aria-label',scene.stage);
    id('opponent').textContent=scene.opponent;id('opponent-colour').className='thread '+(action?'wisp':'gold');
    cues.hidden=!action;
    for(const m of modes)id('mode-'+m).setAttribute('aria-pressed',String(m===name));
    showState();redraw();schedule(true);
  }
  function route(){const desired=location.hash==='#greeting'?'greeting':'action';if(mode!==desired)selectScene(desired);}
  window.addEventListener('hashchange',route);
  for(const m of modes)id('mode-'+m).addEventListener('click',()=>{
    if(mode!==m){selectScene(m);location.hash=m;}
  });
  function showState(){
    play.querySelector('.verb').textContent=running?'Pause':'Play';
    play.querySelector('.symbol').textContent=running?'Ⅱ':'▶';
    slider.value=String(t);
    const stamp='00:'+t.toFixed(2).padStart(5,'0');
    id('time').textContent=stamp;slider.setAttribute('aria-valuetext',stamp);
  }
  function resize(){
    const r=canvas.getBoundingClientRect(),scale=Math.min(devicePixelRatio||1,2,2560/Math.max(1,r.width));
    const w=Math.max(1,Math.round(r.width*scale)),h=Math.max(1,Math.round(r.height*scale));
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  }
  function redraw(){
    if(!paint)return;
    resize();
    liveMarks=paint(VesperScene.viewAt(t,{mode,settings,depth:depth.getAttribute('aria-pressed')==='true',glow:glow.getAttribute('aria-pressed')==='true'}));
    showMarkCount();showState();
  }
  function resetClock(){cancelAnimationFrame(raf);raf=0;last=null;}
  function frame(now){
    raf=0;if(!running||document.hidden||!paint)return;
    const speed=playbackSpeed();
    if(last!==null)t=(t+speed*(now-last)/1000)%duration;
    last=now;syncSound();redraw();raf=requestAnimationFrame(frame);
  }
  function schedule(discontinuity=false){resetClock();syncSound(discontinuity);if(running&&paint&&!document.hidden)raf=requestAnimationFrame(frame);}
  function setRunning(value){running=value;status.textContent='';showState();schedule();}
  function toggle(){if(paint)setRunning(!running);}
  play.addEventListener('click',toggle);
  slow.addEventListener('click',()=>{slow.setAttribute('aria-pressed',String(slow.getAttribute('aria-pressed')!=='true'));schedule();});
  function seek(seconds){t=seconds;running=false;status.textContent='';showState();schedule(true);redraw();}
  slider.addEventListener('input',()=>seek(Number(slider.value)));
  for(const btn of [depth,glow])btn.addEventListener('click',()=>{
    btn.setAttribute('aria-pressed',String(btn.getAttribute('aria-pressed')!=='true'));redraw();
  });
  document.addEventListener('keydown',e=>{
    if(e.code==='Space'&&!e.repeat&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.target.closest?.('button,input,textarea,select,summary,a,#tuning,[contenteditable=true]')){
      if(!paint)return;e.preventDefault();toggle();
    }
  });
  document.addEventListener('visibilitychange',()=>schedule());
  window.addEventListener('pagehide',()=>{sound.disable();showSound();});
  reduce.addEventListener('change',()=>{if(reduce.matches)setRunning(false);});
  window.addEventListener('resize',redraw);
  function unavailable(message){
    paint=null;resetClock();syncSound();id('reason').textContent=message;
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
  route();initialise();
})();
