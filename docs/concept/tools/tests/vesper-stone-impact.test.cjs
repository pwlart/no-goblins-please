// A weapon striking masonry sheds a few local chips without moving the collision surface.
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../../demos/vesper-lines/play.js');
const sim=globalThis.VesperPlay,n=sim.level.niche;
const knife=()=>({kind:'knife',x:n.x1-5,y:n.y+15,face:1,up:false,age:1});

test('stone chips start on the struck face, point outwards and expire on simulation time',()=>{
  const s=sim.create();
  s.shots=[knife(),{...knife(),x:n.relicX,y:n.bottom+6,up:true}];
  sim.step(s);
  assert.deepEqual(s.stoneImpacts.map(({x,y,nx,ny})=>[x,y,nx,ny]),
    [[n.x1,n.y+15,-1,0],[n.relicX,n.bottom,0,1]]);
  assert.ok(s.stoneImpacts.every(h=>h.born===s.ticks&&h.end>h.born));
  assert.equal(s.stuck.length,0);
  const end=s.stoneImpacts[0].end;
  while(s.ticks<end)sim.step(s);
  assert.deepEqual(s.stoneImpacts,[]);
});

test('recent hits stay bounded and a checkpoint retry leaves no chips from the last attempt',()=>{
  const s=sim.create();
  for(let i=0;i<8;i++){s.shots=[knife()];sim.step(s);}
  assert.equal(s.stoneImpacts.length,4);
  assert.equal(s.stoneImpacts[0].born,s.ticks-3);
  s.player.y=700;sim.step(s);
  assert.deepEqual(s.stoneImpacts,[]);
});

test('zero prop motion hides the chips; restoring motion draws them at the same world location',()=>{
  for(const name of ['scene','scenery','cast','action','play-art'])require('../../demos/vesper-lines/'+name+'.js');
  const s=sim.create();s.shots=[knife()];sim.step(s);sim.step(s);sim.step(s);
  function frame(playState,propMotion){
    const ops=[];
    const d=Object.fromEntries(['poly','line','beam','disc'].map(key=>[key,(...args)=>ops.push([key,...args])]));
    const v=VesperScene.viewAt(s.ticks/sim.hz,{mode:'play',settings:{propMotion},playState});
    VesperPlayArt.draw(d,v);return ops;
  }
  const clean={...s,stoneImpacts:[]};
  const still=frame(s,0),withChips=frame(s,1);
  assert.deepEqual(still,frame(clean,0));
  assert.equal(withChips.length-frame(clean,1).length,3);
  assert.deepEqual(frame(s,1),withChips);
});
