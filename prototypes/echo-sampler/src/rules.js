'use strict';
// Rules of the dark channel, no drawing. Runs in the browser and in node (test.cjs).
const RULES=(()=>{const{abs,min,max,hypot,sin,cos,sign,atan2,PI,floor}=Math;
const SPD=640,MAX=12,GY=440,SP=195,JV=500,G=1080,WARN=.4,FADE=.5;
const clamp=(x,a,b)=>x<a?a:x>b?b:x;
const LEVELS=[[1,300],[3,620],[5,1050]]; // hold: cost, reach
const COST={1:0,2:2,3:.8,4:2,5:2};
const DEF={reach:1,dur:3,cost:1,mon:1,harmless:true,shift:true};
function rng(s){return()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}

function make(v,P={},seed=1){P=Object.assign({},DEF,P);const r=rng(seed*7919+13),s=()=>P.shift?(r()*2-1)*40:0,w={v,P,seed};
 const gap=(c,wd)=>{c+=s();return[c-wd/2,c+wd/2]};
 const g1=gap(3205,112),g2=gap(2620,118),g3=gap(1720,v===5?250:166),g4=gap(1110,132),g5=gap(800,120),step=2330+s();
 const p=(a,b,y,o={})=>({x0:a,x1:b,y,...o});
 w.plats=[p(g1[1],3900,GY),p(g2[1],g1[0],GY),p(step,g2[0],GY-70),p(g3[1],step,GY),p(g4[1],g3[0],GY),p(g5[1],g4[0],GY-60),p(-200,g5[0],GY)];
 if(v!==5)w.plats.push(p(1720-26+(g3[0]+g3[1])/2-1720,1720+26+(g3[0]+g3[1])/2-1720,GY-40,{stone:true}));
 w.gaps=[g1,g2,g3,g4,g5];w.step=step;
 const on=x=>w.plats.find(q=>!q.stone&&x>=q.x0&&x<=q.x1);
 const m=(x,i)=>{const q=on(x);return{id:i,x,x0:x,y:q.y,lo:q.x0+34,hi:q.x1-34,lure:0,tx:x,dir:1,solid:false,lit:-1}};
 w.mon=[2890,2180,1960,1330,(g5[1]+g4[0])/2,430].map(m);if(v===5)w.mon.splice(2,1);
 w.las=[{k:'raven',cx:(g3[0]+g3[1])/2,x:0,y:0,id:20},{k:'ghoul',x:1400,y:GY,lo:1230,hi:g3[0]-90,d:1,id:21}];
 if(v===5)w.las=[{k:'ghoul',x:560,y:GY,lo:300,hi:g5[0]-60,d:1,id:21}];
 w.sparks=[g1,g2,g3,g4,g5].map(([a,b],i)=>({x:(a+b)/2,y:[325,300,285,270,300][i],on:true}));w.sparks.push({x:700,y:315,on:true});
 w.cps=[3560,step-45,g3[0]-50];w.cp=0;
 if(v===5){w.thorn={x:2050,burnt:0,hot:false};w.vine={a:g3[0],b:g3[1],t:0,g:0};w.axe={x:1385,frz:0,a:0,ph:0}}
 w.h={x:3560,y:-60,vx:0,vy:0,dir:-1,ph:0,rot:0,air:true,still:false,scarf:null};
 w.en=6;w.arm=1;w.inv=0;w.kn=0;w.rings=[];w.sk={st:0};w.t=0;w.chg=-1;w.beat=1.2;w.col=0;w.still=0;w.coy=0;w.buf=0;w.ev=[];w.done=false;w.quiet=false;
 w.st={pings:0,hits:0,falls:0,kills:0,ghosted:0,time:0};return w}

const reachOf=(w,e=w.en)=>(140+min(e,MAX)*75)*w.P.reach;
function level(w){if(w.chg<0)return-1;const want=w.chg<.28?0:w.chg<.65?1:2;let l=-1;for(let i=0;i<=want;i++)if(w.en>=LEVELS[i][0]*w.P.cost-1e-6)l=i;return l}
// reach the next ping would have, for the preview ring
function preview(w){if(w.v===1){const l=level(w);return l<0?0:LEVELS[l][1]*w.P.reach}return w.en>=costOf(w)-1e-6?reachOf(w):0}
const costOf=w=>(COST[w.v]+(w.v===5&&w.col?1:0))*w.P.cost;
function ping(w,x,y,R,cost,c=0){w.en=max(0,w.en-cost);w.rings.push({x,y,R,t:0,c,hit:{}});w.st.pings++;w.ev.push({t:'ping',x,y,R,c})}
// age of the light on a point, -1 = dark. solid: bright long enough to be real
function lit(w,x,y,z=0){let best=-1,solid=false;for(const r of w.rings){const d=hypot(x-r.x,y-r.y,z*.5);if(d>r.R)continue;const a=r.t-d/SPD;if(a<0||a>w.P.dur)continue;if(best<0||a<best)best=a;if(a>=WARN&&a<w.P.dur-FADE)solid=true}return{a:best,solid}}
function gain(w,n,x,y){w.en=min(MAX,w.en+n);w.ev.push({t:'gain',n,x,y})}
function back(w){const c=w.cps[w.cp],q=w.plats.find(p=>!p.stone&&c>=p.x0&&c<=p.x1);Object.assign(w.h,{x:c,y:q.y-90,vx:0,vy:0,air:true,scarf:null,dir:-1});w.arm=1;w.inv=1.2;w.kn=0;w.en=max(w.en,4);w.sk={st:0};w.rings=[];w.chg=-1;for(const m of w.mon){m.lure=0;if(abs(m.x-c)<170)m.x=clamp(c-240,m.lo,m.hi)}}
function hurt(w,from){if(w.inv>0)return;w.st.hits++;w.ev.push({t:'hit',x:w.h.x,y:w.h.y-50});if(!w.arm){w.ev.push({t:'die'});back(w);return}w.arm=0;w.inv=1.7;w.kn=.3;w.h.vy=-230;w.h.air=true;w.h.vx=sign(w.h.x-from||1)*230}

function step(w,dt,i){w.ev=[];if(w.done)return;w.t+=dt;w.st.time+=dt;const h=w.h,P=w.P;
 w.inv=max(0,w.inv-dt);w.kn=max(0,w.kn-dt);
 // --- bell
 if(w.v===5&&i.sel)w.col=(w.col+i.sel+4)%4;
 const bx=h.x,by=h.y-50;
 if(w.v===1){if(i.pingPress)w.chg=0;if(w.chg>=0){w.chg+=dt;if(!i.ping){const l=level(w);if(l>=0)ping(w,bx,by,LEVELS[l][1]*P.reach,LEVELS[l][0]*P.cost);else w.ev.push({t:'empty'});w.chg=-1}}}
 if(w.v===2||w.v===5){if(i.pingPress){if(w.en>=costOf(w)-1e-6)ping(w,bx,by,reachOf(w),costOf(w),w.v===5?w.col:0);else w.ev.push({t:'empty'})}}
 if(w.v===3){w.quiet=!!i.ping;if(w.quiet){w.beat=max(w.beat,.35);if(w.en<6)w.en=min(6,w.en+.55*dt)}else{w.beat-=dt;if(w.beat<=0){w.beat=2.2;const c=min(w.en,costOf(w));ping(w,bx,by,reachOf(w),c)}}}
 const thr=w.v===4?i.pingPress||i.throw:i.throw;
 if(thr&&!w.sk.st){const sy=h.y-87,t=[...w.mon.filter(m=>m.solid).map(m=>({x:m.x,y:m.y-38})),...w.las.map(l=>({x:l.x,y:l.y-(l.k==='ghoul'?50:0)}))].filter(t=>(t.x-h.x)*h.dir>0&&abs(t.x-h.x)<430).sort((a,b)=>abs(a.x-h.x)-abs(b.x-h.x))[0];
  const a=i.up?atan2(-1,h.dir):t?atan2(t.y-sy,t.x-h.x):atan2(w.v===4?.12:0,h.dir);w.sk={st:1,x:h.x+h.dir*10,y:sy,vx:cos(a)*720,vy:sin(a)*720,t:0,r:0};w.ev.push({t:'throw'})}
 // --- skull
 const k=w.sk,skPing=()=>{if(w.v===4&&!k.rang){k.rang=true;if(w.en>=costOf(w)-1e-6)ping(w,k.x,k.y,reachOf(w),costOf(w));else w.ev.push({t:'empty'})}};
 if(k.st){k.t+=dt;k.r+=dt*15;if(k.st===1){const q=w.plats.find(q=>k.x>q.x0&&k.x<q.x1&&k.y>q.y-10&&k.y<q.y+40);if(q||k.t>.55){if(q)k.y=min(k.y,q.y-12);skPing();k.st=2}}
  if(k.st===2){const dx=h.x-k.x,dy=h.y-87-k.y,d=hypot(dx,dy)||1,f=1-.00003**dt;k.vx+=(dx/d*820-k.vx)*f;k.vy+=(dy/d*820-k.vy)*f;if(d<30||k.t>3)w.sk={st:0}}
  if(w.sk.st){k.x+=k.vx*dt;k.y+=k.vy*dt}}
 // --- rings
 for(const r of w.rings)r.t+=dt;w.rings=w.rings.filter(r=>r.t<r.R/SPD+P.dur);
 const wave=(r,x,y,id)=>{if(r.hit[id])return false;const d=hypot(x-r.x,y-r.y);if(d<r.R&&r.t*SPD>=d){r.hit[id]=1;return true}return false};
 // --- dark monsters: a ping shows them, makes them real and calls them
 for(const m of w.mon){for(const r of w.rings)if(wave(r,m.x,m.y-30,'m'+m.id)){m.lure=5;m.tx=r.x;w.ev.push({t:'wake',x:m.x,y:m.y-40})}
  m.lure=max(0,m.lure-dt);const goal=m.lure>0?m.tx:m.x0+sin(w.t*.5+m.id)*70,d=goal-m.x,v=(m.lure>0?74:30)*P.mon;if(abs(d)>4){m.dir=sign(d);m.x=clamp(m.x+sign(d)*min(abs(d),v*dt),m.lo,m.hi)}
  const L=lit(w,m.x,m.y-30);m.lit=L.a;m.solid=L.solid;
  const touch=abs(m.x-h.x)<36&&h.y>m.y-58&&h.y<m.y+12;
  if(touch&&(m.solid||!P.harmless))hurt(w,m.x);else if(touch&&!m.solid){if(!m.in){m.in=true;w.st.ghosted++;w.ev.push({t:'through',x:m.x,y:m.y-35})}}if(!touch)m.in=false;
  if(w.sk.st&&m.solid&&hypot(k.x-m.x,k.y-(m.y-38))<48){m.dead=true;w.st.kills++;gain(w,2,m.x,m.y-38);w.ev.push({t:'kill',x:m.x,y:m.y-38});skPing();k.st=2}}
 w.mon=w.mon.filter(m=>!m.dead);
 // --- laser monsters: always there
 for(const l of w.las){if(l.k==='raven'){l.x=l.cx+sin(w.t*.95)*150;l.y=262+sin(w.t*1.9)*46;l.f=sign(cos(w.t*.95))||1}else{l.x+=l.d*58*P.mon*dt;if(l.x<l.lo)l.d=1;if(l.x>l.hi)l.d=-1;l.f=l.d}
  const cy=l.k==='raven'?l.y:l.y-50,ry=l.k==='raven'?70:98;if(abs(l.x-h.x)<34&&abs(cy-(h.y-46))<ry)hurt(w,l.x);
  if(w.sk.st&&hypot(k.x-l.x,k.y-cy)<50){l.dead=true;w.st.kills++;gain(w,2,l.x,cy);w.ev.push({t:'kill',x:l.x,y:cy,c:1});skPing();k.st=2}}
 w.las=w.las.filter(l=>!l.dead);
 // --- colours ride on the ping
 let extra=[];
 if(w.v===5){const t=w.thorn,n=w.vine,a=w.axe;for(const r of w.rings){if(r.c===1&&wave(r,t.x,GY-60,'t'))t.hot=true;if(r.c===2&&min(hypot(n.a-r.x,GY-r.y),hypot(n.b-r.x,GY-r.y))<r.R&&!r.hit.v&&r.t*SPD>=min(abs(n.a-r.x),abs(n.b-r.x))){r.hit.v=1;n.t=9;w.ev.push({t:'grow'})}if(r.c===3&&wave(r,a.x,GY-90,'a')){a.frz=6;w.ev.push({t:'freeze',x:a.x,y:GY-90})}}
  if(t.hot&&t.burnt<1)t.burnt=min(1,t.burnt+dt/.8);n.t=max(0,n.t-dt);n.g=clamp(n.g+(n.t>0?dt/.9:-dt/.5),0,1);if(n.g>.96)extra.push({x0:n.a-12,x1:n.b+12,y:GY,stone:true});
  a.frz=max(0,a.frz-dt);if(!a.frz)a.ph+=dt*2.3;a.a=sin(a.ph)*.45;if(!a.frz&&abs(a.x+sin(a.a)*390-h.x)<48&&-10+cos(a.a)*430>h.y-95)hurt(w,a.x+sin(a.a)*390)}
 // --- body
 let mv=w.kn>0?0:i.mv||0;if(mv)h.dir=mv;if(w.kn<=0)h.vx+=(mv*SP-h.vx)*(1-(h.air?.004:.0000006)**dt);h.still=abs(h.vx)<18;h.ph+=dt*abs(h.vx)*.074;
 w.buf=i.jump?.12:max(0,w.buf-dt);w.coy=h.air?max(0,w.coy-dt):.09;
 if(w.buf>0&&w.coy>0){h.vy=-JV;h.air=true;w.buf=w.coy=0;w.ev.push({t:'jump'})}
 h.x=clamp(h.x+h.vx*dt,40,3820);const all=[...w.plats,...extra],over=q=>h.x>q.x0-7&&h.x<q.x1+7;
 for(const q of w.plats)if(!q.stone&&h.x>q.x0-9&&h.x<q.x1+9&&h.y>q.y+14){h.x=h.x-q.x0<q.x1-h.x?q.x0-9:q.x1+9;h.vx=0}
 if(w.v===5&&w.thorn.burnt<.9&&abs(h.x-w.thorn.x)<34&&h.y>GY-190){h.x=w.thorn.x+(h.x>w.thorn.x?34:-34);h.vx=0;if(!w.pr){w.pr=1;w.ev.push({t:'thorn'})}}else w.pr=0;
 if(!h.air){if(!all.some(q=>over(q)&&abs(q.y-h.y)<3)){h.air=true;h.vy=0}}
 else{const y0=h.y;h.vy+=G*dt;h.y+=h.vy*dt;if(h.vy>0)for(const q of all)if(over(q)&&y0<=q.y+12&&h.y>=q.y){h.y=q.y;h.vy=0;h.air=false;w.ev.push({t:'land'});break}}
 h.rot+=((h.air?h.dir*.12:h.vx*.0005)-h.rot)*.15;
 if(h.y>680){w.st.falls++;w.ev.push({t:'fall'});back(w)}
 // --- energy
 for(const s of w.sparks)if(s.on&&abs(s.x-h.x)<36&&abs(s.y-(h.y-50))<66){s.on=false;gain(w,2,s.x,s.y)}
 w.still=h.still&&!h.air&&!i.ping?w.still+dt:0;if(w.still>.8){const cap=max(3,w.v===1?w.P.cost:costOf(w));if(w.en<cap)w.en=min(cap,w.en+.7*dt)};
 w.cps.forEach((c,n)=>{if(n>w.cp&&!h.air&&h.x<c+20){w.cp=n;w.ev.push({t:'cp'})}});
 if(h.x<120&&!h.air){w.done=true;w.ev.push({t:'win'})}}

// plays by itself; knows the map. Used for the demo and for the test.
function bot(w){const h=w.h,i={mv:-1,jump:false,ping:false,pingPress:false,throw:false,up:false,sel:0};
 const P=[...w.plats];if(w.v===5&&w.vine.g>.96)P.push({x0:w.vine.a-12,x1:w.vine.b+12,y:GY,stone:true});
 const cur=P.filter(q=>h.x>q.x0-8&&h.x<q.x1+8&&q.y>=h.y-4).sort((a,b)=>a.y-b.y)[0],nxt=P.filter(q=>q!==cur&&q.x1<(cur?cur.x0:h.x)+14&&q.x1<h.x+14).sort((a,b)=>b.x1-a.x1)[0];
 const d=w.demo||(w.demo={p:.6,hold:0});d.p-=1/60;
 if(h.air){const t=nxt&&(!cur||h.y>cur.y+2||h.x<cur.x0+30)?nxt:null;if(t&&t.stone&&t.x1-t.x0<80){const c=(t.x0+t.x1)/2;i.mv=h.x+h.vx*.12>c+6?-1:h.x+h.vx*.12<c-6?1:0}return i}
 const edge=cur?h.x-cur.x0:999,gapAhead=nxt&&nxt.x1<cur.x0-4,up=nxt&&nxt.y<cur.y-10;
 const rv=w.las.find(l=>l.k==='raven');
 // ping now and then
 const sees=w.rings.length>0;
 if(w.v===1){if(d.hold>0){d.hold-=1/60;i.ping=d.hold>0}else if(!sees&&w.en>=2&&d.p<0){d.hold=w.en>7?.8:w.en>4?.4:.1;i.pingPress=i.ping=true;d.p=3}}
 else if(w.v===2||w.v===4){if(!sees&&w.en>=1&&d.p<0&&!w.sk.st){i.pingPress=true;d.p=2.6}}
 else if(w.v===3)i.ping=w.en<2.5||d.q>0?(d.q=w.en<5?1:0,true):false;
 // dangers on the same ground
 const near=[...w.mon.filter(m=>m.solid||!w.P.harmless).map(m=>({x:m.x,y:m.y})),...w.las.filter(l=>l.k==='ghoul').map(l=>({x:l.x,y:l.y}))].filter(m=>(abs(m.y-h.y)<20||nxt&&m.x<nxt.x1&&m.x>nxt.x1-190&&edge<150)&&abs(m.x-h.x)<330).sort((a,b)=>abs(a.x-h.x)-abs(b.x-h.x))[0];
 if(near){const dx=near.x-h.x,a=abs(dx);if(!w.sk.st&&a<300){if(sign(dx)!==h.dir)i.mv=sign(dx);else i.throw=true}else if(w.sk.st&&a<150&&a>40)i.mv=-sign(dx)*(h.x-cur.x0>40&&cur.x1-h.x>40?1:0);if(edge<40&&a<330&&dx<0)i.mv=0;if(i.mv===0||i.throw)return i}
 if(w.v===5){const t=w.thorn,n=w.vine,a=w.axe,want=t.burnt<.9&&h.x>t.x&&h.x-t.x<170?1:n.g<.97&&h.x>n.b&&h.x-n.b<70?2:!a.frz&&h.x>a.x&&h.x-a.x<420&&h.x-a.x>150?3:0;
  if(want){i.mv=0;if(want===1&&t.hot||want===2&&n.t>0)return i;if(w.col!==want)i.sel=d.s=d.s===1?0:1;else if(w.en>=costOf(w)&&d.p<0){i.pingPress=true;d.p=1}return i}
  if(w.en>6&&d.p<0&&!sees&&w.col===0){i.pingPress=true;d.p=3}}
 if(rv&&cur&&gapAhead&&edge<60&&abs(rv.cx-cur.x0)<170){if(!w.sk.st&&abs(rv.x-h.x)<400&&rv.x<h.x)i.throw=true;i.mv=0;if(h.dir>0)i.mv=-1;return i}
 if((gapAhead||up)&&edge<16)i.jump=true;return i}
return{make,step,bot,lit,preview,level,reachOf,costOf,LEVELS,DEF,MAX,SPD,GY,WARN,FADE}})();
if(typeof module!=='undefined')module.exports=RULES;
