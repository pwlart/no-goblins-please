// Fixed-tick playtest. Every encounter, hit, landing and retry uses ordinary player input.
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('../../demos/vesper-lines/level-data.js');
require('../../demos/vesper-lines/monsters.js');
require('../../demos/vesper-lines/play.js');
const game=globalThis.VesperPlay;

function step(s,input={}){game.step(s,input);}
function until(s,predicate,input={},limit=900){
  const events=[];
  for(let n=0;n<limit&&!predicate();n++){
    step(s,typeof input==='function'?input(n):input);
    for(const cue of s.events)events.push(cue.id);
  }
  assert.ok(predicate(),'playtest stopped at '+JSON.stringify(
    {x:s.player.x,y:s.player.y,checkpoint:s.checkpoint,retries:s.retries,finished:s.finished}));
  return events;
}
function ticks(s,n,input={}){for(let i=0;i<n;++i)step(s,input);}
const right={right:true};
const originalBell=2640; // The landmark from the player-approved four-span crossing.
function approachFromWest(s){
  const gaps=game.level.platforms.slice(0,3);
  return until(s,()=>s.player.x>=originalBell,()=>({
    right:true,throw:s.candle.hp>0&&s.ticks%13===0,
    jump:gaps.some(f=>s.player.x>=f.x2-74&&s.player.x<f.x2+80)
  }));
}

test('the first bell saves the full crossing and leaves the new district open',()=>{
  const s=game.create();approachFromWest(s);
  assert.equal(s.retries,0);
  assert.equal(s.checkpoint,2);
  assert.equal(s.finished,false);
  assert.ok(s.events.some(e=>e.id==='lantern-lift'&&e.x===originalBell),'the second checkpoint sounds at the original bell');
  until(s,()=>s.player.x>originalBell+50,right);
  assert.ok(game.level.finish.x>originalBell+1500,'a substantial district lies beyond the old bell');
});

test('the short gargoyle practice still ends at its original bell',()=>{
  const s=game.create({practiceToad:true});
  const events=until(s,()=>s.finished,right);
  assert.equal(s.retries,0);assert.ok(Math.abs(s.player.x-originalBell)<10);
  assert.equal(events.filter(id=>id==='bell-greeting').length,1);
});

test('belfry practice starts beside the original bell with the toad encounter behind it',()=>{
  const s=game.create({practiceBelfry:true});
  assert.equal(s.checkpoint,2);assert.equal(s.finished,false);assert.equal(s.toad.phase,'spent');
  assert.ok(s.player.grounded&&Math.abs(s.player.x-originalBell)<120);
  ticks(s,300);assert.equal(s.toad.phase,'spent');assert.equal(s.retries,0);
});

function approachChime(s){
  const b=game.level.belfry;
  // Stay a full courier's stride back from the lip. The chime is shown at chest height.
  until(s,()=>s.player.x>=b.bridge.x1-100,right);
  assert.ok(s.player.grounded&&s.player.x<b.bridge.x1-60);
  assert.equal(s.bridgeTicks,0);assert.equal(game.bridgeSurface(s),null);
}
function ring(s,weapon='knife'){
  const b=game.level.belfry;
  if(s.weapon!==weapon)step(s,{swap:true});
  assert.equal(s.weapon,weapon);
  // A floor shot is sufficient, without a jump or a walk over the void.
  step(s,{throw:true});
  assert.ok(s.events.some(e=>e.id==='throw-'+weapon));
  until(s,()=>s.bridgeTicks>0,{},70);
  assert.ok(s.events.some(e=>e.id==='bell-greeting'&&e.x===b.chime.x));
  assert.equal(s.shots.length,0,'the bronze catches the incoming projectile');
}
function openFromPractice(weapon){
  const s=game.create({practiceBelfry:true});
  approachChime(s);ring(s,weapon);
  until(s,()=>s.bridgeTicks===game.level.belfry.openTicks,{},120);
  return s;
}
for(const weapon of ['knife','spear']) test('a grounded '+weapon+' strike opens one permanent crossing',()=>{
  const b=game.level.belfry,s=game.create({practiceBelfry:true});
  approachChime(s);ring(s,weapon);
  let edge=b.bridge.x1;
  while(s.bridgeTicks<b.openTicks){
    const deck=game.bridgeSurface(s);
    assert.equal(deck.x1,b.bridge.x1);assert.equal(deck.y,b.bridge.y);
    assert.ok(deck.x2>=edge&&deck.x2<b.bridge.x2,'the extending surface grows from the near bank');
    edge=deck.x2;step(s);
    assert.ok(s.ticks<800,'the extended bridge must lock');
  }
  assert.equal(game.bridgeSurface(s).x2,b.bridge.x2);
  assert.ok(s.events.some(e=>e.id==='hit-censer'),'the mechanism announces the locked deck');
  step(s,{throw:true});ticks(s,100);
  assert.equal(s.bridgeTicks,b.openTicks,'a second hit does not reopen the gap');
  let landings=0;
  until(s,()=>s.player.x>=b.bridge.x2+20,()=>{
    if(s.player.x>b.bridge.x1+20&&s.player.x<b.bridge.x2-20){
      assert.ok(s.player.grounded);assert.equal(s.player.y,b.bridge.y);landings++;
    }
    return right;
  });
  assert.ok(landings>10);assert.equal(s.retries,0);
});

