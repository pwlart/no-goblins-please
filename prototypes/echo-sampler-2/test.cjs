// node test.cjs [version]  - the bot plays 60 channels at normal and at 1.8x monster speed; then single rules
const R=require('./src/rules.js'),B=require('./src/bot.js'),A=require('assert'),DT=1/60,idle={mv:0};
const only=+process.argv[2]||0,N=60;let bad=0;
for(const v of only===9?[]:only?[only]:[1,2,3,4,5])for(const mon of [1,1.8]){let ok=0,t=0,hits=0,falls=0,fail=[];
 for(let s=1;s<=N;s++){const w=R.make(v,{mon},s);let n=0;while(!w.done&&n++<180*60){R.step(w,DT,B(w));for(const k of [w.h.x,w.h.y,w.s.x,w.s.y,w.en])if(!Number.isFinite(k))throw Error(`not a number: v${v} seed ${s}`)}
  if(w.done){ok++;t+=w.st.time}else fail.push(s+'@'+(w.h.x|0));hits+=w.st.hits;falls+=w.st.falls}
 if(ok<N)bad++;console.log(`v${v} x${mon}: ${ok}/${N} done, mean ${(t/ok||0).toFixed(0)} s, hits ${(hits/N).toFixed(1)}, falls ${(falls/N).toFixed(1)}`,fail.slice(0,8).join(' '))}
if(!only||only===9){
 const run=(w,sec,i=idle)=>{const ev=[];for(let n=0;n<sec*60;n++){R.step(w,DT,typeof i==='function'?i(n):i);ev.push(...w.ev.map(e=>e.t))}return ev},start=(v,P={})=>{const w=R.make(v,P,3);run(w,1.5);return w};
 {const w=start(1);w.s.st='fly';w.s.x=4300;w.s.y=300;w.s.idle=0;const e=w.en;R.step(w,DT,{mv:0,ping:true});const r=w.rings.at(-1);A(Math.abs(r.x-w.s.x)<30&&Math.abs(r.x-w.h.x)>200,'the ping starts at the head');A(Math.abs(e-w.en-1)<.01,'a ping costs 1')}
 {const w=start(1);w.h.x=4300;w.h.dir=1;w.mon=[];const ev=run(w,2,n=>({mv:0,throw:n===0}));A(ev.includes('knock')&&w.s.st==='fly'&&w.s.x<4945,'it bounces and stays out');const e2=run(w,1.5,n=>({mv:0,throw:n===0}));A(e2.includes('recall')&&e2.includes('home'),'second press brings it home')}
 {const w=start(2);const n0=w.st.pings;run(w,5);A(w.st.pings>n0+1,'the heart beats by itself');run(w,.1,n=>({mv:0,ping:n===0}));const n1=w.st.pings;w.en=1;run(w,8);A(w.st.pings===n1&&w.en>3,'switched off it rests and fills')}
 {const w=start(3);w.en=5;const m=w.mon[0];w.h.x=m.x+200;w.h.y=440;run(w,.05,n=>({mv:0,ping:n===0}));const ev=run(w,2.5,n=>({mv:0,pull:n>40}));A(ev.includes('drain'),'a lit monster is sucked dry');A(w.rings.length===0,'the ring comes back')}
 {const w=start(1);const m=w.mon[0];w.h.x=m.x;w.las=[];run(w,.5);A(w.st.hits===0,'unseen is harmless')}
 {const w=start(4);run(w,.05,n=>({mv:0,sel:n===0?1:0}));A(w.col===1,'E picks the next colour');run(w,.05,n=>({mv:0,sel:n===0?-1:0}));A(w.col===0,'Q goes back')}
 {const w=start(5);const l=w.lamps[1];w.h.x=l.x;w.h.y=440;w.las=[];run(w,.5,{mv:0,pull:true});A(w.col===2&&l.f<1,'a lamp gives its colour')}
 {const w=R.make(1,{},3);w.h.x=w.gaps[2][1]+40;w.h.y=430;w.las=[];w.mon=[];run(w,.3);const ev=run(w,4,n=>({mv:0,throw:n===0||n===90}));A(ev.includes('bite')&&ev.includes('tear')&&w.bridge.st==='down','the force tears the bridge down')}
 {const w=start(1);w.en=0;run(w,6);A(w.en>=2.9,'rest refills')}
 console.log('single rules ok')}
process.exit(bad?1:0);
