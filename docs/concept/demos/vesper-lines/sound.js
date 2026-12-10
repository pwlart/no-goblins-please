// Device-independent MAM renders. The film supplies the clock; creating the player is silent.
(() => {
  'use strict';
  const mix=Object.freeze({master:.90,effects:.85,music:.35});
  const maxVoices=16, cut=.008;
  const unit=(n,fallback)=>Number.isFinite(n)?Math.min(1,Math.max(0,n)):fallback;
  function buffers(ctx,bank){
    const bytes=atob(bank.pcm), out=new Map();
    for(const [name,{start,frames}] of Object.entries(bank.clips)){
      if(!Number.isInteger(start)||start<0||!Number.isInteger(frames)||frames<1||(start+frames)*2>bytes.length)
        throw Error('Invalid MAM clip: '+name);
      const b=ctx.createBuffer(1,frames,bank.sampleRate), samples=b.getChannelData(0);
      for(let i=0, j=start*2;i<frames;i++,j+=2){
        const word=bytes.charCodeAt(j)|(bytes.charCodeAt(j+1)<<8);
        samples[i]=(word<32768?word:word-65536)/32768;
      }
      out.set(name,b);
    }
    return out;
  }
  function ramp(param,target,now){
    if(!param.linearRampToValueAtTime){param.value=target;return;}
    if(param.cancelAndHoldAtTime)param.cancelAndHoldAtTime(now);
    else {param.cancelScheduledValues(now);param.setValueAtTime(param.value,now);}
    param.linearRampToValueAtTime(target,now+cut);
  }
  function create(options={}){
    const scores=options.music||{}, duration=globalThis.VesperScene?.duration||24;
    const make=options.createContext||(()=>new (globalThis.AudioContext||globalThis.webkitAudioContext)());
    const bank=options.bank||globalThis.VesperBank, events=options.events||globalThis.VesperSoundEvents;
    const voices=new Set();
    let ctx=null,bus=null,clips=null,on=false,ready=false,disposed=false,epoch=0,scoreEpoch=0,seekEpoch=0;
    let effects=mix.effects,music=mix.music,preview=null,score=null,wantsScore=false,scoreBlocked=false;
    let state={t:0,mode:'action',playing:false,speed:1};

    function report(err){options.onMusicError?.(err);}
    function positionScore(el,t){
      const id=++seekEpoch, offset=()=>Number.isFinite(el.duration)&&el.duration>0?t%el.duration:t;
      try{el.currentTime=offset();}
      catch{
        el.addEventListener?.('loadedmetadata',()=>{if(id===seekEpoch&&el===score)el.currentTime=offset();},{once:true});
      }
    }
    function stopScore(){
      ++scoreEpoch;++seekEpoch;
      if(score){score.pause();score=null;}
      wantsScore=false;scoreBlocked=false;
    }
    function updateScore(align){
      const el=scores[state.mode==='play'?'action':state.mode];
      if(!el||!on){stopScore();return;}
      if(score!==el){stopScore();score=el;align=true;el.loop=true;el.playbackRate=1;}
      if(align)positionScore(el,state.t);
      el.volume=mix.master*music;el.muted=music===0;
      if(!state.playing){
        if(wantsScore||!el.paused)el.pause();
        ++scoreEpoch;wantsScore=false;scoreBlocked=false;return;
      }
      // A score already in progress keeps its own phrase through mutes, slow motion and film wraps.
      if(wantsScore||scoreBlocked||music===0)return;
      wantsScore=true;
      const id=++scoreEpoch;
      const failed=e=>{
        if(id!==scoreEpoch||score!==el)return;
        wantsScore=false;scoreBlocked=true;
        if(e?.name!=='AbortError')report(e);
      };
      try{el.play()?.catch(failed);}catch(e){failed(e);}
    }
    function unlink(v){
      if(!voices.delete(v))return;
      v.src.onended=null;v.src.disconnect();v.gain.disconnect();v.pan?.disconnect();
      if(preview===v)preview=null;
    }
    function stop(v,immediate=false){
      if(!v||!voices.has(v))return;
      if(immediate){v.src.stop();unlink(v);return;}
      if(v.stopping)return;
      v.stopping=true;ramp(v.gain.gain,0,ctx.currentTime);v.src.stop(ctx.currentTime+cut);
    }
    function silence(immediate=false){for(const v of voices)stop(v,immediate);preview=null;}
    function play(e){
      const b=clips.get(e.cue);
      if(!b||!effects||!e.gain)return null;
      const priority=e.priority??1;
      if(voices.size>=maxVoices){
        let first=null;
        for(const v of voices){
          if(v.stopping){first=v;break;}
          if(!first||v.priority<first.priority||(v.priority===first.priority&&v.level<first.level))first=v;
        }
        if(!first.stopping&&(first.priority>priority||(first.priority===priority&&first.level>e.gain)))return null;
        stop(first,true);
      }
      const src=ctx.createBufferSource(), gain=ctx.createGain(), pan=ctx.createStereoPanner?.();
      src.buffer=b;src.playbackRate.value=e.rate;gain.gain.value=e.gain;
      src.connect(gain);if(pan){pan.pan.value=e.pan;gain.connect(pan);pan.connect(bus);}else gain.connect(bus);
      const v={src,gain,pan,priority,level:e.gain,stopping:false};voices.add(v);
      src.onended=()=>unlink(v);src.start(ctx.currentTime);return v;
    }
    function cross(from,to){
      if(!effects)return;
      const list=events.forMode(state.mode);
      let lo=0,hi=list.length;
      while(lo<hi){const mid=(lo+hi)>>1;if(list[mid].time<=from)lo=mid+1;else hi=mid;}
      // Play the entire attack, even if the display presented the frame a few milliseconds late.
      for(let i=lo;i<list.length&&list[i].time<=to;i++)play(list[i]);
    }
    function sync({t,mode,playing,speed=1,discontinuity=false}){
      if(disposed||!Number.isFinite(t))return;
      const prev=state;
      state={t:t-duration*Math.floor(t/duration),mode,playing:!!playing,speed};
      if(!on)return;
      const changed=prev.mode!==mode, jump=discontinuity||changed;
      if(jump||prev.playing!==state.playing||prev.speed!==speed){
        silence();updateScore(jump);return;
      }
      if(mode==='play'||!playing||ctx.state==='suspended'||ctx.state==='interrupted')return;
      const elapsed=state.t-prev.t;
      const distance=elapsed<0?elapsed+duration:elapsed;
      if(distance>.3*speed){silence();updateScore(true);return;} // a seek or a missed background frame
      if(elapsed<0){cross(prev.t,duration);cross(-1,state.t);}else cross(prev.t,state.t);
    }
    function setMix(next={}){
      effects=unit(next.effects,effects);music=unit(next.music,music);
      if(!on)return;
      if(!effects)silence(true);
      ramp(bus.gain,mix.master*effects,ctx.currentTime);updateScore(false);
    }
    function disable(){
      ++epoch;on=false;ready=false;stopScore();silence(true);
      if(ctx&&ctx.state!=='closed')ctx.suspend?.()?.catch(()=>{});
    }
    async function enable(){
      if(disposed)return false;
      const id=++epoch;
      try{
        if(!ctx){ctx=make();bus=ctx.createGain();bus.connect(ctx.destination);}
        // Request both permissions inside the initiating gesture. A slow media load must not delay effects.
        const resumed=ctx.resume();
        resumed.catch(()=>{}); // A synchronous error decoding the bank may precede a rejected permission.
        if(!clips)clips=buffers(ctx,bank);
        bus.gain.value=mix.master*effects;on=true;scoreBlocked=false;updateScore(true);
        await resumed;
        if(id!==epoch||disposed)return false;
        if(ctx.state&&ctx.state!=='running'){disable();return false;}
        ready=true;return true;
      }catch(error){
        if(id===epoch)disable();
        throw error;
      }
    }
    function audition(cue){
      if(!ready||state.playing||!clips?.has(cue)||!effects)return false;
      stop(preview);preview=play({cue,rate:1,gain:1,pan:0,priority:3});return !!preview;
    }
    function dispose(){
      if(disposed)return;
      disable();disposed=true;bus?.disconnect();ctx?.close?.()?.catch(()=>{});clips=null;
    }
    // Live input has no score sheet. Only a new simulation event may start a voice.
    function live(event){
      return !!(event&&ready&&state.mode==='play'&&state.playing&&ctx.state==='running'&&play(event));
    }
    function finishLive(){
      if(state.mode!=='play')return;
      state={...state,playing:false};updateScore(false);
    }
    return {enable,disable,dispose,sync,setMix,audition,live,finishLive,get enabled(){return ready;}};
  }
  globalThis.VesperAudio=Object.freeze({create,mix,maxVoices});
})();
