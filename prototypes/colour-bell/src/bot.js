'use strict';
// plays by itself and knows the map: for the demo and for the test
const BOT=(()=>{const R=typeof RULES!=='undefined'?RULES:require('./rules.js'),{abs,sign,hypot,max,min}=Math,GY=R.GY;
return function bot(w){const h=w.h,s=w.s,d=w.bot||(w.bot={p:.5,c:0,say:''}),i={mv:-1,jump:false,ping:false,throw:false,pull:false,pullPress:false,up:false,down:false,sel:0};d.p-=1/60;d.c-=1/60;
 const [g1,g2,g3,g4,g5]=w.gaps,click=(k,t=.35)=>{if(d.c<=0){i[k]=true;d.c=t}},bite=s.st==='bite',home=s.st==='home',sees=w.rings.some(r=>!r.mini),vine=w.vine.g>.96;
 if(h.frz>0){i.mv=0;return i}
 const sel=c=>{d.s=!d.s;if(d.s&&w.col!==c)i.sel=1};
 // --- on a ring
 if(bite){const o=s.ring;
  if(s.force){i.mv=0;if(s.force.t<0&&h.ground)click('throw');return i}
  d.top=o.id==='w';if(h.on&&h.on.skull){i.jump=true;return i}
  if(o.id==='w'){if(h.ground&&h.y<w.top.y0+5){click('throw');return i}i.up=true;if(h.hang&&h.x<w.wall[1]-10&&h.y<w.top.y0)i.mv=0;return i}
  const g=o.id==='a'?g2:g4;d.land=g[0]-110;const want=o.id==='a'?190:245;
  if(h.ground&&h.x<g[0]+5){click('throw');return i}
  if(h.ground){if(h.x>g[1]&&s.len>want+120)i.up=true;return i}
  if(s.len>want)i.up=true;i.mv=abs(h.vx)<40?sign(s.x-h.x)||-1:sign(h.vx);if(h.hang&&h.vx<-120&&h.x<s.x-80&&h.vy<-40&&s.len<=want+8||h.hang&&h.x<g[0]+40&&h.vx<0&&h.y<GY-70)i.jump=true;return i}
 if(!h.ground){if(h.x<w.wall[0]-45&&h.x>g5[1]+30&&d.top)i.mv=0;if(h.fling&&d.land&&h.x+h.vx*.25<d.land)i.mv=h.vx<-60?1:0;return i}
 // --- what lives here
 const foes=[...w.mon.filter(m=>!m.stone&&(m.lit>=0||!w.P.harmless)&&!w.gates.some(g=>R.shut(w,g)&&(g.x-m.x)*(g.x-h.x)<0)),...w.las.filter(l=>l.k==='ghoul')].filter(m=>abs(m.y-h.y)<70&&abs(m.x-h.x)<330&&!((m.x-w.wall[0])*(h.x-w.wall[0])<0&&h.y>220)).sort((a,b)=>abs(a.x-h.x)-abs(b.x-h.x)),f=foes[0],cur=w.ground.find(q=>h.x>=q.x0-8&&h.x<=q.x1+8&&abs(q.y0-h.y)<3);
 if(f){const dx=f.x-h.x,dist=abs(dx),room=cur?(dx<0?cur.x1-h.x:h.x-cur.x0):0;
  if(f.lit>=0&&dist<300&&(dist>75||f.drain>.3)){i.mv=0;i.pull=true;return i}
  if(home){if(sign(dx)!==h.dir)i.mv=sign(dx);else{i.mv=dist<80&&room>40?-sign(dx):0;if(h.dir===sign(dx))click('throw',.2)}return i}
  if(s.st==='fly'&&s.idle>.55)click('throw');i.mv=dist<190&&room>50?-sign(dx):0;return i}
 if(!home){if(s.st==='fly'&&s.idle>.6)click('throw');i.mv=0;return i}
 // --- bell: a white look around
 if(!sees&&w.en>=R.costOf(w)&&d.p<0&&!w.col){i.ping=true;d.p=3}
 // --- the next thing in the way, and the colour it asks for
 {const a=w.axe,t=w.thorns.find(t=>R.grown(w,t)&&h.x>t.x&&h.x-t.x<150),g=w.gates.find(g=>R.shut(w,g)&&h.x>g.x&&h.x-g.x<130),q=w.spans.find(q=>!R.spanOn(w,q)&&h.x>q.b-5&&h.x-q.b<75);
  if(g)d.goal={c:2,x:g.x,ok:()=>!R.shut(w,g)};else if(q)d.goal={c:q.e,x:q.b,ok:()=>R.spanOn(w,q)};if(d.goal&&(d.goal.ok()||h.x<d.goal.x))d.goal=null;
  const G=d.goal,want=G?G.c:t?1:!vine&&h.x>g4[1]-5&&h.x-g4[1]<165?2:!a.frz&&h.x>a.x&&h.x-a.x<270&&h.x-a.x>150?3:0;
  // what lies between here and there: no lamp behind a gap or a shut gate
  const free=x=>{const lo=min(h.x,x),hi=max(h.x,x);return![...w.gaps,...w.spans.map(q=>[q.a,q.b])].some(g=>g[1]-16>lo&&g[0]+16<hi)&&!R.blocks(w).some(b=>b.x>lo&&b.x<hi)};
  if(want){i.mv=0;if(t&&t.hot||!G&&want===2&&w.vine.t>0||G&&w.era===want)return i;
   if(!w.tank[want])d.get=want;
   else{d.get=0;if(w.col!==want){sel(want);return i}
    if(G){const b=w.bells.filter(b=>b.x>G.x-400).sort((p,q)=>abs(p.x-G.x)-abs(q.x-G.x))[0],dx=b.x-h.x;
     if(w.seed%2){const far=hypot(b.x-s.x,b.y-s.y);if(R.reachOf(w)>far+4){if(w.en>=R.costOf(w)&&d.p<0){i.ping=true;d.p=.8}return i}if(w.en<2.9)return i} // ring it from where he stands, or come closer
     if(abs(dx)>230){i.mv=sign(dx);return i}if(sign(dx)!==h.dir){i.mv=sign(dx);return i}if(d.p<0){i.throw=true;d.p=.6}return i}
    if(h.dir>0){i.mv=-1;return i}if(d.p<0){i.throw=true;i.down=want===2;d.p=.6}return i}}
  if(d.get){if(w.tank[d.get]){d.get=0;return i}const l=w.lamps.filter(l=>l.c===d.get&&free(l.x)).sort((a,b)=>abs(a.x-h.x)-abs(b.x-h.x))[0];if(!l){d.get=0;return i}if(abs(h.x-l.x)>30)i.mv=sign(l.x-h.x);else{i.mv=0;i.pull=!w.sip}return i}
  // passing lamps: take what is missing
  {const l=R.lampAt(w);if(l&&!w.tank[l.c]&&abs(l.x-h.x)<50){i.mv=0;i.pull=!w.sip;return i}}
  if(w.col)sel(0)}
 // --- rings and the hanging bridge
 const near=(x,a=26,b=70)=>h.x>x+a-20&&h.x<x+b;
 if(near(g2[1])||false){i.mv=h.dir<0&&abs(h.vx)<30||h.dir>0?-1:0;if(h.dir<0){i.mv=0;click('throw',.5)}return i}
 if(h.ground&&h.y>430)d.top=false;
 if(w.bridge.st!=='down'&&h.x<g3[1]+80&&h.x>g3[1]){i.mv=0;if(h.dir>0)i.mv=-1;else if(w.bridge.st==='up')click('throw',.5);return i}
 if(h.x>w.wall[1]&&h.x<w.wall[1]+110&&h.y>400){i.mv=0;if(h.dir>0)i.mv=-1;else click('throw',.5);return i}
 const edge=cur?h.x-cur.x0:99;if(edge<16&&(cur===w.right||cur===w.low)){const rv=w.las.find(l=>l.k==='raven');if(cur===w.low&&rv){i.mv=0;if(abs(rv.x-h.x)<330&&rv.x<h.x)click('throw',.4);d.r=(d.r||0)+1/60;if(d.r<5)return i;i.mv=-1}i.jump=true}
 return i}})();
if(typeof module!=='undefined')module.exports=BOT;
