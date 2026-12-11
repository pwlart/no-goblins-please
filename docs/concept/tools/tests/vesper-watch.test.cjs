// Fixed-tick playtest. Reach every shot and encounter through the same controls as the player.
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../../demos/vesper-lines/play-input.js');
require('../../demos/vesper-lines/level-data.js');
require('../../demos/vesper-lines/monsters.js');
require('../../demos/vesper-lines/play.js');
const game=globalThis.VesperPlay;
const step=(s,input={})=>game.step(s,input);
function until(s,done,input={},budget=400){
  for(let n=0;n<budget&&!done();++n)step(s,typeof input==='function'?input(n):input);
  assert.ok(done(),JSON.stringify({tick:s.ticks,x:s.player.x,y:s.player.y,guard:s.candle,retries:s.retries}));
}
function wait(s,n,input={}){for(let i=0;i<n;++i)step(s,input);}
function equip(s,weapon){if(s.weapon!==weapon)step(s,{swap:true});assert.equal(s.weapon,weapon);}
function threw(s,weapon){return s.events.filter(e=>e.id==='throw-'+weapon);}

test('Up or W aims independently of movement and a J throw, with either Shift key',()=>{
  for(const [up,shift] of [['ArrowUp','ShiftLeft'],['KeyW','ShiftRight']]){
    const keys=VesperInput.create();
    for(const key of [up,shift,'KeyD','KeyJ'])keys.press(key);
    const first=keys.sample();assert.ok(first.up&&first.sneak&&first.right&&first.throw&&!first.jump);
    keys.release('KeyJ');
    assert.ok(!keys.sample().throw&&keys.sample().up&&keys.sample().sneak);
    keys.clear();assert.ok(!Object.values(keys.sample()).some(Boolean));
  }
});

for(const weapon of ['knife','spear']){
  test(weapon+' stays low when thrown from a crouch and returns to chest height after standing',()=>{
    const s=game.create();equip(s,weapon);const floor=s.player.y;
    step(s,{throw:true});assert.equal(threw(s,weapon).length,1);const normal=s.shots[0].y;
    wait(s,60,{down:true});assert.ok(s.player.grounded&&s.player.y===floor);
    step(s,{down:true,throw:true});const low=s.shots[0],x0=low.x,y0=low.y;
    assert.ok(y0>normal+12&&y0<floor,'a distinct horizontal release above the paving');
    wait(s,4,{down:true});assert.ok(low.x>x0);assert.equal(low.y,y0);
    wait(s,60);step(s,{throw:true});assert.equal(s.shots[0].y,normal);
  });

  test('an upward '+weapon+' keeps its world-space line while the courier jumps and runs underneath',()=>{
    for(const direction of ['left','right']){
      const s=game.create();equip(s,weapon);
      step(s,{[direction]:true,jump:true,up:true,throw:true});
      assert.equal(threw(s,weapon).length,1);assert.equal(s.shots.length,1);assert.ok(!s.player.grounded);
      const shot=s.shots[0],px=s.player.x,x=shot.x,y=shot.y;
      wait(s,5,{[direction]:true,jump:true,throw:true});
      assert.ok(Math.abs(s.player.x-px)>15&&s.shots.includes(shot));
      assert.equal(shot.x,x);assert.ok(shot.y<y-25,'the projectile continues straight up after releasing Up');
      for(let n=0;n<30;n++){
        step(s,{throw:true});assert.equal(threw(s,weapon).length,0,'held throw cannot release a second weapon');
      }
    }
  });

  test('an upward '+weapon+' stops at the underside of solid stone without creating a floating platform',()=>{
    const s=game.create(),n=game.level.niche;equip(s,weapon);
    until(s,()=>s.player.x>=game.level.platforms[0].x2-55,{right:true});
    until(s,()=>s.player.x>=n.relicX,{right:true,jump:true});
    until(s,()=>s.player.grounded);const floor=s.player.y;assert.ok(floor>n.bottom&&s.retries===0);
    step(s,{up:true,throw:true});assert.equal(threw(s,weapon).length,1);
    let impact=false;
    for(let i=0;i<15;++i){
      if(s.events.some(e=>(e.id==='debris-stone'||e.id==='hit-censer')&&Math.abs(e.y-n.bottom)<=1))impact=true;
      step(s);
    }
    assert.ok(impact,'stone contact happens on the underside');
    assert.equal(s.shots.length,0);assert.equal(s.stuck.length,0);
  });
}

