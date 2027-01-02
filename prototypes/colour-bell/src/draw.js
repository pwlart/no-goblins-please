'use strict';
// Throwaway, round 4: the picture. A cloud of points that only a ping makes visible; the ring starts at the head.
const LOOK={decay:.8,zoom:1,trail:.25,bloom:.6,bg0:[.001,.002,.008],bg1:[.001,.001,.008],amb:[0,0,0],fog:[0,0,0]};
const PINGC=[[.55,1,1],[1,.16,.08],[.15,1,.3],[.25,.55,1]],FOC=520,GYY=RULES.GY,IRON=[.75,.85,1],LIGHT=[.6,1,1];
// how each time looks: floor, near bricks and flagstones, back wall, arches, beams
const TIME=[null,{n:'Then',c:[1,.55,.2],p:[[1,.8,.45],C(30),C(24),C(14),C(40)]},{n:'Now',c:[.3,1,.55],p:[[.5,1,.85],C(168),C(178),C(140),C(95)]},{n:'Witching hour',c:[.5,.45,1],p:[[.7,.7,1],C(238),C(228),C(275),C(290)]}];
// the underworld: bare rock, ribs and skulls instead of bricks and arches
function deep(w,add){const U=RULES.UY,r=(a,b)=>a+random()*(b-a),skl=(x,y,s,z,k)=>{for(let i=0;i<20;i++){const t=i/20*TAU;add(x+cos(t)*s,y+sin(t)*s*.92,z,k)}for(const e of[-.38,.38])for(let i=0;i<5;i++){const t=i/5*TAU;add(x+e*s+cos(t)*s*.2,y+sin(t)*s*.24,z,k)}for(let i=0;i<4;i++)add(x+(i-1.5)*s*.26,y+s*1.1,z,k)};
 for(const p of w.deep){const a=p.a,b=p.b;for(let x=a;x<=b;x+=6)add(x,U,0,0);for(let i=0;i<(b-a)*.6;i++)add(r(a,b),U+r(-1,1),15+random()**.8*290,1);
  for(const e of[a,b])for(let y=620;y<U;y+=5)add(e+sin(y*.09+e)*3*(e===a?-1:1),y,0,0);for(const e of[-65,65])for(let y=446;y<620;y+=5)add(p.up+e,y,0,0);
  const roof=x=>abs(x-p.up)>66&&w.ground.some(q=>x>=q.x0&&x<=q.x1);for(let x=a;x<=b;x+=6)if(roof(x))add(x,621+abs(sin(x*.05))*8,0,0);
  for(let x=a+30;x<b-30;x+=r(45,110))if(roof(x)){const n=r(18,70);for(let y=0;y<n;y+=5)for(const e of[-1,1])add(x+e*(1-y/n)*9,626+y,r(0,160),11)}
  for(let y=650;y<U-20;y+=34)for(let x=a;x<b;x+=13)if(hsh(floor(x/90),y)>.3)add(x+r(-3,3),y+sin(x*.03+y)*9,310,11);
  for(let x=a+95;x<b-40;x+=190){for(let i=0;i<=34;i++){const t=i/34;for(const e of[-1,1]){const q=sin(t*PI*.86)*74;add(x+e*(6+q),880+t*235,230,12)}}for(let y=850;y<1120;y+=9){add(x-4,y,236,12);add(x+4,y,236,12)}skl(x,826,24,230,12);for(const e of[-9,9])add(x+e,824,228,10)}}
 for(const q of w.heaps)for(let k=0;k<3;k++)for(let i=0;i<3;i++)skl(q.x0+15+i*30,q.y0+15+k*28,14,0,12)}
const PAL=[0,2,2,1,2,3,4]; // point kind -> entry of p
let CL=null,GARG=null,BRC=null,FLOW=[];
function cloud(w){const pts=[],r=(a,b)=>a+random()*(b-a),j=q=>r(-q,q),add=(x,y,z,k)=>pts.push(x,y,z,k);
 for(const q of w.ground){const a=max(q.x0,-100),b=min(q.x1,w.W),wall=q.y0<300;for(let x=a;x<=b;x+=6)add(x,q.y0,0,0);
  for(const e of[q.x0,q.x1])for(let y=q.y0;y<620;y+=4.5)add(e,y,0,0);
  for(let y=q.y0+20,n=0;y<612;y+=22,n++)for(let x=a+(n%2)*26;x<b;x+=52){for(let i=0;i<4;i++)if(x+i*13<b)add(x+i*13+j(1),y,0,3);add(x,y-10,0,3)}
  if(!wall)for(let i=0;i<(b-a)*.55;i++)add(r(a,b),q.y0+j(1.2),20+random()**.8*300,1)}
 for(let y=-60,n=0;y<430;y+=26,n++)for(let x=-100+(n%2)*32;x<w.W;x+=64){const k=random()<.3?8:2;for(let i=0;i<5;i++)add(x+i*12.8+j(1),y,330,k);add(x,y-13,330,k)}
 for(let x=90;x<w.W-50;x+=230){
  // only now: ivy; only then: banners; only in the witching hour: eyes in the skulls
  for(let k=0;k<4;k++){const a=x-58+k*38+j(8),n=r(60,190);for(let y=0;y<n;y+=4.5){add(a+sin(y*.06+k)*7,140+y,316,9);if(y%18<4.5)add(a+sin(y*.06+k)*7+(y%36<18?6:-6),142+y,316,9)}}
  for(let y=0;y<120;y+=5)for(const e of[-15,15])add(x+115+e,150+y,316,8);for(let i=-15;i<=15;i+=3)add(x+115+i,270+(15-abs(i))*.9,316,8);for(let y=-26;y<=26;y+=4)add(x+115,206+y,316,8);for(let i=-9;i<=9;i+=3)add(x+115+i,196,316,8);for(let i=0;i<=40;i++){const t=i/40*PI;add(x+cos(t)*64,190-sin(t)*58,322,5)}for(let y=190;y<330;y+=6){add(x-64,y,322,5);add(x+64,y,322,5)}for(let i=0;i<22;i++)add(x-64+i*6,330,322,5);
  const sk=(cx,cy,s)=>{for(let i=0;i<22;i++){const t=i/22*TAU;add(x+cx+cos(t)*s,cy+sin(t)*s*.95,318,4)}for(const e of[-.38,.38]){for(let i=0;i<7;i++){const t=i/7*TAU;add(x+cx+e*s+cos(t)*s*.22,cy+sin(t)*s*.24,318,4)}add(x+cx+e*s,cy,317,10)}for(let i=0;i<5;i++)add(x+cx+(i-2)*s*.24,cy+s*1.2,318,4)};
  for(const c of[-38,0,38])sk(c,306,15);for(const c of[-19,19])sk(c,272,15);sk(0,238,15)}
 for(let x=-100;x<w.W;x+=5)for(const o of[0,16])add(x,96+o+sin(x*.004)*6,250,6);for(let x=0;x<w.W;x+=180)for(let i=0;i<14;i++)add(x+j(2),88+i*2.4,248,6);
 for(let x=-20;x<w.W;x+=300)for(const z of[0,160]){for(let i=0;i<=46;i++){const t=i/46;add(x+t*300,-10-105*sin(t*PI)**.7,z,2);add(x+t*300,-20-108*sin(t*PI)**.7,z,2)}if(z)for(let y=-10;y<GYY;y+=8)for(let a=0;a<4;a++)add(x+(a-1.5)*9+j(1),y+j(2),z,2)}
 deep(w,add);
 for(const o of w.hooks)for(let i=0;i<22;i++){const t=i/22*TAU;add(o.x+cos(t)*17,o.y+17+sin(t)*17,0,7)}
 CL=new Float32Array(pts);BRC=[];const b=w.bridge;for(let x=b.x0;x<=b.x1;x+=5){BRC.push([x,0],[x,14]);if((x-b.x0)%40<5)for(let y=3;y<14;y+=4)BRC.push([x,y])}FLOW=[]}
