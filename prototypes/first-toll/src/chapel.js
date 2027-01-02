'use strict';
// The chapel shares the channel's laser, relief, particles, character,
// time wave and props. The camera stays still so both landings remain visible.
let w;
const camY=0;
const CHAPEL=(()=>{
  const brass=[1,.63,.24], ice=[.36,.83,1], jade=[.27,.91,.74];
  function reset(scene) {
    w=scene.world;
    PA=[]; FLOW=[]; gulp=0;
    look={...LOOK,dx:0,dy:0,trail:.17,bloom:.52};
    for(const k in GV) delete GV[k];
    wallReset(w); clearTrail();
    stepHero(w.h,TOLL.DT,KS);
  }
  function diamond(x,y,r,c,a) {
    pl([[x,y-r],[x+r*.7,y],[x,y+r],[x-r*.7,y]],1.3,c,a,8,true);
  }
  function lancet(x,y,r,base) {
    const p=[[x-r,base]];
    for(let i=0;i<=24;i++) {
      const t=i/12-1;
      p.push([x+r*t,y+r*1.52*(1-Math.sqrt(1-t*t)+Math.abs(t)*.24)]);
    }
    p.push([x+r,base]);
    return p;
  }
  function windowGlass(x,y,r,c,intensity) {
    const p=lancet(x,y,r,436);
    poly(p,[.006,.011,.035],.48);
    pl(p,2,c,intensity,7);
    pl(lancet(x,y+12,r-9,436),1,c,intensity*.86,7);
    for(const side of [-1,1]) {
      const q=lancet(x+side*r*.45,y+1.5*r,r*.37,436);
      pl(q,1,c,intensity*.68,6);
      for(let j=0;j<4;j++) diamond(x+side*r*.45,y+2.35*r+j*56,23,c,intensity*.44);
    }
    circ(x,y+.91*r,.28*r,1,c,intensity,24);
    diamond(x,y+.91*r,.21*r,c,intensity*1.4);
  }
  function rose(x,y,r,c,a) {
    const polar=(t,d)=>[x+cos(t)*d*r,y+sin(t)*d*r];
    poly(arc(x,y,r,r,0,2,64),[.007,.014,.028],.75);
    for(const size of [1,.93,.79,.32,.26]) circ(x,y,r*size,1.3,c,a,64);
    for(let k=0;k<12;k++) {
      const t=TAU*k/12;
      const petal=[polar(t,.29),polar(t-.23,.56),polar(t,.77),polar(t+.23,.56)];
      poly(petal,k%2?[.06,.22,.24]:[.07,.08,.2],a*.78);
      pl(petal,1.1,k%3===0?brass:c,a,6,true);
      const [u,v]=polar(t,.85);
      circ(u,v,4,1,brass,a*1.2,12);
      line(...polar(t+.26,.33),...polar(t+.26,.93),.8,c,a*.63);
      if(k%3===0) line(...polar(t,.98),...polar(t,1.12),1.5,brass,a*1.4);
    }
    for(let i=0;i<36;i++){
      const t=i*TAU/36;
      dot(...polar(t,.96),1.5,brass,a*(1.3+.6*cos(3*t-T)),7);
    }
    const crest=place('bell',x,y+r*.2,r*.39,brass,1);
    for(const q of crest) pl(q.p,1.65,q.c,a*2);
  }
  function candle(x,y,h) {
    const flicker=1+.18*sin(16*T+x)+.11*sin(23*T+x*.3);
    rect(x-4,y-h,8,h,[.11,.064,.03],.94);
    line(x-4,y-h,x-4,y,1,brass,.45);
    line(x+3,y-h,x+3,y,1,brass,.18);
    line(x-4,y-h,x+3,y-h,1,brass,.65);
    const v=y-h-7;
    pl([[x,v+4],[x-3,v],[x+sin(T*8+x)*2,v-10*flicker],[x+3,v]],1,brass,flicker,9,true);
    dot(x,v,2.1,[1,.83,.43],flicker,13);
    cone(x,v,PI/2,h+6,3,14,brass,.09);
  }
  function masonry(scene) {
    const e=RULES.eraAt(w,640,240);
    const c=e===1?brass:e===3?[.69,.55,1]:ice;
    const colour=scene.room===9?c:[ice,ice,ice,brass,ice,PINGC[1],jade,PINGC[3],brass][scene.room];
    // Tracery stays behind the actors, changing with the incoming wave.
    for(const x of [310,970]) windowGlass(x,36,82,c,.13);
    for(const x of [190,434,846,1090,1226]){
      rect(x-14,0,28,440,INK,.46);
      for(const d of [-13,-9,9,13])line(x+d,0,x+d,440,1,c,d<0?.12:.05);
      for(const y of [76,90,392,406])line(x-21,y,x+21,y,2,brass,.13);
    }
    if(scene.room!==9) {
      pl(lancet(640,-32,177,438),2,c,.17);
      pl(lancet(640,-11,163,438),1.3,c,.17);
      rose(640,181,scene.room===1?126:96,colour,scene.room===1?.46:.23);
      light(640,166,260,colour,.36);
      for(const x of [490,790]) cone(x,0,x<640?1.27:1.87,460,3,54,c,.048,.3);
    }
    for(let i=0;i<115;i++){
      const x=hsh(i,2)*1280+sin(i+T*.39)*13,y=435-((hsh(i,1)*435+T*(4+hsh(i,3)*10))%435);
      dot(x,y,.4+hsh(i,4),i%4?c:brass,.17+.13*sin(T*2+i),5);
    }
    for(const g of w.ground){
      const a=g.x0,b=g.x1,y=g.y0;
      rect(a,y,b-a,580-y,INK,.78);
      const k=TIME[RULES.eraAt(w,(a+b)/2,y)].c;
      rect(a,y,b-a,9,k,.085);
      line(a,y,b,y,1.8,k,.98,9);
      line(a,y+9,b,y+9,1.1,k,.3);
      for(let x=a;x<b;x+=54){
        line(x,y,x,y+9,1,k,.36);
        const j=min(b,x+54);
        line(x,y+20,j,y+20,1,k,.1);
        line(x,y+20,x,y+56,1,k,.08);
      }
      for(const x of [a,b])line(x,y,x,580,1.6,k,.51);
      for(const x of [234,435,823,1190]) if(x>a+35 && x<b-35) {
        candle(x-12,y,21);candle(x,y,36);candle(x+10,y,13);
      }
      for(let x=a+21;x<b-8;x+=40){
        const spent=w.trod[floor(x/RULES.CELL)];
        if(!spent)line(x-2,y-6,x+2,y-6,1.2,ice,.48+.17*sin(x-T*3));
      }
    }
    for(const [a,b] of [...w.gaps,...w.spans.map(q=>[q.a,q.b])]) {
      rect(a,440,b-a,130,INK,.91);
      for(let i=0;i<26;i++) dot(a+(b-a)*hsh(i,2),550-((T*24+i*29)%99),1,c,.21);
    }
  }
  function door(open) {
    const c=open?brass:[.46,.46,.58], a=open?.88:.26;
    poly(lancet(83,156,64,440),INK,.96);
    for(const r of [56,62,74]) pl(lancet(83,226-r,r,440),1.7,c,a*(r===62?1:.52));
    for(const x of [24,142]){
      for(const y of [280,406,420])line(x-12,y,x+12,y,1.8,c,a);
      diamond(x,269,8,c,a);
    }
    if(open){
      for(const x of [68,98])line(x,236,x,440,1.7,brass,.88);
      for(let y=246;y<440;y+=18)line(68,y,98,y,1.6,brass,.87);
      light(83,353,184,brass,1.12);
      cone(83,214,PI/2,232,4,56,brass,.24);
      for(let i=0;i<24;i++)dot(83+sin(i*37)*40,440-(i*41+T*44)%182,1.1,brass,.6);
    }else{
      for(let x=45;x<=121;x+=19)line(x,262,x,440,1,c,.29);
      line(29,345,137,345,2,c,.42);
      diamond(83,345,19,c,.9);
      dot(83,343,3,c,.92);
    }
  }
  function lamps(){
    for(const l of w.lamps){
      const {x,y,f}=l,c=PINGC[l.c],power=.21+f*.79;
      line(x,-10,x,y-37,1,c,.34);
      diamond(x,y-48,9,c,.64);
      for(const p of [13,20]){
        pl([[x-p,y-20],[x+p,y-20],[x+p-3,y+18],[x,y+28],[x-p+3,y+18]],1.4,c,power,9,true);
      }
      pl([[x-25,y-21],[x,y-38],[x+25,y-21]],1.4,c,power);
      dot(x,y,5,c,f*1.5,17);
      diamond(x,y,11,c,power);
      light(x,y,156,c,.55*power);
      if(RULES.lampAt(w)===l){
        for(let i=0;i<8;i++){const t=i*PI/4+T*.6;circ(x,y,38,1,c,.77,5,t,t+.4)}
      }
    }
  }
  function guide(q,scene) {
    const c=q.colour?PINGC[q.colour]:brass;
    if(q.id==='exit'||q.id==='stone'||q.id==='gate'||q.id==='pass'||q.id==='cross'||q.id.startsWith('walk')) {
      const signX=w.h.x>q.x?1:-1;
      for(let i=0;i<3;i++){
        const x=clamp(w.h.x-signX*(68+i*24),35,1245);
        const y=w.h.y-41;
        pl([[x+signX*9,y-9],[x,y],[x+signX*9,y+9]],2,c,.6+.4*sin(T*4-i*1.5));
      }
    }else if(q.id==='step'||q.id==='gap'){
      for(let j=0;j<16;j++){
        const t=j/16;
        dot(lerp(w.h.x,q.x,t),lerp(w.h.y,q.y,t)-9-107*sin(PI*t),2,brass,.65+.35*sin(T*5-t*6));
      }
    }
    if(scene.room===2 && !scene.solved) {
      for(const x of [621,640,659]) diamond(x,362,5,brass,1.1+.4*sin(T*6));
    }else if(q.id.startsWith('walk')){
      for(const side of [-1,1]) line(q.x+side*7,436,q.x+side*18,429,1.7,brass,1);
    }
    if(scene.room===3 && !scene.hitTarget){
      const x=648,y=380;
      line(x,y+20,x,440,2,brass,.93);
      for(const r of [8,25,38,43]) circ(x,y,r,1.6,brass,.96);
      for(let i=0;i<8;i++){
        const t=i*TAU/8-T*.4;
        line(x+cos(t)*31,y+sin(t)*31,x+cos(t)*48,y+sin(t)*48,1.6,brass,.84);
      }
      dot(x,y,4,RED,1.8,14);
    }
  }
  function player(h,s,c,ghost=false) {
    const paths=klapper(h,{head:s.st==='home',cape:!ghost,c,eye:ghost?c:GOLD});
    if(ghost) for(const q of paths) pl(q.p,1.25,c,.37);
    else {
      galvo('apprentice',paths,{rate:6,from:[h.x+123,-20],beam:.46,burn:.11,char:.04});
      spot(h,[1,.85,.58],.91,230);
      fogHero(h);
    }
    if(s.st!=='home'){
      const head=skull([s.x,s.y,s.a],15.5*KS,h.dir,c);
      for(const p of head) pl(p.p,1.8,p.c,ghost?.36:1.27);
      if(!ghost){
        line(s.x,s.y,s.x-s.vx*.052,s.y-s.vy*.052,2.1,c,1.2);
        light(s.x,s.y,174,c,1.2);
        push(s.x,s.y,s.vx,s.vy,46);
        burn(s.x,s.y,s.x-s.vx*.016,s.y-s.vy*.016,2,c,.96,.25);
      }
    }
  }
  function effect(e){
    const c=PINGC[e.c]||brass;
    switch(e.t){
      case 'jump': note(356,.15,'triangle',.2);break;
      case 'land': note(93,.17,'sine',.28);break;
      case 'throw': note(225,.19,'triangle',.26);break;
      case 'home': note(435,.14,'sine',.22);break;
      case 'colour': flow(e.x,e.y,c,44,22); bell(dm(9+e.c),.22);break;
      case 'pick': note(dm(12+e.c),.19,'sine',.18);break;
      case 'ping': toll(dm(6+e.c),.14);break;
      case 'time': toll(dm(3-e.c),.52); burst(e.x,e.y,c,90,393);break;
      case 'kill': case 'drain': case 'target':
        burst(e.x,e.y,brass,60,277);bell(214,.32);break;
      case 'splash': burst(e.x,e.y,c,38,196);break;
      case 'grow': case 'freeze': bell(538,.2);break;
      case 'checkpoint':case 'open':
        burst(e.x,e.y,brass,36,183,-130);bell(341,.27);break;
      case 'win': toll(196,.32);break;
    }
  }
  function render(scene,q,input,ghost){
    w=scene.world;
    resize();wallLook(w,fdt/60);begin();
    function wall(e,mask) {
      const b=WALL[e];
      strip(b.p,b.y,b.h,1,b.k,1,mask);
    }
    wall(w.old,null);
    for(const v of w.waves)wall(v.e,[v.x,v.y,v.r]);
    masonry(scene);
    door(scene.solved);
    drawAmbience(w,640);
    drawColours(w);
    drawTime(w,(x,y)=>[.63,w.waves.some(v=>abs(v.r-hypot(x-v.x,y-v.y))<50)]);
    lamps();
    for(const m of w.mon) drawBeast(w,m);
    guide(q,scene);
    const s=w.s,c=w.col?PINGC[w.col]:BONE;
    if(w.col && s.st==='home'){
      const r=RULES.callR(w);
      for(let i=0;i<150;i+=2)circ(s.x,s.y,r,1.1,c,.27,2,i*TAU/150,(i+1)*TAU/150);
    }
    for(const r of w.rings)if(r.t*RULES.SPD<r.R)
      circ(r.x,r.y,r.t*RULES.SPD,2,PINGC[r.c],r.mini?.33:1.1,80);
    if((q.key==='K'||q.id==='fight') && s.st==='home'){
      const a=RULES.aim(w,input);
      a.pts.forEach(([x,y],i)=>{if(i%2===0)dot(x,y,1.65,c,.56,6)});
    }
    if(ghost) player(ghost.h,ghost.s,ice,true);
    player(w.h,s,c);
    drawFlow();drawPA();flush();
  }
  return {reset,effect,render};
})();
