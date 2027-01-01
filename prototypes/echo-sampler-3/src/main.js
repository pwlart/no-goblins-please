'use strict';
const VERS=[
['Three tanks','Each colour has a stock of its own in the skull.','<b>L</b> near a lamp fills its colour up to 3. <b>Q</b> and <b>E</b> switch between white and the colours you have. Each coloured ping with <b>J</b> uses 1.'],
['Fetch it back','You carry only one charge of each colour, but you can drain it back.','<b>J</b> sends the colour out. Hold <b>L</b> while the circle still glows and it returns. Too slow, and you need a lamp again.'],
['Colour in the throw','The ping stays white, the colour flies with the skull.','<b>K</b> throws the loaded skull, and the colour bursts out where it hits. Press <b>K</b> again in flight to burst it right there. Red burns monsters too.'],
['Colour sees colour','Coloured things show only in light of their own colour.','Only their eyes give coloured monsters away. Blue and red steps of light carry you while their colour shines. When they blink, get off.'],
['Heart with colours','The bell beats by itself, in the colour you choose.','Switch with <b>Q</b> and <b>E</b>, and the next beat comes at once in that colour. Each coloured beat uses 1 of 4. <b>J</b> stops and starts the heart.']];
const $=i=>document.getElementById(i),KEY='echo-sampler-3';
let store={r:{},n:{},p:{}};try{store=Object.assign(store,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch{}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(store))}catch{}};
const P=Object.assign({},RULES.DEF,store.p),SET={preview:store.pv!==false,aim:store.am!==false};
let camY=0,v=1,seed=1+floor(random()*9999),w,demo=true,paused=false,accu=0,prev=0,doneT=0,last=null,shake=0;
function go(n,keep){v=n;if(!keep)seed=1+floor(random()*9999);P.shift||(seed=1);w=RULES.make(v,P,seed);cam.x=w.h.x-820;cam.y=camY=0;cam.z=1;PA=[];look={dx:0,dy:0,...LOOK};cloud(w);clearTrail();for(const k in GV)delete GV[k];doneT=0;shake=0;last=null;$('end').hidden=true;
 $('vers').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',i+1===v));const m=VERS[v-1];$('name').textContent=v+' · '+m[0];$('idea').textContent=m[1];$('how').innerHTML=m[2];rate()}
function rate(){$('rate').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',store.r[v]===b.dataset.r));$('note').value=store.n[v]||'';$('vers').querySelectorAll('button').forEach((b,i)=>b.querySelector('i').textContent=store.r[i+1]||'')}
function sounds(e){const q=e.t;if(q==='ping')toll(dm(e.c?4+e.c*2:clamp(14-floor(e.R/110),0,14)),.5);else if(q==='glimpse')toll(dm(16),.1);else if(q==='empty')note(75,.18,'square',.1);
 else if(q==='gain'){const c=e.c?PINGC[e.c]:e.k==='spark'?GOLD:e.k==='light'?LIGHT:C(185);if(e.k!=='light')flow(e.x,e.y,c,e.k==='lamp'?46:e.k==='drain'?34:e.k==='kill'?26:12,e.k==='spark'?12:34,1.25);note(dm(e.k==='light'?11:18),.2,'triangle',e.k==='light'?.12:.3);if(e.k!=='light')note(dm(22),.35,'triangle',.25)}
 else if(q==='kill'||q==='drain'){burst(e.x,e.y,e.c?[1,.45,.08]:C(350),q==='drain'?16:44,300);toll(dm(5),.3);shake=.5}else if(q==='hit'){burst(e.x,e.y,BLOOD,50,300);note(70,.5,'sawtooth',.2);shake=1}else if(q==='fall')note(60,.7,'sawtooth',.2);
 else if(q==='through'){burst(e.x,e.y,[.25,.3,.5],22,90,-20);note(dm(1),.9,'sine',.25)}else if(q==='wake')note(95,.35,'sawtooth',.05);else if(q==='jump'||q==='leap')note(dm(14),.16,'triangle',.1);else if(q==='throw')note(dm(15),.22,'triangle',.18);
 else if(q==='knock'){note(140+min(e.v,900)*.1,.08,'square',.06);note(dm(17),.3,'sine',.12)}else if(q==='bite'){burst(e.x,e.y,IRON,24,200);note(dm(21),.25,'square',.06);note(dm(9),.6,'triangle',.2)}else if(q==='home')note(dm(8),.12,'triangle',.18);else if(q==='rattle')note(rnd(300,420),.06,'square',.03);
 else if(q==='heave'){note(55,1,'sawtooth',.14)}else if(q==='tear'){burst(e.x,e.y,RED,60,380);note(48,1.1,'sawtooth',.2);shake=.8}else if(q==='settle'){for(let i=-4;i<5;i++)burst(e.x+i*42,e.y,GOLD,9,170);toll(dm(0),.5);shake=1.2}
 else if(q==='hush')note(dm(3),.5,'sine',.3);else if(q==='wakeup')note(dm(10),.4,'sine',.3);else if(q==='colour'){toll(dm(4+e.c*2),.25);if(e.x)burst(e.x,e.y,PINGC[e.c],14,120,0)}else if(q==='pick')note(dm(e.c?13+e.c*2:12),.2,'triangle',.22);else if(q==='nocolour')note(80,.1,'square',.06);
 else if(q==='splash'){burst(e.x,e.y,PINGC[e.c],70,420,60);toll(dm(4+e.c*2),.45);shake=.7}
 else if(q==='land')note(95,.07,'sine',.2);else if(q==='cp')toll(dm(9),.25);else if(q==='grow'||q==='freeze'){note(dm(13),.9,'triangle',.25);if(e.x)burst(e.x,e.y+40,PINGC[3],50,200)}
 else if(q==='win'){toll(dm(0),.6);toll(dm(4),.5);toll(dm(7),.5);if(!demo){const s=w.st;$('endt').textContent=`${Math.round(s.time)} seconds · ${s.pings} pings · ${s.kills} monsters, ${s.sucked} of them drained · ${s.hits} hits · ${s.falls} falls`;$('end').hidden=false}}}
function input(){if(demo)return BOT(w);return{mv:keysMv(),jump:!!press.Space,ping:!!press.KeyJ,throw:!!press.KeyK,pull:!!K.KeyL,pullPress:!!press.KeyL,up:!!K.ArrowUp,down:!!K.ArrowDown,sel:press.KeyE?1:press.KeyQ?-1:0}}
function tick(dt){T+=dt;if(w.done){doneT+=dt;if(demo&&doneT>2.5)go(v)}else{last=input();RULES.step(w,dt,last);for(const e of w.ev)sounds(e)}if(!w.h.scarf||w.h.y>-400)stepHero(w.h,dt,KS);stepPA(dt);stepFlow(dt);press={};shake=max(0,shake-dt*3);
 const s=w.s,mid=s.st==='fly'||s.st==='bite'?clamp((s.x-w.h.x)*.35,-230,230):0;cam.x=lerp(cam.x,clamp(w.h.x-640+w.h.dir*130+mid,-60,3720),.05);camY=lerp(camY,clamp(w.h.y-NECKY-130,-230,0),.07)}
function render(){resize();begin();const q=shake*3,x=cam.x;cam.x+=rnd(-q,q);cam.y=camY+rnd(-q,q);drawWorld(w,SET,last);drawPA();flush();cam.x=x;cam.y=camY}
function loop(t){requestAnimationFrame(loop);const d=min(.06,(t-prev)/1000||0);prev=t;const m=paused?'Paused':demo?'Plays itself. Press a key to take over':'You are playing';if($('mode').textContent!==m)$('mode').textContent=m;if(paused)return;fdt=clamp(d*60,.2,4);accu+=d;let n=0;while(accu>=1/60&&n<4){tick(1/60);accu-=1/60;n++}if(n===4)accu=0;render();window.fr=(window.fr||0)+1}
const AL={KeyA:'ArrowLeft',KeyD:'ArrowRight',KeyW:'ArrowUp',KeyS:'ArrowDown'},GK=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space','KeyJ','KeyK','KeyL','KeyQ','KeyE'];
function take(){if(demo){demo=false;go(v)}paused=false}
addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey||e.target.tagName==='TEXTAREA'||e.target.type==='range')return;const k=AL[e.code]||e.code;
 if(GK.includes(k)){if(k==='Space'&&e.target.tagName==='BUTTON'&&e.target.matches(':focus-visible'))return;e.preventDefault();if(e.repeat)return;take();if(w.done&&doneT>.4&&k==='Space'){go(v);return}K[k]=press[k]=true}
 else if(/^Digit[1-5]$/.test(k)){go(+k.slice(5))}else if(k==='KeyR')go(v,true);else if(k==='KeyN')go(v);else if(k==='KeyP')paused=!paused;else if(k==='KeyM')$('snd').click();else if(k==='KeyF')$('full').click()});