if(!GARG){GARG=[];const G=[[-26,0],[-24,-22],[-34,-48],[-52,-66],[-28,-62],[-14,-50],[-12,-60],[-18,-74],[-6,-66],[6,-66],[18,-74],[12,-60],[14,-50],[28,-62],[52,-66],[34,-48],[24,-22],[26,0]];for(let i=1;i<G.length;i++)for(let t=0;t<1;t+=.12)GARG.push([lerp(G[i-1][0],G[i][0],t)+rnd(-1,1),lerp(G[i-1][1],G[i][1],t)+rnd(-1,1)]);for(let i=0;i<40;i++)GARG.push([rnd(-18,18),-rnd(4,46)])}
// light that is being sucked in: points fly a bent way to the head (or to his chest) and light it up on arrival
const mouth=()=>w.s.st==='home'?[w.h.x+w.h.dir*6,w.h.y-NECKY]:[w.s.x,w.s.y],NECKY=RULES.NECK;
function flow(x,y,c,n=1,spread=10,slow=1){if(fast&&FLOW.length>500)return;for(let i=0;i<n&&FLOW.length<900;i++){const a=random()*TAU;FLOW.push({x0:x+cos(a)*spread*random(),y0:y+sin(a)*spread*random(),b:rnd(-90,90),t:-rnd(0,.16)*slow,d:rnd(.3,.55)*slow,c})}}
let gulp=0;function stepFlow(dt){gulp=max(0,gulp-dt*3);for(const f of FLOW){f.t+=dt/f.d;if(f.t>=1)gulp=min(1,gulp+.07)}FLOW=FLOW.filter(f=>f.t<1)}
function drawFlow(){const[mx,my]=mouth(),at=(f,t)=>{const e=t*t*(1.6-.6*t),dx=mx-f.x0,dy=my-f.y0,l=hypot(dx,dy)||1,s=sin(t*PI)*f.b;return[f.x0+dx*e-dy/l*s,f.y0+dy*e+dx/l*s]};
 for(const f of FLOW){if(f.t<0){dot(f.x0,f.y0,1.5,f.c,.8,6);continue}const a=at(f,f.t),b=at(f,max(0,f.t-.09));line(b[0],b[1],a[0],a[1],1.6,f.c,1.3,8)}if(gulp>.02){dot(mx,my,5+gulp*9,LIGHT,gulp*1.5,16);circ(mx,my,30-gulp*8,1.2,LIGHT,gulp*.8,24)}}
