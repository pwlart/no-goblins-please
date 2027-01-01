'use strict';
// ───────────────────────── 7 · BELL ECHO
SCENES.push((()=>{const LW=3000,GY=440;let pts,h,rings,mon,tm,gaps,see,seen;
function add(x,y,z,k=0){pts.push(x,y,z,k)}
function build(){pts=[];gaps=[[620,760],[1350,1510],[2150,2300]];const gap=x=>gaps.some(g=>x>g[0]&&x<g[1]);const j=q=>rnd(-q,q);
 for(let x=0;x<LW;x+=7)if(!gap(x)){add(x,GY,0);add(x+3,GY,0);if(random()<.5)add(x,GY+rnd(4,100),0,3)}for(const g of gaps)for(const x of g)for(let y=GY;y<560;y+=5)add(x,y,0);
 for(let i=0;i<2400;i++){const x=rnd(0,LW),z=30+random()**.8*560;if(!gap(x)||z>150)add(x,GY+j(1.5),z,1)}
 for(let x=60;x<LW;x+=250)for(const z of[170,470]){for(let y=-90;y<GY;y+=z<200?7:10)for(let a=0;a<6;a++){const q=a/6*PI+PI+j(.12),R=22+(y>GY-34?12:0)+(y<-70?10:0);add(x+cos(q)*R,y+j(3),z+sin(q)*R*.8,2)}
  for(let i=0;i<=46;i++){const t=i/46,u=t<.5?t*2:2-t*2;const yy=-90-165*sin(u*PI/2)**.75;add(x+t*250,yy,z,2);add(x+t*250,yy-11,z,2)}
  if(z<200)for(let i=0;i<34;i++){const t=i/34;add(x+t*250,-90-175*sin(t*PI)**.8,z+t*300,2);add(x+250-t*250,-90-175*sin(t*PI)**.8,z+t*300,2)}}
 for(let k=0;k<6;k++){const x=185+k*500,y=70,z=640;for(let r of[30,78,128])for(let i=0;i<r*1.1;i++){const a=i/(r*1.1)*TAU;add(x+cos(a)*r,y+sin(a)*r,z,4)}for(let i=0;i<12;i++){const a=i/12*TAU;for(let r=30;r<128;r+=6)add(x+cos(a)*r,y+sin(a)*r,z,4);for(let b=0;b<12;b++){const q=b/12*TAU;add(x+cos(a)*103+cos(q)*18,y+sin(a)*103+sin(q)*18,z,4)}}}
 mon=[[980],[1800],[2620]].map(([x])=>({x,x0:x,aw:0,tx:x,p:[]}));const G=[[-26,0],[-24,-22],[-34,-48],[-52,-66],[-28,-62],[-14,-50],[-12,-60],[-18,-74],[-6,-66],[6,-66],[18,-74],[12,-60],[14,-50],[28,-62],[52,-66],[34,-48],[24,-22],[26,0]];for(const m of mon){for(let i=1;i<G.length;i++)for(let t=0;t<1;t+=.12)m.p.push([lerp(G[i-1][0],G[i][0],t)+j(1),lerp(G[i-1][1],G[i][1],t)+j(1)]);for(let i=0;i<40;i++)m.p.push([j(18),-rnd(4,46)])}pts=new Float32Array(pts)}
function ring(){rings.unshift({x:h.x,y:h.y-34,r:0});rings.length=min(rings.length,4);bell(deg(rings.length+floor(T)%5-2),.35);for(const m of mon){const d=wrap(m.x-h.x);if(abs(d)<560){m.aw=2.6;m.tx=h.x}}}
const wrap=d=>((d+LW/2)%LW+LW)%LW-LW/2;
function reset(){build();h=hero();h.x=120;h.y=GY;rings=[];tm=.3;see=0;cam.x=-300;h.safe=120}
return{look:{decay:.8,zoom:1,trail:.25,bloom:.6,bg0:[.001,.002,.008],bg1:[.001,.001,.008],amb:[0,0,0],fog:[0,0,0]},reset,
step(dt){tm-=dt;let mv=1,jp=false;if(auto()){if(tm<0){ring();tm=2.1}for(const g of gaps){const d=wrap(g[0]-h.x);if(d>0&&d<22)jp=true}for(const m of mon){const d=wrap(m.x-h.x);if(d>0&&d<72)jp=true}}else{mv=(K.ArrowRight?1:0)-(K.ArrowLeft?1:0);jp=press.Space;if((press.KeyX||M.hit)&&tm<0){ring();tm=.5}}
 if(mv)h.dir=mv;h.still=!mv;h.vx=lerp(h.vx,mv*(h.air?215:165),.15);h.x+=h.vx*dt;h.ph+=dt*13*abs(mv);if(h.x>LW){STAT.win++;h.x-=LW;cam.x-=LW;h.scarf&&h.scarf.forEach(s=>{s[0]-=LW;s[2]-=LW});rings.forEach(r=>r.x-=LW)}if(h.x<0)h.x=0;
 const over=gaps.some(g=>h.x>g[0]+3&&h.x<g[1]-3);if(jp&&!h.air){h.vy=-440;h.air=true;note(deg(3),.2,'sine',.3)}if(!h.air&&over)h.air=true;if(h.air){h.vy+=1050*dt;h.y+=h.vy*dt;if(h.y>=GY&&!over&&h.y<GY+24&&h.vy>0){h.y=GY;h.air=false;h.vy=0;burst(h.x,GY,C(190),7,90)}}else if(!over)h.safe=h.x;
 const die=()=>{STAT.fall++;burst(h.x,h.y-30,TEAL,50);h.x=max(20,h.safe-190);h.y=GY-10;h.vy=0;h.air=true;h.scarf=null;note(80,.6,'sawtooth',.25)};if(h.y>640)die();
 for(const r of rings)r.r+=560*dt;for(const m of mon){m.aw=max(0,m.aw-dt);if(m.aw>0&&m.aw<2.2){const d=wrap(m.tx-m.x);if(abs(d)>5)m.x+=sign(d)*52*dt}else if(!m.aw)m.x+=clamp(wrap(m.x0-m.x),-1,1)*30*dt;if(abs(wrap(m.x-h.x))<24&&h.y>GY-52)die()}
 stepHero(h,dt,.95);cam.x=lerp(cam.x,h.x-470,.07)},
draw(){const ox=cam.x+640,F=520,lit=(x,y,z)=>{let b=0,fr=0;for(const r of rings){const a=(r.r-hypot(x-r.x,y-r.y,z))/560;if(a>0&&a<3.2){b=max(b,exp(-a*1.05));if(a<.07)fr=1}}return[b,fr]};
 for(let i=0;i<pts.length;i+=4){const x=h.x+wrap(pts[i]-h.x),z=pts[i+2],s=F/(F+z),sx=ox+(x-ox)*s;if(sx<cam.x-10||sx>cam.x+VW+10)continue;const y=pts[i+1],[b,f]=lit(x,y,z);if(b<.035)continue;const k=pts[i+3];dot(sx,250+(y-250)*s,(k===0?1.15:.95)*(.65+s*.5)*(f?1.6:1),f?[.8,1,1]:k===4?C(40+(pts[i]%97)*3.4):C(182+z*.17+(k===1?-20:0)),b*(k===3?.5:1.15)*(f?1.8:1),5)}
 for(const m of mon){const x=h.x+wrap(m.x-h.x),bob=m.aw>0&&m.aw<2.2?abs(sin(T*12))*4:0;for(const q of m.p){const[b,f]=lit(x+q[0],GY+q[1],0);if(b>.03)dot(x+q[0],GY+q[1]-bob,1.2,f?[1,.8,.8]:C(350),b*1.35,6)}if(m.aw>0){const o=wrap(m.tx-m.x)>0?3:-3;dot(x-6+o,GY-56-bob,2.4,RED,2,10);dot(x+6+o,GY-56-bob,2.4,RED,2,10)}}
 for(const r of rings)if(r.r<900){circ(r.x,r.y,r.r,1.3,C(185),.7*(1-r.r/900),64);circ(r.x,r.y,r.r*.97,.7,C(220),.3*(1-r.r/900),64)}
 for(let i=0;i<5;i++){const a=T*1.7+i*TAU/5;line(h.x,h.y-34,h.x+cos(a)*70,h.y-34+sin(a)*70,.5,C(185),.18,6)}courier(h,{s:.95})}}})());
