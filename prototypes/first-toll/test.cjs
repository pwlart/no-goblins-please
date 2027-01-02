const test = require('node:test');
const assert = require('node:assert/strict');
const R = require('../colour-bell/src/rules.js');
const {make, tick, cue, demo, retry, lessons} = require('./src/course.js');

function run(s, frames, input = {}) {
  const events = [];
  for (let n = 0; n < frames; n++) {
    tick(s, typeof input === 'function' ? input(s,n) : input);
    events.push(...s.world.ev.map(e => e.t));
  }
  return events;
}
function until(s, predicate, keys = demo, limit = 60 * 45) {
  const seen = new Set();
  for (let i=0; i<limit; i++) {
    if (predicate(s)) return seen;
    const hint = cue(s);
    assert.ok(hint.text && hint.help, hint.id);
    seen.add(hint.id);
    tick(s, keys(s));
    assert.ok(Number.isFinite(s.world.h.x) && Number.isFinite(s.world.h.y));
    assert.ok(s.world.tank.every(n => n >= 0 && n <= 3));
  }
  assert.fail('Stuck in room '+s.room+' at '+s.world.h.x+' on '+cue(s).id);
}
test('a reader can take a full minute at every entrance', () => {
  for (let room=1; room<=9; room++) {
    const s = make(room);
    run(s,3600);
    assert.equal(s.world.st.hits,0);
    assert.equal(s.world.st.doom,0);
    assert.equal(s.world.h.x,s.world.start);
    assert.equal(s.retries,0);
    assert.ok(!s.done);
  }
});
test('running left alone never solves a lesson after Awakening', () => {
  for(let i=2;i<=9;i++) {
    const s=make(i);
    run(s,900,{mv:-1});
    assert.ok(!s.done, 'skipped '+i);
  }
});
test('a missed jump resets just Broken Stairs', () => {
  const s=make(2);
  until(s,s=>cue(s).id==='gap');
  until(s,s=>s.retries===1,()=>({mv:-1}));
  assert.equal(s.room,2);
  assert.equal(s.world.h.x,s.world.start);
  assert.ok(!s.world.below);
});
test('throwing away from the target cannot count as a hit', () => {
  const s=make(3);
  tick(s,{mv:1,throw:true});
  run(s,20); tick(s,{throw:true}); run(s,90);
  assert.equal(s.world.s.st,'home');
  assert.ok(!s.solved);
});
test('one drain, one charge, one spent colour, refill after a miss', () => {
  const s=make(5);
  until(s,s=>s.world.tank[1]>0);
  run(s,160,{pull:true});
  assert.equal(s.world.tank[1],1);
  run(s,45,{mv:1});
  tick(s,{throw:true}); run(s,60); tick(s,{throw:true}); run(s,110);
  assert.ok(!s.solved);
  assert.equal(s.world.tank[1],0);
  until(s,s=>s.done);
});
test('white cannot move time and a wrong selection can be corrected', () => {
  const s=make(9);
  tick(s,{ping:true}); run(s,120);
  assert.equal(s.world.era,R.NOW);
  assert.equal(s.checkpoint,0);
  const t=make(8);
  until(t,s=>s.world.tank[1] && s.world.tank[3]);
  assert.equal(t.world.col,3);
  tick(t,{sel:1});
  assert.equal(t.world.col,0);
  until(t,s=>s.done);
});
test('actual wave has to reach the stones, and safe landings persist after retry', () => {
  const s=make(9);
  until(s,s=>s.world.era===R.THEN);
  assert.ok(!R.spanOn(s.world,s.world.spans[0]));
  assert.equal(s.checkpoint,0);
  until(s,s=>s.checkpoint===1);
  retry(s);
  assert.equal(s.world.era,R.THEN);
  assert.equal(s.checkpoint,1);
  assert.ok(R.shut(s.world,s.world.gates[0]));
  until(s,s=>s.checkpoint===2);
  retry(s);
  assert.equal(s.world.era,R.NOW);
  assert.equal(s.checkpoint,2);
  until(s,s=>s.done);
  assert.equal(s.world.era,R.DEAD);
});
test('all nine examples finish with ordinary controls and no retries', () => {
  assert.equal(lessons.length,9);
  for (let i=1;i<=9;i++) {
    const s=make(i), steps=until(s,s=>s.done);
    assert.ok(s.solved);
    assert.equal(s.retries,0,'room '+i);
    assert.equal(s.world.st.hits,0,'room '+i);
    if(i===2) assert.ok(steps.has('gap'));
    if(i===3) assert.ok(steps.has('recall'));
    if(i===4) assert.equal(s.world.st.kills,1);
    if(i===8) assert.ok(steps.has('chooseRed') && steps.has('chooseBlue'));
    if(i===9) assert.equal(s.world.st.times,3);
  }
});
test('a first throw has time to hit before a recall is suggested', () => {
  for(const room of [4,5]) {
    const s=make(room);
    until(s,s=>['fight','fire'].includes(cue(s).id));
    tick(s,{throw:true});
    assert.notEqual(cue(s).key,'K');
    run(s,75);
    if(room===4) assert.equal(s.world.st.kills,1);
    else assert.ok(s.world.thorns[0].hot);
  }
});
test('all three colours can ring the great bell from a stationary checkpoint', () => {
  const s=make(9);
  for (const [cp,age] of [R.THEN,R.NOW,R.DEAD].entries()) {
    assert.equal(s.checkpoint,cp);
    if(cp) retry(s);
    tick(s,{pull:true});
    assert.equal(cue(s).id,'toll'+(cp+1));
    tick(s,{ping:true});
    run(s,150);
    assert.equal(s.world.era,age);
    until(s,s=>s.checkpoint>cp||s.done,()=>({mv:-1}),200);
  }
  assert.ok(s.done);
});
test('ice cannot be banked by letting it melt before crossing', () => {
  for (const room of [7,8]) {
    const s=make(room);
    until(s,s=>cue(s).id==='pass');
    run(s,375);
    assert.equal(s.world.axe.frz,0);
    run(s,140,{mv:-1});
    assert.ok(s.world.h.x>=s.world.axe.x+225);
    assert.equal(s.retries,0);
    until(s,s=>s.done);
  }
});
test('the offline page is reproducible and both games parse', () => {
  const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
  const html=fs.readFileSync(path.join(__dirname,'first-toll.html'),'utf8').replace(/\r\n/g,'\n');
  assert.ok(html===require('./build.cjs')(),'Rebuild with node build.cjs');
  assert.doesNotMatch(html.slice(0,html.indexOf('<script')),/<(?:link|script|img|iframe)\b[^>]*(?:src|href)=/i);
  const scripts=Array.from(html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g),m=>m[1]);
  assert.equal(scripts.length,3);
  const [shared,channel,tutorial]=scripts;
  const [shell,main]=JSON.parse(channel);
  assert.ok(shell.includes('/*CODE*/'));
  assert.equal((shared.match(/data:image\/webp;base64,/g)||[]).length,3);
  new vm.Script(shared+'\n'+tutorial);
  new vm.Script(shared+'\n'+main);
  const channelPage=shell.replace('/*CODE*/',()=>shared+'\n'+main);
  const original=fs.readFileSync(path.join(__dirname,'../colour-bell/colour-bell.html'),'utf8').replace(/\r\n/g,'\n');
  assert.ok(channelPage===original,'The embedded channel differs from the original release');
});
test('the jump also works after stopping to read at the gap', () => {
  const s=make(2);
  until(s,s=>cue(s).id==='gap');
  run(s,180);
  tick(s,{jump:true,mv:-1});
  run(s,90,{mv:-1});
  assert.equal(s.retries,0);
  assert.ok(s.solved);
});
