'use strict';
const VERS=[
['Measure','Your thumb sets the radius.','Tap <b>X</b>: small circle, 1 energy. Hold: medium (3) or large (5). Letting go sends the ping.'],
['Reserve','Your energy is your radius.','Tap <b>X</b>: a ping always costs 2. With a full bar it reaches across the screen, with an empty one barely two steps.'],
['Heartbeat','The bell rings by itself.','Every two seconds a ping goes out, as far as your energy reaches. Hold <b>X</b> for silence: nothing sees you, you see nothing, and energy recovers.'],
['Thrown echo','Your skull is the bell.','<b>X</b> throws the head. The ping starts where it lands, and the monsters walk there instead of to you. Hold <b>↑</b> to throw up. A ping costs 2.'],
['Coloured echo','The ping carries a colour.','Tap <b>X</b>, pick the colour with <b>↑ ↓</b>. Red burns thorns, green grows a vine, blue freezes the axe. A ping costs 2 energy, 3 with a colour.']];
const $=i=>document.getElementById(i),KEY='echo-sampler';
let store={r:{},n:{},p:{}};try{store=Object.assign(store,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch{}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(store))}catch{}};
const P=Object.assign({},RULES.DEF,store.p),SET={preview:true};
let v=1,seed=1+floor(random()*9999),w,demo=true,paused=false,accu=0,prev=0,doneT=0;
function go(n,keep){v=n;if(!keep)seed=1+floor(random()*9999);P.shift||(seed=1);w=RULES.make(v,P,seed);cam.x=w.h.x-820;cam.y=0;cam.z=1;PA=[];look={dx:0,dy:0,...LOOK};cloud(w);clearTrail();for(const k in GV)delete GV[k];doneT=0;$('end').hidden=true;
 $('vers').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',i+1===v));const m=VERS[v-1];$('name').textContent=v+' · '+m[0];$('idea').textContent=m[1];$('how').innerHTML=m[2];rate()}
function rate(){$('rate').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',store.r[v]===b.dataset.r));$('note').value=store.n[v]||'';$('vers').querySelectorAll('button').forEach((b,i)=>b.querySelector('i').textContent=store.r[i+1]||'')}
function sounds(e){const q=e.t;if(q==='ping'){toll(dm(e.c?4+e.c*2:clamp(14-floor(e.R/110),0,14)),.5)}else if(q==='empty')note(75,.18,'square',.1);else if(q==='gain'){note(dm(18),.2,'triangle',.3);note(dm(22),.35,'triangle',.25);burst(e.x,e.y,GOLD,26,220)}
 else if(q==='kill'){burst(e.x,e.y,e.c?[1,.45,.08]:C(350),60,320);toll(dm(5),.3)}else if(q==='hit'){burst(e.x,e.y,BLOOD,50,300);note(70,.5,'sawtooth',.2)}else if(q==='fall'){note(60,.7,'sawtooth',.2)}
 else if(q==='through'){burst(e.x,e.y,[.25,.3,.5],22,90,-20);note(dm(1),.9,'sine',.25)}else if(q==='wake')note(95,.35,'sawtooth',.05);else if(q==='jump')note(dm(14),.16,'triangle',.1);else if(q==='throw')note(dm(15),.22,'triangle',.18);
 else if(q==='land')note(95,.07,'sine',.2);else if(q==='cp')toll(dm(9),.25);else if(q==='grow'||q==='freeze'){note(dm(13),.9,'triangle',.25);if(e.x)burst(e.x,e.y+40,PINGC[3],50,200)}
 else if(q==='win'){toll(dm(0),.6);toll(dm(4),.5);toll(dm(7),.5);if(!demo){const s=w.st;$('endt').textContent=`${Math.round(s.time)} seconds · ${s.pings} pings · ${s.hits} hits · ${s.falls} falls · walked through a monster ${s.ghosted}×`;$('end').hidden=false}}}
function input(){if(demo)return RULES.bot(w);const i={mv:keysMv(),jump:!!press.Space,ping:!!K.KeyX,pingPress:!!press.KeyX,throw:!!press.KeyC,up:!!K.ArrowUp,sel:press.ArrowUp?1:press.ArrowDown?-1:0};return i}
function tick(dt){T+=dt;if(w.done){doneT+=dt;if(demo&&doneT>2.5)go(v)}else{const i=input();RULES.step(w,dt,i);for(const e of w.ev)sounds(e)}if(!w.h.scarf||w.h.y>-400)stepHero(w.h,dt,KS);stepPA(dt);press={};cam.x=lerp(cam.x,clamp(w.h.x-640+w.h.dir*150,-60,2660),.05)}
function render(){resize();begin();drawWorld(w,SET);drawPA();flush()}
function loop(t){requestAnimationFrame(loop);const d=min(.06,(t-prev)/1000||0);prev=t;const m=paused?'Paused':demo?'Plays itself. Press a key to take over':'You are playing';if($('mode').textContent!==m)$('mode').textContent=m;if(paused)return;fdt=clamp(d*60,.2,4);accu+=d;let n=0;while(accu>=1/60&&n<4){tick(1/60);accu-=1/60;n++}if(n===4)accu=0;render();window.fr=(window.fr||0)+1}
const AL={KeyA:'ArrowLeft',KeyD:'ArrowRight',KeyW:'ArrowUp',KeyS:'ArrowDown',KeyJ:'KeyX',KeyK:'KeyC'},GK=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space','KeyX','KeyC'];
function take(){if(demo){demo=false;go(v)}paused=false}
addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey||e.target.tagName==='TEXTAREA'||e.target.type==='range')return;const k=AL[e.code]||e.code;
 if(GK.includes(k)){if(k==='Space'&&e.target.tagName==='BUTTON'&&e.target.matches(':focus-visible'))return;e.preventDefault();if(e.repeat)return;take();if(w.done&&doneT>.4&&k==='Space'){go(v);return}K[k]=press[k]=true}
 else if(/^Digit[1-5]$/.test(k)){go(+k.slice(5))}else if(k==='KeyR')go(v,true);else if(k==='KeyN')go(v);else if(k==='KeyP')paused=!paused;else if(k==='KeyM')$('snd').click();else if(k==='KeyF')$('full').click()});