function shaft(x,y,c,i){cone(x,-280,PI/2,y+300,10,64,c,i,.1);for(let k=0;k<7;k++)line(x-24+k*8,y+1,x-20+k*8,y+1,1.4,c,.9,7)}
const floorAt=(w,x)=>{const q=w.ground.find(q=>x>=q.x0&&x<=q.x1);return q?q.y0:GYY};
const see=(x,y)=>abs(x-cam.x-640)<780&&y>cam.y-120&&y<cam.y+VH+150;
function drawWorld(w,set,I){const h=w.h,s=w.s,ox=cam.x+640,pull=w.suck;
 drawWall(w,fast?1/60:fdt/60);
 for(const r of w.rings)r.k=r.c?PINGC[r.c]:null;const VR=w.rings.map(r=>({r,R:r.R,k:r.sk>0?1-r.sk:1}));
 const WV=w.waves,glow=(x,y,z)=>{const la=RULES.layer(y);let b=la===0&&y<620?LY*.62:0,f=0,k=null;for(const{r,R,k:sk}of VR){if(r.lay!==la)continue;const dur=r.dur,d=hypot(x-r.x,y-r.y,z*.5);if(d>R)continue;const a=r.t-d/RULES.SPD;if(a<0||a>dur)continue;let v=(.42+.58*exp(-a*1.6))*(1-ss(dur-.9,dur,a))*(1-ss(R*.8,R,d)*.7)*(r.mini?.7:1);if(sk<1){const q=d/(R*sk+1);if(q>1)continue;if(q>.93)f=1}if(v>b)b=v;if(a<.07)f=1;if(r.k&&a<.8)k=r.k}if(la<1)for(const q of WV){const d=q.r-hypot(x-q.x,y-q.y,z*.5);if(d>0&&d<900){const v=exp(-d/330);if(v>b)b=v;if(d<50)f=1}}return[b,f,k]};
 if(w.rings.length||WV.length)for(let i=0;i<CL.length;i+=4){const x=CL[i],z=CL[i+2],q=FOC/(FOC+z),sx=ox+(x-ox)*q;if(sx<cam.x-10||sx>cam.x+VW+10)continue;const y=CL[i+1];if(y>cam.y+VH+140||y<cam.y-140||LY>.4&&y<620)continue;const vp=y>600?870:230;const k=CL[i+3],e=RULES.eraAt(w,x,y);if(k===4&&e===1||k===8&&e!==1||k===9&&e!==2||k===10&&e!==3)continue;const [b,f,kc]=glow(x,y,z);if(b<.03)continue;const P=TIME[e].p;
  dot(sx,vp+(y-vp)*q,(k===0?1.35:k===7?1.5:.95)*(.65+q*.5)*(f?1.6:1),f?[.8,1,1]:kc||(k===7?IRON:k===8?C(38):k===9?C(112):k===11?C(262):k===12?[.9,.84,.66]:k===10?[.5,.8,1]:k===4?(e===3?C(205):C(60)):P[PAL[k]]),b*(k===0?1.5:k===7?1.6:k===10?2.2:k===12?1.15:k===11?.6:k===4||k>7?1:k===3?.55:.62)*(f?1.7:1),5)}
 if(cam.y<-200)drawSky(w);if(cam.y<430)drawAmbience(w,ox);if(cam.y>60)drawDeep(w);drawTree(w,glow);
 shaft(w.start,GYY,[.5,.6,.9],.16);w.cps.forEach((c,i)=>{if(i)shaft(c,floorAt(w,c),w.cp>=i?[.3,.9,.7]:[.5,.55,.8],w.cp>=i?.16:.09)});
 shaft(80,GYY,GOLD,.4);for(const x of[66,94])line(x,GYY,x,-270,1.6,GOLD,1.1,9);for(let y=GYY-16;y>-270;y-=20)line(66,y,94,y,1.4,GOLD,1,8);
 // rings for the chain glint a little even in the dark; the loaded one is red and holds the bridge
 for(const o of w.hooks){if(!see(o.x,o.y))continue;const L=RULES.loaded(w,o);if(o.loaded&&!L)continue;const tw=.28+.14*sin(T*2.4+o.x);circ(o.x,o.y+17,16,1.3,L?[1,.35,.2]:IRON,tw,16);dot(o.x,o.y,2.6,L?RED:IRON,tw+.35,9);
  if(L){const b=w.bridge;for(const x of[b.x0+30,b.x1-30])for(let i=0;i<9;i++){const u=i/9,px=lerp(o.x,x,u),py=lerp(o.y,b.y0,u);const[g]=glow(px,py,0);if(g>.03||s.force)dot(px,py,1.3,[1,.5,.3],max(g,s.force?.6:0),6)}}}
 {const b=w.bridge,sh=b.st==='fall'&&b.t<.15||s.force&&s.force.t>=0?rnd(-2,2):0;for(const[x,y]of BRC){const[g,f]=glow(x,b.y0+y,0),v=max(g,b.st==='fall'?.9:s.force&&s.force.t>=0?.35:0);if(v>.03)dot(x+sh,b.y0+y+sh*.5,1.5,f?[.8,1,1]:[1,.66,.34],v*1.3,6)}}
 for(const q of w.sparks)if(q.on&&see(q.x,q.y)){const y=q.y+sin(T*3+q.x)*4,n=q.n>3?1.7:1;circ(q.x,y,(9+sin(T*4+q.x)*1.5)*n,1,GOLD,.8,12);dot(q.x,y,3.4*n,[1,.95,.7],1.7,13)}
 const LA=RULES.lampAt(w);for(const l of w.lamps){if(!see(l.x,l.y))continue;const c=PINGC[l.c],f=l.f;if(l===LA)for(let i=0;i<12;i++){const a=i/12*TAU+T*.8;circ(l.x,l.y-2,34,1.2,c,.9,2,a,a+.28)}pl([[l.x,l.y>660?624:-280],[l.x,l.y-26]],1,c,.3,7);pl([[l.x-15,l.y-22],[l.x+15,l.y-22],[l.x+19,l.y+18],[l.x-19,l.y+18]],1.4,c,.35+.6*f,9,true);if(f>.05){dot(l.x,l.y,4+f*5+sin(T*9+l.x),c,1.6*f,15);for(let i=0;i<3;i++)circ(l.x,l.y,f*(10+i*4+sin(T*5+i)*2),.8,c,.4*f,14)}}
 for(const m of w.mon){if(!see(m.x,m.y))continue;const bob=m.lure>0?abs(sin(T*12))*4:0,fl=m.lit>=0&&!m.solid&&!m.stone?(random()<.55?.35:.9):1,dr=m.drain/RULES.SUCK.kill,sq=1-dr*.45,jx=dr>0?rnd(-3,3)*dr:0;if(!m.low&&LY>.05)drawBeast(w,m);else if(m.lit>=0||dr>0)for(const q of GARG){if(dr>0&&hsh(q[0],q[1])<dr*.8)continue;const px=m.x+q[0]*sq+jx,py=m.y+q[1]*sq,[b,f]=glow(px,py,0);if(b>.03||dr>0)dot(px,py-bob,m.solid?1.5:1.1,m.stone?[.62,.6,.56]:m.ice?[.7,.9,1]:f?[1,.8,.8]:m.c&&hsh(q[1],q[0])<.6?PINGC[m.c]:m.solid?C(352):C(300),max(b,dr*.8)*fl*(m.solid?1.7:.9),6)}
  if(dr>0&&random()<.9){const q=GARG[floor(random()*GARG.length)];flow(m.x+q[0],m.y+q[1],m.c?PINGC[m.c]:C(352),2,4)}
  if(m.ice){const q=.5+.5*min(1,m.ice);pl([[m.x-40,m.y],[m.x-46,m.y-50],[m.x-18,m.y-84],[m.x+22,m.y-82],[m.x+46,m.y-44],[m.x+38,m.y]],1.2,PINGC[3],q*(m.ice<1&&floor(T*9)%2?.4:1),8,true)}
  if(m.lit<0&&RULES.eraAt(w,m.x,m.y-30)===3&&sin(T*1.3+m.id*2)>-.5)for(const e of[-6,6])dot(m.x+e+m.dir*3,m.y-56,1.7,TIME[3].c,.8,8) // awake, but harmless until seen
  if(!m.stone&&(m.solid||!w.P.harmless&&m.lure>0)){const o=m.dir*3;dot(m.x-6+o,m.y-56-bob,2.6,RED,2.2,11);dot(m.x+6+o,m.y-56-bob,2.6,RED,2.2,11)}}
 for(const l of w.las){if(!see(l.x,l.y))continue;const p=place(l.k,l.x,l.k==='raven'?l.y+46:l.y,l.k==='raven'?92:112,l.c?PINGC[l.c]:[1,.45,.08],l.f);galvo('l'+l.id,p,{rate:4,from:[l.x+120,l.low?640:cam.y-40],beam:.45,burn:l.low?0:.4*LY,char:.12})}
 drawMarks(w);drawDoom(w);
 if(cam.y<VH){drawColours(w);drawTime(w,glow)}drawSnake(w,glow);
 for(const{r,k}of VR){const c=r.k||C(185);if(r.sk>0){for(let i=0;i<3;i++){const q=r.R*(k**1.4)*(1-i*.09);circ(r.x,r.y,q,1.8-i*.5,c,(1-i*.3)*1.1,72)}if(random()<.95)for(let i=0;i<4;i++){const a=random()*TAU,q=r.R*k;flow(r.x+cos(a)*q,clamp(r.y+sin(a)*q,cam.y-20,cam.y+540),c,1,6)}continue}
  const q=r.t*RULES.SPD,m=r.mini?.5:1;if(q<r.R){const i=(1-.6*q/r.R)*m;circ(r.x,r.y,q,1.5,c,i,72);circ(r.x,r.y,q*.97,.7,c,.35*i,72)}else{const a=q/r.R-1;if(a<.5)circ(r.x,r.y,r.R,1,c,.4*(1-a*2)*m,72)}}
 // the next ping: a dashed circle around the head, and the way the next throw takes
 const col=w.col?PINGC[w.col]:C(185);
 if(set.preview&&RULES.callR(w)>0){const R=RULES.callR(w),n=max(24,floor(R/9)),ok=RULES.light(w)||w.en>=RULES.costOf(w)-1e-6;for(let i=0;i<n;i+=2){const a=i/n*TAU,b=(i+1)/n*TAU;line(s.x+cos(a)*R,s.y+sin(a)*R,s.x+cos(b)*R,s.y+sin(b)*R,.9,ok?col:RED,.2,6)}}
 if(set.aim&&s.st==='home'&&I){const f=RULES.aim(w,I),n=f.pts.length;f.pts.forEach((p,i)=>{if(i%2===0&&i<26)dot(p[0],p[1],1.5,f.foe?RED:f.ring||f.bell?GOLD:BONE,.7*(1-i/30),6)});if(f.ring)circ(f.ring.x,f.ring.y+17,23,1.3,GOLD,.9,20);else if(f.bell)circ(f.bell.x,f.bell.y-40,92,1.3,w.col?PINGC[w.col]:GOLD,.7,32);else if(f.foe&&n)circ(f.pts[n-1][0],f.pts[n-1][1],20,1.3,RED,.8,18)}
 if(pull>.05){const[mx,my]=mouth();for(let i=0;i<4;i++){const q=(1-((T*1.7+i/4)%1))*RULES.SUCK.reach;circ(mx,my,q,1,col,.32*pull*(1-q/RULES.SUCK.reach)+.05,48)}}
 // he, his chain, his head
 const e=w.en/RULES.MAX,blink=w.inv>0&&floor(T*14)%2,bc=w.col?PINGC[w.col].map((v,i)=>lerp(v,BONE[i],.3)):BONE,F=klapper(h,{head:s.st==='home',cape:!!w.arm,c:bc});
 galvo('h',F,{rate:6,i:(blink?.35:1)*max(.6+.55*e,LY),from:LY>.3?[h.x+150,cam.y-30]:null,beam:.8*LY,burn:.14*LY});dot(h.x,h.y-62,(3+e*5)*(1-LY*.55),C(185),(.35+e*1.1)*(1-LY*.7),14-LY*5);
 if(s.st!=='home'){galvo('sk',skull([s.x,s.y,s.st==='bite'?-.5*h.dir:s.a],15.5*KS,s.st==='bite'?h.dir:sign(s.vx)||1,bc),{rate:9,i:1.1,burn:.8*LY});
  if(s.st==='fly')line(s.x,s.y,s.x-s.vx*.05,s.y-s.vy*.05,2.2,GOLD,.5,9);
  if(s.st==='bite'){const nx=h.x,ny=h.y-NECKY,d=hypot(nx-s.x,ny-s.y),n=max(3,round(d/15)),sl=s.force?0:max(0,s.len-d)*.5,tx=s.force&&s.force.t>=0?rnd(-2,2):0;let px=s.x,py=s.y;for(let i=1;i<=n;i++){const u=i/n,x=lerp(s.x,nx,u)+tx*sin(u*PI),y=lerp(s.y,ny,u)+sin(u*PI)*sl;if(s.force){if(i%2)line(px,py,x,y,1.4,LIGHT,s.force.t>=0?1.3:.35,8)}else{const a=atan2(y-py,x-px),cx=(x+px)/2,cy=(y+py)/2,l=hypot(x-px,y-py)*.5+1.5,wd=i%2?3.6:1;const A=[cos(a)*l,sin(a)*l],B=[-sin(a)*wd,cos(a)*wd];pl([[cx-A[0],cy-A[1]],[cx+B[0],cy+B[1]],[cx+A[0],cy+A[1]],[cx-B[0],cy-B[1]]],1.1,IRON,1,7,true)}px=x;py=y}
   if(s.force&&s.force.t>=0){const k=s.force.t/RULES.FORCE.wind;circ(s.x,s.y+6,40-26*k,1.6,LIGHT,.5+k,24);flow(s.x+rnd(-40,40),s.y+rnd(-30,50),LIGHT,1,8)}}}

 // his stock circles around the head; the chosen colour burns
 {const[mx,my]=mouth(),all=[];for(let c=1;c<4;c++)for(let i=0;i<w.tank[c];i++)all.push(c);all.forEach((c,i)=>{const a=T*1.9+i/all.length*TAU,on=c===w.col,x=mx+cos(a)*33,y=my+sin(a)*33*.8;dot(x,y,on?3.6:2.2,PINGC[c],on?1.7:.8,on?12:8);if(on)line(x,y,mx+cos(a-.35)*33,my+sin(a-.35)*26,1.3,PINGC[c],.7,7)});if(w.col)circ(mx,my,23,1.2,PINGC[w.col],.5+.2*sin(T*6),22);if(s.st==='fly'&&s.col)for(let i=0;i<3;i++)PA.push({x:s.x+rnd(-9,9),y:s.y+rnd(-9,9),vx:-s.vx*.12+rnd(-30,30),vy:rnd(-60,40),l:.8,d:1.8,c:PINGC[s.col],g:0})}
 drawFlow();hud(w)}
