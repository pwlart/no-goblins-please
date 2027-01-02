'use strict';
(()=>{
  const el=id=>document.getElementById(id);
  const menu=el('menu'), canvas=el('c');
  const chapters=['I · Finding your bones','II · Discovering colour','III · The great bell'];
  const chapterOf=n=>n<=4?0:n<=8?1:2;
  const store='first-toll.progress.1';
  const progress={current:1,cleared:[]};
  try {
    const saved=JSON.parse(localStorage.getItem(store));
    if(Number.isInteger(saved?.current) && TOLL.lessons[saved.current-1] && Array.isArray(saved.cleared)){
      progress.current=saved.current;
      progress.cleared=saved.cleared;
    }
  } catch {} // File URLs and private windows can have no storage.
  function save() {try{localStorage.setItem(store,JSON.stringify(progress))}catch{}}
  const pad=n=>String(n).padStart(2,'0');
  const aliases={ArrowLeft:'KeyA',ArrowRight:'KeyD',ArrowUp:'KeyW',ArrowDown:'KeyS'};
  const controls=[
    ['KeyA','A','← Left',1],['KeyD','D','Right →',1],['Space','Space','Jump',2],
    ['KeyK','K','Throw',3],['KeyL','L','Drain',4],['KeyJ','J','Pulse',5],
    ['KeyQ','Q','Prev',8],['KeyE','E','Next',8],
  ];
  let scene, savedScene=null, sequence=[], freeze=0, idle=0, mode='', lastHUD='', lastTask='';
  let last=0, elapsed=0, activeChannel=false, input={};
  const held=new Set(), pressed=new Set();
  function release(){
    held.clear();pressed.clear();input={};
    for(const b of el('controls').children)b.classList.remove('held');
  }
  function changeView(){
    release();
    CHAPEL.reset(scene);
    freeze=0;idle=0;last=0;elapsed=0;
    lastHUD=lastTask='';
    el('watching').hidden=!savedScene;
    el('show').querySelector('span').textContent=savedScene?'Stop':'Show me';
    el('show').querySelector('use').setAttribute('href',savedScene?'#cancel':'#watch');
    el('show').title=savedScene?'Return to your attempt (G)':'Watch a demonstration (G)';
    const n=scene.room;
    el('title').textContent=TOLL.lessons[n-1][0];
    el('chapter').textContent=chapters[chapterOf(n)];
    el('route').innerHTML=TOLL.lessons.map(([name],i)=>
      (i?'<b></b>':'')+'<i title="'+(i+1)+' · '+name+'" class="'+(n===i+1?'active':progress.cleared.includes(i+1)?'passed':'')+'"></i>').join('');
    el('route').setAttribute('aria-label','Lesson '+n+' of 9');
    for(const b of el('controls').children)b.hidden=Number(b.dataset.since)>n;
    const fade=el('fade');
    fade.classList.remove('fade');void fade.offsetWidth;fade.classList.add('fade');
    updateHUD();
  }
  // Record only pose data from an independent run. The idle silhouette
  // cannot spend a charge, solve a puzzle or move the real character.
  function recordExample(n) {
    const copy=TOLL.make(n), frames=[];
    while(!copy.done && frames.length<2700) {
      const {world:{h,s}}=copy;
      frames.push({id:TOLL.cue(copy).id,h:{x:h.x,y:h.y,dir:h.dir,ph:h.ph,rot:h.rot,air:h.air,still:h.still},s:{x:s.x,y:s.y,st:s.st,a:s.a}});
      TOLL.tick(copy,TOLL.demo(copy));
    }
    return frames;
  }
  function glimpse(q) {
    if(savedScene || idle<8 || scene.wait<4 || freeze || matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const start=sequence.findIndex(f=>f.id===q.id);
    if(start<0)return;
    const i=Math.floor((idle-8)*60)%240;
    if(i>160)return;
    return sequence[start+i];
  }
  function enter(n) {
    savedScene=null;
    scene=TOLL.make(n);sequence=recordExample(n);
    progress.current=n;save();changeView();
  }
  function stopDemo(){
    if(!savedScene)return;
    scene=savedScene;savedScene=null;
    changeView();
  }
  function show(){
    if(savedScene){stopDemo();return}
    savedScene=scene;scene=TOLL.make(scene.room);
    changeView();
  }
  function retry(){
    stopDemo();
    TOLL.retry(scene,scene.checkpoint?'Back at the last lamp.':'A fresh attempt.');
    changeView();
  }
  function down(code){
    if(savedScene)stopDemo();
    if(freeze)return;
    held.add(code);pressed.add(code);idle=0;
    el(code)?.classList.add('held');
  }
  function up(code){
    held.delete(code);el(code)?.classList.remove('held');
  }
  function inputNow(){
    const tap=k=>pressed.has(k), active=k=>held.has(k)||tap(k);
    return {mv:Number(active('KeyD'))-Number(active('KeyA')),up:active('KeyW'),down:active('KeyS'),
      jump:tap('Space'),throw:tap('KeyK'),ping:tap('KeyJ'),pull:active('KeyL'),pullPress:tap('KeyL'),
      sel:tap('KeyE')?1:tap('KeyQ')?-1:0};
  }
  function step(){
    if(freeze>0){
      freeze-=TOLL.DT;
      if(freeze<=0) {
        if(savedScene)stopDemo();
        else if(scene.room===9)openMenu('finish');
        else enter(scene.room+1);
      }
      return;
    }
    T+=TOLL.DT;
    idle+=TOLL.DT;
    input=savedScene?TOLL.demo(scene):inputNow();
    pressed.clear();
    TOLL.tick(scene,input);
    if(scene.world!==w){changeView();note(88,.28,'triangle',.24);return}
    stepHero(w.h,TOLL.DT,KS);
    for(const e of w.ev){
      if(e.t==='checkpoint' && !savedScene)release();
      CHAPEL.effect(e);
    }
    stepPA(TOLL.DT);stepFlow(TOLL.DT);
    if(scene.done){
      freeze=.75; release();
      if(!savedScene){
        if(!progress.cleared.includes(scene.room))progress.cleared.push(scene.room);
        save();
      }
    }
  }
  const colours=['#ffebc5','var(--red)','var(--green)','var(--azure)'];
  function updateHUD(){
    const q=TOLL.cue(scene), n=scene.room;
    const marker=el('marker');
    const task=q.text+'|'+q.help+'|'+q.key;
    if(task!==lastTask){
      el('prompt').innerHTML=q.text.replace(/\[([^\]]+)\]/g,'<kbd>$1</kbd>');
      el('tip').textContent=q.help;
      marker.hidden=!q.key;
      marker.innerHTML=q.key?'<kbd>'+q.key+'</kbd>':'';
      marker.style.color=q.colour?colours[q.colour]:'var(--gold)';
      lastTask=task;
    }
    marker.style.left=clamp(q.x/12.8,6,94)+'%';
    marker.style.top=clamp((q.y-(q.id==='exit'?155:q.id.startsWith('toll')?92:80))/5.6,17,76)+'%';
    const stats=[w.era,w.col,...w.tank,w.s.st,scene.checkpoint].join('.');
    if(stats!==lastHUD){
      el('age').textContent=n===9?TIME[w.era].n:'Room '+pad(n)+' / 09';
      el('age').style.color=n===9?colours[w.era]:'var(--gold)';
      el('stock').innerHTML=n<5?'':[0,1,2,3].filter(i=>i===0||w.tank[i]).map(i=>
        '<span class="'+(w.col===i?'selected':'')+'" style="color:'+colours[i]+'">'+
        (i===0?'White':TOLL.names[i][0].toUpperCase()+TOLL.names[i].slice(1)+' ×'+w.tank[i])+'</span>').join('');
      el('KeyK').querySelector('span').textContent=w.s.st==='home'?'Throw':'Recall';
      el('KeyJ').querySelector('span').textContent=n===9?'Ring':'Pulse';
      lastHUD=stats;
    }
    const timer=savedScene||scene.solved?0:w.axe.frz||w.vine.t;
    const seconds=timer>0?(w.axe.frz?'Ice ':'Vine ')+Math.ceil(timer)+' s':'';
    if(el('timer').textContent!==seconds)el('timer').textContent=seconds;
    const annotation=savedScene?'Move to return to your attempt.':scene.remaining>0?scene.message:
      scene.done?'Lesson complete':n===9&&w.era===RULES.DEAD?'The dead will carry you.':n===9&&w.era===RULES.THEN?'Then · The old cathedral stands.':'';
    if(el('annotation').textContent!==annotation)el('annotation').textContent=annotation;
    return q;
  }
  function loop(now){
    requestAnimationFrame(loop);
    if(activeChannel||menu.open||document.hidden){last=0;return}
    const dt=last?Math.min(.1,(now-last)/1000):0;
    last=now;elapsed+=dt;
    while(elapsed>=TOLL.DT && !menu.open){
      elapsed-=TOLL.DT;
      step();
    }
    fdt=clamp(dt*60,.2,6);
    const q=updateHUD();
    CHAPEL.render(scene,q,input,glimpse(q));
  }
  function openMenu(which){
    release();mode=which;
    const finish=which==='finish', list=which==='list';
    el('overline').textContent=finish?'The first toll':list?'Training chapel':'Room '+pad(scene.room)+' / 09';
    el('menuTitle').textContent=finish?'The bell has answered':list?'Choose a lesson':'Paused';
    el('resume').textContent=finish?'Replay the bell':'Resume';
    el('close').hidden=finish;
    const box=el('choices');box.replaceChildren();
    if(list) {
      TOLL.lessons.forEach(([name,help],i)=>{
        if(i%4===0){
          const h=document.createElement('h3');
          h.textContent=chapters[chapterOf(i+1)];
          box.append(h);
        }
        const b=document.createElement('button');
        b.innerHTML='<b>'+pad(i+1)+'</b>'+name+(progress.cleared.includes(i+1)?'<span aria-label="Completed">✓</span>':'');
        b.title=help;
        if(scene.room===i+1)b.className='current';
        b.onclick=()=>{menu.close();enter(i+1)};
        box.append(b);
      });
    }else if(finish){
      box.innerHTML='<p>You crossed the chapel in three ages. The full channel awaits beyond the ladder.</p><p>'+progress.cleared.length+' of 9 lessons completed.</p>';
      const b=document.createElement('button');
      b.textContent='Review lessons';
      b.onclick=()=>openMenu('list');box.append(b);
    }else{
      box.innerHTML='<p>'+TOLL.lessons[scene.room-1][0]+' · '+TOLL.cue(scene).help+
      '</p><p>A / D move · Space jumps · W / S aim<br>K throws or recalls · L drains · J pulses<br>Q / E select colour · Arrow keys also work</p><p>G demonstration · R retry · M sound · F full screen · P pause</p>';
    }
    if(!menu.open)menu.showModal();
  }
  function resume(){
    menu.close();release();last=0;
    if(mode==='finish'||scene.done) enter(scene.room);
    canvas.focus({preventScroll:true});
  }
  // Reassemble the original page inside its own browsing context. The game,
  // pictures and styles are embedded once, with no network or other file IO.
  function channel(){
    stopDemo();release();activeChannel=true;
    menu.close();
    if(son)ac.suspend();
    const frame=el('play');
    const [shell,main]=JSON.parse(el('channelTemplate').textContent);
    frame.srcdoc=shell.replace('/*CODE*/',()=>el('shared').textContent+'\n'+main);
    el('original').hidden=false;
    el('game').hidden=true;
    frame.onload=()=>{if(activeChannel)frame.focus()};
  }
  function back(){
    el('play').removeAttribute('srcdoc');
    el('original').hidden=true;el('game').hidden=false;
    activeChannel=false;last=0;
    if(son)ac.resume();
    release();
    if(scene.done)openMenu('finish');
  }
  function audio(){
    sound(!son);
    const b=el('audio'), label=son?'Mute sound':'Enable sound';
    b.setAttribute('aria-pressed',String(son));
    b.setAttribute('aria-label',label);
    b.title=label+' (M)';
    b.querySelector('use').setAttribute('href',son?'#speaker':'#quiet');
    if(son)bell(294,.16);
  }
  async function fullscreen(){
    try{
      if(document.fullscreenElement)await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    }catch{scene.remaining=3;scene.message='Use your browser’s full-screen control.'}
  }
  for(const [id,fn] of Object.entries({choose:()=>openMenu('list'),audio,pause:()=>openMenu('pause'),full:fullscreen,
      restart:retry,show,close:resume,resume,channel,return:back})){
    el(id).onclick=e=>{e.currentTarget.blur();fn()};
  }
  menu.oncancel=e=>{e.preventDefault();resume()};
  const playKeys=new Set(['KeyW','KeyS']);
  for(const [code,label,name,since] of controls){
    playKeys.add(code);
    const b=document.createElement('button');
    b.dataset.since=since;b.id=code;
    b.innerHTML='<kbd>'+label+'</kbd><span>'+name+'</span>';
    b.onpointerdown=e=>{
      e.preventDefault();b.setPointerCapture(e.pointerId);down(code);
    };
    b.onlostpointercapture=()=>up(code);
    b.oncontextmenu=e=>e.preventDefault();
    b.onclick=e=>{if(e.detail===0){down(code);up(code)}b.blur()};
    el('controls').append(b);
  }
  addEventListener('keydown',e=>{
    if(activeChannel||e.ctrlKey||e.altKey||e.metaKey||e.repeat)return;
    if(menu.open){if(e.code==='KeyP'){e.preventDefault();resume()}return}
    if(e.code==='Space' && e.target.tagName==='BUTTON')return;
    const code=aliases[e.code]||e.code;
    const binds={KeyR:retry,KeyG:show,KeyF:fullscreen,KeyM:audio,Escape:()=>openMenu('pause'),KeyP:()=>openMenu('pause')};
    if(playKeys.has(code)){e.preventDefault();down(code)}
    else if(binds[code]){e.preventDefault();binds[code]()}
  });
  addEventListener('keyup',e=>up(aliases[e.code]||e.code));
  addEventListener('blur',release);
  document.addEventListener('visibilitychange',()=>{last=0;release()});
  enter(progress.current);
  requestAnimationFrame(loop);
})();
