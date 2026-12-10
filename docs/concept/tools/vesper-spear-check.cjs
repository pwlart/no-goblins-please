// Play the optional niche through public keyboard controls in a real, offline WebGL context.
// Only the animation driver is replaced so that a held input lasts the same number of frames on any display.
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const {createRequire}=require('node:module');
const {pathToFileURL}=require('node:url');
const {parseArgs}=require('node:util');
const {chromium}=createRequire(path.resolve(__dirname,'../../../prototypes/first-level/package.json'))('playwright');
const {values}=parseArgs({options:{file:{type:'string'},screenshot:{type:'string'}}});

async function check(browser,file){
  const ctx=await browser.newContext({offline:true,reducedMotion:'no-preference',viewport:{width:1100,height:800}});
  const remote=[],errors=[];
  ctx.on('request',r=>{if(/^(https?|wss?):/i.test(r.url()))remote.push(r.url());});
  try{
    const page=await ctx.newPage();page.setDefaultTimeout(7500);
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{
      let now=performance.now(),next=0;
      const queue=new Map(),lengths=[];
      window.requestAnimationFrame=fn=>{queue.set(++next,fn);return next;};
      window.cancelAnimationFrame=id=>queue.delete(id);
      const start=AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start=function(...args){
        lengths.push(this.buffer?.length);return start.apply(this,args);
      };
      window.spearCheck={lengths,advance(n,dt){
        for(let i=0;i<n;++i){
          now+=dt;
          for(const [id,fn] of [...queue]){
            if(queue.delete(id))fn(now);
          }
        }
        const d=document.getElementById('stage').dataset;
        return {x:Number(d.playerX),y:Number(d.playerY),ground:d.grounded==='true',retry:Number(d.retries),
          checkpoint:Number(d.checkpoint),weapon:d.weapon,stuck:Number(d.stuck),found:d.nicheFound==='true'};
      }};
    });
    await page.goto(pathToFileURL(path.resolve(file)).href+'#play');
    const stage=page.locator('#stage'),meter=page.locator('#frame-meter');
    assert.equal(await page.locator('#fallback').isVisible(),false,'WebGL must initialise');
    const dt60=16.667; // Just over one 60 Hz simulation tick, independent of IEEE remainder rounding.
    const advance=(n=1,dt=dt60)=>page.evaluate(([n,dt])=>spearCheck.advance(n,dt),[n,dt]);
    const until=async(label,predicate,limit=120)=>{
      let s=await advance(0);
      for(let i=0;i<limit&&!predicate(s);i++)s=await advance();
      assert.ok(predicate(s),label+' '+JSON.stringify(s));return s;
    };
    const activate=async selector=>{
      await page.locator(selector).focus();await page.keyboard.press('Enter');
    };
    const down=k=>page.keyboard.down(k),up=k=>page.keyboard.up(k),press=k=>page.keyboard.press(k);
    const read=()=>meter.evaluate(m=>({state:m.dataset.state,fps:m.dataset.fps,interval:m.dataset.frameMs,
      work:m.dataset.workMs,text:m.textContent}));
    const expectRate=async(hz)=>{
      const m=await read();
      assert.equal(m.state,'live');assert.ok(Math.abs(Number(m.fps)-hz)<1,JSON.stringify(m));
      assert.ok(Math.abs(Number(m.interval)-1000/hz)<.4,JSON.stringify(m));
      assert.ok(Number.isFinite(Number(m.work))&&Number(m.work)>=0,'measured synchronous work must be finite');
      assert.doesNotMatch(m.text,/\bCPU\s*[:=]?\s*[\d.]+\s*%/i);
    };
    const pressure=page.locator('#toggle-pressure'),pressureText=page.locator('#cpu-state');
    assert.equal(await pressure.getAttribute('aria-pressed'),'false','pressure monitoring is opt-in');
    assert.equal(await pressureText.isVisible(),false);
    assert.doesNotMatch(await pressureText.textContent(),/[\d.]+\s*%/);
    assert.equal((await advance()).weapon,'knife');
    await advance(38,1000/30);await expectRate(30);
    await stage.focus();await press('KeyP');
    const paused=await read();
    assert.equal(paused.state,'paused');assert.equal(paused.fps,undefined);
    await advance(12,1000);assert.deepEqual(await read(),paused,'background time cannot create fresh samples');
    await press('KeyP');assert.equal((await read()).state,'sampling');
    await advance(155,1000/120);await expectRate(120);
    await activate('#toggle-meter');assert.equal((await read()).state,'hidden');
    await activate('#toggle-meter');assert.equal((await read()).state,'sampling');

    await activate('#sound-enable');
    await page.waitForFunction(()=>document.getElementById('sound-enable').getAttribute('aria-pressed')==='true',
      null,{polling:25});
    await stage.focus();await press('KeyK');await advance();
    assert.equal((await advance()).weapon,'spear');
    await down('ArrowRight');await until('approach first gap',s=>s.x>=465);
    await down('Space');await until('reach the checkpoint and stop beside the niche',s=>s.ground&&s.x>=815&&s.checkpoint===1);
    await up('Space');await up('ArrowRight');await advance();

    // First land on the little casting step. A standing throw from here hits the vertical wall.
    await down('Space');await advance();
    const casting=await until('land on the casting step',s=>s.ground&&s.y<379);
    assert.ok(!casting.found&&casting.stuck===0);
    await up('Space');await advance();await press('KeyX');
    await until('spear sticks to stone',s=>s.stuck===1,16);
    await down('Space');await advance();
    const perch=await until('land on the projecting shaft',s=>s.stuck===1&&s.ground&&s.y<casting.y);
    assert.ok(!perch.found&&perch.retry===0);
    const releases=await page.evaluate(()=>spearCheck.lengths.filter(n=>n===VesperBank.clips['throw-spear'].frames).length);
    assert.equal(releases,1,'one player release produces one live MAM spear sound');
    if(values.screenshot){
      // Capture immediately after painting. The WebGL canvas may discard its back buffer when JS yields.
      const image=await page.evaluate(()=>{spearCheck.advance(1,16.667);return document.getElementById('stage').toDataURL('image/png');});
      const png=Buffer.from(image.split(',')[1],'base64');assert.ok(png.length>5000,'non-empty game view');
      await fs.mkdir(path.dirname(path.resolve(values.screenshot)),{recursive:true});await fs.writeFile(values.screenshot,png);
    }
    await up('Space');await advance();
    await down('Space');await down('ArrowRight');
    await until('move across the top of the niche',s=>s.x>=905);
    await up('ArrowRight');
    const niche=await until('land and collect the niche token',s=>s.ground&&s.found);
    await up('Space');
    assert.ok(niche.y<perch.y&&niche.checkpoint===1&&niche.retry===0,'new ledge above shaft, no retry');
    // A second load exercises a browser without the optional API, independently of CI hardware.
    await page.addInitScript(()=>Object.defineProperty(window,'PressureObserver',{configurable:true,value:undefined}));
    await page.reload();
    assert.ok(await pressure.isDisabled(),'the optional observer may be missing on a playable browser');
    assert.match(await pressure.textContent(),/unavailable/i);
    assert.equal(await pressureText.isVisible(),false);
    assert.equal((await advance(5)).weapon,'knife','no system metrics permission is needed to play');
    assert.deepEqual(errors,[],'no uncaught page errors');assert.deepEqual(remote,[],'entire course works offline');
    console.log('Verified a keyboard crossing from spawn to the optional niche, the real spear sound, and 30/120 Hz frame telemetry across pause and resume.');
  }finally{await ctx.close();}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,
    args:['--use-gl=angle','--use-angle=swiftshader-webgl','--enable-unsafe-swiftshader']});
  try{await check(browser,values.file||path.join(__dirname,'../demos/vesper-lines/index.html'));}
  finally{await browser.close();}
})().catch(err=>{
  if(process.env.GITHUB_ACTIONS)console.error('::error title=Vesper spear check::'+
    String(err.stack||err).replaceAll('%','%25').replaceAll('\r','%0D').replaceAll('\n','%0A'));
  console.error(err);process.exitCode=1;
});
