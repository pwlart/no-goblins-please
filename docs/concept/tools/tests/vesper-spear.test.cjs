// Fixed 60 Hz playtest. Leave the initial state untouched and reach the niche using ordinary controls.
const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../../demos/vesper-lines/level-data.js');
require('../../demos/vesper-lines/monsters.js');
require('../../demos/vesper-lines/play.js');
const game = globalThis.VesperPlay;

function step(s, input = {}) { game.step(s, input); }
function until(s, predicate, input = {}, limit = 200) {
  for (let i = 0; i < limit; i++) {
    if (predicate()) return;
    step(s, typeof input === 'function' ? input(i) : input);
  }
  assert.ok(predicate(), 'playtest timed out at ' + JSON.stringify({tick:s.ticks,x:s.player.x,y:s.player.y,stuck:s.stuck}));
}
function wait(s, count, input = {}) {
  for (let i = 0; i < count; ++i) step(s, input);
}
function checkpoint() {
  const s = game.create();
  until(s, () => s.player.x >= game.level.platforms[0].x2 - 55, {right:true});
  until(s, () => s.checkpoint > 0, {right:true,jump:true});
  step(s);
  assert.equal(s.retries, 0);
  return s;
}

test('weapon swap is a fresh press, works on the ground, and selects the MAM throw that actually fires', () => {
  const s = game.create();
  assert.equal(s.weapon, 'knife');
  step(s,{swap:true}); assert.equal(s.weapon,'spear');
  wait(s,20,{swap:true}); assert.equal(s.weapon,'spear','holding swap does not cycle again');
  step(s,{throw:true});
  assert.equal(s.events.filter(e=>e.id==='throw-spear').length,1);
  assert.equal(s.events.some(e=>e.id==='throw-knife'),false);
  step(s,{swap:true}); assert.equal(s.weapon,'knife');
});

test('passing a rear rat with a flying spear neither spends the weapon nor creates a step', () => {
  const s = game.create();
  step(s,{swap:true});
  until(s,()=>s.player.y < game.level.rearFloorY+56,{jump:true});
  step(s,{jump:true,throw:true});
  const spear=s.shots[0];
  assert.ok(spear);
  until(s,()=>game.critters(s.ticks/60,1).some(r=>
    Math.abs(spear.x-r.x)<14 && Math.abs(spear.y-(r.y-4))<10
  ),{jump:true},32);
  const x=spear.x;
  step(s,{jump:true});
  assert.ok(s.shots.includes(spear)&&spear.x>x);
  assert.equal(s.stuck.length,0);
});

function atNiche(rightFace=false) {
  const s=checkpoint(), niche=game.level.niche;
  until(s,()=>s.player.x >= (rightFace ? niche.x2+49 : niche.x1-49), {right:true});
  if (rightFace) step(s,{left:true});
  step(s,{swap:true});
  return s;
}
function fireAtWall(s) {
  wait(s,4,{jump:true});
  step(s,{jump:true,throw:true});
  assert.ok(s.events.some(e=>e.id==='throw-spear'));
  until(s,()=>s.stuck.length===1,{jump:true},12);
  assert.equal(s.events.filter(e=>e.id==='hit-censer').length,1,'stone contact makes one sound');
  return s.stuck[0];
}
function landOnShaft(s) {
  const shaft=fireAtWall(s);
  until(s,()=>s.player.y<shaft.y,{jump:true},30);
  assert.ok(s.player.vy<0&&!s.player.grounded,'the courier rises through the shaft from underneath');
  until(s,()=>s.player.grounded,{jump:true},70);
  assert.equal(s.player.y,shaft.y,'the return arc lands on the shaft');
  return shaft;
}
function reachRelic(s) {
  landOnShaft(s);
  step(s);
  until(s,()=>s.nicheFound,()=>({right:s.player.x<game.level.niche.relicX,jump:true}),90);
}

for(const rightFace of [false,true])test('a spear embeds into the '+(rightFace?'right':'left')+' face and carries the courier',()=>{
  const s=atNiche(rightFace),shaft=landOnShaft(s), wall=game.level.niche;
  assert.ok(shaft.x1<=s.player.x&&s.player.x<=shaft.x2);
  assert.ok(shaft.y>wall.y&&shaft.y<wall.bottom);
  assert.equal(rightFace?shaft.x1:shaft.x2,rightFace?wall.x2:wall.x1,'the exposed shaft ends flush with the wall');
  assert.equal(s.shots.length,0,'embedding ends the flight');
});

test('the ordinary spear lasts two seconds from impact, then its rider falls',()=>{
  const s=atNiche(),shaft=fireAtWall(s);
  const planted=s.ticks;
  until(s,()=>s.player.grounded&&s.player.y===shaft.y,{jump:true});
  until(s,()=>s.ticks-planted===119);
  assert.equal(s.stuck.length,1);
  step(s);assert.equal(s.stuck.length,0,'120 active simulation ticks from impact');
  wait(s,2);
  assert.ok(!s.player.grounded&&s.player.y>shaft.y);
  until(s,()=>s.player.grounded);
  assert.equal(s.player.y,game.level.castingStep.y);
});