function drawColours(w){const n=w.vine,a=w.axe;
 w.thorns.forEach((t,ti)=>{if(t.burnt<1&&RULES.eraAt(w,t.x)!==1){const S=[];for(let j=0;j<7;j++){const p=[];for(let i=0;i<=12;i++){const v=i/12;p.push([t.x+sin(v*7+j*2.1+T*.4)*20+(j-3)*4,GYY-v*(160+hsh(j,1)*40)])}S.push({p,c:[1,.3,.2],i:(1-t.burnt)*.8});for(let i=2;i<12;i+=2){const b=p[i];S.push({p:[[b[0]-7,b[1]-7],b,[b[0]+8,b[1]-5]],c:[1,.3,.2],i:(1-t.burnt)*.7})}}galvo('thorn'+ti,S,{rate:.7});if(t.hot&&random()<.8)PA.push({x:t.x+rnd(-26,26),y:GYY-rnd(0,180),vx:rnd(-50,50),vy:rnd(-150,-40),l:1,d:1,c:GOLD,g:-80})}});
 for(const x of[n.a,n.b])for(let i=0;i<3;i++){const s=x===n.a?1:-1;pl([[x,GYY],[x+s*(8+i*7),GYY+10-i*12+sin(T*2+i)*3],[x+s*(18+i*8),GYY+4-i*16+sin(T*2+i)*4]],1.2,PINGC[2],.9,8)}
 if(n.g>0)for(let j=0;j<4;j++){const p=[],c=n.t>0&&n.t<2&&floor(T*9)%2?[.5,.6,.2]:PINGC[2],m=floor(34*n.g);for(let i=0;i<=m;i++){const v=i/34;p.push([n.b+8-v*(n.b-n.a+16),GYY+4+sin(v*PI)*8+sin(v*19+j*1.7+T)*6*(j?1:.15)])}pl(p,j?1.1:2,c,j?.8:1.4,9)}
 const E=(r,s)=>[a.x+sin(a.a)*r+cos(a.a)*s,-10+cos(a.a)*r-sin(a.a)*s],c=a.frz>0?a.frz<1.5&&floor(T*9)%2?[1,.75,.5]:PINGC[3]:[1,.6,.3];pl([[a.x,-10],E(350,0)],1.5,c,.9);const B=[E(330,-8),E(352,-52),E(400,-66),E(432,-34),E(440,0),E(432,34),E(400,66),E(352,52),E(330,8)];galvo('axe',[{p:[...B,B[0]],c}],{rate:4})}