test('missing the chime leaves an uncrossable void and a nearby retry',()=>{
  const b=game.level.belfry,s=game.create({practiceBelfry:true}),origin={x:s.player.x,y:s.player.y};
  approachChime(s);
  until(s,()=>s.player.y<origin.y-65,{jump:true});
  step(s,{jump:true,throw:true});assert.ok(s.events.some(e=>e.id==='throw-knife'));
  // The blade crosses the switch's x coordinate above its bronze face.
  until(s,()=>s.shots.some(k=>k.x>b.chime.x),{},50);
  ticks(s,80);assert.equal(s.bridgeTicks,0);assert.equal(game.bridgeSurface(s),null);
  // Take off as late as possible on the same bank and hold jump throughout the arc.
  until(s,()=>!s.player.grounded,right);step(s,{right:true,jump:true});
  assert.ok(s.player.vy<0,'the grace window still permits a full running jump');
  until(s,()=>s.retries===1,{right:true,jump:true});
  assert.equal(s.checkpoint,2);assert.equal(s.toad.phase,'spent');
  assert.deepEqual({x:s.player.x,y:s.player.y},origin);assert.equal(s.bridgeTicks,0);
});
test('a later fall keeps the activated deck and the second checkpoint',()=>{
  const b=game.level.belfry,s=openFromPractice('knife');
  until(s,()=>s.retries===1,right);
  assert.equal(s.checkpoint,2);assert.equal(s.toad.phase,'spent');assert.equal(s.finished,false);
  assert.ok(Math.abs(s.player.x-b.checkpoint.x)<8);
  assert.equal(game.bridgeSurface(s).x2,b.bridge.x2);
  until(s,()=>s.player.x>b.bridge.x2+10,right);
  assert.equal(s.retries,1,'return across the same deployed bridge without another throw');
});

function lowerRoute(s){
  const farBanks=game.level.platforms.filter(f=>f.x1>=game.level.belfry.bridge.x2).slice(0,-1);
  // Hold a running jump from the visible lip of each bank, releasing before the next approach.
  const inputs=()=>({right:true,jump:farBanks.some(f=>s.player.x>=f.x2-55&&s.player.x<f.x2+112)});
  const heard=until(s,()=>s.finished,inputs);
  assert.ok(heard.includes('bell-greeting'));
  assert.ok(s.player.grounded&&s.player.x>=game.level.finish.x);
  assert.equal(s.tokenFound,false,'the upper-gallery token is optional');
}
test('ordinary inputs reach the district exit from practice and after a continuous full crossing',()=>{
  for(const practice of [true,false]){
    const s=game.create({practiceBelfry:practice});
    if(!practice){approachFromWest(s);assert.equal(s.checkpoint,2);assert.ok(!s.finished);}
    approachChime(s);ring(s);
    until(s,()=>s.bridgeTicks===game.level.belfry.openTicks);
    lowerRoute(s);assert.equal(s.retries,0);
  }
});

test('the upper gallery rewards three held jumps and saves the token after a fall',()=>{
  const b=game.level.belfry,s=openFromPractice('spear');
  until(s,()=>s.player.x>=b.gallery[0].x1-35,right);
  for(const shelf of b.gallery){
    const target=shelf===b.gallery.at(-1)?b.token.x:(shelf.x1+shelf.x2)/2;
    step(s,{jump:true,right:true});
    until(s,()=>s.player.grounded&&s.player.y===shelf.y,
      ()=>({jump:true,right:s.player.x<target}),95);
    until(s,()=>s.player.x>=target,right);
    step(s); // release before the next jump
  }
  assert.ok(s.tokenFound,'the token is within reach on the upper route');
  until(s,()=>s.retries===1,right);
  assert.equal(s.checkpoint,2);assert.equal(s.tokenFound,true);
  assert.equal(game.bridgeSurface(s).x2,b.bridge.x2);
});

test('pressing Down on the broad deployed deck keeps both feet on it',()=>{
  const b=game.level.belfry,s=openFromPractice('knife');
  until(s,()=>s.player.x>(b.bridge.x1+b.bridge.x2)/2,right);
  assert.ok(s.player.grounded&&s.player.y===b.bridge.y);
  for(let i=0;i<60;i++){
    step(s,{down:i%12<8});
    assert.ok(s.player.grounded,'the deck is as safe to crouch on as the adjoining stone');
    assert.equal(s.player.y,b.bridge.y);
  }
  until(s,()=>s.player.x>b.bridge.x2+16,right);
  assert.equal(s.retries,0);
  // The same crouch is safe on the narrow gallery. Add a fresh jump to drop through it.
  until(s,()=>s.player.x>=(b.gallery[0].x1+b.gallery[0].x2)/2,right);
  step(s,{jump:true});until(s,()=>s.player.grounded,{jump:true});
  assert.equal(s.player.y,b.gallery[0].y);
  step(s,{down:true});assert.ok(s.player.grounded&&s.player.y===b.gallery[0].y);
  step(s,{down:true,jump:true});assert.ok(!s.player.grounded&&s.player.y>b.gallery[0].y);
});
test('repeated strikes during and after extension produce exactly one chime and one deck lock',()=>{
  const b=game.level.belfry,s=game.create({practiceBelfry:true});
  approachChime(s);
  let releases=0,strikes=0,locks=0;
  for(let i=0;i<180;i++){
    step(s,{throw:i%15===0});
    for(const cue of s.events){
      if(cue.id==='throw-knife')releases++;
      if(cue.id==='bell-greeting'&&cue.x===b.chime.x)strikes++;
      if(cue.id==='hit-censer')locks++;
    }
  }
  assert.ok(releases>=6,'several separate blades really reached the bronze');
  assert.equal(strikes,1);assert.equal(locks,1);
  assert.equal(s.bridgeTicks,b.openTicks);
});
