// Fixed-tick torch playtest. The courier uses ordinary input to throw, wait and move.
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../../demos/vesper-lines/play-input.js');
require('../../demos/vesper-lines/play.js');
const game=globalThis.VesperPlay;
const step=(s,input={})=>game.step(s,input);
function wait(s,n,input={}){for(let i=0;i<n;++i)step(s,input);}
function until(s,predicate,input={},limit=600){
  for(let i=0;i<limit&&!predicate(s);i++)step(s,input);
  assert.ok(predicate(s),'timed out at '+JSON.stringify({tick:s.ticks,torch:s.torch,player:s.player.x,retries:s.retries}));
}
function launch(s,input={}){step(s,{...input,torch:true});assert.ok(s.torch,'the dedicated action releases a torch');}

test('a brief F press survives between ticks without throwing or swapping weapons',()=>{
  const keys=VesperInput.create();
  keys.press('KeyF');keys.release('KeyF');
  const first=keys.sample();assert.ok(first.torch);assert.ok(!first.throw&&!first.swap);
  assert.ok(!keys.sample().torch);
  keys.press('KeyF');keys.clear();assert.ok(!keys.sample().torch);
});

test('the burning throw follows a reproducible arc while the courier can still use the spear',()=>{
  function arc(){
    const s=game.create(),path=[];
    step(s,{swap:true});launch(s);assert.equal(s.weapon,'spear');
    for(let i=0;i<13;i++){
      const t=s.torch;path.push([t.x,t.y]);
      step(s,{throw:i===0});
      if(!i){assert.equal(s.shots[0]?.kind,'spear');assert.equal(s.weapon,'spear');}
    }
    assert.ok(path[1][0]>path[0][0]&&path[1][1]<path[0][1],'rises forwards on release');
    assert.ok(path.at(-1)[1]-path.at(-2)[1]>path[1][1]-path[0][1],'gravity takes speed out of the ascent');
    return path;
  }
  assert.deepEqual(arc(),arc(),'same inputs reproduce the same flight');
});

function settle(s){
  until(s,s=>s.torch?.phase==='burn',{},165);
  return s.torch;
}
test('from solid ground and from the timber loft, a throw lands once and stays on its actual support',()=>{
  for(const practiceTorch of [false,true]){
    const s=game.create({practiceTorch}),surface=practiceTorch?game.level.watch.gallery:game.level.platforms[0];
    const x0=s.player.x;launch(s);
    assert.equal(s.torch.phase,'flight');
    const t=settle(s);
    assert.ok(t.x>surface.x1&&t.x<surface.x2&&t.x>x0);
    assert.ok(t.y<=surface.y&&surface.y-t.y<20,'the stem comes to rest above the top face');
    assert.equal(t.landedTick,s.ticks);assert.equal(t.vx,0);assert.equal(t.vy,0);
    assert.ok(s.events.some(e=>e.id==='debris-stone'),'one touchdown sound');
    const pos=[t.x,t.y];
    for(let i=0;i<18;i++){
      step(s);assert.deepEqual([s.torch.x,s.torch.y],pos);
      assert.equal(s.torch.landedTick,t.landedTick);assert.ok(!s.events.some(e=>e.id==='debris-stone'));
    }
    assert.equal(s.retries,0);
  }
});

test('one torch burns for six seconds on the paving, fades and waits for a new press',()=>{
  const s=game.create();assert.equal(game.torchLight(s),null);
  launch(s);
  until(s,s=>s.torch.phase==='burn',{torch:true},180);
  const t=s.torch,born=t.landedTick,peak=game.torchLight(s).power;
  assert.equal(t.remaining,360);assert.ok(peak>0);
  step(s);step(s,{torch:true});assert.equal(s.torch.landedTick,born,'pressing F while lit cannot replace or refill the torch');
  until(s,s=>s.torch.remaining===15,{torch:true});
  const mid=game.torchLight(s).power;assert.ok(mid>0&&mid<peak);
  wait(s,14,{torch:true});assert.ok(game.torchLight(s).power<mid&&game.torchLight(s).power>0);
  step(s,{torch:true});assert.equal(s.ticks,born+360);
  assert.equal(s.torch,null);assert.equal(game.torchLight(s),null);assert.equal(game.lightAt(s,t.x,t.y),0);
  wait(s,5,{torch:true});assert.equal(s.torch,null,'holding F through burnout does not throw again');
  step(s);launch(s);assert.equal(s.torch.phase,'flight');assert.equal(s.weapon,'knife');
});