function hud(w){const x0=cam.x+34,y=cam.y+34,use=RULES.callCost(w),L=RULES.light(w),poor=use>w.en+1e-6||!L&&w.en<3;
 for(let i=0;i<RULES.MAX;i++){const f=clamp(w.en-i,0,1),x=x0+i*24,hot=w.en-i<=use&&w.en>i,c=hot?[1,1,1]:poor?RED:C(185);pl([[x,y-11],[x+17,y-11],[x+17,y+11],[x,y+11]],1,C(200),.35,6,true);if(f>.05)for(let k=0;k<3;k++)line(x+3,y-6+k*6,x+3+11*f,y-6+k*6,2.1,c,1.1,6)}
 // below the bar: the marks that wait for J, or the bell that J would ring; and how often the reaper still has to be hit
 {const y2=y+32;if(['come','here'].includes(w.doom.st)){}else if(L&&RULES.bellNear(w)){const c=w.col?PINGC[w.col]:IRON;pl([[x0+5,y2-9],[x0+1,y2+6],[x0+21,y2+6],[x0+17,y2-9],[x0+5,y2-9]],1.5,c,1.2,8);dot(x0+11,y2+10,2.4,c,1.2,8)}else if(L&&!w.P.stock)for(let i=0;i<RULES.MARK.n;i++){const m=w.marks[i],x=x0+9+i*24,c=w.col?PINGC[w.col]:[1,.5,.12];if(m)skull([x,y2,0],8,-1,c).forEach(q=>pl(q.p,1.3,q.c===GOLD?c:q.c,poor?.4:1.2,7));else circ(x,y2,7,.9,C(200),.3,12)}
  const d=w.doom;if(d.st==='come'||d.st==='here')for(let i=0;i<RULES.DOOM.hp;i++)skull([x0+11+i*32,y+36,0],11,-1,i<d.hp?BLOOD:C(260)).forEach(q=>pl(q.p,1.4,i<d.hp?BLOOD:C(260),i<d.hp?1.3:.25,8))}
 const cap=w.cap,wd=cap*17+13;for(let c=1;c<4;c++){const x=x0+322+(c-1)*(wd+14),on=c===w.col,k=PINGC[c];pl([[x,y-13],[x+wd,y-13],[x+wd,y+13],[x,y+13]],on?2:1,k,on?1.3:.35,on?9:6,true);for(let i=0;i<cap;i++){const q=x+15+i*17;if(i<w.tank[c]){circ(q,y,5,1,k,1,12);dot(q,y,3.2,k,on?1.7:1,9)}else dot(q,y,1,k,.35,6)}if(on)pl([[x+wd/2-6,y+25],[x+wd/2,y+18],[x+wd/2+6,y+25]],1.5,k,1.2,8)}
 const s=w.arm?1:.18;pl([[cam.x+VW-58,y-14],[cam.x+VW-34,y-14],[cam.x+VW-34,y+2],[cam.x+VW-46,y+15],[cam.x+VW-58,y+2]],1.4,BLOOD,s,8,true)}

// small things that show the time even in the dark: candles then, dripping water now, wandering lights in the witching hour
function drawAmbience(w,ox){const i0=floor((cam.x-400)/230);for(let i=i0;i<i0+11;i++){const x=205+i*230;if(x<0||x>w.W-60)continue;const q=FOC/(FOC+300),sx=ox+(x-ox)*q,Y=y=>230+(y-230)*q,e=RULES.eraAt(w,x,250),h=hsh(i,3);
 if(e===1){const f=sin(T*11+i*2)*1.6+sin(T*17+i)*1.2,y=Y(312);line(sx-5,y+2,sx+5,y+2,1.2,[.8,.5,.25],.5,6);line(sx,y+1,sx,y-9,2,[1,.85,.6],.35,6);pl([[sx-3,y-11],[sx+f*.5,y-23-f],[sx+3,y-11]],1.3,[1,.6,.15],.85,10,true);dot(sx,y-14,3.2,[1,.75,.3],.9,18)}
 else if(e===2){const t=(T*(.45+h*.25)+h*7)%1.6,y=Y(70+t*t*360);if(y<Y(430))line(sx+h*40,y-7,sx+h*40,y,1.3,[.5,1,.9],.55,7);else circ(sx+h*40,Y(432),(t-1)*26,.9,[.5,1,.9],max(0,.5-(t-1)),14)}
 else{const a=T*.7+h*9,X0=sx+sin(a)*36,y=Y(250)+sin(a*1.7)*34;dot(X0,y,2.6+sin(T*5+i),TIME[3].c,1,16);for(let k=1;k<5;k++)dot(sx+sin(a-k*.09)*36,Y(250)+sin((a-k*.09)*1.7)*34,1.9-k*.3,TIME[3].c,.6-k*.11,8)}}}
