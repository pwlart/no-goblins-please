'use strict';
// The channel as a laser wall, after the studies "Burned into concrete", "Wall of the dead" and "The reaper": an old wall, beams from the
// ceiling that burn figures and floor into it, soot and embers of what he did, fog. Every time has its own wall. Dark when the reaper has cut the beams.
const WALL=[null,
 {p:'then',y:-30,h:560,k:[1,.92,.8],amb:[.2,.145,.085],fogc:[.72,.5,.28],f:GOLD,b:[1,.5,.1],fig:['candle','cross']},
 {p:'concrete',y:-20,h:600,k:[1.2,1.2,1.2],amb:[.16,.2,.23],fogc:[.38,.56,.6],f:[.62,1,.72],b:[.5,.6,.2],fig:['grave','cross']},
 {p:'crypt',y:-20,h:600,k:[1,.95,1.3],amb:[.13,.13,.29],fogc:[.4,.38,.85],f:[.75,.68,1],b:[.4,.2,.7],fig:['skull','grave']}];
SHAPE.candle=t=>[[[-.13,0],[-.13,-.5],[.13,-.5],[.13,0],[-.13,0]],[[0,-.5],[0,-.58]],[[0,-.58],[-.1,-.7],[sin(t*7)*.03,-.95],[.1,-.7],[0,-.58]],[[-.28,0],[.28,0]]];
const GOUT=[[-26,0],[-24,-22],[-34,-48],[-52,-66],[-28,-62],[-14,-50],[-12,-60],[-18,-74],[-6,-66],[6,-66],[18,-74],[12,-60],[14,-50],[28,-62],[52,-66],[34,-48],[24,-22],[26,0],[-26,0]];
const gargoyle=(x,y,c,i=1,q=1)=>[{p:GOUT.map(a=>[x+a[0]*q,y+a[1]*q]),c,i},{p:[[x-12,y-20],[x,y-12],[x+12,y-20]],c,i:i*.7}];
let lv=1,LY=1,front=0,stepT=0,FIGS={},STAMPS=[],MIX=null;
function wallReset(w){lv=1;LY=1;front=w.start-560;stepT=0;FIGS={};STAMPS=[];MIX=null;clearBurn();clearFog()}
// how bright the wall is: 1 in the lasers' light, 0 in the dark, and it fades towards the sky and the underworld
function wallLook(w,dt){const d=w.doom,on=w.dk?0:1;lv=on?min(1,lv+dt*1.1):max(0,lv-dt*3);let f=lv;if(on&&lv<1)f*=random()<.25?.3:1;if(!on&&lv>0)f*=random()<.5?.15:1;if(d.st==='come'&&!w.dk)f*=1-.35*min(1,d.t)*(random()<.3?1:.4);
 LY=f*(1-ss(140,420,-camY))*(1-ss(60,330,camY));const e=WALL[RULES.eraAt(w,w.h.x,300)]||WALL[3],k=min(1,dt*3);MIX=MIX||{a:[...e.amb],g:[...e.fogc]};for(let i=0;i<3;i++){MIX.a[i]=lerp(MIX.a[i],e.amb[i],k);MIX.g[i]=lerp(MIX.g[i],e.fogc[i],k)}
 Object.assign(look,{wall:1.5,fogl:.8*LY,amb:MIX.a.map(v=>v*LY),fogc:MIX.g,bump:1.45,fog:[.6*LY,1.35*LY,1.65],char:.978})}
