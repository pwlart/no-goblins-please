// Exercise the real controls and read the state the WebGL renderer is presenting.
const assert=require('node:assert/strict');
const run=require('./vesper-browser-replay.cjs');

run('watch',async({page,stage,advance,activate,down,up,press,capture,open})=>{
  await open('watch');await page.reload();
  assert.equal(await page.locator('#mode-watch').getAttribute('aria-pressed'),'true');
  await activate('#glow');await stage.focus();
  assert.equal(await page.locator('#sound-enable').getAttribute('aria-pressed'),'false');
  await page.evaluate(()=>{
    const draw=VesperPlayArt.draw;
    VesperPlayArt.draw=(d,v)=>{window.watchFrame=v;return draw(d,v);};
  });
  const read=()=>page.evaluate(()=>{
    const s=window.watchFrame.playState,p=s.player,c=s.candle;
    return {x:p.x,y:p.y,crouch:p.crouched,quiet:p.sneaking,aim:p.throwAim,weapon:s.weapon,
      alert:c.alert,seen:s.watchSpotted,hit:s.watchChimeTick,done:s.finished,retries:s.retries,
      shots:s.shots.map(k=>({x:k.x,y:k.y,up:k.up,kind:k.kind}))};
  });
  const reset=async()=>{
    await activate('#restart-crossing');await stage.focus();await advance(2);
    assert.equal((await read()).hit,null);
  };
  await advance(2);
  assert.equal(await stage.getAttribute('data-practice-watch'),'true');
  for(const [weapon,aimKey] of [['knife','ArrowUp'],['spear','KeyW']]){
    await reset();
    if(weapon==='spear'){await press('KeyK');await advance();}
    await down('ArrowDown');await advance(2);
    const crouched=await read();assert.equal(crouched.weapon,weapon);assert.ok(crouched.crouch);
    await press('KeyJ');await advance();
    const low=await read(),shot=low.shots[0];
    assert.equal(low.aim,'low');assert.equal(shot.kind,weapon);assert.ok(!shot.up&&shot.y>low.y-30);
    await advance(2);const flight=(await read()).shots[0];
    assert.ok(flight.x>shot.x);assert.equal(flight.y,shot.y);
    await up('ArrowDown');await advance(15);
    const standing=await read();assert.ok(!standing.crouch&&standing.y===crouched.y,'crouching on the gallery cannot drop the player');
    await down(aimKey);await press('KeyJ');await advance();
    const aimed=await read();assert.equal(aimed.aim,'up');
    const vertical=aimed.shots.find(k=>k.up);assert.ok(vertical&&vertical.kind===weapon);
    await up(aimKey);
    for(let i=0;i<20&&(await read()).hit===null;i++)await advance();
    assert.ok((await read()).hit>0,'an upward '+weapon+' rings the overhead chime');
  }
  // Real simultaneous touch pointers use the same release latch as the hardware keyboard.
  await reset();
  await press('KeyK');await advance();
  await page.locator('.field-pad').scrollIntoViewIfNeeded();
  const points=[];
  for(const [i,name] of ['up','throw'].entries()){
    const b=await page.locator('[data-move="'+name+'"]').boundingBox();
    points.push({x:b.x+b.width/2,y:b.y+b.height/2,id:i+1});
  }
  const session=await page.context().newCDPSession(page);
  try{
    await session.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5});
    await session.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:points});
    await advance();const shot=await read();assert.equal(shot.aim,'up');assert.equal(shot.weapon,'spear');
    assert.ok(shot.shots.some(k=>k.kind==='spear'&&k.up));
    await session.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await advance(18);assert.ok((await read()).hit>0,'aiming and throwing work in one touch chord');
  }finally{await session.detach();}
  // Travel the same gallery twice. Four physics ticks per picture keep this test cheap on software GL.
  const routes=[];
  for(const slow of [false,true]){
    await reset();if(slow)await down('ShiftLeft');await down('ArrowRight');
    let state=await read(),ticks=0,sawWarning=false,sawAlert=false;
    const start=state.x;
    while(!state.done&&ticks<480){
      await advance(1,1000/15);ticks+=4;state=await read();
      if(state.alert==='suspicious')sawWarning=true;
      if(state.alert==='alert'&&!sawAlert){sawAlert=true;if(!slow)await capture();}
      assert.equal(state.retries,0,'both attempts use the same safe gallery');
    }
    await up('ArrowRight');if(slow)await up('ShiftLeft');
    assert.ok(state.done&&state.x>start+200);
    const notice=page.locator('#field-notice');
    assert.ok(await notice.isVisible(),'the gallery finish must explain why the world has stopped');
    assert.match(await notice.innerText(),/Gallery crossed/i);
    assert.equal(await page.locator('#death-report').isVisible(),false,'the guard raising an alarm is not a death');
    assert.equal(state.seen,!slow);
    if(!slow)assert.ok(sawWarning&&sawAlert,'running produces a warning before full alert');
    else assert.ok(!sawAlert,'the sentry never fully detects the quiet passage');
    routes.push({ticks,exit:state.x,label:await page.locator('#course-status').textContent()});
  }
  assert.ok(routes[1].ticks>routes[0].ticks*1.5);
  assert.ok(Math.abs(routes[0].exit-routes[1].exit)<6);
  assert.notEqual(routes[0].label,routes[1].label,'the two playtest outcomes are readable in silence');
  // Walk off the starting bank and stop in mid-air. Compare the report with the actual
  // player X before the fall and the new Y after respawn, even after several more frames.
  await open('play');await stage.focus();await advance(2);
  const spawn=await advance(0);assert.equal(spawn.retry,0);
  await down('ArrowRight');
  let falling=spawn;
  for(let i=0;i<24&&falling.x<545;i++)falling=await advance(1,1000/15);
  await up('ArrowRight');
  assert.ok(!falling.ground&&falling.x>520&&falling.x<614,'the courier left the bank on foot');
  let returned=falling;
  for(let i=0;i<16&&!returned.retry;i++)returned=await advance(1,1000/15);
  assert.equal(returned.retry,1);assert.deepEqual([returned.x,returned.y],[spawn.x,spawn.y]);
  const details=page.locator('#death-report'),summary=page.locator('#death-summary'),json=page.locator('#death-json');
  assert.ok(await details.isVisible());assert.equal(await details.evaluate(d=>d.open),false);
  assert.match(await page.locator('#field-notice').innerText(),/Last death/i);
  const label=await summary.innerText();assert.match(label,/fell|fall/i);
  await summary.focus();await press('Enter');assert.ok(await json.isVisible());
  const snap=JSON.parse(await json.innerText());
  // Exercise both clipboard outcomes without depending on the host clipboard or its permissions.
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
    writeText:async text=>{window.copiedDeath=text;}
  }}));
  await activate('#copy-death');
  assert.deepEqual(JSON.parse(await page.evaluate(()=>window.copiedDeath)),snap);
  await page.evaluate(()=>{navigator.clipboard.writeText=async()=>{throw Error('Clipboard unavailable');};});
  await activate('#copy-death');
  assert.deepEqual(JSON.parse(await page.evaluate(()=>window.getSelection().toString())),snap);
  assert.equal(snap.cause,'void-fall');assert.equal(snap.mode,'play');assert.equal(snap.retry,1);
  assert.equal(snap.position.x,falling.x);assert.ok(snap.position.y>630);
  assert.deepEqual(snap.respawn,{x:returned.x,y:returned.y});assert.equal(snap.source,null);
  for(const axis of ['x','y'])assert.ok((label.match(/-?\d+(?:\.\d+)?/g)||[]).some(n=>Math.abs(Number(n)-snap.position[axis])<1),'summary contains world '+axis);
  await advance(60);assert.deepEqual(JSON.parse(await json.innerText()),snap,'automatic respawn preserves the report');
  await activate('#restart-crossing');await advance(2);
  assert.equal((await advance(0)).retry,0);assert.equal(await details.isVisible(),false,'explicit restart clears the report');
  console.log('Verified aimed throws, two-finger input, both gallery finishes and a persistent report for a real fall.');
});
