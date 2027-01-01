// node test.cjs [bot|bot1.8|dive|snake|empty|spoil|rules]: the parts run side by side, each in its own thread.
// bot: 60 channels at normal and 1.8x monster speed. dive: on purpose into every gap and up again. snake: caught, missed, and let go of half way.
// empty: from every checkpoint, every landing below and out of the sky, in every time with empty tanks, he still gets home. rules: single rules
const W=require('node:worker_threads');
if(W.isMainThread){const parts=process.argv[2]?[process.argv[2]]:['rules','bot','bot1.8','dive','snake','spoil','empty0','empty1','empty2','empty3'];let bad=0,i=0;const next=()=>{const k=parts[i++];if(!k)return;const w=new W.Worker(__filename,{workerData:k});let fail=false;w.on('error',e=>{fail=true;console.log(k,'FAILED',e.stack)});w.on('exit',c=>{if(c||fail)bad++;if(i<parts.length)next()})};
 for(let j=0;j<Math.max(2,require('node:os').cpus().length-2);j++)next();process.on('exit',()=>{console.log(bad?'NOT OK: '+bad:'all ok');process.exitCode=bad?1:0});return}
const R=require('./src/rules.js'),B=require('./src/bot.js'),A=require('assert'),DT=1/60,idle={mv:0},only=W.workerData;let bad=0;
const play=(w,sec=300,each)=>{let n=0;while(!w.done&&n++<sec*60){each?.(w,n);R.step(w,DT,B(w));for(const k of[w.h.x,w.h.y,w.s.x,w.s.y,w.en,...w.tank])if(!Number.isFinite(k))throw Error('not a number, seed '+w.seed);if(w.tank.some(t=>t<0||t>w.cap))throw Error('tank '+w.tank)}return w.done};
const setTime=(w,e)=>{w.era=w.old=e;w.waves=[]};
if(only.startsWith('bot')){const mon=+only.slice(3)||1;let ok=0,t=0,hits=0,falls=0,times=0,fail=[];const N=60;
 for(let s=1;s<=N;s++){const w=R.make({mon},s);if(play(w)){ok++;t+=w.st.time}else fail.push(s+'@'+(w.h.x|0)+' T'+w.era);hits+=w.st.hits;falls+=w.st.falls;times+=w.st.times}
 if(ok<N)bad++;console.log(`x${mon}: ${ok}/${N} done, mean ${(t/ok||0).toFixed(0)} s, hits ${(hits/N).toFixed(1)}, falls ${(falls/N).toFixed(1)}, time changes ${(times/N).toFixed(1)}`,fail.slice(0,9).join(' | '))}
const sum=(n,fail,txt)=>{console.log(`${txt}: ${n-fail.length}/${n}`,fail.slice(0,8).join(' | '));bad+=fail.length},at=w=>`@${w.h.x|0},${w.h.y|0}${w.below?' below':''} T${w.era} snake ${w.snake.st}`;
if(only==='dive'){let n=0,fail=[],hits=0,t=0,up=0,uh=0;for(const mon of[1,1.8])for(let k=0;k<10;k++)for(let s=1;s<=6;s++){const w=R.make({mon},s*10+k);w.plan={snake:false,dive:[k]};let down=0,t0=0;n++;const ok=play(w,400,w=>{w.below?t+=DT:up+=DT;if(w.below&&!down){down=1;t0=w.st.hits}if(!w.below&&down===1){down=2;hits+=w.st.hits-t0}});uh+=w.st.hits;if(!ok||!down||!w.st.ups)fail.push(`gap ${k} x${mon} seed ${w.seed} ${down?'':'never fell'} ${at(w)}`)}
 sum(n,fail,`falls on purpose and climbs out again (hits per minute: below ${(hits/t*60).toFixed(1)}, above ${((uh-hits)/up*60).toFixed(1)}; ${(t/n).toFixed(0)} s below)`)}
