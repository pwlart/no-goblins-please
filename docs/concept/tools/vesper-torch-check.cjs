// Exercise a real offline torch throw. Compare identical presented frames so the
// moving sky, guard and camera cannot masquerade as light on nearby materials.
const assert=require('node:assert/strict');
const run=require('./vesper-browser-replay.cjs');

async function lightPixels(page){
  return page.evaluate(()=>{
    const view=window.torchView,s=view.playState,light=VesperPlay.torchLight(s);
    if(!light||view.glow)throw Error('Expected a burning torch with afterglow off');
    const {gallery}=VesperPlay.level.watch;
    const floor=VesperPlay.level.platforms.find(p=>p.x1<=gallery.x1&&p.x2>=gallery.x2);
    const canvas=document.createElement('canvas');canvas.width=960;canvas.height=420;
    const gl=canvas.getContext('webgl',{alpha:false,antialias:false});if(!gl)throw Error('WebGL unavailable');
    window.torchProbe=true;
    try{
      const draw=makeVesperRenderer(gl),read=v=>{
        draw(v);const bytes=new Uint8Array(canvas.width*canvas.height*4);
        gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,bytes);return bytes;
      };
      // Removing decorative particles leaves the moving emitter and the world's light intact.
      const scene={...view,settings:{...view.settings,torchParticles:0}}, lit=read(scene);
      const dark=read({...scene,playState:{...s,torch:null}});
      const smoky=read({...scene,settings:{...scene.settings,torchParticles:1}});
      const marks={wood:0,stone:0,sky:0,hole:0,holeTotal:0,shadow:0,shadowTotal:0,vfx:0};
      const camera=view.offset(1),scale=1280/canvas.width;
      for(let py=0;py<canvas.height;py++)for(let px=0;px<canvas.width;px++){
        const wx=(px+.5)*scale+camera,y=(py+.5)*scale,dx=Math.abs(wx-light.x);
        const i=4*((canvas.height-1-py)*canvas.width+px);
        const r=lit[i]-dark[i],g=lit[i+1]-dark[i+1],b=lit[i+2]-dark[i+2];
        if(y<55&&(r||g||b))marks.sky++;
        if(Math.abs(lit[i]-smoky[i])>=3||Math.abs(lit[i+1]-smoky[i+1])>=3||Math.abs(lit[i+2]-smoky[i+2])>=3)marks.vfx++;
        const dist=Math.hypot(dx,y-light.y);
        if(dx<35||dist>light.radius*.90)continue; // Skip the flame, handle and any near-field halo.
        const warm=r>=5&&r>b+2;
        if(warm&&wx>gallery.x1+8&&wx<gallery.x2-8&&y>=gallery.y-3&&y<=gallery.y+7)marks.wood++;
        if(warm&&wx>floor.x1+8&&wx<floor.x2-8&&y>=floor.y-6&&y<floor.y)marks.stone++;
        // The visible face catches light. Immediately behind the opaque masonry it cannot pass.
        if(wx>floor.x1+8&&wx<floor.x2-8&&y>=floor.y+25&&y<=floor.y+48){
          marks.shadowTotal++;if(r||g||b)marks.shadow++;
        }
        // Look through the unoccupied space between the upper walk and the paving.
        if(wx>gallery.x1+30&&wx<gallery.x2-30&&y>=gallery.y+24&&y<=gallery.y+37&&
          Math.abs(wx-s.candle.x)>68&&Math.abs(wx-s.player.x)>60){
          marks.holeTotal++;if(r||g||b)marks.hole++;
        }
      }
      return marks;
    }finally{window.torchProbe=false;gl.getExtension('WEBGL_lose_context')?.loseContext();}
  });
}

