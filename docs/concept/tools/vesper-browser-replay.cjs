// Shared offline WebGL harness. Test cases use real controls; only the animation clock is driven.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {createRequire}=require('node:module');
const {pathToFileURL}=require('node:url');
const {parseArgs}=require('node:util');
const {chromium}=createRequire(path.resolve(__dirname,'../../../prototypes/first-level/package.json'))('playwright');

function installClock(){
  let now=performance.now(),next=0;
  const queue=new Map(),lengths=[];
  window.requestAnimationFrame=fn=>{queue.set(++next,fn);return next;};
  window.cancelAnimationFrame=id=>queue.delete(id);
  const start=AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start=function(...args){
    lengths.push(this.buffer?.length);return start.apply(this,args);
  };
  window.replay={lengths,advance(n,dt){
    for(let i=0;i<n;++i){
      now+=dt;
      for(const [id,fn] of [...queue])if(queue.delete(id))fn(now);
    }
    const d=document.getElementById('stage').dataset;
    const number=k=>d[k]===undefined?null:Number(d[k]);
    return {x:number('playerX'),y:number('playerY'),ground:d.grounded==='true',retry:number('retries'),
      checkpoint:number('checkpoint'),weapon:d.weapon,stuck:number('stuck'),found:d.nicheFound==='true',finished:d.finished==='true',
      phase:d.toadState,targetX:number('toadTargetX'),targetY:number('toadTargetY'),toadX:number('toadX'),toadY:number('toadY'),
      practice:d.practiceToad==='true',belfry:d.practiceBelfry==='true',struck:d.bridgeStruck==='true',
      bridge:number('bridgeTicks'),token:d.bellToken==='true'};
  }};
}
async function check(browser,file,screenshot,checks){
  const ctx=await browser.newContext({offline:true,reducedMotion:'no-preference',viewport:{width:1100,height:800}});
  const remote=[],errors=[];
  ctx.on('request',r=>{if(/^(https?|wss?):/i.test(r.url()))remote.push(r.url());});
  try{
    const page=await ctx.newPage();page.setDefaultTimeout(7500);
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(installClock);
    const open=async mode=>{await page.goto(pathToFileURL(path.resolve(file)).href+'#'+mode);};
    await open('play');
    const stage=page.locator('#stage');
    assert.equal(await page.locator('#fallback').isVisible(),false,'WebGL must initialise');
    const dt60=16.667; // Just over one 60 Hz simulation tick, independent of IEEE remainder rounding.
    const advance=async(n=1,dt=dt60)=>{
      if(n<=12)return page.evaluate(([n,dt])=>replay.advance(n,dt),[n,dt]);
      // Pace long artificial frame bursts on CI's software GPU. The fixed clock
      // still advances exactly n frames, and the next DOM read sees a responsive page.
      let state;
      while(n>0){
        const count=Math.min(n,12);
        state=await page.evaluate(([count,dt])=>{
          const current=replay.advance(count,dt);
          document.getElementById('stage').getContext('webgl').finish();
          return current;
        },[count,dt]);
        n-=count;
      }
      return state;
    };
    const until=async(label,predicate,limit=120)=>{
      let s=await advance(0);
      for(let i=0;i<limit&&!predicate(s);i++)s=await advance();
      assert.ok(predicate(s),label+' '+JSON.stringify(s));return s;
    };
    const activate=async selector=>{
      await page.locator(selector).focus();await page.keyboard.press('Enter');
    };
    const capture=async()=>{
      if(!screenshot)return;
      // Preserve the actual frame before a browser discards its canvas back buffer.
      const image=await page.evaluate(dt=>{replay.advance(1,dt);return document.getElementById('stage').toDataURL('image/png');},dt60);
      const png=Buffer.from(image.split(',')[1],'base64');assert.ok(png.length>5000,'non-empty game view');
      await fs.mkdir(path.dirname(path.resolve(screenshot)),{recursive:true});await fs.writeFile(screenshot,png);
    };
    const down=k=>page.keyboard.down(k),up=k=>page.keyboard.up(k),press=k=>page.keyboard.press(k);
    await checks({page,stage,advance,until,activate,down,up,press,capture,open});
    assert.deepEqual(errors,[],'no uncaught page errors');assert.deepEqual(remote,[],'entire course works offline');
  }finally{await ctx.close();}
}
module.exports=function run(label,checks){
  const {values}=parseArgs({options:{file:{type:'string'},screenshot:{type:'string'}}});
  (async()=>{
    const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,
      args:['--use-gl=angle','--use-angle=swiftshader-webgl','--enable-unsafe-swiftshader']});
    try{await check(browser,values.file||path.join(__dirname,'../demos/vesper-lines/index.html'),values.screenshot,checks);}
    finally{await browser.close();}
  })().catch(err=>{
    if(process.env.GITHUB_ACTIONS)console.error('::error title=Vesper '+label+' check::'+
      String(err.stack||err).replaceAll('%','%25').replaceAll('\r','%0D').replaceAll('\n','%0A'));
    console.error(err);process.exitCode=1;
  });
};
