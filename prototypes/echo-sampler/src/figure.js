'use strict';
const round=Math.round,KS=1.32,HY=66*KS;
const SCENES=[],BONE=[.62,1,.92],BLOOD=[1,.1,.06],MOON=[.35,.6,1],POISON=[.35,1,.15],VIOLET=[.65,.2,1];
// Sir Klapper as a laser drawing: few strokes, big skull, red cloak
function klapper(h,o={}){const s=o.s||KS,P=(x,y)=>frame(h,x,y,s),c=o.c||BONE,out=[],add=(p,k=c)=>out.push({p:p.map(q=>P(...q)),c:k}),hip=[0,-27];
 if(o.cape!==false&&h.scarf){const a=[],b=[];h.scarf.forEach((q,i)=>{const n=h.scarf[min(i+1,10)],m=h.scarf[max(i-1,0)],dx=n[0]-m[0],dy=n[1]-m[1],l=hypot(dx,dy)||1,w=(2+i*1.5)*s*h.dir;a.push([q[0]+dy/l*w,q[1]-dx/l*w]);b.push([q[0]-dy/l*w*1.5,q[1]+dx/l*w*1.5])});out.push({p:[...a,...b.reverse()],c:BLOOD})}
 const leg=k=>{let fx,fy;if(h.air){fx=k?12:-9;fy=k?-13:-3}else if(h.still){fx=k?7:-6;fy=0}else{const p=h.ph+k*PI;fx=cos(p)*16;fy=-max(0,sin(p))*13}const dx=fx,dy=fy-hip[1],d=min(hypot(dx,dy),27.5),a=atan2(dy,dx),b=Math.acos(clamp(d/28,-1,1));return[hip,[cos(a-b)*14,hip[1]+sin(a-b)*14],[fx,fy],[fx+8,fy]]};
 add(leg(0));add(leg(1));add([hip,[-1,-36],[0,-50]]);add([[-7,-43],[0,-46],[8,-43]]);add([[-6,-38],[0,-40],[7,-38]]);
 const w=h.air?-.9:h.still?.1:sin(h.ph)*.7;for(const k of[1,-1]){const q=w*k;add([[0,-49],[sin(q)*10,-49+cos(q)*10],[sin(q)*10+9,-49+cos(q)*10+(h.air?-7:2)]])}
 if(o.head!==false)skull([...P(2,-66),h.rot],15.5*s,h.dir,c,out,o.eye);return out}
function skull([x,y,rot],R,dir,c,out=[],eye=GOLD){const P=(a,b)=>{const u=a*dir*R,v=b*R,k=cos(rot),n=sin(rot);return[x+u*k-v*n,y+u*n+v*k]};const p=[];for(let i=0;i<=11;i++){const a=2.5+i/11*4.1;p.push(P(cos(a)*1.02,sin(a)*.98-.08))}p.push(P(.8,.45),P(.72,.95),P(-.12,.98),P(-.2,.6),p[0]);out.push({p,c});out.push({p:[P(.05,.72),P(.7,.68)],c});const e=[];for(let i=0;i<=7;i++){const a=i/7*TAU;e.push(P(.42+cos(a)*.25,.02+sin(a)*.25))}out.push({p:e,c:eye,i:1.5});return out}
const arc=(x,y,rx,ry,a,b,n=12)=>[...Array(n+1)].map((_,i)=>{const q=(a+(b-a)*i/n)*PI;return[x+cos(q)*rx,y+sin(q)*ry]});
// drawings in units of their height, feet at 0
const SHAPE={bell:[[[-.1,-.85],[-.24,-.7],[-.3,-.35],[-.46,-.12],[.46,-.12],[.3,-.35],[.24,-.7],[.1,-.85],[-.1,-.85]],arc(0,-.9,.09,.09,0,2,8),arc(0,-.05,.08,.08,0,2,8),[[-.33,-.27],[.33,-.27]]],
 grave:[[[-.3,0],[-.3,-.6],...arc(0,-.6,.3,.35,1,2,10),[.3,0],[-.38,0],[.38,0]],[[0,-.75],[0,-.3]],[[-.12,-.6],[.12,-.6]]],
 cross:[[[-.07,0],[-.07,-.6],[-.3,-.6],[-.3,-.72],[-.07,-.72],[-.07,-1],[.07,-1],[.07,-.72],[.3,-.72],[.3,-.6],[.07,-.6],[.07,0]],arc(0,-.66,.2,.2,0,2,16)],
 tree:[[[-.05,0],[-.08,-.4],[-.3,-.62],[-.32,-.85]],[[-.3,-.62],[-.45,-.7]],[[-.08,-.4],[-.02,-.7],[-.12,-1]],[[-.02,-.7],[.16,-.92]],[[.07,0],[.05,-.35],[.26,-.55],[.45,-.6]],[[.26,-.55],[.33,-.8]]],
 raven:t=>{const w=sin(t*11)*.45;return[[[-.5,-.45],[-.2,-.52],[.1,-.6],[.24,-.72],[.38,-.68],[.52,-.6],[.36,-.56],[.24,-.4],[0,-.32],[-.25,-.38],[-.5,-.45]],[[.05,-.55],[-.12,-.6-w],[-.42,-.62-w*1.7],[-.24,-.46-w*.4],[-.1,-.46]],arc(.32,-.65,.03,.03,0,2,6)]},
 ghost:t=>[[...arc(0,-.7,.27,.3,1,2,10),[.3,-.3],...[...Array(7)].map((_,i)=>[.3-i*.1,-.06+(i%2?-.12:0)+sin(t*5+i)*.03]),[-.27,-.7]],arc(-.08,-.7,.05,.08,0,2,7),arc(.12,-.7,.05,.08,0,2,7),arc(.02,-.5,.06,.05+abs(sin(t*3))*.04,0,2,8),[[.27,-.52],[.46,-.6+sin(t*4)*.06],[.52,-.52]],[[-.27,-.52],[-.44,-.42+sin(t*4)*.06]]],
 ghoul:t=>{const a=sin(t*5)*.12;return[[...arc(.05,-.84,.14,.15,.7,2.4,10),[.12,-.7]],[[0,-.7],[-.08,-.42],[-.02,-.38],[a,-.2],[a*1.6,0]],[[-.05,-.4],[-a,-.2],[-a*1.8,0]],[[-.03,-.64],[.2,-.6],[.4,-.66+a]],[[-.03,-.6],[.18,-.5],[.38,-.52-a]],[[-.12,-.58],[.08,-.56]],[[-.13,-.5],[.06,-.48]],arc(.1,-.85,.03,.03,0,2,6)]}};
