'use strict';
// Throwaway, round 4, the colour bell: one version. Three tanks, one point per suck, colour in the ring and in the throw,
// and great bells: whatever colour reaches one sends the whole channel into the time of that colour.
// Three layers: the channel, the underworld below it (a fall leads there, always the witching hour, the way up lies behind you),
// and the sky, which only the snake reaches: it comes once, on the third stroke you jump.
// The channel is a lit wall: everything is seen, and what is seen is dangerous. Sonar, its radius and the dark belong to the underworld,
// and to the catastrophe: once in a while the reaper cuts the lasers, and until he is driven off the channel is dark too.
// Energy in the light: only ground he treads for the first time charges him. J lets his last three burn marks (throws) strike again.
// Skull, chain and force as in Totengelaeut. No drawing. Browser and node.
// The head's numbers are Totengelaeut's (sim.js, chain.js, grip.js, pull.js), one unit = U pixels; y points down here.
const RULES=(()=>{const{abs,min,max,hypot,sin,cos,sign,sqrt,floor,round,ceil}=Math;
const U=56,DT=1/60,SPD=640,MAX=12,GY=440,BOT=700,RUN=245,JV=610,GRAV=1400,NECK=87,HR=17,SG=26*U,WARN=.4,FADE=.5;
const THROWS={up:[7.5*U,-14.5*U],flat:[13.5*U,-2*U],low:[11*U,2*U]};
const CH={max:8*U,min:1*U,climb:5*U,pump:11*U,bite:.6*U,draw:1.2*U,leap:.6,drag:1,up:.25},FORCE={wind:.9,far:14*U},LOOSE={jerk:.15,speed:6*U,from:330};
const clamp=(x,a,b)=>x<a?a:x>b?b:x;
// colours: 1 red, 2 green, 3 blue. Each one is also a time: 1 then, 2 now, 3 the witching hour. The channel starts in 2.
const SPLASH=230,SUCK={reach:330,kill:.65,ring:.55},THEN=1,NOW=2,DEAD=3,BELL={w:74,top:150,low:46,aim:300};
const 
 // layers by height: 1 below, 0 channel, -1 sky. CEIL is the rock between channel and underworld
CEIL=620,LOW=660,UY=1140,SKY=-330,layer=y=>y>LOW?1:y<SKY?-1:0,DEEP={mon:1.5,dur:.6},
 // the snake: three strokes, then its back passes the cliff; one cell = Z pixels, v and body in cells
SN={Z:40,beat:.7,n:3,v:22,body:16,late:.35,top:80,lead:22,lag:34},
// in the light: how far J carries a colour, how near a great bell must be to be rung by it, what three marks cost, new ground per energy
RING=420,NEAR=430,MARK={n:3,cost:3,keep:1000,wait:.16,len:.75,burst:95},CELL=40,TREAD=CELL/480,
 // the reaper: when the beams are cut, when he is there, when the light comes back; hits to drive him off, and how long he stays at most
DOOM={cut:1.7,here:2.5,back:1,gone:1.9,hp:3,stay:45,lurk:1.9,warn:1,rest:.8,low:40,high:150,life:7,aside:290,up:320},
DEF={reach:1,dur:4,cost:1,mon:1,tank:3,harmless:true,shift:true,stock:false,doom:.5};
function rng(s){return()=>{s|=0;s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}

function make(P={},seed=1){P=Object.assign({},DEF,P);const r=rng(seed*7919+13),s=(n=36)=>P.shift?(r()*2-1)*n:0,D1=1340,D2=1320,w={P,seed,W:8010+D1+D2};
 const X=x=>x+(x>3100?D1+D2:x>950?D1:0),gap=(c,wd)=>{c+=s();return[c-wd/2,c+wd/2]},mid=g=>(g[0]+g[1])/2,B=(a,b,y=GY)=>({x0:a,x1:b,y0:y,y1:y<-200?BOT:CEIL});
 // from right to left: jump, thorns | bell A, the stone bridge of then | swing, tear down | bell B, gate of now, thorns | the tree: sown then, grown now | cliff, snake, shaft
 // | vine, axe | bell C, the dead, gate | the island: bridge of then on one side, the dead on the other | wall, jump, thorns, ladder
 const g1=gap(X(7110),150),gs=gap(X(6230),400),g2=gap(X(5430),390),g3=gap(X(4520),360),gn=gap(4840,200),g4=gap(X(2860),330),gd=gap(X(1740),350),gr=gap(2010,330),gb=gap(1285,330),g5=gap(430,150),wall=[720+s(20),860];wall[1]=wall[0]+140;
 const step=[X(4960)+s(),g2[0]],gB=X(3700)+s(20),gC=X(1150)+s(20),tB=gB-330,cl=[gn[1],gn[1]+280],tx=cl[1]+110;
 w.top=B(wall[0],wall[1],GY-235);w.right=B(g1[1],w.W);w.low=B(g5[1],wall[0]);w.cliff=B(cl[0],cl[1],GY-315);
 w.ground=[w.right,B(gs[1],g1[0]),B(g2[1],gs[0]),B(step[0],step[1],GY-64),B(g3[1],step[0]),B(cl[1],g3[0]),w.cliff,B(g4[1],gn[0]),B(gd[1],g4[0]),B(gr[1],gd[0]),B(gb[1],gr[0]),B(wall[1],gb[0]),w.top,w.low,B(-200,g5[0]),B(w.W-40,w.W+100,-300)];
 w.gaps=[g1,g2,g3,g4,g5,gn];w.wall=wall;w.spans=[{a:gs[0],b:gs[1],e:THEN},{a:gd[0],b:gd[1],e:DEAD},{a:gr[0],b:gr[1],e:THEN},{a:gb[0],b:gb[1],e:DEAD}];w.gates=[gB,gC].map(x=>({x}));
 w.bells=[gs[1]+155,gB+230,mid(gd),tx+420,mid(gr)].map((x,id)=>({id,x,y:160,sw:0,c:0,hum:0}));w.era=w.old=NOW;w.waves=[];
 w.hooks=[{id:'a',x:mid(g2),y:62},{id:'pull',x:g3[1]-70,y:150,loaded:true},{id:'w',x:mid(wall)+48,y:62}];
 w.bridge={x0:g3[0]-16,x1:g3[1]+16,y0:GY-LOOSE.from,one:true,st:'up',t:0};
 w.tree={x:tx,sown:false,g:0,sp:0,steps:[{x0:tx+4,x1:tx+112,y0:GY-105},{x0:tx-106,x1:tx-4,y0:GY-210}].map(q=>({...q,one:true,tree:true}))};
 // the underworld: one cellar per stretch, closed to the left, with its way up at the right end
 w.deep=[[gs,g1[1]+150],[g3,g2[1]+190],[gn,tx+340],[g4,g4[1]+240],[gd,gd[1]+250],[gb,gr[1]+170],[g5,wall[1]+70]].map(([g,up],id)=>({id,a:g[0]-10,b:up+78,up}));
 w.under=[{x0:-300,x1:w.W+300,y0:UY,y1:UY+300}];{let x=w.W+300;for(const p of w.deep){w.under.push({x0:p.b,x1:x,y0:CEIL,y1:UY+300,rock:true});x=p.a}w.under.push({x0:-300,x1:x,y0:CEIL,y1:UY+300,rock:true})}
 for(const p of w.deep)w.hooks.push({id:'up'+p.id,x:p.up,y:690,low:true});
 w.lids=w.deep.flatMap(p=>[GY,555].map(y=>({x0:p.up-65,x1:p.up+65,y0:y,one:true,rung:true})));
 // the channel's ground as the body feels it: with the shafts cut in
 w.rock=[...w.under];for(const q of w.ground){let a=q.x0;for(const p of[...w.deep].reverse())if(p.up>q.x0&&p.up<q.x1){w.rock.push({...q,x0:a,x1:p.up-65});a=p.up+65}w.rock.push({...q,x0:a})}
 const m=(x,i,c=0,lo,hi)=>{const q=w.ground.find(q=>x>=q.x0&&x<=q.x1);return{id:i,c,x,x0:x,y:q.y0,lo:lo??q.x0+34,hi:hi??q.x1-34,lure:0,tx:x,dir:1,lit:-1,solid:false,drain:0}};
 w.mon=[m(X(7380),0),m(X(6760),1,0,gs[1]+34),m(X(5850),7,3),m(X(4800),2,1),m(X(4120),8,0,gB+50),m(X(3190),3,2,g4[1]+34),m(X(2310),5,3),m(X(1380),9,2,gC+50),m(600,6,1),m(tx+190,10,0,tx+60,tB-60),m(mid([gb[1],gr[0]]),11,0)];
 w.las=[{k:'ghoul',x:X(5090),y:GY-64,lo:step[0]+40,hi:step[1]-110,d:1,id:21,c:2},{k:'raven',cx:mid(g5),x:0,y:0,id:20}];
 // what lives below: bones to climb over, dark monsters, and ghouls that are always there and come for him
 const dm=(x,i,lo,hi,c=0)=>w.mon.push({id:i,c,x,x0:x,y:UY,lo,hi,lure:0,tx:x,dir:1,lit:-1,solid:false,drain:0,low:true}),gh=(lo,hi,i,c=0)=>w.las.push({k:'ghoul',x:hi-10,y:UY,lo,hi,d:-1,id:i,c,low:true});
 w.heaps=[];[[gs[1]+60,g1[0]-40],[g3[1]+50,g2[0]-50],[gn[1]+40,tx+215],[gb[1]+30,gr[0]-30],[g5[1]+20,wall[1]-40]].forEach(([a,b],k)=>{const c=a+(b-a)*.36,q={x0:c-45,x1:c+45,y0:UY-84,y1:UY+300,heap:true};w.heaps.push(q);w.rock.push(q);gh(q.x1+40,b,30+k,k===1?1:0);if(b-a>420)gh(a+10,q.x0-44,35+k);dm(a+20,40+k,a-60,q.x0-34);dm(b-60,50+k,q.x1+34,b+40,k%2?3:0)});
 dm(g4[1]+70,60,g4[0]+40,g4[1]+150,2);dm(gd[1]+70,61,gd[0]+40,gd[1]+160);dm(g2[1]+40,62,g2[0]+30,g2[1]+110);
 const sp=(x,y,n=2)=>({x,y,n,on:true});w.sparks=[sp(mid(g1),290),sp(mid(gs),330),sp(mid(g2)-95,190),sp(mid(g2),-62,5),sp(mid(g3),330),sp(mid(g4),300),sp(mid(gd),330),sp(mid(wall),90,2),sp(mid(g5),285),sp(mid(gr),330),sp(mid(gb),330),...w.heaps.map(q=>sp((q.x0+q.x1)/2,UY-150))];
 w.start=X(7690);w.cps=[w.start,gs[0]-60,X(5120),g3[0]-60,tB-100,gn[0]-60,g4[0]-50,gd[0]-110,(gb[1]+gr[0])/2,wall[0]-60];w.cp=0;
 const L=(x,c,y=245)=>({x,y,c,f:1});w.thorns=[X(6850),tB,185].map(x=>({x,burnt:0,hot:false}));w.vine={a:g4[0],b:g4[1],t:0,g:0};w.axe={x:X(2410),frz:0,a:0,ph:0};
 // every pocket between two obstacles has the lamps it needs, also when he comes back or the time turns behind him. Below none is needed, they only help
 w.lamps=[L(g1[0]-45,1),L(gs[1]+50,1),L(g3[0]-50,2),L(g3[0]-160,3),L(g3[0]-270,1),L(gB-150,1),L(g4[1]+150,2),L(g4[0]-50,3),L(gd[1]+70,3),L(gd[0]-90,2),L(g5[0]-45,1),L(tx+180,1),L(tx+260,2),L(gr[1]+65,1),L((gb[1]+gr[0])/2,3),...w.heaps.map((q,k)=>L(q.x0-90,k%2?1:3,UY-195))];
 w.snake=layPath(mid(gn));w.star={x:w.snake.end[0]+40,y:w.snake.end[1]-62,on:true};for(const q of w.snake.seg.slice(1))if(!q.last)w.sparks.push({x:(q.x0+q.x1)/2,y:q.y0-56,n:1,on:true,sky:true});
 {const d=rng(seed*3571+5),yes=d()<P.doom,at=[X(4180),X(2110),X(1410)][floor(d()*3)];w.doom={st:'wait',at:yes?at:-1e9,t:0,hp:0,x:0,y:0,side:-1,ph:'lurk',pt:0,n:0,lit:-1,hurt:0,hide:0,life:0,cut:null}}w.dk=false;w.cuts=[];w.marks=[];w.mk=null;w.trod={};
 w.h={x:w.start,y:-80,w:14,h:100,vx:0,vy:0,dir:-1,ph:0,rot:0,air:true,ground:false,on:null,still:false,scarf:null,hang:false,fling:false,slip:0,frz:0};
 w.s={st:'home',x:0,y:0,vx:0,vy:0,a:0,idle:0,ring:null,len:0,col:0};w.below=false;w.pit=null;w.glide=false;
 w.cap=P.tank; // how much one tank holds: the only place. The bell in the sky adds one
 w.en=6;w.arm=1;w.inv=0;w.kn=0;w.rings=[];w.t=0;w.col=0;w.tank=[0,0,0,0];w.lcd=0;w.still=0;w.coy=0;w.buf=0;w.ev=[];w.done=false;w.suck=0;
 w.st={marks:0,struck:0,doom:0,reaped:0,pings:0,hits:0,falls:0,kills:0,sucked:0,swings:0,ghosted:0,times:0,ups:0,snake:0,sky:0,time:0};headHome(w);return w}

// ---- the snake is the level: a path in cells, of which only the stretch between tail and head is there
function layPath(sx){const Z=SN.Z,P=[[sx,SN.top+31*Z]],seg=[],go=(dx,dy,n)=>{for(let i=0;i<n;i++){const q=P.at(-1);P.push([q[0]+dx*Z,q[1]+dy*Z])}},hor=n=>{const a=P.length-1;go(-1,0,n);seg.push({a,b:P.length-1,x0:P.at(-1)[0],x1:P[a][0],y0:P[a][1]})};
 go(0,-1,31);hor(6);for(let i=0;i<8;i++){go(0,-1,2);hor(5)}hor(2);for(let i=0;i<2;i++){go(0,1,6);hor(3);seg.at(-1).dip=true;go(0,-1,6);hor(5)}seg.at(-1).last=true;
 return{P,seg,end:P.at(-1),st:'wait',t:0,hd:-99,tl:-99,mark:{x:sx-70,y:SN.top}}}
const SNAKES=['call','ride','missed','bless'];
// the parts of its back that carry right now
function backs(w){const n=w.snake,out=[];if(!SNAKES.includes(n.st))return out;for(const q of n.seg){if(q.b<=n.tl||q.a>=n.hd)continue;const r=q.x1-max(0,n.tl-q.a)*SN.Z,l=q.x1-min(q.b-q.a,n.hd-q.a)*SN.Z;if(r-l>6)out.push({x0:l,x1:r,y0:q.y0,one:true,snake:q})}return out}
function stepSnake(w,dt){const n=w.snake,h=w.h,on=h.ground&&h.on&&h.on.snake,T=SN.beat*SN.n;
 if(n.st==='wait'){const c=w.cliff;if(h.ground&&!w.below&&abs(h.y-c.y0)<3&&h.x>c.x0-14&&h.x<c.x1+14){n.st='call';n.t=0;n.hd=31-SN.v*(T+SN.late);n.tl=n.hd-SN.body;w.ev.push({t:'beat',n:0,x:n.mark.x,y:n.mark.y})}return}
 if(n.st==='gone')return;
 if(n.st==='call'){const k=floor(n.t/SN.beat);n.t+=dt;n.hd+=SN.v*dt;n.tl=n.hd-SN.body;const k2=floor(n.t/SN.beat);if(k2>k&&k2<=SN.n)w.ev.push({t:'beat',n:k2,x:n.mark.x,y:n.mark.y});
  if(on){n.st='ride';n.ri=31;w.st.snake=1;w.ev.push({t:'catch',x:h.x,y:h.y})}else if(n.tl>37){n.st='missed';w.st.snake=-1;w.ev.push({t:'miss',x:n.mark.x,y:n.mark.y})}return}
 if(n.st==='missed'){n.hd+=SN.v*dt;n.tl+=SN.v*dt;if(n.tl>n.P.length)n.st='gone';return}
 if(n.st==='bless'){n.t+=dt;if(n.t>1.1){n.st='gone';w.glide=true;w.ev.push({t:'glide',x:h.x,y:h.y})}return}
 if(on){const q=h.on.snake;n.ri=q.a+(q.x1-h.x)/SN.Z}
 n.hd=min(n.P.length-1,n.hd+dt*clamp((n.ri+SN.lead-n.hd)*3,2.5,15));n.tl+=dt*clamp((n.hd-n.tl-SN.lag)*.6,2.8,9);
 const s=w.star;if(s.on&&abs(h.x-s.x)<44&&abs(h.y-50-s.y)<90){s.on=false;n.st='bless';n.t=0;w.cap++;w.tank=[0,w.cap,w.cap,w.cap];w.en=MAX;w.st.sky=1;w.ev.push({t:'star',x:s.x,y:s.y});return}
 if(w.below||h.y>h0(n)+330||n.tl>=n.hd){n.st='missed';w.ev.push({t:'slip',x:h.x,y:h.y})}}
const h0=n=>n.P[clamp(round(n.ri),0,n.P.length-1)][1];

// ---- time: a struck bell sends out a wave, and behind it the other time begins
const eraAt=(w,x,y=300)=>{if(y>LOW)return DEAD;for(let i=w.waves.length-1;i>=0;i--){const q=w.waves[i];if(hypot(x-q.x,y-q.y)<q.r)return q.e}return w.old};
function strikeBell(w,b,c){b.sw=1;b.c=c;w.ev.push({t:'toll',x:b.x,y:b.y,c});if(!c||c===w.era)return;w.era=c;w.waves.push({x:b.x,y:b.y,e:c,r:0});w.st.times++;w.ev.push({t:'time',x:b.x,y:b.y,c})}
function stepTime(w,dt){for(const q of w.waves)q.r+=(SPD+q.r*.6)*dt;const i=w.waves.findLastIndex(q=>q.r>w.W+600);if(i>=0){w.old=w.waves[i].e;w.waves.splice(0,i+1)}for(const b of w.bells){b.sw=max(0,b.sw-dt*.3);b.hum=max(0,b.hum-dt)}}
const spanOn=(w,q)=>eraAt(w,(q.a+q.b)/2,GY)===q.e,shut=(w,g)=>eraAt(w,g.x)!==NOW,grown=(w,t)=>t.burnt<.9&&eraAt(w,t.x)!==THEN;
const blocks=w=>[...w.thorns.filter(t=>grown(w,t)).map(t=>({x:t.x,top:GY-200,thorn:true})),...w.gates.filter(g=>shut(w,g)).map(g=>({x:g.x,top:-400}))];
const treeOn=w=>w.tree.sown&&eraAt(w,w.tree.x,GY)!==THEN;
const atBell=(w,s)=>w.bells.find(b=>abs(s.x-b.x)<BELL.w&&s.y>b.y-BELL.top&&s.y<b.y+BELL.low);

// ---- light: in the channel the lasers show everything, unless the reaper has cut them
const light=w=>!w.below&&!w.dk,
bellNear=w=>light(w)&&layer(w.s.y)===0?w.bells.filter(b=>hypot(b.x-w.s.x,b.y-w.s.y)<NEAR).sort((a,b)=>abs(a.x-w.s.x)-abs(b.x-w.s.x))[0]:null;
// J in the light. Near a great bell it rings, for nothing. Elsewhere his burn marks answer; a chosen colour runs out as a ring and into the marks
const markCost=w=>MARK.cost*w.P.cost,marksOn=w=>light(w)&&!w.P.stock&&w.marks.length>0&&!bellNear(w),
// how far the next J carries, and what it costs
callR=w=>{const b=bellNear(w),s=w.s;return!light(w)?reachOf(w):b?max(RING*w.P.reach,hypot(b.x-s.x,b.y-s.y)+30):w.col?RING*w.P.reach:0},callCost=w=>!light(w)?costOf(w):marksOn(w)?markCost(w):0;
function chime(w){const s=w.s,b=bellNear(w),on=marksOn(w),cost=markCost(w),can=w.en>=cost-1e-6;
 if(b){const R=callR(w),c=spend(w);ring(w,s.x,s.y,R,c);w.st.pings++;return}
 if(!w.col&&on&&!can){w.ev.push({t:'empty'});return}
 const c=spend(w);ring(w,s.x,s.y,(c?RING:150)*w.P.reach,c);w.st.pings++;
 if(!on){if(!c&&!w.P.stock)w.ev.push({t:'nomark'});return}if(!can)return;
 w.en=max(0,w.en-cost);w.st.marks++;w.marks.forEach((m,i)=>{m.t=-i*MARK.wait;m.c=c});w.ev.push({t:'marks',x:s.x,y:s.y,c,n:w.marks.length})}
// a throw burns his pose and the flight of the head into the wall. Throws into rings and bells are no blows
function burnIn(w,keep){const m=w.mk;w.mk=null;if(!m||!keep||m.p.length<3)return;w.marks.push(m);if(w.marks.length>MARK.n)w.marks.shift();w.ev.push({t:'mark',m})}
const onPath=(w,m)=>foes(w).filter(f=>!f.boss&&m.p.some(p=>touch(f,{x:p[0],y:p[1]})));
function stepMarks(w,dt){const h=w.h,s=w.s;if(w.mk){const m=w.mk;if(s.st!=='fly')burnIn(w,s.st!=='bite');else{m.a+=dt;m.p.push([s.x,s.y]);if(m.a>MARK.len)burnIn(w,true)}}
 w.marks=w.marks.filter(m=>m.t!==null||abs(m.x-h.x)<MARK.keep);
 for(const m of w.marks){if(m.t===null)continue;const was=max(0,m.t);m.t+=dt;if(m.t<0)continue;const n=m.p.length-1,k=min(n,round(m.t/DT*1.5));for(let i=min(n,round(was/DT*1.5));i<=k;i++){m.at=m.p[i];for(const f of foes(w))if(!f.boss&&!f.o.dead&&touch(f,{x:m.at[0],y:m.at[1]})){w.st.struck++;kill(w,f.o,f.x,f.y,f.las,'kill')}}
  if(k>=n){const[x,y]=m.p[n];for(const f of foes(w))if(!f.boss&&!f.o.dead&&hypot(f.x-x,f.y-y)<MARK.burst){w.st.struck++;kill(w,f.o,f.x,f.y,f.las,'kill')}if(m.c){ring(w,x,y,SPLASH*w.P.reach,m.c,true);w.rings.at(-1).fire=m.c===1}w.ev.push({t:'struck',x,y,c:m.c});m.t=null;m.at=null}}}
// ---- the catastrophe
function callDoom(w){const d=w.doom;if(!light(w)||d.st==='come'||d.st==='here'||d.st==='leave')return false;Object.assign(d,{st:'come',t:0,hp:DOOM.hp,side:-1,ph:'lurk',pt:0,n:0,lit:-1,hurt:0,hide:0,life:0,cut:null,x:w.h.x-DOOM.aside,y:min(120,w.h.y-DOOM.up)});w.mk=null;w.st.doom++;w.ev.push({t:'doom',x:d.x,y:d.y});return true}
function hitDoom(w){const d=w.doom;d.hp--;d.hurt=1;w.st.reaped++;gain(w,2,d.x,d.y,'kill');w.ev.push({t:'reap',x:d.x,y:d.y,n:d.hp});if(d.hp<=0)leave(w);else{d.side*=-1;d.hide=1.3;d.ph='lurk';d.pt=0;d.cut=null}}
function leave(w){const d=w.doom;d.st='leave';d.t=0;d.cut=null}
function stepDoom(w,dt){const d=w.doom,h=w.h;w.cuts=w.cuts.filter(c=>(c.l-=dt)>0);d.hurt=max(0,d.hurt-dt*1.4);d.hide=max(0,d.hide-dt);
 if(d.st==='wait'){if(h.ground&&light(w)&&h.x<d.at&&h.x>900&&!w.glide&&!(h.on&&h.on.snake)&&w.snake.st!=='call')callDoom(w);return}
 if(d.st==='gone')return;d.t+=dt;
 if(d.st==='come'){if(!w.dk&&d.t>DOOM.cut){w.dk=true;w.ev.push({t:'dark',x:d.x,y:d.y})}if(d.t>DOOM.here){d.st='here';d.t=0}return}
 if(d.st==='leave'){if(w.dk&&d.t>DOOM.back){w.dk=false;w.ev.push({t:'light',x:h.x,y:h.y})}if(d.t>DOOM.gone)d.st='gone';return}
 // a great bell, a shut gate or high rock between them would catch every throw: then he hangs on the other side, or closer
 {const B=[...w.bells.map(b=>[b.x,110,70]),...blocks(w).map(b=>[b.x,50,0]),...[w.wall,[w.cliff.x0,w.cliff.x1]].filter(q=>h.y>200).map(([a,b])=>[(a+b)/2,(b-a)/2+40,0])],free=(q,a)=>h.x+q*a>60&&h.x+q*a<w.W-60&&!B.some(([x,m,n])=>(x-h.x)*q>-n&&(x-h.x)*q<a+m),s=d.side;d.off=DOOM.aside;for(const[q,a]of[[s,1],[-s,1],[s,.6],[-s,.6],[s,.3],[-s,.3]])if(free(q,a*DOOM.aside)){d.side=q;d.off=a*DOOM.aside;break}}
 d.life+=dt;d.x+=clamp((h.x+d.side*d.off-d.x)*1.4,-420,420)*dt;d.y+=(min(120,h.y-DOOM.up)+sin(w.t*.9)*10-d.y)*min(1,dt*1.2);d.lit=lit(w,d.x,d.y).a;
 if(d.life>DOOM.stay)return leave(w);
 if(w.below||h.y<-150){d.ph='lurk';d.pt=0;d.cut=null;return}
 d.pt+=dt;const q=w.ground.find(q=>h.x>=q.x0&&h.x<=q.x1&&h.y<q.y0+4);
 if(d.ph==='lurk'&&d.pt>DOOM.lurk&&q){const low=d.n++%2===0;d.ph='warn';d.pt=0;d.cut={x0:max(q.x0,h.x-240),x1:min(q.x1,h.x+240),y0:q.y0-(low?DOOM.low:DOOM.high),low};w.ev.push({t:'scythe',x:h.x,y:d.cut.y0})}
 else if(d.ph==='warn'&&d.pt>DOOM.warn){const c=d.cut;d.ph='rest';d.pt=0;if(h.x>c.x0-10&&h.x<c.x1+10&&h.y>c.y0+4&&h.y-h.h<c.y0)hurt(w,d.x);w.cuts.push({...c,one:true,cut:true,l:DOOM.life});w.ev.push({t:'cut',x0:c.x0,x1:c.x1,x:(c.x0+c.x1)/2,y:c.y0});d.cut=null}
 else if(d.ph==='rest'&&d.pt>DOOM.rest){d.ph='lurk';d.pt=0}}

// ---- sonar
const reachOf=(w,e=w.en)=>(170+min(e,MAX)*72)*w.P.reach;
const costOf=w=>w.P.cost;
// colours: a stock per colour; empty means white again
function give(w,c,x,y){w.tank[c]=min(w.cap,w.tank[c]+1);w.col=c;w.ev.push({t:'colour',c,x,y})}
function spend(w,c=w.col){if(!c||!w.tank[c])return 0;if(!--w.tank[c]&&w.col===c)w.col=0;return c}
function pick(w,d){let c=w.col;do c=(c+d+4)%4;while(c&&!w.tank[c]);if(c===w.col){w.ev.push({t:'nocolour'});return}w.col=c;w.ev.push({t:'pick',c})}
function splash(w){const s=w.s;const c=spend(w,s.col);s.col=0;if(!c)return 0;ring(w,s.x,s.y,SPLASH*w.P.reach,c);w.rings.at(-1).fire=c===1;w.ev.push({t:'splash',x:s.x,y:s.y,c});return c}
function ring(w,x,y,R,c=0,mini=false,cost=0){const lay=layer(y);w.rings.push({x,y,R,t:0,c,mini,cost,sk:0,hit:{},lay,dur:w.P.dur*(lay===1?DEEP.dur:1)});w.ev.push({t:mini?'glimpse':'ping',x,y,R,c})}
function ping(w,R,cost){const s=w.s,c=spend(w);w.en=max(0,w.en-cost);ring(w,s.x,s.y,R,c,false,cost);w.st.pings++}
function lit(w,x,y,z=0){let best=-1,solid=false;for(const r of w.rings){if(r.lay!==layer(y))continue;const d=hypot(x-r.x,y-r.y,z*.5);if(d>r.R)continue;const a=r.t-d/SPD;if(a<0||a>r.dur)continue;if(best<0||a<best)best=a;if(a>=WARN&&a<r.dur-FADE)solid=true}return{a:best,solid}}
function gain(w,n,x,y,k='spark',c=0){w.en=min(MAX,w.en+n);w.ev.push({t:'gain',n,x,y,k,c})}

// ---- bodies
const overlap=(b,s)=>b.x+b.w>s.x0&&b.x-b.w<s.x1&&b.y>s.y0&&b.y-b.h<(s.y1??s.y0+14);
function solids(w){const a=[...w.rock,...w.lids,w.bridge,...backs(w),...w.cuts];if(treeOn(w))a.push(...w.tree.steps);if(w.vine.g>.96)a.push({x0:w.vine.a-12,x1:w.vine.b+12,y0:GY,one:true,vine:true});for(const q of w.spans)if(spanOn(w,q))a.push({x0:q.a-12,x1:q.b+12,y0:GY,one:true,span:true});return a}
function move(all,b,dt){let wall=0;const oy=b.y;b.x+=b.vx*dt;
 for(const s of all)if(!s.one&&overlap(b,{x0:s.x0,x1:s.x1,y0:s.y0+1.5,y1:s.y1})){const left=b.vx?b.vx>0:b.x<(s.x0+s.x1)/2;b.x=left?s.x0-b.w-.01:s.x1+b.w+.01;wall=left?1:-1}
 const up=b.vy<0;b.y+=b.vy*dt;b.ground=false;b.on=null;
 for(const s of all){if(!overlap(b,s)||up&&oy<=s.y0+1.5||s.one&&(up||oy>s.y0+1.5))continue;if(!up&&oy<=s.y0+40){b.y=s.y0;b.ground=true;b.on=s}else if(up)b.y=s.y1+b.h+.05;b.vy=0}
 return wall}
const loaded=(w,o)=>!!o.loaded&&w.bridge.st==='up',useful=(w,o)=>!o.loaded||loaded(w,o);
const neck=h=>h.y-NECK,far=w=>hypot(w.h.x-w.s.x,neck(w.h)-w.s.y);
const jaws=s=>({x:s.x,y:s.y+HR,w:HR,h:2*HR});

// ---- the head: throw, bounce, roll, bite, recall (Totengelaeut, way 3)
function headHome(w){const s=w.s,h=w.h;Object.assign(s,{st:'home',vx:0,vy:0,idle:0,ring:null,a:0,force:null,x:h.x+h.dir*3,y:neck(h)})}
function letGo(w,now){const s=w.s,h=w.h;if(s.st!=='bite')return;h.fling=h.hang||h.fling;h.slip=h.hang&&!now?.15:0;h.hang=false;s.free=false;s.last=s.ring.id;s.ring=null;s.force=null;if(now)headHome(w);else{s.st='back';s.idle=0;w.ev.push({t:'recall',x:s.x,y:s.y})}}
const foes=w=>[...w.mon.filter(m=>!m.stone&&(m.lit>=0||!w.P.harmless)).map(m=>({o:m,x:m.x,y:m.y-38,d:48,top:54})),...w.las.map(l=>({o:l,x:l.x,y:l.k==='raven'?l.y:l.y-50,d:54,top:l.k==='raven'?40:60,las:true})),...(w.doom.st==='here'&&!w.doom.hide&&(w.doom.lit>=0||!w.P.harmless)?[{o:w.doom,x:w.doom.x,y:w.doom.y,d:66,top:66,boss:true}]:[])];
const touch=(f,s)=>abs(f.x-s.x)<f.d-6&&abs(f.y-s.y)<f.top+6;
function near(w,s,reach){return w.hooks.filter(o=>!!o.low===w.below&&useful(w,o)&&hypot(o.x-s.x,o.y-s.y)<=reach&&hypot(w.h.x-o.x,neck(w.h)-o.y)<=CH.max).sort((a,b)=>hypot(a.x-s.x,a.y-s.y)-hypot(b.x-s.x,b.y-s.y))[0]}
// one tick of a flying head; returns what it touched
function flyTick(w,all,s,wide){let d=null;if(wide&&!s.bare){const o=near(w,s,CH.draw);if(o){const l=hypot(o.x-s.x,o.y-s.y)||1,v=max(hypot(s.vx,s.vy),12*U);d=[(o.x-s.x)/l*v,(o.y-s.y)/l*v]}}
 const b=jaws(s);b.vx=d?d[0]:s.vx;b.vy=d?d[1]:s.vy+SG*DT;const ox=b.vx,oy=b.vy,wall=move(all,b,DT);let knock=0;s.x=b.x;s.y=b.y-HR;s.vx=b.vx;s.vy=b.vy;
 if(wall){s.vx=-ox*.5;knock=abs(ox)}if(b.vy===0&&abs(oy)>3*U){s.vy=-oy*.42;knock=max(knock,abs(oy))}if(b.ground)s.vx*=1-.9*DT;return knock}
// where this throw would go: the flight itself says so
function fly(w,from,ticks=60){const s={...from},all=solids(w),F=foes(w),pts=[];for(let i=0;i<ticks;i++){flyTick(w,all,s,from.wide);if(!(i%2))pts.push([s.x,s.y]);if(!s.bare){const o=near(w,s,CH.bite);if(o)return{ring:o,pts}}{const f=F.find(f=>touch(f,s));if(f)return{foe:true,boss:!!f.boss,pts}}{const b=atBell(w,s);if(b)return{bell:b,pts}}if(s.y>(w.below?UY+200:BOT))break}return{pts}}
function launch(w,i){const h=w.h,up=i.up,dn=i.down&&!i.up,v=up?THROWS.up:dn?THROWS.low:THROWS.flat,base={x:h.x+h.dir*3,y:dn?h.y-34:neck(h),vx:h.dir*v[0]+h.vx*.35,vy:v[1],wide:!!(up||h.air),bare:false};
 if(dn)return{...base,bare:true};if(!up&&fly(w,base).foe)return{...base,bare:true,wide:false};
 // the reaper, once seen, draws the head to his face
 {const o=foes(w).find(f=>f.boss);if(o&&(o.x-h.x)*h.dir>-30&&hypot(o.x-base.x,o.y-base.y)<12*U){const T=round(clamp(hypot(o.x-base.x,o.y-base.y)/(16*U),.15,.5)/DT)*DT,f={...base,vx:(o.x-base.x)/T,vy:(o.y-base.y)/T-SG*(T+DT)/2,wide:false,bare:true};if(fly(w,f).boss)return f}}
 // a coloured head close to a great bell flies at it
 if(w.col&&!w.below){const b=w.bells.find(b=>(b.x-h.x)*h.dir>-20&&abs(b.x-h.x)<BELL.aim);if(b){const T=round(clamp(hypot(b.x-base.x,b.y-base.y)/(16*U),.15,.5)/DT)*DT,f={...base,vx:(b.x-base.x)/T,vy:(b.y-base.y)/T-SG*(T+DT)/2,wide:false};if(fly(w,f).bell===b)return f}}
 const A=w.hooks.filter(o=>!!o.low===w.below&&useful(w,o)&&(o.x-h.x)*h.dir>-.6*U&&(h.air||o.y<neck(h))&&hypot(o.x-base.x,o.y-base.y)<CH.max+4*U).sort((a,b)=>h.air?((a.id===w.s.last)-(b.id===w.s.last)):0||hypot(a.x-h.x,a.y-h.y)-hypot(b.x-h.x,b.y-h.y));
 for(const o of A){const T=round(clamp(hypot(o.x-base.x,o.y-base.y)/(16*U),.15,.5)/DT)*DT,f={...base,vx:(o.x-base.x)/T,vy:(o.y-base.y)/T-SG*(T+DT)/2,wide:true};if(fly(w,f).ring===o)return f}
 return base}
function aim(w,i){return w.s.st==='home'&&!w.h.frz?fly(w,launch(w,i)):{pts:[]}}
function strike(w){const s=w.s;for(const f of foes(w))if(touch(f,s)){if(f.boss)hitDoom(w);else kill(w,f.o,f.x,f.y,f.las,'kill');burnIn(w,true);if(s.st==='fly'){s.vx*=-.35;s.vy=-4*U;s.idle=max(s.idle,.3)}}}
function kill(w,o,x,y,las,how){o.dead=true;w.st.kills++;gain(w,how==='drain'?3:2,x,y,how,o.c||0);w.ev.push({t:how,x,y,c:las?1:0,k:o.k||'garg',col:o.c||0,fx:o.x,fy:o.k==='raven'?o.y+46:o.y,f:o.f||o.dir||1});if(o.c)give(w,o.c,x,y)}
function glimpse(w,v){const s=w.s;if(v<3.6*U||s.gl>=3)return;s.gl++;ring(w,s.x,s.y,(s.gl===1?210:140)*w.P.reach,0,true)}

function head(w,all,i){const s=w.s,h=w.h;s.idle+=DT;
 if(s.st==='home'){headHome(w);if(h.air===false)s.last=null;if(i.throw&&!h.frz){const f=launch(w,i);Object.assign(s,f,{st:'fly',idle:0,gl:0,rang:false,col:w.col});if(light(w)&&layer(s.y)===0)w.mk={x:h.x,y:h.y,dir:h.dir,air:h.air,ph:h.ph,rot:h.rot,still:h.still,p:[[s.x,s.y]],a:0,t:null,at:null,c:0};w.ev.push({t:'throw'})}return}
 if(s.st==='bite')return chain(w,all,i);
 if(s.st==='fly'){let k=flyTick(w,all,s,s.wide);s.a+=s.vx*DT/HR;for(const t of blocks(w))if(abs(s.x-t.x)<30&&s.y>t.top&&(t.x-s.x)*s.vx>0){k=max(k,abs(s.vx));s.vx*=-.45}{const b=!s.rang&&atBell(w,s);if(b){s.rang=true;w.mk=null;const c=splash(w);strikeBell(w,b,c);if(c)w.rings.at(-1).hit['b'+b.id]=1;else ring(w,b.x,b.y+20,520*w.P.reach,0,true);s.vx*=-.3;s.vy=max(60,-s.vy*.3)}}
  if(k>2*U||hypot(s.vx,s.vy)>2*U&&foes(w).some(f=>touch(f,s)))splash(w);if(k>3*U){burnIn(w,true);w.ev.push({t:'knock',v:k,x:s.x,y:s.y});glimpse(w,k)}
  if(!i.throw&&!s.bare){const o=near(w,s,CH.bite);if(o){const heavy=loaded(w,o);Object.assign(s,{st:'bite',ring:o,x:o.x,y:o.y,vx:0,vy:0,free:false,top:0,rise:0});s.len=clamp(far(w),CH.min,CH.max);h.hang=!heavy&&h.air;h.fling=false;w.buf=0;s.force=heavy?{t:-1}:null;w.ev.push({t:'bite',x:o.x,y:o.y});return}}
  if(s.y>GY+40&&!w.below)splash(w); // over a gap the colour bursts at the height of its edges
  if(hypot(s.vx,s.vy)>2*U)strike(w);
  if(i.throw||s.y>(w.below?UY+200:BOT)||s.idle>6){if(i.throw)splash(w);s.st='back';s.idle=0;w.ev.push({t:'recall',x:s.x,y:s.y})}
  else if(s.idle>.35&&hypot(s.x-h.x,s.y-(h.y-45))<44){headHome(w);w.ev.push({t:'home'})}return}
 const dx=h.x-s.x,dy=neck(h)-s.y,d=hypot(dx,dy)||1,v=min(24,8+s.idle*50)*U;s.vx=dx/d*v;s.vy=dy/d*v;s.x+=s.vx*DT;s.y+=s.vy*DT;s.a-=.35*sign(dx);strike(w);if(d<30){headHome(w);w.ev.push({t:'home'})}}

// ---- the chain between the biting head and his neck
function pump(w,want){const h=w.h,s=w.s,d=far(w)||1,nx=(h.x-s.x)/d,ny=(neck(h)-s.y)/d,al=h.vx*ny-h.vy*nx;if(!want){const k=1-CH.drag*DT;h.vx*=k;h.vy*=k;return}if(ny<0||al*want>0&&al*al/2>GRAV*ny*d)return;h.vx+=ny*want*CH.pump*DT;h.vy-=nx*want*CH.pump*DT}
function chain(w,all,i){const h=w.h,s=w.s;
 if(s.force)return force(w,i);
 if(h.hang&&w.buf>0){letGo(w);h.vy=min(h.vy,0)-JV*CH.leap;w.buf=h.slip=0;h.fling=true;w.st.swings++;w.ev.push({t:'leap'});return}
 if(i.throw)return letGo(w);
 if(s.free){if(h.ground&&h.on&&h.on.skull)return;s.free=false;h.hang=!h.ground;s.len=clamp(far(w),CH.min,CH.max)}
 const st=CH.climb*DT*(i.pull?1.7:1);let d=far(w),taut=false;
 if(i.up||i.pull)s.len=max(CH.min,min(s.len,d)-st);else if(i.down)s.len=min(CH.max,s.len+st);
 if(d>s.len){const nx=(h.x-s.x)/d,ny=(neck(h)-s.y)/d,flat=sqrt(max(0,s.len**2-(neck(h)-s.y)**2)),dx=s.x+sign(nx)*flat-h.x,b={x:h.x,y:h.y,w:h.w,h:h.h,vx:0,vy:0};
  if(h.ground&&flat>0&&abs(dx)<RUN*DT*1.5){b.vx=dx/DT;move(all,b,DT);h.x=b.x;if(h.vx*nx>0)h.vx=0}
  else{b.vx=(s.x+nx*s.len-h.x)/DT;b.vy=(s.y+ny*s.len+NECK-h.y)/DT;const wl=move(all,b,DT),out=h.vx*nx+h.vy*ny;h.x=b.x;h.y=b.y;h.ground=b.ground;h.on=b.on;taut=true;if(out>0){h.vx-=out*nx;h.vy-=out*ny}if(wl&&wl*h.vx>0)h.vx=0;if(out>4*U)w.ev.push({t:'rattle',v:out})}
  d=far(w);if(d>s.len+.1)s.len=min(CH.max,d);if(d>CH.max+28)return letGo(w)}
 h.hang=!h.ground&&(h.hang||taut);h.air=!h.ground;
 // at the shortest chain, Up again: he pulls himself up and stands on his own head
 s.top=(i.up||i.pull)&&h.hang&&s.len<=CH.min+1?s.top+DT:0;if(s.top>CH.up){const b={x:s.x,y:s.y-HR,w:h.w,h:h.h};if(!all.some(q=>!q.one&&overlap(b,q))){h.x=s.x;h.y=s.y-HR;h.vx=h.vy=0;h.hang=h.fling=false;h.ground=true;h.air=false;s.free=true;h.on={skull:true};s.top=0;w.ev.push({t:'stand'})}}}
// a loaded ring: standing, he winds up and tears down what hangs there
function force(w,i){const h=w.h,s=w.s,f=s.force;h.hang=false;if(!loaded(w,s.ring)||far(w)>FORCE.far)return letGo(w);if((i.throw||i.pullPress)&&f.t<0&&!h.air){f.t=0;h.vx=0;w.ev.push({t:'heave'})}
 if(f.t>=0){if(h.air){f.t=-1;h.frz=0;return}h.frz=DT*1.5;f.t+=DT;if(f.t>=FORCE.wind){w.bridge.st='fall';w.bridge.t=0;h.frz=0;w.ev.push({t:'tear',x:s.x,y:s.y});letGo(w)}}}

// the lamp L would empty now
function lampAt(w){const h=w.h,s=w.s,ld=l=>min(hypot(l.x-h.x,l.y-h.y+60),hypot(l.x-s.x,l.y-s.y));return w.lamps.filter(l=>l.f>=1&&w.tank[l.c]<w.cap&&ld(l)<SUCK.reach-50).sort((a,b)=>ld(a)-ld(b))[0]}
// ---- blows
function back(w){const c=w.below?w.pit.x:w.cps[w.cp],q=w.below?{y0:UY}:w.ground.find(p=>c>=p.x0&&c<=p.x1);Object.assign(w.h,{x:c,y:q.y0-90,vx:0,vy:0,air:true,ground:false,on:null,scarf:null,dir:-1,hang:false,fling:false,frz:0});headHome(w);w.arm=1;w.inv=1.2;w.kn=0;w.en=max(w.en,4);w.rings=[];for(const m of w.mon){m.lure=0;m.lit=-1;m.solid=false;if(!!m.low===w.below&&abs(m.x-c)<190)m.x=clamp(c+(w.below?260:-260),m.lo,m.hi)}for(const l of w.las)if(l.low&&w.below&&abs(l.x-c)<190)l.x=l.hi}
// a fall leads down, the way up leads back: he comes out behind the place where he fell
function cellar(w,x){return w.deep.find(p=>x>p.a&&x<p.b)||w.deep.reduce((a,p)=>abs(p.up-x)<abs(a.up-x)?p:a)}
function fallIn(w){const h=w.h,p=cellar(w,h.x);w.below=true;w.glide=false;h.x=clamp(h.x,p.a+30,p.b-30);w.pit={x:h.x,p};w.st.falls++;w.inv=max(w.inv,1.6);w.en=max(w.en,2);w.ev.push({t:'fall',x:h.x,y:h.y})}
function climbOut(w){w.below=false;w.st.ups++;const x=w.h.x;w.pit=null;w.cp=0;w.cps.forEach((c,n)=>{if(x<c+20)w.cp=n});w.ev.push({t:'up',x,y:GY})}
function hurt(w,from){const h=w.h;if(w.inv>0)return;w.st.hits++;w.ev.push({t:'hit',x:h.x,y:h.y-50});if(w.s.st==='bite')letGo(w);h.frz=0;if(!w.arm){w.ev.push({t:'die'});back(w);return}w.arm=0;w.inv=1.7;w.kn=.3;h.vy=-300;h.air=true;h.ground=false;h.vx=(sign(h.x-from)||1)*240}

function step(w,dt,i){w.ev=[];if(w.done)return;w.t+=dt;w.st.time+=dt;const h=w.h,P=w.P,s=w.s;
 w.inv=max(0,w.inv-dt);w.kn=max(0,w.kn-dt);h.frz=max(0,h.frz-dt);h.slip=max(0,h.slip-dt);
 // what comes loose
 stepTime(w,dt);stepSnake(w,dt);stepDoom(w,dt);const br=w.bridge;if(br.st==='fall'&&(br.t+=dt)>LOOSE.jerk){br.y0=min(GY,br.y0+LOOSE.speed*dt);if(br.y0>=GY){br.st='down';w.ev.push({t:'settle',x:(br.x0+br.x1)/2,y:GY});ring(w,(br.x0+br.x1)/2,GY-10,260*P.reach,0,true)}}
 const all=solids(w),foot=s.st==='bite'&&s.free?[...all,{x0:s.x-4,x1:s.x+4,y0:s.y-HR,one:true,skull:true}]:all;
 // --- body
 const mv=w.kn>0||h.frz>0?0:i.mv||0;if(mv)h.dir=mv;
 if(h.hang)pump(w,mv);else if(h.fling&&h.air&&mv*h.vx>=0)h.vx+=(sign(h.vx)*min(abs(h.vx),RUN)-h.vx)*(1-.2**dt);else if(w.kn<=0)h.vx+=(mv*RUN-h.vx)*(1-(h.air?.004:.0000006)**dt)
 w.buf=i.jump?.12:max(0,w.buf-dt);w.coy=h.air?max(0,w.coy-dt):.09;
 if(w.buf>0&&(w.coy>0||h.slip>0)&&!h.hang&&!h.frz){const slip=h.slip>0&&w.coy<=0;h.vy=slip?min(h.vy,0)-JV*CH.leap:-JV;h.air=true;h.ground=false;w.buf=w.coy=h.slip=0;if(s.free)letGo(w,true);w.ev.push({t:'jump'})}
 const was=h.air;h.vy=min(h.vy+GRAV*dt,w.glide?330:1300);const vy=h.vy,wl=move(foot,h,dt);if(wl&&wl*h.vx>0)h.vx=0;h.x=clamp(h.x,30,w.W-110);if(w.glide||w.snake.st==='bless')h.x=clamp(h.x,w.star.x-70,w.star.x+90); // the golden light holds him
 h.air=!h.ground;if(h.ground){h.fling=w.glide=false;if(was&&vy>160)w.ev.push({t:'land'})}
 let pr=0;for(const t of blocks(w))if(!w.below&&abs(h.x-t.x)<36&&h.y>t.top){h.x=t.x+(h.x>t.x?36:-36);h.vx=0;pr=1;if(!w.pr)w.ev.push({t:t.thorn?'thorn':'gate'})}w.pr=pr;
 h.still=abs(h.vx)<18;h.ph+=dt*abs(h.vx)*.062;h.rot+=((h.hang?clamp((s.x-h.x)*.0022,-.6,.6):h.air?h.dir*.12:h.vx*.0005)-h.rot)*.15;
 head(w,all,i);stepMarks(w,dt);
 // --- bell: always where the head is
 if(i.sel)pick(w,i.sel);
 if(i.ping){if(light(w))chime(w);else if(w.en>=costOf(w)-1e-6)ping(w,reachOf(w),costOf(w));else w.ev.push({t:'empty'})}
 // --- pull: sparks for everyone, light and monsters where the version says so
 const pulling=i.pull&&s.st!=='bite'&&!h.frz;if(!i.pull)w.sip=false;w.suck=pulling?min(1,w.suck+dt*4):max(0,w.suck-dt*5);
 if(pulling){for(const q of w.sparks)if(q.on&&hypot(q.x-s.x,q.y-s.y)<SUCK.reach){const d=hypot(h.x-q.x,h.y-50-q.y)||1;q.x+=(h.x-q.x)/d*430*dt;q.y+=(h.y-50-q.y)/d*430*dt}
  {for(const r of w.rings)if(!r.mini&&r.t>.5){r.sk+=dt/SUCK.ring;if(r.sk>=1){r.gone=true;const n=r.cost*.7*clamp(1-(r.t-.5)/r.dur,0,1);if(n>.05)gain(w,n,s.x,s.y,'light',r.c)}}
   for(const m of w.mon)if(!m.stone&&(m.lit>=0||m.drain>0)&&hypot(m.x-s.x,m.y-38-s.y)<SUCK.reach){m.drain+=dt;m.held=.1;if(m.drain>=SUCK.kill){w.st.sucked++;kill(w,m,m.x,m.y-38,false,'drain')}}}
  if(w.lcd<=0&&!w.sip){const l=lampAt(w);if(l){l.f=0;w.lcd=.3;w.sip=true; // one press of L, one lamp, one point
   gain(w,1,l.x,l.y,'lamp',l.c);give(w,l.c,l.x,l.y)}}}
 w.lcd=max(0,w.lcd-dt);for(const l of w.lamps)l.f=min(1,l.f+dt/6);
 // --- rings
 for(const r of w.rings){r.t+=dt;if(!pulling)r.sk=max(0,r.sk-dt*2)}w.rings=w.rings.filter(r=>!r.gone&&r.t<r.R/SPD+r.dur);
 const wave=(r,x,y,id)=>{if(r.hit[id]||r.lay!==layer(y))return false;const d=hypot(x-r.x,y-r.y);if(d<r.R&&r.t*SPD>=d){r.hit[id]=1;return true}return false};
 // --- dark monsters
 for(const m of w.mon){m.stone=eraAt(w,m.x,m.y-30)===THEN;const see=!m.low&&!w.dk;if(m.stone){m.lit=see?1:lit(w,m.x,m.y-30).a;m.solid=false;m.lure=m.drain=0;continue} // then he was still a statue
  for(const r of w.rings)if(wave(r,m.x,m.y-30,'m'+m.id)){if(r.c===3){m.ice=4;w.ev.push({t:'freeze',x:m.x,y:m.y-80})}if(r.fire&&!m.dead)kill(w,{...m,c:0},m.x,m.y-38,false,'kill'),m.dead=true;m.lure=5;m.tx=r.x;w.ev.push({t:'wake',x:m.x,y:m.y-40})}
  if(see&&light(w)&&abs(m.x-h.x)<300&&abs(m.y-h.y)<90){if(!m.lure)w.ev.push({t:'wake',x:m.x,y:m.y-40});m.lure=max(m.lure,.6);m.tx=h.x} // in the light they see him as well
  m.lure=max(0,m.lure-dt);m.ice=max(0,(m.ice||0)-dt);m.held=max(0,(m.held||0)-dt);if(!m.held)m.drain=max(0,m.drain-dt);const goal=m.lure>0?m.tx:m.x0+sin(w.t*.5+m.id)*70,d=goal-m.x,v=(m.ice>0?0:m.lure>0?84:30)*(eraAt(w,m.x,m.y-30)===DEAD?1.5:1)*P.mon*(m.held?.35:1);if(abs(d)>4){m.dir=sign(d);m.x=clamp(m.x+sign(d)*min(abs(d),v*dt),m.lo,m.hi)}
  const L=see?{a:1,solid:true}:lit(w,m.x,m.y-30);m.lit=L.a;m.solid=L.solid&&!m.ice;const touch=abs(m.x-h.x)<34&&h.y>m.y-58&&h.y<m.y+12;
  if(touch&&(m.solid||!P.harmless&&!m.ice)&&!m.dead)hurt(w,m.x);else if(touch&&!m.solid&&!m.in){m.in=true;w.st.ghosted++;w.ev.push({t:'through',x:m.x,y:m.y-35})}if(!touch)m.in=false}
 w.mon=w.mon.filter(m=>!m.dead);
 // --- laser monsters: always there
 for(const l of w.las){if(l.k==='raven'){l.x=l.cx+sin(w.t*.95)*150;l.y=255+sin(w.t*1.9)*46;l.f=sign(cos(w.t*.95))||1}else{l.x+=l.d*58*P.mon*(l.low?DEEP.mon:1)*dt;if(l.low&&w.below&&abs(h.y-l.y)<130&&abs(h.x-l.x)<420&&abs(h.x-l.x)>8)l.d=sign(h.x-l.x);if(l.x<l.lo)l.d=1;if(l.x>l.hi)l.d=-1;l.f=l.d}
  const cy=l.k==='raven'?l.y:l.y-50;if(!l.dead&&abs(l.x-h.x)<34&&abs(cy-(h.y-46))<(l.k==='raven'?66:96))hurt(w,l.x)}
 w.las=w.las.filter(l=>!l.dead);
 // --- colours ride on the ping
 for(const b of w.bells)for(const r of w.rings)if(!r.mini&&wave(r,b.x,b.y,'b'+b.id)){if(r.c)strikeBell(w,b,r.c);else b.hum=1}
 {const n=w.vine,a=w.axe;for(const r of w.rings){if(r.lay)continue;w.thorns.forEach((t,k)=>{if(r.c===1&&grown(w,t)&&wave(r,t.x,GY-60,'t'+k))t.hot=true});if(r.c===2&&!r.hit.v){const d=min(hypot(n.a-r.x,GY-r.y),hypot(n.b-r.x,GY-r.y));if(d<r.R&&r.t*SPD>=d){r.hit.v=1;n.t=9;w.ev.push({t:'grow'})}}if(r.c===2&&wave(r,w.tree.x,GY-20,'tree')){const e=eraAt(w,w.tree.x,GY),q=w.tree;if(e===THEN&&!q.sown){q.sown=true;w.ev.push({t:'sow',x:q.x,y:GY-20})}else if(!q.sown){q.sp=1.6;w.ev.push({t:'wilt',x:q.x,y:GY-20})}}if(r.c===3&&wave(r,a.x,GY-90,'a')){a.frz=6;w.ev.push({t:'freeze',x:a.x,y:GY-90})}}
  for(const t of w.thorns)if(t.hot&&t.burnt<1)t.burnt=min(1,t.burnt+dt/.8);n.t=max(0,n.t-dt);n.g=clamp(n.g+(n.t>0?dt/.9:-dt/.5),0,1);w.tree.sp=max(0,w.tree.sp-dt);w.tree.g=clamp(w.tree.g+(treeOn(w)?dt/.7:-dt/.4),0,1);
  a.frz=max(0,a.frz-dt);if(!a.frz)a.ph+=dt*2.3;a.a=sin(a.ph)*.45;if(!a.frz&&!w.below&&h.y>-40&&abs(a.x+sin(a.a)*390-h.x)<48&&-10+cos(a.a)*430>h.y-95)hurt(w,a.x+sin(a.a)*390)}
 if(!w.below&&h.y>LOW)fallIn(w);else if(w.below&&h.ground&&h.y<GY+2)climbOut(w);
 // --- energy
 for(const q of w.sparks)if(q.on&&abs(q.x-h.x)<38&&abs(q.y-(h.y-50))<68){q.on=false;gain(w,q.n,q.x,q.y)}
 if(h.ground&&!w.below&&layer(h.y)===0&&!(h.on&&(h.on.snake||h.on.skull))){const k=floor(h.x/CELL);if(!w.trod[k]){w.trod[k]=w.t||.001;w.en=min(MAX,w.en+TREAD);w.ev.push({t:'tread',x:h.x,y:h.y})}}
 w.still=h.still&&h.ground?w.still+dt:0;if(w.still>.8&&!light(w)){ // only in the dark does rest help: there he needs it to see
  const cap=max(3,costOf(w));if(w.en<cap)w.en=min(cap,w.en+.7*dt)}
 w.cps.forEach((c,n)=>{if(n>w.cp&&h.ground&&!w.below&&!(h.on&&h.on.snake)&&h.x<c+20){w.cp=n;w.ev.push({t:'cp'})}});
 if(h.x<110&&h.ground&&!w.below){w.done=true;w.ev.push({t:'win'})}}
return{light,bellNear,markCost,marksOn,callR,callCost,onPath,callDoom,RING,NEAR,MARK,CELL,DOOM,make,step,backs,layer,treeOn,back,fallIn,cellar,UY,LOW,CEIL,SKY,DEEP,SN,lit,aim,lampAt,reachOf,costOf,overlap,loaded,far,eraAt,blocks,spanOn,shut,grown,strikeBell,DEF,MAX,SPD,GY,WARN,FADE,U,HR,NECK,CH,FORCE,SUCK,SPLASH,BELL,THEN,NOW,DEAD}})();
if(typeof module!=='undefined')module.exports=RULES;
