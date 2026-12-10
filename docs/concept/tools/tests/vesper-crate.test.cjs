// Inputs are the same fixed-tick actions sampled from the keyboard, pad and touch controls.
const test=require('node:test');
const assert=require('node:assert/strict');
require('../../demos/vesper-lines/play.js');
const game=globalThis.VesperPlay, {loadingBay:bay,belfry,bodyHalfWidth:half}=game.level;
const play=()=>game.create({practiceBelfry:true}), right={right:true}, left={left:true};
const step=(s,input={})=>game.step(s,input);
function until(s,done,input,limit=400){
  for(let i=0;i<limit&&!done();i++)step(s,typeof input==='function'?input():input);
  assert.ok(done(),`target not reached at tick ${s.ticks}, feet (${s.player.x}, ${s.player.y})`);
}
function jumpTo(s,x,y){
  step(s); // release Jump between steps
  const steer=()=>({jump:true,right:s.player.x<x-3,left:s.player.x>x+3});
  step(s,steer());
  assert.ok(!s.player.grounded,'the jump took off');
  until(s,()=>s.player.grounded,steer,90);
  assert.equal(s.player.y,y,'land on the intended surface');assert.ok(Math.abs(s.player.x-x)<4);
}
function onBay(s,side='west'){
  const dest=side==='west'?bay.floor.x1+20:bay.startX+90;
  if(side==='east')until(s,()=>s.player.x>=dest,right);
  jumpTo(s,dest,bay.floor.y);
}

test('the direct route goes under the loading bay without moving its crate',()=>{
  const s=play();
  until(s,()=>s.player.x>=bay.floor.x2+10,right);
  assert.equal(s.player.y,belfry.checkpoint.y);assert.ok(s.player.grounded);
  assert.equal(s.crate.x,bay.startX);assert.equal(s.loftReached,false);assert.equal(s.retries,0);
});

test('both faces push from the ground, stop at the bay edges, and cannot pull',()=>{
  for(const sign of [-1,1]){
    const s=play();onBay(s,sign===1?'west':'east');
    const forwards=sign===1?right:left,backwards=sign===1?left:right;
    const target=sign===1?bay.floor.x2-bay.width/2:bay.floor.x1+bay.width/2;
    until(s,()=>sign*(s.crate.x-bay.startX)>=10,forwards);
    const parked=s.crate.x;for(let i=0;i<4;i++)step(s,backwards);
    assert.equal(s.crate.x,parked,'walking away leaves the crate in place');
    until(s,()=>Math.abs(s.crate.x-target)<.01,forwards);
    for(let i=0;i<20;i++)step(s,forwards);
    assert.equal(s.crate.x,target);
    assert.ok(sign*(s.crate.x-s.player.x)>=bay.width/2+half-.01,'the courier cannot pass through the stopped crate');
    assert.equal(s.player.y,bay.floor.y);
  }
});

test('the underside blocks a jump from below and an airborne bump cannot push the crate',()=>{
  const s=play();
  until(s,()=>s.player.x>=bay.startX,right);
  let minFeet=s.player.y;for(let i=0;i<80;i++){step(s,{jump:true});minFeet=Math.min(minFeet,s.player.y);}
  assert.equal(minFeet,bay.floor.y+game.level.bodyHeight,'the head stops at the underside of the crate');
  assert.equal(s.player.y,belfry.checkpoint.y);assert.equal(s.crate.x,bay.startX);

  const other=play();onBay(other);step(other);
  const x=other.crate.x;step(other,{right:true,jump:true});
  for(let i=0;i<8;i++){
    step(other,{right:true,jump:true});
    assert.equal(other.crate.x,x,'an airborne side contact cannot slide the crate');
  }
  assert.ok(!other.player.grounded);
});

test('an ordinary jump from the loading platform cannot reach the loft',()=>{
  const s=play();until(s,()=>s.player.x>=bay.loft.x1+10,right);
  jumpTo(s,s.player.x,bay.floor.y);step(s);
  let apex=s.player.y;step(s,{jump:true});
  for(let i=0;i<80;i++){step(s,{jump:true});apex=Math.min(apex,s.player.y);}
  assert.ok(apex>bay.loft.y,'the loft lies above unaided jump height');
  assert.equal(s.player.y,bay.floor.y);assert.equal(s.loftReached,false);
});

test('missing boards drop you harmlessly to the lower road unless you span them with the crate',()=>{
  const centre=(bay.gap.x1+bay.gap.x2)/2, far=(bay.sill.x1+bay.sill.x2)/2;
  const empty=play();onBay(empty,'east');
  until(empty,()=>empty.player.x>=centre,right);assert.equal(empty.player.grounded,false);
  until(empty,()=>empty.player.grounded,{});
  assert.equal(empty.player.y,belfry.checkpoint.y);assert.equal(empty.retries,0);
  assert.equal(empty.crate.x,bay.startX);

  const full=play();onBay(full);
  until(full,()=>full.crate.x===bay.floor.x2-bay.width/2,right);
  assert.ok(full.crate.x-bay.width/2<=bay.gap.x1 && full.crate.x+bay.width/2>=bay.gap.x2);
  jumpTo(full,full.crate.x-10,bay.floor.y-bay.height);
  until(full,()=>full.player.x>=centre,right);
  assert.ok(full.player.grounded);assert.equal(full.player.y,bay.floor.y-bay.height);
  until(full,()=>full.player.x>=far,right);
  until(full,()=>full.player.grounded,{});
  assert.equal(full.player.y,bay.sill.y);assert.ok(full.player.x>=bay.sill.x1&&full.player.x<=bay.sill.x2);
  assert.equal(full.retries,0);
});

test('the starting crate sits too far from the loft, including late running jumps',()=>{
  for(let delay=0;delay<6;delay++){
    const s=play();onBay(s);
    jumpTo(s,bay.startX,bay.floor.y-bay.height);
    until(s,()=>!s.player.grounded,right);
    for(let i=0;i<delay;i++)step(s,right);
    for(let i=0;i<60;i++)step(s,{right:true,jump:true});
    assert.equal(s.crate.x,bay.startX);
    assert.equal(s.loftReached,false,'the unshifted crate cannot reach the loft with a late jump');
  }
});

test('push the crate, jump from it into the loft and keep the result after a fall',()=>{
  const s=play();onBay(s);
  until(s,()=>s.crate.x>=bay.loft.x1-65,right);
  const parked=s.crate.x;
  jumpTo(s,parked,bay.floor.y-bay.height);
  assert.equal(s.crate.x,parked,'a jumping courier does not shove the crate along in the air');
  jumpTo(s,(bay.loft.x1+bay.loft.x2)/2,bay.loft.y);
  assert.equal(s.loftReached,true);assert.equal(s.retries,0);
  until(s,()=>s.retries===1,right);
  assert.equal(s.crate.x,parked);assert.equal(s.loftReached,true);
  assert.deepEqual({x:s.player.x,y:s.player.y},belfry.checkpoint);
  const fresh=play();assert.equal(fresh.crate.x,bay.startX);assert.equal(fresh.loftReached,false);
});
