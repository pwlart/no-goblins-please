// Fixed 60 Hz simulation. All coordinates refer to world pixels, with y increasing downwards.
// Only the geometry in platforms/shelves is tested for foot contact. The rear walk is scenery.
(() => {
  'use strict';
  const span = (x1, x2, y) => Object.freeze({x1, x2, y});
  const level = Object.freeze({
    width:2220, capDepth:26, bodyHeight:69, bodyHalfWidth:10, rearFloorY:304, start:Object.freeze({x:132,y:409}),
    platforms:Object.freeze([span(0,520,409), span(614,1040,379),
      span(1140,1700,409), span(1793,2220,389)]),
    shelves:Object.freeze([Object.freeze({x1:235,x2:399,y:341,oneWay:true})]),
    checkpoint:Object.freeze({x:795,y:379}), finish:Object.freeze({x:2120,y:389})
  });
  const surfaces = [...level.shelves,...level.platforms];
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
      returnTicks:0,coyote:grace,buffer:0,ignoreShelf:null,heldAscent:false,blockedFace:0};
  }
  function guard() {
    return {x:1570,y:level.platforms[2].y,face:-1,hp:2,hurtTicks:0,deadTicks:0,chasing:false};
  }
  function create() {
    return {player:runner(level.start),candle:guard(),shots:[],ticks:0,checkpoint:0,retries:0,
      finished:false,events:[],previous:{jump:false,throw:false,down:false},cooldown:0};
  }
  const cue = (s,id,x,y,velocity=1,rate=1) => s.events.push({id,x,y,velocity,rate});

  function respawn(s) {
    const at = s.checkpoint ? level.checkpoint : level.start;
    s.retries++;
    s.player = runner(at);
    s.player.returnTicks = 26;
    s.candle = guard();
    s.shots = [];
    s.cooldown = 0;
    cue(s,'lantern-lift',at.x,at.y,.70,.84);
  }

  function move(s,input) {
    const p=s.player, supported=p.grounded, oldY=p.y, oldX=p.x;
    const dx=Number(!!input.right)-Number(!!input.left);
    p.vx=dx*walk;
    if(dx) p.face=dx;
    if(p.throwTicks) p.throwTicks--;
    if(p.returnTicks) p.returnTicks--;
    if(s.cooldown) s.cooldown--;
    if(input.jump && !s.previous.jump) p.buffer=grace;
    else if(p.buffer>0) p.buffer--;
    // Ignore precisely the shelf being dropped from until the feet have passed below it.
    const drop=input.down && !s.previous.down && supported &&
      level.shelves.find(f=>inside(p.x,f) && p.y===f.y);
    if(drop) {
      p.ignoreShelf=drop; p.grounded=false; p.coyote=0; p.buffer=0;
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
    p.x=clamp(p.x+p.vx,half,level.width-half);
    // Resolve the leading shoulder against exposed stone before moving vertically.
    // The thin hanging shelf only catches a falling boot.
    let blocked=0;
    for(const f of level.platforms) {
      if(oldY<=f.y || head>=f.y+level.capDepth) continue;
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
      for(const f of level.platforms) {
        const bottom=f.y+level.capDepth;
        if(overCap(p.x,f) && head>=bottom && p.y-level.bodyHeight<bottom) {
          p.y=bottom+level.bodyHeight; p.vy=0; p.heldAscent=false;
          cue(s,'debris-stone',p.x,bottom,.70,.91);break;
        }
      }
    }
    if(p.vy>=0) {
      // If a downward step crosses more than one surface, the highest one wins.
      let landing=null;
      for(const f of surfaces) {
        if(f!==p.ignoreShelf && (f.oneWay?inside(p.x,f):overCap(p.x,f)) && oldY<=f.y && p.y>=f.y && (!landing||f.y<landing.y)) landing=f;
      }
      if(landing) {
        p.y=landing.y; p.grounded=true; p.heldAscent=false; p.vy=0; p.coyote=grace;
        if(!supported) cue(s,'step-stone',p.x,p.y,1.14,.86);
      }
    }
    if(p.ignoreShelf && p.y>p.ignoreShelf.y) p.ignoreShelf=null;
    if(!p.grounded && !supported && p.coyote>0) p.coyote--;
    if(p.grounded && supported) {
      const previous=p.distance;
      p.distance+=Math.abs(p.x-oldX);
      if(Math.floor(previous/40)!==Math.floor(p.distance/40))
        cue(s,'step-stone',p.x,p.y,.70,Math.floor(p.distance/40)%2?1.04:.95);
    }
    if(input.throw && !s.previous.throw && !s.cooldown && s.shots.length<2) {
      const shot={x:p.x+p.face*27,y:p.y-46,face:p.face,age:0};
      p.throwTicks=12; s.cooldown=8; s.shots.push(shot);
      cue(s,'throw-knife',shot.x,shot.y);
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
  function missiles(s) {
    const c=s.candle;
    s.shots=s.shots.filter(k=>{
      // First visible frame coincides with the wrist and the release sound.
      if(k.age++===0) return true;
      const previous=k.x;
      k.x+=k.face*11;
      if(c.hp>0 && Math.max(k.x,previous)+6>=c.x-19 && Math.min(k.x,previous)-6<=c.x+19 &&
        k.y>=c.y-58 && k.y<=c.y) {
        c.hp--; c.hurtTicks=c.hp?18:0; c.deadTicks=c.hp?0:35;
        cue(s,c.hp?'hit-censer':'break-scarab',c.x,k.y);
        return false;
      }
      // A low-flying knife chips the exposed front of a bridge cap.
      for(const f of level.platforms) {
        const edge=k.face>0?f.x1:f.x2;
        if((previous-edge)*k.face<0 && (k.x-edge)*k.face>=0 && k.y>=f.y && k.y<=f.y+level.capDepth) {
          cue(s,'debris-stone',edge,k.y,.8,1.07);return false;
        }
      }
      return k.age<24 && k.x>=0 && k.x<=level.width;
    });
  }
  function step(s,input={}) {
    s.events.length=0;
    if(s.finished) return s;
    s.ticks++;
    move(s,input);
    s.previous.jump=!!input.jump; s.previous.down=!!input.down; s.previous.throw=!!input.throw;
    patrol(s); missiles(s);
    const p=s.player,c=s.candle;
    if(p.y>630) {respawn(s);return s;}
    if(c.hp>0 && Math.abs(c.x-p.x)<24 && p.y>c.y-54 && p.y-level.bodyHeight<c.y-3) {
      cue(s,'hit-censer',p.x,p.y,.85,.82);respawn(s);return s;
    }
    if(!s.checkpoint && p.grounded && p.y===level.checkpoint.y && p.x>=level.checkpoint.x && inside(p.x,level.platforms[1])) {
      s.checkpoint=1;cue(s,'lantern-lift',level.checkpoint.x,p.y,1.05,1.1);
    }
    if(p.grounded && p.x>=level.finish.x) {
      p.vx=0; s.finished=true;
      cue(s,'bell-greeting',level.finish.x,level.finish.y);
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
      rats.push({x:58+spacing*(level.width-116)+Math.sin(a)*(22+5*(i%5)),
        y:level.rearFloorY+3*Math.sin(i*7.51),face:Math.cos(a)>=0?1:-1,
        phase:a*11,scale:.78+.08*(i%5)});
    }
    return rats;
  }
  const cameraX = s => clamp(s.player.x-380,0,level.width-1280);
  globalThis.VesperPlay=Object.freeze({create,step,critters,level,cameraX,hz});
})();
