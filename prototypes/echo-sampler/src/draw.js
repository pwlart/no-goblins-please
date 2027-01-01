'use strict';
// The picture of the dark channel. A cloud of points that only a ping makes visible.
const LOOK={decay:.8,zoom:1,trail:.25,bloom:.6,bg0:[.001,.002,.008],bg1:[.001,.001,.008],amb:[0,0,0],fog:[0,0,0]};
const PINGC=[[.55,1,1],[1,.16,.08],[.15,1,.3],[.25,.55,1]],FOC=520,GYY=RULES.GY;
let CL=null,GARG=null;
function cloud(w){const pts=[],r=(a,b)=>a+random()*(b-a),j=q=>r(-q,q),add=(x,y,z,k)=>pts.push(x,y,z,k);
 const at=x=>w.plats.find(q=>!q.stone&&x>=q.x0&&x<=q.x1);
 for(const q of w.plats){const a=max(q.x0,-100),b=min(q.x1,3900);for(let x=a;x<=b;x+=6)add(x,q.y,0,0);
  if(q.stone){for(let y=q.y;y<570;y+=7){add(q.x0+4+j(1),y,0,3);add(q.x1-4+j(1),y,0,3)}continue}
  for(const e of[q.x0,q.x1])for(let y=q.y;y<570;y+=4.5)add(e,y,0,0);
  for(let y=q.y+20,n=0;y<560;y+=22,n++)for(let x=a+(n%2)*26;x<b;x+=52){for(let i=0;i<4;i++)add(x+i*13+j(1),y,0,3);add(x,y-10,0,3)}
  for(let i=0;i<(b-a)*.55;i++)add(r(a,b),q.y+j(1.2),20+random()**.8*300,1)}
 // back wall: bricks, niches with skulls, a pipe, a low vault
 for(let y=-60,n=0;y<430;y+=26,n++)for(let x=-100+(n%2)*32;x<3900;x+=64){if(random()<.25)continue;for(let i=0;i<5;i++)add(x+i*12.8+j(1),y,330,2);add(x,y-13,330,2)}
 for(let x=90;x<3850;x+=230){for(let i=0;i<=40;i++){const t=i/40*PI;add(x+cos(t)*64,190-sin(t)*58,322,5)}for(let y=190;y<330;y+=6){add(x-64,y,322,5);add(x+64,y,322,5)}for(let i=0;i<22;i++)add(x-64+i*6,330,322,5);
  const sk=(cx,cy,s)=>{for(let i=0;i<22;i++){const t=i/22*TAU;add(x+cx+cos(t)*s,cy+sin(t)*s*.95,318,4)}for(const e of[-.38,.38])for(let i=0;i<7;i++){const t=i/7*TAU;add(x+cx+e*s+cos(t)*s*.22,cy+sin(t)*s*.24,318,4)}for(let i=0;i<5;i++)add(x+cx+(i-2)*s*.24,cy+s*1.2,318,4)};
  for(const c of[-38,0,38])sk(c,306,15);for(const c of[-19,19])sk(c,272,15);sk(0,238,15)}
 for(let x=-100;x<3900;x+=5)for(const o of[0,16])add(x,96+o+sin(x*.004)*6,250,6);for(let x=0;x<3900;x+=180)for(let i=0;i<14;i++)add(x+j(2),88+i*2.4,248,6);
 for(let x=-20;x<3900;x+=300)for(const z of[0,160]){for(let i=0;i<=46;i++){const t=i/46;add(x+t*300,-10-105*sin(t*PI)**.7,z,2);add(x+t*300,-20-108*sin(t*PI)**.7,z,2)}if(z)for(let y=-10;y<GYY;y+=8)for(let a=0;a<4;a++)add(x+(a-1.5)*9+j(1),y+j(2),z,2)}
 CL=new Float32Array(pts)}