const near2=(w,x,r)=>w.bells.some(b=>abs(b.x-x)<r+110)||w.gates.some(g=>abs(g.x-x)<r+50)||w.hooks.some(o=>!o.low&&abs(o.x-x)<r+40)||w.lamps.some(l=>l.y<600&&abs(l.x-x)<r)||abs(w.tree.x-x)<r+130||abs(w.axe.x-x)<r+200||x>w.cliff.x0-90&&x<w.cliff.x1+90||x>w.wall[0]-90&&x<w.wall[1]+90||x<200;
function drawWall(w,dt){const h=w.h,x0=cam.x-60,x1=cam.x+VW+60,top=cam.y-30;
 for(const n of STAMPS)stamp(n.p,n.h,n.c,n.w);STAMPS=[];
 if(LY<.01)return;
 // the picture of each time; behind a wave the next one burns through
 const pic=(e,m)=>{const q=WALL[e];strip(q.p,q.y,q.h,1,q.k,LY,m);if(cam.y<-15)strip(q.p,q.y-q.h,q.h,1,q.k.map(v=>v*.8),LY,m,true)};pic(w.old);for(const q of w.waves)pic(q.e,[q.x,q.y,q.r]);
 // abysses are black, whatever carries him is solid
 const G=w.ground.filter(q=>q.x1>x0&&q.x0<x1&&q.y0>-250).sort((a,b)=>a.x0-b.x0);for(const g of[...w.gaps,...w.spans.map(q=>[q.a,q.b])])if(g[1]>x0&&g[0]<x1){rect(g[0],GYY,g[1]-g[0],60,INK,.72*LY);rect(g[0],GYY+60,g[1]-g[0],140,INK,.95*LY)}
 for(const q of G)rect(q.x0,q.y0,q.x1-q.x0,625-q.y0,INK,(q.y0<GYY-30?.62:.34)*LY);
 // the floor: burned in ahead of him, a beam from the ceiling does it
 front=min(front,h.x-430);for(const q of G){const a=max(q.x0,x0),b=min(q.x1,x1);for(let x=floor(a/80)*80;x<b;x+=80){const p=max(x,a),r=min(x+80,b);if(r<=p)continue;const e=WALL[RULES.eraAt(w,(p+r)/2,q.y0)]||WALL[3],hot=p>=front?exp(-(p-front)/200):0;line(p,q.y0,r,q.y0,1.6,e.f,(p>=front?.6+hot*.9:.26)*LY,9);if(p>=front&&random()<.12+hot)burn(p,q.y0,r,q.y0,2.6,e.b,.35+hot,.85)}
  for(const e of[q.x0,q.x1])if(e>x0&&e<x1&&e>0){const k=WALL[RULES.eraAt(w,e,q.y0)]||WALL[3];line(e,q.y0,e,620,1.3,k.f,.38*LY,8)}
  if(front>q.x0&&front<q.x1&&front>x0&&w.ground&&q!==w.top){const k=GOLD;line(front+230,top,front,q.y0,1.1,k,.75*LY,10);dot(front,q.y0,3,[1,1,.9],1.6*LY,14);light(front,q.y0,110,GOLD,.6*LY);if(random()<.4&&!fast)PA.push({x:front,y:q.y0,vx:rnd(-60,90),vy:rnd(-160,-20),l:1,d:1.6,c:GOLD,g:400})}
  // new ground: a grain of light per cell, until he has trodden it
  const C0=RULES.CELL;for(let k=floor(a/C0);k*C0<b;k++){const x=(k+.5)*C0;if(!w.trod[k]&&x>q.x0&&x<q.x1&&x>120){const y=q.y0-7-2*sin(T*3+k);line(x-3,y,x+3,y,1.2,C(185),.7*LY,6)}}}
 // figures on the wall, each time its own
 for(let k=floor(x0/320);k<=x1/320;k++){const x=k*320+165;if(x<front-40||near2(w,x,70))continue;const e=RULES.eraAt(w,x,190),f=FIGS[k]=FIGS[k]&&FIGS[k].e===e?FIGS[k]:{e,s:0};f.s=min(1,f.s+dt*.8);const n=WALL[e].fig[((k%2)+2)%2],c=e===1?C(28+k*13%24):e===2?C(18+k*17%30):C(250+k*19%50),p=n==='skull'?skull([x,190,0],50,1,c,[],c):place(n,x,n==='candle'?235:250,n==='candle'?120:165,c,1,.62);galvo('f'+k,p,{from:f.s<1?[x+260,top]:null,show:f.s,rate:f.s<1?1:.5,burn:f.s<1?.9:.22,char:.55,ph:k*.3,i:LY*(n==='skull'?.5:1)})}
 // he leaves his poses behind while he walks
 stepT-=dt;if(stepT<=0&&!h.still&&h.ground&&!w.below){stepT=1;stamp(klapper(h),.7,.45)}
 // lights: he, the head, lamps and bells that are near
 const s=w.s,L=LY;if(s.st==='home')light(h.x+h.dir*20,h.y-84,240,[1,.8,.5],1*L);else{light(s.x,s.y,220,[1,.75,.4],1.5*L);light(h.x,h.y-40,110,[.7,.85,1],.4*L)}cone(h.x-(h.x-cam.x-640)*.25,top,atan2(h.y+30-cam.y,(h.x-cam.x-640)*.25),h.y+80-cam.y,10,96,[1,.85,.62],.2*L,.1);
 const D=[...w.lamps.filter(l=>l.y<600).map(l=>({x:l.x,y:l.y,r:170,c:PINGC[l.c],i:.25+.65*l.f})),...w.bells.map(b=>({x:b.x,y:b.y-50,r:190,c:b.sw>.02&&b.c?PINGC[b.c]:TIME[RULES.eraAt(w,b.x,b.y)].c,i:.4+b.sw*1.6})),...w.mon.filter(m=>!m.low&&!m.stone).map(m=>({x:m.x,y:m.y-45,r:95,c:m.c?PINGC[m.c]:C(345),i:.5}))].filter(q=>abs(q.x-cam.x-640)<760).sort((a,b)=>abs(a.x-h.x)-abs(b.x-h.x));for(const q of D)if(lights.length<7)light(q.x,q.y,q.r,q.c,q.i*L);
 fogHero(h);if(s.st==='fly'||s.st==='back'){push(s.x,s.y,s.vx*.9,s.vy*.9,44);burn(s.x,s.y,s.x-s.vx*.017,s.y-s.vy*.017,2.4,[1,.4,.1],.9,.35)}for(const m of w.mon)if(!m.low&&pushes.length<10&&see(m.x,m.y))push(m.x,m.y-30,m.dir*110,-10,36)}
