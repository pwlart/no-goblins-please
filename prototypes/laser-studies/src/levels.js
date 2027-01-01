'use strict';
// ───────── 5 · THE SNAKE IS THE LEVEL
SCENES.push((()=>{const Z=40;let P,sg,cx,cy,hd,tl,h,eat,lastC,wob,cd;
const lvl=y=>y*Z;function go1(dx,dy,n){for(let i=0;i<n;i++){cx+=dx;cy+=dy;P.push([cx*Z,cy*Z])}}
function hor(n,d=1){const a=P.length-1;go1(d,0,n);const b=P.length-1;sg.push({a,b,y:cy*Z,x0:min(P[a][0],P[b][0]),x1:max(P[a][0],P[b][0])})}
let pn=0;function pattern(){pn++;const r=random(),up=cy>9,dn=cy<7;if(pn%4===0){const y=cy;go1(0,1,15-cy);go1(1,0,3);go1(0,-1,15-y);hor(5)}
 else if(up&&r<.45){go1(0,-1,2);hor(3,-1);go1(0,-1,2);hor(7)}
 else if(up||!dn&&r<.6){go1(0,-1,floor(rnd(1,3)));hor(floor(rnd(3,7)))}
 else{go1(0,1,floor(rnd(1,4)));hor(floor(rnd(3,7)))}
 const s=sg[sg.length-1];if(random()<.7)eat.push({i:s.b-1,l:1})}
const at=i=>{const a=P[clamp(floor(i),0,P.length-1)],b=P[clamp(floor(i)+1,0,P.length-1)],f=i-floor(i);return[lerp(a[0],b[0],f),lerp(a[1],b[1],f)]};
const soft=i=>{let x=0,y=0;for(const o of[-.45,-.15,.15,.45]){const p=at(i+o);x+=p[0]/4;y+=p[1]/4}return[x,y]};
const live=()=>sg.filter(s=>s.b>tl&&s.a<hd-.3&&s.y<560).map(s=>{const f=clamp((hd-s.a)/(s.b-s.a),0,1),g=clamp((tl-s.a)/(s.b-s.a),0,1),A=P[s.a][0],B=P[s.b][0],x=lerp(A,B,f),z=lerp(A,B,g);return[min(x,z),max(x,z),s.y,s]});
return{look:{decay:.88,trail:.3,bloom:.65,wall:.8,fogl:1,amb:[.3,.34,.5],fogc:[.3,.45,.7],bump:.5,sky:[.05,.06,.12],fog:[.12,1.5,1.4]},
reset(){P=[];sg=[];eat=[];cx=-6;cy=9;P.push([cx*Z,cy*Z]);hor(22);hd=20;tl=0;h=hero();h.x=200;h.y=9*Z;cam.x=-250;wob=0;lastC=20;cd=0},
step(dt){while(P.length<hd+60)pattern();const hp=at(hd),dx=hp[0]-h.x;hd+=dt*(dx<330?9.5:dx>560?2.2:5.4);tl+=dt*clamp((hd-tl-20)*.6,2.6,9);cd-=dt;
 if(floor(hd)>lastC){lastC=floor(hd);const a=P[lastC-1],b=P[lastC],c=P[lastC+1];if(c&&(b[0]-a[0]!==c[0]-b[0]||b[1]-a[1]!==c[1]-b[1])){toll(dm(22-round(b[1]/Z)),.16);burst(b[0],b[1],C(150),10,160)}for(const e of eat)if(e.i===lastC){e.l=0;tl-=2;burst(b[0],b[1],GOLD,46,300);toll(dm(14),.3);STAT.win++}}eat=eat.filter(e=>e.l&&e.i>tl);
 const L=live();let mv=1,jp=false;if(auto()){const cur=L.find(p=>abs(p[2]-h.y)<10&&h.x>p[0]-8&&h.x<p[1]+8);if(cur&&!h.air){const n=L.find(p=>p[3].a>=cur[3].b);if(n){const hi=h.y-n[2],gap=n[0]-cur[1]>30;if(hi>20&&!gap){const lo=n[0]+14,hiX=n[1]-10,back=P[n[3].b][0]<P[n[3].a][0],tx=back?clamp(h.x,lo,hiX):lo-26;mv=back?(abs(tx-h.x)>10?sign(tx-h.x):0):1;jp=back?!mv:h.x>tx-14&&n[1]-n[0]>50;if(!back&&h.x>cur[1]-10&&!jp)mv=0}else if(gap){jp=h.x>cur[1]-16&&n[1]-n[0]>50;if(h.x>cur[1]-14&&!jp)mv=0}}else if(cur[1]-h.x<36)mv=0}else if(h.air&&h.ax!==undefined)mv=h.ax;if(!h.air||jp)h.ax=mv||(jp?0:1)}
 else{mv=keysMv();jp=press.Space}
 walk(h,dt,{mv,jp,plats:L,sp:185});if(h.land){h.land=0;wob=1;h.wx=h.x}wob*=.95;if(h.y>650){STAT.fall++;const l=live().filter(p=>p[1]-p[0]>70),s=l[floor(l.length*.6)]||l[0];if(s){h.x=(s[0]+s[1])/2;h.y=s[2]-130}h.vy=0;h.air=true;h.scarf=null;burst(h.x,h.y,BONE,30)}
 cam.x=lerp(cam.x,h.x-440,.06)},
draw(){strip('city',-70,560,.12,[1.15,1.2,1.5]);strip('ruins',10,560,.35,[1.1,1.2,1.4]);const ox=cam.x,H=soft(hd);let a0,b0;
 for(let i=max(0,tl);i<=hd;i+=.2){let[x,y]=soft(i);if(x<ox-60||x>ox+1340){a0=null;continue}const p=soft(i-.1),q=soft(i+.1),l=hypot(q[0]-p[0],q[1]-p[1])||1,tx=(q[0]-p[0])/l,ty=(q[1]-p[1])/l;const old=1-ss(0,5,i-tl),D=exp(-(((x-h.wx)/70)**2))*wob*6;y+=D+old*old*rnd(-3,9);const w=lerp(9,4,ss(6,0,i-tl))+sin(i*1.6-T*7)*1.4,n=[-ty*w,tx*w],off=8;const c=C(150-(hd-i)*3.2),k=1-old*.7,A=[x+n[0],y+n[1]+off],B=[x-n[0],y-n[1]+off];if(a0){line(...a0,...A,1.7,c,k*1.15,9);line(...b0,...B,1.7,c,k*1.15,9);if(floor(i*5)%3===0)pl([A,[x+tx*8,y+ty*8+off],B],.9,c,k*.6,6)}a0=A;b0=B;if(old>.3&&random()<.12)PA.push({x,y:y+8,vx:rnd(-20,20),vy:rnd(20,90),l:1,d:1.2,c,g:220})}
 const p=soft(hd-.3),an=atan2(H[1]-p[1],H[0]-p[0]);const Q=(a,b)=>[H[0]+cos(an)*a-sin(an)*b,H[1]+8+sin(an)*a+cos(an)*b],jaw=8+abs(sin(T*7))*9,c=[.65,1,.6];pl([Q(-6,-10),Q(8,-19),Q(26,-15),Q(48,-jaw*.7),Q(22,-2)],1.8,c,1.4,10);pl([Q(-6,10),Q(8,17),Q(26,13),Q(44,jaw*.8),Q(22,2)],1.8,c,1.4,10);line(...Q(40,-jaw*.6),...Q(37,-jaw*.6+9),1.4,[1,1,1],1.3);dot(...Q(13,-10),2.8,BLOOD,2,12);const to=sin(T*13)*5;pl([Q(24,0),Q(52,to*.3),Q(62,to-5)],1,BLOOD,1.2);pl([Q(52,to*.3),Q(63,to+5)],1,BLOOD,1.2);
 cone(...Q(20,0),an,330,8,70,[.5,1,.6],.4,.1);light(...H,230,C(150),1.5);const v=(p=>[H[0]-p[0],H[1]-p[1]])(soft(hd-.1));push(H[0],H[1],v[0]*170,v[1]*170,60);for(let i=1;i<4;i++){const q=soft(hd-i*5);light(q[0],q[1],170,C(150-i*16),.6)}
 for(const e of eat){const p=P[e.i];if(p[0]>ox+1350)continue;const y=p[1]-20+sin(T*3+e.i)*5;pl([...Array(11)].map((_,i)=>{const u=i/10*TAU;return[p[0]+sin(u)*7*(1+cos(u)*.3),y-cos(u)*(cos(u)>0?15+sin(T*9)*3:7)]}),1.3,GOLD,1.3,10);dot(p[0],y,3,GOLD,1.4,16);light(p[0],y,90,GOLD,.7)}
 galvo('h5',klapper(h),{rate:7});light(h.x,h.y-40,120,[1,.85,.6],.8);fogHero(h)}}})());