if(!GARG){GARG=[];const G=[[-26,0],[-24,-22],[-34,-48],[-52,-66],[-28,-62],[-14,-50],[-12,-60],[-18,-74],[-6,-66],[6,-66],[18,-74],[12,-60],[14,-50],[28,-62],[52,-66],[34,-48],[24,-22],[26,0]];for(let i=1;i<G.length;i++)for(let t=0;t<1;t+=.12)GARG.push([lerp(G[i-1][0],G[i][0],t)+rnd(-1,1),lerp(G[i-1][1],G[i][1],t)+rnd(-1,1)]);for(let i=0;i<40;i++)GARG.push([rnd(-18,18),-rnd(4,46)])}
function shaft(x,y,c,i){cone(x,-40,PI/2,y+60,16,64,c,i,.1);for(let k=0;k<7;k++)line(x-24+k*8,y+1,x-20+k*8,y+1,1.4,c,.9,7)}
function drawWorld(w,set){const h=w.h,ox=cam.x+640,dur=w.P.dur;
 for(const r of w.rings)r.k=r.c?PINGC[r.c]:null;
 const glow=(x,y,z)=>{let b=0,f=0,k=null;for(const r of w.rings){const d=hypot(x-r.x,y-r.y,z*.5);if(d>r.R)continue;const a=r.t-d/RULES.SPD;if(a<0||a>dur)continue;const v=(.42+.58*exp(-a*1.6))*(1-ss(dur-.9,dur,a))*(1-ss(r.R*.8,r.R,d)*.7);if(v>b)b=v;if(a<.07)f=1;if(r.k&&a<.8)k=r.k}return[b,f,k]};
 if(w.rings.length)for(let i=0;i<CL.length;i+=4){const x=CL[i],z=CL[i+2],s=FOC/(FOC+z),sx=ox+(x-ox)*s;if(sx<cam.x-10||sx>cam.x+VW+10)continue;const y=CL[i+1],[b,f,kc]=glow(x,y,z);if(b<.03)continue;const k=CL[i+3];
  dot(sx,230+(y-230)*s,(k===0?1.35:.95)*(.65+s*.5)*(f?1.6:1),f?[.8,1,1]:kc||(k===0?[.5,1,1]:k===4?C(44):k===5?C(265):k===6?C(20):C(184+z*.13)),b*(k===0?1.5:k===4?1:k===3?.55:.62)*(f?1.7:1),5)}
 // places that stay bright
 shaft(3560,GYY,[.5,.6,.9],.16);w.cps.forEach((c,i)=>{if(i)shaft(c,GYY,w.cp>=i?[.3,.9,.7]:[.5,.55,.8],w.cp>=i?.16:.09)});
 shaft(80,GYY,GOLD,.4);for(const x of[66,94])line(x,GYY,x,-30,1.6,GOLD,1.1,9);for(let y=GYY-16;y>-30;y-=20)line(66,y,94,y,1.4,GOLD,1,8);
 for(const s of w.sparks)if(s.on){const y=s.y+sin(T*3+s.x)*4;circ(s.x,y,9+sin(T*4+s.x)*1.5,1,GOLD,.8,12);dot(s.x,y,3.4,[1,.95,.7],1.7,13)}
 // dark monsters
 for(const m of w.mon){const bob=m.lure>0?abs(sin(T*12))*4:0,fl=m.lit>=0&&!m.solid?(random()<.55?.35:.9):1;if(m.lit>=0)for(const q of GARG){const[b,f]=glow(m.x+q[0],m.y+q[1],0);if(b>.03)dot(m.x+q[0],m.y+q[1]-bob,m.solid?1.5:1.1,f?[1,.8,.8]:m.solid?C(352):C(300),b*fl*(m.solid?1.7:.9),6)}
  if(m.solid||!w.P.harmless&&m.lure>0){const o=m.dir*3;dot(m.x-6+o,m.y-56-bob,2.6,RED,2.2,11);dot(m.x+6+o,m.y-56-bob,2.6,RED,2.2,11)}}
 // laser monsters
 for(const l of w.las){const p=place(l.k,l.x,l.k==='raven'?l.y+46:l.y,l.k==='raven'?92:112,[1,.45,.08],l.f);galvo('l'+l.id,p,{rate:4,from:[l.x+120,-40],beam:.45})}
 if(w.v===5)drawColours(w,glow);
 // rings and the reach of the next one
 for(const r of w.rings){const q=r.t*RULES.SPD,c=r.k||C(185);if(q<r.R){const i=1-.6*q/r.R;circ(r.x,r.y,q,1.5,c,i,72);circ(r.x,r.y,q*.97,.7,c,.35*i,72)}else{const a=q/r.R-1;if(a<.5)circ(r.x,r.y,r.R,1,c,.4*(1-a*2),72)}}
 if(set.preview){const R=RULES.preview(w),hold=w.v===1&&w.chg>=0,cx=w.v===4?h.x+h.dir*390:h.x,cy=w.v===4?h.y-60:h.y-50;if(R&&!(w.v===3&&w.quiet)){const n=max(24,floor(R/9)),c=w.v===5?PINGC[w.col]:C(185);for(let i=0;i<n;i+=2){const a=i/n*TAU,b=(i+1)/n*TAU;line(cx+cos(a)*R,cy+sin(a)*R,cx+cos(b)*R,cy+sin(b)*R,.9,c,hold?.85:.2,6)}}}
 const e=w.en/RULES.MAX,blink=w.inv>0&&floor(T*14)%2,F=klapper(h,{head:!w.sk.st,cape:!!w.arm,c:w.v===5&&w.col?PINGC[w.col].map((v,i)=>lerp(v,BONE[i],.3)):BONE});
 galvo('h',F,{rate:6,i:(blink?.35:1)*(.55+.6*e)});dot(h.x,h.y-48,3+e*5,C(185),.35+e*1.1,14);
 if(w.v===3&&w.quiet)for(let i=0;i<3;i++)line(h.x-16+i*16,h.y-128,h.x-10+i*16,h.y-128,1.3,MOON,1,8);
 if(w.sk.st){const k=w.sk;galvo('sk',skull([k.x,k.y,k.r],15.5*KS,1,BONE),{rate:9});line(k.x,k.y,k.x-k.vx*.05,k.y-k.vy*.05,2.4,GOLD,.6,9)}
 hud(w)}