addEventListener('keyup',e=>{K[AL[e.code]||e.code]=false});addEventListener('blur',()=>{for(const k in K)K[k]=false});
$('vers').innerHTML=VERS.map((m,i)=>`<button data-i="${i+1}"><b>${i+1} · ${m[0]}</b><span>${m[1]}</span><i></i></button>`).join('');
$('vers').onclick=e=>{const b=e.target.closest('button');if(b){go(+b.dataset.i);b.blur();$('stage').scrollIntoView({block:'nearest'})}};
$('rate').onclick=e=>{const b=e.target.closest('button');if(b){store.r[v]=store.r[v]===b.dataset.r?'':b.dataset.r;save();rate();b.blur()}};
$('note').oninput=()=>{store.n[v]=$('note').value;save()};
const show=()=>{for(const k of['reach','dur','cost','mon']){$(k).value=P[k];$(k+'v').textContent=(+P[k]).toFixed(1)+(k==='dur'?' s':'×')}$('harmless').checked=P.harmless;$('shift').checked=P.shift};
for(const k of['reach','dur','cost','mon'])$(k).oninput=()=>{P[k]=w.P[k]=+$(k).value;store.p=P;save();show()};
$('harmless').onchange=()=>{P.harmless=w.P.harmless=$('harmless').checked;store.p=P;save();$('harmless').blur()};$('shift').onchange=()=>{P.shift=$('shift').checked;store.p=P;save();$('shift').blur();go(v)};
$('std').onclick=()=>{Object.assign(P,RULES.DEF);store.p={};save();show();go(v);$('std').blur()};
$('snd').onclick=()=>{sound(!son);$('snd').textContent=son?'Sound off':'Sound on';$('snd').blur()};$('again').onclick=()=>{go(v,true);$('again').blur()};$('new').onclick=()=>{go(v);$('new').blur()};
$('full').onclick=()=>{document.fullscreenElement?document.exitFullscreen():$('stage').requestFullscreen?.().catch(()=>{});$('full').blur()};
$('copy').onclick=async()=>{const n=x=>(+x).toFixed(1);const t='Echo sampler, my verdict\n'+VERS.map((m,i)=>`${i+1} ${m[0]}: ${store.r[i+1]||'not rated'}${store.n[i+1]?': '+store.n[i+1]:''}`).join('\n')+`\nSettings: reach ${n(P.reach)}, visible for ${n(P.dur)} s, cost ${n(P.cost)}, monster speed ${n(P.mon)}, unseen monsters ${P.harmless?'harmless':'dangerous'}, channel ${P.shift?'different each time':'always the same'}`;
 try{await navigator.clipboard.writeText(t);$('copy').textContent='Copied'}catch{$('out').hidden=false;$('out').value=t;$('out').select()}setTimeout(()=>$('copy').textContent='Copy verdict',4000)};
show();go(1);requestAnimationFrame(loop);
// for checking: show one version after some seconds of self-play
window.shot=(n,sec,s)=>{paused=true;demo=true;fast=true;if(s)seed=s;go(n,!!s);for(let i=0;i<sec*60;i++)tick(1/60);fast=false;render();return[w.h.x|0,w.en.toFixed(1),w.rings.length]};
window.state=()=>w;
