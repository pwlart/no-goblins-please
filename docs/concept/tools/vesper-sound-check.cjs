// Exercise actual offline Web Audio output and local FLAC playback in a fresh browser tab.
const assert=require('node:assert/strict');
const {followDev}=require('./vesper-dev-helper.cjs');
module.exports=async function checkSound(context,target){
  const page=followDev(await context.newPage());
  const errors=[],remote=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',req=>{if(/^https?:/i.test(req.url()))remote.push(req.url());});
  try{
    await page.setViewportSize({width:800,height:640});
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.addInitScript(()=>{
      const stats=window.vesperAudioProbe={starts:[],peak:0};
      const connect=AudioNode.prototype.connect, start=AudioBufferSourceNode.prototype.start;
      AudioNode.prototype.connect=function(...args){
        const result=connect.apply(this,args);
        if(args[0]===this.context.destination && !stats.meter){
          const meter=this.context.createAnalyser();
          meter.fftSize=2048;connect.call(this,meter);stats.meter=meter;
          const values=new Float32Array(meter.fftSize);
          setInterval(()=>{
            meter.getFloatTimeDomainData(values);
            for(const v of values)stats.peak=Math.max(stats.peak,Math.abs(v));
          },12);
        }
        return result;
      };
      AudioBufferSourceNode.prototype.start=function(...args){
        stats.starts.push(this.buffer?.length);return start.apply(this,args);
      };
    });
    await page.goto(target + '#action');
    const button=page.locator('#sound-enable'), play=page.locator('#play-toggle');
    assert.equal(await button.getAttribute('aria-pressed'),'false');
    assert.ok(await page.evaluate(()=>[...document.querySelectorAll('audio')].every(e=>e.paused) && !vesperAudioProbe.meter),'no autoplay');
    await page.locator('.sound-library > summary').click();await page.locator('#sound-choice').selectOption('blast-grenade');
    await page.locator('#audition-sound').click();
    await page.waitForFunction(()=>vesperAudioProbe.starts.includes(VesperBank.clips['blast-grenade'].frames) && vesperAudioProbe.peak>.003);
    assert.equal(await button.getAttribute('aria-pressed'),'true');
    assert.equal(await play.locator('.verb').innerText(),'Play','audition is isolated from playing score');
    assert.equal(await page.locator('#music-action').evaluate(m=>m.paused),true);
    await page.locator('#scrub').evaluate(s=>{s.value=4.4;s.dispatchEvent(new Event('input',{bubbles:true}));});
    await play.click();
    await page.waitForFunction(()=>vesperAudioProbe.starts.includes(VesperBank.clips['throw-knife'].frames));
    await page.waitForFunction(()=>{const m=document.querySelector('#music-action');return !m.paused && m.readyState>=2 && m.duration>24;});
    const from=await page.locator('#music-action').evaluate(m=>m.currentTime);
    await page.waitForFunction(t=>document.querySelector('#music-action').currentTime>t+.08,from);
    await page.locator('#music-level').evaluate(s=>{s.value=0;s.dispatchEvent(new Event('input',{bubbles:true}));});
    assert.ok(await page.locator('#music-action').evaluate(m=>m.muted));
    await page.locator('#music-level').evaluate(s=>{s.value=35;s.dispatchEvent(new Event('input',{bubbles:true}));});
    await page.locator('#mode-greeting').click();
    await page.waitForFunction(()=>{const m=document.querySelector('#music-greeting');return !m.paused && m.readyState>=2 && Math.abs(m.duration-30)<.02;});
    assert.equal(await page.locator('#music-action').evaluate(m=>m.paused),true);
    await button.click();assert.equal(await button.getAttribute('aria-pressed'),'false');
    assert.ok(await page.evaluate(()=>[...document.querySelectorAll('audio')].every(e=>e.paused)));
    assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);
    console.log('Verified silent entry, audible audition, synchronised throw, both offline scores and mute.');
  }finally{await page.close();}
};