// monsters in the light: drawn by a beam like everything else, always visible
function drawBeast(w,m){const c=m.stone?[.62,.6,.56]:m.ice?[.7,.9,1]:m.c?PINGC[m.c]:C(345),dr=m.drain/RULES.SUCK.kill,bob=m.lure>0&&!m.ice?abs(sin(T*12))*4:0,j=dr>0?rnd(-3,3)*dr:0;
 galvo('m'+m.id,gargoyle(m.x+j,m.y-bob,c,m.stone?.45:1,1-dr*.45),{from:m.stone?null:[m.x+(m.id%2?150:-150),cam.y-30],burn:m.stone?.1:.35,char:.15,rate:m.stone?.5:4,beam:.5,i:LY})}
// ---- his last three throws: burned poses with the flight of the head. They glow when J would let them strike, numbered in their order
const poseOf=m=>({x:m.x,y:m.y,dir:m.dir,air:m.air,ph:m.ph,rot:m.rot,still:m.still,scarf:null});
function drawMarks(w){if(LY<.05||w.P.stock)return;const on=RULES.marksOn(w),ok=on&&w.en>=RULES.markCost(w)-1e-6,c=w.col?PINGC[w.col]:[1,.5,.12],n=w.marks.length;
 w.marks.forEach((m,i)=>{const go=m.t!==null&&m.t>=0,p=m.p,e=p.at(-1),v=go?1:(ok?.8+.25*sin(T*5-i*1.1):.2)*LY,k=go&&m.c?PINGC[m.c]:go?[1,.62,.2]:c;
  for(const q of klapper(poseOf(m),{c:k,eye:k}))pl(q.p,go?2:1.5,q.c,v*(q.i?1:.8),8);
  const f=go?p.indexOf(m.at):-1;for(let j=2;j<p.length;j+=go?1:2){const a=p[j-(go?1:1)],b=p[j];line(a[0],a[1],b[0],b[1],go&&j<=f?2:1.7,k,go?j<=f?.9:.25:v*.8,8)}
  if(go){if(m.at){galvo('mk'+i,skull([m.at[0],m.at[1],m.t*14],15.5*KS,m.dir,k),{rate:9,i:1.2,burn:.5});light(m.at[0],m.at[1],190,k,.8);burn(m.at[0]-5,m.at[1],m.at[0]+5,m.at[1],2.4,k,.45,.4)}}
  else{circ(e[0],e[1],11,1.4,k,v,14);if(ok){const y=m.y-136;for(let j=0;j<=i;j++)dot(m.x-(i*6)+j*12,y,2.8,k,1.4,9)}}
  if(ok&&!go)for(const f of RULES.onPath(w,m)){const q=f.d-4,r=f.top,u=.8+.4*sin(T*8);for(const a of[-1,1])for(const b of[-1,1])pl([[f.x+a*q,f.y+b*(r-16)],[f.x+a*q,f.y+b*r],[f.x+a*(q-16),f.y+b*r]],2,RED,u,9)}})}
