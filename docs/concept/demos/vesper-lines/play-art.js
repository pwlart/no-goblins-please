// The Vesper Crossing. Stage positions are feet in the simulation's play plane.
// Only the narrow gutter and its silent residents belong to the rear arcade.
(() => {
  'use strict';
  const tau=Math.PI*2, stone='#494858', shadow='#182735', chalk='#c2c0a9';
  const visible=(x,extent=60)=>x+extent>=0 && x-extent<=1280;
  const closed=points=>[...points,points[0]];
  function local(d,x,y,face=1,s=1,tilt=0) {
    const cs=Math.cos(tilt), sn=Math.sin(tilt);
    const at=tilt?([u,v])=>[x+face*s*(u*cs-v*sn),y+s*(u*sn+v*cs)]
                 :([u,v])=>[x+face*s*u,y+s*v], path=p=>p.map(at);
    return {
      poly:(p,c,a)=>d.poly(path(p),c,a),
      line:(p,c,w=1,a)=>d.line(path(p),c,w*s,a),
      beam:(p,c,w=1,a)=>d.beam(path(p),c,w*s,a),
      disc:(u,v,r,c,a)=>d.disc(...at([u,v]),r*s,c,a)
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
    const cam=view.offset(.72), y=s.level.rearFloorY, w=126;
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
    for(const r of VesperPlay.critters(s.ticks/60,view.settings.critterDensity,s.level)){
      if(visible(r.x-cam,32))rat(d,r,r.x-cam);
    }
    for(let i=start;i<=end;i++){
      const x=i*w-cam+8;
      d.poly([[x-2,y+6],[x-2,y-13],[x+1,y-16],[x+3,y-13],[x+3,y+6]],'#3a4750');
      d.line([[x,y-10],[x+w*.48,y-6],[x+w,y-10]],'#59646b',1.2,.8);
    }
  }

  // Split every real span into stone bays. Arch rims never bridge an actual gap.
  function paving(d,p,cam,joinedLeft,joinedRight) {
    const left=p.x1-cam,right=p.x2-cam,y=p.y,base=y+14;
    if(right<0||left>1280)return;
    // A ground above the base stage is a ledge: its piers reach ledgeDepth below its top and end in a broken edge.
    const ledge=y<0,floor=ledge?y+ledgeDepth:562;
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
      if(ledge){
        d.poly([[x,base+100],[x+8,base+91],[x+8,floor],[x+5,floor-7],[x+3,floor-1],[x,floor-6]],'#343847');
        d.poly([[x+w-8,base+89],[x+w,base+94],[x+w,floor-6],[x+w-3,floor-1],[x+w-5,floor-7],[x+w-8,floor]],'#383a4b');
      }else{
        d.poly([[x,base+100],[x+8,base+91],[x+8,562],[x,562]],'#343847');
        d.poly([[x+w-8,base+89],[x+w,base+94],[x+w,562],[x+w-8,562]],'#383a4b');
      }
      d.poly([[x+w*.5-5,base+15],[x+w*.5+5,base+15],[x+w*.5+3,base+28],[x+w*.5,base+32],[x+w*.5-3,base+28]],'#837785');
    }
    // A continuous pale cut edge and upright end caps put the collision boundaries on the stone.
    d.poly([[left,y],[right,y],[right,base],[left,base]],stone);
    d.poly([[left,y],[left+(joinedLeft?0:12),y-8],[right,y-8],[right,y]],'#66616c');
    for(let x=left+35;x<right-8;x+=61){
      if(visible(x,15))d.line([[x,y-1],[x+8,y-7]],'#474552',1.15);
    }
    d.line([[left,y+5],[right,y+5]],'#766a71',1.3);
    d.line([[left,y+8],[right,y+8]],'#383947',1.1);
    d.line([[left,joinedLeft?y:y+9],[left,y],[right,y],[right,joinedRight?y:y+9]],chalk,1.9);
    for(const [x,side] of [[left,1],[right,-1]]){
      if(side===1?joinedLeft:joinedRight)continue;
      d.poly([[x,y+2],[x+13*side,y+2],[x+10*side,y+5],[x,y+5]],'#e4c397');
      d.line([[x+19*side,y+3],[x+22*side,y+3]],'#bb9c7d',1.8);
    }
  }
  // The ground that carries piers and posts is path ground; scenery never holds anything up.
  const floors=level=>VesperPlay.onPath(level.platforms).filter(f=>f.kind==='ground');
  function shelf(d,p,cam,level) {
    const x=p.x1-cam,end=p.x2-cam,y=p.y;
    if(end<0||x>1280)return;
    const base=floors(level).find(f=>p.x1>=f.x1 && p.x2<=f.x2);
    const short=end-x<64;
    // A shelf above the base stage has no post to a floor that lies a tower away.
    if(base&&(y>=0||base.y-y<=towerPost))for(const pier of short?[(x+end)/2]:[x+18,end-16]){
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
  function niche(d,n,cam,found,t,level) {
    const x=n.x1-cam, end=n.x2-cam, w=end-x, y=n.y, h=n.bottom-y, m=w/2;
    if(!visible(x+m,w/2+12))return;
    const g=local(d,x,y);
    // A recessed return pier carries the block from behind the walking lane.
    // The duller stone also lets the gap beneath its bright near face read as a passage.
    const span=floors(level).find(f=>n.x1>=f.x1 && n.x2<=f.x2);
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
    if(!n.badge)return;
    const cx=n.badge.x-n.x1,cy=-23+Math.sin(t*2.7)*1.3;
    // A four-petalled pilgrim's badge rests in the recess. The socket remains when collected.
    g.line([[cx-7,-3],[cx-4,-6],[cx+4,-6],[cx+7,-3]],'#79716b',1.25);
    if(!found)pilgrimBadge(d,n.badge.x-cam,y+cy);
  }
  // The bronze ring of the upward throw hangs in the air by a short chain. Nothing in the simulation reacts to it yet; it
  // is a target, centred on the entity's own x and y.
  function targetRing(d,pos,cam,t) {
    if(!visible(pos.x-cam,40))return;
    const g=local(d,pos.x-cam,pos.y,1,1,Math.sin(t*1.6+pos.x)*.05), bronze='#c39977', gilt='#e9be80';
    const rim=Array.from({length:16},(_,i)=>[14*Math.cos(i*tau/16),14*Math.sin(i*tau/16)]);
    g.line([[0,-14],[0,-60]],'#927975',1.4);
    for(const v of [-24,-34,-44,-54])g.line([[-1.6,v+3],[0,v-3],[1.6,v+3]],'#b99a7c',1.3);
    g.line([[-5,-60],[0,-64],[5,-60]],'#7d6f70',2);
    g.line(closed(rim),'#3a2f38',5.2);
    g.line(closed(rim),bronze,3.2);
    g.line(rim.slice(9,15),gilt,1.4);
  }
  function pilgrimBadge(d,x,y) {
    const badge=local(d,x,y), gold='#eac27a';
    const petal=[[0,-2],[-3,-7],[0,-12],[3,-7],[0,-2]];
    for(let i=0;i<4;i++){
      const a=i*Math.PI/2, c=Math.cos(a),s=Math.sin(a);
      const pet=petal.map(([u,v])=>[u*c-v*s,u*s+v*c]);
      badge.poly(pet,'#775f4c');badge.beam(pet,gold,1.4);
    }
    badge.disc(0,0,2.1,'#fbedd1');
  }

  // Parts drawn generically. Path parts are stone with a pale top edge. Back parts are darker scenery behind the
  // path, without a top edge. Front parts are partly transparent scenery over the courier.
  // The watch gallery, the bell gallery and the niche keep their own drawing in their own place.
  const floorY=562, frontAlpha=.5, ledgeDepth=160, towerPost=320;
  const tints={path:'#4a86ff',back:'#a0a0a0',front:'#b070f0'}, tintAlpha=.4;
  // Where the drawn stone of a part starts and ends: ground reaches the floor of the stage, a block its own bottom.
  // A ground whose top is above the base stage (y < 0) is a ledge and reaches ledgeDepth below its top, not the floor.
  const reach=(p,level)=>p.kind==='shelf'?[p.y,p.y+7]:[p.y,p.kind==='block'?p.bottom??p.y+level.capDepth:p.y<0?p.y+ledgeDepth:floorY];
  const special=(level,p)=>p===level.niche||p===level.watch?.gallery||!!level.belfry?.gallery.includes(p);
  function stoneBlock(d,p,cam,level) {
    const left=p.x1-cam,right=p.x2-cam,y=p.y,bottom=reach(p,level)[1];
    if(right<0||left>1280)return;
    d.poly([[left,y],[right,y],[right,bottom],[left,bottom]],stone);
    d.poly([[left,y],[left+12,y-8],[right,y-8],[right,y]],'#66616c');
    for(let x=left+35;x<right-8;x+=61){
      if(visible(x,15))d.line([[x,y-1],[x+8,y-7]],'#474552',1.15);
    }
    for(let v=y+8,row=0;v<bottom-4;v+=14,row++){
      d.line([[left,v],[right,v]],row?'#383947':'#766a71',1.1);
      for(let x=left+(row%2?37:0)+74;x<right-6;x+=74)d.line([[x,v],[x,Math.min(v+14,bottom)]],'#383947',1);
    }
    d.line([[left,bottom],[left,y],[right,y],[right,bottom]],chalk,1.9);
    d.line([[left+1,bottom],[right-1,bottom]],'#8b7f85',1.4);
  }
  function backPart(d,p,cam,level) {
    const left=p.x1-cam,right=p.x2-cam,[top,bottom]=reach(p,level);
    if(right<0||left>1280)return;
    if(p.kind==='shelf'){d.poly([[left,top],[right,top],[right-5,bottom-1],[left+5,bottom-1]],'#3f3b47');return;}
    d.poly([[left,top],[right,top],[right,bottom],[left,bottom]],'#2f3445');
    for(let v=top+14,row=0;v<bottom-4;v+=28,row++){
      d.line([[left,v],[right,v]],'#3a4054',1.1);
      for(let x=left+(row%2?55:20);x<right-6;x+=74)d.line([[x,v],[x,Math.min(v+28,bottom)]],'#3a4054',1);
    }
  }
  function frontPart(d,p,cam,level) {
    const left=p.x1-cam,right=p.x2-cam,[top,bottom]=reach(p,level);
    if(right<0||left>1280)return;
    if(p.kind==='shelf'){d.poly([[left,top],[right,top],[right-5,bottom-1],[left+5,bottom-1]],'#8a86a0',frontAlpha);return;}
    d.poly([[left,top],[right,top],[right,bottom],[left,bottom]],'#6d6a85',frontAlpha);
    for(let v=top+14;v<bottom-4;v+=28)d.line([[left,v],[right,v]],'#9a97b3',1.1,frontAlpha);
    d.line([[left,bottom],[left,top],[right,top],[right,bottom]],'#b3b0c8',1.5,frontAlpha);
  }
  // The tint lies over the parts of one layer, over the stone they draw. Path stone includes its pale top edge.
  function tintParts(d,level,layer,cam,keep=()=>true) {
    for(const p of VesperPlay.partsOf(level)){
      if(VesperPlay.layerOf(p)!==layer||!keep(p))continue;
      const left=p.x1-cam,right=p.x2-cam,[top,bottom]=reach(p,level),edge=layer==='path'?p.kind==='shelf'?6:8:0;
      if(right>=0&&left<=1280)d.poly([[left,top-edge],[right,top-edge],[right,bottom],[left,bottom]],tints[layer],tintAlpha);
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
  // The belfry's ironwork sits behind the courier. Only the pale deck and its
  // leading shoe are walkable. Both follow the simulation's extending surface.
  function bridgeWorks(d,cam,s,b) {
    const {bridge,chime}=b, left=bridge.x1-cam,right=bridge.x2-cam,y=bridge.y;
    if(right<-55||left>1360)return;
    const g=local(d,left,y), deck=VesperPlay.bridgeSurface(s);
    const reach=deck?deck.x2-deck.x1:0,opened=s.bridgeTicks/b.openTicks;
    const tip=chime.x-bridge.x1,h=chime.y-y;
    const iron='#343945',brace='#80736f',bronze='#b18b67',gilt='#f4c985';
    const wheel=(cx,cy,r,a)=>{
      const rim=Array.from({length:12},(_,i)=>[cx+r*Math.cos(i*tau/12),cy+r*Math.sin(i*tau/12)]);
      g.poly(rim,'#41404c');g.line(closed(rim),bronze,1.85);
      for(let i=0;i<6;i++){
        const angle=i*tau/6+a;
        g.line([[cx,cy],[cx+Math.cos(angle)*(r-2),cy+Math.sin(angle)*(r-2)]],brace,1.4);
      }
      g.disc(cx,cy,2.1,'#c3a78a');
    };
    // A counterweighted jib carries the chime over empty air, in easy throwing range.
    g.poly([[-62,0],[-45,-145],[-31,-145],[-28,-5],[-42,-2]],iron);
    g.poly([[-42,-2],[-39,-132],[-32,-140],[-28,-5]],'#54505a');
    g.line([[-58,-2],[-44,-140],[tip-3,-112],[tip,-106]],brace,2.3);
    g.line([[-49,-5],[-34,-91],[tip-2,-109]],'#635b63',3.3);
    g.line([[-46,-113],[tip-4,-107]],'#494757',5);
    g.line([[-45,-138],[-18,-112],[1,-124],[23,-109],[38,-115],[55,-106],[tip,-111]],brace,1.85);
    for(const xx of [-55,-27])g.line([[xx-4,-1],[xx-2,-7],[xx+6,-7],[xx+9,-1]],'#9a8b7b',1.45);
    const weight=-64+opened*42;
    g.line([[-53,weight],[-53,-130],[-40,-143],[tip-3,-116],[tip,-110]],'#b99a7c',1.2);
    g.line([[-50,weight],[-50,-129]],'#6c6063',1.5);
    g.poly([[-61,weight],[-50,weight-3],[-44,weight+1],[-45,weight+18],[-60,weight+18]],'#60555b');
    g.line([[-61,weight],[-61,weight+17],[-45,weight+17]],bronze,1.55);
    g.line([[-59,weight+7],[-46,weight+7]],brace,2.2);
    wheel(-41,-130,13,opened*tau*.8);wheel(tip,-110,7,-opened*tau*.8);
    // The trigger has a concentric face and split lips. Once struck it hangs
    // cocked off its socket instead of presenting the same shootable target.
    const nod=s.bridgeTicks?(.62*Math.sin(opened*3.1*Math.PI)*(1-opened)+.39*opened):0;
    const lift=s.bridgeTicks?13*opened:0;
    g.line([[tip,-102],[tip,h-18-lift]],bronze,1.65);
    const bell=local(d,left+tip,y+h-17-lift,1,1,nod);
    const shell=[[-3,0],[-10,7],[-11,19],[-14,25],[-19,29],[-18,33],[18,33],[19,29],[14,25],[11,19],[10,7],[3,0]];
    bell.poly(shell,'#5d4947');bell.beam(closed(shell),gilt,1.95);
    bell.poly([[-9,9],[-6,5],[-3,5],[-4,22],[-10,26]],'#9b755a');
    bell.line([[-16,29],[16,29]],'#fbe5b6',1.7);
    bell.line([[0,33],[0,38]],bronze,1.6);bell.disc(0,39,2.8,gilt);
    if(!s.bridgeTicks){
      bell.line([[0,9],[7,15],[0,22],[-7,15],[0,9]],gilt,1.65);
      bell.disc(0,15,2,'#ffecbf');
    }else{
      bell.line([[-6,16],[-1,20],[7,10]],gilt,1.85);
      if(opened<.9)for(const k of [-1,1]){
        const r=22+opened*23;
        bell.line([[k*(r-3),5],[k*r,13],[k*r,20],[k*(r-3),26]],gilt,1.55,(1-opened)**.7);
      }
    }
    const length=bridge.x2-bridge.x1;
    g.poly([[length-3,3],[length+14,3],[length+12,22],[length+2,28],[length-3,19]],iron);
    g.line([[length-2,5],[length+10,5],[length+10,12]],bronze,2);
    // Stowed girders are visible below the launch bank, never across the opening.
    for(let i=0;i<3;i++)g.line([[-78+i*6,7+7*i],[-10,7+7*i],[-5,4+7*i]],brace,2);
    if(!deck)return;
    g.poly([[0,0],[reach,0],[reach,8],[0,8]],'#625554');
    for(let u=0;u<reach;u+=31){
      const w=Math.min(31,reach-u);
      g.poly([[u,8],[u+w,8],[u+w,21],[u,21]],'#303542');
      g.line([[u,10],[u+w/2,20],[u+w,10]],'#968073',1.55);
      g.line([[u,6],[u+Math.min(w,4),2]],'#a9957d',1);
    }
    g.line([[0,21],[reach,21],[reach,2]],bronze,2.25);
    g.line([[0,0],[reach,0]],chalk,2.2);
    const w=Math.min(9,reach);
    g.poly([[reach-w,0],[reach,0],[reach,8],[reach-w,12]],'#e4bb83');
  }

  function carillon(d,pos,cam,lit,t) {
    if(!visible(pos.x-cam,70))return;
    const g=local(d,pos.x-cam,pos.y), swing=lit?Math.sin(t*7):0;
    for(const k of [-1,1]){
      g.poly([[k*42,0],[k*37,-124],[k*30,-125],[k*33,-5],[k*29,0]],'#3f4050');
      g.line([[k*40,-3],[k*35,-125],[k*27,-130],[0,-149]],'#a8978b',1.8);
      g.line([[k*34,-84],[k*22,-109],[0,-123]],'#807582',1.7);
      const x=k*23;
      g.line([[x,-130],[x,-115]],'#a48b77',1.2);
      const lip=x+2*k*swing;
      g.poly([[x-3,-115],[x+3,-115],[lip+4,-106],[lip+8,-102],[lip-8,-102],[lip-4,-106]],'#867163');
      g.line([[lip-7,-102],[lip+7,-102]],'#edc78d',1.6);
      g.disc(lip,-99,1.8,'#ccb997');
    }
    g.line([[-38,-125],[0,-146],[38,-125]],'#5c5967',3.4);
    g.poly([[-4,-148],[0,-159],[4,-148],[0,-144]],'#d2b998');
    beacon(d,pos,cam,lit,true,t);
  }

  function bellGallery(d,p,cam,level) {
    const l=p.x1-cam,r=p.x2-cam,y=p.y;
    if(l>1280||r<0)return;
    for(const u of [p.x1+15,p.x2-15]){
      const foot=floors(level).find(f=>u>=f.x1&&u<=f.x2);
      if(!foot)continue;
      const x=u-cam;
      d.line([[x,y+5],[x,foot.y-7]],'#474957',3);
      d.line([[x-12,y+6],[x,y+24],[x+12,y+6]],'#82716e',1.6);
      if(foot.y-y>110)d.line([[x-2,y+49],[x+2,y+58],[x-2,y+66]],'#796969',1.1);
    }
    d.poly([[l,y],[l+5,y-5],[r,y-5],[r,y],[r-5,y+7],[l+5,y+7]],'#6d5f60');
    for(let u=l+8;u<r-10;u+=21)d.line([[u,y+2],[u+7,y+6],[u+15,y+2]],'#b1947c',1.35);
    d.line([[l,y+3],[l,y],[r,y],[r,y+3]],chalk,1.9);
  }
  function bellToken(d,pos,cam,found,t) {
    if(!visible(pos.x-cam,35))return;
    const g=local(d,pos.x-cam,pos.y),y=-26+Math.sin(t*2.7)*1.5;
    g.line([[-11,-2],[-8,-5],[8,-5],[11,-2]],'#b99a7e',1.7);
    if(found)return;
    // A small winged bell, unlike the flower-shaped pilgrim's badge.
    for(const k of [-1,1]){
      g.line([[4*k,y+4],[14*k,y-2],[19*k,y-10],[10*k,y-7],[7*k,y-5]],'#f3c477',1.65);
      g.line([[9*k,y+1],[14*k,y-4]],'#a98771',1.1);
    }
    const bell=[[-3,y-10],[-5,y-7],[-6,y],[-9,y+5],[9,y+5],[6,y],[5,y-7],[3,y-10]];
    g.poly(bell,'#81634e');g.beam(closed(bell),'#ffe0a2',1.9);g.disc(0,y+7,2.2,'#ffebbc');
  }

  // The pendant hangs over the west end of the watch walk. Its split ring visibly
  // swings after a hit, even with afterglow and sound both off.
  function watchWalk(d,w,cam,s) {
    const {gallery:p,chime:c}=w;
    const x=p.x1-cam, end=p.x2-cam;
    if(end<-50||x>1370)return;
    const y=p.y;
    d.poly([[x,y],[x+5,y-5],[end,y-5],[end,y],[end-5,y+9],[x+5,y+9]],'#53545b');
    for(let i=8;i<end-x-8;i+=25)d.line([[x+i,y+7],[x+i+5,y+4],[x+i+7,y+1]],'#9a8b76',1.45);
    for(let i=20;i<end-x;i+=74){
      d.line([[x+i-5,y+5],[x+i,y+15],[x+i+5,y+5]],'#b69b79',1.35);
      d.line([[x+i,y+15],[x+i,y+19]],'#897c71',1.1);
    }
    d.line([[x,y+4],[x,y],[end,y],[end,y+4]],chalk,1.9);
    // The openings leave a clear view of the patrol walking beneath the boards.
    for(const k of [x+12,end-12]){
      d.line([[k,y+9],[k,y+74]],'#454653',3.2);
      d.line([[k-9,y+8],[k,y+26],[k+9,y+8]],'#7d6f70',1.65);
    }
    const cx=c.x-cam, cy=c.y;
    d.line([[cx-24,y-5],[cx-24,cy-39],[cx-20,cy-47],[cx+6,cy-47],[cx+10,cy-43]],'#555360',3.2);
    d.line([[cx-24,cy-18],[cx-5,cy-43],[cx+7,cy-44]],'#8b7b76',1.6);
    const age=s.watchChimeTick===null?Infinity:(s.ticks-s.watchChimeTick)/60;
    const swing=age<1.6?Math.cos(age*20)*Math.exp(-age*3.1)*.49:0;
    const g=local(d,cx,cy-41,1,1,swing);
    g.line([[0,-3],[0,21],[0,28]],'#b7a089',1.6);
    const ring=[[-2,27],[-9,31],[-13,39],[-13,45],[-8,52],[-3,55],[-3,51],[-7,47],[-8,40],[-4,34],[1,32],[8,37],[9,44],[5,50],[2,51],[2,55],[9,51],[14,45],[14,38],[9,30],[2,27]];
    g.poly(ring,'#725845');g.beam(closed(ring),'#e9be80',1.65);
    g.line([[0,32],[0,41]],'#a58165',1.3);g.disc(0,43,2.4,'#ffdea2');
    if(age<.4)for(const k of [-1,1]){
      const r=17+age*38;
      g.line([[k*(r-3),34],[k*r,39],[k*r,45],[k*(r-3),50]],'#fbe5be',1.7,1-age/.4);
    }
    if(s.practiceWatch){
      const xx=w.exit.x-cam;
      for(const u of [-7,1])d.line([[xx+u-2,y-14],[xx+u+4,y-10],[xx+u-2,y-6]],'#cce5cb',1.75);
    }
  }

  // The split brackets sit at the locked world position. They close steadily, with no flash.
  function diveMark(d,b,cam,scene) {
    if(b.phase!=='windup' && b.phase!=='dive')return;
    const x=b.targetX-cam;
    const floor=VesperPlay.onPath([...scene.platforms,...VesperPlay.shelvesOf(scene)]).filter(p=>p.x1<=b.targetX&&b.targetX<=p.x2&&p.y>=b.targetY)
      .sort((a,b)=>a.y-b.y)[0];
    const u=b.phase==='windup'?Math.min(1,b.ticks/scene.roost.windupTicks):1;
    const r=31-9*u,gold='#ffbc86';
    if(floor) {
      // If the player locked the dive over a gap, there is no paving to mark.
      const g=local(d,x,floor.y), l=Math.max(-26,floor.x1-b.targetX), h=Math.min(26,floor.x2-b.targetX);
      g.poly([[l,0],[l*.55,-3],[h*.55,-3],[h,0],[h*.55,2],[l*.55,2]],'#382e38',.84);
      for(const k of [-1,1]){
        const end=b.targetX+k*(r+8);
        if(end<floor.x1||end>floor.x2)continue;
        const bracket=[[k*(r+8),-5],[k*r,-1],[k*(r+8),3]];
        g.line(bracket,'#432c38',4.4);g.beam(bracket,gold,2.1);
        g.line([[k*(r-5),-1],[k*(r-11),-1]],'#ed9573',1.45);
      }
    }
    const sight=local(d,x,b.targetY);
    for(const k of [-1,1])sight.line([[k*12,-5],[k*6,0],[k*12,5]],'#ffc99e',1.75,.95);
  }

  function gargoyle(d,b,cam,t,roost) {
    if(!visible(b.x-cam,86))return;
    const st=b.phase, tilt=st==='dive'?.7-.45*Math.min(1,b.ticks/roost.diveTicks):0;
    const g=local(d,b.x-cam,b.y,b.face,1,tilt);
    if(st==='dead'){
      const u=Math.min(1,b.ticks/30);
      if(u<1)for(let i=0;i<9;i++){
        const a=i*2.39,dx=Math.cos(a)*(10+26*u),dy=Math.sin(a)*(8+22*u)+24*u*u;
        g.poly([[dx-2,dy],[dx+1,dy-3],[dx+4,dy+2]],i%2?'#ccb7be':'#827888',1-u);
      }
      return;
    }
    const still=st==='statue'||st==='spent', wind=st==='windup', dive=st==='dive';
    const wake=st==='wake'?Math.min(1,b.ticks/roost.wakeTicks):1;
    const crank=wind?Math.min(1,b.ticks/10):0;
    const recover=st==='recover', flap=st==='rise'||st==='wake'?Math.sin(t*13):0;
    const rim=b.hurtTicks>0?'#ffe9c2':still?'#a09aa8':'#ddbec7';
    const rock=still?'#4c4a59':'#554659', bright='#ffbf78', dark='#252b3b';
    // Three graven wing fingers open like a fan. At full draw they hold still until release.
    const flight=.48+.18*flap;
    const spread=still?.1:wind?.62+.38*crank:dive?.16:recover?.22:.1+wake*(flight-.1);
    function wing(far) {
      const w=far?.72:1;
      const root=far?[4,-6]:[-6,-7];
      const joint=[root[0]-(5+14*spread)*w,root[1]-(9+18*spread)*w];
      const outer=[root[0]-(18+29*spread)*w,root[1]-(12+23*spread)*w];
      const tip=[outer[0]-7*w,outer[1]+(4+10*spread)*w];
      const inner=[root[0]-(11+12*spread)*w,root[1]-(4+6*spread)*w];
      const bend=[outer[0]+5*w,outer[1]+(1+5*spread)*w];
      const scallop=[root[0]-(14+20*spread)*w,root[1]-(5+9*spread)*w];
      // The far wing is seen above the head in three-quarter view.
      const place=([x,y])=>far?[4-(x-4)*.68,y-2]:[x,y];
      const pts=[root,joint,outer,tip,bend,scallop,[scallop[0]+5*w,scallop[1]-4*w],inner,[inner[0]+5*w,inner[1]-3*w],root].map(place);
      g.poly(pts,far?'#494758':still?'#585463':'#6b4c69');
      g.line(pts,far?'#898392':rim,far?1.35:1.75);
      g.line([outer,joint,scallop].map(place),still?'#88818e':'#c495ad',1.15);
    }
    wing(true);
    // A broad warty skull over a pendulous throat and two folded jumping legs.
    const dip=dive?7:wind?2:recover?4:0, heel=still||recover?18:dive?-4:12;
    const rear=[[-11,1],[-20,4],[-22,10],[-17,13],[-22,heel],[-29,heel]];
    g.line(rear,dark,5.4);g.line(rear,'#928593',2.45);
    const back=[[-20,5],[-19,-2],[-15,-8],[-15,-14],[-10,-11],[-8,-17],[-4,-13],
      [0,-17],[4,-12],[10,-12],[13,-6],[13,7],[6,13],[-7,13],[-15,10]];
    g.poly(back,rock);g.line(closed(back),rim,1.6);
    wing(false);
    const throat=[[0,-2+dip],[14,-4+dip],[21,1+dip],[18,10+dip],[11,14+dip],[3,12+dip],[-2,7+dip]];
    g.poly(throat,still?'#585461':'#715667');g.line(closed(throat),still?'#8b8492':'#c9a8b2',1.35);
    if(!still)for(const [x,y] of [[5,5],[10,8],[14,4]])g.disc(x,y+dip,1,'#d59b79');
    const head=[[-4,-6+dip],[0,-13+dip],[4,-18+dip],[9,-14+dip],[14,-17+dip],[18,-11+dip],
      [23,-9+dip],[25,-4+dip],[22,0+dip],[13,-1+dip],[5,1+dip],[-1,-1+dip]];
    g.poly(head,rock);g.line(closed(head),rim,1.75);
    g.line([[5,-10+dip],[10,-12+dip],[16,-11+dip]],dark,3.8);
    if(still)g.line([[8,-10+dip],[13,-11+dip]],'#827b85',1.35);
    else g.beam([[8,-10+dip],[13,-11+dip]],bright,2.4,.65+.35*wake);
    g.line([[8,-3+dip],[15,-4+dip],[23,-3+dip]],dark,1.3);
    const toe=dive?24:still||recover?18:13;
    const fore=[[0,3],[6,6],[9,toe-3],[16,toe-2],[19,toe]];
    g.line(fore,dark,5.2);g.line(fore,rim,2.05);
    g.line([[10,toe-3],[13,toe+1],[18,toe+2]],rim,1.3);
    const thigh=[[-15,0],[-9,-1],[-5,4],[-8,10],[-13,11],[-10,heel-2],[-4,heel-1]];
    g.line(thigh,dark,5.2);g.line(thigh,rim,2.2);
    if(b.hp<3)g.line([[-10,-4],[-5,-1],[-7,2],[-4,4]],'#e3bbc0',1.15);
    if(dive){
      // Streaks point back along the sloping entry; stay clear of both the head and the target.
      g.line([[-20,-13],[-34,-24]],'#b39eae',1.45,.75);
      g.line([[-29,-15],[-43,-26]],'#9c899d',1.05,.55);
    }
  }
  function courier(d,s,cam,t){
    const p=s.player,g=local(d,p.x-cam,p.y,p.face), stride=p.crouched?36:p.sneaking?48:80;
    const phase=(p.distance/stride)%1, pose=p.throwTicks/12;
    const up=pose>0?p.throwAim==='up':p.aimUp;
    const chest=p.crouched?-22:p.sneaking?-41:-46;
    const resting=up?[10,chest-13]:[10,chest-1+Math.cos(tau*phase)*(p.sneaking||p.crouched?1:3)];
    const release=up?[0,(p.crouched?-22:-46)-27]:[27,p.throwAim==='low'?-22:-46];
    const hand=resting.map((v,i)=>v+(release[i]-v)*pose);
    VesperRunner(g,{x:0,y:0,phase,stride,throwPose:pose,hand,weapon:pose>.45?null:s.weapon,
      angle:up?-Math.PI/2:p.crouched?-.10:s.weapon==='spear'?(p.grounded&&!p.vx?-.93:-.30):-.55,
      crouched:p.crouched,sneaking:p.sneaking&&p.grounded,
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
    const s=view.playState, scene=s.level, cam=view.offset(1),rear=view.offset(.72),t=s.ticks/60;
    const scenery=layer=>VesperPlay.partsOf(scene).filter(p=>VesperPlay.layerOf(p)===layer&&!special(scene,p));
    // The vertical camera. A layer takes its share (view.offsetY), set before it is drawn; a view with a camera of 0 calls nothing.
    // On a level with a top, parts whose stone lies wholly above or below the view are skipped. A level without one draws every part as it always did.
    const raise=f=>{const dy=view.offsetY?-view.offsetY(f):0;if(dy)d.shift(dy);};
    const tallLevel=VesperPlay.topOf(scene)<0;
    const keep=f=>p=>{if(!tallLevel)return true;const dy=view.offsetY?view.offsetY(f):0;const [top,bottom]=reach(p,scene);return bottom-dy>=-40&&top-8-dy<=600;};
    VesperScenery(d,view);
    raise(.72);
    gutter(d,view,s);
    // Back parts stand behind the path and move with the rear gallery.
    for(const p of scenery('back').filter(keep(.72)))backPart(d,p,rear,scene);
    if(view.tint)tintParts(d,scene,'back',rear,keep(.72));
    raise(1);
    const onView=keep(1);
    const grounds=scene.platforms.filter(p=>p.kind==='ground'&&VesperPlay.layerOf(p)==='path');
    for(const p of VesperPlay.onPath(scene.platforms)){
      if(s.practiceToad&&p.x1>=s.compiled.toadSpan.x2||!onView(p))continue;
      if(p.kind==='block'){stoneBlock(d,p,cam,scene);continue;}
      const i=grounds.indexOf(p),a=grounds[i-1],b=grounds[i+1];
      paving(d,p,cam,a?.x2===p.x1&&a.y===p.y,
        b?.x1===p.x2&&b.y===p.y&&!(s.practiceToad&&p.id===scene.roost.span));
    }
    for(const p of VesperPlay.shelvesOf(scene)){
      if(!onView(p))continue;
      if(p===scene.watch?.gallery)watchWalk(d,scene.watch,cam,s);
      else if(scene.belfry?.gallery.includes(p))bellGallery(d,p,cam,scene);
      else if(VesperPlay.layerOf(p)==='path')shelf(d,p,cam,scene);
    }
    if(scene.belfry)bridgeWorks(d,cam,s,scene.belfry);
    for(const b of s.compiled.badges){
      const found=s.found.includes(b.id);
      if(b.look==='ringer')bellToken(d,b,cam,found,t);
      else if(b.id!==scene.niche?.badge?.id&&!found&&visible(b.x-cam,35))pilgrimBadge(d,b.x-cam,b.y-23+Math.sin(t*2.7)*1.3);
    }
    if(scene.niche)niche(d,scene.niche,cam,s.found.includes(scene.niche.badge?.id),t,scene);
    if(view.tint)tintParts(d,scene,'path',cam,onView);
    for(const shaft of s.stuck)stuckSpear(d,shaft,cam);
    for(const ring of scene.entities.filter(e=>e.type==='ring'))targetRing(d,ring,cam,t);
    for(const [i,l] of s.compiled.lanterns.entries())
      beacon(d,l,cam,s.checkpoint>i||(s.finished&&l.id===scene.belfry?.lantern),l.look==='bell',t);
    for(const bell of s.compiled.bells)carillon(d,bell,cam,s.finished,t);
    for(const m of s.monsters)VesperMonsters[m.card].draw(d,m,cam,t);
    if(scene.roost){diveMark(d,s.toad,cam,scene);gargoyle(d,s.toad,cam,t,scene.roost);}
    if(!s.player.grounded){
      const deck=VesperPlay.bridgeSurface(s);
      const p=[...VesperPlay.onPath(VesperPlay.partsOf(scene)),...s.stuck,...(deck?[deck]:[])].filter(p=>s.player.x>=p.x1&&s.player.x<=p.x2&&p.y>=s.player.y)
        .sort((a,b)=>a.y-b.y)[0];
      if(p){const x=s.player.x-cam,h=p.y-s.player.y,w=Math.min(17,7+h*.09);
        d.poly([[Math.max(p.x1-cam,x-w),p.y+1],[x,p.y-.5],[Math.min(p.x2-cam,x+w),p.y+1],[x,p.y+2]],shadow,.6);}
    }
    courier(d,s,cam,t);
    // Front parts are scenery over the courier.
    for(const p of scenery('front').filter(onView))frontPart(d,p,cam,scene);
    if(view.tint)tintParts(d,scene,'front',cam,onView);
    for(const shot of s.shots)if(visible(shot.x-cam,50)){
      const x=shot.x-cam,f=shot.face;
      const spear=shot.kind==='spear',turn=shot.up?-Math.PI/2:f<0?Math.PI:0;
      if(shot.up)d.line([[x,shot.y+(spear?51:28)],[x,shot.y+(spear?29:7)]],'#92c4c6',1,.65);
      else
      d.line([[x-f*(spear?51:28),shot.y+1],[x-f*(spear?29:7),shot.y]],'#92c4c6',1,.65);
      VesperAction.weapon(d,shot.kind,x,shot.y,turn+(spear?0:f*shot.age*.23));
    }
    if(view.cameraY)d.shift(0);
    return 0;
  }
  // The drawing helpers the monster cards share.
  globalThis.VesperPlayArt={draw,kit:{local,visible,closed,shadow,gargoyle,diveMark,pilgrimBadge,carillon}};
})();
