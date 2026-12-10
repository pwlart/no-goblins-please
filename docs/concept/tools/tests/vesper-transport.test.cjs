// Device-free Web Audio and HTML media doubles. No timers or audio files are needed.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function fixture(times) {
  const box = vm.createContext({atob});
  vm.runInContext(fs.readFileSync(path.resolve(__dirname, '../../demos/vesper-lines/sound.js'),'utf8'),box);
  const started=[];
  const param = () => ({
    value: 1, setValueAtTime(v){this.value=v;}, setTargetAtTime(v){this.value=v;},
    linearRampToValueAtTime(v){this.value=v;}, cancelScheduledValues(){},
  });
  const node = () => ({ connect(to){return to;}, disconnect(){} });
  const context = {
    currentTime:0, state:'suspended', destination:node(),
    async resume(){this.state='running';}, async close(){this.state='closed';}, async suspend(){this.state='suspended';},
    createGain(){return {...node(),gain:param()};},
    createStereoPanner(){return {...node(),pan:param()};},
    createBuffer(channels,length,sampleRate){
      const samples=Array.from({length:channels},()=>new Float32Array(length));
      return {duration:length/sampleRate, length, sampleRate, numberOfChannels:channels,
        getChannelData(ch){return samples[ch];}, copyToChannel(a,ch){samples[ch].set(a);}};
    },
    createBufferSource(){return {...node(),playbackRate:param(),stopCalls:0,
      start(when=0,offset=0){this.when=when;this.offset=offset;started.push(this);},
      stop(){++this.stopCalls;}, // onended is intentionally asynchronous in a browser.
    };},
  };
  const cues=Array.from(new Set(times.map(e=>e.cue)));
  const sampleRate=8000, frames=8000;
  const clips=Object.fromEntries(cues.map((name,i)=>[name,{start:i*frames,frames}]));
  const pcm=Buffer.alloc(cues.length*frames*2);
  for(let i=0;i<cues.length;i++)pcm.writeInt16LE(1000+i,2*i*frames);
  const music={};
  for(const name of ['action','greeting']) music[name]={
    loop:false, paused:true, duration:name==='action'?80/3:30, currentTime:0, volume:1, playbackRate:1,
    async play(){this.paused=false;},pause(){this.paused=true;},
  };
  const bank={sampleRate,pcm:pcm.toString('base64'),clips};
  const row=mode=>mode==='action'?times:[];
  let contexts=0;
  const player=box.VesperAudio.create({music,createContext:()=>{++contexts;return context;},bank,events:{forMode:row}});
  return {player,started,context,music,contexts:()=>contexts,
    tick(t,options={}){context.currentTime+=.02;player.sync({mode:'action',t,playing:true,speed:1,...options});}
  };
}
const event=(time,cue='throw-knife',priority=2)=>({time,cue,priority,rate:1,gain:.65,pan:0});

test('enabling joins the current moment; repeated frames, pause, seeks and long gaps stay quiet', async()=>{
  const f=fixture([.1,7.02,8.04,9.2,12.05].map(t=>event(t)));
  f.tick(7);assert.equal(f.contexts(),0,'no AudioContext without user opt-in');
  assert.equal(await f.player.enable(),true);
  f.tick(7); assert.equal(f.started.length,0);
  f.tick(7.05);f.tick(7.05);assert.equal(f.started.length,1);
  f.tick(7.05,{playing:false});assert.ok(f.started[0].stopCalls>0,'pause cuts the old cue');
  f.tick(8,{playing:false,discontinuity:true});f.tick(8);assert.equal(f.started.length,1);
  f.tick(8.06);assert.equal(f.started.length,2);
  f.tick(12);assert.equal(f.started.length,2,'a suspended tab must not replay old throws');
  f.tick(12.06);assert.equal(f.started.length,3);
  f.tick(7,{discontinuity:true});assert.equal(f.started.length,3);
  f.tick(7.04);assert.equal(f.started.length,4,'a new pass may play the cue once again');
  f.player.disable();f.tick(8.1);assert.equal(f.started.length,4);assert.equal(f.player.enabled,false);
  assert.ok(f.music.action.paused && f.music.greeting.paused);
  f.player.dispose();
});

