'use strict';
// name, hash, splice, the rule, controls
const META=[
['Burned into concrete','concrete','Laser projector × old concrete wall','A laser draws Sir Klapper onto a worn concrete wall. Every pose burns in, glows and fades to soot. A second laser burns the path just ahead of his feet, and the fog makes way for him.','← → run · Space jump'],
['Three colours','colours','Graffiti wall × Zelda tools','You start without a colour and pick up three. Red burns thorns away, green grows a vine across a gap, blue freezes the swinging axe. The hero wears whichever colour he is using.','X use colour · ↑ ↓ switch colour · ← → run · Space jump'],
['Wall of the dead','wall','Ghosts ’n Goblins × crypt wall','Lasers draw ghosts, ravens and ghouls onto a crypt wall. Sir Klapper throws his own skull, which is also his lamp. Everything he hits stays behind as a scorched outline. The first hit costs him his cape.','X or click throw skull · ← → run · Space jump'],
['The reaper','reaper','Boss fight × four show lasers','Four lasers draw a giant across the whole wall. His scythe burns a trench into the concrete, and that trench is your next step up. Climb his own cuts, then throw your skull in his face.','← → run · Space climb · X or click throw skull'],
['The snake is the level','snake','Snake × graveyard run','Nobody steers the snake. It hunts soul lights through the night, dives into the fog and comes back up, and its body is the only ground there is. The level grows at its head and crumbles at its tail. Every bend is a note.','← → run · Space jump'],
['The time bell','bell','Sound figures × Zelda’s two ages','One great bell, three notes, three ages of the same cathedral. Then: the bridge stands but the gate is shut. Now: the gate has rusted away, and so has the bridge. Witching hour: the dead carry you. The room changes exactly where the sound wave arrives, and light dust draws the shape of the note.','X next note · ↑ ↓ choose note · ← → run · Space jump'],
['Bell echo','echo','Bat sonar × 3D laser scanner','It is pitch dark. Each bell stroke sends out a laser wave that scans the cathedral as a cloud of points, then the picture fades. Seeing has a price: the red gargoyles hear you and walk towards the sound.','X or click ring · ← → run · Space jump'],
['Photon swarm','swarm','Starling flock × sheepdog','Thousands of splinters of light flee from your knives. Throw behind the swarm and it flies ahead. Startled, it closes up and carries you over the drop. Once it calms down, you fall through.','Click throw knife · ← → run · Space jump']];
let dirty=0,cur=0,paused=matchMedia('(prefers-reduced-motion: reduce)').matches,accu=0,prev=0;const $=i=>document.getElementById(i);
$('tiles').innerHTML=META.map((m,i)=>`<button data-i="${i}"><img src="${SHOTS[i]||''}" alt=""><b>${m[0]}</b><span>${m[2]}</span></button>`).join('');const tiles=[...$('tiles').children];
function go(i,link){dirty=1;cur=(i+SCENES.length)%SCENES.length;const s=SCENES[cur],m=META[cur];cam.x=cam.y=0;cam.z=1;PA=[];manual=0;look={zoom:1,dx:0,dy:0,...s.look};s.reset();clearTrail();clearBurn();clearFog();for(const k in GV)delete GV[k];$('name').textContent=m[0];$('mix').textContent=m[2];$('verb').textContent=m[3];$('keys').innerHTML=m[4].split(' · ').map(k=>`<li>${k}</li>`).join('');tiles.forEach((t,k)=>t.setAttribute('aria-pressed',k===cur));if(link)try{history.replaceState(null,'','#'+m[1])}catch{}}
function tick(dt){T+=dt;manual=max(0,manual-dt);SCENES[cur].step(dt);stepPA(dt);press={};M.hit=false}
function render(){resize();begin();SCENES[cur].draw();drawPA();flush()}
function loop(t){requestAnimationFrame(loop);const d=min(.06,(t-prev)/1000||0);prev=t;const m=paused?'Paused':auto()?'Playing itself. Press a key to take over':'You are playing';if($('mode').textContent!==m){$('mode').textContent=m;$('pause').textContent=paused?'Play':'Pause'}if(paused){if(dirty){dirty=0;tick(1/60);render()}return}fdt=clamp(d*60,.2,4);accu+=d;let n=0;while(accu>=1/60&&n<4){tick(1/60);accu-=1/60;n++}if(n===4)accu=0;render();window.fr=(window.fr||0)+1}
const GK=['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Space','KeyX'],AL={KeyA:'ArrowLeft',KeyD:'ArrowRight',KeyW:'ArrowUp',KeyS:'ArrowDown'},down=k=>{if(!K[k])press[k]=true;K[k]=true;manual=8;paused=false};
addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey)return;const k=AL[e.code]||e.code;if(GK.includes(k)){if(k==='Space'&&e.target.tagName==='BUTTON'&&e.target.matches(':focus-visible'))return;e.preventDefault();down(k)}else if(/^Digit[1-8]$/.test(k))go(+k.slice(5)-1,1);else if(k==='KeyR')go(cur);else if(k==='KeyP')paused=!paused;else if(k==='KeyM')$('snd').click();else if(k==='KeyF')$('full').click()});
addEventListener('keyup',e=>{K[AL[e.code]||e.code]=false});addEventListener('blur',()=>{for(const k in K)K[k]=false});
const mp=e=>{const r=cv.getBoundingClientRect();M.x=(e.clientX-r.left)/r.width*VW;M.y=(e.clientY-r.top)/r.height*VH};
cv.addEventListener('pointermove',mp);cv.addEventListener('pointerdown',e=>{mp(e);M.hit=true;manual=8;paused=false});
for(const b of $('pad').children){const k=b.dataset.k;b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);down(k)};b.onpointerup=b.onpointercancel=()=>{K[k]=false};b.oncontextmenu=e=>e.preventDefault()}
$('tiles').onclick=e=>{const b=e.target.closest('button');if(b){go(+b.dataset.i,1);b.blur();if($('stage').getBoundingClientRect().top<0)$('stage').scrollIntoView()}};
$('snd').onclick=()=>{sound(!son);$('snd').textContent=son?'Sound off':'Sound on';$('snd').blur()};
$('pause').onclick=()=>{paused=!paused;$('pause').blur()};$('again').onclick=()=>{go(cur);$('again').blur()};
$('full').onclick=()=>{document.fullscreenElement?document.exitFullscreen():$('stage').requestFullscreen?.().catch(()=>{});$('full').blur()};
for(const k in PICS)loadImg(k,PICS[k]);
// for checking: run a study without drawing, or draw one exact moment
window.probe=(i,sec,each)=>{fast=true;paused=true;go(i);STAT.fall=STAT.win=0;for(let k=0;k<sec*60;k++){each&&each(k);tick(1/60)}fast=false;return[i+1,STAT.fall,STAT.win]};
window.seek=(i,sec)=>{fast=true;paused=true;fdt=1;go(i);const m=max(0,sec*60-420);for(let k=0;k<sec*60;k++){tick(1/60);if(k>=m)render()}fast=false};
const byHash=()=>META.findIndex(m=>'#'+m[1]===location.hash);addEventListener('hashchange',()=>{const i=byHash();if(i>=0&&i!==cur)go(i)});
addEventListener('resize',()=>dirty=1);
go(max(0,byHash()));if(paused)setTimeout(()=>dirty=1,900);requestAnimationFrame(loop);
