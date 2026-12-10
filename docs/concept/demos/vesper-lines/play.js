// Fixed 60 Hz simulation. All coordinates refer to world pixels, with y increasing downwards.
// The rear gallery is scenery. Only near masonry, shelves and embedded shafts support the courier.
(() => {
  'use strict';
  const span = (x1, x2, y) => Object.freeze({x1, x2, y});
  const shelf = (x1,x2,y) => Object.freeze({x1,x2,y,oneWay:true});
  const point = (x,y) => Object.freeze({x,y});
  const castingStep=shelf(803,838,344);
  const watch=Object.freeze({
    gallery:shelf(1320,1688,322),start:point(1326,322),exit:point(1665,322),
    chime:Object.freeze({x:1326,y:176,halfWidth:14,halfHeight:13})
  });
  // Scaled directly from Godot Throws: 300 px in 1.2 s, apex 113 px above the hand.
  const torchSpec=Object.freeze({range:300,flightTicks:72,apex:113,burnTicks:360,fadeTicks:30,radius:180,litThreshold:.12});
  const toadSpan=span(1793,2690,389);
  const perch=shelf(2168,2232,284);
  const roost=Object.freeze({x:(perch.x1+perch.x2)/2,y:perch.y-18,triggerX:1840,practiceX:1814,
    wakeTicks:24,windupTicks:54,diveTicks:54,recoverTicks:24,riseTicks:32});
  const practiceStart=point(roost.practiceX,toadSpan.y);
  const rail=span(2685,3025,300),missingBoards=Object.freeze({x1:2990,x2:3018});
  const loadingBay=Object.freeze({
    floor:rail,gap:missingBoards,deck:shelf(rail.x1,missingBoards.x1,rail.y),
    sill:shelf(missingBoards.x2,3057,rail.y),loft:shelf(2975,3025,146),startX:2755,width:48,height:50
  });
  const belfry=Object.freeze({
    checkpoint:point(2640,toadSpan.y),
    chime:Object.freeze({x:3130,y:343,halfWidth:15,halfHeight:19}),
    bridge:shelf(3060,3450,389),openTicks:48,
    gallery:Object.freeze([shelf(3550,3650,314),shelf(3730,3840,245),shelf(3920,4050,208)]),
    token:point(3980,208)
  });
  const lastBank=span(4340,4860,389);
  const level = Object.freeze({
    width:lastBank.x2, capDepth:26, bodyHeight:69, crouchHeight:39, bodyHalfWidth:10, rearFloorY:304, start:point(132,409),
    platforms:Object.freeze([span(0,520,409),span(614,1040,379),span(1140,1700,409),toadSpan,
      span(toadSpan.x2,belfry.bridge.x1,389),span(belfry.bridge.x2,3835,389),span(3935,4220,366),lastBank]),
    shelves:Object.freeze([shelf(235,399,341),castingStep,perch,watch.gallery,...belfry.gallery,
      loadingBay.deck,loadingBay.sill,loadingBay.loft]),
    castingStep, niche:Object.freeze({x1:867,x2:943,y:224,bottom:302,relicX:905}),
    checkpoint:point(795,379),finish:point(4790,lastBank.y),toad:roost,toadSpan,belfry,loadingBay,watch,torch:torchSpec
  });
  // Rendering and collision read the same deck edge. There is no support beyond its leading board.
  const decks=Array.from({length:belfry.openTicks+1},(_,i)=>i?shelf(belfry.bridge.x1,
    belfry.bridge.x1+(belfry.bridge.x2-belfry.bridge.x1)*i/belfry.openTicks,belfry.bridge.y):null);
  const bridgeSurface=s=>decks[s.bridgeTicks];
  const crateHalf=loadingBay.width/2;
  const crateSurface=s=>({x1:s.crate.x-crateHalf,x2:s.crate.x+crateHalf,
    y:loadingBay.floor.y-loadingBay.height,bottom:loadingBay.floor.y});
  const nearbyCrate=(s,x,reach)=>Math.abs(x-s.crate.x)<=crateHalf+reach?crateSurface(s):null;
  const solids = [...level.platforms,level.niche];
  const bottomOf = f => f.bottom ?? f.y+level.capDepth;
  const opaqueStone=Object.freeze(solids.map(f=>Object.freeze({x1:f.x1,x2:f.x2,y1:f.y,y2:bottomOf(f)})));
  const surfaces = [...level.shelves,...solids];
  const walkable=decks.map(deck=>deck?[...surfaces,deck]:surfaces);
  // The study draws a 74 px spear centred on the grip. Bury its tip four pixels into stone.
  const tipLength=47, shaftLength=74, tipDepth=4, stuckTicks=120;
  const clamp = (n,low,high) => Math.min(high,Math.max(low,n));
  const inside = (x, surface) => x >= surface.x1 && x <= surface.x2;
  const overCap = (x, f) => x+level.bodyHalfWidth>f.x1 && x-level.bodyHalfWidth<f.x2;
  const hz = 60;
  // Free response of an underdamped spring: a decaying sine/cosine pair, sampled
  // on the simulation clock. An impact adds angular velocity, never an instant
  // change of angle. Collision surfaces do not read these presentation values.
  // Each profile gives angular frequency (rad/s), decay (/s) and maximum angle.
  const springs=Object.freeze({
    lantern:[8.4,1.8,.61],belfryBell:[5.6,1.4,.51],watchChime:[12,2.2,.65],
    bridgeChime:[7.2,1.65,.58],crate:[14,4.0,.13],shaft:[24,4.8,.095]
  });
  function component(ticks,m,profile,second=false){
    if(!m)return 0;
    const time=(ticks-m.tick)/hz,[rate,decay]=profile;
    if(time<0||time>=6)return 0;
    const env=Math.exp(-decay*time);
    if(env*(Math.abs(m.a)+Math.abs(m.b))<.0005)return 0;
    const sn=Math.sin(rate*time),cs=Math.cos(rate*time);
    return env*(second?m.b*cs-m.a*sn:m.a*cs+m.b*sn);
  }
  function fixtureAngle(s,id){
    if(id && typeof id==='object')return component(s.ticks,id.flex,springs.shaft);
    return Object.hasOwn(springs,id)?component(s.ticks,s.swings?.[id],springs[id]):0;
  }
  function kick(s,id,impulse){
    const shaft=typeof id==='object',key=shaft?'flex':id,store=shaft?id:s.swings;
    const profile=shaft?springs.shaft:springs[id],m=store[key];
    const a=component(s.ticks,m,profile),b=component(s.ticks,m,profile,true)+impulse;
    // Limit energy at the current displacement. A flurry of hits cannot flip a bell.
    const bound=Math.sqrt(Math.max(0,profile[2]**2-a*a));
    store[key]={tick:s.ticks,a,b:clamp(b,-bound,bound)};
  }
  const offCentre=(x,centre,half,face)=>{
    const lever=clamp((x-centre)/half,-1,1);
    return Math.abs(lever)>.12?lever:.12*face;
  };
  // Godot HeroTuning's 0.38 s ascent, short apex hang, 0.45 release cut and 0.1 s
  // grace windows. Scale the height to this courier and its 1280 × 560 stage.
  const walk = 330/hz, height = 118, ascent = .38*hz;
  const gravity = 2*height/(ascent*ascent), impulse = -2*height/ascent, grace = 6;
  function runner(at) {
    return {x:at.x,y:at.y,vx:0,vy:0,face:1,grounded:true,distance:0,throwTicks:0,
      bodyHeight:level.bodyHeight,crouched:false,sneaking:false,aimUp:false,throwAim:'level',noise:0,
      returnTicks:0,coyote:grace,buffer:0,dropFromY:null,heldAscent:false,blockedFace:0};
  }
  function guard() {
    return {x:1570,y:level.platforms[2].y,face:-1,hp:2,hurtTicks:0,deadTicks:0,chasing:false,
      alert:'unaware',awareness:0,sense:null,listenTicks:0,lastKnownX:null,investigateTicks:0};
  }
  function gargoyle(spent=false){
    return {phase:spent?'spent':'statue',ticks:0,hp:3,x:roost.x,y:roost.y,face:-1,hurtTicks:0,
      fromX:roost.x,fromY:roost.y,targetX:null,targetY:null};
  }
  function create({practiceToad=false,practiceBelfry=false,practiceWatch=false,practiceTorch=false}={}) {
    practiceTorch=practiceTorch&&!practiceToad&&!practiceBelfry&&!practiceWatch;
    practiceWatch=practiceWatch&&!practiceToad&&!practiceBelfry;
    practiceBelfry=practiceBelfry&&!practiceToad;
    const at=practiceToad?practiceStart:practiceBelfry?belfry.checkpoint:(practiceWatch||practiceTorch)?watch.start:level.start;
    return {player:runner(at),practiceToad,practiceBelfry,practiceWatch,practiceTorch,torch:null,torchLured:false,exposure:0,watchChimeTick:null,watchSpotted:false,candle:guard(),toad:gargoyle(practiceBelfry),
      shots:[],stuck:[],stoneImpacts:[],swings:{},weapon:'knife',nicheFound:false,tokenFound:false,bridgeTicks:0,
      crate:{x:loadingBay.startX,lastScrapeTick:null},loftReached:false,
      ticks:0,checkpoint:practiceBelfry?2:0,checkpointTick:null,retries:0,lastDeath:null,lastGrounded:{...at},
      finished:false,events:[],previous:{jump:false,throw:false,drop:false,swap:false,torch:false},cooldown:0};
  }
  const cue = (s,id,x,y,velocity=1,rate=1) => s.events.push({id,x,y,velocity,rate});

  function respawn(s,cause,input,source=null) {
    const at = s.practiceWatch || s.practiceTorch ? watch.start : s.practiceToad ? practiceStart : s.checkpoint===2 ? belfry.checkpoint : s.checkpoint ? level.checkpoint : level.start;
    s.retries++;
    // Capture the fatal tick before replacing the courier and enemies. Positions refer to world pixels.
    const p=s.player;
    s.lastDeath={cause,tick:s.ticks,retry:s.retries,
      mode:s.practiceTorch?'torch':s.practiceWatch?'watch':s.practiceToad?'toad':s.practiceBelfry?'belfry':'play',
      position:{x:p.x,y:p.y},velocity:{x:p.vx,y:p.vy},grounded:p.grounded,
      lastGrounded:p.grounded?{x:p.x,y:p.y}:{...s.lastGrounded},
      source:source?{x:source.x,y:source.y}:null,checkpoint:s.checkpoint,respawn:{...at},
      actions:Object.keys(input).filter(k=>input[k]===true)};
    s.lastGrounded.x=at.x;s.lastGrounded.y=at.y;
    s.stoneImpacts.length=0;
    s.player = runner(at);
    s.player.returnTicks = 26;
    s.candle = guard(); s.toad = gargoyle(s.checkpoint===2);
    s.shots = []; s.stuck = [];
    s.swings={};s.crate.pushDir=0;
    s.cooldown = 0; s.watchSpotted=false; s.watchChimeTick=null;
    s.torch=null;s.torchLured=false;s.exposure=0;
    cue(s,'lantern-lift',at.x,at.y,.70,.84);
  }

  function fitsStanding(p,obstacles){
    const head=p.y-level.bodyHeight;
    return !obstacles.some(f=>overCap(p.x,f) && p.y>f.y && head<bottomOf(f));
  }
  function posture(p,down,obstacles){
    p.crouched=(p.grounded && !!down) || (p.crouched && !fitsStanding(p,obstacles));
    p.bodyHeight=p.crouched?level.crouchHeight:level.bodyHeight;
  }
  function move(s,input) {
    const p=s.player, supported=p.grounded, oldY=p.y, oldX=p.x;
    const box=nearbyCrate(s,p.x,level.bodyHalfWidth+walk);
    const obstacles=box?solids.concat(box):solids;
    if(input.swap && !s.previous.swap){
      s.weapon=s.weapon==='knife'?'spear':'knife';
      cue(s,'lantern-lift',p.x,p.y-40,.48,1.20);
    }
    const dx=Number(!!input.right)-Number(!!input.left);
    p.aimUp=!!input.up;
    p.noise=0;
    posture(p,input.down,obstacles);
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
      (level.shelves.find(f=>inside(p.x,f) && p.y===f.y) || s.stuck.find(f=>inside(p.x,f) && p.y===f.y));
    if(drop) {
      p.dropFromY=drop.y; p.grounded=false; p.coyote=0; p.buffer=0;
      cue(s,'step-stone',p.x,p.y,.48,.93);
    }
    const jump=p.buffer>0 && p.coyote>0 && (!p.crouched||fitsStanding(p,obstacles));
    if(jump) {
      p.buffer=0; p.coyote=0; p.grounded=false; p.vy=impulse; p.heldAscent=!!input.jump;
      p.noise=105;
      cue(s,'step-stone',p.x,p.y,.78,1.15);
    }
    if(!p.grounded){posture(p,false,obstacles);p.sneaking=false;}
    if(!input.jump && p.heldAscent) {
      if(p.vy<0) p.vy*=.45;
      p.heldAscent=false;
    }
    const halfGravity=p.heldAscent && Math.abs(p.vy)<gravity*.06*hz/2;
    p.vy=Math.min(p.vy+gravity*(halfGravity ? .5 : 1), 1400/hz);
    const half=level.bodyHalfWidth, head=oldY-p.bodyHeight;
    p.x=clamp(p.x+p.vx,half,(s.practiceToad?toadSpan.x2:level.width)-half);
    // Resolve the leading shoulder against exposed stone before moving vertically.
    // The thin hanging shelf only catches a falling boot.
    let blocked=0;
    const previousPush=s.crate.pushDir||0;s.crate.pushDir=0;
    for(const f of obstacles) {
      if(oldY<=f.y || head>=bottomOf(f)) continue;
      const face=dx>0?f.x1-half:f.x2+half;
      if(!dx || dx*(oldX-face)>0 || dx*(p.x-face)<=0)continue;
      if(f===box && p.grounded && oldY===loadingBay.floor.y){
        // Only the part of this step beyond contact can move the crate. Fence
        // both ends of the bay so a missed jump never makes the puzzle unwinnable.
        const from=s.crate.x,travel=Math.min(Math.abs(p.x-face),Math.abs(p.vx)*.45);
        s.crate.x=clamp(from+dx*travel,loadingBay.floor.x1+crateHalf,loadingBay.floor.x2-crateHalf);
        const slide=s.crate.x-from;box.x1+=slide;box.x2+=slide;p.x=face+slide;p.vx=p.x-oldX;
        s.crate.pushDir=dx;
        if(slide && (box.x1===loadingBay.floor.x1||box.x2===loadingBay.floor.x2))kick(s,'crate',dx*.13);
        else if(previousPush!==dx)kick(s,'crate',dx*.075);
        if(slide && (s.crate.lastScrapeTick===null || s.ticks-s.crate.lastScrapeTick>=16)){
          s.crate.lastScrapeTick=s.ticks;cue(s,'debris-stone',s.crate.x,oldY,.4,.7);
        }
      }else{p.x=face;blocked=dx;if(f===box && p.blockedFace!==dx)kick(s,'crate',dx*.055);}
    }
    if(blocked) {
      p.vx=0;
      if(blocked!==p.blockedFace) cue(s,'debris-stone',p.x+blocked*half,oldY,.55,.88);
    }
    p.blockedFace=blocked;
    p.y+=p.vy;
    p.grounded=false;
    if(p.vy<0) {
      for(const f of obstacles) {
        const bottom=bottomOf(f);
        if(overCap(p.x,f) && head>=bottom && p.y-p.bodyHeight<bottom) {
          if(f===box)kick(s,'crate',-.07*offCentre(p.x,s.crate.x,crateHalf,p.face));
          p.y=bottom+p.bodyHeight; p.vy=0; p.heldAscent=false;
          cue(s,'debris-stone',p.x,bottom,.70,.91);break;
        }
      }
    }
    if(p.vy>=0) {
      // If a downward step crosses more than one surface, the highest one wins.
      let landing=null;
      const built=walkable[s.bridgeTicks],fixed=box?built.concat(box):built,available=s.stuck.length?fixed.concat(s.stuck):fixed;
      for(const f of available) {
        if(f.oneWay ? f.y===p.dropFromY || !inside(p.x,f) : !overCap(p.x,f)) continue;
        if(oldY<=f.y && p.y>=f.y && (!landing||f.y<landing.y)) landing=f;
      }
      if(landing) {
        if(!supported && landing===box)
          kick(s,'crate',clamp(p.vy/10,.35,1)*.12*offCentre(p.x,s.crate.x,crateHalf,p.face));
        if(!supported && landing.life){
          const wall=landing.face===1?landing.x2:landing.x1;
          const lever=clamp(Math.abs(p.x-wall)/(landing.x2-landing.x1),0,1);
          kick(s,landing,.085*lever*clamp(p.vy/8,.35,1));
        }
        p.y=landing.y; p.grounded=true; p.heldAscent=false; p.vy=0; p.coyote=grace;
        if(!supported){p.noise=145;cue(s,'step-stone',p.x,p.y,1.14,.86);}
      }
    }
    if(p.dropFromY!==null && p.y>p.dropFromY) p.dropFromY=null;
    if(!p.grounded && !supported && p.coyote>0) p.coyote--;
    posture(p,input.down,obstacles);p.sneaking=!!input.sneak&&p.grounded;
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

  // Intersect a finite line segment with solid stone. A ray ending on an exposed
  // face lights that face. Slatted platforms and the open space below a cap admit light.
  function clearSight(x1,y1,x2,y2){
    const dx=x2-x1,dy=y2-y1,eps=.01;
    for(const box of opaqueStone){
      const xlo=box.x1+eps,xhi=box.x2-eps,ylo=box.y1+eps,yhi=box.y2-eps;
      let a=0,b=1;
      if(dx===0){if(x1<=xlo||x1>=xhi)continue;}
      else {const v=(xlo-x1)/dx,w=(xhi-x1)/dx;a=Math.max(a,Math.min(v,w));b=Math.min(b,Math.max(v,w));}
      if(dy===0){if(y1<=ylo||y1>=yhi)continue;}
      else {const v=(ylo-y1)/dy,w=(yhi-y1)/dy;a=Math.max(a,Math.min(v,w));b=Math.min(b,Math.max(v,w));}
      if(a<b)return false;
    }
    return true;
  }
  function emitter(t){return {x:t.x+11*Math.sin(t.angle),y:t.y-11*Math.cos(t.angle)};}
  function torchLight(s){
    const t=s.torch;
    return t?{...emitter(t),radius:torchSpec.radius,power:Math.min(1,t.remaining/torchSpec.fadeTicks)}:null;
  }
  function lightAt(s,x,y){
    const l=torchLight(s);if(!l)return 0;
    const d=Math.hypot(x-l.x,y-l.y)/l.radius;
    return d<1-1e-12 && clearSight(l.x,l.y,x,y)?l.power*(1-d)*(1-d):0;
  }
  const torchGravity=8*torchSpec.apex/(torchSpec.flightTicks**2);
  function castTorch(s){
    const p=s.player;
    const t=s.torch={x:p.x+p.face*18,y:p.y-(p.crouched?22:47),face:p.face,angle:.5*p.face,
      vx:p.face*torchSpec.range/torchSpec.flightTicks,vy:-4*torchSpec.apex/torchSpec.flightTicks,
      phase:'flight',age:0,remaining:torchSpec.burnTicks,landedTick:null,trail:[]};
    // A hand can approach closer to a wall than the stem can. Keep the release
    // and its flame on the player's side, including a crouched throw under a ledge.
    const box=nearbyCrate(s,t.x,11);
    for(const f of box?solids.concat(box):solids){
      if(t.y+11<=f.y || t.y-11>=bottomOf(f))continue;
      if(p.face>0 && p.x<=f.x1 && t.x+11>f.x1){t.x=f.x1-11;t.vx*=-.1;if(f===box)kick(s,'crate',.055);}
      if(p.face<0 && p.x>=f.x2 && t.x-11<f.x2){t.x=f.x2+11;t.vx*=-.1;if(f===box)kick(s,'crate',-.055);}
    }
    // Keep F independent of the knife/spear cooldown and of the armed hand.
    p.noise=Math.max(p.noise,140);
    cue(s,'throw-grenade',t.x,t.y,.72,1.14);
  }
  function updateTorch(s,input){
    if(!s.torch){
      if(input.torch&&!s.previous.torch)castTorch(s);else return;
    }
    const t=s.torch;
    if(t.phase==='flight'){
      const ox=t.x,oy=t.y,r=11;
      if(t.age){
        const box=nearbyCrate(s,ox,r+Math.abs(t.vx)),obstacles=box?solids.concat(box):solids;
        t.vy+=torchGravity;t.x+=t.vx;t.y+=t.vy;
        t.angle+=t.face*658*Math.PI/(180*hz);
        // Displacements are smaller than a stone cap. Resolve its side before
        // the drop to the floor, just as for the courier. Shelves have no sides.
        for(const f of obstacles){
          if(oy+r<=f.y || oy-r>=bottomOf(f))continue;
          if(t.vx>0 && ox+r<=f.x1 && t.x+r>=f.x1){t.x=f.x1-r;t.vx*=-.1;if(f===box)kick(s,'crate',.055);}
          else if(t.vx<0 && ox-r>=f.x2 && t.x-r<=f.x2){t.x=f.x2+r;t.vx*=-.1;if(f===box)kick(s,'crate',-.055);}
        }
        if(t.vy<0){
          for(const f of obstacles){
            const y=bottomOf(f);
            if(t.x+r>f.x1 && t.x-r<f.x2 && oy-r>=y && t.y-r<=y){
              if(f===box)kick(s,'crate',-.045*offCentre(t.x,s.crate.x,crateHalf,t.face));
              t.y=y+r;t.vy=0;break;
            }
          }
        }else{
          let support=null;const fixed=walkable[s.bridgeTicks];
          for(const f of box?fixed.concat(box):fixed){
            if(inside(t.x,f) && oy+r<=f.y && t.y+r>=f.y && (!support||f.y<support.y))support=f;
          }
          if(support){
            t.y=support.y-5;t.vx=t.vy=0;t.phase='burn';t.landedTick=s.ticks;t.angle=t.face*70*Math.PI/180;
            if(support===box){t.crateOffset=t.x-s.crate.x;kick(s,'crate',.065*offCentre(t.x,s.crate.x,crateHalf,t.face));}
            cue(s,'debris-stone',t.x,support.y,1.28,.78);
          }
        }
      }
      if(t.y>630 || t.x<0 || t.x>level.width){s.torch=null;return;}
    }else{
      if(--t.remaining<=0){s.torch=null;return;}
      if(t.crateOffset!==undefined)t.x=s.crate.x+t.crateOffset;
    }
    t.age++;
    if(t.phase==='burn'){
      const elapsed=torchSpec.burnTicks-t.remaining;
      if(elapsed%88===0||elapsed%88===37){
        const power=Math.min(1,t.remaining/torchSpec.fadeTicks);
        cue(s,'torch-crackle',t.x,t.y,.65*power,elapsed%88===0?.89:1.13);
      }
    }
    t.trail.push(emitter(t));if(t.trail.length>36)t.trail.shift();
  }

  function patrol(s) {
    const c=s.candle, p=s.player;
    if(c.hp===0){if(c.deadTicks)c.deadTicks--;c.chasing=false;c.alert='unaware';c.sense=null;c.awareness=0;return;}
    const dx=p.x-c.x, front=dx*c.face;
    // The guard sees along its own lane. The loft's timber screens a quiet courier above.
    const chest=p.y-p.bodyHeight/2;
    const illumination=Math.max(0,(s.exposure-torchSpec.litThreshold)/(1-torchSpec.litThreshold));
    const sameLane=Math.abs(chest-(c.y-34))<=48+illumination*92;
    const seen=sameLane && front>=-3 && front<=(p.crouched?108:159)+illumination*220 &&
      clearSight(c.x,c.y-34,p.x,chest);
    const earY=c.y-34, range=Math.hypot(dx,p.y-12-earY);
    const noise=p.throwTicks===12?210:p.noise;
    const chimeHeard=s.watchChimeTick===s.ticks-1 &&
      Math.hypot(watch.chime.x-c.x,watch.chime.y-earY)<=335;
    if(c.investigateTicks)c.investigateTicks--;
    // The impact points to the object, not its thrower. Direct evidence of the
    // courier overrides this distraction; ordinary acoustic suspicion stays separate.
    if(s.torch?.landedTick===s.ticks && Math.hypot(s.torch.x-c.x,s.torch.y-earY)<=260){
      c.lastKnownX=s.torch.x;c.investigateTicks=210;s.torchLured=true;c.listenTicks=0;
    }
    if(c.listenTicks)c.listenTicks--;
    const heard=noise>0&&range<=noise;
    if(chimeHeard||heard){
      c.listenTicks=Math.max(c.listenTicks,chimeHeard?24:noise>=200?18:12);
      c.lastKnownX=chimeHeard?watch.chime.x:p.x;
    }
    if(chimeHeard||heard||seen)c.investigateTicks=0;
    if(seen)c.lastKnownX=p.x;
    c.sense=seen?'seen':c.listenTicks?'heard':c.investigateTicks?'torch':null;
    const before=c.alert;
    c.awareness=clamp(c.awareness+(seen?.07:c.listenTicks?.045:-.025),c.investigateTicks?.18:0,1);
    // Waking, losing sight, and going back on patrol have distinct thresholds.
    if(c.hurtTicks===18){c.awareness=1;c.sense='heard';if(c.lastKnownX===null)c.lastKnownX=c.x-c.face;}
    c.alert=c.awareness>=.82 || (before==='alert'&&c.awareness>.32)?'alert':
      c.awareness>=.12?'suspicious':'unaware';
    c.chasing=c.alert==='alert';
    if(c.chasing){
      s.watchSpotted=true;
      if(before!=='alert')cue(s,'enemy-wake',c.x,c.y,.90);
      if(c.lastKnownX!==null && Math.abs(c.lastKnownX-c.x)>1)c.face=Math.sign(c.lastKnownX-c.x);
    }
    if(c.hurtTicks){c.hurtTicks--;return;}
    if(c.investigateTicks>0){
      const goal=clamp(c.lastKnownX,1490,1655),gap=goal-c.x;
      if(gap)c.face=Math.sign(gap);
      c.x+=Math.sign(gap)*Math.min(Math.abs(gap),95/hz);
      return;
    }
    c.x=clamp(c.x+c.face*62/hz,1490,1655);
    if(!c.chasing && (c.x===1490 || c.x===1655)) c.face=c.x===1490?1:-1;
  }
  // The Godot toad's quadratic swoop, three hit points and short low glide. This
  // encounter adds a motionless wind-up and ends after the first attack.
  function enter(b,phase){
    b.phase=phase;b.ticks=0;b.fromX=b.x;b.fromY=b.y;
  }
  const lerp=(a,b,u)=>a+(b-a)*u;
  const ease=u=>u*u*(3-2*u);
  function advanceGargoyle(s){
    const b=s.toad,p=s.player;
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
        const u=b.ticks/roost.wakeTicks,t=ease(u), side=p.x>roost.x?-1:1;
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
        if(b.ticks===roost.recoverTicks){enter(b,'rise');b.face=roost.x>=b.x?1:-1;}
        break;
      }
      case 'rise':{
        const u=b.ticks/roost.riseTicks;
        b.x=lerp(b.fromX,roost.x,ease(u));b.y=lerp(b.fromY,roost.y,ease(u))-24*Math.sin(Math.PI*u);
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
    const c=s.candle,b=s.toad;
    s.shots=s.shots.filter(k=>{
      const spear=k.kind==='spear',tip=spear?tipLength:0,first=k.age++===0;
      const axis=k.up?'y':'x',dir=k.up?-1:k.face;
      const from=k[axis]+dir*(first?-27:tip);
      if(!first)k[axis]+=dir*(spear?16:11);
      const travel=(k[axis]+dir*tip-from)*dir,cross=k.up?k.x:k.y;
      let hit=null,best=Infinity,edge=0;
      function consider(kind,x1,y1,x2,y2,solid=false){
        if(cross<(k.up?x1:y1)||cross>(k.up?x2:y2))return;
        const lo=k.up?y1:x1,hi=k.up?y2:x2,side=dir>0?lo:hi;
        const near=(side-from)*dir,far=near+hi-lo;
        if(far<(solid?0:-6))return;
        const dist=Math.max(0,near);
        // Keep the original six-pixel tolerance for actors. Check stone across
        // the same reach so an enemy just beyond the next stone face is occluded.
        if(dist<=travel+6 && dist<best){hit=kind;best=dist;edge=side;}
      }
      for(const f of solids)consider('stone',f.x1,f.y,f.x2,bottomOf(f),true);
      const box=nearbyCrate(s,k.x,tipLength+27);
      if(box)consider('crate',box.x1,box.y,box.x2,box.bottom,true);
      if(c.hp>0)consider('candle',c.x-19,c.y-58,c.x+19,c.y);
      if(b.hp>0)consider('toad',b.x-22,b.y-17,b.x+22,b.y+17);
      function chime(kind,ch){
        consider(kind,ch.x-ch.halfWidth,ch.y-ch.halfHeight,ch.x+ch.halfWidth,ch.y+ch.halfHeight);
      }
      if(!s.bridgeTicks)chime('bridge',belfry.chime);
      chime('watch',watch.chime);
      // These small suspended fixtures are not switches or walls. A tip brushing
      // their centre line can tap them only once as it passes, and not through stone.
      function tap(id,x,y,rx,ry){
        if(Math.abs(cross-(k.up?x:y))>(k.up?rx:ry))return;
        const dist=((k.up?y:x)-from)*dir;
        if((dist>0||first&&dist===0) && dist<=Math.min(best,travel))
          kick(s,id,(k.up?(Math.abs(cross-x)>1?Math.sign(cross-x):k.face):dir)*(spear?.34:.24));
      }
      tap('lantern',level.checkpoint.x+3,level.checkpoint.y-39,7,12);
      tap('belfryBell',belfry.checkpoint.x+8,belfry.checkpoint.y-65,13,14);
      if(s.bridgeTicks){
        const open=s.bridgeTicks/belfry.openTicks;
        tap('bridgeChime',belfry.chime.x-6*open,belfry.chime.y-13*open,15,16);
      }
      if(hit==='watch'||hit==='bridge'){
        const atWatch=hit==='watch',ch=atWatch?watch.chime:belfry.chime;
        if(atWatch)s.watchChimeTick=s.ticks;else s.bridgeTicks=1;
        const side=k.up&&Math.abs(cross-ch.x)>1?Math.sign(cross-ch.x):k.face;
        kick(s,atWatch?'watchChime':'bridgeChime',side*(spear?.57:.47));
        cue(s,'bell-greeting',ch.x,ch.y,atWatch ? .8 : 1.08,atWatch ? 1.32 : .82);
        return false;
      }
      if(hit==='crate'&&best<=travel){
        const torque=k.up?-offCentre(cross,s.crate.x,crateHalf,k.face):dir;
        kick(s,'crate',torque*(spear?.105:.07));
        cue(s,'debris-stone',k.up?k.x:edge,k.up?edge:k.y,.45,.8);return false;
      }
      if(hit==='candle'){
        c.hp--; c.hurtTicks=c.hp?18:0; c.deadTicks=c.hp?0:35;
        cue(s,c.hp?'hit-censer':'break-scarab',c.x,k.up?c.y:k.y);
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
        if(s.stoneImpacts.length===4)s.stoneImpacts.shift();
        s.stoneImpacts.push({born:s.ticks,end:s.ticks+18,x:k.up?k.x:edge,y:k.up?edge:k.y,
          nx:k.up?0:-dir,ny:k.up?1:0});
        // Only a horizontal shaft makes a foothold. A ceiling impact spends the shot.
        if(spear&&!k.up){
          const butt=edge-k.face*(shaftLength-tipDepth);
          const shaft={x1:Math.min(butt,edge),x2:Math.max(butt,edge),y:k.y-1.5,
            face:k.face,oneWay:true,life:stuckTicks};
          s.stuck.push(shaft);kick(s,shaft,.083);
        }
        cue(s,spear?'hit-censer':'debris-stone',k.up?k.x:edge,k.up?edge:k.y,spear ? .75 : .8,spear ? 1.19 : 1.07);
        return false;
      }
      return k.age<(spear?49:24) && k.x>=0 && k.x<=level.width && k.y>=-tipLength;
    });
  }
  function step(s,input={}) {
    s.events.length=0;
    if(s.finished) return s;
    s.ticks++;
    while(s.stoneImpacts.length && s.stoneImpacts[0].end<=s.ticks)s.stoneImpacts.shift();
    // Embedded spears free their flight slot immediately. As in the first level, each
    // remains a one-way surface for 120 simulation ticks; pausing never consumes one.
    if(s.stuck.length) s.stuck=s.stuck.filter(f=>--f.life>0);
    if(s.bridgeTicks && s.bridgeTicks<belfry.openTicks && ++s.bridgeTicks===belfry.openTicks)
      cue(s,'hit-censer',belfry.bridge.x2,belfry.bridge.y,.83,.72);
    if(s.player.grounded){s.lastGrounded.x=s.player.x;s.lastGrounded.y=s.player.y;}
    move(s,input);updateTorch(s,input);
    s.exposure=lightAt(s,s.player.x,s.player.y-s.player.bodyHeight/2);
    s.previous.torch=!!input.torch;
    s.previous.jump=!!input.jump; s.previous.drop=!!input.drop; s.previous.throw=!!input.throw; s.previous.swap=!!input.swap;
    patrol(s); const diving=advanceGargoyle(s); missiles(s);
    const p=s.player,c=s.candle,b=s.toad;
    if(p.y>630) {respawn(s,'void-fall',input);return s;}
    if(c.hp>0 && Math.abs(c.x-p.x)<24 && p.y>c.y-54 && p.y-p.bodyHeight<c.y-3) {
      cue(s,'hit-censer',p.x,p.y,.85,.82);respawn(s,'candle-contact',input,c);return s;
    }
    if(diving && b.hp>0 && !b.hurtTicks && Math.abs(p.x-b.x)<level.bodyHalfWidth+20 &&
      p.y>b.y-15 && p.y-p.bodyHeight<b.y+15){
      cue(s,'hit-censer',p.x,b.y,.95,.72);respawn(s,'gargoyle-dive',input,b);return s;
    }
    if(!s.checkpoint && p.grounded && p.y===level.checkpoint.y && p.x>=level.checkpoint.x && inside(p.x,level.platforms[1])) {
      kick(s,'lantern',p.face*.52);
      s.checkpoint=1;s.checkpointTick=s.ticks;cue(s,'lantern-lift',level.checkpoint.x,p.y,1.05,1.1);
    }
    if(!s.nicheFound && p.grounded && p.y===level.niche.y && Math.abs(p.x-level.niche.relicX)<=16) {
      s.nicheFound=true; cue(s,'bell-greeting',level.niche.relicX,level.niche.y-20,.72,1.45);
    }
    if(!s.practiceToad && s.checkpoint<2 && p.grounded && p.x>=belfry.checkpoint.x){
      kick(s,'belfryBell',p.face*.47);
      s.checkpoint=2;s.checkpointTick=s.ticks;cue(s,'lantern-lift',belfry.checkpoint.x,belfry.checkpoint.y,1.08,.92);
    }
    if(!s.tokenFound && p.grounded && p.y===belfry.token.y && Math.abs(p.x-belfry.token.x)<=18){
      s.tokenFound=true;cue(s,'bell-greeting',belfry.token.x,belfry.token.y-22,.85,1.52);
    }
    if(!s.loftReached && p.grounded && p.y===loadingBay.loft.y && inside(p.x,loadingBay.loft)){
      s.loftReached=true;cue(s,'bell-greeting',p.x,p.y,.74,1.42);
    }
    const finish=(s.practiceWatch||s.practiceTorch)?watch.exit:s.practiceToad?belfry.checkpoint:level.finish;
    if(p.grounded && p.x>=finish.x) {
      p.vx=0;s.finished=true;
      cue(s,'bell-greeting',finish.x,finish.y);
    }
    return s;
  }

  // A low-discrepancy ordering keeps the first few rats spread along the rear arcade.
  // Lowering density removes individuals without rearranging the rest.
  function critters(seconds,density) {
    const count=Math.round(24*clamp(Number.isFinite(density)?density:0,0,1));
    const time=Number.isFinite(seconds)?seconds:0, rats=[];
    for(let i=0;i<count;i++) {
      const spacing=(.133+i*.61803398875)%1, a=i*2.7+time*(.34+.055*(i%4));
      const drift=Math.sin(a)*(22+5*(i%5));
      const rat={x:58+spacing*(toadSpan.x2-116)+drift,y:level.rearFloorY+3*Math.sin(i*7.51),
        face:Math.cos(a)>=0?1:-1,phase:a*11,scale:.78+.08*(i%5)};
      rats.push(rat);
      // The western rats keep their positions. The same density supplies the new eastern arcade.
      const eastWidth=level.width-toadSpan.x2;
      if(i<Math.round(count*eastWidth/toadSpan.x2))
        rats.push({...rat,x:toadSpan.x2+58+((spacing+.37)%1)*(eastWidth-116)+drift});
    }
    return rats;
  }
  const cameraX = s => clamp(s.player.x-380,0,(s.practiceToad?toadSpan.x2:level.width)-1280);
  globalThis.VesperPlay=Object.freeze({create,step,critters,level,cameraX,bridgeSurface,crateSurface,torchLight,lightAt,clearSight,opaqueStone,fixtureAngle,hz});
})();