// ---- the reaper: cloak, bones and scythe from three projectors. In the dark only his eyes, until a ring finds him
function drawDoom(w){const d=w.doom,h=w.h;for(const c of w.cuts){const z=min(1,c.l/1.5);if(!see(c.x0,c.y0)&&!see(c.x1,c.y0))continue;line(c.x0,c.y0,c.x1,c.y0,2,[1,.42,.12],1.2*z,11);if(c.l>RULES.DOOM.life-.15)burn(c.x0,c.y0,c.x1,c.y0,4,[1,.45,.12],1.8,1)}
 if(d.st==='wait'||d.st==='gone')return;const DM=RULES.DOOM,f=h.x<d.x?1:-1,S=.8,P=(x,y)=>[d.x+x*f*S+jx,d.y+y*S],jx=d.hurt>0?rnd(-9,9)*d.hurt:0,wv=i=>sin(T*1.7+i*1.3)*10;
 const seen=d.st==='come'?ss(0,.9,d.t):d.st==='leave'?1-ss(.2,DM.gone,d.t):d.hide>0?0:d.lit>=0?1-ss(2.4,3.8,d.lit):0,v=max(seen,d.hurt*.9);
 if(d.cut){const c=d.cut,u=ss(0,DM.warn,d.pt);for(let x=c.x0;x<c.x1;x+=22)line(x,c.y0,min(c.x1,x+12),c.y0,1.6,BLOOD,.35+u*1.1,9);for(let i=-2;i<3;i++){const x=h.x+i*46,y=c.low?c.y0-26-u*10:c.y0+26+u*10,k=c.low?-1:1;pl([[x-12,y-k*9],[x,y+k*6],[x+12,y-k*9]],2.6,c.low?GOLD:C(185),1+.5*sin(T*12),11)}} // gold: jump, cyan: stay down
 const last=w.cuts.at(-1),slash=d.st==='here'&&d.ph==='rest'&&d.pt<.3&&last,rest=[d.x-f*150,d.y-70],up=[d.x+f*60,d.y-165];let tip=rest;
 if(d.st==='come')tip=d.t<DM.cut?[lerp(rest[0],up[0],ss(.5,1.4,d.t)),lerp(rest[1],up[1],ss(.5,1.4,d.t))]:[lerp(d.x+f*520,d.x-f*620,ss(0,.3,d.t-DM.cut)),cam.y+46];else if(d.ph==='warn'){const u=ss(0,.7,d.pt);tip=[lerp(rest[0],up[0],u),lerp(rest[1],up[1],u)]}else if(slash){const u=d.pt/.3;tip=[f>0?lerp(last.x1,last.x0,u):lerp(last.x0,last.x1,u),last.y0]}
 if(d.st==='come'&&d.t>DM.cut&&d.t<DM.cut+.35){line(d.x+f*520,cam.y+46,tip[0],cam.y+46,3,[1,.5,.15],2,14);if(!fast)for(let i=0;i<7;i++)PA.push({x:tip[0],y:cam.y+46,vx:rnd(-90,260)*f,vy:rnd(-40,260),l:1,d:.9,c:GOLD,g:500})}
 if(v<.03){if(!d.hide)for(const e of[10,30])dot(...P(-e,-4),3.2,BLOOD,.75+.3*sin(T*4),12);if(!slash)return}
 const V=max(v,slash?.5:0),cl=[{p:[[-46,66],[-74,10],[-58,-58],[-10,-98],[44,-74],[70,-10],[58,60]].map(a=>P(...a)),c:VIOLET},{p:[[-46,66],[-120,118],[-150+wv(0),230],[-128+wv(1),330],[-96+wv(2),300],[-62+wv(3),342],[-20+wv(4),305],[22+wv(5),345],[66+wv(6),300],[112+wv(7),338],[146,220],[118,112],[58,60]].map(a=>P(...a)),c:VIOLET},...[0,1,2,3].map(i=>({p:[[-60+i*40,96],[-74+i*46+wv(i)*.5,200],[-84+i*50+wv(i),300]].map(a=>P(...a)),c:VIOLET,i:.5}))];
 const ha=P(-150,110),hb=P(-84,128),bo=skull([d.x+jx,d.y,sin(T*.7)*.06],48*S,-f,BONE,[],d.hurt>0?[1,1,1]:BLOOD);bo.push({p:[P(-70,90),P(-120,140),ha],c:BONE},{p:[P(40,100),P(20,160),hb],c:BONE});
 const dx=tip[0]-ha[0],dy=tip[1]-ha[1],l=hypot(dx,dy)||1,ux=dx/l,uy=dy/l,bl=[],B=(a,b)=>[tip[0]+ux*a+uy*b*f,tip[1]+uy*a-ux*b*f];for(let i=0;i<=10;i++){const u=i/10;bl.push(B(8-u*u*60,u*120))}for(let i=10;i>=0;i--){const u=i/10;bl.push(B(-16-u*u*44,u*112))}
 const ends=[P(0,160),hb,ha,tip],from=(x)=>d.st==='here'?null:[d.x+x,cam.y-30];galvo('r1',cl,{from:from(220),show:d.st==='come'?ss(0,1,d.t):1,rate:1.6,burn:.35*V,char:.12,i:V});galvo('r2',bo,{from:from(-240),show:d.st==='come'?ss(0,1,d.t):1,rate:2.4,burn:.4*V,char:.12,i:V});galvo('r3',[{p:ends,c:[1,.55,.2]},{p:[...bl,bl[0]],c:BLOOD,i:1.3}],{from:from(-420),rate:3,burn:.5*V,i:V});
 if(d.st==='leave'&&!fast&&random()<.9)PA.push({x:d.x+rnd(-90,90),y:d.y+rnd(-70,260),vx:rnd(-40,40),vy:rnd(-160,-20),l:1,d:1,c:[VIOLET,BONE,BLOOD][floor(random()*3)],g:-60});light(d.x,d.y,230,d.hurt>0?[1,.8,.5]:VIOLET,(.75+d.hurt)*V)}