// ───────────────────────── 8 · PHOTON SWARM
SCENES.push((()=>{const N=3000,GAP=1150,TW=330,TOP=400;let h,q,c,sg,kn,tm,mode,ti,fl,on;
const twr=i=>i*(GAP+TW);
function reset(){h=hero();h.x=190;h.y=TOP;ti=0;c={x:560,y:330,vx:0,vy:0};sg=120;kn=[];tm=1;on=false;q=[];for(let i=0;i<N;i++){const u=rnd(-1,1);q.push({u,w:(random()+random()+random()-1.5)*.9,x:c.x+u*200,y:c.y+rnd(-90,90),vx:0,vy:0,k:rnd(10,26),h:random()})}cam.x=-40}
function thr(x,y){kn.push({x0:h.x,y0:h.y-40,x,y,t:0});note(deg(9),.15,'square',.12)}
function hitK(k){const dx=c.x-k.x,dy=c.y-k.y,d=hypot(dx,dy)||1,f=max(0,1-d/420);c.vx+=dx/d*300*f;c.vy+=dy/d*190*f;sg=lerp(sg,44,.4+.6*f);burst(k.x,k.y,[.7,1,1],30,260,0);note(deg(floor(rnd(2,9))),.7)}
return{look:{decay:.9,zoom:1.001,trail:.34,bloom:.5,bg0:[.002,.008,.03],bg1:[.008,.002,.03],amb:[.26,.3,.44],fogc:[.25,.38,.6],fogl:.7,wall:.5,bump:.5,fog:[.08,1,1.5]},reset,
step(dt){tm-=dt;for(const k of kn){k.t+=dt/.2;if(k.t>=1&&!k.d){k.d=1;hitK(k)}}kn=kn.filter(k=>k.t<4);
 const L=twr(ti),R=twr(ti+1),onTower=x=>{const m=((x%(GAP+TW))+(GAP+TW))%(GAP+TW);return m<TW};sg=lerp(sg,125,dt*.42);const dens=sg<88;
 const dx=clamp((on?R-40:L+TW+110)-c.x,-1,1),surf=c.y-sg*.34+abs((h.x-c.x)/(sg*2.4))**2*sg*.5;
 if(!on)c.vx+=((L+TW+130-c.x)*1.4-c.vx*1.6)*dt;else c.vx*=1-dt*.62;c.vy+=((TOP+10+sin(T*1.4)*16-c.y)*2.2-c.vy*1.7)*dt;c.x+=c.vx*dt;c.y+=c.vy*dt;
 let mv=0,jp=false;if(auto()){if(on){if(tm<0){tm=1.12;thr(c.x-rnd(120,170),c.y+rnd(20,90))}mv=clamp((c.x+10-h.x)/40,-1,1);if(R-h.x<95&&R-h.x>0)jp=true,mv=1}else if(!h.air){mv=1;if(h.x>L+TW-75){mv=0;if(abs(c.vx)<60&&tm<0){if(sg>70){tm=.5;thr(c.x+60,c.y+110)}}if(sg<72){mv=1;if(h.x>L+TW-22)jp=true}}}else mv=1}
 else{mv=(K.ArrowRight?1:0)-(K.ArrowLeft?1:0);jp=press.Space;if(M.hit&&tm<.9){tm=1.15;thr(M.x+cam.x,M.y)}}
 if(abs(mv)>.1)h.dir=sign(mv);h.still=abs(mv)<.15;h.ph+=dt*12*abs(mv);const base=on?c.vx:0;h.vx=lerp(h.vx,base+mv*(h.air?230:160),h.air?.08:.25);h.x+=h.vx*dt;
 if(jp&&!h.air){h.vy=-400;h.air=true;on=false;fl=0;note(deg(5),.2)}
 if(h.air){h.vy+=850*dt;h.y+=h.vy*dt;if(h.vy>0){if(onTower(h.x)&&h.y>=TOP&&h.y<TOP+26){h.y=TOP;h.air=false;h.vy=0;on=false;const n=floor(h.x/(GAP+TW));if(n!==ti){ti=n;STAT.win++}}else if(dens&&abs(h.x-c.x)<sg*2.4&&h.y>=surf-4&&h.y<surf+40){h.air=false;on=true;h.vy=0;c.vy+=70;note(deg(6),.5)}}}
 else if(on){h.y=lerp(h.y,surf,.4);if(!dens||abs(h.x-c.x)>sg*2.5){on=false;h.air=true;h.vy=30}}else if(!onTower(h.x))h.air=true;
 if(h.y>650){STAT.fall++;h.x=twr(ti)+190;h.y=TOP-40;h.vy=0;h.air=true;on=false;h.scarf=null;c.x=min(c.x,h.x+500);c.vx=0;burst(h.x,h.y,TEAL);tm=1}
 h.rot=lerp(h.rot,on?clamp(c.vx*.0006,-.25,.25):0,.1);stepHero(h,dt);
 const sp=sg/44,ca=ss(60,120,sg);for(const s of q){const u=s.u,fl2=sin(T*6-abs(u)*2.2),wx=c.x+u*sg*2.7+(ca?sin(T*.9+s.h*9+u*3)*sg*.7*ca:0),wy=c.y-abs(u)**1.5*sg*(.5+fl2*.5)+s.w*sg*(.5+ca*.7)*(1-abs(u)*.5)+cos(T*1.1+s.h*7+u*4)*sg*.5*ca;s.vx+=((wx-s.x)*s.k-s.vx*5.2)*dt;s.vy+=((wy-s.y)*s.k-s.vy*5.2)*dt;s.x+=s.vx*dt;s.y+=s.vy*dt}
 cam.x=lerp(cam.x,(on?c.x:h.x)-500,.05)},
draw(){strip('city',-60,560,.12,[1,1.05,1.35]);strip('ruins',20,560,.3,[.95,1.05,1.3]);const ox=cam.x;push(c.x,c.y,c.vx*3,c.vy*3+40,sg*1.3);for(const k of kn)if(k.t>=1&&k.t<1.6)push(k.x,k.y,0,-260,60);light(c.x,c.y,sg*2.6,C(215),.9);for(let g=0;g<4;g++){const x=ox+((g*420-ox*.2)%1680+1680)%1680-150;for(let k=0;k<11;k++){const a=-PI/2+(k-5)*.11+sin(T*.4+g*1.7)*.4;line(x,VH+20,x+cos(a)*1000,VH+20+sin(a)*1000,.6,C(200+g*35+k*7),.15,7)}}
 cone(ox+260,-40,atan2(c.y+40,c.x-ox-260),hypot(c.x-ox-260,c.y+40)+220,8,sg*1.7,C(195),.32,.15);cone(ox+1040,-40,atan2(c.y+40,c.x-ox-1040),hypot(c.x-ox-1040,c.y+40)+220,8,sg*1.7,C(300),.32,.15);
 const e=1-ss(60,120,sg);for(const s of q){const v=hypot(s.vx,s.vy),l=min(.05,16/(v+1));line(s.x,s.y,s.x-s.vx*l,s.y-s.vy*l,.8+e*.25,C(188+s.h*34+abs(s.u)*105+(1-e)*30),.34+e*.42,5)}
 for(let i=floor(ox/(GAP+TW))-1;i<floor(ox/(GAP+TW))+3;i++){const x=twr(i),cc=C(265);poly([[x,TOP],[x+TW,TOP],[x+TW-18,580],[x+18,580]]);pl([[x+18,580],[x,TOP],[x+TW,TOP],[x+TW-18,580]],1.5,cc,.95,10);for(let k=1;k<4;k++)line(x+k*5,TOP+k*42,x+TW-k*5,TOP+k*42,.8,cc,.3);for(let k=0;k<4;k++){const X0=x+48+k*62;pl([[X0,560],[X0,TOP+64],[X0+16,TOP+40],[X0+32,TOP+64],[X0+32,560]],1,C(40),.45)}for(let k=0;k<6;k++)pl([[x+k*60+4,TOP],[x+k*60+4,TOP-10],[x+k*60+24,TOP-10],[x+k*60+24,TOP]],1,cc,.55)}
 for(const k of kn){if(k.t<1){const x=lerp(k.x0,k.x,k.t),y=lerp(k.y0,k.y,k.t),a=atan2(k.y-k.y0,k.x-k.x0);line(x,y,x-cos(a)*34,y-sin(a)*34,2,[.8,1,1],1.6,10)}else{const r=(k.t-1)*70;circ(k.x,k.y,r,1.4,C(185),(4-k.t)/3,36);line(k.x-9,k.y,k.x+9,k.y,1.2,[.8,1,1],(4-k.t)/3);line(k.x,k.y-9,k.x,k.y+9,1.2,[.8,1,1],(4-k.t)/3)}}
 courier(h,{i:1.2})}}})());
