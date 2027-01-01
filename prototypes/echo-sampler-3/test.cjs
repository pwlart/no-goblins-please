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
 {const w=start(5);const n0=w.st.pings;run(w,5);A(w.st.pings>n0+1,'the heart beats by itself');run(w,.1,n=>({mv:0,ping:n===0}));const n1=w.st.pings;w.en=1;run(w,8);A(w.st.pings===n1&&w.en>3,'switched off it rests and fills')}
 {const w=start(1);const m=w.mon[0];w.h.x=m.x;w.las=[];run(w,.5);A(w.st.hits===0,'unseen is harmless')}
 const one=k=>n=>({mv:0,[k]:n===0}),go=(w,x)=>{w.h.x=x;w.h.y=440;w.h.dir=-1;w.las=[];w.mon=[];run(w,.2)};
 for(const v of [1,2,3,4,5]){const w=start(v),l=w.lamps[1];w.off=v===5;go(w,l.x);run(w,.1,{mv:0,pull:true});A(w.tank[2]===R.CAP[v]&&w.col===(v===5?0:2)&&l.f<1,'a lamp fills its colour and selects it, v'+v);
  w.tank=[0,1,1,0];w.col=0;const q=[];for(let i=0;i<3;i++){run(w,.05,n=>({mv:0,sel:n===0?1:0}));q.push(w.col)}A.deepEqual(q,[1,2,0],'E walks through what he has');run(w,.05,n=>({mv:0,sel:n===0?-1:0}));A(w.col===2,'Q goes back');w.tank=[0,0,0,0];w.col=0;run(w,.05,n=>({mv:0,sel:n===0?1:0}));A(w.col===0,'nothing to choose')}
 for(const v of [1,2,4]){const w=start(v);go(w,w.thorns[0].x+120);w.tank[1]=1;w.col=1;w.en=8;run(w,.05,one('ping'));A(w.tank[1]===0&&w.col===0,'a colour ping uses it up, then white');run(w,1.5);A(w.thorns[0].burnt===1&&!w.thorns[1].burnt,'red burns this thorn only')}
 {const w=start(1);go(w,w.thorns[0].x+120);w.tank[2]=1;w.col=2;run(w,2,one('ping'));A(!w.thorns[0].burnt,'green does not burn')}
 {const w=start(2);go(w,w.thorns[0].x+120);w.lamps=[];w.tank[1]=1;w.col=1;w.en=8;run(w,1,one('ping'));A(w.tank[1]===0);run(w,1,{mv:0,pull:true});A(w.tank[1]===1&&w.col===1,'the coloured ring comes back with its colour')}
 {const w=start(1);go(w,w.thorns[0].x+120);w.lamps=[];w.tank[1]=1;w.col=1;w.en=8;run(w,1,one('ping'));run(w,1,{mv:0,pull:true});A(w.tank[1]===0,'only in version 2')}
 {const w=start(3);go(w,w.thorns[0].x+120);w.tank[1]=1;w.col=1;run(w,.3,one('ping'));A(w.tank[1]===1&&!w.rings.some(r=>r.c),'in version 3 the ping stays white');run(w,2,one('throw'));A(w.tank[1]===0&&w.thorns[0].burnt===1,'the head carries the colour')}
 {const w=start(3);go(w,4500);w.tank[3]=1;w.col=3;const ev=run(w,.3,n=>({mv:0,throw:n===0||n===8}));A(ev.includes('splash')&&w.rings.some(r=>r.c===3),'a second press lets the colour go in the air')}
 {const w=start(4),g=w.ghost[0];go(w,w.gaps[1][1]+60);w.en=12;run(w,1,one('ping'));A(g.a<0,'white does not show a blue step');w.tank[3]=1;w.col=3;run(w,1,one('ping'));A(g.a>0,'blue does');w.h.x=(g.x0+g.x1)/2;w.h.y=g.y0-20;w.h.vy=0;run(w,.5);A(w.h.ground,'and it carries him');run(w,6);A(!w.h.ground||w.h.y>420||w.st.falls>0,'until the light is gone')}
 {const w=start(1),m=w.mon[0];w.las=[];w.h.x=m.x+150;w.h.y=440;w.tank[3]=1;w.col=3;w.en=8;run(w,.6,one('ping'));const x=m.x;run(w,1);A(m.ice>0&&m.x===x&&!m.solid,'blue freezes a monster')}
 // no dead end: every obstacle has a lamp of its colour he can reach without crossing it
 for(let s=1;s<=40;s++){const w=R.make(1,{},s);const near=(c,x,d)=>A(w.lamps.some(l=>l.c===c&&l.x>x&&l.x-x<d),`lamp ${c} near ${x|0}, seed ${s}`);near(1,w.thorns[0].x,230);near(1,w.thorns[1].x,230);near(2,w.vine.b,700);near(3,w.axe.x,300)}
 {const w=R.make(1,{},3);w.h.x=w.gaps[2][1]+40;w.h.y=430;w.las=[];w.mon=[];run(w,.3);const ev=run(w,4,n=>({mv:0,throw:n===0||n===90}));A(ev.includes('bite')&&ev.includes('tear')&&w.bridge.st==='down','the force tears the bridge down')}
 {const w=start(1);w.en=0;run(w,6);A(w.en>=2.9,'rest refills')}
 console.log('single rules ok')}
process.exit(bad?1:0);
