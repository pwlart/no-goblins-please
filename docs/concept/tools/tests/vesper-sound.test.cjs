// The foley timeline must follow the animation, even when the visible mark budget changes.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createHash } = require('node:crypto');

function scene() {
  const box = vm.createContext({});
  for (const file of ['scene', 'cast', 'action', 'soundevents']) {
    vm.runInContext(fs.readFileSync(path.resolve(__dirname, '../../demos/vesper-lines', file + '.js'), 'utf8'), box);
  }
  return box;
}

const valid = new Set(['step-stone','throw-knife','throw-spear','throw-grenade','hit-moth',
  'hit-censer','blast-grenade','break-scarab','debris-stone','bell-greeting','lantern-lift','enemy-wake']);
const epsilon = 1e-5;

test('a scene supplies a repeatable, ordered loop of spatial cues', () => {
  const { VesperSoundEvents } = scene(), { forMode } = VesperSoundEvents;
  for (const mode of ['action','greeting']) {
    const list = forMode(mode);
    assert.ok(Array.isArray(list) && list.length > 3 && list.length < 400);
    assert.ok(Object.isFrozen(list) && list.every(Object.isFrozen));
    for (const [i,e] of list.entries()) {
      assert.ok(valid.has(e.cue) && e.time >= 0 && e.time < 24 && (!i || list[i-1].time <= e.time));
      assert.ok(e.gain > 0 && e.gain <= 1 && e.pan >= -1 && e.pan <= 1 && e.rate > .5 && e.rate < 2);
    }
    const before = structuredClone(list);forMode(mode === 'action' ? 'greeting' : 'action');
    assert.deepEqual(structuredClone(forMode(mode)),before);
  }
});

test('each weapon leaves the hand and each enemy breaks on its own sound', () => {
  const { VesperSoundEvents, VesperAction } = scene();
  const list = VesperSoundEvents.forMode('action'), sample = VesperAction.sample;
  const releases = list.filter(e=>e.cue.startsWith('throw-'));
  assert.deepEqual(Array.from(releases,e=>e.cue),['throw-knife','throw-knife','throw-knife','throw-spear','throw-grenade']);
  for (const e of releases) {
    const kind = e.cue.slice(6), before=sample(e.time-epsilon), after=sample(e.time+epsilon);
    assert.equal(before.runner.weapon,kind);
    assert.ok(after.shots.some(s=>s.kind===kind && Math.hypot(s.x-after.runner.hand[0],s.y-after.runner.hand[1]) < 1));
  }
  const hitSounds = new Set(['hit-moth','hit-censer','break-scarab','blast-grenade']);
  const contacts = new Map(), hz=60;
  let previous=sample(0);
  for (let i=1;i<24*hz;i++) {
    const t=i/hz,current=sample(t);
    for(const enemy of previous.enemies.filter(e=>!current.enemies.some(a=>a.id===e.id))) {
      const burst=current.bursts.find(b=>b.age<=1/hz+epsilon && b.kind===enemy.kind);
      assert.ok(burst,'visually defeated enemy has a burst on contact');
      const impact=t-burst.age;
      const matching=list.filter(e=>Math.abs(e.time-impact)<epsilon && hitSounds.has(e.cue));
      const sound=enemy.kind==='moth'?'hit-moth':enemy.kind==='thurible'?'hit-censer':'break-scarab';
      assert.ok(matching.some(e=>e.cue===sound),enemy.id+' material response');
      assert.equal(matching.some(e=>e.cue==='blast-grenade'),burst.primary);
      contacts.set(enemy.id,impact);
    }
    previous=current;
  }
  assert.equal(contacts.size,7);
  for(const s of list.filter(e=>hitSounds.has(e.cue))) {
    assert.ok([...contacts.values()].some(t=>Math.abs(s.time-t)<epsilon),'no detached impact sound');
  }
  const greeting=VesperSoundEvents.forMode('greeting');
  assert.ok(greeting.some(e=>e.cue==='bell-greeting')&&greeting.some(e=>e.cue==='lantern-lift'));
  assert.ok(greeting.every(e=>!e.cue.startsWith('throw-')&&!hitSounds.has(e.cue)));
});