test('nearby receivers brighten on release and the point light dims to zero at its radius',()=>{
  const s=game.create();launch(s);
  const a=game.torchLight(s),central=game.lightAt(s,a.x,a.y);
  assert.ok(a.power>0&&central>0&&central<=1);
  const half=game.lightAt(s,a.x+a.radius/2,a.y),edge=game.lightAt(s,a.x+a.radius,a.y);
  assert.ok(half>0&&half<central);assert.ok(Math.abs(edge)<1e-12);
  assert.equal(game.lightAt(s,a.x+a.radius*1.1,a.y),0);
  wait(s,5);const b=game.torchLight(s);
  assert.ok(b.x>a.x&&b.y<a.y,'light follows the airborne flame');
});

test('a solid slab blocks light and sight, while open timber admits the ray',()=>{
  const s=game.create({practiceTorch:true});launch(s);settle(s);
  const l=game.torchLight(s),gallery=game.level.watch.gallery;
  assert.ok(l.x>gallery.x1&&l.x<gallery.x2);
  assert.ok(game.clearSight(l.x,l.y,l.x,gallery.y+10));
  assert.ok(game.lightAt(s,l.x,gallery.y+10)>0,'light passes between the slats');
  const slab=game.level.platforms[2],below=slab.y+game.level.capDepth+2;
  assert.ok(below-l.y<l.radius,'the lower probe is inside the light radius');
  assert.equal(game.clearSight(l.x,l.y,l.x,below),false);
  assert.equal(game.lightAt(s,l.x,below),0,'the slab casts a shadow');
  const n=game.level.niche;
  assert.equal(game.clearSight(n.relicX,n.y-1,n.relicX,n.bottom+1),false);
  assert.ok(game.clearSight(n.x1-2,n.y-1,n.x1-2,n.bottom+1),'an unobstructed ray alongside the niche stays clear');
});

test('the landed torch draws the candle to the sound, without revealing a stationary courier in the gallery',()=>{
  const s=game.create({practiceTorch:true}),p=s.player;
  assert.equal(p.x,game.level.watch.start.x);
  launch(s);const t=settle(s);
  until(s,()=>s.candle.sense==='torch'&&s.candle.investigateTicks>0,{},6);
  assert.equal(s.candle.lastKnownX,t.x);
  assert.notEqual(s.candle.lastKnownX,p.x);
  assert.equal(s.watchSpotted,false);assert.equal(s.candle.hp,2);
  const initial=Math.abs(s.candle.x-t.x);wait(s,20);
  assert.ok(Math.abs(s.candle.x-t.x)<initial,'the guard walks towards the impact');
  assert.equal(p.x,game.level.watch.start.x);assert.equal(s.watchSpotted,false);
});

test('a lob under the pilgrim niche strikes the underside of stone',()=>{
  const s=game.create(),n=game.level.niche;
  until(s,s=>s.player.x>=game.level.platforms[0].x2-55,{right:true});
  until(s,s=>s.player.x>=n.relicX-36,{right:true,jump:true});
  until(s,s=>s.player.grounded);
  assert.ok(s.player.y>n.bottom&&s.retries===0);
  launch(s);
  let turned=false;
  for(let i=0;i<24;i++){
    const before=s.torch.vy;step(s);const t=s.torch;
    if(t.x>n.x1&&t.x<n.x2){
      assert.ok(t.y>=n.bottom-1,'the stem cannot pass through an overhead solid');
      if(before<0&&t.vy>=0&&Math.abs(t.y-n.bottom)<16)turned=true;
    }
  }
  assert.ok(turned,'the overhead niche stopped the climb before the open-air apex');
});

