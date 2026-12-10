const test=require('node:test');
const assert=require('node:assert/strict');
require('../../demos/vesper-lines/play.js');
const g=VesperPlay,bay=g.level.loadingBay,step=(s,input={})=>g.step(s,input);
function until(s,done,input,n=180){
  while(n--&&!done())step(s,typeof input==='function'?input():input);
  assert.ok(done(),`target missed on tick ${s.ticks}`);
}

test('a live throw lands on the crate and carries its flame and crackle with the moving lid',()=>{
  const s=g.create({practiceBelfry:true});
  for(let i=0;i<16;i++)step(s,{left:true});
  step(s,{right:true});step(s,{torch:true});
  until(s,()=>s.torch?.phase==='burn',{});
  const t=s.torch,offset=t.x-s.crate.x,flameOffset=g.torchLight(s).x-s.crate.x;
  assert.ok(Math.abs(offset)<bay.width/2);
  assert.equal(t.y,g.crateSurface(s).y-5,'land on the lid instead of the boards below');
  assert.ok(s.events.some(e=>e.id==='debris-stone'),'one audible landing');
  until(s,()=>s.player.x>=g.level.belfry.checkpoint.x,{right:true});
  const jump=()=>({jump:true,right:s.player.x<bay.floor.x1+20});
  step(s,jump());until(s,()=>s.player.grounded,jump);
  let scrapes=[],crackles=[];
  while(s.crate.x<bay.floor.x2-bay.width/2 && s.ticks<280){
    const before=s.crate.x;step(s,{right:true});
    assert.ok(Math.abs((s.torch.x-s.crate.x)-offset)<1e-8);
    assert.ok(Math.abs((g.torchLight(s).x-s.crate.x)-flameOffset)<1e-8);
    for(const e of s.events){
      if(e.id==='debris-stone'){assert.notEqual(s.crate.x,before);scrapes.push(s.ticks);}
      if(e.id==='torch-crackle'){assert.equal(e.x,s.torch.x);crackles.push(e.x);}
    }
  }
  assert.equal(s.crate.x,bay.floor.x2-bay.width/2);
  assert.ok(scrapes.length>=2&&scrapes.every((t,i)=>!i||t-scrapes[i-1]>=10));
  assert.ok(crackles.length>=1);
  for(let i=0;i<35;i++){
    step(s,i<20?{right:true}:{});
    assert.ok(!s.events.some(e=>e.id==='debris-stone'),'pushing a parked crate against its stop is quiet');
  }
});

test('a torch approaching from the side bounces off the crate',()=>{
  const s=g.create({practiceBelfry:true});step(s,{torch:true});
  until(s,()=>s.torch.vx<0||s.torch.phase==='burn',{});
  assert.ok(s.torch.vx<0);
  assert.ok(s.torch.x<=g.crateSurface(s).x1);
});
