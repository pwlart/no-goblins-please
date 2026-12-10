// Look at fixture angles across simulation ticks, independently of the rendering clock.
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../../demos/vesper-lines/play.js');
const game=globalThis.VesperPlay, {loadingBay:bay}=game.level;
const ids=['lantern','belfryBell','watchChime','bridgeChime','crate'];
const angle=(s,id)=>game.fixtureAngle(s,id);
const step=(s,input={})=>game.step(s,input);
function until(s,done,input={},budget=160){
  for(let n=0;n<budget&&!done();n++)step(s,typeof input==='function'?input(n):input);
  assert.ok(done(),JSON.stringify({tick:s.ticks,x:s.player.x,y:s.player.y,retries:s.retries}));
}
function sample(s,id,n,input={}){
  return Array.from({length:n},()=>{step(s,input);return angle(s,id);});
}
function swingAndSettle(s,id,input={}){
  const values=sample(s,id,360,input);
  assert.ok(values.every(Number.isFinite));
  assert.ok(Math.max(...values)>.005 && Math.min(...values)<-.005,'swing passes through its rest position');
  const peak=a=>Math.max(...a.map(Math.abs));
  assert.ok(peak(values.slice(180))<peak(values.slice(0,100))*.2,'later swings are smaller');
  assert.equal(values.at(-1),0,'fixture comes to rest');
}
function ringWatch(s){
  const previous=s.watchChimeTick;step(s,{up:true,throw:true});
  until(s,()=>s.watchChimeTick!==previous,{},20);
}

test('fresh fixtures stay at rest, including a checkpoint already active on entering practice',()=>{
  const s=game.create({practiceBelfry:true});
  for(let i=0;i<48;i++){
    step(s);
    for(const id of [...ids,'unknown'])assert.equal(angle(s,id),0);
  }
});
for(const [id,index,point] of [['lantern',1,game.level.checkpoint],['belfryBell',2,game.level.belfry.checkpoint]]){
  test(id+' swings and settles after crossing once, even when the courier stays beside it',()=>{
    const s=game.create();
    // Start on exactly the same paving, one stride west of the activation threshold.
    Object.assign(s.player,{x:point.x-4,y:point.y});s.checkpoint=index-1;
    if(index===2)s.toad.phase='spent'; // The courier has already passed the single-dive encounter.
    assert.equal(angle(s,id),0);
    step(s,{right:true});assert.equal(s.checkpoint,index);
    const tick=s.checkpointTick;
    swingAndSettle(s,id);
    assert.equal(s.checkpointTick,tick);assert.equal(s.retries,0);
    assert.equal(angle(s,id==='lantern'?'belfryBell':'lantern'),0);
  });
}

test('a missed throw leaves the watch bell still; repeated strikes stay bounded and replay identically',()=>{
  function replay(){
    const s=game.create({practiceWatch:true});
    step(s,{throw:true});assert.ok(sample(s,'watchChime',40).every(a=>a===0));
    const values=[];let hits=0;
    for(let i=0;i<480;i++){
      step(s,{up:true,throw:i%14===0});
      if(s.watchChimeTick===s.ticks)hits++;
      values.push(angle(s,'watchChime'));
    }
    assert.ok(hits>20);
    assert.ok(values.some(x=>Math.abs(x)>.02));
    assert.ok(values.every(x=>Number.isFinite(x)&&Math.abs(x)<Math.PI/2),'rapid strikes cannot turn the bell upside down');
    const before=JSON.stringify(s),a=angle(s,'watchChime');
    for(let i=0;i<144;i++)assert.equal(angle(s,'watchChime'),a,'drawing a paused frame cannot advance the oscillator');
    assert.equal(JSON.stringify(s),before);
    sample(s,'watchChime',400);
    assert.equal(angle(s,'watchChime'),0);return values;
  }
  assert.deepEqual(replay(),replay());
});

