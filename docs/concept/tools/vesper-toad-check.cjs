// Take the ordinary crossing and its single-encounter shortcut using keyboard input.
const assert=require('node:assert/strict');
const run=require('./vesper-browser-replay.cjs');

async function warningPixels(page){
  // Use the presented frame twice. The reference omits only the gargoyle and its target marks.
  return page.evaluate(()=>{
    const view=window.presentedCrossing, s=view.playState,t=s.toad;
    if(t.phase!=='windup'||view.glow)throw Error('Expected the muted, unlit warning frame');
    const canvas=document.createElement('canvas');canvas.width=960;canvas.height=420;
    const gl=canvas.getContext('webgl',{alpha:false,antialias:false});if(!gl)throw Error('WebGL unavailable');
    try{
      const draw=makeVesperRenderer(gl),read=frame=>{
        draw(frame);const bytes=new Uint8Array(canvas.width*canvas.height*4);
        gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,bytes);return bytes;
      };
      const actual=read(view);
      const ref=read({...view,playState:{...s,toad:{...t,phase:'dead',ticks:1000}}});
      function changed(x,y,hw,hh){
        const scale=canvas.width/1280,cx=x-view.offset(1);let n=0,minX=Infinity,maxX=-Infinity;
        for(let py=Math.max(0,Math.floor((y-hh)*scale));py<Math.min(canvas.height,(y+hh)*scale);py++)
          for(let px=Math.max(0,Math.floor((cx-hw)*scale));px<Math.min(canvas.width,(cx+hw)*scale);px++){
            const i=4*((canvas.height-1-py)*canvas.width+px);
            if(Math.max(...[0,1,2].map(c=>Math.abs(actual[i+c]-ref[i+c])))>24){
              n++;minX=Math.min(px,minX);maxX=Math.max(px,maxX);
            }
          }
        return {count:n,width:n?maxX-minX+1:0};
      }
      const floor=VesperPlay.level.toadSpan;
      return {pose:changed(t.x,t.y-9,70,53),target:changed(t.targetX,floor.y,50,12)};
    }finally{gl.getExtension('WEBGL_lose_context')?.loseContext();}
  });
}

run('toad',async({page,stage,advance,until,activate,down,up,press,capture,open})=>{
  const message=page.locator('#dive-warning');
  const muted=()=>page.locator('#sound-enable').getAttribute('aria-pressed');
  await activate('#glow');assert.equal(await page.locator('#glow').getAttribute('aria-pressed'),'false');
  assert.equal(await muted(),'false','the visual warning must work in silence');
  await page.evaluate(()=>{
    const original=VesperPlayArt.draw;
    VesperPlayArt.draw=(draw,view)=>{window.presentedCrossing=view;return original(draw,view);};
  });
  await stage.focus();await advance();
  assert.equal((await advance()).phase,'statue');await down('ArrowRight');
  const approach=x=>until('approach x='+x,s=>s.x>=x);
  const gap=async(x,land)=>{
    await approach(x);await down('Space');await until('land past '+x,s=>s.x>=land&&s.ground);await up('Space');
  };
  await gap(465,740);
  await gap(981,1240);
  await approach(1390);await up('ArrowRight');
  for(let i=0;i<3;i++){await press('KeyX');await advance(15);}
  assert.equal((await advance(0)).phase,'statue','the checkpoint and candle do not trigger this encounter');
  await down('ArrowRight');await gap(1640,1840);await up('ArrowRight');
  const lock=await until('warn the arriving courier',s=>s.phase==='windup',70);
  assert.equal(lock.retry,0);assert.equal(lock.checkpoint,1);assert.equal(lock.targetX,lock.x);
  assert.ok(await message.isVisible(),'the written warning appears with the wind-up');
  // Move visibly off the mark. The target must stay put for the remainder of the warning.
  await down('ArrowRight');const away=await advance(20);await up('ArrowRight');
  assert.ok(away.x-lock.x>95);assert.equal(away.phase,'windup');assert.equal(away.targetX,lock.targetX);
  const marks=await warningPixels(page);
  assert.ok(marks.pose.count>45&&marks.pose.width>30,'a distinct winged silhouette must remain visible '+JSON.stringify(marks));
  assert.ok(marks.target.count>10&&marks.target.width>24,'both sides of the target mark must stay visible '+JSON.stringify(marks));
  const held=await advance(28);assert.equal(held.phase,'windup','the warning lasts at least 0.8 seconds');
  assert.equal(held.targetX,lock.targetX);assert.equal(held.targetY,lock.targetY);assert.equal(held.retry,0);
  await capture();
  const dive=await until('release the dive',s=>s.phase==='dive',24);
  assert.equal(await message.isVisible(),false,'the early warning ends at release');
  assert.equal(dive.targetX,lock.targetX);assert.equal(dive.targetY,lock.targetY);
  await until('rise out of the missed dive',s=>s.phase==='spent',220);
  assert.equal((await advance(185)).phase,'spent','staying in the encounter cannot trigger a second dive');
  await down('ArrowRight');const bell=await until('ring the checkpoint bell after a dodge',s=>s.checkpoint===2,220);await up('ArrowRight');
  assert.equal(bell.retry,0);assert.ok(!bell.finished,'the original bell now opens the next district');

  await open('toad');await page.reload();await stage.focus();const start=await advance();
  assert.ok(start.practice&&start.phase==='statue','the direct link practises this same roost');
  assert.equal(await muted(),'false');await down('ArrowRight');await until('step into the dive lane',s=>s.x>=1850);
  await up('ArrowRight');const warning=await until('warn in practice',s=>s.phase==='windup');
  await until('commit in practice',s=>s.phase==='dive');assert.equal(warning.targetX,warning.x);
  const retry=await until('standing on the locked mark costs a retry',s=>s.retry===1,90);
  assert.ok(retry.practice&&retry.ground&&retry.phase==='statue');assert.equal(retry.x,start.x);
  console.log('Verified a single locked dive, visible pose and target with glow off and audio muted, a clean handover to Belfry Reach, and a stationary hit and retry in practice.');
});