test('boots match the planted stride and debris tinkles come from real floor contacts', () => {
  const { VesperSoundEvents, VesperAction } = scene(), list=VesperSoundEvents.forMode('action');
  const steps=list.filter(e=>e.cue==='step-stone'), landings=list.filter(e=>e.cue==='debris-stone');
  assert.ok(steps.length>12 && VesperSoundEvents.forMode('greeting').some(e=>e.cue==='step-stone'));
  for(const e of steps) {
    const phase=2*VesperAction.sample(e.time).runner.phase;
    assert.ok(Math.abs(phase-Math.round(phase))<1e-3,'sound starts on left or right boot contact');
  }
  const allStrikes=new Set();
  for(let i=0;i<24*60;i++) for(const m of VesperAction.decalsAt(i/60,96))allStrikes.add(m.born);
  assert.ok(landings.length>2 && landings.length<allStrikes.size/2,'nearby contacts are grouped');
  for(const e of landings) {
    assert.ok([...allStrikes].some(t=>Math.abs(t-e.time)<epsilon),'only audible when a fragment lands');
    const nearby=landings.filter(other=>other.time>=e.time && other.time<e.time+.25);
    assert.ok(nearby.length<=4,'a particle shower has a bounded contact rate');
  }
  const before=structuredClone(list);
  for(let t=17;t<20;t+=.03) VesperAction.decalsAt(t,0);
  assert.deepEqual(structuredClone(VesperSoundEvents.forMode('action')),before);
});

test('every audible action has a distinct lossless cue with a quiet ending and mixing headroom', () => {
  const box=scene();
  vm.runInContext(fs.readFileSync(path.resolve(__dirname,'../../demos/vesper-lines/soundbank.js'),'utf8'),box);
  const {sampleRate,pcm,clips}=box.VesperBank, bytes=Buffer.from(pcm,'base64');
  assert.equal(sampleRate,48000);
  const cues=new Set(['action','greeting'].flatMap(mode=>Array.from(box.VesperSoundEvents.forMode(mode),e=>e.cue)));
  const warning=box.VesperSoundEvents.spatial('toad-windup',640);
  assert.ok(warning && warning.priority >= 2 && warning.pan === 0,'the warning has a foreground mixer voice');
  cues.add(warning.cue);
  const crackle=box.VesperSoundEvents.spatial('torch-crackle',640);
  assert.ok(crackle && crackle.gain>0 && crackle.gain<warning.gain && crackle.priority===0,
    'faint fire sounds leave space for the sentry and footsteps');
  assert.ok(['action','greeting'].every(mode=>box.VesperSoundEvents.forMode(mode).every(e=>e.cue!==crackle.cue)),
    'live fire stays out of the original films');
  cues.add(crackle.cue);
  const hashes=new Set(), digest=bytes=>createHash('sha256').update(bytes).digest('hex');
  let end=0;
  for(const [name,{start,frames}] of Object.entries(clips).sort((a,b)=>a[1].start-b[1].start)){
    assert.equal(start,end,'PCM clips must not overlap or leave gaps');
    assert.ok(Number.isInteger(frames) && frames>sampleRate*.02 && 2*(end+frames)<=bytes.length);
    end+=frames;
    const wave=bytes.subarray(2*start,2*end);
    let peak=0;for(let i=0;i<wave.length;i+=2)peak=Math.max(peak,Math.abs(wave.readInt16LE(i)));
    assert.ok(peak>32 && peak<32767,name+' is audible and unclipped');
    assert.ok(Math.abs(wave.readInt16LE(0))<80 && Math.abs(wave.readInt16LE(wave.length-2))<80,name+' avoids a cut-edge click');
    if(name==='throw-knife'||name==='enemy-wake'){
      // Air starts before the first tuned partial. An idle MAM noise voice used to leave this interval silent.
      let energy=0;for(let i=0;i<480;i++)energy+=wave.readInt16LE(2*i)**2;
      assert.ok(Math.sqrt(energy/480)>60,name+' has an audible air attack in the first 10 ms');
    }
    if(name==='torch-crackle'){
      assert.ok(frames<=sampleRate*.4 && peak<12000,'a short one-shot with headroom before the quieter game mix');
      const rms=(ms,n)=>{
        let energy=0;for(let i=ms*48;i<(ms+n)*48;i++)energy+=wave.readInt16LE(2*i)**2;
        return Math.sqrt(energy/(n*48));
      };
      assert.ok(rms(15,9)>2*rms(50,9) && rms(91,9)>2*rms(50,9),
        'two separated snaps stand clear of the soft bed');
    }
    if(name==='toad-windup'){
      const rms=(from,to)=>{
        let total=0;for(let i=from*48;i<to*48;i++)total+=wave.readInt16LE(2*i)**2;
        return Math.sqrt(total/((to-from)*48));
      };
      const dip=rms(130,152);
      assert.ok(frames<=sampleRate*.5,'the croak ends while the target marker is still visible');
      assert.ok(rms(10,55)>2*dip && rms(173,216)>2*dip,'two audible calls separated by a breath');
    }
    const signature=digest(wave);assert.ok(!hashes.has(signature),'distinct sound design for '+name);hashes.add(signature);
    cues.delete(name);
  }
  assert.equal(end*2,bytes.length); assert.deepEqual([...cues],[],'all scheduled actions have audio');
});
