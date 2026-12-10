// Render a listening copy at exact scene times, using the same sounds, panning and levels as the player.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { fileURLToPath } = require('node:url');
const { spawnSync } = require('node:child_process');
const { wave, sampleRate } = require('../../../audio/vesper/pack-bank.cjs');
const demo = path.resolve(__dirname, '../demos/vesper-lines');

// This function also runs inside the actual HTML when capturing a film.
function scenePlan(mode) {
  return { events: VesperSoundEvents.forMode(mode), mix: VesperAudio.mix, bank: VesperBank,
    duration: VesperScene.duration, score: document.getElementById('music-' + mode).src };
}

function checkoutPlan(mode) {
  const box = vm.createContext({});
  for (const name of ['scene','cast','action','soundevents','soundbank','sound']) {
    vm.runInContext(fs.readFileSync(path.join(demo, name+'.js'),'utf8'),box,{filename:name+'.js'});
  }
  const html = fs.readFileSync(path.join(demo, 'index.html'), 'utf8');
  const tag = html.match(/<audio\b[^>]*>/g)?.find(t=>t.includes('id="music-'+mode+'"'));
  const src = tag?.match(/\bsrc="([^"]+)"/)?.[1];
  if (!src) throw Error('Missing local score for '+mode);
  return { events:box.VesperSoundEvents.forMode(mode), mix:box.VesperAudio.mix, bank:box.VesperBank,
    duration:box.VesperScene.duration, score:path.resolve(demo,src) };
}

function renderMix({events,mix,bank,duration,score},output) {
  if (bank.sampleRate!==sampleRate || !Number.isFinite(duration) || duration<=0) throw Error('Invalid audio plan');
  const frames=Math.round(sampleRate*duration);
  const bytes=score.startsWith('data:audio/flac;base64,') ? Buffer.from(score.slice(score.indexOf(',')+1),'base64') :
    fs.readFileSync(score.startsWith('file:') ? fileURLToPath(score) : score);
  const music=spawnSync('ffmpeg',['-hide_banner','-loglevel','error','-f','flac','-i','pipe:0',
    '-map','0:a:0','-ac','2','-ar',String(sampleRate),'-f','f32le','pipe:1'],
    {input:bytes,maxBuffer:Math.max(frames,sampleRate*60)*8+65536});
  if (music.error) throw music.error;
  if (music.status!==0) throw Error('Score decode failed: '+music.stderr.toString());
  if (!music.stdout.length || music.stdout.length%8) throw Error('Incomplete stereo score');
  const pcm=Buffer.from(bank.pcm,'base64'), stereo=new Float32Array(frames*2);
  const musicFrames=music.stdout.length/8;
  for(let i=0;i<frames;i++)for(let ch=0;ch<2;ch++) {
    stereo[i*2+ch]=music.stdout.readFloatLE((i%musicFrames)*8+ch*4)*mix.music*mix.master;
  }
  for(const {time,cue,gain,pan,rate} of events) {
    const clip=bank.clips[cue];
    if(!clip || !(rate>0) || ![time,gain,pan,rate].every(Number.isFinite)) throw Error('Bad event for '+cue);
    const start=Math.round(time*sampleRate), offset=clip.start*2;
    const theta=(Math.max(-1,Math.min(1,pan))+1)*Math.PI/4;
    const level=gain*mix.effects*mix.master/32768, l=level*Math.cos(theta),r=level*Math.sin(theta);
    for(let i=0; start+i<frames; i++) {
      const t=i*rate, n=Math.floor(t);
      if(n>=clip.frames) break;
      const a=pcm.readInt16LE(offset+n*2);
      const b=n+1<clip.frames ? pcm.readInt16LE(offset+(n+1)*2) : 0;
      const v=a+(b-a)*(t-n), dest=2*(start+i);
      stereo[dest]+=v*l;stereo[dest+1]+=v*r;
    }
  }
  // Fade the film boundaries. The full in-game scores retain their own loop lengths.
  const data=Buffer.alloc(frames*4);
  let peak=0,power=0;
  for(let i=0;i<frames;i++) {
    const env=Math.min(1,i/(.008*sampleRate),(frames-i-1)/(.1*sampleRate));
    for(let ch=0;ch<2;ch++) {
      const v=stereo[i*2+ch]*env;
      peak=Math.max(peak,Math.abs(v));power+=v*v;
      if (!Number.isFinite(v) || Math.abs(v)>=1) throw Error('Non-finite or clipped mix at frame '+i);
      data.writeInt16LE(Math.round(v*32767),(i*2+ch)*2);
    }
  }
  if(peak < .001) throw Error('Empty mix');
  fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,wave(data,2));
  console.log(`Rendered ${events.length} cues and the score, ${frames} stereo frames, ${(20*Math.log10(peak)).toFixed(1)} dBFS peak, ${(10*Math.log10(power/(frames*2))).toFixed(1)} dBFS RMS.`);
}

module.exports={scenePlan,renderMix};
if(require.main===module) {
  const [out,mode='action']=process.argv.slice(2);
  if(!out || !['action','greeting'].includes(mode)) throw Error('Usage: node vesper-mix.cjs OUTPUT.wav [action|greeting]');
  renderMix(checkoutPlan(mode),out);
}
