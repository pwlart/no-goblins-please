// The Vesper Crossing. Original geometry, drawn in a 1280 × 560 stage.
// Each plane has its own travel; forms are built from convex faces. A few
// returning faces carry a slightly different depth on their rear vertices.
(() => {
  'use strict';
  const layers = [], TAU = Math.PI * 2;
  const point = (cx, cy, r, a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  // Move the drawing by this layer's share of the vertical camera. With a camera of 0 nothing is called and no vertex is touched.
  const lift = (draw, v, factor) => { const dy = v.offsetY ? -v.offsetY(factor) : 0; if (dy) draw.shift(dy); };
  function layer(depth, paint, anchor = 0) {
    const shapes = [];
    function add(kind, path, colour, width, opacity) {
      // A paired swatch allows a film landmark to recede behind the playable plane.
      const [film, play] = Array.isArray(colour) ? colour : [colour, colour];
      shapes.push({kind, path, colour:film, playColour:play, width, opacity,
        left: Math.min(...path.map(p => p[0])), right: Math.max(...path.map(p => p[0])),
        screen: path.map(([x, y]) => [x, y])});
    }
    const g = {
      p: (path, col, a = 1) => add('poly', path, col, 0, a),
      l: (path, col, w = 1, a = 1) => add('line', path, col, w, a),
      b: (path, col, w = 1, a = 1) => add('beam', path, col, w, a),
      box: (x, y, w, h, col, a = 1) => add('poly', [[x,y],[x+w,y],[x+w,y+h],[x,y+h]], col, 0, a)
    };
    paint(g);
    layers.push((draw, v) => {
      lift(draw, v, depth);
      // An eastern landmark can keep its local perspective when parallax is switched off.
      const cam = v.offset(depth) + (v.depth ? anchor*(1-depth) : 0), relief = v.offset(1) - v.offset(0);
      for (const s of shapes) {
        if (s.right - cam < -32 || s.left - cam > 1312) continue;
        for (let i=0; i<s.path.length; ++i) {
          const p = s.path[i];
          s.screen[i][0] = p[0] - cam - (p[2] || 0) * relief;
        }
        const tone = v.mode === 'play' ? s.playColour : s.colour;
        if (s.kind === 'poly') draw.poly(s.screen, tone, s.opacity);
        else draw[s.kind](s.screen, tone, s.width, s.opacity);
      }
    });
  }
  // Fill the vertical strips below a skyline without a concave triangle fan.
  function bank(g, ridge, floor, colours) {
    for (let i=1; i<ridge.length; ++i) {
      const a = ridge[i-1], b = ridge[i];
      g.p([a,b,[b[0],floor],[a[0],floor]],colours[(i-1)%colours.length]);
    }
  }
  function lancet(g, x,y,w,h, col) {
    g.p([[x,y+h],[x,y+w*.65],[x+w*.5,y],[x+w,y+w*.65],[x+w,y+h]], col);
  }

  layer(.045, g => {
    const x=320, y=105, r=28;
    const ring = Array.from({length:48}, (_,i) => point(x,y,r,TAU*i/48));
    g.p(ring,'#8894b1',.19);
    // A slim illuminated crescent shares the exact outer limb with the disc.
    for(let i=0;i<32;++i) {
      const at = (j, inside) => {
        const a = -.63 * Math.PI + 1.18 * Math.PI * j/32;
        const bend = inside ? 5.3 * Math.sin(Math.PI * j/32) : 0;
        return point(x,y,r-bend,a);
      };
      g.p([at(i,false),at(i+1,false),at(i+1,true),at(i,true)],'#dfdabd',.94);
    }
    g.l(ring.concat([ring[0]]),'#a2b3c2',.7,.58);
  });

  // Distant scree and a snow line. Large quiet facets leave the skyline legible.
  layer(.13,g=>{
    const ridge=[[-340,300],[-150,240],[20,293],[148,215],[210,231],[341,151],
      [400,186],[449,170],[526,231],[597,194],[681,207],[782,138],[843,183],
      [948,156],[1073,236],[1159,198],[1238,215],[1383,151],[1582,230],[1800,183],[1914,220],[2050,154],[2120,201],[2260,236],[2330,198],[2434,159],[2510,205],[2634,174],[2810,224],[2990,197],[3135,221],[3230,170],[3312,196],[3420,166],[3550,211],[3660,192],[3820,225],[4020,158],[4150,213],[4280,197],[4380,217],[4520,159],[4640,195],[4860,180],[5050,222]];
    bank(g,ridge,418,['#343b59']);
    const faces=[
      [[148,215],[171,251],[105,282]],[[341,151],[328,181],[292,211],[210,231]],
      [[341,151],[400,186],[390,226]],[[449,170],[448,197],[403,234]],
      [[597,194],[624,232],[553,242]],[[782,138],[756,183],[690,220]],
      [[782,138],[843,183],[887,228]],[[948,156],[933,198],[871,229]],
      [[1159,198],[1134,241],[1073,236]],[[1383,151],[1342,216],[1290,232]]
    ];
    faces.forEach((f,i)=>g.p(f, i%3===0?'#47506c':i%3===1?'#535773':'#41445f'));
    [[[314,167],[341,151],[360,162]],[[753,158],[782,138],[803,153]],
     [[929,161],[948,156],[961,165]],[[1351,167],[1383,151]]]
      .forEach(path=>g.l(path,'#9394a6',1,.67));
  });

  layer(.24,g=>{
    const ridge=[[-300,309],[-124,270],[82,286],[144,269],[226,282],[337,252],[461,274],
      [541,253],[694,282],[762,255],[856,266],[960,236],[1044,266],[1123,250],
      [1217,267],[1384,226],[1510,244],[1700,220],[1920,265],[2090,242],[2330,263],[2490,229],[2638,250],[2810,236],[2980,260],[3110,231],[3250,258],[3380,218],[3480,239],[3710,228],[3900,260],[4100,235],[4340,255],[4510,229],[4700,252],[5010,227]];
    bank(g,ridge,432,['#2d374f']);
    [[-124,270,82,286],[337,252,461,274],[541,253,694,282],
      [960,236,1044,266],[1384,226,1510,244]].forEach(([x,y,u,w])=>{
      g.p([[x,y],[u,w],[x+38,y+31]],'#394158');
    });
  });

  // The host monastery across the water. Roofs break the ridge in groups.
  layer(.37,g=>{
    bank(g,[[-320,346],[-100,316],[135,339],[300,321],[451,347],[678,319],[788,333],
      [1000,308],[1190,338],[1420,314],[1710,326],[1910,314],[2080,333],[2330,321],[2505,343],[2660,315],[2810,338],[3130,318],[3390,341],[3650,311],[3970,328],[4160,315],[4440,339],[4680,319],[5040,329]],461,['#283547']);
    function house(x,y,w,h) {
      const e=y-h, crown=e-w*.24;
      g.p([[x,e],[x+w*.49,crown],[x+w,e],[x+w,y],[x,y]],'#263143');
      g.p([[x+w*.49,crown],[x+w*.8,crown-4],[x+w+21,e-5],[x+w,e]],'#41435b');
      g.p([[x+w,e],[x+w+21,e-5],[x+w+21,y-7],[x+w,y]],'#1b2b3e');
      for(let j=12;j<w-8;j+=15) lancet(g,x+j,e+8,3,11,'#536071');
    }
    function spire(x,base,w,h) {
      const crown=base-h, roof=crown+h*.35;
      g.box(x-w*.5,roof,w,base-roof,'#253044');
      g.p([[x-w*.72,roof+2],[x,crown],[x+w*.68,roof+2]],'#3f425d');
      g.p([[x,crown],[x+w*.68,roof+2],[x+w*.19,roof-4]],'#596075');
      g.box(x-w*.57,roof+8,w*1.14,3,'#485168');
      lancet(g,x-w*.25,roof+13,w*.14,h*.135,'#657182');
      lancet(g,x+w*.08,roof+13,w*.14,h*.135,'#555d6c');
    }
    house(60,343,133,45); spire(48,344,23,104); spire(206,342,17,118);
    house(221,347,55,33); house(304,347,60,30);
    house(662,335,72,29); spire(655,336,13,71);
    house(1150,335,103,34); spire(1245,340,19,83);
    for(const [x,w,h] of [[1980,88,49],[2140,53,36],[3300,144,38],[3930,58,51],[4280,94,34],[4680,78,43]]) {
      house(x,341,w,h);spire(x-8,342,17,h+52);
    }
    // The distant shore casts a narrow slice of light across the estuary.
    bank(g,[[-300,351],[10,335],[180,351],[333,342],[521,360],[767,342],[952,354],
      [1160,337],[1321,348],[1520,332],[1690,351],[1900,337],[2100,349],[2330,340],[2490,354],[2620,340],[2810,351],[3070,340],[3330,353],[3590,334],[3870,348],[4110,343],[4300,357],[4650,336],[5040,353]],455,['#202e41']);
  });
  // Clouds reflected in the water; most of these are visible through the arcade.
  layer(.43,g=>{
    g.box(-340,375,2150,204,'#1c3443');
    g.box(1810,375,3230,204,'#1c3443');
    const waterRidges = [
      {y:389,c:'#284453'}, {y:433,c:'#233f4d'}, {y:463,c:'#1a3040'}, {y:514,c:'#152a38'}
    ];
    for (const [k,v] of waterRidges.entries()) {
      g.p([[-320,v.y], [1700,v.y-14-k*2],[1700,570],[-320,570]],v.c);
      g.p([[1700,v.y-14-k*2],[2330,v.y-17-k*2],[2330,570],[1700,570]],v.c);
      g.p([[2330,v.y-17-k*2],[2810,v.y-16-k*2],[2810,570],[2330,570]],v.c);
      g.p([[2810,v.y-16-k*2],[5040,v.y-10-k*2],[5040,570],[2810,570]],v.c);
    }
    for (let i=0;i<55;++i) {
      const x=-150+(i*197)%1810, y=396+(i*53)%166, w=6+(i*31)%89;
      g.p([[x,y],[x+w*.79,y-1.6],[x+w,y],[x+w*.31,y+1.6]],
          i%6===0?'#65818b':'#42626d',i%6===0?.62:.5);
    }
  });

  // The crescent's reflection breaks across the water under the arcade.
  layers.push((draw, v) => {
    lift(draw, v, .43);
    const cam=v.offset(.43), a=v.phase*TAU;
    for(let i=0;i<17;i++) {
      const wave=Math.sin(a*2+i*1.6);
      const x=314+(i*47)%110-50+wave*3-cam, y=434+i*7;
      const half=2+(1+wave)*(i%5+1);
      draw.line([[x-half,y],[x+half,y]],'#9ba5a4',1,.30+.09*wave);
    }
  });

  // The bell gate is an open structure. The sky and mountains remain visible
  // between both sets of columns. Its rear corners shift as the camera travels.
  layer(.62,g=>{
    const x=1036, y=136, w=129, dx=33, dy=-13, z=-.052;
    const P=(u,v,rear=false)=>[x+u+(rear?dx:0),y+v+(rear?dy:0),rear?z:0];
    const f=(pts,c)=>g.p(pts.map(([u,v,r])=>P(u,v,r)),c);
    const edge=(pts,c,width=1,opacity=1)=>g.l(pts.map(([u,v,r])=>P(u,v,r)),c,width,opacity);
    // Distant back wall and the light spilling from its high chamber.
    f([[0,166,1],[w,166,1],[w,258,1],[0,258,1]],'#30384c');
    for(const cx of [4,w-19]) {
      f([[cx,15,1],[cx+14,15,1],[cx+14,172,1],[cx,172,1]],'#374154');
    }
    f([[0,27,1],[w,27,1],[w,43,1],[0,43,1]],'#424558');
    // Bell cradle, yoke and clapper. The bronze is subdued alongside the figures.
    const bx=73, by=75;
    edge([[18,38,1],[119,38,1]],'#5a5463',4);
    edge([[bx,37],[bx,by-9]],['#ad7b66','#737a79'],2);
    f([[bx-16,by-9],[bx+16,by-9],[bx+15,by-4],[bx-15,by-4]],['#b2856f','#798280']);
    // Draw the bell in horizontal sections to preserve its flared silhouette.
    const widths=[[0,8],[6,14],[25,17],[34,21],[41,29],[46,32]];
    for(let i=1;i<widths.length;i++) {
      const [a,wa]=widths[i-1], [b,wb]=widths[i];
      f([[bx-wa,by+a],[bx+wa,by+a],[bx+wb,by+b],[bx-wb,by+b]],i===5?['#b18e79','#7c8481']:['#927366','#646c70']);
      f([[bx,by+a],[bx+wa,by+a],[bx+wb,by+b],[bx+wb*.23,by+b]],i===5?['#7b6970','#5d656d']:['#665968','#515969']);
    }
    edge([[bx-30,by+43],[bx+29,by+43]],['#e0ad87','#92a09a'],1.2);
    f([[bx-3,by+46],[bx+3,by+46],[bx+4,by+51],[bx,by+55],[bx-4,by+51]],['#ba9279','#818782']);
    // Front opening consists of two tapered piers and pointed spandrels.
    f([[0,16],[19,16],[19,140],[13,152],[0,156]],'#5a5264');
    f([[19,52],[19,141],[25,137],[25,52]],'#343348');
    f([[w-18,16],[w,16],[w,154],[w-18,143]],'#494456');
    f([[w,16],[w,16,1],[w,156,1],[w,154]],'#36374d');
    const rim=[[9,77],[18,77],[24,54],[45,27],[w/2,18]];
    const cap=u=>18-(u-9)*19/(w/2-9);
    for(let i=1;i<rim.length;i++) {
      const a=rim[i-1], b=rim[i];
      const strip=[[a[0],cap(a[0])],[b[0],cap(b[0])],b,a];
      f(strip,'#575267');
      f(strip.map(([u,v])=>[w-u,v]),'#4e495e');
    }
    edge([[18,78],[24,54],[45,27],[w/2,18],[w-45,27],[w-24,54]],'#a195a1',1.45,.82);
    edge([[1,32],[1,141]],'#aaa3ab',1.05,.65);
    // Roof planes and spine. Narrow gilded cap is the tallest landmark.
    f([[-11,19],[w*.46,-70],[w+11,19]],'#3c3b55');
    f([[w*.46,-70],[w*.46,-70,1],[w+11,19,1],[w+11,19]],'#515169');
    f([[-11,19],[w*.46,-70],[w*.23,11]],'#5e5c72');
    edge([[-12,19],[w*.46,-70],[w*.46,-70,1]],'#b3a5ad',1.1,.84);
    f([[w*.46-3,-65],[w*.46,-94],[w*.46+4,-64]],'#9795a1');
    edge([[w*.46,-94],[w*.46,-103]],'#c0b9a9',1,.78);
    f([[-12,19],[w+11,19],[w+11,25],[-12,25]],'#272b42');
    f([[w+11,19],[w+11,19,1],[w+11,25,1],[w+11,25]],'#4f4d60');
    // Balcony, pierced lower stories and buttresses partially behind the causeway.
    f([[-5,150],[w+6,150],[w+6,161],[-5,161]],'#787080');
    f([[w+6,150],[w+6,150,1],[w+6,161,1],[w+6,161]],'#4a495c');
    f([[0,161],[w,161],[w,266],[0,266]],'#484458');
    f([[w,161],[w,161,1],[w,266,1],[w,266]],'#30344a');
    for(const xx of [17,48,80]) {
      lancet(g,x+xx,y+175,11,45,'#282a3d');
      g.box(x+xx+3,y+189,2,18,xx===48?'#bc8b72':'#6d616a');
    }
    f([[-1,119],[-8,156],[-23,259],[-4,263],[11,160]],'#686174');
    f([[3,158],[11,160],[-4,263],[-12,264]],'#3d3a50');
    f([[w,123],[w+11,153],[w+26,256],[w+10,261],[w-2,159]],'#50495e');
    f([[w+11,153],[w+11,153,1],[w+26,256,1],[w+26,256]],'#35384c');
    // Low buildings draw the eye into the tower from the right.
    houseBehind(x+w+37,393,160,63);
    function houseBehind(hx,base,span,height) {
      const e=base-height;
      g.p([[hx,e],[hx+span,e],[hx+span,base],[hx,base]],'#3b3c50');
      g.p([[hx-7,e],[hx+18,e-24],[hx+span-30,e-24],[hx+span+5,e]],'#44475d');
      for(let xx=12;xx<span-8;xx+=25) lancet(g,hx+xx,e+12,7,23,'#646473');
    }
  });

  // The pierced clock tower sits on the far bank opposite the bridge works.
  // Its open quarters frame the actual sky, even with afterglow disabled.
  layer(.56,g=>{
    const x=3370,base=344,cy=152;
    for(const k of [-1,1]){
      const foot=x+k*55;
      g.p([[foot-11,base],[foot-8,206],[foot,181],[foot+9,207],[foot+10,base]],'#343c50');
      g.p([[foot+3,base],[foot+6,194],[foot+12,207],[foot+18,base-3]],'#292f43');
      lancet(g,foot-3,242,5,39,'#515468');
      g.p([[foot-8,181],[foot-6,106],[foot-3,95],[foot+5,110],[foot+9,181]],'#3a3f54');
      g.p([[foot-9,109],[foot-1,79],[foot+9,109]],'#494b62');
      g.l([[foot-9,109],[foot-1,79],[foot-1,70]],'#747286',1.25);
    }
    const ring=(r,i)=>point(x,cy,r,i*TAU/24);
    for(let i=0;i<24;i++){
      g.p([ring(50,i),ring(50,i+1),ring(42,i+1),ring(42,i)],i%3?'#545266':'#605c70');
      g.l([ring(43,i),ring(43,i+1)],'#7b7888',1);
      if(i%3===0)g.l([ring(41,i),ring(34,i)],'#807786',2);
    }
    g.l([[x-2,cy+3],[x-19,cy-12]],'#83808a',2.4);
    g.l([[x-2,cy+3],[x+10,cy-24]],'#a19a98',2);
    g.p([[x-4,cy+3],[x,cy-1],[x+4,cy+3],[x,cy+7]],'#a19a98');
    for(const k of [-1,1]){
      g.p([[x+k*45,184],[x+k*38,178],[x+k*6,205],[x+k*4,220]],'#484456');
      g.p([[x+k*61,107],[x+k*53,99],[x,64],[x,72]],'#4e4b60');
    }
    g.p([[x-8,71],[x,47],[x+8,71]],'#5a5469');
    g.l([[x,64],[x,41]],'#8f8790',1.25);
    g.l([[x-52,235],[x-28,215],[x,208],[x+28,215],[x+52,235]],'#504d60',4);
  },2700);

  // A low wall, fragments of a parapet and a different return colour give the
  // playable deck depth. Keep the centre clear at the height of the figures.
  const backdropCount = layers.length;
  layer(1,g=>{
    const span=163;
    for(let i=-3;i<12;++i) {
      const x=span*i, end=x+span, z=-.032;
      const apex=442+(i%3===0?2:0);
      const inner=[[x+14,503],[x+21,484],[x+38,470],[x+60,459],[x+81.5,apex],
        [x+103,459],[x+125,470],[x+142,484],[x+149,503]];
      const top=418, pier='#262b3c', main='#323548';
      g.box(x,top,14,560-top,pier);
      g.box(x+149,top,14,560-top,pier);
      // The visible intrados extends back towards the vanishing direction.
      g.p([[x+14,503],[x+31,492,z],[x+31,568,z],[x+14,568]],'#1c2a39');
      for(let j=1;j<inner.length;j++) {
        const a=inner[j-1], b=inner[j];
        g.p([a,b,[b[0]+16,b[1]-7,z],[a[0]+16,a[1]-7,z]],j>4?'#52606d':'#1f2c3b');
      }
      for(let j=1;j<inner.length;j++) {
        const a=inner[j-1], b=inner[j];
        g.p([[a[0],top],[b[0],top],b,a],main);
      }
      // Individual voussoirs: a continuous cut edge and a separate keystone.
      for(let j=1;j<inner.length;j++) {
        const a=inner[j-1], b=inner[j], ext=(k)=>[k[0]+(k[0]-x-81.5)*.084,k[1]-6];
        g.p([a,b,ext(b),ext(a)],j%3===0?'#515064':'#434658');
      }
      g.p([[x+76,apex-10],[x+87,apex-10],[x+85,apex+5],[x+82,apex+9],[x+78,apex+5]],'#6b6574');
      g.l([[x+16,498],[x+22,484],[x+39,471],[x+60,460]],'#69717d',1,.57);
      if ((i+12)%3===1) {
        g.p([[x+3,434],[x+12,432],[x+12,514],[x+1,527]],'#403c51');
        g.l([[x+4,439],[x+4,501]],'#6f6472',.8,.7);
      }
      g.p([[x,top],[end,top],[end+29,395,z],[x+29,395,z]],'#4a485d');
      g.p([[x+4,top-5],[end+4,top-5],[end+22,399,z],[x+22,399,z]],'#5c5768');
      g.l([[x+29,395,z],[end+29,395,z]],'#97838b',1.25,.78);
      g.l([[x+8,414],[x+26,400,z]],'#373849',1.15,.85);
      g.l([[x,top],[end,top]],'#9e8d96',1.6,.79);
      g.l([[x,423],[end,423]],'#504858',2);
    }
    // Low parapet stones stand away from the central field of motion.
    for(const x of [-76,31,171,1266,1378,1521]) {
      g.p([[x,395],[x+22,395],[x+22,383],[x,383]],'#343548');
      g.p([[x,383],[x+7,378],[x+29,378],[x+22,383]],'#686476');
      g.p([[x+22,383],[x+29,378],[x+29,390],[x+22,395]],'#414357');
    }
  });

  globalThis.VesperScenery = function scenery(draw, view) {
    // Play owns its floor geometry. The two films keep the continuous viaduct.
    const count = view.mode === 'play' ? backdropCount : layers.length;
    for (let i=0; i<count; i++) layers[i](draw,view);
  };
})();
