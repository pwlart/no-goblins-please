// Confirm that the lit beacon changes the actual paving, then push a crate with public inputs.
const assert=require('node:assert/strict');
const run=require('./vesper-browser-replay.cjs');

async function checkpointPixels(page){
  return page.evaluate(()=>{
    const canvas=document.createElement('canvas');canvas.width=640;canvas.height=280;
    const gl=canvas.getContext('webgl',{alpha:false,antialias:false});if(!gl)throw Error('WebGL unavailable');
    try{
      const draw=makeVesperRenderer(gl),sim=VesperPlay,state=sim.create(),results=[];
      for(const [index,pos] of [sim.level.checkpoint,sim.level.belfry.checkpoint].entries()){
        // Vary only the active checkpoint. The camera, sky, actors and tick stay still.
        state.player.x=pos.x-100;state.ticks=120;
        const frame=checkpoint=>{
          state.checkpoint=checkpoint;
          draw(VesperScene.viewAt(2,{mode:'play',glow:false,playState:state,settings:{torchParticles:0}}));
          const pixels=new Uint8Array(4*canvas.width*canvas.height);
          gl.readPixels(0,0,canvas.width,canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
          return pixels;
        };
        const dormant=frame(0), lit=frame(index+1);
        const exposure=sim.lightAt(state,pos.x,pos.y-20), other=frame(index===0?2:1);
        const camera=sim.cameraX(state);let paving=0,sky=0,wrongBank=0;
        for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
          const i=4*((canvas.height-1-y)*canvas.width+x), dx=Math.abs((x+.5)*2+camera-pos.x),py=(y+.5)*2;
          const dr=lit[i]-dormant[i],dg=lit[i+1]-dormant[i+1],db=lit[i+2]-dormant[i+2];
          if(py<60&&(dr||dg||db))sky++;
          if(dx<12||dx>65||py<pos.y-7||py>pos.y+10)continue;
          if(dg>4&&dg>dr+2)paving++;
          if([0,1,2].some(k=>dormant[i+k]!==other[i+k]))wrongBank++;
        }
        results.push({paving,sky,wrongBank,exposure});
      }
      return results;
    }finally{gl.getExtension('WEBGL_lose_context')?.loseContext();}
  });
}

run('loading bay',async({page,stage,advance,open,down,up,capture})=>{
  await open('belfry');await page.reload();await stage.focus();await advance(2);
  for(const [i,m] of (await checkpointPixels(page)).entries()){
    assert.ok(m.paving>35,'checkpoint '+(i+1)+' lights the stone with afterglow off: '+JSON.stringify(m));
    assert.equal(m.sky,0);assert.equal(m.wrongBank,0,'only the current checkpoint lights the paving');
    assert.equal(m.exposure,0,'a checkpoint cannot reveal the courier to the candle');
  }
  const bay=await page.evaluate(()=>VesperPlay.level.loadingBay);
  const crate=()=>stage.evaluate(el=>Number(el.dataset.crateX));
  assert.equal(await crate(),bay.startX);
  const travel=async(label,check,limit=85)=>{
    let state=await advance(0);
    for(let i=0;i<limit&&!check(state);i++)state=await advance(1,1000/30);
    assert.ok(check(state),label+' '+JSON.stringify(state));return state;
  };
  // Land to the left of the crate so the same directional control nudges it across the platform.
  await down('Space');await down('ArrowRight');
  await travel('jump towards the loading platform',s=>s.x>=bay.floor.x1+20);
  await up('ArrowRight');
  await travel('land on the loading platform',s=>s.ground&&s.y===bay.floor.y);
  await up('Space');await advance();await down('ArrowRight');
  const stop=bay.floor.x2-bay.width/2;
  for(let n=0;n<65&&(await crate())<stop;n++)await advance(1,1000/15);
  await up('ArrowRight');await advance();
  const parked=await crate();
  assert.equal(parked,stop,'push the crate up to the end of its rails');
  assert.ok(parked-bay.width/2<=bay.gap.x1&&parked+bay.width/2>=bay.gap.x2,'the lid spans the missing boards');
  await down('Space');await down('ArrowRight');
  await travel('jump over the left side of the crate',s=>s.x>=parked-4);
  await up('ArrowRight');
  await travel('stand on the parked crate',s=>s.ground&&s.y===bay.floor.y-bay.height);
  assert.equal(await crate(),parked,'climbing does not shift grounded cargo');
  await up('Space');await advance();await down('Space');await down('ArrowRight');
  await travel('reach the loft',s=>s.x>=bay.loft.x1+15);
  await up('ArrowRight');
  const top=await travel('land above the loading bay',s=>s.ground&&s.y===bay.loft.y);
  await up('Space');
  assert.equal(top.retry,0);assert.equal(await stage.getAttribute('data-loft-reached'),'true');
  await capture();
  console.log('Verified both checkpoint lights, the shaded far bank, and a keyboard climb via the movable crate.');
});
