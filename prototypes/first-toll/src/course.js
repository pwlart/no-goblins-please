'use strict';
// Each chapel is a single 1280 × 560 view. Only the course knows about
// lessons and checkpoints. Colour Bell still owns all movement and magic.
const TOLL = (R => {
  const DT = 1/60;
  const lessons = [
    ['Awakening', 'Find the western arch'],
    ['Broken stairs', 'Jump and land'],
    ['Losing your head', 'Throw and recall'],
    ['The first gargoyle', 'Defeat a moving foe'],
    ['The red lantern', 'Burn through thorns'],
    ['The green garden', 'Grow a living bridge'],
    ['The frozen axe', 'Stop a swinging blade'],
    ['The treasury', 'Choose a stored colour'],
    ['The great bell', 'Cross three ages'],
  ];
  const names = ['white','red','green','blue'];
  const floor = (x0,x1,y0=R.GY) => ({x0,x1,y0,y1:620});
  const lamp = (x,c) => ({x,y:245,c,f:1});
  const thorn = x => ({x,burnt:0,hot:false});
  const span = (a,b,e) => ({a,b,e});

  function chapel(room, checkpoint) {
    // Reuse the stock actor, timers and collision structures. The tutorial
    // replaces the channel layout, with unused singletons beyond the camera.
    const w=R.make({shift:false, stock:true, doom:0, mon:.65},1);
    const enemy=w.mon[0];
    const start=room===9 ? [1110,665,493][checkpoint] : 1090;
    Object.assign(w,{
      W:1280, start, cps:[start], ground:[floor(-20,1300)],
      gaps:[], spans:[], gates:[], bells:[], hooks:[], deep:[], lids:[],
      mon:[], las:[], sparks:[], heaps:[], lamps:[], thorns:[], under:[],
      bridge:{x0:-900,x1:-850,y0:440,one:true,st:'down',t:0},
      vine:{a:-1200,b:-900,t:0,g:0}, wall:[-600,-500],
    });
    w.axe.x=-800;
    w.tree.x=-800;
    w.cliff=floor(-800,-700,120);
    w.snake.st='gone';
    w.star.on=false;
    switch(room) {
      case 2:
        w.ground=[floor(-20,452),floor(580,880,372),floor(880,1300)];
        w.gaps=[[452,580]];
        break;
      case 4:
        Object.assign(enemy,{x:660,x0:660,tx:660,lo:355,hi:835});
        w.mon=[enemy];
        break;
      case 5:
        w.lamps=[lamp(850,1)];
        w.thorns=[thorn(567)];
        break;
      case 6:
        w.lamps=[lamp(855,2)];
        w.ground=[floor(-20,365),floor(695,1300)];
        w.gaps=[[365,695]];
        Object.assign(w.vine,{a:365,b:695});
        break;
      case 7:
        w.lamps=[lamp(875,3)];
        w.axe.x=548;
        break;
      case 8:
        w.lamps=[lamp(1000,1),lamp(790,3)];
        w.thorns=[thorn(530)];
        w.axe.x=381;
        break;
      case 9:
        w.ground=[floor(-20,160),floor(440,710),floor(1010,1300)];
        w.spans=[span(710,1010,R.THEN),span(160,440,R.DEAD)];
        w.bells=[{id:0,x:765,y:186,sw:0,c:0,hum:0}];
        w.gates=[{x:570}];
        w.era=w.old=checkpoint===1?R.THEN:R.NOW;
        w.lamps=[bellLamp(checkpoint)];
        break;
    }
    w.rock=w.ground;
    Object.assign(w.h,{x:start,y:R.GY,ground:true,air:false,still:true});
    Object.assign(w.s,{x:start-3,y:R.GY-R.NECK});
    return w;
  }
  const bellLamp = cp => [lamp(1085,1),lamp(688,2),lamp(479,3)][cp];

  function make(room=1,checkpoint=0) {
    if (!lessons[room-1] || !Number.isInteger(room)) throw RangeError('Unknown lesson');
    return {room, checkpoint, world:chapel(room,checkpoint), done:false, solved:room===1,
      retries:0, hitTarget:false, recalled:false, selected:false, froze:false, climbed:false,
      wait:0, age:0, message:'', remaining:0, previous:'', lastKey:'', demoAge:0};
  }
  function say(s,message,duration=1.8) {
    s.message=message;
    s.remaining=duration;
  }
  function retry(s,message='Try again from here.') {
    const attempts=s.retries+1;
    Object.assign(s,make(s.room,s.checkpoint),{retries:attempts});
    say(s,message);
  }
  function checkpoint(s,index) {
    s.checkpoint=index;
    s.world.lamps=[bellLamp(index)];
    s.world.tank.fill(0);
    s.world.col=0;
    s.world.ev.push({t:'checkpoint',x:s.world.h.x,y:R.GY});
    say(s,index===1?'Safe on the island. The old gate is shut.':'Through the gate. Something stirs below.');
  }

  // The prompt follows the visible result of an action. A key press alone
  // never clears a room, even if the player already knows the controls.
  function cue(s) {
    const w=s.world,h=w.h,sk=w.s;
    const c=(id,text,help,x,y=352,key='',colour=0) => ({id,text,help,x,y,key,colour});
    const walk=(x,thing,help='Follow the gold light.')=>{
      const k=h.x>x?'A':'D';
      return c('walk'+x,'Hold ['+k+'] to reach '+thing+'.',help,x,348,k);
    };
    const returnHead=()=>{
      if(sk.st==='back') return c('back','Watch the skull fly home.','Your head can strike on the way back.',h.x,350);
      if(sk.st==='fly' && sk.idle<.75) return c('flight','Watch the flight of your skull.','Let it strike before you call it back.',sk.x,sk.y);
      return c('return','Press [K] to call your skull back.','Your next throw starts from your shoulders.',sk.x,sk.y,'K');
    };
    const take=(colour,x)=>{
      const l=w.lamps.find(l=>l.c===colour);
      if (sk.st!=='home') return returnHead();
      if (Math.abs(h.x-x)>110 || (l && l.f>=1 && R.lampAt(w)!==l))
        return walk(x,'the '+names[colour]+' lamp','The lamp glows when you can drain it.');
      if (l.f<1) return c('refill','Wait for the lamp to glow again.','Every practice lamp refills. Release L between sips.',x,240,'',colour);
      if (w.sip || w.lcd>0) return c('release','Release [L] between lamps.','One press gives one charge.',x,240,'L',colour);
      return c('take'+colour,'Tap [L] to take '+names[colour]+' light.','One press stores one charge and selects it.',x,245,'L',colour);
    };
    const select=colour=>c(colour===1?'chooseRed':colour===3?'chooseBlue':'chooseGreen',
      'Use [Q] or [E] to select '+names[colour]+'.','Cycle through white and the colours you carry.',h.x,h.y-110,'Q E',colour);
    const cast=(colour,x,text,help)=>{
      if(sk.st!=='home') return returnHead();
      if(w.col!==colour) return select(colour);
      if(Math.abs(x-h.x)>384) return walk(x+240,'the glowing mark','Bring the target inside the dotted circle.');
      return c('cast'+colour,text,help,x,350,'J',colour);
    };
    if (s.done) return c('done','Through the arch.','The way is open.',80);
    if (s.solved) return c('exit',s.room===1?'Hold [A] or [←] to walk left.':'Hold [A] to reach the golden ladder.',
      s.room===1?'Walk into the golden arch. Use D to move back.':'The glowing arch leads to the next room.',80,334,'A');
    if (roomSpellInFlight(w,s.room)) return c('pulse','Follow the pulse.','Colour takes a moment to reach the wall.',sk.x,sk.y);
    switch(s.room) {
      case 2:
        if(h.air) return c('air','Keep moving left with [A].','Aim for the lit edge of the landing.',h.x>865?765:385,h.x>865?370:440,'A');
        if(!s.climbed || h.x>=880) {
          if(h.x>1025) return walk(960,'the first step');
          return c('step','Hold [A] and tap [Space] to jump up.','Keep moving left as you jump.',788,372,'Space');
        }
        if(h.x>678) return walk(621,'the edge','Jump when you reach the little gold marks.');
        return c('gap','Hold [A] and tap [Space] at the gold marks.','Jump from the edge. A miss restarts this room.',396,440,'Space');
      case 3:
        if(sk.st==='back') return returnHead();
        if(sk.st==='fly' && s.hitTarget) return c('recall','Tap [K] again to recall your skull.','Call it back before it returns on its own.',sk.x,sk.y,'K');
        if(sk.st==='fly') return c('flying','Let the skull reach the target.','It can bounce. Tap K to recall a miss.',648,380);
        if(h.dir!==-1) return c('face','Tap [A] to face the target.','A throw follows the direction you face.',648,380,'A');
        return c('throw','Press [K] to throw your skull.','Aim left at the brass target. Wait for the flash.',648,380,'K');
      case 4:
        if(sk.st!=='home') return returnHead();
        if(h.dir!==-1) return c('face','Face left with [A].','Turn towards the gargoyle.',w.mon[0].x,394,'A');
        return c('fight','Hit the gargoyle with [K].','Throw from the floor. You can also hold L to drain a nearby foe.',w.mon[0].x,392,'K');
      case 5: case 8: {
        const double=s.room===8;
        if(!w.thorns[0].hot) {
          if(sk.st!=='home') return returnHead();
          if(!w.tank[1]) return take(1,double?1000:850);
          if(double && !w.tank[3]) return take(3,790);
          if(double && !s.selected && w.col===1) return c('cycle','Tap [Q] or [E] to cycle your colours.','Try another colour, then return to red.',h.x,h.y-110,'Q E',1);
          if(w.col!==1) return select(1);
          if(double) return cast(1,530,'Press [J] to burn the thorns.','Red burns. Save blue for what lies beyond.');
          if(h.dir!==-1) return c('face','Face the thorns with [A].','Your throw carries the selected colour.',567,350,'A');
          return c('fire','Throw red with [K] to burn the thorns.','The colour bursts when your skull lands. A red pulse works too.',567,350,'K',1);
        }
        if(w.thorns[0].burnt<.9) return c('burn','Watch the thorns turn to ash.','Each spell spends one charge.',w.thorns[0].x);
        break;
      }
      case 6:
        if(w.vine.t>0 && w.vine.g<=.96) return c('growing','Wait for the vine to reach the far side.','The leaves light up when the bridge is ready.',365,435);
        if(w.vine.g>.96) return c('cross','Hold [A] to cross the living bridge.','The vine lasts nine seconds. A fall returns you to the lamp.',339,425,'A',2);
        if(!w.tank[2]) return take(2,855);
        return cast(2,695,'Press [J] to grow a bridge.','A green pulse reaching either edge grows a vine.');
      case 9: {
        const cp=s.checkpoint,colour=cp+1,b=w.bells[0];
        if(w.era===colour) {
          if(cp===0 && R.spanOn(w,w.spans[0])) return c('stone','Walk left [A] onto the island.','The past has restored the bridge. Step onto solid stone.',658,395,'A',1);
          if(cp===1 && !R.shut(w,w.gates[0])) return c('gate','Walk left [A] through the rusted gate.','The gate only opens in the present.',495,395,'A',2);
          return c('wave','Watch the wave change the chapel.','The new age begins wherever the wave reaches.',b.x,b.y,'',colour);
        }
        if(w.rings.some(r=>r.c===colour&&!r.hit.b0)) return c('ringing','Follow the colour to the bell.','The pulse travels out from your skull.',b.x,b.y);
        if(sk.st!=='home') return returnHead();
        if(!w.tank[colour]) return take(colour,w.lamps[0].x);
        if(w.col!==colour) return select(colour);
        if(!R.bellNear(w)) return walk(w.lamps[0].x,'the bell','Step closer until the bell glows.');
        return c('toll'+colour,['','Ring [J] in red to restore the bridge.','Ring [J] in green to open the gate.','Ring [J] in blue to wake the dead.'][colour],
          ['','Then · The old cathedral still stands.','Now · The iron gate has rusted away.','Witching hour · The dead will carry you across.'][colour],b.x,b.y,'J',colour);
      }
    }
    // Both the ice room and the treasury end at an axe.
    if(w.axe.frz>0) return c('pass','Run left [A] while the axe is frozen.','Blue holds the blade for six seconds.',w.axe.x-188,385,'A',3);
    if(!w.tank[3]) return take(3,s.room===8?790:875);
    return cast(3,w.axe.x,'Press [J] to freeze the axe.','Blue stops the blade. Pass it before the ice melts.');
  }

  function roomSpellInFlight(w,room) {
    if(room<5 || room>8) return false;
    return w.rings.some(r=>r.c && r.t*R.SPD<r.R);
  }

  function tick(s,keys={}) {
    const w=s.world;
    if(s.done){ w.ev=[];return; }
    const h=w.h, sk=w.s, room=s.room;
    const event=type=>w.ev.some(e=>e.t===type);
    s.remaining=Math.max(0,s.remaining-DT);
    s.age+=DT;
    const recalling=keys.throw && sk.st==='fly';
    if (room===8 && !s.selected && (keys.throw||keys.ping)) {
      say(s,'Store both colours, then choose red with Q or E.');
      keys={...keys,throw:false,ping:false};
    }
    R.step(w,DT,keys);
    const stop=x=>{if(h.x<x){h.x=x;h.vx=Math.max(0,h.vx)}};
    if(h.y>505 || w.below) return retry(s,'Back on solid ground. Try the crossing again.');
    if(event('hit')) return retry(s,room===4?'Give the gargoyle some space.':'Freeze the blade before you pass.');
    // Practice lamps refill quickly. There is always another attempt.
    for(const l of w.lamps) {
      // The treasury has two sockets. Each goes dark while its colour is held.
      l.f=room===8 && w.tank[l.c] ? 0 : Math.min(1,l.f+DT/2);
    }
    if(event('colour')) say(s,'One '+names[w.col]+' charge. '+(w.col===1?'Fire.':w.col===2?'Growth.':'Frost.'),1.25);
    if(event('nocolour')) say(s,'Take light from a lamp first.');
    if(event('nomark')) say(s,'Your skull is white. Drain a lamp for colour.');
    if(!s.solved) switch(room) {
      case 2:
        if(h.ground && h.y===372) s.climbed=true;
        if(h.ground && h.x<w.gaps[0][0] && s.climbed) s.solved=true;
        break;
      case 3:
        stop(769);
        if(sk.st==='fly' && Math.abs(sk.x-648)<43 && Math.abs(sk.y-380)<64 && !s.hitTarget) {
          s.hitTarget=true;
          w.ev.push({t:'target',x:648,y:380});
        }
        if(s.hitTarget && recalling && event('recall')) s.recalled=true;
        if(s.hitTarget && sk.st==='home') {
          if(s.recalled) s.solved=true;
          else {s.hitTarget=false; say(s,'It returned by itself. Try again and recall it with K.');}
        }
        break;
      case 4:
        if(!w.mon.length) s.solved=true;
        break;
      case 5:
        if(w.thorns[0].burnt>=.9) s.solved=true;
        break;
      case 6:
        if(h.ground && h.x<365) s.solved=true;
        break;
      case 7: case 8:
        if(room===8 && !w.thorns[0].hot) {
          // A single colour cannot clear the treasury. Both lamps must
          // have been visited and a stored colour chosen by the player.
          if(w.tank[1] && w.tank[3] && w.col===1 && event('pick')) s.selected=true;
        }
        if(w.axe.frz>0) {
          if(h.x<w.axe.x-166 && h.ground) s.solved=true;
        } else {
          if(s.froze && h.x<w.axe.x+225) return retry(s,'The ice melted. Cross while the blade is still.');
          stop(w.axe.x+225);
        }
        s.froze=w.axe.frz>0;
        break;
      case 9:
        if(s.checkpoint===0 && h.ground && h.x<695 && R.spanOn(w,w.spans[0])) checkpoint(s,1);
        if(s.checkpoint===1 && w.era===R.NOW && h.x>=1010)
          return retry(s,'Ring in green from the island.');
        if(s.checkpoint===1 && h.x<527 && h.ground && !R.shut(w,w.gates[0])) checkpoint(s,2);
        if(s.checkpoint===2 && R.shut(w,w.gates[0]) && h.x>570)
          return retry(s,'Stay on the left side of the gate to ring in blue.');
        if(s.checkpoint===2 && R.spanOn(w,w.spans[1])) s.solved=true;
        break;
    }
    if(!s.solved)stop(199);
    if(s.solved && !s.open){s.open=true;w.ev.push({t:'open',x:80,y:388});}
    s.done=w.done && s.solved;
    const id=cue(s).id;
    s.wait=id===s.previous?s.wait+DT:0;
    s.previous=id;
  }

  // A demonstration is another player using the same fixed-step controls.
  function demo(s) {
    const q=cue(s), h=s.world.h, i={};
    if(q.id!==s.lastKey){s.lastKey=q.id;s.demoAge=0}
    const t=s.demoAge+=DT;
    if(q.id==='air' || q.id==='gap' || q.id==='step') {
      i.mv=-1;
      if((q.id==='step' && h.x<970) || (q.id==='gap' && h.x<621)) i.jump=true;
    } else if(t>.42 || q.id==='pass') {
      if(q.key==='A')i.mv=-1;
      if(q.key==='D')i.mv=1;
      if(q.key==='K' && s.world.s.st!=='back')i.throw=true;
      if(q.key==='L' && q.id!=='release')i.pull=i.pullPress=true;
      if(q.key==='Q E' && Math.round(t/DT)%18===0)i.sel=-1;
      if(q.key==='J' && Math.round(t/DT)%50===29)i.ping=true;
    }
    return i;
  }
  return {make, tick, retry, cue, demo, lessons, names, DT};
})(typeof RULES==='undefined'?require('../../colour-bell/src/rules.js'):RULES);
if(typeof module!=='undefined')module.exports=TOLL;