function place(n,x,y,s,c,flip=1,i=1){const q=typeof SHAPE[n]==='function'?SHAPE[n](T+x*.001):SHAPE[n];return q.map(p=>({p:p.map(([a,b])=>[x+a*s*flip,y+b*s]),c,i}))}
// a galvo laser: one bright point races along all strokes, the eye (and the wall) holds the rest
const GV={};function galvo(id,paths,o={}){let L=0;const S=[];for(const q of paths)for(let i=1;i<q.p.length;i++){const a=q.p[i-1],b=q.p[i],l=hypot(b[0]-a[0],b[1]-a[1]);const n=max(1,Math.ceil(l/18));for(let k=0;k<n;k++){const u=k/n,v=(k+1)/n;S.push([lerp(a[0],b[0],u),lerp(a[1],b[1],u),lerp(a[0],b[0],v),lerp(a[1],b[1],v),L,q.c,q.i||1]);L+=l/n}}
 if(!S.length)return;const r=o.rate||5,h=(T*r+(o.ph||0))%1*L,was=GV[id]??h,I=o.i??1,W0=o.w||1.35,sh=o.show??1;GV[id]=h;let hp=S[0];for(const s of S){if(s[4]/L>sh)break;let age=(h-s[4])/L;if(age<0)age+=1;else hp=s;const k=(.62+1.15*exp(-age*7))*I*s[6];line(s[0],s[1],s[2],s[3],W0,s[5],k,9);
  if(o.burn&&(was<=h?s[4]>=was&&s[4]<h:s[4]>=was||s[4]<h))burn(s[0],s[1],s[2],s[3],o.bw||1.5,s[5],o.burn*.9,o.char||0)}
 if(o.from){const[px,py]=o.from,n=S.length,j=S.indexOf(hp);for(let k=0;k<7;k++){const s=S[(j-k*max(1,floor(n/26))+n*8)%n];line(px,py,s[2],s[3],k?.6:1,s[5],(k?.1*(1-k/8):.45)*(o.beam??1),k?6:9)}dot(hp[2],hp[3],1.8,[1,1,1],1.1,9);dot(px,py,5,hp[5],1.2,10)}}
function stamp(paths,heat,ch,w=1.7){for(const q of paths)for(let i=1;i<q.p.length;i++)burn(...q.p[i-1],...q.p[i],w,q.c,heat,ch)}
const fogHero=h=>{push(h.x,h.y-20,h.vx*1.7,h.vy*.9,34);push(h.x-h.dir*8,h.y-76,h.vx*1.5,h.vy*.9,36)};
function walk(h,dt,o){const mv=o.mv||0;if(mv)h.dir=sign(mv);h.vx=lerp(h.vx,mv*(o.sp||170),h.air?.09:.22);h.still=abs(h.vx)<18;h.ph+=dt*abs(h.vx)*.074;h.x+=h.vx*dt;const on=p=>h.x>p[0]-6&&h.x<p[1]+6;
 if(o.jp&&!h.air){h.vy=-(o.jv||480);h.air=true;note(dm(14+floor(random()*3)),.18,'triangle',.12)}
 if(!h.air){const p=o.plats.find(p=>on(p)&&abs(p[2]-h.y)<16);if(p)h.y=p[2];else{h.air=true;h.vy=20}}
 else{const y0=h.y;h.vy+=1080*dt;h.y+=h.vy*dt;if(h.vy>0)for(const p of o.plats)if(on(p)&&y0<=p[2]+3&&h.y>=p[2]){h.y=p[2];h.air=false;h.vy=0;h.land=1;break}}
 h.rot=lerp(h.rot,h.air?h.dir*.12:h.vx*.0005,.15);stepHero(h,dt,KS)}
const keysMv=()=>(K.ArrowRight?1:0)-(K.ArrowLeft?1:0);
const spot=(h,c=[1,.85,.62],i=1,r=230)=>{light(h.x,h.y-56,r,c,i*.7);cone(h.x-(h.x-cam.x-640)*.25,-60,atan2(h.y+30,(h.x-cam.x-640)*.25),h.y+110,10,96,c,.26*i,.1)};
