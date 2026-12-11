// The player gets one chance to read a locked dive per visit to the roost.
// Follow the same playable route as the spear study, using only normal inputs.
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../../demos/vesper-lines/level-data.js');
require('../../demos/vesper-lines/monsters.js');
require('../../demos/vesper-lines/play.js');
const game=globalThis.VesperPlay;

function step(s,input={}){ game.step(s,input); }
function until(s,predicate,input={},limit=600){
  for(let i=0;i<limit&&!predicate(s);i++)step(s,typeof input==='function'?input(s,i):input);
  assert.ok(predicate(s),'timed out at '+JSON.stringify({tick:s.ticks,x:s.player.x,y:s.player.y,toad:s.toad}));
}
function cross(s){
  const beforeGaps=game.level.platforms.filter(f=>f.x2<game.level.toadSpan.x1);
  return {right:true,jump:beforeGaps.some(f=>s.player.x>=f.x2-74&&s.player.x<f.x2+80),
    throw:s.candle.hp>0&&s.ticks%13===0};
}
test('the checkpoint and spear niche do not wake the distant three-hit statue',()=>{
  const s=game.create();
  assert.ok(s.toad,'one toad belongs to the playable encounter');
  const perch=[s.toad.x,s.toad.y];
  assert.equal(s.toad.hp,3);
  until(s,s=>s.checkpoint===1,cross);
  for(let i=0;i<180;i++)step(s);
  assert.equal(s.toad.phase,'statue');
  assert.deepEqual([s.toad.x,s.toad.y],perch);
  assert.equal(s.retries,0);
});

function atWindup(existing=game.create()){
  const s=existing, landing=game.level.toadSpan, attempts=s.retries;
  until(s,s=>s.player.x>=landing.x1&&s.player.grounded,cross);
  // Walk nearer only if the statue has not woken; leave the courier on playable stone.
  until(s,s=>s.toad.phase==='windup',s=>({right:s.toad.phase==='statue'}),190);
  assert.equal(s.retries,attempts);assert.ok(s.player.grounded);
  return s;
}
function tickMany(s,n,input={}){for(let i=0;i<n;++i)step(s,input);}
function afterWarning(s){
  const first=s.ticks;
  assert.equal(s.events.filter(e=>e.id==='toad-windup').length,1,'one warning starts on the first frame of the pose');
  while(s.toad.phase!=='dive' && s.ticks-first<135){
    step(s);
    assert.ok(!s.events.some(e=>['toad-windup','throw-knife','throw-spear'].includes(e.id)),
      'the wind-up is not retriggered, and a wing stroke does not count as a player throw');
  }
  assert.equal(s.toad.phase,'dive');
  assert.ok(s.ticks-first>=48,'the complete harmless wind-up lasts at least 0.8 seconds');
  assert.equal(s.retries,0);
}

test('standing in the warned spot costs one retry; the checkpoint restores one fresh statue',()=>{
  const s=atWindup();
  afterWarning(s);
  until(s,s=>s.retries===1);
  assert.equal(s.checkpoint,1);
  assert.equal(s.player.x,game.level.checkpoint.x);
  assert.equal(s.toad.phase,'statue');
  assert.equal(s.toad.hp,3);
  assert.equal(s.finished,false);
  atWindup(s);
});

test('moving out of the warned spot lets the gargoyle complete just one dive',()=>{
  const s=atWindup();
  const anchor=s.player.x;
  until(s,s=>s.player.x-anchor>=99,{right:true});
  // Staying on the same span past the attack lets this catch an accidental attack timer.
  const phases=[s.toad.phase];
  for(let i=0;i<620;i++){
    step(s);
    if(phases.at(-1)!==s.toad.phase)phases.push(s.toad.phase);
  }
  assert.ok(!s.finished,'the bell did not end the simulation early');
  assert.equal(s.retries,0);
  assert.equal(phases.filter(p=>p==='dive').length,1);
  until(s,s=>s.player.x<game.level.toad.triggerX-4,{left:true});
  until(s,s=>s.player.x>game.level.toad.triggerX+40,{right:true});
  tickMany(s,200);assert.equal(s.toad.phase,'spent','stepping into the trigger again cannot rearm it');
  until(s,s=>s.checkpoint===2,{right:true});
  assert.ok(!s.finished);
  assert.equal(s.retries,0);
});