test('Down holds a crouch on the narrow starting shelf until a fresh Jump requests a drop',()=>{
  const s=game.create(),shelf=game.level.shelves[0];
  until(s,()=>s.player.x>=(shelf.x1+shelf.x2)/2,{right:true});
  step(s,{jump:true});until(s,()=>s.player.grounded,{jump:true});
  assert.equal(s.player.y,shelf.y);
  wait(s,16,{down:true});assert.ok(s.player.grounded&&s.player.y===shelf.y);
  step(s,{down:true,jump:true});assert.ok(!s.player.grounded&&s.player.y>shelf.y);
  until(s,()=>s.player.grounded);assert.ok(s.player.y>shelf.y);assert.equal(s.retries,0);
});

test('quiet walking changes ground speed immediately without also forcing a low throw',()=>{
  const s=game.create(),x=s.player.x;wait(s,12,{right:true});const normal=s.player.x-x,mid=s.player.x;
  wait(s,12,{right:true,sneak:true});const quiet=s.player.x-mid;
  assert.ok(quiet>0&&quiet<normal*.8);
  step(s,{right:true,sneak:true,throw:true});const offered=s.shots[0].y;
  const running=game.create();step(running,{right:true,throw:true});assert.equal(running.shots[0].y,offered);
  const end=s.player.x;wait(s,12,{right:true});assert.ok(Math.abs((s.player.x-end)-normal)<1e-8);
});

test('the two weapons can ring the optional bell above the watch loft; neutral throws miss it',()=>{
  for(const weapon of ['knife','spear']){
    const s=game.create({practiceWatch:true});equip(s,weapon);
    assert.ok(s.practiceWatch&&s.player.grounded);
    assert.equal(s.watchChimeTick,null);
    step(s,{throw:true});wait(s,65);assert.equal(s.watchChimeTick,null,'horizontal throw stays level');
    step(s,{up:true,throw:true});const launch=s.ticks;
    until(s,()=>Number.isInteger(s.watchChimeTick),{},24);
    assert.ok(s.watchChimeTick>=launch&&s.watchChimeTick===s.ticks);
    assert.equal(s.shots.length,0);
    assert.ok(s.events.some(e=>e.id==='bell-greeting'&&e.x===game.level.watch.chime.x));
  }
});

test('the same loft can be crossed by an unheard walker or an alerted runner without touching the candle',()=>{
  for(const sneak of [false,true]){
    const s=game.create({practiceWatch:true}),w=game.level.watch;
    assert.ok(s.practiceWatch&&s.candle.alert==='unaware'&&s.player.y===w.gallery.y);
    let noticed=false,warned=false,wakes=0,steps=0;
    while(!s.finished&&steps++<600){
      step(s,{right:true,sneak});
      if(s.candle.alert==='suspicious')warned=true;
      if(s.candle.alert==='alert')noticed=true;
      wakes+=s.events.filter(e=>e.id==='enemy-wake').length;
    }
    assert.ok(s.finished&&s.player.x>=w.exit.x&&s.player.grounded);
    assert.equal(s.retries,0);assert.equal(s.candle.hp,2);
    assert.equal(s.watchSpotted,!sneak);assert.equal(noticed,!sneak);
    if(!sneak){assert.ok(warned,'a warning precedes the full alarm');assert.equal(wakes,1);}
    else assert.equal(wakes,0);
  }
});

test('the candle settles when the runner stops above it, without erasing the practice verdict',()=>{
  const s=game.create({practiceWatch:true});
  until(s,()=>s.candle.alert==='alert',{right:true});
  assert.ok(s.candle.awareness>0&&s.watchSpotted&&!s.finished);
  step(s,{sneak:true});assert.ok(s.candle.awareness>0,'pressing Shift cannot erase an alarm');
  until(s,()=>s.candle.alert==='unaware'&&s.candle.awareness===0,{},480);
  assert.ok(s.watchSpotted&&!s.finished&&s.retries===0);
});

