(() => {
  'use strict';
  const id = name => document.getElementById(name);
  const canvas=id('stage'),play=id('play-toggle'),slider=id('scrub'),depth=id('depth'),glow=id('glow');
  const reduce=matchMedia('(prefers-reduced-motion: reduce)'), duration=VesperScene.duration;
  const keys=VesperInput.create();
  let world=null, fraction=0, throws=0;
  const isPlaying=()=>mode==='play';
  const practiceStarts={torch:'practiceTorch',watch:'practiceWatch',toad:'practiceToad',belfry:'practiceBelfry'};
  let choice;
  const playWorld=name=>VesperPlay.create(practiceStarts[name]?{[practiceStarts[name]]:true}:{});
  const focusStage=()=>canvas.focus({preventScroll:true});
  const chimeHint=id('chime-hint');
  const scenes={
    play:{intro:'Beyond the stone gargoyle, a silent drawbridge cuts off the eastern bell tower. A well-aimed throw can wake its machinery.',stage:'Playable vector platformer. The courier, the candle and the pale stone edges share the walkable plane. Small creatures scurry along a recessed ledge.',opponent:'Candle patrol and toad gargoyle'},
    torch:{intro:'A burning torch can draw the candle away. Watch the light move over the timber, then choose which side of it to cross.',stage:'Throw a torch into the watch gallery. The guard can investigate where it lands and can spot a courier lit by the flame.',opponent:'Candle watch'},
    watch:{intro:'A candle keeps watch under the gallery. Slip past on quiet feet, or try a throw at the little chime above your head.',stage:'Practise crouching, aiming upwards and passing one candle guard. Reach the far end of the gallery.',opponent:'Candle watch'},
    toad:{intro:'On the last span of the causeway, a winged stone toad guards the checkpoint bell. Watch its wings and the mark on the paving.',stage:'Practise one toad gargoyle dive on the causeway. Move right to wake it. A mark on the paving shows where it will strike.',opponent:'Toad gargoyle'},
    belfry:{intro:'The eastern drawbridge is drawn up. Jump onto the loading bay to try the crate, or walk underneath to the bronze chime.',stage:'Start at the Belfry Reach checkpoint. The bronze chime controls the bridge. Beyond it, a grounded route and an upper gallery lead towards the last bell.',opponent:'Bronze chime'},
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
    'torch-crackle':'Torch crackle','enemy-wake':'Enemy stirring','toad-windup':'Toad warning croak','lantern-lift':'Lantern chain','bell-greeting':'Greeting bell'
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
  const fields={starDensity:[id('star-density'),100],orbit:[id('orbital-drift'),100],decalLimit:[id('decal-limit'),1],critterDensity:[id('critter-density'),100],torchParticles:[id('torch-particles'),100],propMotion:[id('prop-motion'),100]};
  const defaultSettings=()=>reduce.matches?{...VesperScene.defaults,propMotion:0}:VesperScene.defaults;
  let settings=defaultSettings(), panel, opening, liveMarks=0;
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
  id('reset-settings').addEventListener('click',()=>applySettings(defaultSettings()));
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
    const previous=mode;
    choice=name;mode=practiceStarts[name]?'play':name;const scene=scenes[name], action=name==='action', field=isPlaying();
    if(field||previous==='play')running=!reduce.matches;
    keys.clear();fraction=0;
    world=field?playWorld(name):null;throws=0;
    id('restart-crossing').textContent=name==='torch'?'Retry the torch':name==='watch'?'Retry the watch':name==='toad'?'Retry the dive':name==='belfry'?'Restart Belfry Reach':'Restart crossing';
    id('dive-warning').hidden=chimeHint.hidden=true;
    id('field-controls').hidden=id('restart-crossing').hidden=id('course-status').hidden=!field;
    canvas.setAttribute('aria-describedby',field?'field-controls hint':'hint');
    id('film-clock').hidden=slow.hidden=field;
    id('hint').textContent=name==='torch'?'Throw with F, the right shoulder button or the Torch control. Restart to compare routes.':name==='watch'?'Cross the gallery. Run on one attempt and hold Shift on another. Retry the watch to compare.':field?'Focus the scene to use the keyboard or a standard gamepad. Reach the bell to finish.':'Focus the scene and press Space to pause or resume. Drag the timeline to study a pose.';
    if(field)focusStage();
    else for(const key of ['playerX','playerY','grounded','checkpoint','throws','finished','retries','weapon','stuck','nicheFound','practiceToad','toadState','toadX','toadY','toadTargetX','toadTargetY','practiceBelfry','bridgeTicks','bridgeStruck','bellToken','practiceWatch','crouched','sneaking','throwAim','alert','watchSpotted','watchChimeTick','practiceTorch','torchState','torchLured','inTorchlight','crateX','loftReached'])delete canvas.dataset[key];
    t=field?0:action?VesperAction.cues.find(c=>c.kind===(reduce.matches?'knife':'run')).time:6;
    id('score-title').textContent=tracks[field?'action':name].dataset.title;status.textContent='';
    id('synopsis').textContent=scene.intro;canvas.setAttribute('aria-label',scene.stage);
    id('opponent').textContent=scene.opponent;id('opponent-colour').className='thread '+(name==='greeting'||name==='belfry'?'gold':'wisp');
    cues.hidden=!action;
    for(const m of modes)id('mode-'+m).setAttribute('aria-pressed',String(m===name));
    showState();redraw();schedule(true);
  }
  function route(){const hash=location.hash.slice(1), desired=modes.includes(hash)?hash:'play';if(choice!==desired)selectScene(desired);}
  window.addEventListener('hashchange',route);
  for(const m of modes)id('mode-'+m).addEventListener('click',()=>{
    if(choice!==m){selectScene(m);location.hash=m;}else if(isPlaying())focusStage();
  });
  const verb=play.querySelector('.verb'), symbol=play.querySelector('.symbol'), courseStatus=id('course-status');
  function textIfChanged(node,text){if(node.textContent!==text)node.textContent=text;}
  const notice=id('field-notice'),deathReport=id('death-report'),deathSummary=id('death-summary'),
    deathJSON=id('death-json'),copyStatus=id('copy-status');
  const causeNames={'void-fall':'fell below the crossing','candle-contact':'contact with the candle guard','gargoyle-dive':'hit by the diving gargoyle'};
  let shownDeath=null;
  function showOutcome(){
    const death=world?.lastDeath??null;
    if(death!==shownDeath){
      deathReport.hidden=!death;
      if(!death)deathReport.open=false;
      deathSummary.textContent=death?'Last death #'+death.retry+' · '+causeNames[death.cause]+
        ' (x '+Math.round(death.position.x)+', y '+Math.round(death.position.y)+')':'Last death';
      deathJSON.textContent=death?JSON.stringify(death,null,2):'';
      copyStatus.textContent='';shownDeath=death;
    }
    let message='';
    if(world?.finished){
      if(world.practiceWatch||world.practiceTorch)
        message='Gallery crossed · Practice complete. Choose “Play the crossing” to start the full level.';
      else message=courseGoal(world,false);
    }else if(world && world.checkpointTick!=null && world.checkpointTick>(death?.tick??-1) && world.ticks-world.checkpointTick<3*VesperPlay.hz){
      message='Checkpoint '+world.checkpoint+' active · '+(world.checkpoint===1?'Causeway lantern':'Belfry bell');
    }else if(death && world.ticks-death.tick<3*VesperPlay.hz)message=deathSummary.textContent;
    textIfChanged(notice,message);
    if(notice.hidden!==!message)notice.hidden=!message;
  }
  id('copy-death').addEventListener('click',async()=>{
    const report=shownDeath;if(!report)return;
    try{
      await navigator.clipboard.writeText(deathJSON.textContent);
      if(shownDeath===report)copyStatus.textContent='Copied.';
    }catch{
      if(shownDeath!==report)return;
      const range=document.createRange(),selection=window.getSelection();
      range.selectNodeContents(deathJSON);selection.removeAllRanges();selection.addRange(range);
      copyStatus.textContent='Report selected. Use your usual Copy command.';
    }
  });
  function guardNotice(c){
    if(!c.hp)return '';
    if(c.sense==='torch')return 'The candle is investigating the torch.';
    if(c.alert==='alert')return 'Alert! The candle is looking for you.';
    if(c.alert==='suspicious')return c.sense==='seen'?'The candle caught a glimpse of you.':'The candle is listening.';
    return '';
  }
  function courseGoal(s,showChime){
    if(s.practiceTorch){
      if(s.finished){
        if(!s.candle.hp)return 'Gallery crossed. The candle was defeated.';
        if(s.watchSpotted)return 'Gallery crossed. The candle raised the alarm.';
        return s.torchLured?'Gallery crossed. The torch drew the candle away.':'Gallery crossed without raising the alarm.';
      }
      const lit=s.exposure>=VesperPlay.level.torch.litThreshold;
      const place=lit?'In torchlight. ':'In shade. ';
      if(!s.candle.hp)return place+'The candle is out. Reach the far end of the gallery.';
      const notice=guardNotice(s.candle);
      if(notice)return place+notice;
      if(s.torch?.phase==='flight')return place+'Torch in flight.';
      if(s.torch)return place+'The torch is burning. Hold Shift to move quietly.';
      return place+(s.torchLured?'The flame is out. Another torch is ready.':'Face right and tap F to throw a torch ahead.');
    }
    if(s.practiceWatch){
      if(s.finished&&!s.candle.hp)return 'Past the watch. The candle was defeated.';
      if(s.finished)return s.watchSpotted?'Past the watch. The candle raised the alarm.':'Past the watch. The candle never raised the alarm.';
      if(!s.candle.hp)return 'The candle is out. Reach the far end of the watch gallery.';
      const notice=guardNotice(s.candle);if(notice)return notice;
      if(s.watchSpotted)return 'The alarm has passed. Continue along the gallery.';
      return 'Walk right with Shift to pass quietly. Aim up and throw to ring the practice chime.';
    }
    if(s.finished){
      if(s.practiceToad)return 'Evening bell rung. Dive practice complete.';
      const keepsakes=[s.nicheFound?'pilgrim’s badge':'',s.tokenFound?'ringer’s token':''].filter(Boolean);
      return 'Last bell rung. Crossing complete.'+(keepsakes.length?' Collected the '+keepsakes.join(' and the ')+'.':'');
    }
    if(s.checkpoint===2){
      const bay=VesperPlay.level.loadingBay,p=s.player;
      if(p.x>=bay.floor.x1 && p.x<=bay.sill.x2 && p.y<=bay.floor.y){
        if(s.loftReached && p.y===bay.loft.y && p.grounded)return 'Rigger’s loft reached. Drop back to the bay to continue.';
        return 'Loading bay · push the crate over the missing planks. Jump onto its lid to reach the loft.';
      }
      if(showChime)return chimeHint.textContent;
      if(!s.bridgeTicks)return 'Belfry Reach · Look for the bronze chime above the broken bridge.';
      if(s.bridgeTicks<VesperPlay.level.belfry.openTicks)return 'The chime has released the counterweight. Watch the deck unfold.';
      if(s.player.x<VesperPlay.level.belfry.bridge.x2)return 'Bridge open · walk across the deck.';
      if(s.tokenFound)return 'Ringer’s token collected · reach the last bell.';
      return 'Follow the paving to the last bell, or climb the gallery for the ringer’s token.';
    }
    if(!s.practiceToad&&Math.abs(s.player.x-s.candle.x)<280){
      const notice=guardNotice(s.candle);if(notice)return notice;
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
    if(s.checkpoint)return 'Lantern lit · try the spear niche, or carry on to the bell.';
    return 'Reach the checkpoint lantern.';
  }
  function showState(){
    showOutcome();
    textIfChanged(verb,world?.finished?(practiceStarts[choice]?'Try again':'Cross again'):running?'Pause':'Play');
    textIfChanged(symbol,running?'Ⅱ':'▶');
    if(isPlaying()){
      const p=world.player, toad=world.toad;
      const facts={playerX:p.x,playerY:p.y,grounded:p.grounded,checkpoint:world.checkpoint,
        throws,finished:world.finished,retries:world.retries,weapon:world.weapon,stuck:world.stuck.length,nicheFound:world.nicheFound,
        practiceTorch:world.practiceTorch,torchState:world.torch?.phase||'ready',torchLured:world.torchLured,
        inTorchlight:world.exposure>=VesperPlay.level.torch.litThreshold,practiceWatch:world.practiceWatch,crouched:p.crouched,sneaking:p.sneaking,throwAim:p.throwAim,
        alert:world.candle.alert,watchSpotted:world.watchSpotted,watchChimeTick:world.watchChimeTick,
        crateX:world.crate.x,loftReached:world.loftReached,practiceBelfry:world.practiceBelfry,bridgeTicks:world.bridgeTicks,bridgeStruck:world.bridgeTicks>0,bellToken:world.tokenFound,
        practiceToad:world.practiceToad,toadState:toad.phase,toadX:toad.x,toadY:toad.y};
      const locked=toad.phase==='windup'||toad.phase==='dive'||toad.phase==='recover';
      if(locked){facts.toadTargetX=toad.targetX;facts.toadTargetY=toad.targetY;}
      else if('toadTargetX' in canvas.dataset){delete canvas.dataset.toadTargetX;delete canvas.dataset.toadTargetY;}
      const warning=id('dive-warning'), hide=toad.phase!=='windup';
      if(warning.hidden!==hide)warning.hidden=hide;
      const nearBank=VesperPlay.level.belfry.bridge.x1;
      const showChime=world.checkpoint===2 && !world.bridgeTicks && p.y>VesperPlay.level.loadingBay.floor.y &&
        p.x>=nearBank-170 && p.x<=nearBank+12;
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
  function redraw(){
    if(!paint)return;
    resize();
    liveMarks=paint(VesperScene.viewAt(t,{mode,playState:world,settings,depth:depth.getAttribute('aria-pressed')==='true',glow:glow.getAttribute('aria-pressed')==='true'}));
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
    const start=frameHud.measuring?performance.now():null;
    const speed=playbackSpeed();
    if(last!==null && isPlaying()){
      // Limit catch-up to six ticks. Restoring a tab must never walk the player into a gap.
      fraction+=Math.min(.1,Math.max(0,(now-last)/1000))*VesperPlay.hz;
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
  function restartCrossing(){
    if(!isPlaying()||!paint)return;
    world=playWorld(choice);throws=0;t=0;keys.clear();running=true;focusStage();
    redraw();schedule(true);
  }
  id('restart-crossing').addEventListener('click',restartCrossing);
  function background(){if(isPlaying()&&running)setRunning(false);else keys.clear();}
  window.addEventListener('blur',background);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)background();schedule();});
  window.addEventListener('pagehide',()=>{frameHud.reset(false,false,false);sound.disable();showSound();});
  window.addEventListener('pageshow',e=>{if(e.persisted)schedule(true);});
  reduce.addEventListener('change',()=>{
    if(reduce.matches){setRunning(false);applySettings({...settings,propMotion:0});}
  });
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
  route();initialise();
})();