// ───────── 6 · THE TIME BELL
SCENES.push((()=>{const N=3400,GY=484,BY=118,MO=[[3,5,-.7],[1,4,.75],[2,6,1]],S=250;let t0=-9,p,fv,h,era,old,rad,rx,ob,wait,sw,fl;const E=[{n:'Damals',c:[1,.62,.2],im:'cathedral-then',t:[1.05,1,.95]},{n:'Jetzt',c:[.35,.65,1],im:'cathedral-now',t:[1,1.05,1.15]},{n:'Geisterstunde',c:[.7,.25,1],im:'cathedral-now',t:[1.1,.55,1.5]}];
const OX=k=>560+k*520,mk=k=>({k,x:OX(k),need:k%3===0?0:k%3===1?1:2}),of=x=>hypot(x-rx,GY-BY)<rad?era:old;
function F(x,y){const[n0,m0,q]=MO[era],n=n0*PI/2,m=m0*PI/2,a=cos(n*x),b=cos(m*y),c=cos(m*x),d=cos(n*y);return[a*b+q*c*d,-n*sin(n*x)*b-q*m*sin(m*x)*d,-m*a*sin(m*y)-q*n*c*sin(n*y)]}
function ring(e){if(e===era)return;old=era;era=e;rad=0;rx=cam.x+640;t0=T;sw=1;toll(dm([7,4,0][e]),.8);toll(dm([11,7,2][e]),.3)}
return{look:{decay:.88,trail:.3,bloom:.6,wall:.75,fogl:.8,amb:[.42,.42,.48],fogc:[.3,.36,.55],bump:.7,fog:[.3,1.2,1.5]},
reset(){p=new Float32Array(N*2);fv=new Float32Array(N);for(let i=0;i<N;i++){p[i*2]=rnd(-2,2);p[i*2+1]=rnd(-1.1,.8)}h=hero();h.x=120;h.y=GY;era=1;old=1;rad=9e3;rx=0;ob=[0,1,2,3].map(mk);wait=0;sw=0;fl=0;t0=-9;cam.x=-300},
step(dt){rad+=dt*760;sw*=.985;for(let i=0;i<N;i++){let x=p[i*2],y=p[i*2+1];const f=F(x,y),a=abs(f[0]),g=hypot(f[1],f[2])+.6,v=-f[0]/g*dt*5,j=.9*dt*(a*1.5+.08);x+=clamp(v*f[1]/g*2.2,-.03,.03)+(random()-.5)*j;y+=clamp(v*f[2]/g*2.2,-.03,.03)+(random()-.5)*j;if(random()<.0015||y>.85||y<-1.15){x=rnd(-2,2);y=rnd(-1.1,.8)}p[i*2]=x>2?x-4:x<-2?x+4:x;p[i*2+1]=y;fv[i]=f[0]}
 const o=ob.find(o=>o.x+(o.need===1?30:210)>h.x),d=o.x-h.x;let mv=1,jp=false;if(auto()){if(of(o.x)!==o.need&&d<120){mv=d<70?0:.6;wait+=dt;if(wait>.45&&era!==o.need){ring(o.need);wait=0}}else wait=0;if(d>=120&&of(o.x)!==o.need)wait=0;if(era===o.need&&!(of(o.x+190)===era)&&d<60)mv=0}else{mv=keysMv();jp=press.Space;if(press.KeyX||press.ArrowUp)ring((era+1)%3);if(press.ArrowDown)ring((era+2)%3)}
 if(ob[0].x<h.x-760){ob.shift();ob.push(mk(ob[ob.length-1].k+1));STAT.win++}
 const P=[];let x0=-1e5;for(const q of ob)if(q.need!==1){P.push([x0,q.x,GY]);const z=of(q.x+95);if(z===q.need){if(q.need===0)P.push([q.x-8,q.x+198,GY]);else for(let i=0;i<4;i++)P.push([q.x-8+i*50,q.x+50+i*50,GY+sin(T*2+i)*3])}x0=q.x+190}P.push([x0,1e9,GY]);
 for(const q of ob)if(q.need===1&&of(q.x)!==1&&abs(h.x-q.x)<26){if(h.x<q.x){h.x=q.x-26;mv=min(mv,0)}else{h.x=q.x+26;mv=max(mv,0)}h.vx=0}
 walk(h,dt,{mv,jp,plats:P,sp:165});if(h.y>640){STAT.fall++;h.x=o.x-110;h.y=GY-130;h.vy=0;h.scarf=null}cam.x=lerp(cam.x,h.x-480,.06)},
draw(){const ox=cam.x,A=E[old],B=E[era];if(rad<1500)strip(A.im,-20,600,1,A.t);strip(B.im,-20,600,1,B.t,1,rad<1500?[rx,BY,rad]:null);
 for(let k=0;k<3;k++){const r=rad-k*70;if(r>0&&r<1450)circ(rx,BY,r,k?1:2,B.c,(k?.5:1.2)*(1-r/1600),90)}if(rad<1300){const g=sqrt(max(0,rad*rad-(GY-90-BY)**2));if(g>0){light(rx+g,GY-90,240,B.c,1.2);light(rx-g,GY-90,240,B.c,1.2);push(rx+g,GY-60,900,-60,110);push(rx-g,GY-60,-900,-60,110)}else push(rx,BY+rad,0,700,120)}
 const bri=.28+sw*.9;for(let i=0;i<N;i++){const q=1-min(1,abs(fv[i])*1.6);if(q<.1)continue;const X0=ox+((((p[i*2]*S-ox)%1000)+1000)%1000);for(const z of[X0,X0+1000])if(z<ox+1290)dot(z,250+p[i*2+1]*S,.7+q*.4,B.c,q*q*bri,5)}
 let x0=ox-20;const seg=[];for(const q of ob)if(q.need!==1){seg.push([x0,q.x]);x0=q.x+190}seg.push([x0,ox+1310]);for(const q of ob)if(q.need!==1&&q.x<ox+1300){const z=of(q.x+95);rect(q.x,GY,190,120,INK,.93);for(const e of[q.x,q.x+190])pl([[e,GY],[e+(e===q.x?6:-6),GY+22],[e+(e===q.x?-3:3),GY+44],[e+(e===q.x?8:-8),590]],1.4,E[z].c,.8,8);
   if(q.need===0){if(z===0){line(q.x-6,GY,q.x+196,GY,2,E[0].c,1.3,10);for(let k=0;k<2;k++)pl(arc(q.x+48+k*95,GY+50,42,40,1,2,12),1.5,E[0].c,.9,9);line(q.x+95,GY,q.x+95,590,2,E[0].c,.7)}else for(const e of[q.x,q.x+190])pl([[e,GY],[e+(e===q.x?22:-22),GY+3],[e+(e===q.x?15:-15),GY+16],[e,GY+22]],1.3,E[z].c,.7)}
   else if(z===2)for(let k=0;k<4;k++){const y=GY+4+sin(T*2+k)*3,x=q.x+22+k*50,c=C([178,285,95,225][k]);galvo('z'+q.k+k,[{p:[...arc(x,y+18,26,18,1,2,10),[x+26,y+60],[x+13,y+50],[x,y+62],[x-13,y+50],[x-26,y+60],[x-26,y+18]],c},{p:arc(x-8,y+16,4,5,0,2,7),c},{p:arc(x+8,y+16,4,5,0,2,7),c}],{rate:3})}}
 for(const[a,b]of seg)if(b>a)line(a,GY,b,GY,1.5,B.c,.75,9);
 for(const q of ob)if(q.need===1&&q.x<ox+1340){const z=of(q.x),c=E[z].c;pl([[q.x-34,GY],[q.x-34,270],...arc(q.x,270,34,60,1,2,12),[q.x+34,GY]],1.6,c,.8,9);if(z!==1){for(let i=-2;i<3;i++)line(q.x+i*12,GY,q.x+i*12,225+i*i*7,1.8,c,1.1,9);for(let i=0;i<5;i++)line(q.x-30,300+i*42,q.x+30,300+i*42,1.4,c,.9);light(q.x,370,130,c,.9)}else for(let i=-2;i<3;i++)line(q.x+i*12,225+i*i*7,q.x+i*12+sin(i*4)*5,262+hsh(i,q.k)*36,1.4,[.8,.45,.3],.8)}
 // the three tones
 for(let i=0;i<3;i++){const x=ox+46+i*48,g=SHAPE.bell.map(k=>k.map(([a,b])=>[x+a*34,52+b*34]));g.forEach(k=>pl(k,1.2,E[i].c,i===era?1.3:.25,7))}
 // the great bell: hangs over the nave, swings when struck, every wave starts here
 {const q=T-t0,a=sin(q*3.1)*.34*sw,X0=ox+640,Y0=-8,R=(x,y)=>{const c=cos(a),n=sin(a);return[X0+x*c-y*n,Y0+x*n+y*c]},M=k=>k.map(([x,y])=>R(x,y)),c=B.c.map((v,i)=>lerp(v,GOLD[i],.25));
 const O=[[-16,30],[-30,48],[-40,100],[-52,142],[-76,172],[76,172],[52,142],[40,100],[30,48],[16,30]];poly(M(O),INK,.55);pl(M(O),2.1,c,1.15+sw*.5,11,true);pl(M([[-43,112],[43,112]]),1.1,c,.7);pl(M([[-59,152],[59,152]]),1.1,c,.7);pl(M([[-60,14],[60,14],[60,28],[-60,28]]),1.4,c,.7,8,true);pl(M([[-7,28],[-7,36]]),1.2,c,.7);
 const k=-sin(q*3.1-.6)*40*sw,z=R(k,188);line(...R(0,60),...z,1.3,c,.6);dot(z[0],z[1],8,c,1,12);light(X0,110,200,B.c,.7+sw*.9);
 if(q<.5){const e=1-q/.5;line(h.x+h.dir*10,h.y-70,z[0],z[1],1.3,B.c,1.3*e,11);dot(z[0],z[1],16,[1,1,1],1.4*e,16)}}
 galvo('h7',klapper(h),{rate:7,i:1.1});light(h.x,h.y-46,150,[lerp(1,B.c[0],.4),lerp(.85,B.c[1],.4),lerp(.65,B.c[2],.4)],1);fogHero(h)}}})());