function drawTime(w,glow){
 for(const q of w.spans){const on=RULES.spanOn(w,q),n=q.b-q.a;if(q.b<cam.x-60||q.a>cam.x+VW+60)continue;
  if(q.e===1){const c=TIME[1].c,seg=(x0,y0,x1,y1,wd)=>{const u=min(x0-q.a,q.b-x0),[g,f]=glow((x0+x1)/2,(y0+y1)/2,0);if(!on&&u>34+hsh(floor(x0),2)*16)return;line(x0,y0,x1,y1,wd,f?[1,.95,.8]:c,max(on?.5:.3,g*1.3),8)};
   for(let x=q.a;x<q.b-1;x+=n/28){seg(x,GYY,x+n/28,GYY,2);seg(x,GYY+16,x+n/28,GYY+16,1)}for(let x=q.a;x<q.b;x+=n/14)seg(x,GYY,x,GYY+16,1);
   for(let k=0;k<3;k++){const p=arc(q.a+n*(k+.5)/3,GYY+78,n/6-7,56,1,2,12);for(let i=1;i<p.length;i++)seg(...p[i-1],...p[i],1.4)}for(const k of[1,2])for(let y=GYY+78;y<640;y+=22)for(const e of[-7,7])seg(q.a+n*k/3+e,y,q.a+n*k/3+e,y+22,1.3);
   if(!on)for(let i=0;i<7;i++){const x=q.a+30+hsh(i,5)*(n-60),y=RULES.UY-4-hsh(i,6)*9;pl([[x-9,y],[x-3,y-9],[x+8,y-6],[x+10,y+3]],1.2,c,.32,7,true)}} // its stones lie below
  else for(let k=0;k<6;k++){const x=q.a+n*(k+.5)/6,c=C([215,275,190,250,205,290][k]);if(on)galvo('dead'+k+(q.a|0),place('ghost',x,GYY+66+sin(T*2+k)*3,72,c,k%2?1:-1),{rate:3});
   else if(sin(T*.9+k*2.3)>-.2)for(const e of[-5,5])dot(x+e,522+sin(T*.7+k)*7,1.9,PINGC[3],.75,9)}} // until then only eyes in the deep
 w.gates.forEach((g,gi)=>{if(abs(g.x-cam.x-640)>760)return;const on=RULES.shut(w,g),c=on?TIME[RULES.eraAt(w,g.x)].c:[.75,.5,.32];
  for(const e of[-40,40])for(let y=-20;y<GYY;y+=20){const[v]=glow(g.x+e,y,0);line(g.x+e,y,g.x+e,y+20,1.6,TIME[RULES.eraAt(w,g.x)].p[0],max(.12,v),8)}
  for(let k=-2;k<3;k++){const x=g.x+k*13,end=on?GYY:150+hsh(k+5,gi)*50;for(let y=-20;y<end;y+=20){const[v,f]=glow(x,y,0),z=min(end,y+20);line(x,y,x+(on?0:sin(k*4)*(y>110?4:0)),z,1.9,f?[1,1,1]:c,max(on?.34:.16,v*1.2),8)}if(on)pl([[x-3,GYY-9],[x,GYY],[x+3,GYY-9]],1.3,c,.6,7)}
  if(on){for(let y=40;y<GYY-20;y+=66){const[v]=glow(g.x,y,0);line(g.x-32,y,g.x+32,y,1.5,c,max(.3,v),8)}const s=.75+.25*sin(T*3);circ(g.x,312,17,1.8,PINGC[2],s,22);dot(g.x,308,3.4,PINGC[2],s*1.3,11);line(g.x,310,g.x,321,1.8,PINGC[2],s,9)}
  else for(let i=0;i<4;i++){const x=g.x-34+i*19;line(x,GYY-2,x+15,GYY-5-hsh(i,gi)*5,1.6,c,max(.3,glow(x,GYY-4,0)[0]),7)}});
 // the great bells: always faintly there in the colour of the time; the swing follows the last stroke
 for(const b of w.bells){if(abs(b.x-cam.x-640)>800||cam.y<-330)continue;const s=b.sw,a=sin((1-s)*19)*.3*s,X0=b.x,Y0=b.y-142,S=.92,M=k=>k.map(([x,y])=>{const c=cos(a),n=sin(a);return[X0+(x*c-y*n)*S,Y0+(x*n+y*c)*S]}),E=TIME[RULES.eraAt(w,b.x,b.y)].c,hc=b.c?PINGC[b.c]:[1,1,1],c=E.map((v,i)=>lerp(v,hc[i],s)),I=.55+s*.9+b.hum*.5+glow(b.x,b.y,0)[0]*.4;
  for(const e of[-9,9])line(X0+e,-300,X0+e,Y0+12,1,c,.3,7);const O=[[-16,30],[-30,48],[-40,100],[-52,142],[-76,172],[76,172],[52,142],[40,100],[30,48],[16,30]];poly(M(O),INK,.5);pl(M(O),2,c,I,11,true);pl(M([[-43,112],[43,112]]),1.1,c,I*.6);pl(M([[-59,152],[59,152]]),1.1,c,I*.6);pl(M([[-30,14],[30,14],[30,28],[-30,28]]),1.3,c,I*.6,8,true);
  const k=-sin((1-s)*19-.6)*34*s,[z]=M([[k,188]]);pl(M([[0,60],[k,188]]),1.2,c,I*.5);dot(z[0],z[1],7,c,I,12);
  for(let i=1;i<4;i++){const[p]=M([[(i-2)*21,132]]),on=w.era===i;dot(p[0],p[1],on?4.2:2.6,PINGC[i],on?1.6:.55,on?12:7);if(on)circ(p[0],p[1],8,1,PINGC[i],.8,14)}}
 for(const q of w.waves)for(let k=0;k<3;k++){const r=q.r-k*46;if(r>0)circ(q.x,q.y,r,k?1.2:2.6,TIME[q.e].c,(k?.5:1.4)*max(.25,1-r/2600),110)}}

// ---- the three layers
// below: souls drift to the way up and rise through it; light falls in from above
function drawDeep(w){const U=RULES.UY;for(const p of w.deep){if(p.b<cam.x-80||p.a>cam.x+VW+80)continue;const n=p.b-p.a,V=C(262),M=[.62,.85,1];
  line(p.a,U,p.b,U,1.1,V,.17,7);for(const e of[p.a,p.b])line(e,622,e,U,1.1,V,.14,7);for(const e of[-65,65])line(p.up+e,440,p.up+e,620,1.3,M,.3,8);
  cone(p.up,444,PI/2,U-444,44,92,M,.17,.1);for(let k=0;k<5;k++){const x=p.up-44+k*22;line(x,446,x+(k-2)*7,U-4,.8,M,.1+.06*sin(T*1.3+k*2),6)}
  for(const y of[440,555]){line(p.up-65,y,p.up+65,y,2.2,M,.75,9);for(let k=-5;k<=5;k++)line(p.up+k*12,y+1,p.up+k*12,y+8,1.1,M,.4,6)}
  {const a=(T*.8)%1;for(let k=0;k<3;k++){const y=800-((a+k)/3)*70,i=.8*sin((a+k)/3*PI);pl([[p.up-13,y+9],[p.up,y],[p.up+13,y+9]],1.6,M,i,8)}}
  for(let i=0;i<16;i++){const v=(T*(.045+hsh(i,2)*.02)+hsh(i,p.id+4))%1,L=n-78,len=L+560,d=v*len,x=d<L?p.a+d:p.up+sin(T+i)*16,y=d<L?U-90-hsh(i,7)*220+sin(T*1.1+i*2)*20-max(0,1-(L-d)/160)*30:U-120-(d-L),s=min(1,v*9)*(1-ss(.93,1,v));if(y<446)continue;for(let k=0;k<4;k++)dot(x-(d<L?k*7:0),y+(d<L?sin(T*3+i+k)*2:k*7),2.4-k*.5,M,s*(.75-k*.18),9)}}
 for(const q of w.heaps)if(q.x1>cam.x-60&&q.x0<cam.x+VW+60)pl([[q.x0,U],[q.x0,q.y0+8],[q.x0+10,q.y0],[q.x1-10,q.y0],[q.x1,q.y0+8],[q.x1,U]],1.1,[.9,.84,.66],.3,7)}
