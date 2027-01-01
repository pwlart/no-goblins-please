// node test.cjs [bot|empty|spoil|rules]: the bot plays 60 channels at normal and 1.8x monster speed;
// from every checkpoint in every time with empty tanks he still gets home; single rules
const R=require('./src/rules.js'),B=require('./src/bot.js'),A=require('assert'),DT=1/60,idle={mv:0},only=process.argv[2],[part,of]=(process.argv[3]||'1/1').split('/').map(Number);let bad=0;
const play=(w,sec=300,each)=>{let n=0;while(!w.done&&n++<sec*60){each?.(w,n);R.step(w,DT,B(w));for(const k of[w.h.x,w.h.y,w.s.x,w.s.y,w.en,...w.tank])if(!Number.isFinite(k))throw Error('not a number, seed '+w.seed);if(w.tank.some(t=>t<0||t>w.cap))throw Error('tank '+w.tank)}return w.done};
const setTime=(w,e)=>{w.era=w.old=e;w.waves=[]};
if(!only||only==='bot')for(const mon of[1,1.8]){let ok=0,t=0,hits=0,falls=0,times=0,fail=[];const N=60;
 for(let s=1;s<=N;s++){const w=R.make({mon},s);if(play(w)){ok++;t+=w.st.time}else fail.push(s+'@'+(w.h.x|0)+' T'+w.era);hits+=w.st.hits;falls+=w.st.falls;times+=w.st.times}
 if(ok<N)bad++;console.log(`x${mon}: ${ok}/${N} done, mean ${(t/ok||0).toFixed(0)} s, hits ${(hits/N).toFixed(1)}, falls ${(falls/N).toFixed(1)}, time changes ${(times/N).toFixed(1)}`,fail.slice(0,9).join(' | '))}
if(!only||only==='empty'){let n=0,fail=[];
 for(let s=part;s<=12;s+=of)for(let cp=0;cp<8;cp++)for(const e of[1,2,3]){const w=R.make({},s),c=w.cps[cp],q=w.ground.find(p=>c>=p.x0&&c<=p.x1);A(q,'checkpoint on ground');w.cp=cp;w.h.x=c;w.h.y=q.y0-5;w.en=0;setTime(w,e);if(w.bridge&&c<w.bridge.x0){w.bridge.st='down';w.bridge.y0=R.GY}n++;if(!play(w))fail.push(`seed ${s} cp ${cp} time ${e} @${w.h.x|0}`)}
 console.log(`from every checkpoint, every time, empty: ${n-fail.length}/${n}`,fail.slice(0,8).join(' | '));bad+=fail.length}
if(!only||only==='spoil'){let n=0,fail=[];for(let s=1;s<=40;s++){const w=R.make({},s);n++;let r=s;if(!play(w,600,(w,k)=>{if(k%(60*25)===0){r=r*7+3;w.tank=[0,0,0,0];w.col=0;R.strikeBell(w,w.bells[r%3],1+r%3)}}))fail.push(s+'@'+(w.h.x|0)+' T'+w.era)}
 console.log(`somebody else turns the time and empties the tanks every 25 s: ${n-fail.length}/${n}`,fail.slice(0,8).join(' | '));bad+=fail.length}
