// Fixed 60 Hz simulation. All coordinates refer to world pixels, with y increasing downwards.
// The rear gallery is scenery. Only near masonry, shelves and embedded shafts support the courier.
(() => {
  'use strict';
  // The level is plain data (level-data.js). compile() derives what the simulation reads from it.
  // Every collision record is a plain copy, so a state and its compiled lists can be cloned together.
  const byId = (parts,id) => parts.find(f=>f.id===id);
  // The typed features (watch, belfry, niche, roost) are optional: a level made of plain parts and entities has none.
  // All shelves in drawing and collision order: the loose ones, then the watch gallery, then the belfry gallery.
  const shelvesOf = level => [...level.shelves,...(level.watch?[level.watch.gallery]:[]),...(level.belfry?level.belfry.gallery:[])];
  // Every part of the level, whatever its layer. Only path parts are stone for the simulation; back and
  // front parts are scenery the courier and the monsters pass through.
  const partsOf = level => [...level.platforms,...shelvesOf(level),...(level.niche?[level.niche]:[])];
  const layerOf = part => part.layer??'path';
  const onPath = parts => parts.filter(part=>layerOf(part)==='path');
  // Every entity of the level, including the badge that lives inside the niche.
  const entitiesOf = level => [...level.entities,...(level.niche?.badge?[level.niche.badge]:[])];
  const byX = (a,b) => a.x-b.x;
  // The monster cards are read through `VesperMonsters`, so monsters.js must be loaded first.
  function compile(level) {
    const solid=f=>({x1:f.x1,x2:f.x2,y:f.y,bottom:f.bottom??f.y+level.capDepth});
    const board=f=>({x1:f.x1,x2:f.x2,y:f.y,oneWay:true});
    const {bridge,openTicks}=level.belfry??{}, {roost}=level;
    const perch=roost&&byId(shelvesOf(level),roost.perch), toadSpan=roost&&solid(byId(level.platforms,roost.span));
    // Rendering and collision read the same deck edge. There is no support beyond its leading board.
    // Without a drawbridge the only deck is none at all.
    const decks=bridge?Array.from({length:openTicks+1},(_,i)=>i?board({x1:bridge.x1,
      x2:bridge.x1+(bridge.x2-bridge.x1)*i/openTicks,y:bridge.y}):null):[null];
    const solids=onPath([...level.platforms,...(level.niche?[level.niche]:[])]).map(solid);
    const shelves=onPath(shelvesOf(level)).map(board);
    const surfaces=[...shelves,...solids];
    // Lanterns and bells count in order of x. Monsters keep the order of the entity list.
    const entities=entitiesOf(level).map(e=>({...e})), ofType=type=>entities.filter(e=>e.type===type);
    return {solids,shelves,surfaces,decks,walkable:decks.map(deck=>deck?[...surfaces,deck]:surfaces),
      toadSpan,roost:roost?{x:(perch.x1+perch.x2)/2,y:perch.y-18}:null,practiceStart:roost?{x:roost.practiceX,y:toadSpan.y}:null,
      lanterns:ofType('lantern').sort(byX),badges:ofType('badge'),bells:ofType('bell').sort(byX),
      monsters:entities.filter(e=>e.type!=='kit' && Object.hasOwn(VesperMonsters,e.type))};
  }
  const bridgeSurface=s=>s.compiled.decks[s.bridgeTicks];
  // Lanterns count in order of x, so the one with this id is checkpoint number index+1.
  const lanternReached=(s,id)=>{const i=s.compiled.lanterns.findIndex(l=>l.id===id);return i>=0 && s.checkpoint>i;};
  // The study draws a 74 px spear centred on the grip. Bury its tip four pixels into stone.
  const tipLength=47, shaftLength=74, tipDepth=4, stuckTicks=120;
  const clamp = (n,low,high) => Math.min(high,Math.max(low,n));
  const inside = (x, surface) => x >= surface.x1 && x <= surface.x2;
  const overCap = (x, f, half) => x+half>f.x1 && x-half<f.x2;
  const hz = 60;
  // Godot HeroTuning's 0.38 s ascent, short apex hang, 0.45 release cut and 0.1 s
  // grace windows. Scale the height to this courier and its 1280 × 560 stage.
  const walk = 330/hz, height = 118, ascent = .38*hz;
  const gravity = 2*height/(ascent*ascent), impulse = -2*height/ascent, grace = 6;
  function runner(level,at) {
    return {x:at.x,y:at.y,vx:0,vy:0,face:1,grounded:true,distance:0,throwTicks:0,
      bodyHeight:level.bodyHeight,crouched:false,sneaking:false,aimUp:false,throwAim:'level',noise:0,
      returnTicks:0,coyote:grace,buffer:0,dropFromY:null,heldAscent:false,blockedFace:0};
  }
  // Monsters are plain data; the card that steps and draws one is looked up by its `card` id.
  // `from` is a copy of the entity the instance was made from, so rebuild() can tell an edited monster from an untouched one.
  const spawn = (compiled,level) => compiled.monsters.map(e=>({...VesperMonsters[e.type].create(e,level),from:{...e}}));
  // `state.candle` is a legacy name for the first candle. It is the same object as that entry of
  // `state.monsters` and step() links it again, so a JSON copy of a state cannot leave it stale.
  const candleOf = s => s.monsters.find(m=>m.card==='candle');
  function gargoyle(home,spent=false){
    return {phase:spent?'spent':'statue',ticks:0,hp:3,x:home.x,y:home.y,face:-1,hurtTicks:0,
      fromX:home.x,fromY:home.y,targetX:null,targetY:null};
  }
  // A level without a roost keeps an inert statue with no hit points: it never wakes and nothing can strike it.
  const toadOf = (compiled,spent) => compiled.roost?gargoyle(compiled.roost,spent):{...gargoyle({x:0,y:0}),hp:0};
  // The state keeps its level and the lists compiled from it. After an edit, `s.compiled=compile(s.level)`.
  function create({level=VesperLevels.crossing,practiceToad=false,practiceBelfry=false,practiceWatch=false}={}) {
    practiceWatch=practiceWatch&&!practiceToad&&!practiceBelfry;
    practiceBelfry=practiceBelfry&&!practiceToad;
    const compiled=compile(level), belfryLantern=compiled.lanterns.find(l=>l.id===level.belfry?.lantern);
    const at=practiceToad?compiled.practiceStart:practiceBelfry?belfryLantern:practiceWatch?level.watch.start:level.start;
    const monsters=spawn(compiled,level);
    const s={level,compiled,player:runner(level,at),practiceToad,practiceBelfry,practiceWatch,watchChimeTick:null,watchSpotted:false,monsters,candle:monsters.find(m=>m.card==='candle'),toad:toadOf(compiled,practiceBelfry),
      shots:[],stuck:[],weapon:'knife',found:[],nicheFound:false,tokenFound:false,bridgeTicks:0,
      ticks:0,checkpoint:practiceBelfry?compiled.lanterns.indexOf(belfryLantern)+1:0,retries:0,
      finished:false,events:[],previous:{jump:false,throw:false,drop:false,swap:false},cooldown:0};
    liftOutOfStone(s); // a start that an edit has put inside stone is lifted onto it; no change for a clear start
    return s;
  }
  const cue = (s,id,x,y,velocity=1,rate=1) => s.events.push({id,x,y,velocity,rate});
  // How close the courier must stand to take a badge, and how it sounds.
  const keepsakes={pilgrim:{reach:16,lift:20,velocity:.72,rate:1.45},ringer:{reach:18,lift:22,velocity:.85,rate:1.52}};

  function respawn(s) {
    const level=s.level;
    const at = s.practiceWatch ? level.watch.start : s.practiceToad ? s.compiled.practiceStart : s.checkpoint ? s.compiled.lanterns[s.checkpoint-1] : level.start;
    s.retries++;
    s.player = runner(level,at);
    s.player.returnTicks = 26;
    liftOutOfStone(s); // as in create(): never respawn inside stone
    s.monsters = spawn(s.compiled,level); s.candle = candleOf(s); s.toad = toadOf(s.compiled,lanternReached(s,level.belfry?.lantern));
    s.shots = []; s.stuck = [];
    s.cooldown = 0; s.watchSpotted=false; s.watchChimeTick=null;
    cue(s,'lantern-lift',at.x,at.y,.70,.84);
  }

  function fitsStanding(s,p){
    const {bodyHeight,bodyHalfWidth}=s.level, head=p.y-bodyHeight;
    return !s.compiled.solids.some(f=>overCap(p.x,f,bodyHalfWidth) && p.y>f.y && head<f.bottom);
  }
  function posture(s,p,down){
    p.crouched=(p.grounded && !!down) || (p.crouched && !fitsStanding(s,p));
    p.bodyHeight=p.crouched?s.level.crouchHeight:s.level.bodyHeight;
  }
  function move(s,input) {
    const level=s.level, {solids,shelves}=s.compiled;
    const p=s.player, supported=p.grounded, oldY=p.y, oldX=p.x;
    if(input.swap && !s.previous.swap){
      s.weapon=s.weapon==='knife'?'spear':'knife';
      cue(s,'lantern-lift',p.x,p.y-40,.48,1.20);
    }
    const dx=Number(!!input.right)-Number(!!input.left);
    p.aimUp=!!input.up;
    p.noise=0;
    posture(s,p,input.down);
    p.sneaking=!!input.sneak&&supported;
    p.vx=dx*walk*(p.crouched?.25:p.sneaking?.38:1);
    if(dx) p.face=dx;
    if(p.throwTicks) p.throwTicks--;
    if(p.returnTicks) p.returnTicks--;
    if(s.cooldown) s.cooldown--;
    if(input.jump && !s.previous.jump) p.buffer=grace;
    else if(p.buffer>0) p.buffer--;
    // Repeated throws can share a height. Drop through all the shafts underfoot together.
    // The broad drawbridge carries the courier even when a gamepad direction drifts down.
    const wantsDrop=(input.down && input.jump && !s.previous.jump) || (input.drop && !s.previous.drop);
    const drop=wantsDrop && supported &&
      (shelves.find(f=>inside(p.x,f) && p.y===f.y) || s.stuck.find(f=>inside(p.x,f) && p.y===f.y));
    if(drop) {
      p.dropFromY=drop.y; p.grounded=false; p.coyote=0; p.buffer=0;
      cue(s,'step-stone',p.x,p.y,.48,.93);
    }
    const jump=p.buffer>0 && p.coyote>0 && (!p.crouched||fitsStanding(s,p));
    if(jump) {
      p.buffer=0; p.coyote=0; p.grounded=false; p.vy=impulse; p.heldAscent=!!input.jump;
      p.noise=105;
      cue(s,'step-stone',p.x,p.y,.78,1.15);
    }
    if(!p.grounded){posture(s,p,false);p.sneaking=false;}
    if(!input.jump && p.heldAscent) {
      if(p.vy<0) p.vy*=.45;
      p.heldAscent=false;
    }
    const halfGravity=p.heldAscent && Math.abs(p.vy)<gravity*.06*hz/2;
    p.vy=Math.min(p.vy+gravity*(halfGravity ? .5 : 1), 1400/hz);
    const half=level.bodyHalfWidth, head=oldY-p.bodyHeight;
    p.x=clamp(p.x+p.vx,half,(s.practiceToad?s.compiled.toadSpan.x2:level.width)-half);
    // Resolve the leading shoulder against exposed stone before moving vertically.
    // The thin hanging shelf only catches a falling boot.
    let blocked=0;
    for(const f of solids) {
      if(oldY<=f.y || head>=f.bottom) continue;
      if(dx>0 && oldX+half<=f.x1 && p.x+half>f.x1) {
        p.x=f.x1-half; blocked=1;
      } else if(dx<0 && oldX-half>=f.x2 && p.x-half<f.x2) {
        p.x=f.x2+half; blocked=-1;
      }
    }
    if(blocked) {
      p.vx=0;
      if(blocked!==p.blockedFace) cue(s,'debris-stone',p.x+blocked*half,oldY,.55,.88);
    }
    p.blockedFace=blocked;
    p.y+=p.vy;
    p.grounded=false;
    if(p.vy<0) {
      for(const f of solids) {
        const bottom=f.bottom;
        if(overCap(p.x,f,half) && head>=bottom && p.y-p.bodyHeight<bottom) {
          p.y=bottom+p.bodyHeight; p.vy=0; p.heldAscent=false;
          cue(s,'debris-stone',p.x,bottom,.70,.91);break;
        }
      }
    }
    if(p.vy>=0) {
      // If a downward step crosses more than one surface, the highest one wins.
      let landing=null;
      const fixed=s.compiled.walkable[s.bridgeTicks],available=s.stuck.length?fixed.concat(s.stuck):fixed;
      for(const f of available) {
        if(f.oneWay ? f.y===p.dropFromY || !inside(p.x,f) : !overCap(p.x,f,half)) continue;
        if(oldY<=f.y && p.y>=f.y && (!landing||f.y<landing.y)) landing=f;
      }
      if(landing) {
        p.y=landing.y; p.grounded=true; p.heldAscent=false; p.vy=0; p.coyote=grace;
        if(!supported){p.noise=145;cue(s,'step-stone',p.x,p.y,1.14,.86);}
      }
    }
    if(p.dropFromY!==null && p.y>p.dropFromY) p.dropFromY=null;
    if(!p.grounded && !supported && p.coyote>0) p.coyote--;
    posture(s,p,input.down);p.sneaking=!!input.sneak&&p.grounded;
    if(p.grounded && supported) {
      const previous=p.distance;
      p.distance+=Math.abs(p.x-oldX);
      const quiet=p.crouched||p.sneaking;
      if(Math.floor(previous/40)!==Math.floor(p.distance/40)){
        p.noise=quiet?24:194;
        cue(s,'step-stone',p.x,p.y,quiet?.24:.70,Math.floor(p.distance/40)%2?1.04:.95);
      }
    }
    if(input.throw && !s.previous.throw && !s.cooldown && s.shots.length<2) {
      const up=!!input.up, chest=p.y-(p.crouched?22:46);
      // Latch the release: moving or turning later never steers a weapon in flight.
      const shot={kind:s.weapon,x:up?p.x:p.x+p.face*27,y:up?chest-27:chest,
        face:p.face,up,age:0};
      p.throwAim=up?'up':p.crouched?'low':'level';
      p.throwTicks=12; s.cooldown=s.weapon==='spear'?12:8; s.shots.push(shot);
      cue(s,'throw-'+s.weapon,shot.x,shot.y);
    }
  }

  // The Godot toad's quadratic swoop, three hit points and short low glide. This
  // encounter adds a motionless wind-up and ends after the first attack.
  function enter(b,phase){
    b.phase=phase;b.ticks=0;b.fromX=b.x;b.fromY=b.y;
  }
  const lerp=(a,b,u)=>a+(b-a)*u;
  const ease=u=>u*u*(3-2*u);
  function advanceGargoyle(s){
    const b=s.toad,p=s.player,roost=s.level.roost,home=s.compiled.roost,toadSpan=s.compiled.toadSpan;
    if(!roost)return false;
    if(b.hurtTicks)b.hurtTicks--;
    if(b.phase==='statue'){
      if(p.grounded && p.y===toadSpan.y && inside(p.x,toadSpan) && p.x>=roost.triggerX){
        enter(b,'wake');cue(s,'enemy-wake',b.x,b.y,.95,.75);
      }
      return false;
    }
    if(b.phase==='spent')return false;
    ++b.ticks;
    switch(b.phase){
      case 'wake':{
        // Spring upwards and hover near the target before committing. A single
        // sidestep should put a grounded courier clear of the marked strike.
        const u=b.ticks/roost.wakeTicks,t=ease(u), side=p.x>home.x?-1:1;
        b.x=lerp(b.fromX,p.x+side*78,t);
        b.y=lerp(b.fromY,p.y-p.bodyHeight/2-140,t)-18*Math.sin(Math.PI*u);
        b.face=b.x>p.x?-1:1;
        if(b.ticks===roost.wakeTicks){
          b.targetX=p.x;b.targetY=p.y-p.bodyHeight/2;
          enter(b,'windup');cue(s,'toad-windup',b.x,b.y);
        }
        break;
      }
      case 'windup':
        if(b.ticks===roost.windupTicks){
          enter(b,'dive');cue(s,'enemy-wake',b.x,b.y,1.05,1.55);
        }
        break;
      case 'dive':{
        // Quadratic Bezier with the same control point (25% across, 80% down)
        // as Godot's ToadBrain. No player coordinates enter the committed arc.
        const u=b.ticks/roost.diveTicks;
        b.x=lerp(b.fromX,b.targetX,u*(.5+.5*u));
        b.y=lerp(b.fromY,b.targetY,u*(1.6-.6*u));
        if(b.ticks===roost.diveTicks){
          enter(b,'recover');cue(s,'debris-stone',b.x,b.y,.82,.83);
        }
        return true;
      }
      case 'recover':{
        const u=b.ticks/roost.recoverTicks;
        b.x=b.fromX+b.face*24*(1-(1-u)*(1-u));b.y=b.fromY-7*u;
        if(b.ticks===roost.recoverTicks){enter(b,'rise');b.face=home.x>=b.x?1:-1;}
        break;
      }
      case 'rise':{
        const u=b.ticks/roost.riseTicks;
        b.x=lerp(b.fromX,home.x,ease(u));b.y=lerp(b.fromY,home.y,ease(u))-24*Math.sin(Math.PI*u);
        if(b.ticks===roost.riseTicks){enter(b,'spent');cue(s,'step-stone',b.x,b.y+18,.65,.78);}
        break;
      }
      case 'dead':break; // The view lets the stone fragments settle.
    }
    return false;
  }

  // Sweep one axis from the previous tip to the new tip. On the first tick also
  // sweep the reach of the arm so throwing beside a wall or under a ceiling hits it.
  function missiles(s) {
    const b=s.toad,{solids}=s.compiled,{belfry,watch,width}=s.level;
    s.shots=s.shots.filter(k=>{
      const spear=k.kind==='spear',tip=spear?tipLength:0,first=k.age++===0;
      const axis=k.up?'y':'x',dir=k.up?-1:k.face;
      const from=k[axis]+dir*(first?-27:tip);
      if(!first)k[axis]+=dir*(spear?16:11);
      const travel=(k[axis]+dir*tip-from)*dir,cross=k.up?k.x:k.y;
      let hit=null,best=Infinity,edge=0,target=null;
      function consider(kind,x1,y1,x2,y2,solid=false,who=null){
        if(cross<(k.up?x1:y1)||cross>(k.up?x2:y2))return;
        const lo=k.up?y1:x1,hi=k.up?y2:x2,side=dir>0?lo:hi;
        const near=(side-from)*dir,far=near+hi-lo;
        if(far<(solid?0:-6))return;
        const dist=Math.max(0,near);
        // Keep the original six-pixel tolerance for actors. Check stone across
        // the same reach so an enemy just beyond the next stone face is occluded.
        if(dist<=travel+6 && dist<best){hit=kind;best=dist;edge=side;target=who;}
      }
      for(const f of solids)consider('stone',f.x1,f.y,f.x2,f.bottom,true);
      for(const m of s.monsters){
        const box=VesperMonsters[m.card].hitBox(m);
        if(box)consider('monster',box.x1,box.y1,box.x2,box.y2,false,m);
      }
      if(b.hp>0)consider('toad',b.x-22,b.y-17,b.x+22,b.y+17);
      function chime(kind,ch){
        consider(kind,ch.x-ch.halfWidth,ch.y-ch.halfHeight,ch.x+ch.halfWidth,ch.y+ch.halfHeight);
      }
      if(belfry&&!s.bridgeTicks)chime('bridge',belfry.chime);
      if(watch)chime('watch',watch.chime);
      if(hit==='watch'||hit==='bridge'){
        const atWatch=hit==='watch',ch=atWatch?watch.chime:belfry.chime;
        if(atWatch)s.watchChimeTick=s.ticks;else s.bridgeTicks=1;
        cue(s,'bell-greeting',ch.x,ch.y,atWatch ? .8 : 1.08,atWatch ? 1.32 : .82);
        return false;
      }
      if(hit==='monster'){
        VesperMonsters[target.card].hurt(s,target,k);
        return false;
      }
      if(hit==='toad'){
        b.hp--;b.hurtTicks=b.hp?15:0;
        if(!b.hp)enter(b,'dead');
        else if(b.phase==='dive')enter(b,'recover');
        cue(s,b.hp?'hit-censer':'break-scarab',b.x,b.y,.94,b.hp ? .76 : .85);
        return false;
      }
      if(hit==='stone'&&best<=travel){
        // Only a horizontal shaft makes a foothold. A ceiling impact spends the shot.
        if(spear&&!k.up){
          const butt=edge-k.face*(shaftLength-tipDepth);
          s.stuck.push({x1:Math.min(butt,edge),x2:Math.max(butt,edge),y:k.y-1.5,
            face:k.face,oneWay:true,life:stuckTicks});
        }
        cue(s,spear?'hit-censer':'debris-stone',k.up?k.x:edge,k.up?edge:k.y,spear ? .75 : .8,spear ? 1.19 : 1.07);
        return false;
      }
      return k.age<(spear?49:24) && k.x>=0 && k.x<=width && k.y>=(s.level.top??0)-tipLength;
    });
  }
  function step(s,input={}) {
    s.events.length=0;
    if(s.finished) return s;
    s.ticks++;
    s.candle=candleOf(s);
    const level=s.level, {belfry,watch}=level;
    // Embedded spears free their flight slot immediately. As in the first level, each
    // remains a one-way surface for 120 simulation ticks; pausing never consumes one.
    if(s.stuck.length) s.stuck=s.stuck.filter(f=>--f.life>0);
    if(s.bridgeTicks && s.bridgeTicks<belfry.openTicks && ++s.bridgeTicks===belfry.openTicks)
      cue(s,'hit-censer',belfry.bridge.x2,belfry.bridge.y,.83,.72);
    move(s,input);
    s.previous.jump=!!input.jump; s.previous.drop=!!input.drop; s.previous.throw=!!input.throw; s.previous.swap=!!input.swap;
    for(const m of s.monsters)VesperMonsters[m.card].step(s,m);
    const diving=advanceGargoyle(s); missiles(s);
    const p=s.player,b=s.toad;
    if(p.y>level.fallY) {respawn(s);return s;}
    // The builder's god mode (s.god) takes no damage. A fall below fallY still respawns.
    if(!s.god && s.monsters.some(m=>VesperMonsters[m.card].contact(s,m))) {respawn(s);return s;}
    if(!s.god && diving && b.hp>0 && !b.hurtTicks && Math.abs(p.x-b.x)<level.bodyHalfWidth+20 &&
      p.y>b.y-15 && p.y-p.bodyHeight<b.y+15){
      cue(s,'hit-censer',p.x,b.y,.95,.72);respawn(s);return s;
    }
    // The lantern at x position n sets checkpoint n+1. One with a span also wants the courier on that part at its y.
    if(!s.practiceToad)s.compiled.lanterns.forEach((l,i)=>{
      if(s.checkpoint>i || !p.grounded || p.x<l.x)return;
      if(l.span && (p.y!==l.y || !inside(p.x,byId([...level.platforms,...shelvesOf(level)],l.span))))return;
      const tall=l.look==='bell';
      s.checkpoint=i+1;cue(s,'lantern-lift',l.x,l.y,tall?1.08:1.05,tall?.92:1.1);
    });
    for(const badge of s.compiled.badges){
      const keepsake=keepsakes[badge.look??'pilgrim'];
      if(!s.found.includes(badge.id) && p.grounded && p.y===badge.y && Math.abs(p.x-badge.x)<=keepsake.reach){
        s.found.push(badge.id);cue(s,'bell-greeting',badge.x,badge.y-keepsake.lift,keepsake.velocity,keepsake.rate);
      }
    }
    // Flags for callers that predate the list of found badges.
    s.nicheFound=s.found.includes('niche-badge');s.tokenFound=s.found.includes('ringer-token');
    // The first bell the courier has reached is rung and ends the run. The practices end at their own marks.
    const bells=s.practiceWatch?[watch.exit]:s.practiceToad?[s.compiled.lanterns.find(l=>l.id===belfry.lantern)]:s.compiled.bells;
    const bell=p.grounded && bells.find(f=>p.x>=f.x);
    if(bell) {
      p.vx=0;s.finished=true;
      cue(s,'bell-greeting',bell.x,bell.y);
    }
    return s;
  }

  // ---- applying an edited level to a running state (the builder) ----
  // Is this stone around the courier's body? The same overlap test as the ceiling and fitsStanding.
  const insideStone = (p,half,f) => overCap(p.x,f,half) && p.y>f.y && p.y-p.bodyHeight<f.bottom;
  // A courier inside stone (a block moved onto him) is lifted onto the top of it, the highest one first.
  function liftOutOfStone(s) {
    const p=s.player, half=s.level.bodyHalfWidth;
    for(const _ of s.compiled.solids) {
      const around=s.compiled.solids.filter(f=>insideStone(p,half,f));
      if(!around.length) return;
      p.y=Math.min(...around.map(f=>f.y)); p.vy=0; p.grounded=true; p.heldAscent=false; p.coyote=grace;
    }
  }
  // Is there something under his feet, as the landing in move() would see it?
  function standsOnSomething(s) {
    const p=s.player, half=s.level.bodyHalfWidth;
    return s.compiled.walkable[s.bridgeTicks].concat(s.stuck).some(f=>f.y===p.y && (f.oneWay?inside(p.x,f):overCap(p.x,f,half)));
  }
  const sameData = (a,b) => Object.keys(a).length===Object.keys(b).length && Object.keys(a).every(key=>a[key]===b[key]);
  // After an edit: `s.level` is the new level. Recompile it and bring the state along without a reset. The courier, the
  // retries, the events and the found badges stay. A monster whose entity is unchanged keeps its state; a new or edited one
  // starts at its entity. A sleeping gargoyle follows its perch. A courier who is inside stone ends on top of it, one whose
  // floor is gone falls. Checkpoints count lanterns in order of x, so the count follows the lantern the courier reached last:
  // by its id when it is still there, else by the lanterns that now lie west of where it stood.
  function rebuild(s) {
    const before=s.monsters, last=s.compiled.lanterns[s.checkpoint-1];
    s.compiled=compile(s.level);
    s.monsters=s.compiled.monsters.map(e=>before.find(m=>m.id===e.id && m.from && sameData(m.from,e)) ?? spawn({monsters:[e]},s.level)[0]);
    s.candle=candleOf(s);
    if(s.toad.phase==='statue' || s.toad.phase==='spent') s.toad=toadOf(s.compiled,s.toad.phase==='spent');
    const {lanterns}=s.compiled, now=last?lanterns.findIndex(l=>l.id===last.id):-1;
    s.checkpoint=!last?Math.min(s.checkpoint,lanterns.length):now>=0?now+1:lanterns.filter(l=>l.x<last.x).length;
    liftOutOfStone(s);
    if(s.player.grounded && !standsOnSomething(s)) s.player.grounded=false;
    return s;
  }
  // "Test from here": stand the courier on the nearest surface at or below the point. With nothing below, he is put at the
  // point and falls. Stone around the spot lifts him onto its top. Every monster starts again from its entity; nothing else about the run changes.
  function placeCourier(s,point) {
    const p=s.player, level=s.level, half=level.bodyHalfWidth, x=clamp(point.x,half,level.width-half);
    const floor=s.compiled.walkable[s.bridgeTicks].filter(f=>(f.oneWay?inside(x,f):overCap(x,f,half)) && f.y>=point.y)
      .reduce((low,f)=>!low||f.y<low.y?f:low,null);
    Object.assign(p,{x,y:floor?floor.y:point.y,vx:0,vy:0,grounded:!!floor,crouched:false,sneaking:false,bodyHeight:level.bodyHeight,
      buffer:0,coyote:floor?grace:0,dropFromY:null,heldAscent:false,blockedFace:0});
    liftOutOfStone(s);
    // Every monster starts again from its entity: at rest, with full hit points.
    s.monsters=spawn(s.compiled,level); s.candle=candleOf(s);
    return s;
  }

  // A low-discrepancy ordering keeps the first few rats spread along the rear arcade.
  // Lowering density removes individuals without rearranging the rest.
  function critters(seconds,density,level=VesperLevels.crossing) {
    // The rear arcade splits where the original crossing ended. Without a roost, nothing lies beyond.
    const west=level.roost?byId(level.platforms,level.roost.span).x2:level.width;
    const count=Math.round(24*clamp(Number.isFinite(density)?density:0,0,1));
    const time=Number.isFinite(seconds)?seconds:0, rats=[];
    for(let i=0;i<count;i++) {
      const spacing=(.133+i*.61803398875)%1, a=i*2.7+time*(.34+.055*(i%4));
      const drift=Math.sin(a)*(22+5*(i%5));
      const rat={x:58+spacing*(west-116)+drift,y:level.rearFloorY+3*Math.sin(i*7.51),
        face:Math.cos(a)>=0?1:-1,phase:a*11,scale:.78+.08*(i%5)};
      rats.push(rat);
      // The western rats keep their positions. The same density supplies the new eastern arcade.
      const eastWidth=level.width-west;
      if(i<Math.round(count*eastWidth/west))
        rats.push({...rat,x:west+58+((spacing+.37)%1)*(eastWidth-116)+drift});
    }
    return rats;
  }
  // The camera follows the courier. The builder can send it to a spot (`s.look`, set by its level check) instead.
  const cameraX = s => clamp(s.look?s.look.x-640:s.player.x-380,0,(s.practiceToad?s.compiled.toadSpan.x2:(s.level||VesperLevels.crossing).width)-1280);
  // A level may be taller than the stage: `top` is the y of its upper edge, 0 (the base stage) or negative.
  const topOf = level => Number.isFinite(level?.top) && level.top<0 ? level.top : 0;
  // The camera's target height: the y of the top of the view. His feet stay two thirds down the stage, between the level's top and
  // the base stage; the builder's look-away may name a y of its own. A level without `top` gives exactly 0 for any courier.
  const cameraY = s => {
    const top=topOf(s.level||VesperLevels.crossing), want=s.look?.y!==undefined?s.look.y:s.player.y-373;
    return clamp(Number.isFinite(want)?want:0,top,0)||0;
  };
  // The view's eased camera height. It lives in the page, never in the state. follow() reads the target and snaps when it jumped
  // by more than 280 px since the last call, when the state is another one, or after snap() (a respawn, Test from here, Show, the
  // minimap); ease() then moves a share of the way each frame and settles exactly. A target of 0 keeps y at exactly 0.
  const snapAt = 280, easeRate = .16;
  function cameraRig() {
    let y = 0, target = 0, seen = null, force = true;
    const rig = {
      get y() { return y; },
      follow(s) {
        const next = cameraY(s);
        if (force || s !== seen || Math.abs(next-target) > snapAt) y = next;
        target = next; seen = s; force = false;
        return y;
      },
      ease(frames = 1) {
        if (y !== target) {
          y += (target-y)*(1-(1-easeRate)**frames);
          if (Math.abs(target-y) < .25) y = target;
        }
        return y;
      },
      snap() { y = target; force = true; return y; },
    };
    return rig;
  }
  // Callers that predate level data read the crossing through this view. It adds the old names
  // for the roost (`toad`, `toadSpan`) and the casting step, and lists every shelf. Parts are shared with the data.
  // It also names the first lantern `checkpoint`, the first bell `finish`, and gives the belfry its `checkpoint` and `token`
  // and the niche its `relicX`, as they were before entities.
  const legacyView = level => {
    const compiled=compile(level), shelves=shelvesOf(level), {lanterns,bells,badges}=compiled, freeze=Object.freeze;
    return freeze({...level,shelves,castingStep:byId(shelves,'casting-step'),
      toadSpan:byId(level.platforms,level.roost.span),toad:freeze({...level.roost,...compiled.roost}),
      checkpoint:freeze(lanterns[0]),finish:freeze(bells[0]),niche:freeze({...level.niche,relicX:level.niche.badge?.x}),
      belfry:freeze({...level.belfry,checkpoint:freeze(lanterns.find(l=>l.id===level.belfry.lantern)),token:freeze(badges.find(b=>b.look==='ringer'))})});
  };
  globalThis.VesperPlay=Object.freeze({create,compile,shelvesOf,partsOf,layerOf,onPath,step,rebuild,placeCourier,critters,level:legacyView(VesperLevels.crossing),cameraX,topOf,cameraY,cameraRig,bridgeSurface,hz});
})();
