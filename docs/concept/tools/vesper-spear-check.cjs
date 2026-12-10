// Visit the spear niche through public keyboard controls with a deterministic animation clock.
const assert=require('node:assert/strict');
const run=require('./vesper-browser-replay.cjs');

run('spear',async({page,stage,advance,until,activate,down,up,press,capture})=>{
  const meter=page.locator('#frame-meter');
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
  assert.match(await page.locator('#field-notice').innerText(),/checkpoint.*active/i,'announce the checkpoint as the courier crosses it');

  // First land on the little casting step. A standing throw from here hits the vertical wall.
  await down('Space');await advance();
  const casting=await until('land on the casting step',s=>s.ground&&s.y<379);
  assert.ok(!casting.found&&casting.stuck===0);
  await up('Space');await advance();await press('KeyX');
  await until('spear sticks to stone',s=>s.stuck===1,16);
  await down('Space');await advance();
  const perch=await until('land on the projecting shaft',s=>s.stuck===1&&s.ground&&s.y<casting.y);
  assert.ok(!perch.found&&perch.retry===0);
  const releases=await page.evaluate(()=>replay.lengths.filter(n=>n===VesperBank.clips['throw-spear'].frames).length);
  assert.equal(releases,1,'one player release produces one live MAM spear sound');
  await capture();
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
  console.log('Verified a keyboard crossing from spawn to the optional niche, the real spear sound, and 30/120 Hz frame telemetry across pause and resume.');
});
