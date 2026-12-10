// Fixed 60 Hz simulation. All coordinates refer to world pixels, with y increasing downwards.
// The rear gallery is scenery. Only near masonry, shelves and embedded shafts support the courier.
(() => {
  'use strict';
  const span = (x1, x2, y) => Object.freeze({x1, x2, y});
  const shelf = (x1,x2,y) => Object.freeze({x1,x2,y,oneWay:true});
  const point = (x,y) => Object.freeze({x,y});
  const castingStep=shelf(803,838,344);
  const toadSpan=span(1793,2690,389);
  const perch=shelf(2168,2232,284);
  const roost=Object.freeze({x:(perch.x1+perch.x2)/2,y:perch.y-18,triggerX:1840,practiceX:1814,
    wakeTicks:24,windupTicks:54,diveTicks:54,recoverTicks:24,riseTicks:32});
  const practiceStart=point(roost.practiceX,toadSpan.y);
  const belfry=Object.freeze({
    checkpoint:point(2640,toadSpan.y),
    chime:Object.freeze({x:3130,y:343,halfWidth:15,halfHeight:19}),
    bridge:shelf(3060,3450,389),openTicks:48,
    gallery:Object.freeze([shelf(3550,3650,314),shelf(3730,3840,245),shelf(3920,4050,208)]),
    token:point(3980,208)
  });
  const lastBank=span(4340,4860,389);
  const level = Object.freeze({
    width:lastBank.x2, capDepth:26, bodyHeight:69, bodyHalfWidth:10, rearFloorY:304, start:point(132,409),
    platforms:Object.freeze([span(0,520,409),span(614,1040,379),span(1140,1700,409),toadSpan,
      span(toadSpan.x2,belfry.bridge.x1,389),span(belfry.bridge.x2,3835,389),span(3935,4220,366),lastBank]),
    shelves:Object.freeze([shelf(235,399,341),castingStep,perch,...belfry.gallery]),
    castingStep, niche:Object.freeze({x1:867,x2:943,y:224,bottom:302,relicX:905}),
    checkpoint:point(795,379),finish:point(4790,lastBank.y),toad:roost,toadSpan,belfry
  });
  // Rendering and collision read the same deck edge. There is no support beyond its leading board.
  const decks=Array.from({length:belfry.openTicks+1},(_,i)=>i?shelf(belfry.bridge.x1,
    belfry.bridge.x1+(belfry.bridge.x2-belfry.bridge.x1)*i/belfry.openTicks,belfry.bridge.y):null);
  const bridgeSurface=s=>decks[s.bridgeTicks];
  const solids = [...level.platforms,level.niche];
  const bottomOf = f => f.bottom ?? f.y+level.capDepth;
  const surfaces = [...level.shelves,...solids];
  const walkable=decks.map(deck=>deck?[...surfaces,deck]:surfaces);
  // The study draws a 74 px spear centred on the grip. Bury its tip four pixels into stone.
  const tipLength=47, shaftLength=74, tipDepth=4, stuckTicks=120;
  const clamp = (n,low,high) => Math.min(high,Math.max(low,n));
  const inside = (x, surface) => x >= surface.x1 && x <= surface.x2;
  const overCap = (x, f) => x+level.bodyHalfWidth>f.x1 && x-level.bodyHalfWidth<f.x2;
  const hz = 60;
  // Godot HeroTuning's 0.38 s ascent, short apex hang, 0.45 release cut and 0.1 s
  // grace windows. Scale the height to this courier and its 1280 × 560 stage.
  const walk = 330/hz, height = 118, ascent = .38*hz;
  const gravity = 2*height/(ascent*ascent), impulse = -2*height/ascent, grace = 6;
  function runner(at) {
    return {x:at.x,y:at.y,vx:0,vy:0,face:1,grounded:true,distance:0,throwTicks:0,
      returnTicks:0,coyote:grace,buffer:0,dropFromY:null,heldAscent:false,blockedFace:0};
  }
  function guard() {
    return {x:1570,y:level.platforms[2].y,face:-1,hp:2,hurtTicks:0,deadTicks:0,chasing:false};
  }
  function gargoyle(spent=false){
    return {phase:spent?'spent':'statue',ticks:0,hp:3,x:roost.x,y:roost.y,face:-1,hurtTicks:0,
      fromX:roost.x,fromY:roost.y,targetX:null,targetY:null};
  }
  function create({practiceToad=false,practiceBelfry=false}={}) {
    practiceBelfry=practiceBelfry&&!practiceToad;
    const at=practiceToad?practiceStart:practiceBelfry?belfry.checkpoint:level.start;
    return {player:runner(at),practiceToad,practiceBelfry,candle:guard(),toad:gargoyle(practiceBelfry),
      shots:[],stuck:[],weapon:'knife',nicheFound:false,tokenFound:false,bridgeTicks:0,
      ticks:0,checkpoint:practiceBelfry?2:0,retries:0,
      finished:false,events:[],previous:{jump:false,throw:false,down:false,swap:false},cooldown:0};
  }
  const cue = (s,id,x,y,velocity=1,rate=1) => s.events.push({id,x,y,velocity,rate});

  function respawn(s) {
    const at = s.practiceToad ? practiceStart : s.checkpoint===2 ? belfry.checkpoint : s.checkpoint ? level.checkpoint : level.start;
    s.retries++;
    s.player = runner(at);
    s.player.returnTicks = 26;
    s.candle = guard(); s.toad = gargoyle(s.checkpoint===2);
    s.shots = []; s.stuck = [];
    s.cooldown = 0;
    cue(s,'lantern-lift',at.x,at.y,.70,.84);
  }

  function move(s,input) {
    const p=s.player, supported=p.grounded, oldY=p.y, oldX=p.x;
    if(input.swap && !s.previous.swap) {
      s.weapon=s.weapon==='knife'?'spear':'knife';
      cue(s,'lantern-lift',p.x,p.y-40,.48,1.20);
    }
    const dx=Number(!!input.right)-Number(!!input.left);
    p.vx=dx*walk;
    if(dx) p.face=dx;
    if(p.throwTicks) p.throwTicks--;
    if(p.returnTicks) p.returnTicks--;
    if(s.cooldown) s.cooldown--;
    if(input.jump && !s.previous.jump) p.buffer=grace;
    else if(p.buffer>0) p.buffer--;
    // Repeated throws can share a height. Drop through all the shafts underfoot together.
    // The broad drawbridge carries the courier even when a gamepad direction drifts down.
    const drop=input.down && !s.previous.down && supported &&
      (level.shelves.find(f=>inside(p.x,f) && p.y===f.y) || s.stuck.find(f=>inside(p.x,f) && p.y===f.y));
    if(drop) {
      p.dropFromY=drop.y; p.grounded=false; p.coyote=0; p.buffer=0;
      cue(s,'step-stone',p.x,p.y,.48,.93);
    }
    const jump=p.buffer>0 && p.coyote>0;
    if(jump) {
      p.buffer=0; p.coyote=0; p.grounded=false; p.vy=impulse; p.heldAscent=!!input.jump;
      cue(s,'step-stone',p.x,p.y,.78,1.15);
    }
    if(!input.jump && p.heldAscent) {
      if(p.vy<0) p.vy*=.45;
      p.heldAscent=false;
    }
    const halfGravity=p.heldAscent && Math.abs(p.vy)<gravity*.06*hz/2;
    p.vy=Math.min(p.vy+gravity*(halfGravity ? .5 : 1), 1400/hz);
    const half=level.bodyHalfWidth, head=oldY-level.bodyHeight;
    p.x=clamp(p.x+p.vx,half,(s.practiceToad?toadSpan.x2:level.width)-half);
    // Resolve the leading shoulder against exposed stone before moving vertically.
    // The thin hanging shelf only catches a falling boot.
    let blocked=0;
    for(const f of solids) {
      if(oldY<=f.y || head>=bottomOf(f)) continue;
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
        const bottom=bottomOf(f);
        if(overCap(p.x,f) && head>=bottom && p.y-level.bodyHeight<bottom) {
          p.y=bottom+level.bodyHeight; p.vy=0; p.heldAscent=false;
          cue(s,'debris-stone',p.x,bottom,.70,.91);break;
        }
      }
    }
    if(p.vy>=0) {
      // If a downward step crosses more than one surface, the highest one wins.
      let landing=null;
      const fixed=walkable[s.bridgeTicks],available=s.stuck.length?fixed.concat(s.stuck):fixed;
      for(const f of available) {
        if(f.oneWay ? f.y===p.dropFromY || !inside(p.x,f) : !overCap(p.x,f)) continue;
        if(oldY<=f.y && p.y>=f.y && (!landing||f.y<landing.y)) landing=f;
      }
      if(landing) {
        p.y=landing.y; p.grounded=true; p.heldAscent=false; p.vy=0; p.coyote=grace;
        if(!supported) cue(s,'step-stone',p.x,p.y,1.14,.86);
      }
    }
    if(p.dropFromY!==null && p.y>p.dropFromY) p.dropFromY=null;
    if(!p.grounded && !supported && p.coyote>0) p.coyote--;
    if(p.grounded && supported) {
      const previous=p.distance;
      p.distance+=Math.abs(p.x-oldX);
      if(Math.floor(previous/40)!==Math.floor(p.distance/40))
        cue(s,'step-stone',p.x,p.y,.70,Math.floor(p.distance/40)%2?1.04:.95);
    }
    if(input.throw && !s.previous.throw && !s.cooldown && s.shots.length<2) {
      const shot={kind:s.weapon,x:p.x+p.face*27,y:p.y-46,face:p.face,age:0};
      p.throwTicks=12; s.cooldown=s.weapon==='spear'?12:8; s.shots.push(shot);
      cue(s,'throw-'+s.weapon,shot.x,shot.y);
    }
  }

  function patrol(s) {
    const c=s.candle, p=s.player;
    if(c.hp===0) {if(c.deadTicks) c.deadTicks--;return;}
    if(c.hurtTicks) {c.hurtTicks--;return;}
    const chasing = Math.abs(p.x-c.x)<240 && Math.abs(p.y-c.y)<40;
    if(chasing) {
      if(!c.chasing) cue(s,'enemy-wake',c.x,c.y,.90);
      if(Math.abs(p.x-c.x)>1) c.face=Math.sign(p.x-c.x);
    }
    c.chasing=chasing;
    c.x=clamp(c.x+c.face*62/hz,1490,1655);
    if(!chasing && (c.x===1490 || c.x===1655)) c.face=c.x===1490?1:-1;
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
        b.y=lerp(b.fromY,p.y-level.bodyHeight/2-140,t)-18*Math.sin(Math.PI*u);
        b.face=b.x>p.x?-1:1;
        if(b.ticks===roost.wakeTicks){
          b.targetX=p.x;b.targetY=p.y-level.bodyHeight/2;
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

  // First distance along the shot to a target; compare with the stone face too.
  function targetDistance(from,to,face,shotY,x,top,bottom,halfWidth){
    if(shotY<top || shotY>bottom)return Infinity;
    const near=(x-from)*face-halfWidth;
    return near<=(to-from)*face+6 && near+2*halfWidth>=-6 ? Math.max(0,near) : Infinity;
  }
  function missiles(s) {
    const c=s.candle,b=s.toad;
    s.shots=s.shots.filter(k=>{
      const spear=k.kind==='spear', first=k.age++===0;
      // Sweep from the courier on the release tick too. The tip may already touch a nearby wall.
      const tip=spear?tipLength:0;
      const from=first?s.player.x:k.x+k.face*tip;
      if(!first) k.x+=k.face*(spear?16:11);
      const to=k.x+k.face*tip;
      let nearest=null;
      for(const f of solids) {
        const edge=k.face>0?f.x1:f.x2;
        if((edge-from)*k.face>=0 && (to-edge)*k.face>=0 && k.y>=f.y && k.y<=bottomOf(f) &&
          (nearest===null || (edge-nearest)*k.face<0)) nearest=edge;
      }
      const stoneAt=nearest===null?Infinity:Math.abs(nearest-from);
      const candleAt=c.hp>0?targetDistance(from,to,k.face,k.y,c.x,c.y-58,c.y,19):Infinity;
      const toadAt=b.hp>0?targetDistance(from,to,k.face,k.y,b.x,b.y-17,b.y+17,22):Infinity;
      const chime=belfry.chime;
      const chimeAt=!s.bridgeTicks?targetDistance(from,to,k.face,k.y,chime.x,
        chime.y-chime.halfHeight,chime.y+chime.halfHeight,chime.halfWidth):Infinity;
      if(chimeAt<Math.min(stoneAt,candleAt,toadAt)){
        s.bridgeTicks=1;
        cue(s,'bell-greeting',chime.x,chime.y,1.08,.82);
        return false;
      }
      if(candleAt<=toadAt && candleAt<stoneAt){
        c.hp--; c.hurtTicks=c.hp?18:0; c.deadTicks=c.hp?0:35;
        cue(s,c.hp?'hit-censer':'break-scarab',c.x,k.y);
        return false;
      }
      if(toadAt<stoneAt){
        b.hp--;b.hurtTicks=b.hp?15:0;
        if(!b.hp)enter(b,'dead');
        else if(b.phase==='dive')enter(b,'recover');
        cue(s,b.hp?'hit-censer':'break-scarab',b.x,k.y,.94,b.hp ? .76 : .85);
        return false;
      }
      if(nearest!==null) {
        if(spear) {
          const butt=nearest-k.face*(shaftLength-tipDepth);
          s.stuck.push({x1:Math.min(butt,nearest),x2:Math.max(butt,nearest),y:k.y-1.5,
            face:k.face,oneWay:true,life:stuckTicks});
          cue(s,'hit-censer',nearest,k.y,.75,1.19);
        } else cue(s,'debris-stone',nearest,k.y,.8,1.07);
        return false;
      }
      return k.age<(spear?49:24) && k.x>=0 && k.x<=level.width;
    });
  }
  function step(s,input={}) {
    s.events.length=0;
    if(s.finished) return s;
    s.ticks++;
    // Embedded spears free their flight slot immediately. As in the first level, each
    // remains a one-way surface for 120 simulation ticks; pausing never consumes one.
    if(s.stuck.length) s.stuck=s.stuck.filter(f=>--f.life>0);
    if(s.bridgeTicks && s.bridgeTicks<belfry.openTicks && ++s.bridgeTicks===belfry.openTicks)
      cue(s,'hit-censer',belfry.bridge.x2,belfry.bridge.y,.83,.72);
    move(s,input);
    s.previous.jump=!!input.jump; s.previous.down=!!input.down; s.previous.throw=!!input.throw; s.previous.swap=!!input.swap;
    patrol(s); const diving=advanceGargoyle(s); missiles(s);
    const p=s.player,c=s.candle,b=s.toad;
    if(p.y>630) {respawn(s);return s;}
    if(c.hp>0 && Math.abs(c.x-p.x)<24 && p.y>c.y-54 && p.y-level.bodyHeight<c.y-3) {
      cue(s,'hit-censer',p.x,p.y,.85,.82);respawn(s);return s;
    }
    if(diving && b.hp>0 && !b.hurtTicks && Math.abs(p.x-b.x)<level.bodyHalfWidth+20 &&
      p.y>b.y-15 && p.y-level.bodyHeight<b.y+15){
      cue(s,'hit-censer',p.x,b.y,.95,.72);respawn(s);return s;
    }
    if(!s.checkpoint && p.grounded && p.y===level.checkpoint.y && p.x>=level.checkpoint.x && inside(p.x,level.platforms[1])) {
      s.checkpoint=1;cue(s,'lantern-lift',level.checkpoint.x,p.y,1.05,1.1);
    }
    if(!s.nicheFound && p.grounded && p.y===level.niche.y && Math.abs(p.x-level.niche.relicX)<=16) {
      s.nicheFound=true; cue(s,'bell-greeting',level.niche.relicX,level.niche.y-20,.72,1.45);
    }
    if(!s.practiceToad && s.checkpoint<2 && p.grounded && p.x>=belfry.checkpoint.x){
      s.checkpoint=2;cue(s,'lantern-lift',belfry.checkpoint.x,belfry.checkpoint.y,1.08,.92);
    }
    if(!s.tokenFound && p.grounded && p.y===belfry.token.y && Math.abs(p.x-belfry.token.x)<=18){
      s.tokenFound=true;cue(s,'bell-greeting',belfry.token.x,belfry.token.y-22,.85,1.52);
    }
    const finish=s.practiceToad?belfry.checkpoint:level.finish;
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
  globalThis.VesperPlay=Object.freeze({create,step,critters,level,cameraX,bridgeSurface,hz});
})();
