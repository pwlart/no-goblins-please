const test = require('node:test');
const assert = require('node:assert/strict');
require('../../demos/vesper-lines/frame-meter.js');
const fresh = () => globalThis.VesperFrameMeter.create();
const near = (a,b) => assert.ok(Math.abs(a-b) < 1e-8, `expected ${b}, got ${a}`);

test('the display measures actual RAF deliveries at 30, 60 and 120 Hz', () => {
  for (const hz of [30,60,120]) {
    const meter=fresh(), readings=[];
    for (let frame=0; frame<=2*hz; frame++) {
      const row=meter.sample(1000*frame/hz,1.25);
      if (row) readings.push(row);
    }
    assert.equal(readings.length,4,'refresh twice per second');
    for (const r of readings) {
      near(r.fps,hz); near(r.frameMs,1000/hz); near(r.workMs,1.25);
    }
  }
});

test('one slow frame counts in full and work belongs to the interval beginning at its callback', () => {
  const meter=fresh();
  for (const [at,work] of [[0,2],[10,4],[30,6],[150,70]]) assert.equal(meter.sample(at,work),null);
  const r=meter.sample(550,1);
  near(r.frameMs,550/4); near(r.fps,4000/550); near(r.workMs,(2+4+6+70)/4);
  const hitch=meter.sample(2550,2);
  near(hitch.frameMs,2000); near(hitch.fps,.5); near(hitch.workMs,1);
});

test('pause and resume discard previous counters, even after a partial reporting window', () => {
  const meter=fresh();
  meter.sample(200,24); meter.sample(400,31); meter.reset();
  for (let i=0;i<5;i++) assert.equal(meter.sample(85000+i*100,3),null);
  const r=meter.sample(85500,3);
  near(r.fps,10); near(r.frameMs,100); near(r.workMs,3);
});

test('a suspend-sized unexplained gap starts a fresh window but measured long work remains visible', () => {
  const meter=fresh();
  meter.sample(1800,3); meter.sample(1950,2);
  assert.equal(meter.sample(61950,2),null);
  for (let i=1;i<5;i++) assert.equal(meter.sample(61950+i*100,1),null);
  const warm=meter.sample(62450,20000);
  near(warm.fps,10); near(warm.workMs,1.2);
  const long=meter.sample(82455,2);
  near(long.frameMs,20005); near(long.workMs,20000);
});

test('a bad or repeated timestamp cannot manufacture a frame', () => {
  const meter=fresh();
  meter.sample(0,6); meter.sample(100,4);
  assert.equal(meter.sample(100,80),null);
  const r=meter.sample(500,3);
  near(r.fps,4); near(r.workMs,5);
  assert.equal(meter.sample(NaN,1),null);
  assert.equal(meter.sample(350,2),null);
  const clean=meter.sample(850,1);
  near(clean.fps,2); near(clean.workMs,2);
});

function pressureHost(sources={knownSources:['cpu']}, observe=()=>Promise.resolve()) {
  const calls=[];
  class Observer {
    constructor(notify) { this.notify=notify; this.closed=false; calls.push(this); }
    observe(source,options) { this.source=source; return observe(source,options); }
    disconnect() { this.closed=true; }
  }
  Object.assign(Observer,sources);
  return {env:{isSecureContext:true,PressureObserver:Observer},calls};
}

test('CPU pressure is opt-in and unavailable without a secure, CPU-capable observer', async () => {
  for (const env of [{isSecureContext:true}, {...pressureHost().env,isSecureContext:false},
    pressureHost({knownSources:[]}).env, pressureHost({supportedSources:['thermals']}).env]) {
    const seen=[], p=VesperFrameMeter.cpuPressure(s=>seen.push(s),env);
    assert.equal(p.available,false);
    assert.deepEqual(seen,[]); await p.start();
    assert.deepEqual(seen,['unavailable']); p.stop();
  }
});

test('accepts only recognised CPU pressure categories, including the legacy source-list spelling', async () => {
  const {env,calls}=pressureHost({supportedSources:['cpu']});
  const seen=[], p=VesperFrameMeter.cpuPressure(s=>seen.push(s),env);
  assert.equal(p.available,true);
  assert.equal(calls.length,0); assert.deepEqual(seen,[]);
  await p.start(); await p.start();
  assert.equal(calls.length,1); assert.equal(calls[0].source,'cpu');
  assert.deepEqual(seen,['waiting']);
  calls[0].notify([{source:'cpu',state:'serious'},{source:'cpu',state:'fair'},{source:'thermals',state:'critical'}]);
  calls[0].notify([{source:'cpu',state:77}]); calls[0].notify([]);
  assert.deepEqual(seen,['waiting','fair']);
  p.stop(); p.stop();
  assert.equal(calls[0].closed,true);
  calls[0].notify([{source:'cpu',state:'nominal'}]);
  assert.deepEqual(seen,['waiting','fair']);
});

test('failure to observe CPU pressure is reported once and may be retried', async () => {
  const {env,calls}=pressureHost({},()=>Promise.reject(new Error('Permission denied')));
  const seen=[], p=VesperFrameMeter.cpuPressure(s=>seen.push(s),env);
  assert.equal(p.available,true,'observe() can establish actual support without a source list');
  await p.start(); assert.equal(calls[0].closed,true); await p.start();
  assert.deepEqual(seen,['waiting','unavailable','waiting','unavailable']);
  assert.equal(calls[1].closed,true);
});

test('stop and restart ignore an older observer, including a late rejected observation', async () => {
  let rejectOld;
  const {env,calls}=pressureHost({knownSources:['cpu']},()=>{
    if(calls.length===1)return new Promise((_,reject)=>{rejectOld=reject;});
    return Promise.resolve();
  });
  const seen=[], p=VesperFrameMeter.cpuPressure(s=>seen.push(s),env);
  const old=p.start(); p.stop(); await p.start();
  calls[1].notify([{source:'cpu',state:'nominal'}]);
  rejectOld(new Error('stale observer')); await old;
  calls[0].notify([{source:'cpu',state:'critical'}]);
  assert.equal(calls[0].closed,true); assert.equal(calls[1].closed,false);
  assert.deepEqual(seen,['waiting','waiting','nominal']);
  p.stop();
});