test('Shift gives no invisibility when approaching the candle in open sight at floor level',()=>{
  const s=game.create({practiceWatch:true});
  // Leave the loft at its quiet end; meet the approaching patrol on its own level.
  step(s,{down:true,jump:true});
  until(s,()=>s.player.grounded);
  assert.equal(s.player.y,game.level.platforms[2].y);
  let saw=false;
  for(let n=0;n<230&&!saw&&!s.retries;n++){
    step(s,{right:true,sneak:true});
    saw=s.candle.sense==='seen'&&s.candle.alert==='alert';
  }
  assert.ok(saw,'the candle can see the courier before its body makes contact');
  assert.equal(s.retries,0);
});

test('on solid paving a crouch shortens the body at the feet and releases when Down is lifted',()=>{
  const s=game.create(),p=s.player,y=p.y,standing=p.bodyHeight;
  step(s,{down:true});assert.ok(p.crouched&&p.grounded);
  assert.ok(p.bodyHeight<standing-10&&p.y===y);
  step(s);assert.ok(!p.crouched&&p.grounded);assert.equal(p.bodyHeight,standing);assert.equal(p.y,y);
});

test('a nearby throw can give away a quiet walker on the watch loft',()=>{
  const s=game.create({practiceWatch:true});
  until(s,()=>Math.abs(s.player.x-s.candle.x)<75,{right:true,sneak:true});
  assert.equal(s.candle.alert,'unaware');assert.equal(s.watchSpotted,false);
  step(s,{sneak:true,up:true,throw:true});
  assert.equal(threw(s,'knife').length,1); // The overhead practice bell was left behind.
  let heard=s.candle.sense==='heard'&&s.candle.alert!=='unaware';
  for(let n=0;n<45&&!heard;n++){
    step(s,{sneak:true});
    heard=s.candle.sense==='heard'&&s.candle.alert!=='unaware';
  }
  assert.ok(heard,'the throw gives an audible clue although the player has stopped walking');
  assert.equal(s.retries,0);assert.equal(s.candle.hp,2);
});

test('the optional quiet route is also reachable in the normal crossing',()=>{
  const s=game.create(),near=game.level.platforms.slice(0,2),w=game.level.watch;
  until(s,()=>s.player.x>=1230&&s.player.grounded,()=>({
    right:true,jump:near.some(f=>s.player.x>=f.x2-74&&s.player.x<f.x2+80)
  }));
  step(s,{jump:true,right:true});
  until(s,()=>s.player.grounded&&s.player.y===w.gallery.y,
    ()=>({jump:true,right:s.player.x<w.start.x}));
  until(s,()=>s.player.x>=w.exit.x,{sneak:true,right:true});
  assert.equal(s.candle.hp,2);assert.equal(s.watchSpotted,false);assert.equal(s.retries,0);
  assert.equal(s.finished,false,'the full route continues to the roost and the eastern bell tower');
});

test('shooting upwards can interrupt the real gargoyle as it dives overhead',()=>{
  for(const weapon of ['knife','spear']){
    const s=game.create({practiceToad:true}),hp=s.toad.hp,mark=s.player.x+185;
    // Keep walking briefly after the warning fixes the target, then stand just beyond it.
    step(s,{right:true,swap:weapon==='spear'});until(s,()=>s.player.x>=mark,{right:true});
    const lead=weapon==='knife'?29:23;
    until(s,()=>s.toad.phase==='dive'&&Math.abs(s.player.x-s.toad.x)<=lead);
    assert.ok(s.player.grounded&&s.toad.y<s.player.y-s.player.bodyHeight);
    step(s,{up:true,throw:true});assert.equal(threw(s,weapon).length,1);
    until(s,()=>s.toad.hp<hp,{},15);
    assert.equal(s.toad.phase,'recover');assert.equal(s.retries,0);assert.equal(s.shots.length,0);
  }
});
