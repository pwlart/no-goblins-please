// Take the low route with real keyboard events, including one fall after unlocking the bridge.
const assert=require('node:assert/strict');
const run=require('./vesper-browser-replay.cjs');

run('belfry',async({page,stage,advance,until,activate,down,up,press,capture,open})=>{
  await open('belfry');await page.reload();
  const mode=page.locator('#mode-belfry'),hint=page.locator('#chime-hint');
  assert.equal(await mode.getAttribute('aria-pressed'),'true');
  await activate('#glow');await stage.focus();await advance();
  assert.equal(await page.locator('#sound-enable').getAttribute('aria-pressed'),'false');
  const course=await page.evaluate(()=>{
    const l=VesperPlay.level,b=l.belfry;
    return {start:b.checkpoint.x,bridge:b.bridge,chime:b.chime,open:b.openTicks,finish:l.finish.x,
      banks:l.platforms.filter(f=>f.x1>=b.bridge.x2)};
  });
  const start=await advance(0);
  assert.ok(start.belfry&&start.phase==='spent'&&start.ground&&start.checkpoint===2);
  assert.equal(start.x,course.start);assert.equal(start.bridge,0);assert.ok(!start.finished);
  // Four physics ticks per rendered frame help a software WebGL driver cover the safe stretches.
  const march=async(x)=>{
    await down('ArrowRight');let a=await advance(0);
    for(let i=0;i<100&&a.x<x-26;i++)a=await advance(1,1000/15);
    await until('reach x='+x,s=>s.x>=x,8);await up('ArrowRight');
  };
  await march(course.chime.x-175);
  const mark=await advance(0);assert.ok(mark.ground&&mark.x<course.bridge.x1);
  assert.ok(await hint.isVisible(),'the game teaches the throw from safe ground');
  assert.match(await page.locator('#course-status').textContent(),/chime/i);
  // With the camera stationary, compare the actual deck's band over the gap before and after the strike.
  const deckPixels=()=>page.evaluate(({bridge,mark})=>{
    replay.advance(1,16.667);
    const stage=document.getElementById('stage'),c=document.createElement('canvas');
    c.width=240;c.height=15;
    const g=c.getContext('2d',{willReadFrequently:true});
    const origin=VesperPlay.cameraX({player:{x:mark}}),sx=stage.width/1280,sy=stage.height/560;
    g.drawImage(stage,(bridge.x1+20-origin)*sx,(bridge.y-4)*sy,c.width*sx,c.height*sy,0,0,c.width,c.height);
    return Array.from(g.getImageData(0,0,c.width,c.height).data);
  },{bridge:course.bridge,mark:mark.x});
  const gap=await deckPixels();
  await press('KeyX');
  const part=await until('a standing knife strikes the suspended chime',s=>s.struck&&s.bridge>0,45);
  assert.ok(part.bridge<course.open&&part.ground);assert.equal(await hint.isVisible(),false);
  await press('KeyP');const paused=await advance(0);
  assert.equal((await advance(20)).bridge,paused.bridge,'pausing holds the counterweight and bridge');
  await press('KeyP');
  await until('the deck spans the water',s=>s.bridge===course.open,course.open+8);
  const deck=await deckPixels();let changedColumns=0;
  for(let x=0;x<240;x++){
    let visible=false;
    for(let y=0;y<15&&!visible;y++){
      const i=4*(240*y+x);
      visible=Math.max(...[0,1,2].map(k=>Math.abs(deck[i+k]-gap[i+k])))>18;
    }
    if(visible)changedColumns++;
  }
  assert.ok(changedColumns>140,'visible bridge on the play plane with glow off: '+changedColumns+' of 240 columns');
  await march((course.bridge.x1+course.bridge.x2)/2);
  const midway=await advance(0);assert.ok(midway.ground&&midway.y===course.bridge.y&&midway.retry===0);
  await capture();

  // Walk off the far bank on purpose. The world must keep the deck that was just earned.
  await down('ArrowRight');
  const far=await until('walk onto the far bank',s=>s.x>=course.banks[0].x1+25);
  assert.ok(far.ground);await until('fall and return to the bell',s=>s.retry===1,150);await up('ArrowRight');
  const retry=await advance(0);
  assert.ok(retry.belfry&&retry.checkpoint===2&&retry.bridge===course.open&&retry.ground);
  assert.equal(retry.phase,'spent');assert.equal(retry.x,course.start);
  async function jump(from,onto){
    await march(from.x2-55);await down('ArrowRight');await down('Space');
    await until('land on the far lip at '+onto.x1,s=>s.ground&&s.x>=onto.x1,65);
    await up('Space');await up('ArrowRight');await advance();
  }
  await jump(course.banks[0],course.banks[1]);await jump(course.banks[1],course.banks[2]);
  await march(course.finish);
  const done=await advance(0);assert.ok(done.finished&&done.ground&&!done.token&&done.retry===1);
  await activate('#restart-crossing');const fresh=await advance();
  assert.ok(fresh.belfry&&!fresh.finished&&!fresh.struck&&fresh.bridge===0&&fresh.retry===0);
  assert.equal(fresh.x,course.start);
  console.log('Verified the direct start, visible bridge, physical crossing, persistent checkpoint and final bell offline.');
});