test('a throw into the unbridged Belfry opening goes dark in the void',()=>{
  const s=game.create({practiceBelfry:true}),bank=game.level.belfry.bridge;
  until(s,s=>s.player.x>=bank.x1-185,{right:true});
  launch(s);
  let crossedLip=false;
  for(let i=0;i<220&&s.torch;i++){
    if(s.torch.x>bank.x1&&s.torch.x<bank.x2&&s.torch.y>bank.y+12)crossedLip=true;
    assert.equal(s.torch.phase,'flight','there is no invisible floor in the opening');step(s);
  }
  assert.ok(crossedLip);assert.equal(s.torch,null);assert.equal(game.torchLight(s),null);
  assert.equal(s.retries,0);assert.equal(s.bridgeTicks,0);
});

// A paired one-tick perception fixture isolates illumination from footstep noise,
// patrol timing and the original impact. The moving torch itself is produced by a real throw.
function patrolProbe(base,{guardX,guardY,face,playerX,playerY,lit}){
  const s=structuredClone(base);
  if(!lit)s.torch=null;
  Object.assign(s.player,{x:playerX,y:playerY,vx:0,vy:0,grounded:true});
  s.candle={...game.create().candle,x:guardX,y:guardY,face};
  step(s);return s;
}
test('in front of the candle, light reveals a quiet courier beyond the usual sight range',()=>{
  const base=game.create({practiceTorch:true});launch(base);settle(base);wait(base,4);
  const y=game.level.platforms[2].y,at={playerX:1654,guardX:1490,playerY:y,guardY:y,face:1};
  const dark=patrolProbe(base,{...at,lit:false}),lit=patrolProbe(base,{...at,lit:true});
  assert.equal(dark.exposure,0);assert.notEqual(dark.candle.sense,'seen');
  assert.ok(lit.exposure>0);assert.equal(lit.candle.sense,'seen');
  assert.notEqual(patrolProbe(base,{...at,lit:true,face:-1}).candle.sense,'seen','light does not reveal the courier behind the guard');
});
test('a solid in the eye line blocks the patrol itself, even at ordinary sight range',()=>{
  const base=game.create(),n=game.level.niche;
  const at={guardX:n.x1-24,playerX:n.x2+14,face:1,lit:false};
  const front=patrolProbe(base,{...at,guardY:n.y-9,playerY:n.y-9});
  assert.equal(front.candle.sense,'seen','the open sightline reaches the courier');
  const behind=patrolProbe(base,{...at,guardY:n.y+68,playerY:n.y+68});
  assert.notEqual(behind.candle.sense,'seen','solid masonry is not an invisible window');
});

test('checkpoint retry clears an airborne torch and leaves the equipped weapon alone',()=>{
  const s=game.create({practiceBelfry:true}),bank=game.level.belfry.bridge;
  until(s,s=>s.player.x>=bank.x1-80,{right:true});
  step(s,{left:true,swap:true});launch(s);
  for(let i=0;i<100&&!s.retries;i++){
    assert.ok(s.torch,'the leftward throw still has a safe bank to land on');
    step(s,{right:true});
  }
  assert.equal(s.retries,1);assert.equal(s.checkpoint,2);
  assert.equal(s.torch,null);assert.equal(game.torchLight(s),null);
  assert.equal(s.weapon,'spear');assert.equal(s.shots.length,0);
});

test('following a fresh throw can betray a quiet crossing; the same boards are safe after burnout',()=>{
  function cross(waitForDark){
    const s=game.create({practiceTorch:true});launch(s);
    if(waitForDark)until(s,s=>!s.torch);
    let saw=false;
    for(let i=0;i<320&&!s.finished;i++){
      step(s,{right:true,sneak:true});saw||=s.candle.sense==='seen';
    }
    assert.ok(s.finished&&s.player.x>=game.level.watch.exit.x);
    assert.ok(s.torchLured&&s.candle.hp===2&&s.retries===0);
    return {saw,alert:s.watchSpotted};
  }
  assert.deepEqual(cross(false),{saw:true,alert:true});
  assert.deepEqual(cross(true),{saw:false,alert:false});
});