test('the warning pins a point on the courier and the entire dive follows that point',()=>{
  const a=atWindup(), b=atWindup();
  const x=a.player.x, target=[a.toad.targetX,a.toad.targetY], stamp=a.ticks;
  assert.equal(target[0],x);
  assert.ok(target[1]<a.player.y&&target[1]>a.player.y-game.level.bodyHeight);
  let diveTicks=0;
  for(let i=0;i<200;i++){
    // The second courier waits for the wings to close, then takes a different route.
    step(a,{right:a.player.x<x+130});
    step(b,{right:b.toad.phase==='dive'&&b.player.x<x+80});
    assert.equal(a.toad.phase,b.toad.phase);
    if(['windup','dive'].includes(a.toad.phase)){
      assert.deepEqual([a.toad.targetX,a.toad.targetY],target);
      assert.deepEqual([b.toad.targetX,b.toad.targetY],target);
    }
    assert.deepEqual([a.toad.x,a.toad.y],[b.toad.x,b.toad.y],
      'the gargoyle cannot follow a new position during its attack');
    if(a.toad.phase==='dive'){
      if(!diveTicks)assert.ok(a.ticks-stamp>=48);
      diveTicks++;
    }
    if(a.toad.phase==='recover')break;
  }
  assert.ok(diveTicks>10,'traced a physical arc rather than an instantaneous strike');
  assert.equal(a.toad.phase,'recover');
  assert.ok(Math.hypot(a.toad.x-target[0],a.toad.y-target[1])<10,'the arc arrives at the original mark');
  assert.equal(a.retries+b.retries,0);
});

test('practice starts on real stone and retries the same encounter',()=>{
  const s=game.create({practiceToad:true}), origin=[s.player.x,s.player.y];
  assert.ok(s.practiceToad&&s.player.grounded);
  assert.ok(s.player.x>=game.level.toadSpan.x1 && s.player.x<game.level.toad.triggerX);
  tickMany(s,130);
  assert.equal(s.toad.phase,'statue','practice still waits for the player to approach');
  until(s,s=>s.toad.phase==='wake',{right:true});
  until(s,s=>s.toad.phase==='windup');
  afterWarning(s);
  until(s,s=>s.retries===1);
  assert.deepEqual([s.player.x,s.player.y],origin);
  assert.equal(s.toad.phase,'statue');
});

for(const weapon of ['knife','spear']) test('three well-placed '+weapon+' throws defeat the lone gargoyle',()=>{
  const s=atWindup(), homeX=game.level.toad.x, homeY=game.level.toad.y;
  // Step out of the dive; wait for its one attack to finish, then take aim from real ground.
  until(s,s=>s.player.x>=homeX-155,{right:true});
  until(s,s=>s.toad.phase==='spent');
  assert.equal(s.retries,0);assert.equal(s.toad.hp,3);
  if(weapon==='spear')step(s,{swap:true});
  for(let hp=3;hp>0;hp--){
    until(s,s=>s.player.grounded);
    until(s,s=>s.player.y-46<=homeY+6,{jump:true});
    step(s,{jump:true,throw:true});
    assert.ok(s.events.some(e=>e.id==='throw-'+weapon));
    until(s,s=>s.toad.hp<hp,{},30);
    assert.equal(s.toad.hp,hp-1);
  }
  assert.equal(s.toad.phase,'dead');
  tickMany(s,140);
  assert.equal(s.toad.hp,0);
  until(s,s=>s.checkpoint===2,{right:true});
  assert.ok(!s.finished);
  assert.equal(s.retries,0);
});

test('the same body contact is harmless during wind-up and dangerous during a dive',()=>{
  const s=atWindup();
  // Probe the collider directly: the warning pose hovers higher than a ground jump can reach.
  function touch(){
    Object.assign(s.player,{x:s.toad.x,y:s.toad.y+game.level.bodyHeight/2,grounded:false,vy:0});
    step(s);
  }
  touch();
  assert.equal(s.retries,0);assert.equal(s.toad.phase,'windup');
  until(s,s=>s.toad.phase==='dive');
  touch();
  assert.equal(s.retries,1);assert.equal(s.toad.phase,'statue');
});

test('a spear cast into the descending body interrupts the dive without starting a second one',()=>{
  const s=game.create({practiceToad:true});
  until(s,s=>s.toad.phase==='wake',{right:true});
  until(s,s=>s.toad.phase==='windup');
  const mark=s.toad.targetX;
  until(s,s=>s.player.x>=mark+112,{right:true});
  step(s,{left:true,swap:true});
  until(s,s=>s.toad.phase==='dive');
  until(s,s=>s.toad.y>=s.player.y-68,{},53);
  step(s,{throw:true});
  assert.ok(s.events.some(e=>e.id==='throw-spear'));
  until(s,s=>s.toad.hp===2,{},10);
  assert.equal(s.toad.phase,'recover');
  until(s,s=>s.toad.phase==='spent');
  tickMany(s,240);
  assert.equal(s.toad.phase,'spent');assert.equal(s.retries,0);
});