// above: the open night, seen only from the snake's back
function drawSky(w){const k=ss(200,420,-cam.y);for(let i=0;i<120;i++){const x=((hsh(i,1)*1500-cam.x*.06)%1400+1400)%1400-60,y=hsh(i,2)*520;dot(cam.x+x,cam.y+y,1+hsh(i,3)*1.5,hsh(i,4)<.2?GOLD:[.75,.85,1],k*(.4+.5*abs(sin(T*(.5+hsh(i,5)*2)+i))),8)}
 const mx=cam.x+1010,my=cam.y+200;circ(mx,my,54,1.8,MOON,k*1.1,48);circ(mx+20,my-8,46,1,MOON,k*.45,40,PI*.6,PI*1.5);dot(mx,my,30,MOON,k*.3,34);
 for(let j=0;j<3;j++){const p=[];for(let i=0;i<=40;i++){const x=i*33-20;p.push([cam.x+x,cam.y+190+j*120+sin((x+cam.x*(.12+j*.07))*.006+j*2+T*.05)*26])}pl(p,1,[.4,.5,.9],k*.16,8)}
 const o=cam.x*.7,i0=floor((cam.x-o)/170)-1;for(let i=i0;i<i0+10;i++){const x=i*170+o,h=60+hsh(i,9)*90,y=-190;pl([[x,y],[x,y-h*.5],[x+40,y-h],[x+80,y-h*.5],[x+80,y-20],[x+170,y-20],[x+170,y]],1.2,C(250),k*.4,8);if(hsh(i,8)<.5)for(const e of[28,46])line(x+e,y-h*.45,x+e,y-h*.45+12,2,GOLD,k*.5,7)}}
// the tree: a seed in a cleft, a sprout that lives or dies, and what it became
function drawTree(w,glow){const t=w.tree,x=t.x;if(!see(x,300))return;const on=RULES.treeOn(w),G=PINGC[2],BR=[1,.62,.25],then=RULES.eraAt(w,x,GYY)===1;
 const B=[[[x-9,GYY],[x-6,GYY-60],[x-11,GYY-130],[x-3,GYY-215],[x-9,GYY-300]],[[x+9,GYY],[x+7,GYY-70],[x+4,GYY-140],[x+9,GYY-210],[x+5,GYY-300]],[[x+6,GYY-60],[x+40,GYY-88],[x+112,GYY-104]],[[x-8,GYY-165],[x-45,GYY-192],[x-106,GYY-209]],[[x-4,GYY-290],[x-44,GYY-330],[x-92,GYY-340]],[[x+2,GYY-290],[x+30,GYY-340],[x+84,GYY-352]],[[x,GYY-300],[x-4,GYY-372]]];
 const tree=(g,i)=>{for(const p of B){const q=p.filter(a=>GYY-a[1]<=g*390);if(q.length>1)pl(q,2,BR,i,9)}for(const s of t.steps)if(GYY-s.y0<g*390){pl([[s.x0,s.y0],[s.x1,s.y0]],2.6,G,i*1.2,10)}
  for(let k=0;k<74;k++){const b=k<16?[t.steps[0].x0+hsh(k,1)*108,t.steps[0].y0+6+hsh(k,2)*16]:k<32?[t.steps[1].x0+hsh(k,1)*102,t.steps[1].y0+6+hsh(k,2)*16]:[x-100+hsh(k,1)*200,GYY-322-hsh(k,2)*74];if(GYY-b[1]>g*400)continue;const a=sin(T*1.4+k)*3,c=C(95+hsh(k,3)*60);line(b[0]+a,b[1],b[0]+a+6,b[1]+7,1.7,c,i*.75,7)}};
 pl([[x-34,GYY],[x-22,GYY-9],[x-6,GYY-12],[x,GYY-5],[x+7,GYY-12],[x+24,GYY-8],[x+36,GYY]],1.6,BR,.7,8);
 if(on||t.g>.02)tree(t.g,on?.95:.5);
 else if(t.sown){const a=sin(T*2)*2;pl([[x,GYY-6],[x+a*.5,GYY-24],[x+a,GYY-40]],2,G,1.2,10);for(const e of[-1,1])pl([[x+a,GYY-34],[x+a+e*12,GYY-46],[x+a+e*17,GYY-40],[x+a+e*6,GYY-34]],1.5,G,1.1,9);tree(1,.13+.05*sin(T*1.6))}
 else{if(t.sp>0){const v=1.6-t.sp,g=ss(0,.45,v),d=ss(.5,1.3,v),c=G.map((q,i)=>lerp(q,[.55,.35,.12][i],d)),p=[];for(let i=0;i<=8;i++){const u=i/8*g;p.push([x+d*u*u*34,GYY-6-u*46*(1-d*.75*u)])}pl(p,2,c,1.3,10);const q=p[8];for(const e of[-1,1])pl([q,[q[0]+e*11,q[1]-8+d*16],[q[0]+e*15,q[1]-2+d*18]],1.4,c,1.1,8)}
  const s=.5+.5*sin(T*2.6);pl([[x-5,GYY-17],[x,GYY-25],[x+5,GYY-17],[x,GYY-11]],1.6,G,.8+s*.6,10,true);dot(x,GYY-17,3+s*1.5,G,.9+s*.6,14);for(let k=0;k<12;k++){const a=k/12*TAU+T*.5;circ(x,GYY-17,26+s*3,1.1,G,.55,2,a,a+.26)}
  if(then)tree(1,.06+.03*s)}}