if(only==='snake')for(const mode of['caught','missed','let go']){let n=0,fail=[];for(let s=1;s<=20;s++){const w=R.make({mon:s%2?1:1.8},s);w.plan={snake:mode!=='missed'};const go=s%9+1;n++;
  const ok=play(w,400,w=>{if(mode==='let go'&&w.snake.st==='ride'&&w.h.on&&w.h.on.snake&&w.snake.seg.indexOf(w.h.on.snake)>=go){w.h.y+=40;w.h.vy=50;w.h.x-=0;w.h.ground=false;w.h.on=null;w.plan.snake=false}});
  const q=w.st;if(!ok||(mode==='caught'?!(q.snake===1&&q.sky===1&&w.cap===4):mode==='missed'?!(q.snake===-1&&!q.sky&&w.cap===3):!(q.snake===1)))fail.push(`seed ${s} ${at(w)} ${q.snake}/${q.sky}`)}
 sum(n,fail,`snake ${mode}`)}
// a quarter of all starts each, so that four threads share them
if(only.startsWith('empty')){const part=+only.slice(5),all=only==='empty';let n=0,k=0,fail=[];const mine=()=>all||k++%4===part,ready=(w,e,x)=>{w.en=0;setTime(w,e);if(x<w.bridge.x0){w.bridge.st='down';w.bridge.y0=R.GY}if(x<w.cliff.x0)w.snake.st='gone'},run=(w,name)=>{n++;if(!play(w))fail.push(name+' '+at(w))};
 for(let s=1;s<=12;s++)for(const e of[1,2,3]){const C=R.make({},s);
  for(let cp=0;cp<C.cps.length;cp++)if(mine()){const w=R.make({},s),c=w.cps[cp],q=w.ground.find(p=>c>=p.x0&&c<=p.x1);A(q,'checkpoint on ground');w.cp=cp;w.h.x=c;w.h.y=q.y0-5;ready(w,e,c);run(w,`seed ${s} cp ${cp} time ${e}`)}
  // below: where each gap lands him
  [...C.gaps,...C.spans.map(q=>[q.a,q.b])].forEach((g,i)=>{if(!mine())return;const w=R.make({},s);w.h.x=(g[0]+g[1])/2;w.h.y=R.LOW+5;ready(w,e,w.h.x);R.fallIn(w);run(w,`seed ${s} below gap ${i} time ${e}`);if(!w.st.ups)fail.push('never came up')});
  // out of the sky: wherever he lets go of the snake
  for(let i=0;i<8;i++)if(mine()){const w=R.make({},s);w.h.x=w.star.x+(w.cliff.x0-w.star.x)*(i+.5)/8;w.h.y=-560;ready(w,e,w.h.x);run(w,`seed ${s} sky ${i} time ${e}`)}}
 sum(n,fail,`every checkpoint, landing and fall from the sky, every time, empty (part ${all?'all':part+1+' of 4'})`)}
if(only==='spoil'){let n=0,fail=[];for(let s=1;s<=40;s++){const w=R.make({},s);if(s%2)w.plan={snake:false,dive:[s%10]};n++;let r=s;if(!play(w,600,(w,k)=>{if(k%(60*25)===0){r=r*7+3;w.tank=[0,0,0,0];w.col=0;R.strikeBell(w,w.bells[r%w.bells.length],1+r%3)}}))fail.push(s+'@'+(w.h.x|0)+' T'+w.era)}
 console.log(`somebody else turns the time and empties the tanks every 25 s: ${n-fail.length}/${n}`,fail.slice(0,8).join(' | '));bad+=fail.length}
