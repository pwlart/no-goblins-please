// Fixed-tick reports from the same actions a player can take at the watch gallery.
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../../demos/vesper-lines/play.js');
const game=globalThis.VesperPlay, {watch,toadSpan}=game.level;
const point=({x,y})=>({x,y});
const step=(s,input={})=>game.step(s,input);
function until(s,done,input,limit=500){
  for(let n=0;n<limit&&!done();n++)step(s,typeof input==='function'?input():input);
  assert.ok(done(),'route stopped at '+JSON.stringify(point(s.player)));
}

// Cross the first two gaps and jump from the third span onto the slatted gallery.
function toGalleryEdge(s){
  until(s,()=>s.player.x>=watch.exit.x,()=>{
    const x=s.player.x;
    return {right:true,jump:(x>=447&&x<600)||(x>=970&&x<1100)||(x>=1249&&x<1390)};
  });
  assert.equal(s.player.grounded,true);
  assert.equal(s.player.y,watch.gallery.y);
  assert.equal(s.checkpoint,1);
  assert.equal(s.retries,0);
}

function expectDeath(s,input,cause,mode){
  const courier=s.player,source=cause==='candle-contact'?s.candle:cause==='gargoyle-dive'?s.toad:null;
  const before=s.retries,checkpoint=s.checkpoint;
  let lastGrounded=null;
  until(s,()=>s.retries>before,()=>{
    if(courier.grounded)lastGrounded=point(courier);
    return input;
  });
  const d=s.lastDeath;
  assert.ok(d,'an automatic retry leaves a death report');
  assert.equal(d.cause,cause);
  assert.equal(d.tick,s.ticks);
  assert.equal(d.retry,before+1);
  assert.equal(d.mode,mode);
  assert.equal(d.checkpoint,checkpoint);
  assert.deepEqual(d.position,point(courier),'fatal feet, before the checkpoint reset');
  assert.deepEqual(d.velocity,{x:courier.vx,y:courier.vy});
  assert.equal(d.grounded,courier.grounded);
  assert.deepEqual(d.actions,Object.keys(input).filter(key=>input[key]===true),'game actions sampled on the fatal tick');
  assert.deepEqual(d.respawn,point(s.player));
  assert.deepEqual(d.source,source?point(source):null,'use the contact position before the patrol resets');
  if(cause==='void-fall')assert.deepEqual(d.lastGrounded,lastGrounded,'where the boots last had support');
  assert.deepEqual(JSON.parse(JSON.stringify(d)),d,'a detached, portable JSON record');
  return d;
}

test('the watch gallery is safe to stand on while the guard is alerted below',()=>{
  const s=game.create();toGalleryEdge(s);
  assert.ok(s.watchSpotted);
  const feet=point(s.player);
  for(let i=0;i<180;i++)step(s);
  assert.deepEqual(point(s.player),feet);
  assert.equal(s.finished,false);
  assert.equal(s.retries,0);
  assert.equal(s.lastDeath,null);
});

test('both gallery rehearsals stop at the edge on success, without a death',()=>{
  for(const opt of [{practiceWatch:true},{practiceTorch:true}]){
    const s=game.create(opt);
    until(s,()=>s.finished,{right:true});
    assert.ok(s.watchSpotted&&s.player.grounded);
    assert.ok(s.player.x>=watch.exit.x&&s.player.x<watch.gallery.x2);
    assert.equal(s.player.y,watch.gallery.y);
    const tick=s.ticks;
    for(let i=0;i<20;i++)step(s,{right:true});
    assert.equal(s.ticks,tick);
    assert.equal(s.retries,0);
    assert.equal(s.lastDeath,null);
  }
});

test('walking off the full gallery records the fall and last footing; a running jump clears the gap',()=>{
  const s=game.create();toGalleryEdge(s);
  const d=expectDeath(s,{right:true},'void-fall','play');
  assert.equal(d.lastGrounded.y,watch.gallery.y);
  assert.ok(d.position.y>d.lastGrounded.y&&d.velocity.y>0);
  assert.deepEqual(d.respawn,game.level.checkpoint);
  const first=JSON.stringify(d);
  for(let i=0;i<25;i++)step(s);
  assert.equal(JSON.stringify(s.lastDeath),first,'automatic respawn and later ticks keep the report');
  const next=expectDeath(s,{right:true},'void-fall','play');
  assert.equal(next.retry,2);assert.ok(next.tick>d.tick);
  assert.equal(JSON.stringify(d),first,'later deaths cannot mutate earlier snapshots');
  assert.equal(game.create().lastDeath,null,'a fresh run has no earlier death');
  const safe=game.create();toGalleryEdge(safe);
  until(safe,()=>safe.player.grounded&&safe.player.x>=toadSpan.x1,{right:true,jump:true});
  assert.equal(safe.player.y,toadSpan.y);assert.equal(safe.retries,0);assert.equal(safe.lastDeath,null);
});

test('dropping from the gallery onto the candle records the contact in both watch modes',()=>{
  for(const [name,opt] of [['watch',{practiceWatch:true}],['torch',{practiceTorch:true}]]){
    const s=game.create(opt);
    until(s,()=>s.player.x>=1465,{right:true});
    step(s,{drop:true,right:true});
    expectDeath(s,{right:true},'candle-contact',name);
  }
});

test('the gargoyle reports its position on the dive, before returning to its perch',()=>{
  const s=game.create({practiceToad:true});
  until(s,()=>s.toad.phase==='wake',{right:true});
  expectDeath(s,{},'gargoyle-dive','toad');
});

test('the closed Belfry bridge reports a fall and its own checkpoint',()=>{
  const s=game.create({practiceBelfry:true});
  const d=expectDeath(s,{right:true},'void-fall','belfry');
  assert.equal(d.checkpoint,2);
  assert.deepEqual(d.respawn,game.level.belfry.checkpoint);
});
