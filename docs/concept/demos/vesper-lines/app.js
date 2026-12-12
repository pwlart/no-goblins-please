(() => {
  'use strict';
  const id = name => document.getElementById(name);
  const canvas=id('stage'),play=id('play-toggle'),slider=id('scrub'),depth=id('depth'),glow=id('glow');
  const reduce=matchMedia('(prefers-reduced-motion: reduce)'), duration=VesperScene.duration;
  const keys=VesperInput.create();
  // The view's own camera height, eased while it follows the courier. Not part of the state: the page steps it.
  const camera=VesperPlay.cameraRig();
  // The tools attach to the dock; the page asks it, and never names a tool.
  const dock=VesperDockHost.take();
  let world=null, fraction=0, throws=0, sceneKey, modeKeys=[];   // modeKeys: the scenes that have a mode button, fixed when the dock starts
  const isPlaying=()=>mode==='play';
  const focusStage=()=>canvas.focus({preventScroll:true});
  const chimeHint=id('chime-hint');
  // The scenes of the page. A `play` scene is a world stepped at 60 Hz and `world(from)` makes a new one (`from` is the one before);
  // a `film` scene is a 24 s clock. The tools bring their own scenes through the dock (`dock.scenes()`, each marked with its `tool`).
  const crossing=practice=>()=>VesperPlay.create({practiceToad:false,practiceBelfry:false,practiceWatch:false,...practice});
  const fieldHint='Focus the scene to use the keyboard or a standard gamepad. Reach the bell to finish.', filmHint='Focus the scene and press Space to pause or resume. Drag the timeline to study a pose.';
  const gameScenes={
    play:{kind:'play',track:'action',restart:'Restart crossing',hint:fieldHint,world:crossing({}),intro:'Beyond the stone gargoyle, a silent drawbridge cuts off the eastern bell tower. A well-aimed throw can wake its machinery.',stage:'Playable vector platformer. The courier, the candle and the pale stone edges share the walkable plane. Small creatures scurry along a recessed ledge.',opponent:'Candle patrol and toad gargoyle'},
    watch:{kind:'play',track:'action',restart:'Retry the watch',hint:'Cross the gallery. Run on one attempt and hold Shift on another. Retry the watch to compare.',world:crossing({practiceWatch:true}),intro:'A candle keeps watch under the gallery. Slip past on quiet feet, or try a throw at the little chime above your head.',stage:'Practise crouching, aiming upwards and passing one candle guard. Reach the far end of the gallery.',opponent:'Candle watch'},
    toad:{kind:'play',track:'action',restart:'Retry the dive',hint:fieldHint,world:crossing({practiceToad:true}),intro:'On the last span of the causeway, a winged stone toad guards the checkpoint bell. Watch its wings and the mark on the paving.',stage:'Practise one toad gargoyle dive on the causeway. Move right to wake it. A mark on the paving shows where it will strike.',opponent:'Toad gargoyle'},
    belfry:{kind:'play',track:'action',restart:'Restart Belfry Reach',hint:fieldHint,thread:'gold',world:crossing({practiceBelfry:true}),intro:'The eastern drawbridge is drawn up. Look for the bronze chime, then choose the paving or climb the bell-ringers’ gallery.',stage:'Start at the Belfry Reach checkpoint. The bronze chime controls the bridge. Beyond it, a grounded route and an upper gallery lead towards the last bell.',opponent:'Bronze chime'},
    action:{kind:'film',track:'action',restart:'Restart crossing',hint:filmHint,intro:'A courier races along the viaduct as the night watch breaks into sparks.',stage:'A cyan courier runs and throws knives, a spear and a grenade at airborne enemies.',opponent:'Night watch'},
    greeting:{kind:'film',track:'greeting',restart:'Restart crossing',hint:filmHint,thread:'gold',intro:'At the evening bell, a courier crosses the viaduct to greet its keeper.',stage:'A cyan courier and an amber bell-keeper greet each other on a stone viaduct.',opponent:'Bell-keeper'}
  };
  const sceneTable=()=>({...gameScenes,...dock.scenes()});
  const labels={run:'Sprint',knife:'Knives',spear:'Spear',grenade:'Grenade',burst:'Impact'};
  const cues=id('cues');
  const slow=id('slow'), controls=[play,slider,slow,depth,glow];
  for(const [i,c] of VesperAction.cues.entries()){
    const btn=document.createElement('button'), number=document.createElement('span');
    btn.type='button';btn.className='cue';btn.dataset.cue=c.kind;
    number.setAttribute('aria-hidden','true');number.textContent=String(i+1).padStart(2,'0');
    btn.append(number,labels[c.kind]);btn.addEventListener('click',()=>seek(c.time));
    controls.push(btn);cues.append(btn);
  }
  let mode,t=0,running=!reduce.matches,last=null,raf=0,paint=null;
  const frameHud=VesperFrameHUD.create(id,()=>{if(isPlaying()&&running)focusStage();});
  const resetMeter=()=>frameHud.reset(isPlaying(),!!paint,running&&!document.hidden);
  const tracks={action:id('music-action'),greeting:id('music-greeting')};
  const sound=VesperAudio.create({music:tracks,onMusicError:()=>{
    id('sound-status').textContent='The score could not play. The sound effects are still available.';
  }}), soundSwitch=id('sound-enable');
  const effectsLevel=id('effects-level'), musicLevel=id('music-level'), soundChoice=id('sound-choice');
  const status=id('sound-status');
  const playbackSpeed=()=>slow.getAttribute('aria-pressed')==='true' ? .25 : 1;
  function syncSound(discontinuity=false){
    if(mode)sound.sync({t,mode,playing:running&&!document.hidden&&Boolean(paint),speed:isPlaying()?1:playbackSpeed(),discontinuity});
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
    'enemy-wake':'Enemy stirring','toad-windup':'Toad warning croak','lantern-lift':'Lantern chain','bell-greeting':'Greeting bell'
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
    if(isPlaying()&&running)focusStage();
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
  const fields={starDensity:[id('star-density'),100],orbit:[id('orbital-drift'),100],decalLimit:[id('decal-limit'),1],critterDensity:[id('critter-density'),100]};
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
    if(isPlaying()&&running)setRunning(false);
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
    const table=sceneTable();
    name=VesperDock.pick(table,name);   // a scene of a tool that has stopped is gone: show the crossing
    const previous=mode, scene=table[name], before=table[sceneKey];
    if(before?.tool)dock.callTool(before.tool,'leave',sceneKey,world);
    sceneKey=name;
    mode=scene.kind==='play'?'play':name;const action=name==='action', field=isPlaying();
    if(field||previous==='play')running=!reduce.matches;
    keys.clear();fraction=0;
    world=field?scene.world():null;throws=0;
    if(scene.tool)dock.callTool(scene.tool,'enter',name);
    id('restart-crossing').textContent=scene.restart;
    id('dive-warning').hidden=chimeHint.hidden=true;
    id('field-controls').hidden=id('restart-crossing').hidden=id('course-status').hidden=!field;
    canvas.setAttribute('aria-describedby',field?'field-controls hint':'hint');
    id('film-clock').hidden=slow.hidden=field;
    id('hint').textContent=scene.hint;
    if(field)focusStage();
    else for(const key of ['playerX','playerY','grounded','checkpoint','throws','finished','retries','weapon','stuck','nicheFound','practiceToad','toadState','toadX','toadY','toadTargetX','toadTargetY','practiceBelfry','bridgeTicks','bridgeStruck','bellToken','practiceWatch','crouched','sneaking','throwAim','alert','watchSpotted','watchChimeTick'])delete canvas.dataset[key];
    t=field?0:action?VesperAction.cues.find(c=>c.kind===(reduce.matches?'knife':'run')).time:6;
    id('score-title').textContent=tracks[scene.track].dataset.title;status.textContent='';
    id('synopsis').textContent=scene.intro;canvas.setAttribute('aria-label',scene.stage);
    id('opponent').textContent=scene.opponent;id('opponent-colour').className='thread '+(scene.thread??'wisp');
    cues.hidden=!action;
    for(const key of modeKeys)id('mode-'+key).setAttribute('aria-pressed',String(key===name));
    showState();redraw();schedule(true);
  }
  function route(){const hash=location.hash.slice(1), desired=Object.hasOwn(sceneTable(),hash)?hash:'play';if(sceneKey!==desired)selectScene(desired);}
  window.addEventListener('hashchange',route);
  function chooseScene(key){
    key=VesperDock.pick(sceneTable(),key);
    if(sceneKey!==key){selectScene(key);location.hash=key;}else if(isPlaying())focusStage();
  }
  // The scene of a tool that failed and was stopped by the dock is no longer in the table; go back to a fresh crossing.
  function settle(){
    if(sceneKey===undefined||VesperDock.pick(sceneTable(),sceneKey)===sceneKey)return false;
    chooseScene('play');return true;
  }
  const verb=play.querySelector('.verb'), symbol=play.querySelector('.symbol'), courseStatus=id('course-status');
  function textIfChanged(node,text){if(node.textContent!==text)node.textContent=text;}
  function guardNotice(c){
    if(!c.hp)return '';
    if(c.alert==='alert')return 'Alert! The candle is looking for you.';
    if(c.alert==='suspicious')return c.sense==='seen'?'The candle caught a glimpse of you.':'The candle is listening.';
    return '';
  }
  // Is the courier past the checkpoint lantern of Belfry Reach, wherever the level puts it?
  function atBelfry(s){const i=s.compiled.lanterns.findIndex(l=>l.id===s.level.belfry?.lantern);return i>=0&&s.checkpoint>i;}
  // The candles within earshot, nearest first. A level may hold none, one or several.
  const nearGuards=s=>s.monsters.filter(m=>m.card==='candle'&&Math.abs(s.player.x-m.x)<280).sort((a,b)=>Math.abs(s.player.x-a.x)-Math.abs(s.player.x-b.x));
  // The crossing keeps its own words; every other level (the practice yard, a level of your own) speaks of the run and the lantern.
  const isCrossing=s=>s.level.id==='crossing';
  function courseGoal(s,showChime){
    if(s.practiceWatch){
      if(s.finished&&!s.candle?.hp)return 'Past the watch. The candle was defeated.';
      if(s.finished)return s.watchSpotted?'Past the watch. The candle raised the alarm.':'Past the watch. The candle never raised the alarm.';
      if(!s.candle?.hp)return 'The candle is out. Reach the far end of the watch gallery.';
      const notice=guardNotice(s.candle??{});if(notice)return notice;
      if(s.watchSpotted)return 'The alarm has passed. Continue along the gallery.';
      return 'Walk right with Shift to pass quietly. Aim up and throw to ring the practice chime.';
    }
    if(s.finished){
      if(s.practiceToad)return 'Evening bell rung. Dive practice complete.';
      const keepsakes=[s.nicheFound?'pilgrim’s badge':'',s.tokenFound?'ringer’s token':''].filter(Boolean);
      return 'Last bell rung. '+(isCrossing(s)?'Crossing':'Run')+' complete.'+(keepsakes.length?' Collected the '+keepsakes.join(' and the ')+'.':'');
    }
    if(atBelfry(s)){
      if(showChime)return chimeHint.textContent;
      if(!s.bridgeTicks)return 'Belfry Reach · Look for the bronze chime above the broken bridge.';
      if(s.bridgeTicks<s.level.belfry.openTicks)return 'The chime has released the counterweight. Watch the deck unfold.';
      if(s.player.x<s.level.belfry.bridge.x2)return 'Bridge open · walk across the deck.';
      if(s.tokenFound)return 'Ringer’s token collected · reach the last bell.';
      return 'Follow the paving to the last bell, or climb the gallery for the ringer’s token.';
    }
    if(!s.practiceToad){
      const notice=nearGuards(s).map(guardNotice).find(Boolean);if(notice)return notice;
    }
    switch(s.toad.phase){
      case 'wake': return 'The stone toad is waking.';
      case 'windup': return 'Dive incoming. Move off the marked stone.';
      case 'dive': return 'The toad has launched.';
      case 'recover': return 'The toad is low. Throw now or run past.';
      case 'rise': case 'spent': case 'dead': return s.practiceToad?'The way to the bell is clear.':'Follow the stone to the bell checkpoint.';
    }
    if(s.practiceToad)return 'Walk right to wake the toad.';
    if(s.nicheFound)return 'Badge found · reach the bell.';
    if(s.checkpoint)return s.level.niche?'Lantern lit · try the spear niche, or carry on to the bell.':'Lantern lit · carry on to the bell.';
    if(!isCrossing(s))return s.compiled.lanterns.length?'Reach the lantern.':'Reach the bell.';
    return 'Reach the checkpoint lantern.';
  }
  function showState(){
    textIfChanged(verb,world?.finished?(world.practiceToad||world.practiceBelfry||world.practiceWatch?'Try again':'Cross again'):running?'Pause':'Play');
    textIfChanged(symbol,running?'Ⅱ':'▶');
    if(isPlaying()){
      const p=world.player, toad=world.toad;
      const facts={playerX:p.x,playerY:p.y,grounded:p.grounded,checkpoint:world.checkpoint,
        throws,finished:world.finished,retries:world.retries,weapon:world.weapon,stuck:world.stuck.length,nicheFound:world.nicheFound,
        practiceWatch:world.practiceWatch,crouched:p.crouched,sneaking:p.sneaking,throwAim:p.throwAim,
        alert:world.candle?.alert??'none',watchSpotted:world.watchSpotted,watchChimeTick:world.watchChimeTick,
        practiceBelfry:world.practiceBelfry,bridgeTicks:world.bridgeTicks,bridgeStruck:world.bridgeTicks>0,bellToken:world.tokenFound,
        practiceToad:world.practiceToad,toadState:toad.phase,toadX:toad.x,toadY:toad.y};
      const locked=toad.phase==='windup'||toad.phase==='dive'||toad.phase==='recover';
      if(locked){facts.toadTargetX=toad.targetX;facts.toadTargetY=toad.targetY;}
      else if('toadTargetX' in canvas.dataset){delete canvas.dataset.toadTargetX;delete canvas.dataset.toadTargetY;}
      const warning=id('dive-warning'), hide=toad.phase!=='windup';
      if(warning.hidden!==hide)warning.hidden=hide;
      const nearBank=world.level.belfry?.bridge.x1??0;
      const showChime=atBelfry(world) && !world.bridgeTicks && p.x>=nearBank-170 && p.x<=nearBank+12;
      if(chimeHint.hidden===showChime)chimeHint.hidden=!showChime;
      for(const key in facts){
        const value=String(facts[key]);if(canvas.dataset[key]!==value)canvas.dataset[key]=value;
      }
      const note=(world.weapon==='spear'?'Spear':'Knife')+' · '+courseGoal(world,showChime)+(world.retries?' · Retries '+world.retries:'');
      textIfChanged(courseStatus,note);
      return;
    }
    slider.value=String(t);
    const stamp='00:'+t.toFixed(2).padStart(5,'0');
    id('time').textContent=stamp;slider.setAttribute('aria-valuetext',stamp);
  }
  function resize(){
    const r=canvas.getBoundingClientRect(),scale=Math.min(devicePixelRatio||1,2,2560/Math.max(1,r.width));
    const w=Math.max(1,Math.round(r.width*scale)),h=Math.max(1,Math.round(r.height*scale));
    if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
  }
  // The height of the top of the view: the eased camera while the game runs, the target itself when it is paused.
  function viewY(){
    if(!isPlaying()||!world)return 0;
    camera.follow(world);
    return running?camera.y:camera.snap();
  }
  function redraw(){
    if(!paint)return;
    resize();
    const cameraY=viewY();
    const options={mode,playState:world,settings,depth:depth.getAttribute('aria-pressed')==='true',glow:glow.getAttribute('aria-pressed')==='true',cameraY};
    liveMarks=paint(VesperScene.viewAt(t,{...options,...dock.view(options)}));
    dock.call('draw',cameraY);
    showMarkCount();showState();
  }
  function resetClock(){cancelAnimationFrame(raf);raf=0;last=null;fraction=0;resetMeter();}
  function consumeEvents(){
    for(const e of world.events){
      if(e.id==='throw-knife'||e.id==='throw-spear')throws++;
      sound.live(VesperSoundEvents.spatial(e.id,e.x-VesperPlay.cameraX(world),e.velocity,e.rate));
    }
  }
  function frame(now){
    raf=0;if(!running||document.hidden||!paint)return;
    if(settle())return;
    const start=frameHud.measuring?performance.now():null;
    const speed=playbackSpeed();
    if(last!==null && isPlaying()){
      // Limit catch-up to six ticks. Restoring a tab must never walk the player into a gap.
      fraction+=Math.min(.1,Math.max(0,(now-last)/1000))*VesperPlay.hz*dock.speed();
      let pad;
      if(document.activeElement===canvas){
        try{pad=Array.from(navigator.getGamepads?.()||[]).find(p=>p?.connected&&p.mapping==='standard');}
        catch{/* Some file URL and embedded contexts disable the Gamepad API. */}
      }
      while(fraction>=1){
        fraction-=1;
        VesperPlay.step(world,keys.sample(pad));
        consumeEvents();
        if(world.finished){
          running=false;keys.clear();sound.finishLive();break;
        }
      }
      dock.call('tick',world);
      if(settle())return;
      camera.follow(world);camera.ease();
      t=world.ticks/VesperPlay.hz;
    }else if(last!==null)t=(t+speed*(now-last)/1000)%duration;
    last=now;syncSound();redraw();
    if(!isPlaying()||!world.finished){
      raf=requestAnimationFrame(frame);
      if(start!==null)frameHud.sample(now,performance.now()-start);
    }else resetMeter();
  }
  function schedule(discontinuity=false){resetClock();syncSound(discontinuity);if(running&&paint&&!document.hidden)raf=requestAnimationFrame(frame);}
  function setRunning(value){if(isPlaying()){keys.clear();if(value)focusStage();}running=value;status.textContent='';showState();schedule();}
  function toggle(){if(!paint)return;if(world?.finished)restartCrossing();else setRunning(!running);}
  play.addEventListener('click',toggle);
  slow.addEventListener('click',()=>{slow.setAttribute('aria-pressed',String(slow.getAttribute('aria-pressed')!=='true'));schedule();});
  function seek(seconds){t=seconds;running=false;status.textContent='';showState();schedule(true);redraw();}
  slider.addEventListener('input',()=>seek(Number(slider.value)));
  for(const btn of [depth,glow])btn.addEventListener('click',()=>{
    btn.setAttribute('aria-pressed',String(btn.getAttribute('aria-pressed')!=='true'));redraw();
  });
  document.addEventListener('keydown',e=>{
    if(isPlaying()){
      if(e.target!==canvas||e.altKey||e.ctrlKey||e.metaKey)return;
      if(e.code==='KeyP'||e.code==='Escape'){
        e.preventDefault();if(!e.repeat)toggle();return;
      }
      if(VesperInput.keys[e.code]){
        e.preventDefault();if(running&&paint&&!e.repeat)keys.press(e.code);
      }
      return;
    }
    if(e.code==='Space'&&!e.repeat&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.target.closest?.('button,input,textarea,select,summary,a,#tuning,[contenteditable=true]')){
      if(!paint)return;e.preventDefault();toggle();
    }
  });
  document.addEventListener('keyup',e=>keys.release(e.code));
  canvas.addEventListener('blur',()=>keys.clear());
  canvas.addEventListener('pointerdown',()=>{if(isPlaying())focusStage();});
  for(const button of document.querySelectorAll('[data-move]')){
    button.addEventListener('pointerdown',e=>{
      if(!isPlaying()||!running||!paint||e.button!==0)return;
      e.preventDefault();focusStage();button.setPointerCapture(e.pointerId);
      keys.press('touch:'+e.pointerId,button.dataset.move);
    });
    const up=e=>keys.release('touch:'+e.pointerId);
    for(const ev of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(ev,up);
    // Assistive technology can activate a button without synthesising pointer events.
    button.addEventListener('click',e=>{
      if(e.detail||!isPlaying()||!running||!paint)return;
      focusStage();keys.tap(button.dataset.move);
    });
  }
  // Begin a run on a new state; a tool also uses it to start on another level.
  function startRun(next){world=next;throws=0;t=0;keys.clear();running=true;focusStage();redraw();schedule(true);}
  function restartCrossing(){
    if(!isPlaying()||!paint)return;
    if(settle())return;
    startRun(sceneTable()[sceneKey].world(world));
  }
  id('restart-crossing').addEventListener('click',restartCrossing);
  function background(){if(isPlaying()&&running)setRunning(false);else keys.clear();}
  window.addEventListener('blur',background);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)background();schedule();});
  window.addEventListener('pagehide',()=>{frameHud.reset(false,false,false);sound.disable();showSound();});
  window.addEventListener('pageshow',e=>{if(e.persisted)schedule(true);});
  reduce.addEventListener('change',()=>{if(reduce.matches)setRunning(false);});
  window.addEventListener('resize',redraw);
  function unavailable(message){
    keys.clear();paint=null;resetClock();syncSound();id('reason').textContent=message;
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
  // The services a tool may call. The tools register before this script runs (see shell-dock.js); the dock starts them here.
  Object.assign(VesperShell.services,{
    id,canvas,world:()=>world,scene:()=>sceneKey,run:startRun,redraw:()=>{if(!running)redraw();},snapCamera:()=>camera.snap(),
    setRunning,running:()=>running,focusStage,seek,time:()=>t,select:chooseScene,
    sound:{enable:enableSound,audition:key=>sound.audition(key),get enabled(){return sound.enabled;}}
  });
  Object.freeze(VesperShell.services);
  dock.start(VesperShell.services);
  modeKeys=Object.keys(sceneTable());
  for(const key of modeKeys){
    const button=id('mode-'+key);
    controls.push(button);
    button.addEventListener('click',()=>chooseScene(key));
  }
  route();initialise();
})();