if(only==='rules'){
 const run=(w,sec,i=idle)=>{const ev=[];for(let n=0;n<sec*60;n++){R.step(w,DT,typeof i==='function'?i(n):i);ev.push(...w.ev.map(e=>e.t))}return ev},start=(P={})=>{const w=R.make(P,3);run(w,1.5);return w};
 const one=(k,o={})=>n=>({mv:0,...o,[k]:n===0}),go=(w,x,keep)=>{w.h.x=x;w.h.y=440;w.h.vx=w.h.vy=0;w.h.dir=-1;if(!keep){w.las=[];w.mon=[]}run(w,.2)},has=(w,c,n=1)=>{w.tank=[0,0,0,0];w.tank[c]=n;w.col=c};
 // the head
 {const w=start();w.s.st='fly';w.s.x=10010;w.s.y=300;w.s.idle=0;const e=w.en;R.step(w,DT,{mv:0,ping:true});const r=w.rings.at(-1);A(Math.abs(r.x-w.s.x)<30&&Math.abs(r.x-w.h.x)>200,'the ring starts at the head');A(Math.abs(e-w.en-1)<.01,'it costs 1')}
 {const w=start();w.h.x=10010;w.h.dir=1;w.mon=[];const ev=run(w,2,one('throw'));A(ev.includes('knock')&&w.s.st==='fly','it bounces and stays out');const e2=run(w,1.5,one('throw'));A(e2.includes('recall')&&e2.includes('home'),'second press brings it home')}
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
 {const w=start();go(w,10160);has(w,3);const ev=run(w,.3,n=>({mv:0,throw:n===0||n===8}));A(ev.includes('splash')&&w.rings.some(r=>r.c===3),'a second press lets the colour go in the air')}
 {const w=start();go(w,10160);has(w,3);run(w,.1,one('throw'));has(w,1);w.tank[3]=1;run(w,1.5);A(w.col===1&&w.tank[1]===1&&!w.tank[3],'switching in flight does not change what flies')}
 {const w=start(),m=w.mon[0];w.las=[];w.h.x=m.x+150;w.h.y=440;has(w,3);w.en=8;run(w,.6,one('ping'));const x=m.x;run(w,1);A(m.ice>0&&m.x===x&&!m.solid,'blue freezes a monster')}
 // the time bell
 for(const how of['ping','throw'])for(const[c,k]of[[1,0],[3,2]]){const w=start(),b=w.bells[k];go(w,k?w.spans[1].b+30:b.x+120);has(w,c);w.en=6;const q=w.spans[k?1:0];A(!R.spanOn(w,q));const ev=run(w,3,one(how));A(ev.includes('time')&&w.era===c&&R.spanOn(w,q),`${how} in colour ${c} turns the time`)}
 {const w=start();go(w,w.bells[0].x+120);has(w,1);w.en=6;run(w,1,one('ping'));A(R.eraAt(w,w.bells[0].x)===1&&R.eraAt(w,100)===2,'the change spreads from the bell');run(w,6);A(R.eraAt(w,100)===1&&!w.waves.length,'and reaches everything')}
 {const w=start();go(w,w.bells[0].x+120);w.en=6;run(w,2,one('ping'));A(w.era===2,'white rings it but turns nothing');const ev=run(w,2,one('throw',{up:true}));A(w.era===2&&ev.includes('toll')&&ev.includes('glimpse'),'a white head on the bell shows the room')}
 {const w=start();go(w,w.gates[0].x+120);setTime(w,1);run(w,1,{mv:-1});A(w.h.x>w.gates[0].x+30,'then the gate is shut');setTime(w,2);run(w,.7,{mv:-1});A(w.h.x<w.gates[0].x,'now it stands open')}
 {const w=start();go(w,w.gates[0].x-4);setTime(w,3);run(w,.1);A(Math.abs(w.h.x-w.gates[0].x)>=35&&w.h.ground,'a closing gate pushes him aside')}
 {const w=start();setTime(w,1);go(w,w.thorns[0].x+80);run(w,1,{mv:-1});A(w.h.x<w.thorns[0].x,'then no thorns grew');}
 {const w=start(),m=w.mon[0];w.las=[];setTime(w,1);w.h.x=m.x;w.h.y=440;run(w,2,one('ping'));A(w.st.hits===0&&m.stone&&w.mon.includes(m),'then the monsters were statues')}
 {const w=start(),q=w.spans[0];setTime(w,1);go(w,(q.a+q.b)/2);A(w.h.ground,'the bridge of then carries');setTime(w,2);run(w,1.2);A(w.st.falls===1||!w.h.ground,'now it is gone');A(!w.below||R.cellar(w,w.h.x).up>q.b,'and the way up is on the near side')}
 // a fall leads down, not back
 const near=(a,b,m,d=1)=>A(Math.abs(a-b)<=d,`${m}: ${a} / ${b}`),drop=(w,g)=>{w.las=[];w.mon=[];w.h.x=(g[0]+g[1])/2;w.h.y=445;w.h.vx=0;return run(w,2)};
 for(const k of[0,1,2,3,4,5]){const w=start();const ev=drop(w,w.gaps[k]),p=R.cellar(w,w.h.x);A(ev.includes('fall')&&w.below&&w.h.ground&&w.h.y===R.UY&&w.st.hits===0,'a fall lands below, unhurt');A(p.up>w.gaps[k][1],'the way up lies behind the gap');A(w.h.x>p.a&&w.h.x<p.b,'in its cellar')}
 {const w=start();drop(w,w.gaps[0]);run(w,8,{mv:-1});A(w.below&&w.h.x>w.deep[0].a,'a cellar is closed to the left');
  for(const e of[1,2,3]){setTime(w,e);A(R.eraAt(w,w.h.x,R.UY)===3,'below it is always the witching hour')}}
 {const w=start();drop(w,w.gaps[1]);const x=w.h.x;w.arm=0;w.en=0;w.h.x+=150;w.las=[{k:'ghoul',x:w.h.x,y:R.UY,lo:w.h.x-9,hi:w.h.x+9,d:1,id:99,low:true}];w.inv=0;const ev=run(w,.1);A(ev.includes('die')&&w.below,'who dies below stays below');near(w.h.x,x,'and starts where he landed');A(w.arm===1&&w.en>=4)}
 // the way up needs no colour, no energy and no time: throw, hold up, jump twice
 for(const e of[1,2,3])for(let k=0;k<7;k++)for(const off of[-120,0,60]){const w=R.make({},5),p=w.deep[k];w.las=[];w.mon=[];w.heaps=[];w.rock=w.rock.filter(q=>!q.heap);w.h.x=p.up;w.h.y=R.LOW+5;setTime(w,e);R.fallIn(w);w.h.x=Math.min(p.up+off,p.b-20);run(w,1.5);w.en=0;w.h.dir=p.up>=w.h.x?1:-1;const ev=run(w,7,n=>({mv:0,throw:n===0,up:true,jump:w.below&&(!!(w.h.on&&w.h.on.skull)||w.h.ground&&w.h.y<600)}));A(ev.includes('bite')&&ev.includes('stand')&&ev.includes('up')&&!w.below,`way up ${k} time ${e} from ${off}`);near(w.h.y,440,'he stands in the channel');A(w.cps[w.cp]>w.h.x-21,'and the checkpoint is not further on')}
 {const w=start();go(w,w.deep[0].up);run(w,1);A(w.h.ground&&!w.below,'from above the shaft is shut')}
 {const w=start();go(w,w.gaps[0][1]+30);w.en=12;const m={...R.make({},3).mon.find(m=>m.low),x:w.h.x,x0:w.h.x,lo:0,hi:1e5};w.mon=[m];const ev=run(w,3,one('ping'));A(!ev.includes('wake')&&m.lit<0,'sound in the channel does not wake what lives below')}
 {const w=start(),d=w=>{run(w,.1,one('ping'));return w.rings.at(-1).dur};const a=d(w);drop(w,w.gaps[0]);w.en=6;A(d(w)<a*.7,'below sound fades sooner')}
 // the tree: sown then, grown now
 {const w=start(),T=w.tree;go(w,T.x+150);w.bells=[];has(w,2);w.en=8;let ev=run(w,2,one('ping'));A(ev.includes('wilt')&&!T.sown&&!R.treeOn(w),'sown now it withers');setTime(w,1);has(w,2);ev=run(w,2,one('ping'));A(ev.includes('sow')&&T.sown&&!R.treeOn(w),'then it is only sown');setTime(w,2);A(R.treeOn(w),'now it stands');setTime(w,3);A(R.treeOn(w),'also in the witching hour')}
 {const w=start(),T=w.tree;go(w,T.x+200);setTime(w,1);has(w,2);w.en=8;run(w,4,one('ping'));A(T.sown&&w.era===2&&R.treeOn(w),'one green ring sows it and turns the time')}
 for(const how of[{},{down:true}]){const w=start(),T=w.tree;go(w,T.x+130);setTime(w,1);has(w,2);run(w,3,one('throw',how));A(T.sown,'a green throw sows it too')}
 {const w=start();go(w,w.tree.x+60);run(w,6,n=>({mv:-1,jump:n%40===0}));A(w.h.x>w.cliff.x1,'without the tree nobody climbs the cliff')}
 // the snake comes once; on the third stroke he jumps
 const cliff=(w)=>{w.las=[];w.mon=[];w.h.x=w.cliff.x0+8;w.h.y=w.cliff.y0-1;w.h.vx=w.h.vy=0;w.h.dir=-1},leap=(t,w=R.make({},4))=>{cliff(w);let n0=-1;const ev=run(w,4,n=>{if(w.snake.st==='call'&&n0<0)n0=n;const k=(n-n0)/60;return{mv:n0>=0&&k>=t?-1:0,jump:n0>=0&&k>=t&&k<t+.016}});return[w,ev]};
 for(const t of[1.85,2.1,2.35]){const[w,ev]=leap(t);A(ev.filter(e=>e==='beat').length===4&&ev.includes('catch')&&w.st.snake===1,'on the third stroke he catches it '+t)}
 for(const t of[.3,1.3,2.8]){const[w,ev]=leap(t);A(ev.includes('miss')&&w.st.snake===-1,'too early or too late he misses it '+t);run(w,8);A(w.snake.st==='gone');cliff(w);const e2=run(w,5);A(!e2.includes('beat'),'and it does not come again');A(!w.done)}
 {const[w,ev]=leap(2.1);run(w,40);A(w.snake.st==='gone'&&!(w.h.on&&w.h.on.snake),'who stands still is left behind by its tail')}
 {const w=R.make({},4);cliff(w);w.snake.st='ride';w.snake.hd=134;w.snake.tl=100;w.snake.ri=130;w.h.x=w.star.x+30;w.h.y=w.star.y+61;w.tank=[0,0,1,0];const ev=run(w,7);A(ev.includes('star')&&w.cap===4&&w.h.ground&&!w.below&&w.st.hits===0);A.deepEqual(w.tank,[0,4,4,4],'the bell in the sky: one more in every tank, and all full');A(w.h.x>w.spans[2].b&&w.h.x<w.gates[1].x,'the light sets him down between gate and island')}
 // the island: one bell, two times
 {const w=start();go(w,(w.spans[3].b+w.spans[2].a)/2);setTime(w,1);A(R.spanOn(w,w.spans[2])&&!R.spanOn(w,w.spans[3]));setTime(w,3);A(!R.spanOn(w,w.spans[2])&&R.spanOn(w,w.spans[3]),'on the island the bridge goes and the dead come')}
 // neither long gap can be jumped
 for(let s=1;s<=40;s++){const w=R.make({},s);for(const q of w.spans)A(q.b-q.a>300);for(let i=1;i<w.lamps.length;i++)for(const b of w.bells)A(w.lamps[i].y>R.LOW||Math.abs(b.x-w.lamps[i].x)>50,'lamp under a bell')}
 console.log('single rules ok')}
process.exit(bad?1:0);
