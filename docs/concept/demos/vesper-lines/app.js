(() => {
  'use strict';
  const id = name => document.getElementById(name);
  const canvas=id('stage'),play=id('play-toggle');
  const reduce=matchMedia('(prefers-reduced-motion: reduce)'), duration=VesperScene.duration;
  const keys=VesperInput.create();
  // The view's own camera height, eased while it follows the courier. Not part of the state: the page steps it.
  const camera=VesperPlay.cameraRig();
  // The tools attach to the dock; the page asks it, and never names a tool.
  const dock=VesperDockHost.take();
  let world=null, fraction=0, throws=0, sceneKey;
  const modeButtons=new Map();   // scene key -> its mode button, for the scenes that have one; the tools' buttons come and go with them
  const isPlaying=()=>mode==='play';
  const focusStage=()=>canvas.focus({preventScroll:true});
  const chimeHint=id('chime-hint');
  // The scenes of the page. A `play` scene is a world stepped at 60 Hz and `world(from)` makes a new one (`from` is the one before);
  // a `film` scene is a 24 s clock whose `start()` gives its first second. The tools bring their own scenes through the dock (`dock.scenes()`, each marked with its `tool`).
  const crossing=practice=>()=>VesperPlay.create({practiceToad:false,practiceBelfry:false,practiceWatch:false,...practice});
  const fieldHint='Focus the scene to use the keyboard or a standard gamepad. Reach the bell to finish.';
  const gameScenes={
    play:{kind:'play',track:'action',restart:'Restart crossing',hint:fieldHint,world:crossing({}),intro:'Beyond the stone gargoyle, a silent drawbridge cuts off the eastern bell tower. A well-aimed throw can wake its machinery.',stage:'Playable vector platformer. The courier, the candle and the pale stone edges share the walkable plane. Small creatures scurry along a recessed ledge.',opponent:'Candle patrol and toad gargoyle'},
    watch:{kind:'play',track:'action',restart:'Retry the watch',hint:'Cross the gallery. Run on one attempt and hold Shift on another. Retry the watch to compare.',world:crossing({practiceWatch:true}),intro:'A candle keeps watch under the gallery. Slip past on quiet feet, or try a throw at the little chime above your head.',stage:'Practise crouching, aiming upwards and passing one candle guard. Reach the far end of the gallery.',opponent:'Candle watch'},
    toad:{kind:'play',track:'action',restart:'Retry the dive',hint:fieldHint,world:crossing({practiceToad:true}),intro:'On the last span of the causeway, a winged stone toad guards the checkpoint bell. Watch its wings and the mark on the paving.',stage:'Practise one toad gargoyle dive on the causeway. Move right to wake it. A mark on the paving shows where it will strike.',opponent:'Toad gargoyle'},
    belfry:{kind:'play',track:'action',restart:'Restart Belfry Reach',hint:fieldHint,thread:'gold',world:crossing({practiceBelfry:true}),intro:'The eastern drawbridge is drawn up. Look for the bronze chime, then choose the paving or climb the bell-ringers’ gallery.',stage:'Start at the Belfry Reach checkpoint. The bronze chime controls the bridge. Beyond it, a grounded route and an upper gallery lead towards the last bell.',opponent:'Bronze chime'}
  };
  const toolScenes=()=>dock.scenes(Object.keys(gameScenes));   // a tool scene named like a game scene is refused by the dock
  const sceneTable=()=>({...gameScenes,...toolScenes()});
  const controls=[play];   // the game's own controls; a tool answers `available(ok)` for the ones it owns
  let mode,t=0,running=!reduce.matches,last=null,raf=0,paint=null;
  const resetMeter=()=>dock.call('reset',{kind:isPlaying()?'play':'film',renderable:!!paint,running,hidden:document.hidden});
  const tracks={};   // the scores by scene key and track name, found by the scenes when they are bound
  const sound=VesperAudio.create({music:tracks,onMusicError:()=>{
    id('sound-status').textContent='The score could not play. The sound effects are still available.';
  }}), soundSwitch=id('sound-enable');
  const effectsLevel=id('effects-level'), musicLevel=id('music-level');
  const status=id('sound-status');
  function syncSound(discontinuity=false){
    if(mode)sound.sync({t,mode,playing:running&&!document.hidden&&Boolean(paint),speed:isPlaying()?1:dock.speed(),discontinuity});
  }
  function applyLevels(){
    sound.setMix({effects:Number(effectsLevel.value)/100,music:Number(musicLevel.value)/100});
  }
  effectsLevel.value=String(Math.round(100*VesperAudio.mix.effects));
  musicLevel.value=String(Math.round(100*VesperAudio.mix.music));
  for(const field of [effectsLevel,musicLevel])field.addEventListener('input',applyLevels);
  applyLevels();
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
  function selectScene(name){
    const table=sceneTable();
    name=VesperDock.pick(table,name);   // a scene of a tool that has stopped is gone: show the crossing
    const previous=mode, scene=table[name], before=table[sceneKey];
    if(before?.tool)dock.callTool(before.tool,'leave',sceneKey,world);
    sceneKey=name;
    mode=scene.kind==='play'?'play':name;const field=isPlaying();
    if(field||previous==='play')running=!reduce.matches;
    keys.clear();fraction=0;
    world=field?scene.world():null;throws=0;
    if(scene.tool)dock.callTool(scene.tool,'enter',name);
    id('restart-crossing').textContent=scene.restart;
    id('dive-warning').hidden=chimeHint.hidden=true;
    id('field-controls').hidden=id('restart-crossing').hidden=id('course-status').hidden=!field;
    canvas.setAttribute('aria-describedby',field?'field-controls hint':'hint');
    id('hint').textContent=scene.hint;
    if(field)focusStage();
    else for(const key of ['playerX','playerY','grounded','checkpoint','throws','finished','retries','weapon','stuck','nicheFound','practiceToad','toadState','toadX','toadY','toadTargetX','toadTargetY','practiceBelfry','bridgeTicks','bridgeStruck','bellToken','practiceWatch','crouched','sneaking','throwAim','alert','watchSpotted','watchChimeTick'])delete canvas.dataset[key];
    t=field?0:scene.start?.()??0;
    id('score-title').textContent=tracks[scene.track].dataset.title;status.textContent='';
    id('synopsis').textContent=scene.intro;canvas.setAttribute('aria-label',scene.stage);
    id('opponent').textContent=scene.opponent;id('opponent-colour').className='thread '+(scene.thread??'wisp');
    for(const [key,button] of modeButtons)button.setAttribute('aria-pressed',String(key===name));
    showState();redraw();schedule(true);
  }
  // A hash that names a scene of the tools (their mode buttons are the tool markup) switches the tools on first; any other hash that is no scene shows the crossing.
  function route(){
    const hash=location.hash.slice(1);
    if(toolScripts.length&&toolSceneKeys.has(hash)&&(toolState==='loading'||toolState==='off')){
      if(toolState==='off')void switchOn();   // route() runs again when the switch-on is over
      return;
    }
    const desired=Object.hasOwn(sceneTable(),hash)?hash:'play';
    if(sceneKey!==desired)selectScene(desired);
  }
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
    dock.call('show',{scene:sceneKey,kind:isPlaying()?'play':'film',time:t,running,finished:Boolean(world?.finished)});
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
    }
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
    // Without tools the page draws with the default settings, depth on and glow on; a tool may change any of them.
    const options={mode,playState:world,settings:VesperScene.defaults,depth:true,glow:true,cameraY};
    const marks=paint(VesperScene.viewAt(t,{...options,...dock.view(options)}));
    dock.call('draw',cameraY);
    dock.call('marks',marks);
    showState();
    settle();   // a tool that stopped in this repaint takes its scene with it (selectScene sets a valid scene first, so this cannot recurse)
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
    const start=performance.now();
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
    }else if(last!==null)t=(t+dock.speed()*(now-last)/1000)%duration;
    last=now;syncSound();redraw();
    if(!isPlaying()||!world.finished){
      if(!raf)raf=requestAnimationFrame(frame);   // a repaint that settled a halted tool has scheduled one already (schedule()); never run two loops
      dock.call('frame',{now,workMs:performance.now()-start});
    }else resetMeter();
  }
  function schedule(discontinuity=false){resetClock();syncSound(discontinuity);if(running&&paint&&!document.hidden)raf=requestAnimationFrame(frame);}
  function setRunning(value){if(isPlaying()){keys.clear();if(value)focusStage();}running=value;status.textContent='';showState();schedule();}
  function toggle(){if(!paint)return;if(world?.finished)restartCrossing();else setRunning(!running);}
  play.addEventListener('click',toggle);
  function seek(seconds){t=seconds;running=false;status.textContent='';showState();schedule(true);redraw();}
  document.addEventListener('keydown',e=>{
    if(e.code==='F2'&&toolScripts.length){
      if(!e.repeat&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){e.preventDefault();void toggleTools();}
      return;
    }
    if(!e.altKey&&!e.ctrlKey&&!e.metaKey){
      if(e.code==='KeyF'&&!e.shiftKey&&!e.target.closest?.('input,textarea,select,[contenteditable],[data-own-keys]')){
        e.preventDefault();if(!e.repeat)toggleFullscreen();return;
      }
      if(e.code==='Escape'&&fullscreenMode==='window'){e.preventDefault();if(!e.repeat)leaveFullscreen();return;}   // in `screen` mode the browser's Escape leaves
    }
    if(isPlaying()){
      if(e.target!==canvas||e.altKey||e.ctrlKey||e.metaKey)return;
      if(e.code==='KeyP'||(e.code==='Escape'&&fullscreenMode==='off')){
        e.preventDefault();if(!e.repeat)toggle();return;
      }
      if(VesperInput.keys[e.code]){
        e.preventDefault();if(running&&paint&&!e.repeat)keys.press(e.code);
      }
      return;
    }
    if(e.code==='Space'&&!e.repeat&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.target.closest?.('button,input,textarea,select,summary,a,[data-own-keys],[contenteditable=true]')){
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
  window.addEventListener('pagehide',()=>{dock.call('reset',{kind:'film',renderable:false,running:false,hidden:false});sound.disable();showSound();});
  window.addEventListener('pageshow',e=>{if(e.persisted)schedule(true);});
  reduce.addEventListener('change',()=>{if(reduce.matches)setRunning(false);});
  window.addEventListener('resize',redraw);
  function unavailable(message){
    initialised=true;keys.clear();paint=null;resetClock();syncSound();id('reason').textContent=message;
    id('fallback').hidden=false;controls.forEach(c=>c.disabled=true);dock.call('available',false);
  }
  function initialise(){
    initialised=true;
    try{
      const gl=canvas.getContext('webgl',{alpha:false,antialias:true,depth:false,stencil:false});
      if(!gl){unavailable('This browser could not start WebGL. Try enabling graphics acceleration or opening the file in another browser.');return;}
      paint=makeVesperRenderer(gl);id('fallback').hidden=true;controls.forEach(c=>c.disabled=false);dock.call('available',true);
      redraw();schedule();
    }catch(error){console.error(error);unavailable('The graphics renderer could not start. Reload the page or try another WebGL browser.');}
  }
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();unavailable('The graphics context was interrupted. The scene will return when the browser restores it.');});
  canvas.addEventListener('webglcontextrestored',initialise);
  // ---- fullscreen: `main` fills the screen (the Fullscreen API) or, when the browser refuses, the window. The layout is the style sheet's, keyed on
  // html[data-fullscreen] (off | screen | window); nothing is moved. The page only fits the stage to its grid cell, keeps the keyboard on the stage and tells the tools.
  const root=document.documentElement, main=document.querySelector('main'), stageBox=document.querySelector('.stage');
  const fsButton=id('fullscreen'), fsNote=id('fullscreen-note');
  const fsRefused='The browser did not allow fullscreen. The game fills the window instead.';
  let fullscreenMode='off', fullscreenAsked=false;
  root.dataset.fullscreen='off';
  // The stage as large as its cell allows at 16:7. The cell is the stage's own column and row of the grid as the browser resolved them
  // (the style sheet says which: tool areas on the sides take columns and rows before it).
  function fitStage(){
    const grid=getComputedStyle(main), columns=grid.gridTemplateColumns.split(' '), rows=grid.gridTemplateRows.split(' '), own=getComputedStyle(stageBox);
    // A cell with no room (a window too small for the tools around it) still gets a stage of 1 px, never the size of an earlier cell.
    const cellW=Math.max(1,parseFloat(columns[(parseInt(own.gridColumnStart,10)||2)-1])||0), cellH=Math.max(1,parseFloat(rows[(parseInt(own.gridRowStart,10)||2)-1])||0);
    const width=Math.max(1,Math.floor(Math.min(cellW,cellH*16/7))), values={'--fs-w':width+'px','--fs-h':width*7/16+'px'};
    let changed=false;
    for(const [name,value] of Object.entries(values))if(stageBox.style.getPropertyValue(name)!==value){stageBox.style.setProperty(name,value);changed=true;}
    return changed;
  }
  // A drawer or a panel that opens beside the stage changes its cell without changing `main`: watch main and each of its children.
  const fitObserver=typeof ResizeObserver==='function'?new ResizeObserver(()=>{if(fitStage())redraw();}):null;
  function watchCells(){
    fitObserver?.disconnect();
    if(fullscreenMode==='off')return;
    fitObserver?.observe(main);
    for(const child of main.children)if(child!==stageBox)fitObserver?.observe(child);
  }
  function setFullscreen(next){
    if(next===fullscreenMode)return;
    fullscreenMode=next;root.dataset.fullscreen=next;
    fsButton.setAttribute('aria-pressed',String(next!=='off'));
    keys.clear();   // a key that was down when the screen changed must not stay held
    if(next==='off'){
      fsNote.hidden=true;fsNote.textContent='';
      stageBox.style.removeProperty('--fs-w');stageBox.style.removeProperty('--fs-h');
      if(!stageBox.getAttribute('style'))stageBox.removeAttribute('style');
    }else fitStage();
    watchCells();focusStage();
    dock.call('layout',next);
    redraw();
  }
  // The browser said no (the request failed, the API is missing, or a `fullscreenerror` came): the game fills the window. Once: a second refusal finds the mode set.
  function refuseFullscreen(){
    fullscreenAsked=false;
    if(fullscreenMode!=='off')return;
    fsNote.textContent=fsRefused;fsNote.hidden=false;setFullscreen('window');
  }
  function enterFullscreen(){
    if(fullscreenMode!=='off'||fullscreenAsked)return;
    if(!document.fullscreenEnabled||typeof main.requestFullscreen!=='function'){refuseFullscreen();return;}
    fullscreenAsked=true;
    try{Promise.resolve(main.requestFullscreen()).then(()=>{fullscreenAsked=false;},refuseFullscreen);}catch{refuseFullscreen();}
  }
  document.addEventListener('fullscreenerror',e=>{if(e.target===main)refuseFullscreen();});   // a browser may deny by event and return nothing to wait for
  function leaveFullscreen(){
    if(fullscreenMode==='screen'&&document.fullscreenElement){Promise.resolve(document.exitFullscreen()).catch(()=>setFullscreen('off'));return;}
    setFullscreen('off');
  }
  const toggleFullscreen=()=>fullscreenMode==='off'?enterFullscreen():leaveFullscreen();
  document.addEventListener('fullscreenchange',()=>{
    if(document.fullscreenElement===main){if(fullscreenMode==='off')setFullscreen('screen');}
    else if(fullscreenMode==='screen')setFullscreen('off');   // the browser's own Escape
  });
  fsButton.addEventListener('mousedown',e=>e.preventDefault());   // a click never takes the keyboard from the stage
  fsButton.addEventListener('click',toggleFullscreen);
  // The services a tool may call. The tools register before this script runs (see shell-dock.js); the dock starts them here.
  Object.assign(VesperShell.services,{
    id,canvas,fullscreen:()=>fullscreenMode,world:()=>world,scene:()=>sceneKey,run:startRun,redraw:()=>{if(!running)redraw();},snapCamera:()=>camera.snap(),
    setRunning,running:()=>running,focusStage,seek,time:()=>t,select:chooseScene,schedule:()=>schedule(),repaint:()=>redraw(),
    sound:{enable:enableSound,audition:key=>sound.audition(key),get enabled(){return sound.enabled;}}
  });
  Object.freeze(VesperShell.services);
  // ---- the tools: off on a first visit; their scripts load on the first switch-on and the dock starts and stops them after that
  const toolScripts=[...document.querySelectorAll('script[data-dev]')];   // inert in the page: a browser neither fetches nor runs them
  const toolSceneKeys=new Set([...document.querySelectorAll('[data-dev][id^="mode-"]')].map(button=>button.id.slice(5)));
  const toolSwitch=id('dev-tools'), toolNote=id('dev-tools-note'), toolKey='vesper-dev-tools';
  let toolState='off', toolsLoading=null, initialised=false, toolBinding=null;
  const toolOwned=[];   // what binding the tools' scenes added: mode buttons and score names, taken away again when they stop
  function setToolState(state){
    toolState=state;document.documentElement.dataset.devTools=state;
    if(toolSwitch){toolSwitch.setAttribute('aria-pressed',String(state==='on'));toolSwitch.disabled=state==='loading'||state==='failed';}
  }
  // The one storage access of the page while the tools are off, and only after a switch by hand. Storage that throws counts as off.
  const storedOn=()=>{try{return localStorage.getItem(toolKey)==='on';}catch{return false;}};
  const remember=on=>{try{if(on)localStorage.setItem(toolKey,'on');else localStorage.removeItem(toolKey);}catch{/* no storage: the choice is for this visit only */}};
  // Run the tool scripts once, in page order: a script with `src` as a script element that keeps the order (`async=false`), an inline one at once.
  // The first failed load or error in a script ends it. Scripts that did run stay defined, but nothing starts them.
  function loadTools(){
    if(toolsLoading)return toolsLoading;
    return toolsLoading=new Promise(resolve=>{
      let failed=false, pending=[];
      const fail=()=>{failed=true;};
      window.addEventListener('error',fail);
      (async()=>{
        for(const original of toolScripts){
          if(failed)return;
          const script=document.createElement('script'), src=original.getAttribute('src');
          if(src){
            script.async=false;script.src=src;
            pending.push(new Promise(done=>{script.addEventListener('load',done);script.addEventListener('error',()=>{fail();done();});}));
          }else{
            await Promise.all(pending);pending=[];
            if(failed)return;
            script.text=original.text;
          }
          document.body.append(script);
        }
        await Promise.all(pending);
      })().catch(fail).then(()=>{window.removeEventListener('error',fail);resolve(!failed);});
    });
  }
  // A scene's score is the element `music-<track>`; the sound reads it by the scene's key. Its mode button, `mode-<key>`, may be missing.
  function bindScene(key,scene,signal,owned){
    const score=id('music-'+scene.track);
    for(const name of scene.kind==='film'?[scene.track,key]:[scene.track]){
      if(score&&!(name in tracks)){tracks[name]=score;owned?.push(()=>delete tracks[name]);}
    }
    const button=id('mode-'+key);
    if(!button)return;
    modeButtons.set(key,button);controls.push(button);
    if(initialised)button.disabled=!paint;
    button.addEventListener('click',()=>chooseScene(key),{signal});
    owned?.push(()=>{
      modeButtons.delete(key);controls.splice(controls.indexOf(button),1);
      button.setAttribute('aria-pressed','false');button.disabled=false;
    });
  }
  function startTools(){
    dock.start(VesperShell.services);
    toolBinding=new AbortController();
    for(const [key,scene] of Object.entries(toolScenes()))bindScene(key,scene,toolBinding.signal,toolOwned);
    dock.call('layout',fullscreenMode);   // a tool started in fullscreen knows
    // The tools missed what was said before they started: whether the renderer works, the state of the clock, the scene on show.
    if(initialised){dock.call('available',Boolean(paint));resetMeter();if(sceneKey!==undefined)showState();redraw();}
  }
  function stopTools(){
    dock.stop();
    toolBinding?.abort();toolBinding=null;
    for(const undo of toolOwned.splice(0))undo();
    // The scene of a tool is gone with it: a fresh crossing. Any other scene goes on at its own speed, with the game's own settings.
    if(initialised&&!settle()){showState();redraw();}
  }
  function failTools(){
    setToolState('failed');
    const notice='The developer tools could not be loaded. Reload the page to try again.';
    if(toolNote){toolNote.textContent=notice;toolNote.hidden=false;}
    if(fullscreenMode!=='off'){fsNote.textContent=notice;fsNote.hidden=false;}   // the header with the first notice is hidden in fullscreen
  }
  // Load, start and show. Whatever the outcome, the scene the link asks for is chosen afterwards (a hash that changed while loading).
  async function switchOn({keep=false,stored=false}={}){
    if(toolState!=='off'||!toolScripts.length)return toolState==='on';
    setToolState('loading');
    let ok=await loadTools();
    if(ok){
      try{startTools();}
      catch(error){
        console.error(error);ok=false;
        try{dock.stop();}catch{/* already reported by the dock */}
        toolBinding?.abort();toolBinding=null;for(const undo of toolOwned.splice(0))undo();
      }
    }
    if(!ok){failTools();if(stored)remember(false);}   // a stored 'on' that keeps failing would lock the switch: the next reload starts off
    else{setToolState('on');if(keep)remember(true);}
    if(initialised)route();
    return ok;
  }
  function switchOff(){
    if(toolState!=='on')return;
    stopTools();setToolState('off');remember(false);
  }
  const toggleTools=()=>toolState==='on'?Promise.resolve(switchOff()):toolState==='off'?switchOn({keep:true}):Promise.resolve();
  setToolState('off');
  if(toolSwitch){toolSwitch.hidden=!toolScripts.length;toolSwitch.addEventListener('click',()=>void toggleTools());}
  for(const [key,scene] of Object.entries(gameScenes))bindScene(key,scene,undefined,null);
  (async()=>{
    // A stored choice or a link to a scene of the tools: the tools are up before the first scene is chosen.
    const stored=toolScripts.length&&storedOn();
    if(toolScripts.length&&(stored||toolSceneKeys.has(location.hash.slice(1)))){
      try{await switchOn({stored});}catch(error){console.error(error);}
    }
    route();initialise();
  })();
})();