test('an embedded support frees its flying slot and never evicts an already flying spear',()=>{
  const s=atNiche(),shaft=landOnShaft(s);
  step(s,{left:true,throw:true});
  wait(s,11);
  step(s,{throw:true});
  assert.equal(s.stuck.length,1);
  assert.equal(s.player.y,shaft.y);
  assert.equal(s.shots.length,2,'two spears may fly while a third supports the courier');
  const first=s.shots[0],second=s.shots[1];
  wait(s,11);
  step(s,{throw:true});
  assert.equal(s.events.some(e=>e.id==='throw-spear'),false,'a third airborne throw is refused');
  assert.ok(s.shots.includes(first)&&s.shots.includes(second));
});

test('the niche needs the extra foothold and the optional reward survives a checkpoint retry',()=>{
  const direct=atNiche(),niche=game.level.niche;
  const perch=game.level.castingStep;
  step(direct,{jump:true});
  until(direct,()=>direct.player.grounded,{jump:true});
  assert.equal(direct.player.y,perch.y);
  step(direct);
  let highest=direct.player.y;
  for(let i=0;i<70;i++){
    step(direct,{right:direct.player.x<niche.relicX,jump:true});highest=Math.min(highest,direct.player.y);
  }
  assert.ok(highest>niche.y);
  assert.equal(direct.nicheFound,false,'walking beneath or jumping against the niche does not collect it');

  const s=atNiche();reachRelic(s);
  assert.equal(s.events.filter(e=>e.id==='bell-greeting').length,1);
  step(s);assert.ok(!s.events.some(e=>e.id==='bell-greeting'),'the relic rings only once');
  assert.equal(s.player.y,niche.y);
  assert.ok(s.player.grounded&&s.checkpoint===1&&s.retries===0&&!s.finished);
  until(s,()=>s.retries===1,{right:true});
  assert.ok(s.checkpoint===1 && s.nicheFound);
  assert.equal(s.player.x,game.level.checkpoint.x);
  assert.equal(s.shots.length+s.stuck.length,0,'the old sector has no projectiles after retry');
  assert.equal(game.create().nicheFound,false,'a fresh crossing resets the discovery');
});

test('a standing throw from the casting step allows the complete route without an airborne throw',()=>{
  const s=atNiche(), perching=game.level.castingStep;
  step(s,{jump:true});
  until(s,()=>s.player.grounded,{jump:true});
  assert.equal(s.player.y,perching.y);
  step(s,{throw:true});
  until(s,()=>s.stuck.length===1);
  const height=s.stuck[0].y;
  step(s,{jump:true});
  until(s,()=>s.player.grounded,{jump:true});
  assert.equal(s.player.y,height);
  step(s);
  until(s,()=>s.nicheFound,()=>({right:s.player.x<game.level.niche.relicX,jump:true}));
  assert.equal(s.retries,0);
});

test('a knife never plants a step, and swapping after a spear release cannot change the airborne weapon',()=>{
  function cast(s) {
    step(s,{jump:true});
    until(s,()=>s.player.grounded,{jump:true});
    assert.equal(s.player.y,game.level.castingStep.y);
    step(s,{throw:true});
  }
  const knife=atNiche();
  step(knife);step(knife,{swap:true});
  cast(knife);
  assert.ok(knife.events.some(e=>e.id==='throw-knife'));
  until(knife,()=>!knife.shots.length);
  assert.equal(knife.stuck.length,0);

  const spear=checkpoint();
  wait(spear,9,{left:true});step(spear,{right:true});
  step(spear,{swap:true});
  wait(spear,4,{jump:true});
  step(spear,{jump:true,throw:true});
  assert.equal(spear.shots.length,1,'the released spear has yet to reach the wall');
  assert.equal(spear.stuck.length,0);
  step(spear,{swap:true});
  assert.equal(spear.weapon,'knife');
  until(spear,()=>spear.stuck.length===1);
});

test('a deliberate drop passes through two spear shafts embedded at the same height',()=>{
  const s=atNiche();
  step(s,{jump:true});
  until(s,()=>s.player.grounded,{jump:true});
  assert.equal(s.player.y,game.level.castingStep.y);
  step(s,{throw:true});wait(s,11);step(s,{throw:true});
  until(s,()=>s.stuck.length===2);
  const height=s.stuck[0].y;
  assert.equal(s.stuck[1].y,height);
  step(s,{jump:true});
  until(s,()=>s.player.grounded,{jump:true});
  assert.equal(s.player.y,height);
  step(s,{down:true});assert.equal(s.player.y,height);
  step(s,{down:true,jump:true});wait(s,2);
  assert.ok(!s.player.grounded&&s.player.y>height,'overlapping shafts act as one plane');
  until(s,()=>s.player.grounded);
  assert.equal(s.player.y,game.level.castingStep.y);
});

test('the original bell is still reachable without a spear or a visit to the niche',()=>{
  const s=game.create(),spans=game.level.platforms.filter(f=>f.x2<game.level.toadSpan.x1);
  until(s,()=>s.checkpoint===2,i=>({
    right:true,throw:i%13===0,jump:spans.some(f=>s.player.x>=f.x2-74&&s.player.x<f.x2+80)
  }),500);
  assert.equal(s.retries,0);
  assert.ok(!s.finished);
  assert.equal(s.weapon,'knife');
  assert.equal(s.nicheFound,false);
});