run('torch',async({page,stage,advance,open,activate,down,press,up,capture})=>{
  await open('torch');await page.reload();
  assert.equal(await page.locator('#mode-torch').getAttribute('aria-pressed'),'true');
  await activate('#glow');await stage.focus();await advance();
  assert.equal(await page.locator('#sound-enable').getAttribute('aria-pressed'),'false');
  await page.evaluate(()=>{
    const draw=VesperPlayArt.draw;
    VesperPlayArt.draw=(d,v)=>{if(!window.torchProbe)window.torchView=v;return draw(d,v);};
  });
  const state=()=>page.evaluate(()=>{
    const s=window.torchView.playState,t=s.torch,l=VesperPlay.torchLight(s),c=s.candle;
    return {tick:s.ticks,x:s.player.x,y:s.player.y,weapon:s.weapon,practice:s.practiceTorch,
      finished:s.finished,spotted:s.watchSpotted,lured:s.torchLured,retries:s.retries,known:c.lastKnownX,sense:c.sense,investigate:c.investigateTicks,
      exposure:s.exposure,light:l,torch:t&&{x:t.x,y:t.y,phase:t.phase,remaining:t.remaining}};
  });
  await advance(2);const start=await state();
  assert.ok(start.practice&&!start.torch);assert.equal(start.exposure,0);
  assert.match(await page.locator('#course-status').innerText(),/torch|light|flame|shadow/i);
  await down('KeyF');await advance(5);const early=await state();
  assert.ok(early.torch?.phase==='flight'&&early.torch.x>start.x&&early.light.power>0);
  assert.equal(early.weapon,start.weapon);assert.ok(early.exposure>0,'the nearby courier is lit by the thrown torch');
  const first=await lightPixels(page);
  assert.ok(first.wood>20,'the flying torch must warm wood well beyond the flame: '+JSON.stringify(first));
  assert.equal(first.sky,0,'the distant sky is unchanged');
  await press('KeyP');const paused=await state();await advance(15);
  assert.deepEqual(await state(),paused,'pausing holds the torch, light and patrol');
  await press('KeyP');await up('KeyF');await stage.focus();
  let landed;
  for(let i=0;i<30;i++){
    await advance(1,1000/15);landed=await state();if(landed.torch?.phase==='burn')break;
  }
  assert.ok(landed.torch?.phase==='burn'&&landed.torch.x>early.torch.x+100);
  await advance(2);const atBell=await state();
  assert.ok(atBell.investigate>0&&Math.abs(atBell.known-atBell.torch.x)<8,'the guard investigates the torch landing');
  assert.ok(atBell.exposure<early.exposure,'the stationary courier dims as the torch moves away');
  assert.equal(atBell.retries,0);
  const light=await lightPixels(page);
  assert.ok(light.wood>40&&light.stone>15,'standing torch relights wood and stone: '+JSON.stringify(light));
  assert.ok(light.holeTotal>20&&light.hole<light.holeTotal*.2,'the background through the boards stays dark: '+JSON.stringify(light));
  assert.ok(light.shadowTotal>20&&light.shadow===0,'stone casts a local shadow: '+JSON.stringify(light));
  assert.equal(light.sky,0);assert.ok(light.vfx>12,'particle density changes actual fire or smoke pixels');
  await capture();
  // Four physics ticks per picture while the torch burns, with a final single-tick fade sample.
  for(let i=0;i<100&&(await state()).torch?.remaining>15;i++)await advance(1,1000/15);
  const dying=await state();assert.ok(dying.light&&dying.light.power>0&&dying.light.power<atBell.light.power);
  await advance(5,1000/15);const out=await state();assert.ok(!out.light&&!out.torch);
  assert.equal(out.exposure,0);assert.equal(out.weapon,start.weapon);
  const touch=page.locator('[data-move="torch"]');
  await touch.scrollIntoViewIfNeeded();const box=await touch.boundingBox();
  const client=await page.context().newCDPSession(page);
  try{
    await client.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
    await client.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:box.x+box.width/2,y:box.y+box.height/2,id:1}]});
    await client.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
    await advance();assert.ok((await state()).torch?.phase==='flight','a quick touch can cast a fresh torch after burnout');
  }finally{await client.detach();}
  // Same starting position and throw. Compare a courier immediately following the flame
  // with one who waits for the sentry to investigate the landing before sneaking past.
  for(const wait of [false,true]){
    await activate('#restart-crossing');await stage.focus();await advance(2);
    await press('KeyF');await advance();
    let s=await state();
    if(wait){
      for(let i=0;i<30&&s.torch?.phase!=='burn';i++){await advance(1,1000/15);s=await state();}
      assert.equal(s.torch?.phase,'burn');
    }
    await down('ShiftLeft');await down('ArrowRight');
    for(let i=0;i<60&&!s.finished;i++){await advance(1,1000/15);s=await state();}
    await up('ArrowRight');await up('ShiftLeft');
    assert.ok(s.finished&&s.lured&&s.retries===0,'reach the same exit past a distracted candle');
    assert.equal(s.spotted,!wait,'following the flame at once reveals the courier');
    assert.ok(await page.locator('#field-notice').isVisible(),'show the rehearsal outcome on the stage');
    assert.match(await page.locator('#field-notice').innerText(),/Gallery crossed/i);
    assert.equal(await page.locator('#death-report').isVisible(),false,'a lit courier can raise the alarm and still finish alive');
    assert.match(await page.locator('#course-status').innerText(),wait?/drew the candle away/i:/raised the alarm/i);
  }
  console.log('Verified moving light on wood and stone, cast shadow, untouched scenery, adjustable particles, two stealth outcomes, pause and burnout.');
});
