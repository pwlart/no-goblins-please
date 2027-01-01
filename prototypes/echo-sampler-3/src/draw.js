'use strict';
// Throwaway, round 3: the picture. A cloud of points that only a ping makes visible; the ring starts at the head.
const LOOK={decay:.8,zoom:1,trail:.25,bloom:.6,bg0:[.001,.002,.008],bg1:[.001,.001,.008],amb:[0,0,0],fog:[0,0,0]};
const PINGC=[[.55,1,1],[1,.16,.08],[.15,1,.3],[.25,.55,1]],FOC=520,GYY=RULES.GY,IRON=[.75,.85,1],LIGHT=[.6,1,1];
let CL=null,GARG=null,BRC=null,FLOW=[];
function cloud(w){const pts=[],r=(a,b)=>a+random()*(b-a),j=q=>r(-q,q),add=(x,y,z,k)=>pts.push(x,y,z,k);
 for(const q of w.ground){const a=max(q.x0,-100),b=min(q.x1,5000),wall=q.y0<300;for(let x=a;x<=b;x+=6)add(x,q.y0,0,0);
  for(const e of[q.x0,q.x1])for(let y=q.y0;y<570;y+=4.5)add(e,y,0,0);
  for(let y=q.y0+20,n=0;y<560;y+=22,n++)for(let x=a+(n%2)*26;x<b;x+=52){for(let i=0;i<4;i++)if(x+i*13<b)add(x+i*13+j(1),y,0,3);add(x,y-10,0,3)}
  if(!wall)for(let i=0;i<(b-a)*.55;i++)add(r(a,b),q.y0+j(1.2),20+random()**.8*300,1)}
 for(let y=-60,n=0;y<430;y+=26,n++)for(let x=-100+(n%2)*32;x<5000;x+=64){if(random()<.25)continue;for(let i=0;i<5;i++)add(x+i*12.8+j(1),y,330,2);add(x,y-13,330,2)}
 for(let x=90;x<4950;x+=230){for(let i=0;i<=40;i++){const t=i/40*PI;add(x+cos(t)*64,190-sin(t)*58,322,5)}for(let y=190;y<330;y+=6){add(x-64,y,322,5);add(x+64,y,322,5)}for(let i=0;i<22;i++)add(x-64+i*6,330,322,5);
  const sk=(cx,cy,s)=>{for(let i=0;i<22;i++){const t=i/22*TAU;add(x+cx+cos(t)*s,cy+sin(t)*s*.95,318,4)}for(const e of[-.38,.38])for(let i=0;i<7;i++){const t=i/7*TAU;add(x+cx+e*s+cos(t)*s*.22,cy+sin(t)*s*.24,318,4)}for(let i=0;i<5;i++)add(x+cx+(i-2)*s*.24,cy+s*1.2,318,4)};
  for(const c of[-38,0,38])sk(c,306,15);for(const c of[-19,19])sk(c,272,15);sk(0,238,15)}
 for(let x=-100;x<5000;x+=5)for(const o of[0,16])add(x,96+o+sin(x*.004)*6,250,6);for(let x=0;x<5000;x+=180)for(let i=0;i<14;i++)add(x+j(2),88+i*2.4,248,6);
 for(let x=-20;x<5000;x+=300)for(const z of[0,160]){for(let i=0;i<=46;i++){const t=i/46;add(x+t*300,-10-105*sin(t*PI)**.7,z,2);add(x+t*300,-20-108*sin(t*PI)**.7,z,2)}if(z)for(let y=-10;y<GYY;y+=8)for(let a=0;a<4;a++)add(x+(a-1.5)*9+j(1),y+j(2),z,2)}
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
function drawWorld(w,set,I){const h=w.h,s=w.s,ox=cam.x+640,dur=w.P.dur,pull=w.suck;
 for(const r of w.rings)r.k=r.c?PINGC[r.c]:null;const VR=w.rings.map(r=>({r,R:r.R,k:r.sk>0?1-r.sk:1}));
 const glow=(x,y,z,mc=0)=>{let b=0,f=0,k=null;for(const{r,R,k:sk}of VR){if(mc&&w.v===4&&r.c!==mc)continue;const d=hypot(x-r.x,y-r.y,z*.5);if(d>R)continue;const a=r.t-d/RULES.SPD;if(a<0||a>dur)continue;let v=(.42+.58*exp(-a*1.6))*(1-ss(dur-.9,dur,a))*(1-ss(R*.8,R,d)*.7)*(r.mini?.7:1);if(sk<1){const q=d/(R*sk+1);if(q>1)continue;if(q>.93)f=1}if(v>b)b=v;if(a<.07)f=1;if(r.k&&a<.8)k=r.k}return[b,f,k]};
 if(w.rings.length)for(let i=0;i<CL.length;i+=4){const x=CL[i],z=CL[i+2],q=FOC/(FOC+z),sx=ox+(x-ox)*q;if(sx<cam.x-10||sx>cam.x+VW+10)continue;const y=CL[i+1];if(y>cam.y+VH+140)continue;const [b,f,kc]=glow(x,y,z);if(b<.03)continue;const k=CL[i+3];
  dot(sx,230+(y-230)*q,(k===0?1.35:k===7?1.5:.95)*(.65+q*.5)*(f?1.6:1),f?[.8,1,1]:kc||(k===0?[.5,1,1]:k===4?C(44):k===5?C(265):k===6?C(20):k===7?IRON:C(184+z*.13)),b*(k===0?1.5:k===7?1.6:k===4?1:k===3?.55:.62)*(f?1.7:1),5)}
 shaft(4640,GYY,[.5,.6,.9],.16);w.cps.forEach((c,i)=>{if(i)shaft(c,floorAt(w,c),w.cp>=i?[.3,.9,.7]:[.5,.55,.8],w.cp>=i?.16:.09)});
 shaft(80,GYY,GOLD,.4);for(const x of[66,94])line(x,GYY,x,-270,1.6,GOLD,1.1,9);for(let y=GYY-16;y>-270;y-=20)line(66,y,94,y,1.4,GOLD,1,8);
 // rings for the chain glint a little even in the dark; the loaded one is red and holds the bridge
 for(const o of w.hooks){const L=RULES.loaded(w,o);if(o.loaded&&!L)continue;const tw=.28+.14*sin(T*2.4+o.x);circ(o.x,o.y+17,16,1.3,L?[1,.35,.2]:IRON,tw,16);dot(o.x,o.y,2.6,L?RED:IRON,tw+.35,9);
  if(L){const b=w.bridge;for(const x of[b.x0+30,b.x1-30])for(let i=0;i<9;i++){const u=i/9,px=lerp(o.x,x,u),py=lerp(o.y,b.y0,u);const[g]=glow(px,py,0);if(g>.03||s.force)dot(px,py,1.3,[1,.5,.3],max(g,s.force?.6:0),6)}}}
 {const b=w.bridge,sh=b.st==='fall'&&b.t<.15||s.force&&s.force.t>=0?rnd(-2,2):0;for(const[x,y]of BRC){const[g,f]=glow(x,b.y0+y,0),v=max(g,b.st==='fall'?.9:s.force&&s.force.t>=0?.35:0);if(v>.03)dot(x+sh,b.y0+y+sh*.5,1.5,f?[.8,1,1]:[1,.66,.34],v*1.3,6)}}
 for(const q of w.sparks)if(q.on){const y=q.y+sin(T*3+q.x)*4,n=q.n>3?1.7:1;circ(q.x,y,(9+sin(T*4+q.x)*1.5)*n,1,GOLD,.8,12);dot(q.x,y,3.4*n,[1,.95,.7],1.7,13)}
 for(const l of w.lamps){const c=PINGC[l.c],f=l.f;pl([[l.x,-280],[l.x,l.y-26]],1,c,.3,7);pl([[l.x-15,l.y-22],[l.x+15,l.y-22],[l.x+19,l.y+18],[l.x-19,l.y+18]],1.4,c,.35+.6*f,9,true);if(f>.05){dot(l.x,l.y,4+f*5+sin(T*9+l.x),c,1.6*f,15);for(let i=0;i<3;i++)circ(l.x,l.y,f*(10+i*4+sin(T*5+i)*2),.8,c,.4*f,14)}}
 for(const m of w.mon){const bob=m.lure>0?abs(sin(T*12))*4:0,fl=m.lit>=0&&!m.solid?(random()<.55?.35:.9):1,dr=m.drain/RULES.SUCK.kill,sq=1-dr*.45,jx=dr>0?rnd(-3,3)*dr:0;if(m.lit>=0||dr>0)for(const q of GARG){if(dr>0&&hsh(q[0],q[1])<dr*.8)continue;const px=m.x+q[0]*sq+jx,py=m.y+q[1]*sq,[b,f]=glow(px,py,0,m.c);if(b>.03||dr>0)dot(px,py-bob,m.solid?1.5:1.1,m.ice?[.7,.9,1]:f?[1,.8,.8]:m.c&&hsh(q[1],q[0])<.6?PINGC[m.c]:m.solid?C(352):C(300),max(b,dr*.8)*fl*(m.solid?1.7:.9),6)}
  if(dr>0&&random()<.9){const q=GARG[floor(random()*GARG.length)];flow(m.x+q[0],m.y+q[1],m.c?PINGC[m.c]:C(352),2,4)}
  if(m.ice){const q=.5+.5*min(1,m.ice);pl([[m.x-40,m.y],[m.x-46,m.y-50],[m.x-18,m.y-84],[m.x+22,m.y-82],[m.x+46,m.y-44],[m.x+38,m.y]],1.2,PINGC[3],q*(m.ice<1&&floor(T*9)%2?.4:1),8,true)}
  if(w.v===4&&m.c&&m.lit<0&&sin(T*1.3+m.id*2)>-.4)for(const e of[-6,6])dot(m.x+e+m.dir*3,m.y-56,1.9,PINGC[m.c],.8,8)
  if(m.solid||!w.P.harmless&&m.lure>0){const o=m.dir*3;dot(m.x-6+o,m.y-56-bob,2.6,RED,2.2,11);dot(m.x+6+o,m.y-56-bob,2.6,RED,2.2,11)}}
 for(const l of w.las){const p=place(l.k,l.x,l.k==='raven'?l.y+46:l.y,l.k==='raven'?92:112,l.c?PINGC[l.c]:[1,.45,.08],l.f);galvo('l'+l.id,p,{rate:4,from:[l.x+120,-40],beam:.45})}
 for(const q of w.ghost){const c=PINGC[q.c],on=q.a>=0,i=on?(w.P.dur-q.a<.9&&floor(T*10)%2?.4:1.3):.13;for(let x=q.x0;x<q.x1-4;x+=14){line(x,q.y0,x+(on?14:5),q.y0,on?2:1,c,i,8);if(on)line(x+7,q.y0+12,x+14,q.y0+12,1,c,i*.5,7)}if(on)for(const x of[q.x0,q.x1])line(x,q.y0,x,q.y0+12,1.4,c,i,8)}
 drawColours(w);
 for(const{r,k}of VR){const c=r.k||C(185);if(r.sk>0){for(let i=0;i<3;i++){const q=r.R*(k**1.4)*(1-i*.09);circ(r.x,r.y,q,1.8-i*.5,c,(1-i*.3)*1.1,72)}if(random()<.95)for(let i=0;i<4;i++){const a=random()*TAU,q=r.R*k;flow(r.x+cos(a)*q,clamp(r.y+sin(a)*q,-20,540),c,1,6)}continue}
  const q=r.t*RULES.SPD,m=r.mini?.5:1;if(q<r.R){const i=(1-.6*q/r.R)*m;circ(r.x,r.y,q,1.5,c,i,72);circ(r.x,r.y,q*.97,.7,c,.35*i,72)}else{const a=q/r.R-1;if(a<.5)circ(r.x,r.y,r.R,1,c,.4*(1-a*2)*m,72)}}
 // the next ping: a dashed circle around the head, and the way the next throw takes
 const col=w.col&&w.v!==3?PINGC[w.col]:C(185);
 if(set.preview&&!w.off){const R=RULES.reachOf(w),n=max(24,floor(R/9)),ok=w.en>=RULES.costOf(w)-1e-6||w.v===2;for(let i=0;i<n;i+=2){const a=i/n*TAU,b=(i+1)/n*TAU;line(s.x+cos(a)*R,s.y+sin(a)*R,s.x+cos(b)*R,s.y+sin(b)*R,.9,ok?col:RED,.2,6)}}
 if(set.aim&&s.st==='home'&&I){const f=RULES.aim(w,I),n=f.pts.length;f.pts.forEach((p,i)=>{if(i%2===0&&i<26)dot(p[0],p[1],1.5,f.foe?RED:f.ring?GOLD:BONE,.7*(1-i/30),6)});if(f.ring)circ(f.ring.x,f.ring.y+17,23,1.3,GOLD,.9,20);else if(f.foe&&n)circ(f.pts[n-1][0],f.pts[n-1][1],20,1.3,RED,.8,18)}
 if(pull>.05){const[mx,my]=mouth();for(let i=0;i<4;i++){const q=(1-((T*1.7+i/4)%1))*RULES.SUCK.reach;circ(mx,my,q,1,col,.32*pull*(1-q/RULES.SUCK.reach)+.05,48)}}
 // he, his chain, his head
 const e=w.en/RULES.MAX,blink=w.inv>0&&floor(T*14)%2,bc=w.col?PINGC[w.col].map((v,i)=>lerp(v,BONE[i],.3)):BONE,F=klapper(h,{head:s.st==='home',cape:!!w.arm,c:bc});
 galvo('h',F,{rate:6,i:(blink?.35:1)*(.6+.55*e)});dot(h.x,h.y-62,3+e*5,C(185),.35+e*1.1,14);
 if(s.st!=='home'){galvo('sk',skull([s.x,s.y,s.st==='bite'?-.5*h.dir:s.a],15.5*KS,s.st==='bite'?h.dir:sign(s.vx)||1,bc),{rate:9,i:1.1});
  if(s.st==='fly')line(s.x,s.y,s.x-s.vx*.05,s.y-s.vy*.05,2.2,GOLD,.5,9);
  if(s.st==='bite'){const nx=h.x,ny=h.y-NECKY,d=hypot(nx-s.x,ny-s.y),n=max(3,round(d/15)),sl=s.force?0:max(0,s.len-d)*.5,tx=s.force&&s.force.t>=0?rnd(-2,2):0;let px=s.x,py=s.y;for(let i=1;i<=n;i++){const u=i/n,x=lerp(s.x,nx,u)+tx*sin(u*PI),y=lerp(s.y,ny,u)+sin(u*PI)*sl;if(s.force){if(i%2)line(px,py,x,y,1.4,LIGHT,s.force.t>=0?1.3:.35,8)}else{const a=atan2(y-py,x-px),cx=(x+px)/2,cy=(y+py)/2,l=hypot(x-px,y-py)*.5+1.5,wd=i%2?3.6:1;const A=[cos(a)*l,sin(a)*l],B=[-sin(a)*wd,cos(a)*wd];pl([[cx-A[0],cy-A[1]],[cx+B[0],cy+B[1]],[cx+A[0],cy+A[1]],[cx-B[0],cy-B[1]]],1.1,IRON,1,7,true)}px=x;py=y}
   if(s.force&&s.force.t>=0){const k=s.force.t/RULES.FORCE.wind;circ(s.x,s.y+6,40-26*k,1.6,LIGHT,.5+k,24);flow(s.x+rnd(-40,40),s.y+rnd(-30,50),LIGHT,1,8)}}}

 // his stock circles around the head; the chosen colour burns
 {const[mx,my]=mouth(),all=[];for(let c=1;c<4;c++)for(let i=0;i<w.tank[c];i++)all.push(c);all.forEach((c,i)=>{const a=T*1.9+i/all.length*TAU,on=c===w.col,x=mx+cos(a)*33,y=my+sin(a)*33*.8;dot(x,y,on?3.6:2.2,PINGC[c],on?1.7:.8,on?12:8);if(on)line(x,y,mx+cos(a-.35)*33,my+sin(a-.35)*26,1.3,PINGC[c],.7,7)});if(w.col)circ(mx,my,23,1.2,PINGC[w.col],.5+.2*sin(T*6),22);if(s.st==='fly'&&s.col)for(let i=0;i<3;i++)PA.push({x:s.x+rnd(-9,9),y:s.y+rnd(-9,9),vx:-s.vx*.12+rnd(-30,30),vy:rnd(-60,40),l:.8,d:1.8,c:PINGC[s.col],g:0})}
 if(w.off)for(let i=0;i<3;i++)line(h.x-16+i*16,h.y-132,h.x-10+i*16,h.y-132,1.3,MOON,1,8);
 drawFlow();hud(w)}
function drawColours(w){const n=w.vine,a=w.axe;
 w.thorns.forEach((t,ti)=>{if(t.burnt<1){const S=[];for(let j=0;j<7;j++){const p=[];for(let i=0;i<=12;i++){const v=i/12;p.push([t.x+sin(v*7+j*2.1+T*.4)*20+(j-3)*4,GYY-v*(160+hsh(j,1)*40)])}S.push({p,c:[1,.3,.2],i:(1-t.burnt)*.8});for(let i=2;i<12;i+=2){const b=p[i];S.push({p:[[b[0]-7,b[1]-7],b,[b[0]+8,b[1]-5]],c:[1,.3,.2],i:(1-t.burnt)*.7})}}galvo('thorn'+ti,S,{rate:.7});if(t.hot&&random()<.8)PA.push({x:t.x+rnd(-26,26),y:GYY-rnd(0,180),vx:rnd(-50,50),vy:rnd(-150,-40),l:1,d:1,c:GOLD,g:-80})}});
 for(const x of[n.a,n.b])for(let i=0;i<3;i++){const s=x===n.a?1:-1;pl([[x,GYY],[x+s*(8+i*7),GYY+10-i*12+sin(T*2+i)*3],[x+s*(18+i*8),GYY+4-i*16+sin(T*2+i)*4]],1.2,PINGC[2],.9,8)}
 if(n.g>0)for(let j=0;j<4;j++){const p=[],c=n.t>0&&n.t<2&&floor(T*9)%2?[.5,.6,.2]:PINGC[2],m=floor(34*n.g);for(let i=0;i<=m;i++){const v=i/34;p.push([n.b+8-v*(n.b-n.a+16),GYY+4+sin(v*PI)*8+sin(v*19+j*1.7+T)*6*(j?1:.15)])}pl(p,j?1.1:2,c,j?.8:1.4,9)}
 const E=(r,s)=>[a.x+sin(a.a)*r+cos(a.a)*s,-10+cos(a.a)*r-sin(a.a)*s],c=a.frz>0?a.frz<1.5&&floor(T*9)%2?[1,.75,.5]:PINGC[3]:[1,.6,.3];pl([[a.x,-10],E(350,0)],1.5,c,.9);const B=[E(330,-8),E(352,-52),E(400,-66),E(432,-34),E(440,0),E(432,34),E(400,66),E(352,52),E(330,8)];galvo('axe',[{p:[...B,B[0]],c}],{rate:4})}
function hud(w){const x0=cam.x+34,y=cam.y+34,use=w.off?0:RULES.costOf(w);
 for(let i=0;i<RULES.MAX;i++){const f=clamp(w.en-i,0,1),x=x0+i*24,hot=w.en-i<=use&&w.en>i,c=hot?[1,1,1]:w.en<3?RED:C(185);pl([[x,y-11],[x+17,y-11],[x+17,y+11],[x,y+11]],1,C(200),.35,6,true);if(f>.05)for(let k=0;k<3;k++)line(x+3,y-6+k*6,x+3+11*f,y-6+k*6,2.1,c,1.1,6)}
 const cap=RULES.CAP[w.v],wd=cap*17+13;for(let c=1;c<4;c++){const x=x0+322+(c-1)*(wd+14),on=c===w.col,k=PINGC[c];pl([[x,y-13],[x+wd,y-13],[x+wd,y+13],[x,y+13]],on?2:1,k,on?1.3:.35,on?9:6,true);for(let i=0;i<cap;i++){const q=x+15+i*17;if(i<w.tank[c]){circ(q,y,5,1,k,1,12);dot(q,y,3.2,k,on?1.7:1,9)}else dot(q,y,1,k,.35,6)}if(on)pl([[x+wd/2-6,y+25],[x+wd/2,y+18],[x+wd/2+6,y+25]],1.5,k,1.2,8)}
 const s=w.arm?1:.18;pl([[cam.x+VW-58,y-14],[cam.x+VW-34,y-14],[cam.x+VW-34,y+2],[cam.x+VW-46,y+15],[cam.x+VW-58,y+2]],1.4,BLOOD,s,8,true)}