addEventListener('keyup',e=>{K[AL[e.code]||e.code]=false});addEventListener('blur',()=>{for(const k in K)K[k]=false});
$('vers').innerHTML=VERS.map((m,i)=>`<button data-i="${i+1}"><b>${i+1} · ${m[0]}</b><span>${m[1]}</span><i></i></button>`).join('');
$('vers').onclick=e=>{const b=e.target.closest('button');if(b){go(+b.dataset.i);b.blur();$('stage').scrollIntoView({block:'nearest'})}};
$('rate').onclick=e=>{const b=e.target.closest('button');if(b){store.r[v]=store.r[v]===b.dataset.r?'':b.dataset.r;save();rate();b.blur()}};
$('note').oninput=()=>{store.n[v]=$('note').value;save()};
const show=()=>{for(const k of['reach','dur','cost','mon']){$(k).value=P[k];$(k+'v').textContent=(+P[k]).toFixed(1)+(k==='dur'?' s':'×')}for(const k of['harmless','shift'])$(k).checked=P[k];$('pv').checked=SET.preview;$('am').checked=SET.aim};
for(const k of['reach','dur','cost','mon'])$(k).oninput=()=>{P[k]=w.P[k]=+$(k).value;store.p=P;save();show()};
$('harmless').onchange=()=>{P.harmless=w.P.harmless=$('harmless').checked;store.p=P;save();$('harmless').blur()};$('shift').onchange=()=>{P.shift=$('shift').checked;store.p=P;save();$('shift').blur();go(v)};
$('pv').onchange=()=>{store.pv=SET.preview=$('pv').checked;save();$('pv').blur()};$('am').onchange=()=>{store.am=SET.aim=$('am').checked;save();$('am').blur()};
$('std').onclick=()=>{Object.assign(P,RULES.DEF);SET.preview=SET.aim=true;store.p={};delete store.pv;delete store.am;save();show();go(v);$('std').blur()};
$('snd').onclick=()=>{sound(!son);$('snd').textContent=son?'Sound off':'Sound on';$('snd').blur()};$('again').onclick=()=>{go(v,true);$('again').blur()};$('new').onclick=()=>{go(v);$('new').blur()};
$('full').onclick=()=>{document.fullscreenElement?document.exitFullscreen():$('stage').requestFullscreen?.().catch(()=>{});$('full').blur()};
$('copy').onclick=async()=>{const n=x=>(+x).toFixed(1);const t='Echo sampler, round 3, my verdict\n'+VERS.map((m,i)=>`${i+1} ${m[0]}: ${store.r[i+1]||'not rated'}${store.n[i+1]?': '+store.n[i+1]:''}`).join('\n')+`\nSettings: reach ${n(P.reach)}, visible for ${n(P.dur)} s, cost ${n(P.cost)}, monster speed ${n(P.mon)}, unseen monsters ${P.harmless?'harmless':'dangerous'}, reach circle ${SET.preview?'on':'off'}, throw line ${SET.aim?'on':'off'}`;
 try{await navigator.clipboard.writeText(t);$('copy').textContent='Copied'}catch{$('out').hidden=false;$('out').value=t;$('out').select()}setTimeout(()=>$('copy').textContent='Copy verdict',4000)};
show();go(1);requestAnimationFrame(loop);
// for checking: play n by itself until a rule event (or some seconds) and draw that moment
window.shot=(n,sec,s,until,after=0)=>{paused=true;demo=true;fast=true;if(s)seed=s;go(n,!!s);let hit=!until;for(let i=0;i<sec*60;i++){tick(1/60);if(until&&w.ev.some(e=>e.t===until)){hit=true;break}}for(let i=0;i<after*60;i++)tick(1/60);fast=false;for(let i=0;i<8;i++)render();return[hit,w.h.x|0,w.en.toFixed(1),w.s.st,w.rings.length,FLOW.length]};
window.state=()=>w;
