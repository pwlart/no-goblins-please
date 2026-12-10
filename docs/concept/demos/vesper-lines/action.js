// The causeway action study. Times are seconds. All sampled positions are in world space.
// Seeking evaluates the same pose, weapon trails and sparks as continuous playback.
(() => {
  'use strict';
  const TAU = Math.PI * 2, floor = 409, stride = 64;
  const clamp = n => Math.max(0, Math.min(1, n));
  const ease = n => { n = clamp(n); return n * n * (3 - 2 * n); };
  const mix = (a, b, u) => a + (b - a) * u;
  const colours = { ink: '#211d30', shell: '#4d344e', copper: '#c87f76', rose: '#ff938c',
    eye: '#fff0bd', lilac: '#c799f1', ice: '#cefff5', mint: '#68dbd2', amber: '#ffc16d' };

  // Each attack has its own silhouette and point of impact. The last two targets
  // are caught by the grenade's outward-moving pulse.
  const actors = [
    {id:'moth-one',   kind:'moth',     x:555,  y:331, arrive:1.55, hit:5.86,  scale:.93},
    {id:'moth-two',   kind:'moth',     x:619,  y:290, arrive:2.00, hit:6.47,  scale:.87},
    {id:'moth-three', kind:'moth',     x:682,  y:344, arrive:2.30, hit:7.18,  scale:1.04},
    {id:'thurible',   kind:'thurible', x:963,  y:306, arrive:7.00, hit:11.42, scale:1.15},
    {id:'scarab',     kind:'scarab',   x:1218, y:368, arrive:12.0, hit:17.85, scale:1.17},
    {id:'escorting-moth', kind:'moth', x:1278, y:318, arrive:12.6, hit:18.17, scale:.92},
    {id:'rear-scarab', kind:'scarab',  x:1330, y:379, arrive:13.0, hit:18.32, scale:.84}
  ];
  const throws = [
    {kind:'knife',   at:4.65,  victim:0, arc:10},
    {kind:'knife',   at:5.33,  victim:1, arc:19},
    {kind:'knife',   at:6.01,  victim:2, arc:8},
    {kind:'spear',   at:10.15, victim:3, arc:12},
    {kind:'grenade', at:16.20, victim:4, arc:107}
  ];
  const cues = [
    {kind:'run',time:3.125}, {kind:'knife',time:5.65}, {kind:'spear',time:10.77},
    {kind:'grenade',time:16.96}, {kind:'burst',time:18.40}
  ];

  // The courier enters at a sprint, then settles into the throw rhythm.
  const centre = t => -86 + 64*t + 12*Math.sin(TAU*t/4) + 77*ease(t/2.5)*(1-ease((t-8)/6));
  const reach = 39, releaseY = floor - 64, spearLength = 47;
  function runnerAt(t) {
    const x = centre(t), d = (x - centre(0)) / stride, phase = d - Math.floor(d);
    const swing = Math.cos(TAU * phase), normal = [11 + 13 * swing, -44 - 5 * swing];
    let weapon = null, angle = 0, throwPose = 0, arm = normal;
    for (const e of throws) {
      const dt = t - e.at, prep = e.kind === 'knife' ? .43 : .86;
      if (dt < -prep || dt > .21) continue;
      const wind = [-8, -79], stretched = [reach, -64];
      let a, b, u;
      if (dt < -.13) {
        u = ease((dt + prep) / (prep - .13)); a = normal; b = wind; throwPose = -u;
      } else if (dt < 0) {
        u = ease((dt + .13) / .13); a = wind; b = stretched; throwPose = 2*u - 1;
      } else {
        u = ease(dt / .21); a = stretched; b = normal; throwPose = 1-u;
      }
      arm = [mix(a[0], b[0], u), mix(a[1], b[1], u)];
      if (dt < 0) {
        weapon = e.kind;
        // Hold the blade over the shoulder, then line it up with its first frame in flight.
        angle = mix(e.launchAngle - 2.15, e.launchAngle, dt < -.13 ? 0 : u);
      }
      break;
    }
    return {x, y:floor, phase, stride, hand:[x+arm[0], floor+arm[1]], weapon, throwPose, angle};
  }

  for (const e of throws) {
    const target = actors[e.victim];
    const dx = target.x - (centre(e.at)+reach) - (e.kind === 'spear' ? spearLength : 0);
    const dy = target.y - releaseY;
    e.launchAngle = Math.atan2(dy - 4*e.arc, dx);
  }
  function flight(e, t) {
    const target = actors[e.victim], u = clamp((t-e.at)/(target.hit-e.at));
    // The spearhead vanishes in the target shell, with its grip still outside.
    const tip = e.kind === 'spear' ? spearLength : 0;
    const start = centre(e.at) + reach;
    const x = mix(start, target.x-tip, u), y = mix(releaseY, target.y, u)-4*e.arc*u*(1-u);
    let angle = e.launchAngle;
    if (e.kind === 'spear') angle = Math.atan2(target.y-releaseY-4*e.arc*(1-2*u), target.x-start-tip);
    else angle += TAU * u * (e.kind === 'knife' ? 2 : 1.25);
    return {x,y,angle};
  }
  function enemyAt(e, index, t) {
    const dt = t-e.hit, intro = ease((t-e.arrive)/.75);
    const wave = (rate, delay) => Math.sin(dt*rate + delay) - Math.sin(delay);
    return {id:e.id, kind:e.kind, x:e.x + 60*(1-intro) + 10*wave(1.37,index),
      y:e.y - 28*(1-intro) + 5*wave(2.5,index*.73), alpha:intro,
      scale:e.scale, beat:Math.sin(t*(e.kind === 'moth' ? 12 : 4.1)+index*1.3)};
  }

  // Match the first-level prototype's xorshift sequence. Precompute launch vectors
  // once so revisiting a hit never advances a random generator.
  function debris(seed, amount, power) {
    let v=seed;
    const random=()=>{v^=v<<13; v^=v>>>17; v^=v<<5; return (v>>>0)/4294967296;};
    return Array.from({length:amount}, (_,i)=>{
      const direction=TAU*(i+random())/amount, speed=power*(.35+random()*.98);
      const kind=i%8===0?'shell':i%3===0?'ember':'ray';
      return {kind, vx:Math.cos(direction)*speed, vy:Math.sin(direction)*speed-34,
        life:(kind==='shell'?1.16:kind==='ray'?.57:.92)+random()*.64,
        size:(kind==='shell'?4:kind==='ray'?1.3:.85)*(1+random()*.9),
        turn:(random()-.5)*12, rot:random()*TAU, hue:Math.floor(random()*4)};
    });
  }
  const fragments=actors.map((e,i)=>debris(0x5f3759df^(i+1)*7919,
    [28,30,34,50,82,35,43][i], [104,105,117,155,216,139,145][i]));
  const wrapped = t => t - 24 * Math.floor(t/24);
  const damping = t => (1-Math.exp(-1.48*t))/1.48;
  const fallFor = f => f.kind==='shell' ? 82 : f.kind==='ember' ? 46 : 31;

  // Find each ground strike once, using the same damped flight as the visible fragment.
  // An upward launch has one turning point and can cross the paving only on its descent.
  const strikes = [];
  actors.forEach((enemy,i) => {
    for(const f of fragments[i]) {
      const fall=fallFor(f), height=t=>enemy.y+f.vy*damping(t)+fall*t*t;
      if(height(f.life)<floor-1) continue;
      let lo=0, hi=f.life;
      for(let j=0;j<20;j++) {
        const mid=(lo+hi)/2;
        if(height(mid)<floor-1) lo=mid; else hi=mid;
      }
      const dx=f.vx*Math.exp(-1.48*hi);
      strikes.push({born:enemy.hit+hi, x:enemy.x+f.vx*damping(hi),
        y:floor-1+2.6*Math.sin(f.rot), skid:Math.sign(dx)*(3+Math.abs(dx)*.08+f.size*.6),
        spread:1+f.size*.24, tint:enemy.kind==='scarab'?'#f3ad6f':enemy.kind==='moth'?'#d8818d':'#c19bc3'});
    }
  });
  strikes.sort((a,b)=>a.born-b.born);

  function decalsAt(seconds, limit) {
    const cap=globalThis.VesperScene.normaliseDecalLimit(limit), t=wrapped(seconds);
    const fade=1-ease((t-21.7)/1.8);
    if(!cap || !fade || t<strikes[0].born) return [];
    // Skip future contacts on a seek. Allocation and drawing then scale with the chosen cap.
    let lo=0, hi=strikes.length;
    while(lo<hi) {
      const mid=(lo+hi)>>>1;
      if(strikes[mid].born<=t) lo=mid+1; else hi=mid;
    }
    const marks=[];
    for(let i=lo-1;i>=0 && marks.length<cap;i--) {
      const mark=strikes[i], age=t-mark.born;
      marks.push({...mark,alpha:fade*(1-.5*ease(age/10)),heat:Math.exp(-1.3*age)});
    }
    return marks;
  }

  function drawDecals(d, marks, shift) {
    // Older soot lies beneath fresh scrape edges. Both stay fixed to the paving.
    for(let i=marks.length-1;i>=0;i--) {
      const m=marks[i], x=m.x-shift, y=m.y, end=x+m.skid;
      d.poly([[x,y-m.spread],[x+m.skid*.45,y-.7],[end,y+.4],[x+m.skid*.28,y+1.3],
              [x-.2*m.skid,y+.7]],'#232331',m.alpha*.85);
      d.line([[x,y-.5],[x+m.skid*.32,y-.8],[end,y+.3]],m.tint,
             1+m.spread*.2,m.alpha*(.35+.63*m.heat));
    }
  }

  function burstAt(i,t) {
    const e=actors[i], age=t-e.hit, particles=[];
    const damp=damping(age);
    for(const f of fragments[i]) {
      if(age>=f.life) continue;
      const alpha=clamp(1-(age/f.life)**1.4);
      const fall=fallFor(f);
      let y=e.y+f.vy*damp+fall*age*age;
      // Fragments skid along the paved deck when they reach it.
      if(y>floor-1) y=floor-1;
      particles.push({x:e.x+f.vx*damp, y, alpha, kind:f.kind, size:f.size,
        a:f.rot+f.turn*age, dx:f.vx*Math.exp(-1.48*age), dy:f.vy*Math.exp(-1.48*age)+2*fall*age, hue:f.hue});
    }
    return {x:e.x, y:e.y, age, particles, kind:e.kind, primary:i===4};
  }
  function sample(seconds) {
    const t=wrapped(seconds), shots=[], enemies=[], bursts=[];
    for (const e of throws) {
      if(t<e.at || t>=actors[e.victim].hit) continue;
      // A few echoes follow the actual curve backwards and start at the hand.
      const trail=[.18,.12,.065,0].map(lag => flight(e,Math.max(e.at,t-lag)));
      shots.push({kind:e.kind,...trail[3],trail});
    }
    actors.forEach((e,i)=>{
      if(t>=e.arrive && t<e.hit) enemies.push(enemyAt(e,i,t));
      if(t>=e.hit && t<e.hit+1.81) {
        const burst=burstAt(i,t); if(burst.particles.length) bursts.push(burst);
      }
    });
    return {runner:runnerAt(t), shots, enemies, bursts};
  }

  // The grip is the origin in both the courier's hand and the projectile.
  function weapon(d, kind, x, y, angle) {
    const cs=Math.cos(angle), sn=Math.sin(angle);
    const pt=(u,v)=>[x+cs*u-sn*v,y+sn*u+cs*v], path=ps=>ps.map(([u,v])=>pt(u,v));
    if(kind==='knife') {
      const blade=path([[1,-2],[10,-5],[20,-2],[10,2],[2,2]]);
      d.poly(blade, '#9de9e9'); d.beam([blade[0],blade[1],blade[2]],colours.ice,1.35);
      d.line([pt(-7,0),pt(2,0)],colours.ink,3.8); d.line([pt(-7,0),pt(2,0)],colours.copper,1.7);
      d.line([pt(1,-3.6),pt(1,3.3)],colours.ice,1.6);
    } else if(kind==='spear') {
      d.line(path([[-27,0],[32,0]]),colours.ink,4.6); d.beam(path([[-27,0],[33,0]]),colours.mint,1.8);
      d.poly(path([[28,0],[30,-4],[spearLength,0],[30,4]]), '#8acccf');
      d.beam(path([[28,0],[30,-4],[spearLength,0]]),colours.ice,1.6);
      d.poly(path([[-23,0],[-30,-5],[-19,-2]]),colours.copper);
      d.line(path([[-8,1],[4,1]]),colours.copper,2.4);
    } else if(kind==='grenade') {
      const shell=path([[-6,-4],[-1,-7],[5,-5],[8,0],[4,6],[-3,7],[-7,2]]);
      d.poly(shell,'#73422e'); d.beam([...shell,shell[0]],colours.amber,1.8);
      d.line(path([[-4,-3],[0,2],[6,0]]),colours.eye,1.3);
      d.line(path([[-6,-3],[-9,-6],[-9,-9],[-6,-10]]),colours.copper,1.6);
      d.disc(...pt(-6,-10),1.8,colours.eye);
    }
  }

  function drawEnemy(d,e,shift) {
    const x=e.x-shift,y=e.y,s=e.scale, a=e.alpha;
    if(!a) return;
    const pt=(u,v)=>[x+u*s,y+v*s], path=p=>p.map(([u,v])=>pt(u,v));
    const fill=(p,c)=>d.poly(path(p),c,a), line=(p,c,w)=>d.line(path(p),c,w*s,a);
    const beam=(p,c,w)=>d.beam(path(p),c,w*s,a);
    const edge=(p,c)=>{fill(p,colours.ink);line([...p,p[0]],c,1.8);};
    if(e.kind==='moth') {
      // Hooked glass wings hinge around a single glowing seed.
      const h=7*e.beat;
      for(const side of [-1,1]) {
        const sidePath=p=>p.map(([u,v])=>[u*side,v]);
        const wing=sidePath([[3,-4],[16,-14-h],[33,-15-h],[24,1-h*.32],[13,7]]);
        edge(wing,colours.rose);
        line(sidePath([[5,-2],[18,-8-h*.55],[31,-14-h]]),colours.copper,1.15);
        line(sidePath([[9,4],[12,13],[20,10]]),colours.lilac,1.3);
      }
      const core=[[-8,0],[-4,-7],[2,-9],[8,-1],[4,6],[-2,11]];
      edge(core,colours.lilac);beam([[-5,-1],[-1,-3],[3,-2]],colours.eye,2);
    } else if(e.kind==='thurible') {
      // An inverted censer hangs between two rotating crescents.
      const shell=[[-15,-8],[-8,-17],[5,-20],[15,-7],[13,8],[2,22],[-10,14]];
      edge(shell,colours.lilac); line([[-9,-10],[3,-17],[9,-4],[4,12],[2,19]],colours.copper,1.4);
      beam([[-11,-2],[-2,-6],[8,-3]],colours.eye,2.8);
      for(const side of [-1,1]) {
        const arc=[[10,-19],[23,-16-e.beat*3],[30,-4],[24,13+e.beat*3],[14,20]].map(([u,v])=>[u*side,v]);
        line(arc,colours.ink,5);beam(arc,colours.rose,1.9);
      }
      line([[0,19],[-1,27],[2,31]],colours.copper,1.7);
      d.disc(...pt(2,32),2.5*s,colours.eye,a);
    } else {
      const h=e.beat*2.7;
      for(const side of [-1,1]) for(const layer of [0,1]) {
        const leg=[[7,1+layer*5],[15+layer*4,2+layer*5],[21+layer*6,-5+layer*19+h],[25+layer*5,-7+layer*29+h]];
        line(leg.map(([u,v])=>[side*u,v]),layer?colours.copper:colours.amber,1.9);
      }
      const shell=[[-20,0],[-14,-10],[0,-17],[14,-10],[20,0],[12,10],[0,14],[-12,10]];
      edge(shell,colours.amber);
      line([[-14,-9],[0,-3],[14,-9]],colours.copper,1.8);
      line([[0,-15],[0,-3],[0,12]],colours.copper,1.35);
      beam([[-14,1],[-8,4],[-3,3]],colours.eye,2.35);
    }
  }
  function drawBurst(d,b,shift) {
    const x=b.x-shift, y=b.y, t=b.age;
    const palette=b.kind==='thurible'?[colours.eye,colours.lilac,colours.rose,'#da7795']
      :b.kind==='scarab'?[colours.eye,colours.amber,'#ff977d','#ffcb92']:[colours.eye,colours.rose,colours.lilac,'#dc7997'];
    const s=b.primary?1.55:1;
    // The pulse is local and discontinuous round its rim, like the broken shell.
    if(t<.49) {
      const rad=4+t*(b.primary?248:112), a=1-t/.49;
      for(let j=0;j<7;j++){
        const arc=Array.from({length:5},(_,k)=>{
          const u=(j+.08+k*.16)*TAU/7;
          return [x+rad*Math.cos(u),y+rad*Math.sin(u)];
        });
        d.line(arc,palette[1],1.45,a*.78);
      }
    }
    for(const p of b.particles) {
      const px=p.x-shift, py=p.y, a=p.alpha, col=palette[p.hue];
      if(p.kind==='shell') {
        const cs=Math.cos(p.a)*p.size,sn=Math.sin(p.a)*p.size;
        const chip=[[px+cs,py+sn],[px-sn*.57,py+cs*.57],[px-cs*.9,py-sn*.9],[px+sn*.25,py-cs*.25]];
        d.poly(chip,colours.shell,a); d.line([chip[0],chip[1],chip[2]],col,1.5,a);
      } else if(p.kind==='ray') {
        const trail=.045+.07*a;
        d.line([[px-p.dx*trail,py-p.dy*trail],[px,py]],col,p.size,a);
        if(p.hue===0) d.disc(px,py,p.size*.73,palette[0],a);
      } else d.disc(px,py,p.size,col,a);
    }
    if(t<.30) {
      const a=1-t/.30, r=(4+17*a)*s;
      d.beam([[x-r,y],[x,y],[x+r,y]],palette[0],1.5,a);
      d.line([[x,y-r*.64],[x,y+r*.64]],palette[0],1.3,a);
      d.disc(x,y,1+r*.22,palette[0],a*.9);
    }
  }
  function draw(d,view) {
    const frame=sample(view.t), shift=view.offset(1);
    const marks=decalsAt(view.t,view.settings?.decalLimit);
    drawDecals(d,marks,shift);
    for(const e of frame.enemies) drawEnemy(d,e,shift);
    globalThis.VesperRunner(d,frame.runner,view);
    for(const shot of frame.shots) {
      const pts=shot.trail.map(p=>[p.x-shift,p.y]);
      for(let i=1;i<pts.length;i++) {
        const col=shot.kind==='grenade'?colours.amber:colours.mint;
        d.line([pts[i-1],pts[i]],col,1.4,.15+i*.13);
        if(shot.kind==='grenade') d.disc(...pts[i-1],1.3,col,.38);
      }
      weapon(d,shot.kind,shot.x-shift,shot.y,shot.angle);
    }
    for(const b of frame.bursts) drawBurst(d,b,shift);
    return marks.length;
  }
  // Compile sound onsets from the same releases, enemies and ground strikes as the drawing.
  function visitSounds(emit, steps) {
    steps(0,globalThis.VesperScene.duration,centre,stride,1);
    for(const [i,e] of throws.entries()) {
      emit(e.at,'throw-'+e.kind,centre(e.at)+reach,1,e.kind==='knife' ? [.96,1.05,1][i%3] : 1);
    }
    const primary=throws.find(e=>e.kind==='grenade').victim;
    for(const [i,e] of actors.entries()) {
      const wake=enemyAt(e,i,e.arrive);
      emit(e.arrive,'enemy-wake',wake.x,.84+.1*e.scale,e.kind==='moth'?1.09:e.kind==='scarab'?.90:1);
      const cue=e.kind==='moth'?'hit-moth':e.kind==='thurible'?'hit-censer':'break-scarab';
      emit(e.hit,cue,e.x,i===primary?.55:1,Math.min(1.13,Math.max(.88,1/e.scale)));
      if(i===primary) emit(e.hit,'blast-grenade',e.x);
    }
    // A group sounds when its first actual chip lands. The remaining contacts add weight.
    for(let i=0;i<strikes.length;) {
      const first=strikes[i++];let count=1, largest=first.spread;
      while(i<strikes.length && strikes[i].born<first.born+.12) {
        largest=Math.max(largest,strikes[i++].spread);count++;
      }
      emit(first.born,'debris-stone',first.x,Math.min(1.55,.65+.21*Math.sqrt(count)),
        Math.min(1.13,Math.max(.89,1.19-.11*largest)));
    }
  }
  globalThis.VesperAction={cues,sample,decalsAt,weapon,draw,visitSounds};
})();
