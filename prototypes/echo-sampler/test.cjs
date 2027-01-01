// node test.cjs: can every version be finished, and do the promised rules hold?
const R=require('./src/rules.js'),dt=1/60,assert=require('node:assert');
const idle={mv:0};
for(let v=1;v<=5;v++)for(const mon of[1,1.8]){let ok=0,F={},T=0,f=0,h=0,p=0,bad=[];const N=60;for(let s=1;s<=N;s++){const w=R.make(v,{mon},s);let t=0;while(!w.done&&t<240){const x0=Math.round(w.h.x/100)*100;R.step(w,dt,R.bot(w));for(const e of w.ev)if(e.t==='fall'||e.t==='hit'){const k=e.t[0]+x0;F[k]=(F[k]||0)+1}t+=dt}if(w.done){ok++;T+=w.st.time}else bad.push(s+'@'+Math.round(w.h.x));f+=w.st.falls;h+=w.st.hits;p+=w.st.pings}
 console.log(`v${v} monsters x${mon}: finished ${ok}/${N}, ${(T/ok).toFixed(0)} s, pings ${(p/N).toFixed(1)}, falls ${(f/N).toFixed(2)}, hits ${(h/N).toFixed(2)}`,bad.slice(0,5).join(' '),'| where:',Object.entries(F).sort((a,b)=>b[1]-a[1]).slice(0,5).map(e=>e.join(':')).join(' '))}
// unseen monsters do nothing, seen ones do, and the warning time holds
{const w=R.make(2,{shift:false},1);for(let i=0;i<120;i++)R.step(w,dt,idle);const m=w.mon[0];w.h.x=m.x;w.h.y=m.y;w.h.air=false;for(let i=0;i<60;i++){w.h.x=m.x;R.step(w,dt,idle)}assert.equal(w.st.hits,0);assert.equal(w.st.ghosted,1);
 R.step(w,dt,{mv:0,pingPress:true});let t=0;while(!w.st.hits&&t<2){w.h.x=m.x;R.step(w,dt,idle);t+=dt}assert(t>.35&&t<.6,'warning '+t);console.log('unseen harmless, dangerous after a ping within',t.toFixed(2),'s')}
{const w=R.make(2,{shift:false,harmless:false},1);for(let i=0;i<120;i++)R.step(w,dt,idle);const m=w.mon[0];w.h.x=m.x;w.h.y=m.y;w.h.air=false;R.step(w,dt,idle);assert.equal(w.st.hits,1);console.log('switch off: dangerous unseen as well')}
// less energy, less reach; empty is never the end
{const w=R.make(2);assert(R.reachOf(w,12)>R.reachOf(w,6)&&R.reachOf(w,6)>R.reachOf(w,1));for(const v of[1,2,4,5]){const w=R.make(v);for(let i=0;i<120;i++)R.step(w,dt,idle);w.en=0;for(let i=0;i<60*6;i++)R.step(w,dt,idle);assert(w.en>=2.9,v+' '+w.en)}console.log('empty: back to 3 after standing still for 6 s')}

// dearest setting: a colour ping must still be affordable after resting
{const w=R.make(5,{cost:2});for(let i=0;i<120;i++)R.step(w,dt,idle);w.col=1;w.en=0;for(let i=0;i<60*12;i++)R.step(w,dt,idle);assert(w.en>=R.costOf(w)-1e-6);console.log('dearest colour affordable after a rest')}