test('a visual loop delivers the last and first cues once while the original score keeps its own length', async()=>{
  const f=fixture([event(.03),event(23.97,'throw-spear')]);
  f.tick(23.91,{discontinuity:true});await f.player.enable();f.tick(23.91);
  assert.equal(f.music.action.loop,true);
  f.music.action.currentTime=23.91;
  f.tick(.08);assert.equal(f.started.length,2,'the frame straddled the loop seam');
  assert.equal(f.music.action.currentTime,23.91,'a 24 second visual cut must not seek the longer score');
  f.tick(.08);assert.equal(f.started.length,2);
  f.tick(6,{mode:'greeting',discontinuity:true});
  assert.ok(f.music.action.paused && !f.music.greeting.paused,'only the selected scene score plays');
  f.player.dispose();
});

test('the mixer bounds an impact shower and cancels previews and live voices on mute', async()=>{
  const events=Array.from({length:25},()=>event(.08,'debris-stone',0));
  events.push(event(.08,'blast-grenade',3));
  const f=fixture(events);
  f.tick(0);await f.player.enable();f.tick(0);f.tick(.1);
  const live=()=>f.started.filter(s=>!s.stopCalls);
  assert.ok(live().length>0 && live().length<=16,'the voice limit applies to simultaneous events');
  const blastSurvived = live().some(s=>Math.round(s.buffer.getChannelData(0)[0]*32768)===1001);
  assert.ok(blastSurvived,'a shower of low-priority debris must leave the explosion audible');
  f.tick(.1,{playing:false});
  assert.equal(f.player.audition('missing'),false);
  assert.equal(f.player.audition('blast-grenade'),true);
  const preview=f.started.at(-1);assert.equal(f.player.audition('debris-stone'),true);
  assert.ok(preview.stopCalls,'choosing another preview releases the first');
  f.player.setMix({effects:0,music:0});
  assert.equal(live().length,0);assert.equal(f.player.audition('blast-grenade'),false);
  f.player.dispose();
});

test('a rejected audio permission stays silent and can be retried on the next gesture', async()=>{
  const f=fixture([event(1.02)]);
  f.tick(1);
  const resume=f.context.resume.bind(f.context);
  f.context.resume=async()=>{throw new Error('test gesture rejected');};
  await assert.rejects(f.player.enable(),/gesture rejected/);
  assert.equal(f.player.enabled,false);assert.equal(f.started.length,0);
  assert.ok(f.music.action.paused && f.music.greeting.paused);
  f.context.resume=resume;
  assert.equal(await f.player.enable(),true);
  f.tick(1); f.tick(1.03); assert.equal(f.started.length,1);
  f.player.dispose();
});

test('quarter speed changes cue spacing but keeps the score and transients at their original pitch', async()=>{
  const f=fixture([event(5.01),event(5.04)]);
  f.tick(5);await f.player.enable();
  f.tick(5,{speed:.25});f.tick(5.018,{speed:.25});
  assert.equal(f.started.length,1);assert.equal(f.started[0].playbackRate.value,1);
  assert.equal(f.music.action.playbackRate,1);
  f.tick(5.048,{speed:.25});assert.equal(f.started.length,2);
  f.player.dispose();
});

test('live sounds belong to simulation events alone, reuse the score, and stop with the game', async()=>{
  const f=fixture([event(1,'throw-knife')]), cue=event(0,'throw-knife');
  const live=(t,playing=true)=>f.tick(t,{mode:'play',playing});
  live(0);assert.equal(f.player.live(cue),false);
  await f.player.enable();live(.05);assert.equal(f.music.action.paused,false);
  assert.equal(f.player.live(cue),true);assert.equal(f.started.length,1);
  live(.09);assert.equal(f.started.length,1,'redraws do not fire game events');
  live(.1,false);assert.equal(f.player.live(cue),false);
  assert.ok(f.started[0].stopCalls);assert.ok(f.music.action.paused);
  f.tick(.12);assert.equal(f.player.live(cue),false,'the film selects its own cues');
  f.player.dispose();
});

test('finishing lets the final bell decay after the score stops', async()=>{
  const bell=event(0,'bell-greeting'), f=fixture([bell]);
  f.tick(0,{mode:'play'});await f.player.enable();
  assert.ok(f.player.live(bell));f.player.finishLive();
  assert.equal(f.music.action.paused,true);
  assert.equal(f.started.at(-1).stopCalls,0,'the last note rings out');
  assert.equal(f.player.live(bell),false,'a completed run cannot ring twice');
  f.player.dispose();
});