test('one watch strike rings only that fixture; a new run forgets its momentum',()=>{
  const s=game.create({practiceWatch:true});ringWatch(s);
  swingAndSettle(s,'watchChime');
  for(const id of ids.filter(v=>v!=='watchChime'))assert.equal(angle(s,id),0);
  ringWatch(s);assert.ok(sample(s,'watchChime',12).some(x=>Math.abs(x)>.01));
  assert.equal(angle(game.create({practiceWatch:true}),'watchChime'),0);
});

test('the bridge chime swings after a hit without changing the solid bridge opening time',()=>{
  const s=game.create({practiceBelfry:true}),b=game.level.belfry;
  until(s,()=>s.player.x>=b.bridge.x1-100,{right:true});
  assert.equal(angle(s,'bridgeChime'),0);
  step(s,{throw:true});until(s,()=>s.bridgeTicks>0);
  const started=s.ticks,values=[];
  until(s,()=>s.bridgeTicks===b.openTicks,()=>{values.push(angle(s,'bridgeChime'));return {};});
  assert.equal(s.ticks-started,b.openTicks-1);assert.ok(values.some(a=>Math.abs(a)>.02));
  assert.equal(game.bridgeSurface(s).x2,b.bridge.x2);
  assert.equal(sample(s,'bridgeChime',360).at(-1),0);
});

test('the loading crate rocks at a rail stop and settles while Right is still held',()=>{
  const s=game.create({practiceBelfry:true}),stop=bay.floor.x2-bay.width/2;
  s.crate.x=stop-8;Object.assign(s.player,{x:s.crate.x-bay.width/2-game.level.bodyHalfWidth,y:bay.floor.y});
  until(s,()=>s.crate.x===stop,{right:true});
  swingAndSettle(s,'crate',{right:true});
  assert.equal(s.crate.x,stop);assert.equal(s.retries,0);
});

test('a landing on the crate lid rocks it without moving its rail position or the grounded feet',()=>{
  const s=game.create({practiceBelfry:true}),x=s.crate.x,top=bay.floor.y-bay.height;
  Object.assign(s.player,{x:x+12,y:top-18,vy:4,grounded:false});
  until(s,()=>s.player.grounded);
  assert.equal(s.player.y,top);swingAndSettle(s,'crate');
  assert.equal(s.crate.x,x);assert.equal(s.player.y,top);
});

test('a hit on the candle itself imparts no motion to scenery',()=>{
  const s=game.create({practiceWatch:true});
  Object.assign(s.player,{x:1460,y:s.candle.y});step(s,{throw:true});
  until(s,()=>s.candle.hp<2);
  for(let i=0;i<24;i++){
    step(s);for(const id of ids)assert.equal(angle(s,id),0);
  }
});

test('a centre hit from the other facing sends the watch chime in the other direction',()=>{
  for(const face of [-1,1]){
    const s=game.create({practiceWatch:true});s.player.face=face;
    ringWatch(s);
    const first=sample(s,'watchChime',8).find(a=>Math.abs(a)>1e-5);
    assert.equal(Math.sign(first),face);
  }
});