function drawColours(w,glow){const t=w.thorn,n=w.vine,a=w.axe;
 if(t.burnt<1){const S=[];for(let j=0;j<7;j++){const p=[];for(let i=0;i<=12;i++){const v=i/12;p.push([t.x+sin(v*7+j*2.1+T*.4)*20+(j-3)*4,GYY-v*(150+hsh(j,1)*40)])}S.push({p,c:[1,.3,.2],i:(1-t.burnt)*.8});for(let i=2;i<12;i+=2){const b=p[i];S.push({p:[[b[0]-7,b[1]-7],b,[b[0]+8,b[1]-5]],c:[1,.3,.2],i:(1-t.burnt)*.7})}}galvo('thorn',S,{rate:.7});if(t.hot&&random()<.8)PA.push({x:t.x+rnd(-26,26),y:GYY-rnd(0,180),vx:rnd(-50,50),vy:rnd(-150,-40),l:1,d:1,c:GOLD,g:-80})}
 for(const x of[n.a,n.b])for(let i=0;i<3;i++){const s=x===n.a?1:-1;pl([[x,GYY],[x+s*(8+i*7),GYY+10-i*12+sin(T*2+i)*3],[x+s*(18+i*8),GYY+4-i*16+sin(T*2+i)*4]],1.2,PINGC[2],.9,8)}
 if(n.g>0)for(let j=0;j<4;j++){const p=[],c=n.t>0&&n.t<2&&floor(T*9)%2?[.5,.6,.2]:PINGC[2],m=floor(34*n.g);for(let i=0;i<=m;i++){const v=i/34;p.push([n.b+8-v*(n.b-n.a+16),GYY+4+sin(v*PI)*8+sin(v*19+j*1.7+T)*6*(j?1:.15)])}pl(p,j?1.1:2,c,j?.8:1.4,9)}
 const E=(r,s)=>[a.x+sin(a.a)*r+cos(a.a)*s,-10+cos(a.a)*r-sin(a.a)*s],c=a.frz>0?a.frz<1.5&&floor(T*9)%2?[1,.75,.5]:PINGC[3]:[1,.6,.3];pl([[a.x,-10],E(350,0)],1.5,c,.9);const B=[E(330,-8),E(352,-52),E(400,-66),E(432,-34),E(440,0),E(432,34),E(400,66),E(352,52),E(330,8)];galvo('axe',[{p:[...B,B[0]],c}],{rate:4})}
function hud(w){const x0=cam.x+34,y=34,l=w.v===1&&w.chg>=0?RULES.level(w):-1,use=l>=0?RULES.LEVELS[l][0]*w.P.cost:0;
 for(let i=0;i<RULES.MAX;i++){const f=clamp(w.en-i,0,1),x=x0+i*24,hot=i>=w.en-use&&i<w.en,c=hot?[1,1,1]:w.en<3?RED:C(185);pl([[x,y-11],[x+17,y-11],[x+17,y+11],[x,y+11]],1,C(200),.35,6,true);if(f>.05)for(let k=0;k<3;k++)line(x+3,y-6+k*6,x+3+11*f,y-6+k*6,2.1,c,1.1,6)}
 if(w.v===5)for(let i=0;i<4;i++){const x=x0+330+i*38;circ(x,y,12,1.2,PINGC[i],i===w.col?1.1:.3,18);if(i===w.col)dot(x,y,5,PINGC[i],1.6,10)}
 const s=w.arm?1:.18;pl([[cam.x+VW-58,y-14],[cam.x+VW-34,y-14],[cam.x+VW-34,y+2],[cam.x+VW-46,y+15],[cam.x+VW-58,y+2]],1.4,BLOOD,s,8,true)}
