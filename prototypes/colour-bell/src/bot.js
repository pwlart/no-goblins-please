'use strict';
// plays by itself and knows the map: for the demo and for the test
const BOT=(()=>{const R=typeof RULES!=='undefined'?RULES:require('./rules.js'),{abs,sign,hypot,max,min}=Math,GY=R.GY;
// w.plan: {snake:false} lets the snake pass, {dive:[gap numbers]} falls into these gaps on purpose, once each
return function bot(w){const h=w.h,s=w.s,d=w.bot||(w.bot={p:.5,c:0,say:''}),i={mv:-1,jump:false,ping:false,throw:false,pull:false,pullPress:false,up:false,down:false,sel:0};d.p-=1/60;d.c-=1/60;
 const [g1,g2,g3,g4,g5]=w.gaps,click=(k,t=.35)=>{if(d.c<=0){i[k]=true;d.c=t}},bite=s.st==='bite',home=s.st==='home',sees=R.light(w)||w.rings.some(r=>!r.mini&&r.cost),vine=w.vine.g>.96;
 if(h.frz>0){i.mv=0;return i}
 const sel=c=>{d.s=!d.s;if(d.s&&w.col!==c)i.sel=1},plan=w.plan||(w.plan={snake:w.seed%4!==0}),sn=w.snake;
 if(w.glide){i.mv=0;return i}
 // --- below: back to the right, over the bones, head into the ring, up
 if(w.below){for(const k of plan.dive||[])d['did'+k]=1;const up=R.cellar(w,h.x).up,dx=up-h.x;
  if(bite){if(s.ring.low){i.mv=0;if(h.on&&h.on.skull)i.jump=true;else i.up=true}else i.throw=true;return i}
  if(!h.ground){i.mv=h.y<1000&&abs(dx)<70?0:d.air||0;return i}
  d.air=0;if(h.y<600){i.mv=0;i.jump=true;return i}
  const f=[...w.mon.filter(m=>m.low&&m.lit>=0&&abs(m.x-h.x)<298),...w.las.filter(l=>l.low)].filter(m=>abs(m.y-h.y)<100&&abs(m.x-h.x)<330&&!(h.y>R.UY-40&&w.heaps.some(q=>(q.x0-m.x)*(q.x0-h.x)<0))).sort((a,b)=>abs(a.x-h.x)-abs(b.x-h.x))[0];
  if(f){const q=f.x-h.x,l=abs(q);
   if(f.lit>=0&&l<300&&(l>75||f.drain>.3)){i.mv=0;i.pull=true;return i}
   if(home){if(sign(q)!==h.dir)i.mv=sign(q);else{const low=f.y>h.y+40;i.mv=l<110&&!low?-sign(q):0;i.down=low;click('throw',.2)}return i}
   if(s.st==='fly'&&s.idle>.55)click('throw');i.mv=l<190?-sign(q):0;return i}
  if(!home){if(s.st==='fly'&&s.idle>.6)click('throw');i.mv=0;return i}
  if(!sees&&w.en>=R.costOf(w)&&d.p<0&&!w.col){i.ping=true;d.p=3}
  const b=w.heaps.find(q=>h.y>q.y0+5&&q.x0>h.x&&q.x0-h.x<60);if(b){i.mv=d.air=1;i.jump=true;return i}
  if(abs(dx)>14){i.mv=d.air=sign(dx);return i}i.mv=0;i.up=true;click('throw',.5);return i}
 // --- on the snake: follow its head
 if(h.ground&&h.on&&h.on.snake){const B=R.backs(w),q=h.on.snake,c=B.find(b=>b.snake===q)||h.on,k=sn.seg.indexOf(q),n=B.find(b=>b.snake===sn.seg[k+1]),n2=B.find(b=>b.snake===sn.seg[k+2]),e=h.x-c.x0;i.mv=-1;d.fly=1;
  if(!n){if(e<24&&!q.last)i.mv=0;return i}
  if(n.y0<h.y-20){if(e<30){i.mv=0;if(n.x1-n.x0>60){i.jump=true;i.mv=-1;d.to=n.x1-90}}}
  else if(n.y0>h.y+100&&e<26){i.mv=0;if(n2&&n2.x1-n2.x0>70){i.jump=true;i.mv=-1;d.to=n2.x1-70}}return i}
 if(!h.ground&&sn.st==='ride'){i.mv=h.x>d.to+10?-1:h.x<d.to-16?1:0;return i}
 // --- on the cliff: wait for the third stroke, or leap across the shaft
 const C=w.cliff,cliff=h.ground&&abs(h.y-C.y0)<4&&h.x>C.x0-14&&h.x<C.x1+14;
 if(cliff){const e=h.x-C.x0;if(plan.snake&&sn.st!=='missed'&&sn.st!=='gone'){if(e>26)return i;i.mv=0;if(h.dir>0)i.mv=-1;if(sn.st==='call'&&sn.t>1.98&&sn.t<2.6){i.mv=-1;i.jump=true}return i}
  if(e<16&&!((plan.dive||[]).includes(5)&&!w.st.falls))i.jump=true;return i}
 // --- on a ring
 if(bite){const o=s.ring;
  if(s.force){i.mv=0;if(s.force.t<0&&h.ground)click('throw');return i}
  d.top=o.id==='w';if(h.on&&h.on.skull){i.jump=true;return i}
  if(o.id==='w'){if(h.ground&&h.y<w.top.y0+5){click('throw');return i}i.up=true;if(h.hang&&h.x<w.wall[1]-10&&h.y<w.top.y0)i.mv=0;return i}
  const g=o.id==='a'?g2:g4;d.land=g[0]-110;const want=o.id==='a'?190:245;
  if(h.ground&&h.x<g[0]+5){click('throw');return i}
  if(h.ground){if(h.x>g[1]&&s.len>want+120)i.up=true;return i}
  if(s.len>want)i.up=true;i.mv=abs(h.vx)<40?sign(s.x-h.x)||-1:sign(h.vx);if(h.hang&&h.vx<-120&&h.x<s.x-80&&h.vy<-40&&s.len<=want+8||h.hang&&h.x<g[0]+40&&h.vx<0&&h.y<GY-70)i.jump=true;return i}
 if(!h.ground){if(h.x>C.x1&&h.x<w.tree.x+112&&h.y>C.y0&&h.x>w.tree.x+30&&h.y>w.tree.steps[0].y0-60&&d.hop){i.mv=0;return i}d.hop=0;if(h.x<w.wall[0]-45&&h.x>g5[1]+30&&d.top)i.mv=0;if(h.fling&&d.land&&h.x+h.vx*.25<d.land)i.mv=h.vx<-60?1:0;return i}
 if(plan.dive&&h.ground)for(const k of plan.dive){const g=[...w.gaps,...w.spans.map(q=>[q.a,q.b])][k];if(h.x<g[1]+170&&h.x>g[0]&&!d['did'+k]){if(h.x<g[1]-10)d['did'+k]=1;i.mv=-1;return i}}
 // --- the reaper: out of the way of a low cut, and the head into his face as soon as a ring shows him
 const D=w.doom;if(D.cut&&D.cut.low&&D.pt>R.DOOM.warn-.22&&h.ground){i.mv=0;i.jump=true;return i}
 // --- what lives here
 const foes=[...w.mon.filter(m=>!m.low&&!m.stone&&(m.lit>=0||!w.P.harmless)&&!R.blocks(w).some(g=>(g.x-m.x)*(g.x-h.x)<0)),...w.las.filter(l=>l.k==='ghoul'&&!l.low)].filter(m=>abs(m.y-h.y)<70&&abs(m.x-h.x)<330&&!((m.x-w.wall[0])*(h.x-w.wall[0])<0&&h.y>220)).sort((a,b)=>abs(a.x-h.x)-abs(b.x-h.x)),f=foes[0],cur=w.ground.find(q=>h.x>=q.x0-8&&h.x<=q.x1+8&&abs(q.y0-h.y)<3);
 if(f){const dx=f.x-h.x,dist=abs(dx),room=cur?(dx<0?cur.x1-h.x:h.x-cur.x0):0;
  if(f.lit>=0&&dist<300&&(dist>75||f.drain>.3)){i.mv=0;i.pull=true;return i}
  if(home){if(sign(dx)!==h.dir)i.mv=sign(dx);else{i.mv=dist<80&&room>40?-sign(dx):0;if(h.dir===sign(dx))click('throw',.2)}return i}
  if(s.st==='fly'&&s.idle>.55)click('throw');i.mv=dist<190&&room>50?-sign(dx):0;return i}
 if(!home){if(s.st==='fly'&&s.idle>.6)click('throw');i.mv=0;return i}
 if(D.st==='here'&&plan.fight!==false){i.mv=0;if(w.col){sel(0);return i}if(D.lit<0||D.hide){if(!sees&&w.en>=3&&d.p<0){i.ping=true;d.p=.5}return i}if(sign(D.x-h.x)!==h.dir)i.mv=sign(D.x-h.x);else click('throw',.3);return i}
 // his burn marks strike for him when something walks into them
 if(R.light(w)&&!w.P.stock&&!w.col&&w.en>=6&&d.p<0&&!R.bellNear(w)&&w.marks.some(m=>m.t===null&&R.onPath(w,m).length)){i.ping=true;d.p=1;return i}
 // --- bell: a white look around
 if(!sees&&w.en>=R.costOf(w)&&d.p<0&&!w.col){i.ping=true;d.p=3}
 // --- the next thing in the way, and the colour it asks for
 {const a=w.axe,t=w.thorns.find(t=>R.grown(w,t)&&h.x>t.x&&h.x-t.x<150),g=w.gates.find(g=>R.shut(w,g)&&h.x>g.x&&h.x-g.x<130),q=w.spans.find(q=>!R.spanOn(w,q)&&h.x>q.b-5&&h.x-q.b<75);
  if(g)d.goal={c:2,x:g.x,ok:()=>!R.shut(w,g)};else if(q)d.goal={c:q.e,x:q.b,ok:()=>R.spanOn(w,q)};  // the tree: sow it then, let it stand now, climb it
  const tr=w.tree,tz=h.x>C.x1&&h.x<tr.x+330,stands=R.treeOn(w);if(tz&&!stands&&(!g||g.x<C.x1)){if(!tr.sown&&w.era!==R.THEN)d.goal={c:1,x:C.x1,ok:()=>w.era===R.THEN};else if(tr.sown)d.goal={c:2,x:C.x1,ok:()=>R.treeOn(w)};else d.goal=null}
  if(d.goal&&(d.goal.ok()||h.x<d.goal.x))d.goal=null;
  if(tz&&stands&&!w.waves.length){const[p,q]=tr.steps;if(h.y<p.y0-50){i.jump=h.x<q.x0+26;return i}if(h.y<GY-50){i.jump=h.x<p.x0+22;return i}const dx=tr.x+60-h.x;if(abs(dx)>14)i.mv=sign(dx);else{i.mv=0;i.jump=true;d.hop=1}return i}
  const sow=tz&&!tr.sown&&w.era===R.THEN;
  const G=d.goal,want=G?G.c:t?1:sow?2:!vine&&h.x>g4[1]-5&&h.x-g4[1]<165?2:!a.frz&&h.x>a.x&&h.x-a.x<270&&h.x-a.x>150?3:0;
  // what lies between here and there: no lamp behind a gap or a shut gate
  const free=x=>{const lo=min(h.x,x),hi=max(h.x,x);return![...w.gaps,...w.spans.map(q=>[q.a,q.b])].some(g=>g[1]-16>lo&&g[0]+16<hi)&&!R.blocks(w).some(b=>b.x>lo&&b.x<hi)};
  if(want){i.mv=0;if(t&&t.hot||!G&&want===2&&w.vine.t>0||G&&w.era===want)return i;
   if(sow&&w.waves.length)return i;
   if(!w.tank[want])d.get=want;
   else{d.get=0;if(w.col!==want){sel(want);return i}
    if(G){const b=w.bells.filter(b=>b.x>G.x-400).sort((p,q)=>abs(p.x-G.x)-abs(q.x-G.x))[0],dx=b.x-h.x;
     if(w.seed%2&&R.light(w)){if(R.bellNear(w)===b){if(d.p<0){i.ping=true;d.p=.8}return i}}
     else if(w.seed%2){const far=hypot(b.x-s.x,b.y-s.y);if(R.reachOf(w)>far+4){if(w.en>=R.costOf(w)&&d.p<0){i.ping=true;d.p=.8}return i}if(w.en<2.9)return i} // ring it from where he stands, or come closer
     if(abs(dx)>230){i.mv=sign(dx);return i}if(sign(dx)!==h.dir){i.mv=sign(dx);return i}if(d.p<0){i.throw=true;d.p=.6}return i}
    if(sow&&h.x>tr.x+150){i.mv=-1;return i}
    if(h.dir>0){i.mv=-1;return i}if(d.p<0){i.throw=true;i.down=want===2;d.p=.6}return i}}
  if(d.get){if(w.tank[d.get]){d.get=0;return i}const l=w.lamps.filter(l=>l.c===d.get&&l.y<R.LOW&&free(l.x)).sort((a,b)=>abs(a.x-h.x)-abs(b.x-h.x))[0];if(!l){d.get=0;return i}if(abs(h.x-l.x)>30)i.mv=sign(l.x-h.x);else{i.mv=0;i.pull=!w.sip}return i}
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
