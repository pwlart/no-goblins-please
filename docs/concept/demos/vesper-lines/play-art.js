// The Vesper Crossing. Stage positions are feet in the simulation's play plane.
// Only the narrow gutter and its silent residents belong to the rear arcade.
(() => {
  'use strict';
  const tau=Math.PI*2, stone='#494858', shadow='#182735', chalk='#c2c0a9';
  const visible=(x,extent=60)=>x+extent>=0 && x-extent<=1280;
  const closed=points=>[...points,points[0]];
  function local(d,x,y,face=1,s=1) {
    const at=p=>[x+face*s*p[0], y+s*p[1]], path=p=>p.map(at);
    return {
      poly:(p,c,a)=>d.poly(path(p),c,a),
      line:(p,c,w=1,a)=>d.line(path(p),c,w*s,a),
      beam:(p,c,w=1,a)=>d.beam(path(p),c,w*s,a),
      disc:(u,v,r,c,a)=>d.disc(x+face*s*u,y+s*v,r*s,c,a)
    };
  }
  function rat(d,r,x) {
    const g=local(d,x,r.y,r.face,r.scale), run=Math.sin(r.phase), head=-2+Math.cos(r.phase*2)*.5;
    g.line([[-6,-4],[-14,-3],[-20,-5+run],[-25,-4+run]],'#778084',1.25);
    for(const k of [-1,1]) {
      const fx=3*k;
      g.line([[fx,-4],[fx-2*k-run*2,-2],[fx+3*k+run*2,0]],'#6c797e',1.35);
    }
    const body=[[-9,-4],[-8,-7],[-4,-9],[2,-9],[6,-7],[9,head-3],[15,head],[8,head+1],[4,-3],[-5,-2]];
    g.poly(body,'#364550');g.line(body.slice(0,7),'#87908e',1.1);
    g.poly([[4,-7],[3,-12],[7,-10],[8,-7]],'#788282');
    g.disc(9,head-2,.85,'#aaa89c');
  }
  function gutter(d,view,s) {
    const cam=view.offset(.72), y=VesperPlay.level.rearFloorY, w=126;
    const start=Math.floor((cam-35)/w), end=Math.ceil((cam+1315)/w);
    for(let i=start;i<=end;i++){
      const x=i*w-cam, mid=x+w*.5;
      // The service gallery is open underneath and has posts *in front* of the rats.
      // Its stones have the same low contrast as the distant abbey.
      d.poly([[x,y-6],[x+w,y-6],[x+w,y+5],[x,y+5]],'#41505b');
      d.poly([[x,y+5],[x+w,y+5],[x+w,y+12],[x,y+12]],'#354552');
      d.poly([[x,y+12],[x+8,y+12],[x+8,y+75],[x,y+78]],'#2a3a47');
      d.line([[x+7,y+44],[x+20,y+26],[mid,y+17],[x+w-20,y+26],[x+w-1,y+43]],'#3b4855',3);
      d.line([[x+9,y+8],[x+61,y+8]],'#647075',.8,.72);
    }
    for(const r of VesperPlay.critters(s.ticks/60,view.settings.critterDensity)){
      if(visible(r.x-cam,32))rat(d,r,r.x-cam);
    }
    for(let i=start;i<=end;i++){
      const x=i*w-cam+8;
      d.poly([[x-2,y+6],[x-2,y-13],[x+1,y-16],[x+3,y-13],[x+3,y+6]],'#3a4750');
      d.line([[x,y-10],[x+w*.48,y-6],[x+w,y-10]],'#59646b',1.2,.8);
    }
  }

  // Split every real span into stone bays. Arch rims never bridge an actual gap.
  function paving(d,p,cam) {
    const left=p.x1-cam,right=p.x2-cam,y=p.y,base=y+14;
    if(right<0||left>1280)return;
    const bays=Math.max(1,Math.round((right-left)/148)), w=(right-left)/bays;
    for(let i=0;i<bays;i++) {
      const x=left+i*w;
      if(x+w<0||x>1280)continue;
      const vault=[[0,117],[.11,101],[.19,64],[.34,40],[.5,26],[.66,40],[.81,64],[.89,101],[1,117]];
      const points=vault.map(([u,v])=>[x+u*w,base+v]);
      for(let j=1;j<points.length;j++){
        const a=points[j-1],b=points[j],outer=k=>[k[0]+(k[0]-x-w/2)*.038,k[1]-7];
        d.poly([[a[0],base],[b[0],base],b,a],i%2?'#383948':'#3e3d4d');
        d.poly([a,b,[b[0]+5,b[1]-3],[a[0]+5,a[1]-3]],'#222e3d');
        d.poly([a,b,outer(b),outer(a)],(i+j)%3?'#545261':'#605c67');
      }
      d.poly([[x,base+100],[x+8,base+91],[x+8,562],[x,562]],'#343847');
      d.poly([[x+w-8,base+89],[x+w,base+94],[x+w,562],[x+w-8,562]],'#383a4b');
      d.poly([[x+w*.5-5,base+15],[x+w*.5+5,base+15],[x+w*.5+3,base+28],[x+w*.5,base+32],[x+w*.5-3,base+28]],'#837785');
    }
    // A continuous pale cut edge and upright end caps put the collision boundaries on the stone.
    d.poly([[left,y],[right,y],[right,base],[left,base]],stone);
    d.poly([[left,y],[left+12,y-8],[right,y-8],[right,y]],'#66616c');
    for(let x=left+35;x<right-8;x+=61){
      if(visible(x,15))d.line([[x,y-1],[x+8,y-7]],'#474552',1.15);
    }
    d.line([[left,y+5],[right,y+5]],'#766a71',1.3);
    d.line([[left,y+8],[right,y+8]],'#383947',1.1);
    d.line([[left,y+9],[left,y],[right,y],[right,y+9]],chalk,1.9);
    for(const [x,side] of [[left,1],[right,-1]]){
      d.poly([[x,y+2],[x+13*side,y+2],[x+10*side,y+5],[x,y+5]],'#e4c397');
      d.line([[x+19*side,y+3],[x+22*side,y+3]],'#bb9c7d',1.8);
    }
  }
  function shelf(d,p,cam) {
    const x=p.x1-cam,end=p.x2-cam,y=p.y;
    if(end<0||x>1280)return;
    const base=VesperPlay.level.platforms.find(f=>p.x1>=f.x1 && p.x2<=f.x2);
    const short=end-x<64;
    if(base)for(const pier of short?[(x+end)/2]:[x+18,end-16]){
      d.line([[pier,y+3],[pier,base.y-7]],'#424753',3);
      d.line([[pier-11,y+4],[pier,y+18],[pier+13,y+4]],'#64616b',1.45);
    }
    d.poly([[x,y],[x+9,y-6],[end,y-6],[end,y],[end-5,y+6],[x+5,y+6]],'#78685c');
    d.line([[x,y+4],[x,y],[end,y],[end,y+4]],chalk,1.9);
    for(const a of short?[(x+end)/2-3]:[x+22,end-28]){
      d.line([[a,y+2],[a,y+7],[a+7,y+7],[a+7,y+2]],'#c38c65',1.4);
      d.line([[a+2,y+8],[a+2,y+13]],'#9b715f',1.35);
    }
  }
  // The cantilever's pale sill and both upright faces follow the solid collider.
  // The shallow arched recess behind the relic has no horizontal, walkable rim.
  function niche(d,n,cam,found,t) {
    const x=n.x1-cam, end=n.x2-cam, w=end-x, y=n.y, h=n.bottom-y, m=w/2;
    if(!visible(x+m,w/2+12))return;
    const g=local(d,x,y), gold='#eac27a';
    // A recessed return pier carries the block from behind the walking lane.
    // The duller stone also lets the gap beneath its bright near face read as a passage.
    const span=VesperPlay.level.platforms.find(f=>n.x1>=f.x1 && n.x2<=f.x2);
    if(span){
      const base=span.y-y-8;
      g.poly([[w-19,h-7],[w+7,h-17],[w+17,h-21],[w+17,base],[w+4,base],[w+4,h+10],[w-12,h+1]],'#373e4c');
      g.poly([[w+4,h+10],[w+10,h+7],[w+10,base],[w+4,base]],'#505160');
      g.line([[w+2,base-3],[w+17,base-3]],'#62616a',1.25);
      g.poly([[w-36,h-6],[w+6,h-20],[w+8,h-12],[w-2,h+3],[w-12,h+10]],'#474957');
    }
    const arch=[[9,-3],[9,-27],[14,-41],[m-12,-48],[m,-57],[m+12,-48],[w-14,-41],[w-9,-27],[w-9,-3]];
    g.poly(arch,'#3b414e');
    g.line(arch,'#65656a',2);
    g.poly([[17,-2],[17,-26],[22,-37],[m,-48],[w-22,-37],[w-17,-26],[w-17,-2]],'#282f3e');
    g.line([[20,-6],[20,-25],[24,-34],[m,-44],[w-24,-34]],'#4e515d',1);
    // Cold cut stone, a sloping upper face and two bands of wedge-shaped voussoirs.
    g.poly([[0,0],[6,-5],[w+5,-5],[w,0]],'#726c71');
    g.poly([[0,0],[w,0],[w,h],[0,h]],'#484552');
    g.poly([[3,10],[w-3,10],[w-3,23],[m+12,22],[m+7,27],[m-8,27],[m-12,22],[3,23]],'#55515c');
    g.poly([[9,29],[m,35],[w-9,29],[w-9,h-7],[m,h-2],[9,h-7]],'#3e3d4c');
    g.line([[6,25],[m,32],[w-6,25]],'#79717a',1.25);
    for(const dy of [40,57]){
      const joint=dy===40?m-9:m+11;
      g.line([[8,dy],[m,dy+5],[w-8,dy]],'#55505c',1);
      g.line([[joint,dy+3],[joint,dy+15]],'#514d59',1);
    }
    g.poly([[m-7,1],[m+7,1],[m+5,9],[m,12],[m-5,9]],'#8f8384');
    g.line([[0,h],[0,0],[w,0],[w,h]],chalk,1.8);
    g.line([[1,h],[w-1,h]],'#8b7f85',1.4);
    // A small bronze lozenge on each side suggests where a thrown spear can bite.
    for(const [edge,dir] of [[0,1],[w,-1]]){
      const k=h-6;
      g.poly([[edge,k-7],[edge+dir*6,k],[edge,k+7]],'#c39977');
      g.line([[edge+dir*2,k-19],[edge+dir*2,k-11],[edge+dir*7,k-6]],'#927975',1.25);
    }
    const cx=n.relicX-n.x1,cy=-23+Math.sin(t*2.7)*1.3;
    // A four-petalled pilgrim's badge rests in the recess. The socket remains when collected.
    g.line([[cx-7,-3],[cx-4,-6],[cx+4,-6],[cx+7,-3]],'#79716b',1.25);
    if(!found){
      const badge=local(d,n.relicX-cam,y+cy);
      const petal=[[0,-2],[-3,-7],[0,-12],[3,-7],[0,-2]];
      for(let i=0;i<4;i++){
        const a=i*Math.PI/2, c=Math.cos(a),s=Math.sin(a);
        const pet=petal.map(([u,v])=>[u*c-v*s,u*s+v*c]);
        badge.poly(pet,'#775f4c');badge.beam(pet,gold,1.4);
      }
      badge.disc(0,0,2.1,'#fbedd1');
    }
  }

  function stuckSpear(d,s,cam) {
    const wall=s.face===1?s.x2:s.x1;
    if(!visible(wall-cam,s.x2-s.x1+8))return;
    const late=Math.max(0,1-s.life/42);
    // Keep the entire walkable length visible as the tip works loose. Only the
    // copper binding, the edge light and two loose grains change towards expiry.
    const g=local(d,wall-cam,s.y,s.face), length=s.x2-s.x1;
    g.line([[-length,1.7],[1,1.7]],'#272a36',4.4);
    g.beam([[-length,0],[0,0]],'#a1e2d9',1.7,1-.48*late);
    g.poly([[-length+6,1],[-length,-3],[-length+11,0]],'#c87f76',1-.38*late);
    g.line([[-length+2,1.5],[-length+10,1.5]],'#ca9080',2.4,1-.38*late);
    for(const pos of [-42,-38,-34])
      g.line([[pos,-1.2],[pos+1.4,2.2]],'#ad8070',1.3,1-.38*late);
    g.line([[-5,1.7],[0,1.7],[3,1],[5,4]],'#deccad',1.3);
    if(late>0){
      for(const [i,colour] of [[0,'#c7aa91'],[1,'#a29791']]){
        const phase=(late*1.6+i*.43)%1;
        g.line([[-2-i*2,4+phase*12],[-3-i*2,5+phase*12]],colour,1.3,late*(1-phase));
      }
    }
  }
  function beacon(d,pos,cam,lit,finish,t) {
    if(!visible(pos.x-cam,48))return;
    const g=local(d,pos.x-cam,pos.y), gold=lit?'#ffe3a2':'#cfaa79';
    const h=finish?85:55;
    g.poly([[-20,0],[-15,-4],[6,-4],[12,0]],shadow);
    g.line([[-13,-1],[-13,-h+6],[-8,-h-2],[7,-h-2],[12,-h+7]],'#222c39',5.5);
    g.line([[-13,-1],[-13,-h+6],[-8,-h-2],[7,-h-2],[12,-h+7]],'#be9875',2);
    g.line([[-19,-1],[-16,-7],[-9,-7],[-6,-1]],'#9f8875',1.5);
    if(finish){
      const swing=lit?Math.sin(t*7)*2:0;
      g.line([[-5,-h+1],[8,-h+1],[8+swing,-h+10]],gold,1.3);
      const bell=[[3+swing,-h+11],[8+swing,-h+14],[13+swing,-h+11],[15+swing,-h+1+13],[16+swing,-h+23],[21+swing,-h+28],[-5+swing,-h+28],[swing,-h+22]];
      g.poly(bell,'#50424a');g.beam(closed(bell),gold,1.6);
      g.disc(8+swing,-h+31,2.1,gold);
      g.line([[12+swing,-h+29],[12,-37],[10,-28],[12,-26],[14,-28],[12,-32]],'#c7a77b',1.3);
    }else{
      const cage=[[3,-h+6],[9,-h+11],[7,-h+22],[3,-h+26],[-1,-h+22],[-3,-h+11]];
      g.line([[3,-h-2],[3,-h+6]],'#bea179',1.2);
      g.poly(cage,'#28303a');g.line(closed(cage),gold,1.65);
      if(lit){
        g.beam([[2,-h+20],[3,-h+12],[5,-h+18],[3,-h+22]],'#ffd184',2.2);
        g.beam([[3,-h-12],[3,-h-7]],'#ffe0a2',1.5);
      }
    }
  }
  function candle(d,c,cam,t) {
    if(!visible(c.x-cam,90))return;
    const g=local(d,c.x-cam,c.y,c.face);
    if(c.hp<=0){
      if(c.deadTicks<=0)return;
      const u=1-c.deadTicks/35;
      for(let i=0;i<11;i++){
        const dx=(i-5)*10*u, y=-26-Math.sin(Math.PI*u)*(18+(i*19%34))+26*u;
        g.line([[dx-2,y],[dx+2,y+(i%3)-1]],i%2?'#ffbf6a':'#d18a61',1.7,(1-u)**.65);
      }
      return;
    }
    const gait=Math.sin(t*9), bob=Math.abs(gait)*2.1, hurt=c.hurtTicks>0;
    const rim=hurt?'#ffecbb':'#f3aa75';
    g.poly([[-21,1],[-14,-1],[17,-1],[24,1],[14,3],[-15,3]],shadow);
    for (const k of [-1,1]){
      const foot=k*(9+gait*3), lift=Math.max(0,-k*gait)*4;
      g.line([[k*8,-15-bob],[foot-3,-8-lift],[foot,-2-lift],[foot+6,-1-lift]],k===1?'#e79276':'#9d7168',2.2);
    }
    // A low brass saucer carries the walking wax stump; the loose drip hangs over one eye.
    const wax=[[-13,-17-bob],[-14,-42-bob],[-12,-50-bob],[-4,-52-bob],[1,-49-bob],[7,-51-bob],[13,-48-bob],[13,-16-bob]];
    g.poly(wax,'#503c4a');g.beam(closed(wax),rim,1.8);
    if(c.hp===1)g.line([[-11,-37-bob],[-5,-31-bob],[-8,-29-bob],[2,-22-bob]],'#f8c298',1.25);
    g.line([[-13,-45-bob],[-9,-41-bob],[-7,-43-bob],[-6,-34-bob],[-3,-36-bob],[-2,-44-bob],[4,-43-bob],[6,-48-bob]],'#d59b83',1.45);
    g.line([[0,-32-bob],[4,-30-bob],[8,-32-bob]],rim,1.4);
    g.beam([[5,-32-bob],[8,-33-bob]],'#ffda89',1.8);
    g.line([[-19,-20-bob],[-16,-14-bob],[-10,-11-bob],[12,-11-bob],[19,-17-bob],[20,-20-bob]],rim,1.85);
    g.line([[-14,-19-bob],[-20,-24-bob],[-24,-22-bob],[-24,-17-bob],[-19,-16-bob]],'#c88c72',1.5);
    const sway=Math.sin(t*7)*2;
    g.line([[-1,-52-bob],[1,-57-bob]],'#e4a77d',1.4);
    const flame=[[1,-54-bob],[-4,-59-bob],[-2,-65-bob],[4+sway,-72-bob],[3+sway,-65-bob],[6,-62-bob],[5,-58-bob]];
    g.poly(flame,'#d8724c');g.beam(closed(flame),'#ffbd73',1.4);
    g.line([[1,-56-bob],[0,-60-bob],[2,-64-bob]],'#ffe8ac',1.7);
    if(hurt){
      const u=1-c.hurtTicks/18;
      for(let i=0;i<4;i++){const dx=16+i*7*u,y=-34-u*(i-1)*11;
        g.line([[dx,y],[dx+4,y+(1-i)]],'#ffe5a2',1.6,1-u);}
    }
  }
  function courier(d,s,cam,t){
    // Each half-stride is one of the simulation's 40 px footfalls.
    const p=s.player,g=local(d,p.x-cam,p.y,p.face), stride=80, phase=(p.distance/stride)%1;
    const pose=p.throwTicks/12,hand=[10+pose*17,-47+Math.cos(tau*phase)*3*(1-pose)+pose];
    VesperRunner(g,{x:0,y:0,phase,stride,throwPose:pose,hand,weapon:pose>.45?null:s.weapon,angle:s.weapon==='spear'?(p.grounded&&!p.vx?-.93:-.30):-.55,
      idle:p.grounded&&p.vx===0,airborne:!p.grounded,tuck:Math.min(1,Math.abs(p.vy)/7)}, {t,offset:()=>0});
    if(p.returnTicks>0){
      const u=1-p.returnTicks/26;
      for(let i=0;i<6;i++) {
        const x=(i-2.5)*(5+u*5),y=-2-(i*11%17)-u*17;
        g.line([[x,y],[x,y-4]],'#a8e7d2',1.35,1-u);
      }
    }
  }
  function draw(d,view) {
    const s=view.playState, scene=VesperPlay.level, cam=view.offset(1),t=s.ticks/60;
    VesperScenery(d,view);
    gutter(d,view,s);
    for(const p of scene.platforms)paving(d,p,cam);
    for(const p of scene.shelves)shelf(d,p,cam);
    niche(d,scene.niche,cam,s.nicheFound,t);
    for(const shaft of s.stuck)stuckSpear(d,shaft,cam);
    beacon(d,scene.checkpoint,cam,s.checkpoint>0,false,t);
    beacon(d,scene.finish,cam,s.finished,true,t);
    candle(d,s.candle,cam,t);
    if(!s.player.grounded){
      const p=[...scene.platforms,...scene.shelves, scene.niche,...s.stuck].filter(p=>s.player.x>=p.x1&&s.player.x<=p.x2&&p.y>=s.player.y)
        .sort((a,b)=>a.y-b.y)[0];
      if(p){const x=s.player.x-cam,h=p.y-s.player.y,w=Math.min(17,7+h*.09);
        d.poly([[Math.max(p.x1-cam,x-w),p.y+1],[x,p.y-.5],[Math.min(p.x2-cam,x+w),p.y+1],[x,p.y+2]],shadow,.6);}
    }
    courier(d,s,cam,t);
    for(const shot of s.shots)if(visible(shot.x-cam,50)){
      const x=shot.x-cam,f=shot.face;
      const spear=shot.kind==='spear',turn=f<0?Math.PI:0;
      d.line([[x-f*(spear?51:28),shot.y+1],[x-f*(spear?29:7),shot.y]],'#92c4c6',1,.65);
      VesperAction.weapon(d,shot.kind,x,shot.y,turn+(spear?0:f*shot.age*.23));
    }
    return 0;
  }
  globalThis.VesperPlayArt={draw};
})();