// the snake is the level: its head draws the way, its tail wipes it out again
function drawSnake(w,glow){const n=w.snake,c=w.cliff,Z=RULES.SN.Z,m=n.mark,SL=[.65,1,.6],beat=RULES.SN.beat;
 if(n.st==='gone'){}else if(see(m.x,m.y+100)&&(n.st==='wait'||n.st==='call')){const on=n.st==='call',t=on?n.t:0,T3=beat*3,nn=on?min(3,floor(t/beat)):-1,fl=on?exp(-(t%beat)*7):0,hot=on&&t>=T3,K=hot?GOLD:SL;
  for(let k=0;k<4;k++){const q=c.x0+22+k*24,y=c.y0-136;circ(q,y,k===3?10:6,1.5,k===3?GOLD:SL,nn>=k?1.2:.4,14);if(nn>=k)dot(q,y,k===3?6:3.6,k===3?GOLD:SL,1.5,11)}
  if(on){const R=t<T3?26+(1-t/T3)*210:26+fl*16;circ(m.x,m.y-22,26,1.4,GOLD,.6+fl*.7,26);circ(m.x,m.y-22,R,2+fl*2,K,.9+fl,52);pl([[c.x0,c.y0],[c.x0+120,c.y0]],2+fl*3,K,.4+fl*1.3+(hot?.5:0),11);pl([[c.x0,c.y0],[c.x0,c.y0+60]],2,K,.3+fl,10);
   const h=w.h,x0=h.x,y0=h.y-14;if(h.ground)for(let i=1;i<12;i++){const u=i/12;dot(lerp(x0,m.x,u),lerp(y0,m.y-4,u)-sin(u*PI)*86,1.8,GOLD,(hot?1.2:.35)+fl*.5,8)}}
  else{const s=.3+.12*sin(T*2);for(let i=0;i<16;i++)dot(n.P[0][0]+sin(i*.9-T*2)*9,520-i*28,1.5,SL,s*(1-i/22),7);circ(m.x,m.y-22,26,1.1,SL,s,24)}}
 if(['call','ride','missed','bless'].includes(n.st)){const P=n.P,at=i=>{const a=P[clamp(floor(i),0,P.length-1)],b=P[clamp(floor(i)+1,0,P.length-1)],f=clamp(i,0,P.length-1)%1;return[lerp(a[0],b[0],f),lerp(a[1],b[1],f)]},soft=i=>{let x=0,y=0;for(const o of[-.45,-.15,.15,.45]){const p=at(i+o);x+=p[0]/4;y+=p[1]/4}return[x,y]};
  const hot=n.st==='call'&&n.t>=beat*3,hd=min(n.hd,P.length-1);let a0=null,b0=null;
  for(let i=max(0,n.tl);i<=hd;i+=.2){let[x,y]=soft(i);if(!see(x,y)){a0=null;continue}const p=soft(i-.1),q=soft(i+.1),l=hypot(q[0]-p[0],q[1]-p[1])||1,tx=(q[0]-p[0])/l,ty=(q[1]-p[1])/l,old=1-ss(0,5,i-n.tl);y+=old*old*rnd(-2,8);const wd=lerp(9,4,ss(6,0,i-n.tl))+sin(i*1.6-T*7)*1.2,k=(1-old*.6)*(hot?1.5:1),cc=hot&&ty===0?GOLD:C(150-(hd-i)*2.2),A=[x-ty*wd,y+tx*wd+9],B=[x+ty*wd,y-tx*wd+9];if(a0){line(...a0,...A,1.8,cc,k*1.1,9);line(...b0,...B,1.8,cc,k*1.1,9);if(floor(i*5)%3===0)pl([A,[x+tx*8,y+ty*8+9],B],.9,cc,k*.55,6)}a0=A;b0=B;if(old>.3&&random()<.1)PA.push({x,y:y+8,vx:rnd(-20,20),vy:rnd(20,90),l:1,d:1.2,c:cc,g:220})}
  if(n.hd<P.length+6&&n.hd>0){const H=soft(hd),p=soft(hd-.4),an=atan2(H[1]-p[1],H[0]-p[0]),f=cos(an)<-.3?-1:1,Q=(a,b)=>[H[0]+cos(an)*a-sin(an)*b*f,H[1]+9+sin(an)*a+cos(an)*b*f],jaw=8+abs(sin(T*7))*9;if(see(...H)){pl([Q(-6,-10),Q(8,-19),Q(26,-15),Q(48,-jaw*.7),Q(22,-2)],1.9,SL,1.5,10);pl([Q(-6,10),Q(8,17),Q(26,13),Q(44,jaw*.8),Q(22,2)],1.9,SL,1.5,10);line(...Q(40,-jaw*.6),...Q(37,-jaw*.6+9),1.4,[1,1,1],1.3);dot(...Q(13,-10),2.8,BLOOD,2,12);const to=sin(T*13)*5;pl([Q(24,0),Q(52,to*.3),Q(62,to-5)],1,BLOOD,1.2);pl([Q(52,to*.3),Q(63,to+5)],1,BLOOD,1.2);cone(...Q(20,0),an,260,8,60,[.5,1,.6],.3,.1)}}}
 // the small bell at the end of the sky, and the light that sets him down again
 const s=w.star;if(s.on&&see(s.x,s.y)&&n.st!=='gone'){const a=sin(T*2.2)*.14,M=k=>k.map(([x,y])=>[s.x+(x*cos(a)-y*sin(a)),s.y-34+(x*sin(a)+y*cos(a))]);pl(M([[-7,0],[-15,12],[-20,38],[-34,56],[34,56],[20,38],[15,12],[7,0]]),2.2,GOLD,1.3,12,true);dot(...M([[0,62]])[0],4.5,GOLD,1.5,13);for(let k=0;k<14;k++){const q=k/14*TAU+T*.3,r=58+6*sin(T*3+k);line(s.x+cos(q)*r,s.y+sin(q)*r,s.x+cos(q)*(r+16),s.y+sin(q)*(r+16),1.3,GOLD,.6,8)}for(let k=1;k<4;k++)dot(s.x-28+k*14,s.y-70,3.6,PINGC[k],1.2,10)}
 if(n.st==='bless'||w.glide){const y=s.y-40;cone(s.x,y,PI/2,GYY-y+20,40,100,GOLD,.34,.1);for(const e of[-78,-40,0,40,78])line(s.x+e*.45,y,s.x+e,GYY,1.1,GOLD,.2+.12*sin(T*3+e),8);if(random()<.8)PA.push({x:s.x+rnd(-70,70),y:w.h.y+rnd(-150,60),vx:0,vy:rnd(40,120),l:1,d:.9,c:[GOLD,PINGC[1],PINGC[2],PINGC[3]][floor(random()*4)],g:0});if(n.st==='bless')for(let k=0;k<3;k++){const r=(n.t*520-k*70);if(r>0)circ(s.x,s.y,r,2.2-k*.5,[GOLD,PINGC[2],PINGC[3]][k],max(0,1.3-n.t),60)}}}