if(!only||only==='rules'){
 const run=(w,sec,i=idle)=>{const ev=[];for(let n=0;n<sec*60;n++){R.step(w,DT,typeof i==='function'?i(n):i);ev.push(...w.ev.map(e=>e.t))}return ev},start=(P={})=>{const w=R.make(P,3);run(w,1.5);return w};
 const one=(k,o={})=>n=>({mv:0,...o,[k]:n===0}),go=(w,x,keep)=>{w.h.x=x;w.h.y=440;w.h.vx=w.h.vy=0;w.h.dir=-1;if(!keep){w.las=[];w.mon=[]}run(w,.2)},has=(w,c,n=1)=>{w.tank=[0,0,0,0];w.tank[c]=n;w.col=c};
 // the head
 {const w=start();w.s.st='fly';w.s.x=7350;w.s.y=300;w.s.idle=0;const e=w.en;R.step(w,DT,{mv:0,ping:true});const r=w.rings.at(-1);A(Math.abs(r.x-w.s.x)<30&&Math.abs(r.x-w.h.x)>200,'the ring starts at the head');A(Math.abs(e-w.en-1)<.01,'it costs 1')}
 {const w=start();w.h.x=7350;w.h.dir=1;w.mon=[];const ev=run(w,2,one('throw'));A(ev.includes('knock')&&w.s.st==='fly','it bounces and stays out');const e2=run(w,1.5,one('throw'));A(e2.includes('recall')&&e2.includes('home'),'second press brings it home')}
 {const w=start();w.h.x=w.mon[0].x;w.las=[];run(w,.5);A(w.st.hits===0,'unseen is harmless')}
 {const w=start();w.en=0;run(w,6);A(w.en>=2.9,'rest refills')}
 {const w=start();go(w,w.gaps[2][1]+40);const ev=run(w,4,n=>({mv:0,throw:n===0||n===90}));A(ev.includes('bite')&&ev.includes('tear')&&w.bridge.st==='down','force tears the bridge down')}
 // tanks: one suck, one point
 {const w=start(),l=w.lamps[2];go(w,l.x);run(w,1,{mv:0,pull:true});A.deepEqual(w.tank,[0,0,1,0],'one press, one lamp, one point');A(w.col===2&&l.f<1,'and it is chosen');run(w,8,{mv:0,pull:true});A(w.tank[2]===1,'holding on gives no more');w.lamps=[l];run(w,30,n=>({mv:0,pull:n%30<20}));A(w.tank[2]===3,'three sucks fill it, never more')}
 {const w=start({tank:5}),l=w.lamps[2];w.lamps=[l];go(w,l.x);run(w,40,n=>({mv:0,pull:n%30<20}));A(w.tank[2]===5,'the size is one value')}
 {const w=start(),m=w.mon.find(m=>m.c===3);w.las=[];w.mon=[m];w.h.x=m.x+120;w.h.y=440;w.lamps=[];w.en=6;run(w,.5,one('ping'));run(w,1.5,{mv:0,pull:true});A(m.dead&&w.tank[3]===1,'a coloured monster gives one point too')}
 {const w=start();w.tank=[0,1,1,0];w.col=0;const q=[];for(let i=0;i<3;i++){run(w,.05,one('sel'));w.ev=[];q.push(w.col)}A.deepEqual(q,[1,2,0],'E walks through what he has')}
 // colours in ring and throw
 {const w=start();go(w,w.thorns[0].x+120);w.bells=[];has(w,1);w.en=8;run(w,2,one('ping'));A(!w.tank[1]&&!w.col&&w.thorns[0].burnt===1&&!w.thorns[1].burnt,'a red ring burns these thorns')}
 {const w=start();go(w,w.thorns[0].x+120);has(w,1,2);run(w,2,one('throw'));A(w.tank[1]===1&&w.thorns[0].burnt===1&&w.era===2,'a red throw burns them and leaves the time alone')}
 {const w=start();go(w,w.thorns[0].x+120);w.bells=[];has(w,2);run(w,2,one('throw'));A(!w.thorns[0].burnt,'green does not burn')}
 for(const o of[{},{down:true},{up:true}])for(const d of[8,60,110]){const w=start();go(w,w.vine.b+d);has(w,2);run(w,4,one('throw',o));A(w.vine.t>0||w.vine.g>0,'a green throw over the gap grows the vine '+JSON.stringify(o)+d)}
 {const w=start();go(w,7500);has(w,3);const ev=run(w,.3,n=>({mv:0,throw:n===0||n===8}));A(ev.includes('splash')&&w.rings.some(r=>r.c===3),'a second press lets the colour go in the air')}
 {const w=start();go(w,7500);has(w,3);run(w,.1,one('throw'));has(w,1);w.tank[3]=1;run(w,1.5);A(w.col===1&&w.tank[1]===1&&!w.tank[3],'switching in flight does not change what flies')}
 {const w=start(),m=w.mon[0];w.las=[];w.h.x=m.x+150;w.h.y=440;has(w,3);w.en=8;run(w,.6,one('ping'));const x=m.x;run(w,1);A(m.ice>0&&m.x===x&&!m.solid,'blue freezes a monster')}
 // the time bell
 for(const how of['ping','throw'])for(const[c,k]of[[1,0],[3,2]]){const w=start(),b=w.bells[k];go(w,k?w.spans[1].b+30:b.x+120);has(w,c);w.en=6;const q=w.spans[k?1:0];A(!R.spanOn(w,q));const ev=run(w,3,one(how));A(ev.includes('time')&&w.era===c&&R.spanOn(w,q),`${how} in colour ${c} turns the time`)}
 {const w=start();go(w,w.bells[0].x+120);has(w,1);w.en=6;run(w,1,one('ping'));A(R.eraAt(w,w.bells[0].x)===1&&R.eraAt(w,100)===2,'the change spreads from the bell');run(w,6);A(R.eraAt(w,100)===1&&!w.waves.length,'and reaches everything')}
 {const w=start();go(w,w.bells[0].x+120);w.en=6;run(w,2,one('ping'));A(w.era===2,'white rings it but turns nothing');const ev=run(w,2,one('throw',{up:true}));A(w.era===2&&ev.includes('toll')&&ev.includes('glimpse'),'a white head on the bell shows the room')}
 {const w=start();go(w,w.gates[0].x+120);setTime(w,1);run(w,1,{mv:-1});A(w.h.x>w.gates[0].x+30,'then the gate is shut');setTime(w,2);run(w,.7,{mv:-1});A(w.h.x<w.gates[0].x,'now it stands open')}
 {const w=start();go(w,w.gates[0].x-4);setTime(w,3);run(w,.1);A(Math.abs(w.h.x-w.gates[0].x)>=35&&w.h.ground,'a closing gate pushes him aside')}
 {const w=start();setTime(w,1);go(w,w.thorns[0].x+80);run(w,1,{mv:-1});A(w.h.x<w.thorns[0].x,'then no thorns grew');}
 {const w=start(),m=w.mon[0];w.las=[];setTime(w,1);w.h.x=m.x;w.h.y=440;run(w,2,one('ping'));A(w.st.hits===0&&m.stone&&w.mon.includes(m),'then the monsters were statues')}
 {const w=start(),q=w.spans[0];setTime(w,1);go(w,(q.a+q.b)/2);A(w.h.ground,'the bridge of then carries');setTime(w,2);run(w,1.2);A(w.st.falls===1||!w.h.ground,'now it is gone');A(w.cps[w.cp]>q.b,'and he starts again on the near side')}
 // neither long gap can be jumped
 for(let s=1;s<=40;s++){const w=R.make({},s);for(const q of w.spans)A(q.b-q.a>300);for(let i=1;i<w.lamps.length;i++)for(const b of w.bells)A(Math.abs(b.x-w.lamps[i].x)>50,'lamp under a bell')}
 console.log('single rules ok')}
process.exit(bad?1:0);