test('embedding a shaft changes its visible flex without moving its support or expiry tick',()=>{
  const s=game.create(),{niche,castingStep}=game.level;
  Object.assign(s.player,{x:(castingStep.x1+castingStep.x2)/2,y:castingStep.y});
  step(s,{swap:true});step(s,{throw:true});
  until(s,()=>s.stuck.length===1,{},15);
  const shaft=s.stuck[0],start=s.ticks,support=[shaft.x1,shaft.x2,shaft.y];
  assert.ok(shaft.x2<=niche.x1+10,'front face catches the spear');
  until(s,()=>Math.abs(angle(s,shaft))>.005,{},15);
  for(const name of ['scene','scenery','cast','action','play-art'])require('../../demos/vesper-lines/'+name+'.js');
  const before=JSON.stringify(s), wallX=shaft.x2-game.cameraX(s), shaftY=shaft.y;
  function shaftStroke(propMotion){
    const paths=[],draw={poly(){},disc(){},line(){},beam(points){paths.push(points);}};
    VesperScene.render(draw,VesperScene.viewAt(s.ticks/game.hz,{mode:'play',glow:false,playState:s,settings:{propMotion}}));
    // Select the long shaft edge by its buried endpoint. Its copper bindings and loose grains are short.
    const path=paths.find(p=>Math.hypot(p.at(-1)[0]-wallX,p.at(-1)[1]-shaftY)<.01&&Math.abs(p[0][0]-wallX)>60);
    assert.ok(path,'the shaft stays attached to its point in the wall');
    return path[0][1];
  }
  const moving=shaftStroke(1),off=shaftStroke(0);
  assert.ok(Math.abs(moving-off)>.01,'the shaft’s free end visibly deflects');
  assert.ok(Math.abs(off-shaftY)<.01,'zero returns the shaft to its support line');
  assert.equal(shaftStroke(1),moving,'toggling motion on a paused pose is reversible');
  assert.equal(JSON.stringify(s),before);
  assert.deepEqual([shaft.x1,shaft.x2,shaft.y],support);
  until(s,()=>!s.stuck.length);assert.equal(s.ticks-start,120);
});

for(const kind of ['knife','spear']) test('a '+kind+' hitting the crate rocks it but cannot push it along the rail',()=>{
  const s=game.create({practiceBelfry:true}),x=s.crate.x;
  Object.assign(s.player,{x:bay.floor.x1+20,y:bay.floor.y});
  if(kind==='spear')step(s,{swap:true});
  step(s,{throw:true});
  const impulse=sample(s,'crate',25);
  assert.ok(impulse.some(a=>Math.abs(a)>.002));assert.equal(s.shots.length,0);
  assert.equal(s.crate.x,x);assert.equal(s.stuck.length,0);
});

test('hitting a checkpoint fixture can move it without claiming the checkpoint or blocking the shot',()=>{
  const s=game.create(),p=game.level.checkpoint;
  Object.assign(s.player,{x:p.x-100,y:p.y});
  step(s,{throw:true});
  let moved=false,crossed=false;
  for(let i=0;i<30;i++){
    step(s);
    if(Math.abs(angle(s,'lantern'))>.001)moved=true;
    if(s.shots.some(k=>k.x>p.x+16))crossed=true;
  }
  assert.ok(moved&&crossed);assert.equal(s.checkpoint,0);
});

test('the spent bridge chime can still swing when struck without ringing its trigger again',()=>{
  const s=game.create({practiceBelfry:true}),b=game.level.belfry;
  until(s,()=>s.player.x>=b.bridge.x1-100,{right:true});
  step(s,{throw:true});until(s,()=>s.bridgeTicks>0);
  sample(s,'bridgeChime',400);
  assert.equal(angle(s,'bridgeChime'),0);step(s,{throw:true});
  let moved=false,crossed=false;
  for(let i=0;i<50;i++){
    step(s);
    assert.equal(s.bridgeTicks,b.openTicks);
    assert.ok(!s.events.some(e=>e.id==='bell-greeting'));
    if(Math.abs(angle(s,'bridgeChime'))>.001)moved=true;
    if(s.shots.some(k=>k.x>b.chime.x+16))crossed=true;
  }
  assert.ok(moved&&crossed,'late shots pass the spent switch but still rock the bronze');
});

test('landing near the free end of a settled spear bends it down while the courier stays at the support height',()=>{
  const s=game.create(),shaft={x1:150,x2:220,y:300,face:1,oneWay:true,life:110};
  s.stuck.push(shaft);
  Object.assign(s.player,{x:shaft.x1+8,y:shaft.y-12,vy:4,grounded:false});
  assert.equal(angle(s,shaft),0);
  until(s,()=>s.player.grounded);
  assert.equal(s.player.y,shaft.y);
  assert.ok(sample(s,shaft,4).some(a=>a>.002));
  assert.equal(s.player.y,shaft.y);
});
